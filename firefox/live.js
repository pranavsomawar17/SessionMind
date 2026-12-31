import {elapsed} from './report.js'
import {settingsWidget} from './widget.js'

const $ = id => document.getElementById(id)
const phases = {recording: 'Recording', draining: 'Transcribing', generating: 'Writing report',
  ready: 'Report ready', failed: 'Report unavailable', blocked: 'Transcription paused'}
let timer
function message(text) {
  $('message').hidden = !text
  $('message').textContent = text
}

function render(session) {
  clearInterval(timer)
  $('meeting').hidden = !session
  if (!session) return message('Recorder closed.')
  const live = session.phase === 'recording'
  $('meeting').dataset.phase = session.phase
  $('phase').textContent = phases[session.phase]
  $('title').textContent = session.title
  const update = () => { $('timer').textContent = elapsed(session, session.endedAt || Date.now()) }
  update()
  if (live) timer = setInterval(update, 1000)
  const count = (n, label) => n + ' ' + label + (n === 1 ? '' : 's')
  $('stats').textContent = count(session.lines, 'line') + (session.screenshots ?
    ' · ' + count(session.images, 'screenshot') + ' · ' + (session.skipped || 0) + ' skipped' : ' · Screenshots off')
  $('excerpt').textContent = session.summary || session.latest?.text || (live ? 'Listening for speech…' : '')
  $('excerpt').hidden = !$('excerpt').textContent
  $('snapshot').hidden = !live || !session.screenshots
  $('stop').hidden = !live
  $('retry').hidden = session.phase !== 'blocked'
  $('view').hidden = !['ready', 'failed'].includes(session.phase)
  $('view').href = 'history.html?id=' + session.id
  message([session.error, session.frameError, session.warning].filter(Boolean).join(' '))
}
for (const type of ['snapshot', 'stop', 'retry']) {
  $(type).onclick = async () => {
    $(type).disabled = true
    try {
      const reply = await browser.runtime.sendMessage({target: 'recorder', type})
      if (!reply?.ok) message(reply?.error || 'Recorder unavailable.')
    } catch (error) { message(error.message) }
    finally { $(type).disabled = false }
  }
}
$('open').onclick = async () => {
  const {recorderTab} = await browser.storage.session.get('recorderTab')
  if (recorderTab === undefined) return window.close()
  const tab = await browser.tabs.update(recorderTab, {active: true})
  await browser.windows.update(tab.windowId, {focused: true})
  window.close()
}
settingsWidget(() => message('Settings saved for the next recording.'))
browser.storage.session.onChanged.addListener(changes => {
  if (changes.session) render(changes.session.newValue)
})
render((await browser.storage.session.get('session')).session)
