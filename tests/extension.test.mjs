import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {profile, normalizeBase, settingsForMeeting} from '../extension/providers.js'
import {chat, verify, uniqueKeys, setupIssue} from '../extension/api.js'
import {makeReport, parseReport, priorReports} from '../extension/report.js'
import {isDuplicate} from '../extension/snapshots.js'
import {defaults} from '../extension/store.js'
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
  const files = unzipSync(wordDocument({...meeting, title: 'A & B', lines: [{speaker: 'Lee', text: '<foo>', timestamp: 100}]}))
  assert.ok(files['_rels/.rels'])
  assert.ok(files['[Content_Types].xml'])
  const contents = strFromU8(files['word/document.xml'])
  assert.match(contents, /A &amp; B/)
  assert.match(contents, /&lt;foo&gt;/)
})

test('extension network policy excludes the SessionMind backend', () => {
  const manifest = JSON.parse(readFileSync(new URL('../extension/manifest.json', import.meta.url)))
  assert.match(manifest.content_security_policy.extension_pages, /connect-src 'self' https: http:\/\/127\.0\.0\.1:11434$/)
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

test('Groq settings validate each selected key and never disclose a rejected credential', async t => {
  const keys = ['one', ' two ', 'one', '']
  assert.deepEqual(uniqueKeys(keys), ['one', 'two'])
  assert.ok(setupIssue(defaults))
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.ok(url.endsWith('/models'))
    if (options.headers.Authorization === 'Bearer two') return new Response('two', {status: 401})
    return Response.json({data: [defaults.groqModel, defaults.speechModel].map(id => ({id}))})
  })
  await assert.rejects(verify({...defaults, keys}), error => /Key 2/.test(error.message) && !error.message.includes('two'))
})

test('failed key, rate limit and server error use backups in order, respecting cooldown', async t => {
  const attempts = []
  const keys = ['expired', 'limited', 'unavailable', 'working']
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const key = options.headers.Authorization.slice(7)
    attempts.push(key)
    const body = JSON.parse(options.body)
    assert.equal(body.response_format.json_schema.strict, true)
    assert.equal(body.model, 'openai/gpt-oss-120b')
    assert.equal(body.messages[1].content.includes('expired'), false)
    const status = {expired: 401, limited: 429, unavailable: 503}[key]
    if (status) return new Response('', {status, headers: {'Retry-After': '120'}})
    return Response.json({choices: [{message: {content: '{"summary":"Done"}'}}]})
  })
  for (let i = 0; i < 2; i++) await makeReport({...defaults, keys}, meeting, [])
  assert.deepEqual(attempts, [...keys, 'expired', 'unavailable', 'working'])
})

test('a changed slide stays unless both visual similarity and OCR agree', () => {
  const pixels = new Uint8ClampedArray(4000)
  const text = 'Release plan for the next quarter'
  const saved = [{pixels, text}]
  assert.ok(isDuplicate(saved, pixels))
  const changed = pixels.slice()
  changed.fill(180, 0, 80)
  assert.equal(isDuplicate(saved, changed), false)
  assert.equal(isDuplicate(saved, changed, text + ' update'), false)
  assert.ok(isDuplicate(saved, changed, text))
  assert.equal(isDuplicate(saved, changed.fill(255), text), false)
})

test('Word document has native tables, footer, image relationships and supported timestamp evidence', () => {
  const row = {...meeting, lines: [{speaker: 'Lee', timestamp: 12100, text: 'Who reviews the budget?'}]}
  row.report = parseReport(JSON.stringify({
    summary: 'Budget', tasks: [{task: 'Review', quote: 'Unsupported claim'}],
    questions: [{question: 'Who reviews?', quote: 'Who reviews the budget?'}],
    moments: [{description: 'Budget question', quote: 'Who reviews the budget?'}]
  }), row)
  assert.equal(row.report.tasks[0].when, undefined)
  assert.equal(row.report.questionDetails[0].when, '00:12')
  const files = unzipSync(wordDocument(row, [{time: 15.1, bytes: new Uint8Array([1]), width: 1280, height: 800}]))
  const body = strFromU8(files['word/document.xml'])
  assert.match(strFromU8(files['[Content_Types].xml']), /document\.main\+xml/)
  assert.equal(body.match(/<w:tbl>/g).length, 2)
  assert.ok(files['word/media/image1.jpg'])
  assert.ok(files['word/footer.xml'])
  assert.match(body, /Captured at 00:15/)
  assert.match(body, /Evidence Transcript/)
  assert.doesNotMatch(body, /Unsupported claim/)
})

test('compatible report providers use isolated keys and local speech by default', async t => {
  const endpoints = {
    openai: 'https://api.openai.com/v1',
    gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
    openrouter: 'https://openrouter.ai/api/v1',
    custom: 'https://vendor.example/api/v1'
  }
  const profiles = Object.fromEntries(Object.keys(endpoints).map(p =>
    [p, {base: endpoints.custom, model: p + '-chat', keys: [p + '-secret']}]))
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options.headers.Authorization, JSON.parse(options.body).model])
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    return Response.json({choices: [{message: {content: '{"summary":"Lee will send the report."}'}}]})
  })
  for (const [provider, endpoint] of Object.entries(endpoints)) {
    const config = {...defaults, provider, profiles, keys: ['groq-only']}
    assert.equal(setupIssue(config), '')
    assert.ok(!profile(config).speech)
    const output = await makeReport(config, {...meeting, provider}, [])
    assert.equal(output.model, provider + '-chat')
    assert.deepEqual(calls.at(-1), [endpoint + '/chat/completions', 'Bearer ' + provider + '-secret', output.model])
  }
})

test('custom API base must be HTTPS without credentials or a specific operation', () => {
  for (const url of ['http://vendor.example', 'https://key@vendor.example', 'https://*.example',
    'https://vendor.example/v1?key=test', 'https://vendor.example/#key', 'https://vendor.example/v1/chat/completions']) {
    assert.throws(() => normalizeBase(url))
  }
  assert.equal(normalizeBase(' https://vendor.example/v1/ '), 'https://vendor.example/v1')
  assert.throws(() => profile({provider: 'unknown'}))
})

test('custom endpoint retries and project history cannot cross URLs or change audio privacy', () => {
  const row = {...meeting, provider: 'custom', localSpeech: true, endpoint: 'https://vendor.example/team1'}
  const old = {...row, startedAt: 50, report}
  const settings = {...defaults, profiles: {custom: {base: row.endpoint, model: 'a', keys: ['a']}}}
  assert.equal(settingsForMeeting(settings, row).provider, 'custom')
  const other = 'https://vendor.example/team2'
  assert.equal(priorReports(row, [old, {...old, endpoint: other}, prior]).length, 1)
  settings.profiles.custom.speech = 'transcribe'
  assert.throws(() => settingsForMeeting(settings, row), /transcription mode/)
  settings.profiles.custom.base = other
  assert.throws(() => settingsForMeeting(settings, row), /original custom/)
})

test('custom backup keys never fall back to Groq credentials', async t => {
  const config = {...defaults, provider: 'custom', keys: ['groq-only'],
    profiles: {custom: {base: 'https://vendor.example/v1/', model: 'model', keys: ['bad', 'ok']}}}
  const attempts = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://vendor.example/v1/chat/completions')
    attempts.push(options.headers.Authorization)
    return attempts.length === 1 ? new Response('', {status: 401})
      : Response.json({choices: [{message: {content: 'success'}}]})
  })
  assert.equal(await chat(config, 'test', {}), 'success')
  assert.deepEqual(attempts, ['Bearer bad', 'Bearer ok'])
  config.profiles.custom.keys = []
  await assert.rejects(chat(config, 'test', {}), /Add a key/)
})
