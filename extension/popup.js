import {api, server, setupIssue} from './api.js'

const $ = id => document.getElementById(id)
const phases = {
  recording: 'Recording',
  draining: 'Finishing transcription',
  generating: 'Writing report',
  ready: 'Report ready',
  failed: 'Report unavailable',
  blocked: 'Audio upload paused'
}
let status
let tab
let current
let timer

$('home').href = server
$('settings').href = server + '/#settings'

function message(text) {
  $('message').textContent = text || ''
  $('message').hidden = !text
}

async function send(type, options = {}) {
  const reply = await chrome.runtime.sendMessage({target: 'worker', type, ...options})
  if (!reply?.ok) throw new Error(reply?.error || 'Could not contact the recorder.')
}

function checkSetup() {
  const issue = setupIssue(status, $('screens').checked)
  const validTab = /^https?:/.test(tab?.url || '')
  $('start').disabled = Boolean(issue) || !validTab
  message(issue || (!validTab ? 'Open the extension on a meeting website.' : ''))
  const engines = status.providers
  const names = [engines.llm, engines.stt]
  if ($('screens').checked) names.push(engines.vision)
  const local = names.every(engine => engine.provider !== 'groq')
  $('connection').textContent = local ? 'Local' : 'Groq'
  $('engines').textContent = 'Reports · ' + status.analysis + '\nAudio · ' + status.transcription
  if ($('screens').checked) $('engines').textContent += '\nSnapshot text · ' + engines.vision.provider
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
    const [health, projects, tabs, saved] = await Promise.all([
      api('/status', {signal: AbortSignal.timeout(15000)}),
      api('/projects', {signal: AbortSignal.timeout(5000)}),
      chrome.tabs.query({active: true, currentWindow: true}),
      chrome.storage.local.get('projectId')
    ])
    if (current) return
    status = health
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
  $('connection').textContent = session.microphone ? 'Tab + microphone' : 'Tab audio'
  const live = session.phase === 'recording'
  const blocked = session.phase === 'blocked'
  const ready = session.phase === 'ready'
  $('stop').hidden = !live
  $('links').hidden = !ready
  $('reset').hidden = !ready && session.phase !== 'failed'
  $('retry').hidden = !blocked && session.phase !== 'failed' && !session.reportWarning
  $('retry').textContent = blocked ? 'Retry audio uploads' : 'Retry report'
  $('partial').hidden = !blocked
  $('view').href = server + '/api/reports/' + session.id + '/html'
  $('word').href = server + '/api/reports/' + session.id + '/docx'
  let excerpt = 'Listening for speech…'
  if (session.latest) excerpt = session.latest.speaker + ' · ' + session.latest.text
  if (ready) excerpt = session.summary
  $('excerpt').textContent = excerpt
  $('excerpt').hidden = !ready && !live && !session.latest
  updateTime()
  if (live) timer = setInterval(updateTime, 1000)
  const unit = session.unsent === 1 ? ' segment' : ' segments'
  const missing = session.unsent ? session.unsent + ' audio' + unit + ' waiting for retry. ' : ''
  message(missing + [session.error, session.warning, session.reportWarning].filter(Boolean).join(' '))
}

$('mic').onchange = async () => {
  if ($('mic').checked) {
    const permission = await navigator.permissions.query({name: 'microphone'})
    if (permission.state !== 'granted') {
      $('mic').checked = false
      await chrome.tabs.create({url: chrome.runtime.getURL('microphone.html')})
      return
    }
  }
  $('micFields').hidden = !$('mic').checked
}
$('project').onchange = updateProject
$('screens').onchange = checkSetup

$('setup').onsubmit = async event => {
  event.preventDefault()
  $('start').disabled = true
  $('start').textContent = 'Starting…'
  message('')
  try {
    await send('start', {
      tabId: tab.id,
      title: $('title').value.trim() || 'Meeting',
      projectId: Number($('project').value),
      projectName: $('projectName').value.trim(),
      chunkSeconds: status.chunk_seconds,
      microphone: $('mic').checked,
      speaker: $('name').value.trim(),
      screenshots: $('screens').checked
    })
  } catch (error) {
    message(error.message)
  } finally {
    $('start').disabled = false
    $('start').textContent = 'Start recording'
  }
}

for (const type of ['stop', 'partial', 'reset', 'retry']) {
  $(type).onclick = async () => {
    if (type === 'retry' && !current) return setup()
    if (type === 'partial' && !confirm('Discard unsent segments and report only on the saved transcript?')) return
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
