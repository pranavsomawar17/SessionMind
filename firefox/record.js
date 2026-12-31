import {audioControls} from './audio.js'
import {settingsWidget} from './widget.js'
import {restorePrivacy, rememberPrivacy} from './privacy.js'
import {settings, meetings} from './store.js'
import {profile, providerLabel} from './providers.js'
import {setupIssue} from './api.js'
import {elapsed} from './report.js'
import {handle} from './engine.js'

const $ = id => document.getElementById(id)
const form = document.querySelector('form')
const phases = {recording: 'Recording', draining: 'Finishing transcription', generating: 'Writing report',
  ready: 'Report ready', blocked: 'Transcription paused', failed: 'Report unavailable'}
let config, active, clock
let busy = false
let sourceTab
function chooseTab(tab) {
  if (busy || active) return
  if (tab && (!$('title').value || $('title').value === sourceTab?.title)) $('title').value = tab.title.slice(0, 160)
  sourceTab = tab
  const item = $('target').options[0]
  item.disabled = !tab
  item.textContent = tab ? 'Tab · ' + tab.title : 'Pick a tab using the toolbar icon'
  $('target').value = tab ? 'tab' : 'display'
  if (config) describe()
}

function message(text) {
  $('message').textContent = text
  $('message').hidden = !text
}

function describe() {
  const issue = setupIssue(config) || (!$('mic').checked && !$('system').checked ? 'Choose at least one audio source.' : '')
  $('start').disabled = Boolean(issue)
  $('provider').textContent = providerLabel(config)
  const input = $('mic').checked
  const shared = $('system').checked
  $('hint').textContent = (input ? 'Choose an input in Firefox. Your mic can record even when muted on the call. To hear remote voices with headphones, select a system mix or loopback input. ' : '') +
    (shared ? 'Firefox must supply audio with the shared screen. Many systems only offer video.' : '')
  const images = $('screens').checked
  const pinned = $('target').value === 'tab'
  $('targets').hidden = !images
  $('display').hidden = !images || pinned
  $('targetHint').textContent = pinned ?
    'Only this tab while visible. To change it, click SessionMind on another tab before starting.' :
    'Choose a Firefox window, another window or a screen in the browser picker.'
  $('models').textContent = $('sharing').textContent = ''
  $('vision').hidden = true
  $('timing').textContent = config.snapshotSeconds ? 'Screenshots every ' + config.snapshotSeconds + 's' : 'Manual screenshots'
  message(issue)
  if (issue) return
  const {model, speech, vision, base} = profile(config)
  $('vision').hidden = !images || !vision
  if ($('vision').hidden) $('ocr').checked = false
  $('models').textContent = 'Report · ' + model + '\nAudio · ' + (speech || 'Whisper Base in Firefox')
  const target = config.provider === 'custom' ? base : providerLabel(config)
  $('sharing').textContent = target + ' receives ' + (speech ? 'audio, ' : '') +
    'meeting text and recent project context.' + (images ? ($('ocr').checked ?
    ' Full screenshots are sent for OCR.' : ' Screenshots stay in Firefox.') : '') +
    (shared && !images ? ' Screen sharing is required for audio. No screenshots are saved.' : '')
}

function projectChanged() {
  $('create').hidden = Boolean($('project').value)
  $('name').required = !$('project').value
}

async function refresh() {
  const next = await settings()
  if (active || busy) return
  config = next
  describe()
}

function render(session) {
  clearInterval(clock)
  if (!session) return location.reload()
  active = session
  $('setup').hidden = true
  $('meeting').hidden = false
  $('meeting').dataset.phase = session.phase
  $('phase').textContent = phases[session.phase]
  $('subject').textContent = session.title
  const update = () => { $('timer').textContent = elapsed(session, session.endedAt || Date.now()) }
  update()
  const live = session.phase === 'recording'
  const done = ['ready', 'failed'].includes(session.phase)
  if (live) clock = setInterval(update, 1000)
  const count = (n, label) => n + ' ' + label + (n === 1 ? '' : 's')
  $('stats').textContent = count(session.lines, 'transcript line') + (session.screenshots ?
    ' · ' + count(session.images, 'screenshot') + ' · ' + count(session.skipped || 0, 'duplicate') + ' skipped' : '')
  $('excerpt').textContent = session.summary || session.latest?.text || (live ? 'Listening for speech…' : '')
  $('excerpt').hidden = !$('excerpt').textContent
  $('stop').hidden = !live
  $('snapshot').hidden = !live || !session.screenshots
  $('retry').hidden = $('partial').hidden = session.phase !== 'blocked'
  $('keep').hidden = done
  $('reset').hidden = $('links').hidden = !done
  $('view').href = 'history.html?id=' + session.id
  $('view').textContent = session.phase === 'ready' ? 'Open report' : 'Review meeting and retry'
  $('word').hidden = session.phase !== 'ready'
  $('word').href = $('view').href + '&word=1'
  message([session.error, session.frameError, session.warning].filter(Boolean).join(' '))
}

form.onsubmit = async event => {
  event.preventDefault()
  if (busy || active || setupIssue(config)) return
  busy = true
  const input = $('mic').checked
  const shared = $('system').checked
  const {base, speech} = profile(config)
  const project = $('project')
  const options = {
    type: 'start', title: $('title').value.trim() || 'Meeting',
    projectId: project.value, projectName: project.value ? project.selectedOptions[0].text : $('name').value.trim(),
    microphone: input, deviceId: $('device').value, sharedAudio: shared, speaker: input && shared ? 'Me' : 'Meeting Speaker',
    sourceId: $('screens').checked && $('target').value === 'tab' ? sourceTab?.id : undefined,
    consent: $('consent').checked, screenshots: $('screens').checked, slides: $('ocr').checked,
    provider: config.provider, endpoint: config.provider === 'custom' ? base : undefined,
    localSpeech: !speech, chunkSeconds: speech ? 45 : 22
  }
  for (const field of form.elements) field.disabled = true
  message('')
  try {
    await rememberPrivacy($('consent'))
    await handle(options)
  } catch (error) {
    for (const field of form.elements) field.disabled = false
    message(error.message)
  } finally {
    busy = false
  }
}

for (const id of ['snapshot','stop','retry','partial']) {
  $(id).onclick = async () => {
    if (id === 'partial' && !confirm('Discard failed audio and use only the saved transcript?')) return
    $(id).disabled = true
    try { await handle({type: id}) } catch (error) { message(error.message) }
    finally { $(id).disabled = false }
  }
}
$('reset').onclick = () => location.reload()
$('project').onchange = projectChanged
$('target').onchange = $('screens').onchange = $('ocr').onchange = describe

async function initialize(lock) {
  if (!lock) return message('A recorder is already open. Use the SessionMind toolbar button to return to it.')
  const tab = await browser.tabs.getCurrent()
  await browser.action.setPopup({popup: ''})
  await browser.storage.session.remove('session')
  await browser.storage.session.set({recorderTab: tab.id})
  await browser.action.setBadgeText({text: ''})
  const history = await meetings()
  const projects = new Map(history.map(m => [m.projectId, m.projectName]))
  $('project').replaceChildren(...Array.from(projects, ([id,name]) => new Option(name,id)), new Option('+ New project',''))
  $('name').value = projects.size ? '' : 'My Project'
  projectChanged()
  chooseTab((await browser.storage.session.get('sourceTab')).sourceTab)
  await restorePrivacy($('consent'))
  await refresh()
  audioControls(describe, message)()
  $('setup').hidden = false
  window.addEventListener('focus', () => {
    if (!active && !busy) refresh().catch(error => message(error.message))
  })
  browser.runtime.onMessage.addListener((command, sender) => {
    if (sender.id !== browser.runtime.id || command.target !== 'recorder' || !active) return
    if (!['snapshot', 'stop', 'retry'].includes(command.type)) return
    return handle(command).then(() => ({ok: true}), error => ({error: error.message}))
  })
  browser.storage.session.onChanged.addListener(changes => {
    if (changes.sourceTab) chooseTab(changes.sourceTab.newValue)
    if (changes.session) render(changes.session.newValue)
  })
  return new Promise(() => {}) // Release the recorder lock when this page unloads.
}
navigator.locks.request('recorder', {ifAvailable: true}, initialize).catch(error => message(error.message))

settingsWidget(() => refresh().catch(error => message(error.message)))
