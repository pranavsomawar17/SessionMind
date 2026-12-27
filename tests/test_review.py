import io
import json
from datetime import datetime

from docx import Document

from app import db
from app.report_render import clean_action, clean_question, organize_mind_map
from app.services import extraction, review
from app.services.transcripts import save_transcript
from tests.fakes import LINES, ScriptedLLM, sample_rows
from tests.test_api import make_client, start_meeting


class Reviewer(ScriptedLLM):
    def __init__(self, updates):
        super().__init__(script={})
        self.updates = updates

    def _complete(self, system, user, schema, max_tokens):
        if system.startswith('Review the candidate'):
            self.prompts.append((system, user))
            return json.dumps({'updates': self.updates})
        return super()._complete(system, user, schema, max_tokens)


def test_late_answers_and_ownership_are_verified_across_windows():
    rows = sample_rows()
    rows.extend([
        {'timestamp': 500, 'speaker': 'Priya', 'text': 'Dan will take over the blog migration.'},
        {'timestamp': 510, 'speaker': 'Dan', 'text': 'I will ask Meera about the budget.'},
    ])
    questions = [clean_question({'question': 'Who owns blog migration?', 'timestamp': '03:00'}),
                 clean_question({'question': 'What about budget approval?', 'timestamp': '02:24'})]
    task = clean_action({'task': 'Manage blog migration', 'timestamp': '03:00', 'owner': 'Priya'})
    model = Reviewer([
        {'id': 'Q1', 'line': 27, 'quote': 'Dan will take over', 'status': 'Answered'},
        {'id': 'Q2', 'line': 28, 'quote': 'Budget approved', 'status': 'Answered'},
        {'id': 'A1', 'line': 27, 'quote': 'Dan will take over', 'status': 'Assigned', 'owner': 'Dan'},
    ])
    model.max_input_chars = 1100
    review.review(model, rows, questions, [task], [], [])
    assert questions[0]['status'] == 'Answered' and '08:20' in questions[0]['update']
    assert questions[1]['status'] == 'Unanswered'
    assert task['owner'] == 'Dan' and 'take over' in task['owner_evidence']


def test_uncertainty_and_consultation_do_not_resolve_or_assign():
    rows = sample_rows()
    question = clean_question({'question': 'What happens with data residency?', 'timestamp': '01:48'})
    task = clean_action({'task': 'Ask legal about cookie consent', 'timestamp': '03:48'})
    model = Reviewer([
        {'id': 'Q1', 'line': 11, 'quote': "I'll find out", 'status': 'Answered'},
        {'id': 'A1', 'line': 21, 'quote': "check with legal", 'status': 'Assigned', 'owner': 'legal'},
    ])
    review.review(model, rows, [question], [task], [], [])
    assert question['status'] == 'Unanswered'
    assert task['owner'] == 'Unknown'


def test_owner_uses_addressee_speaker_and_accepted_followup():
    rows = sample_rows()
    assert extraction.task_owner(rows[3], None, 'Dan', True) == 'Rahul'
    assert extraction.task_owner(rows[4], rows[3], 'Unknown', True) == 'Rahul'
    assert extraction.task_owner(rows[10], rows[9], 'Unknown', True) == 'Priya'
    row = {'speaker': 'Rina', 'text': "I'll send the plan to Dan."}
    assert extraction.task_owner(row, None, 'Dan', True) == 'Rina'
    assert extraction.task_owner({**row, 'speaker': 'Recording'}, None, 'Alex', True) == 'Unknown'
    assert extraction.task_owner({'speaker': 'Screen', 'text': "Jia: I'll send the plan."}, None, '', True) == 'Jia'


def test_separates_a_combined_commitment_and_keeps_the_correct_deadline():
    model = ScriptedLLM(script={4: ('task', {
        'owner': 'Unknown', 'deadline': 'Wednesday', 'task': 'Finish testing and write up the test report',
        'evidence': LINES[3],
    })})
    actions = extraction.scan_transcript(model, sample_rows()[:5]).actions
    assert [(x['task'], x['owner'], x['deadline']) for x in actions] == [
        ('Finish testing', 'Rahul', 'Wednesday'), ('write up the test report', 'Rahul', 'Unknown')]


def test_map_uses_reviewed_items_once_and_preserves_missing_topics():
    tree = organize_mind_map({
        'title': 'Roadmap', 'decisions': [{'decision': 'Launch in June'}],
        'action_items': [clean_action({'task': 'Send plan', 'owner': 'Alex', 'deadline': 'Friday'})],
        'open_questions': [clean_question('Which region?')], 'risks': [],
        'mind_map': {'branches': [{'label': 'Launch', 'refs': ['D1', 'A1', 'A1', 'Q20']},
                                   {'label': 'launch', 'refs': ['D1']}, {'label': 'Unused', 'refs': ['D99']}]},
    })
    assert [n['label'] for n in tree['children']] == ['Launch', 'Open questions']
    leaves = [node['label'] for b in tree['children'] for node in b['children']]
    assert leaves == ['Launch in June', 'Alex — Send plan · due Friday', 'Unanswered · Which region?']


def test_review_merges_live_findings_and_compares_only_same_project_in_all_formats():
    model = Reviewer([{'id': 'Q1', 'status': 'Answered', 'line': 2, 'quote': 'approved the migration budget'},
                      {'id': 'P1', 'status': 'Answered', 'line': 2, 'quote': 'approved the migration budget'}])
    with make_client(model) as client:
        prior = start_meeting(client, 'Budget review')
        other = start_meeting(client, 'Other project')
        with db.session() as c:
            for meeting, question in [(prior, 'Is the migration budget approved?'), (other, 'Private other project?')]:
                c.execute("UPDATE meetings SET status='ended', report=? WHERE id=?",
                          (json.dumps({'open_questions': [question]}), meeting['id']))
        meeting = client.post('/api/meetings', json={'project_id': prior['project_id'], 'title': 'Follow-up'}).json()
        mid = meeting['id']
        start = datetime.fromisoformat(meeting['started_at']).timestamp()
        save_transcript(mid, 'Is finance on board?', start, 'Mira')
        save_transcript(mid, 'Finance approved the migration budget.', start + 12, 'Jay')
        with db.session() as c:
            c.execute("INSERT INTO events(meeting_id,type,content,timestamp,confidence,status) VALUES(?,?,?,?,?,?)",
                      (mid, 'question', 'Is finance on board?', start, 0.8, 'detected'))
        report = client.post(f'/api/meetings/{mid}/end').json()
        assert not report['open_questions'] and len(report['answered_questions']) == 1
        assert 'Budget review' in report['changes_from_previous_meeting'][0]
        assert 'Private other project' not in str(model.prompts)
        assert 'Private other project' not in str(report)
        html = client.get(f'/api/reports/{mid}/html').text
        doc = Document(io.BytesIO(client.get(f'/api/reports/{mid}/docx').content))
        for text in [html, '\n'.join(p.text for p in doc.paragraphs)]:
            assert 'Questions Answered Later' in text and 'Budget review' in text and '00:12' in text
        saved = client.get(f'/api/meetings/{mid}').json()['report_data']
        assert saved['mind_map_tree'] == report['mind_map_tree']
        assert saved['answered_questions'] == report['answered_questions']


def test_previous_item_has_cited_fallback_when_model_omits_the_link():
    prior = [{'title': 'Planning', 'date': '2026-03-01',
              'items': ['question · Who owns blog migration?', 'task · Bill — Get printer ink']}]
    rows = [{'speaker': 'Jay', 'text': 'Priya now owns blog migration.', 'timestamp': 6},
            {'speaker': 'Priya', 'text': 'I will send the updated blog migration plan on Friday.', 'timestamp': 12}]
    changes = review.review(Reviewer([]), rows, [], [], prior, [])
    assert len(changes) == 1
    assert 'Revisited [00:06]' in changes[0] and 'Priya now owns' in changes[0]


def test_adjacent_reply_distinguishes_a_deferred_issue_from_a_schedule():
    questions = [{**clean_question('Who owns the content?'), 'line': 16},
                 {**clean_question('What time should we meet next week?'), 'line': 25}]
    review.review(Reviewer([]), sample_rows(), questions, [], [], [])
    assert questions[0]['status'] == 'Deferred'
    assert questions[1]['status'] == 'Answered' and 'Thursday' in questions[1]['update']
