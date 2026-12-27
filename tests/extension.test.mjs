import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chat, verify} from '../extension/api.js'
import {makeReport, parseReport, priorReports} from '../extension/report.js'
import {wordDocument} from '../extension/word.js'
import {unzipSync, strFromU8} from '../extension/vendor/fflate.js'

const meeting = {title: 'Launch', projectId: 'A', startedAt: 100, provider: 'groq', lines: [{speaker: 'Lee', text: 'I will send the report.'}]}
const report = {summary: 'Review', tasks: [], questions: []}
const prior = {...meeting, startedAt: 90, report}

test('only three earlier reports from the same provider and project are used', () => {
  const history = [{...prior, provider: 'ollama'}, {...prior, projectId: 'B'}, {...prior, startedAt: 101}, prior]
  assert.equal(priorReports(meeting, history).length, 1)
  assert.equal(priorReports(meeting, Array(5).fill(prior)).length, 3)
})

test('rejects empty transcripts and invalid output, preserves unknown owners', async () => {
  await assert.rejects(makeReport({}, {...meeting, lines: []}, []), /No speech/)
  for (const value of ['{}', 'not JSON', null]) assert.throws(() => parseReport(value), /valid report/)
  const parsed = parseReport(JSON.stringify({summary: 'Done', tasks: [null, {task: 'Review'}]}))
  assert.equal(parsed.tasks[0].owner, 'Unassigned')
})

test('long transcripts are reduced in order before final review', async () => {
  const texts = ['start', 'middle', 'end'].map(text => ({speaker: 'Lee', text: text + ' '.repeat(8400)}))
  const output = await makeReport({}, {...meeting, lines: texts}, [], async (_, system, data) => {
    if (data.text) return JSON.stringify({notes: data.text.trim()})
    assert.match(data.current, /start.*middle.*end/s)
    assert.match(system, /unresolved questions/)
    return '{"summary":"ok","changes":["made up"]}'
  })
  assert.deepEqual(output.changes, [])
})

test('Ollama verifies POST permission and never receives the saved Groq key', async t => {
  const local = {provider: 'ollama', ollamaModel: 'qwen:7b', key: 'private'}
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url)
    assert.equal(options.headers.Authorization, undefined)
    assert.equal(options.redirect, 'error')
    if (url.endsWith('/tags')) return Response.json({models: [{name: 'qwen:7b'}]})
    if (url.endsWith('/show')) return new Response('', {status: 403})
    return Response.json({message: {content: 'local'}})
  })
  await assert.rejects(verify(local), /origin/)
  assert.equal(await chat(local, 'test', {}), 'local')
  assert.deepEqual(calls, ['tags', 'show', 'chat'].map(path => 'http://127.0.0.1:11434/api/' + path))
})

test('Groq requests use the configured model and key directly', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions')
    assert.equal(options.headers.Authorization, 'Bearer private')
    assert.equal(JSON.parse(options.body).model, 'custom')
    return Response.json({choices: [{message: {content: 'cloud'}}]})
  })
  assert.equal(await chat({provider: 'groq', groqModel: 'custom', key: 'private'}, 'test', {}), 'cloud')
})

test('Word export uses literal text and valid package entries', () => {
  const files = unzipSync(wordDocument('A & B', [['Summary', ['<foo>']]]))
  assert.ok(files['_rels/.rels'])
  assert.ok(files['[Content_Types].xml'])
  const contents = strFromU8(files['word/document.xml'])
  assert.match(contents, /A &amp; B/)
  assert.match(contents, /&lt;foo&gt;/)
})

test('extension network policy excludes the SessionMind backend', () => {
  const manifest = JSON.parse(readFileSync(new URL('../extension/manifest.json', import.meta.url)))
  assert.match(manifest.content_security_policy.extension_pages, /connect-src 'self' https:\/\/api\.groq\.com http:\/\/127\.0\.0\.1:11434$/)
})

test('unrelated local output retries on CPU, with no provider change', async () => {
  const current = {...meeting, lines: [{speaker: 'Lee', text: 'Priya will launch the website, prepare the project timeline and deliver the budget report on Friday.'}]}
  const attempts = []
  const result = await makeReport({provider: 'ollama'}, current, [], async config => {
    attempts.push([config.provider, !!config.cpu])
    return JSON.stringify({summary: config.cpu ? 'Priya will deliver the report.' : 'The answer is 20.'})
  })
  assert.equal(result.summary, 'Priya will deliver the report.')
  assert.deepEqual(attempts, [['ollama', false], ['ollama', true]])
  await assert.rejects(makeReport({provider: 'groq'}, current, [], async () => '{"summary":"Unrelated."}'), /unrelated/)
})
