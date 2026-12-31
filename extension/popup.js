import {audioControls} from './audio.js'
import {settingsWidget} from './widget.js'
import {restorePrivacy, rememberPrivacy} from './privacy.js'
import {profile, providerLabel} from './providers.js'
import {setupIssue} from './api.js'
import {settings, meetings} from './store.js'

const $ = id => document.getElementById(id)
const phases = {
  recording: 'Recording',
  draining: 'Finishing transcription',
  generating: 'Writing report',
  ready: 'Report ready',
  failed: 'Report unavailable',
  blocked: 'Transcription paused'
}
let status
let tab
let current
let timer

function message(text) {
  $('message').textContent = text || ''
  $('message').hidden = !text
}

async function send(type, options = {}) {
  const reply = await chrome.runtime.sendMessage({target: 'worker', type, ...options})
  if (!reply?.ok) throw new Error(reply?.error || 'Could not contact the recorder.')
}

function checkSetup() {
  const issue = setupIssue(status) || (!$('mic').checked && !$('system').checked ? 'Choose at least one audio source.' : '')
  const validTab = /^https?:/.test(tab?.url || '')
  $('start').disabled = Boolean(issue) || !validTab
  message(issue || (!validTab ? 'Open the extension on a meeting website.' : ''))
  const local = status.provider === 'ollama'
  const name = providerLabel(status)
  $('connection').textContent = local ? 'On device' : name
  $('engines').textContent = $('disclosure').textContent = ''
  $('targets').hidden = !$('screens').checked
  $('slideToggle').hidden = true
  if (issue) return
  const {base, model, speech, vision} = profile(status)
  $('engines').textContent = 'Reports · ' + model + '\nAudio · ' + (speech || 'Whisper Base in Chrome')
  $('snapshotLabel').textContent = '▣ Screen share · ' + (status.snapshotSeconds ? 'Every ' + status.snapshotSeconds + 's' : 'Manual')
  $('slideToggle').hidden = !vision || !$('screens').checked
  $('slideLabel').textContent = 'Read slide text with ' + name
  if ($('slideToggle').hidden) $('slides').checked = false
  const target = status.provider === 'custom' ? base : name
  $('disclosure').textContent = (speech ? '' : 'Chrome transcribes audio. ') + target +
    ' receives ' + (speech ? 'audio, ' : '') + 'meeting title, transcript and recent project context.'
  if ($('screens').checked) $('disclosure').textContent += $('slides').checked
    ? ' This also sends full tab screenshots.' : ' Snapshots stay in Chrome.'
  if ($('system').checked) $('disclosure').textContent += ' System records sound from the original tab.'
  $('disclosure').textContent += ' History is saved in Chrome.'
}

function updateProject() {
  const create = !$('project').value
  $('newProject').hidden = !create
  $('projectName').required = create
}

async function setup() {
  $('loading').hidden = false
  $('setup').hidden = true
  $('meeting').hidden = true
  $('connection').textContent = ''
  $('setup').reset()
  $('micFields').hidden = true
  $('retry').textContent = 'Reconnect'
  for (const id of ['retry', 'partial', 'reset']) $(id).hidden = true
  message('')
  try {
    const [config, history, tabs, saved] = await Promise.all([
      settings(), meetings(),
      chrome.tabs.query({active: true, currentWindow: true}),
      chrome.storage.local.get('projectId')
    ])
    if (current) return
    const projects = Array.from(new Map(history.map(m => [m.projectId, {name: m.projectName, id: m.projectId}])).values())
    await restorePrivacy($('consent'))
    status = config
    tab = tabs[0]
    $('tab').textContent = tab?.title || 'No website selected'
    $('title').value = (tab?.title || 'Meeting').slice(0, 160)
    $('project').replaceChildren(...projects.map(p => new Option(p.name, p.id)), new Option('+ New project', ''))
    if (projects.some(p => p.id === saved.projectId)) $('project').value = saved.projectId
    $('projectName').value = projects.length ? '' : 'My Project'
    updateProject()
    $('setup').hidden = false
    checkSetup()
  } catch (error) {
    message(error.message)
    $('connection').textContent = 'Disconnected'
    $('retry').hidden = false
  } finally {
    $('loading').hidden = true
  }
}

function updateTime() {
  const seconds = Math.max(0, Math.floor(((current.endedAt || Date.now()) - current.startedAt) / 1000))
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60]
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600))
  $('timer').textContent = parts.map(n => String(n).padStart(2, '0')).join(':')
}

function render(session) {
  clearInterval(timer)
  current = session
  if (!session) return setup()
  $('loading').hidden = true
  $('setup').hidden = true
  $('meeting').hidden = false
  $('meeting').dataset.phase = session.phase
  $('phase').textContent = phases[session.phase]
  $('meetingTitle').textContent = session.title
  const counts = [session.lines + (session.lines === 1 ? ' transcript line' : ' transcript lines')]
  if (session.screenshots) counts.push(session.images + (session.images === 1 ? ' snapshot' : ' snapshots'))
  $('stats').textContent = counts.join(' · ')
  $('connection').textContent = (session.provider === 'ollama' ? 'Local · ' : providerLabel(session) + ' · ') + (session.system === false ? 'Mic' : session.microphone ? 'Tab + mic' : 'Tab audio')
  const live = session.phase === 'recording'
  const blocked = session.phase === 'blocked'
  const ready = session.phase === 'ready'
  $('snapshot').hidden = !live || !session.screenshots
  if (session.skipped) $('stats').textContent += ' · ' + session.skipped + ' duplicates skipped'
  $('stop').hidden = !live
  $('links').hidden = !ready
  $('reset').hidden = !ready && session.phase !== 'failed'
  $('retry').hidden = !blocked && session.phase !== 'failed'
  $('retry').textContent = blocked ? 'Retry transcription' : 'Retry report'
  $('partial').hidden = !blocked
  $('view').href = 'history.html?id=' + session.id
  $('word').href = $('view').href + '&word=1'
  let excerpt = 'Listening for speech…'
  if (session.latest) excerpt = session.latest.speaker + ' · ' + session.latest.text
  if (ready) excerpt = session.summary
  $('excerpt').textContent = excerpt
  $('excerpt').hidden = !ready && !live && !session.latest
  updateTime()
  if (live) timer = setInterval(updateTime, 1000)
  const unit = session.unsent === 1 ? ' segment' : ' segments'
  const missing = session.unsent ? session.unsent + ' audio' + unit + ' waiting for retry. ' : ''
  message(missing + [session.error, session.frameError, session.warning].filter(Boolean).join(' '))
}

audioControls(checkSetup, message)
$('project').onchange = updateProject
$('screens').onchange = $('slides').onchange = () => {
  checkSetup()
}

$('setup').onsubmit = async event => {
  event.preventDefault()
  $('start').disabled = true
  $('start').textContent = 'Starting…'
  message('')
  try {
    if ($('mic').checked && (await navigator.permissions.query({name: 'microphone'})).state !== 'granted') {
      await chrome.tabs.create({url: chrome.runtime.getURL('microphone.html')})
      return
    }
    await rememberPrivacy($('consent'))
    await send('start', {
      tabId: tab.id,
      title: $('title').value.trim() || 'Meeting',
      projectId: $('project').value,
      projectName: $('project').value ? $('project').selectedOptions[0].text : $('projectName').value.trim(),
      provider: status.provider,
      endpoint: status.provider === 'custom' ? profile(status).base : undefined,
      localSpeech: !profile(status).speech,
      chunkSeconds: profile(status).speech ? 45 : 22,
      consent: $('consent').checked,
      slides: $('slides').checked,
      microphone: $('mic').checked, system: $('system').checked, deviceId: $('device').value,
      speaker: $('name').value.trim(),
      pickDisplay: $('screens').checked && $('target').value === 'picker',
      screenshots: $('screens').checked
    })
  } catch (error) {
    message(error.message)
  } finally {
    $('start').disabled = false
    $('start').textContent = 'Start recording'
  }
}

for (const type of ['snapshot', 'stop', 'partial', 'reset', 'retry']) {
  $(type).onclick = async () => {
    if (type === 'retry' && !current) return setup()
    if (type === 'partial' && !confirm('Discard unprocessed segments and report only on the saved transcript?')) return
    $(type).disabled = true
    try {
      await send(type)
    } catch (error) {
      message(error.message)
    } finally {
      $(type).disabled = false
    }
  }
}

chrome.storage.session.onChanged.addListener(changes => {
  if (changes.session) render(changes.session.newValue)
})

try {
  await send('status')
  const {session} = await chrome.storage.session.get('session')
  await render(session)
} catch (error) {
  $('loading').hidden = true
  message(error.message)
}

settingsWidget(async () => {
  if (current) return
  status = await settings()
  checkSetup()
})
