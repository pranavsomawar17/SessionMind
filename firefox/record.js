import {audioControls} from './audio.js'
import {settingsWidget} from './widget.js'
import {restorePrivacy, rememberPrivacy} from './privacy.js'
import {settings, meetings} from './store.js'
import {profile, providerLabel} from './providers.js'
import {setupIssue} from './api.js'
import {elapsed} from './report.js'
import {handle} from './engine.js'
import {backgroundAvailable, enableBackground} from './tab.js'

const $ = id => document.getElementById(id)
const form = document.querySelector('form')
const popup = location.search === '?popup'
document.body.classList.toggle('popup', popup)
const storage = browser.storage.session
const completed = session => ['ready', 'failed'].includes(session?.phase)
const phases = {recording: 'Recording', draining: 'Finishing transcription', generating: 'Writing report',
  ready: 'Report ready', blocked: 'Transcription paused', failed: 'Report unavailable'}
let config, active, clock
let busy = false
let sourceTab
const shotMessages = {capturing: 'Taking screenshot…', saved: 'Screenshot saved', duplicate: 'Already saved · duplicate skipped'}

async function refreshShortcut() {
  const commands = await browser.commands.getAll()
  const key = commands.find(item => item.name === 'snapshot')?.shortcut
  $('snapshot').textContent = key ? 'Take screenshot · ' + key : 'Take screenshot'
  $('shortcut').textContent = key ? 'Change shortcut' : 'Assign shortcut'
}
browser.commands.onChanged.addListener(refreshShortcut)
refreshShortcut().catch(error => message(error.message))
$('shortcut').onclick = () => browser.commands.openShortcutSettings().catch(error => message(error.message))

function chooseTab(tab) {
  if (busy || active) return
  $('title').value = tab?.title?.slice(0, 160) || 'Meeting'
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
  let issue = setupIssue(config)
  if (!issue && !$('mic').checked) {
    if (!$('system').checked) issue = 'Choose at least one audio source.'
    else if (!sourceTab && !$('loopback').value) issue = 'Select a system input under Advanced or open SessionMind on the meeting tab.'
  }
  $('start').disabled = Boolean(issue)
  $('provider').textContent = providerLabel(config)
  $('hint').textContent = [
    $('system').checked && ($('loopback').value ? 'System records the selected input.' :
      sourceTab ? 'System records playable media from “' + sourceTab.title + '”.' : 'Choose a loopback input or open SessionMind on the meeting tab.'),
    $('mic').checked && 'Your mic can record even when muted on the call.'
  ].filter(Boolean).join(' ')
  const images = $('screens').checked
  const pinned = $('target').value === 'tab'
  $('manual').hidden = images || !sourceTab
  $('targets').hidden = !images
  $('display').hidden = !images || pinned
  $('targetHint').textContent = pinned ?
    (backgroundAvailable() ? 'Only this tab, even when you switch tabs.' : 'For background screenshots, allow website access in the recorder tab.') :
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
    ' Full screenshots are sent for OCR.' : ' Screenshots stay in Firefox.') : '')
}

function chooseProject(existing) {
  $('existing').hidden = !existing
  $('create').hidden = existing
  $('name').required = !existing
  $('oldProject').setAttribute('aria-pressed', existing)
  $('newProject').setAttribute('aria-pressed', !existing)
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
  $('home').hidden = true
  active = session
  $('setup').hidden = true
  $('meeting').hidden = false
  $('meeting').dataset.phase = session.phase
  $('phase').textContent = phases[session.phase]
  $('subject').textContent = session.title
  const update = () => { $('timer').textContent = elapsed(session, session.endedAt || Date.now()) }
  update()
  const live = session.phase === 'recording'
  const done = completed(session)
  $('open').hidden = !popup || done
  $('inputs').hidden = !live
  $('background').hidden = popup || !live || !session.tabScreens || backgroundAvailable()
  for (const kind of ['system', 'microphone']) {
    const toggle = $(kind + 'Toggle')
    toggle.setAttribute('aria-pressed', session[kind])
    const label = kind === 'system' ? 'System' : 'Microphone'
    toggle.textContent = label + (session[kind] ? ' · On' : ' · Off')
    toggle.title = (session[kind] ? 'Stop ' : 'Start ') + label.toLowerCase() + ' audio'
  }
  if (live && !session.microphone) {
    if (!session.system) $('phase').textContent = 'Audio paused'
    else if (session.audioStatus) $('phase').textContent = 'Waiting for tab audio'
  }
  if (live) clock = setInterval(update, 1000)
  const count = (n, label) => n + ' ' + label + (n === 1 ? '' : 's')
  $('stats').textContent = count(session.lines, 'transcript line') + (session.screenshots ?
    ' · ' + count(session.images, 'screenshot') + ' · ' + count(session.skipped || 0, 'duplicate') + ' skipped' : '')
  $('excerpt').textContent = session.summary || session.latest?.text || (live && (session.microphone || session.system) && !session.audioStatus ? 'Listening for speech…' : '')
  $('excerpt').hidden = !$('excerpt').textContent
  $('stop').hidden = !live
  $('shotControls').hidden = !live || !session.screenshots
  const feedback = session.snapshotFeedback
  $('shotResult').textContent = shotMessages[feedback?.state] || ''
  $('shotResult').hidden = !live || !$('shotResult').textContent
  $('retry').hidden = $('partial').hidden = session.phase !== 'blocked'
  $('keep').hidden = done
  $('reset').hidden = $('links').hidden = !done
  $('view').href = 'history.html?id=' + session.id
  $('view').textContent = session.phase === 'ready' ? 'Open report' : 'Review meeting and retry'
  $('word').hidden = session.phase !== 'ready'
  $('word').href = $('view').href + '&word=1'
  message([session.error, live && session.audioIssue, live && session.audioStatus, live && session.frameError, session.warning].filter(Boolean).join(' '))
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
    projectId: $('existing').hidden ? '' : project.value, projectName: !$('existing').hidden ? project.selectedOptions[0].text : $('name').value.trim(),
    microphone: input, deviceId: $('device').value, system: shared, loopback: $('loopback').value,
    sourceId: sourceTab?.id, sourceUrl: sourceTab?.url, sourceTitle: sourceTab?.title,
    manualTab: !$('screens').checked && Boolean(sourceTab),
    tabScreens: $('screens').checked && $('target').value === 'tab',
    consent: $('consent').checked, screenshots: $('screens').checked, slides: $('ocr').checked,
    provider: config.provider, endpoint: config.provider === 'custom' ? base : undefined,
    localSpeech: !speech, chunkSeconds: speech ? 45 : 22
  }
  const enabled = [...form.elements].filter(field => !field.disabled)
  for (const field of enabled) field.disabled = true
  message('')
  try {
    await rememberPrivacy($('consent'))
    if (popup) {
      const token = crypto.randomUUID()
      await storage.set({draft: {token, options, expires: Date.now() + 30000}})
      try {
        await browser.tabs.create({url: browser.runtime.getURL('record.html#' + token)})
      } catch (error) {
        await storage.remove('draft')
        throw error
      }
      window.close()
    } else await handle(options)
  } catch (error) {
    for (const field of enabled) field.disabled = false
    message(error.message)
  } finally {
    busy = false
  }
}

async function command(button, action) {
  button.disabled = true
  try {
    if (!popup) return await handle(action)
    const reply = await browser.runtime.sendMessage({...action, target: 'recorder', id: active.id})
    if (!reply?.ok) message(reply?.error || 'Recorder unavailable.')
  } catch (error) { message(error.message) }
  finally { button.disabled = false }
}

for (const type of ['snapshot','stop','retry','partial']) {
  $(type).onclick = () => {
    if (type === 'partial' && !confirm('Discard failed audio and use only the saved transcript?')) return
    command($(type), {type})
  }
}
for (const kind of ['system', 'microphone']) {
  const button = $(kind + 'Toggle')
  button.onclick = () => command(button, {type: 'input', kind, enabled: !active[kind]})
}
$('allowBackground').onclick = async () => {
  try {
    const granted = await enableBackground()
    if (!granted) return message('Screenshots will pause while the meeting tab is in the background.')
    render(active)
    if (active.phase === 'recording' && active.automaticScreens) await handle({type: 'snapshot'})
  } catch (error) { message(error.message) }
}
$('open').onclick = async () => {
  const {recorderTab} = await storage.get('recorderTab')
  if (recorderTab !== undefined) {
    const tab = await browser.tabs.update(recorderTab, {active: true})
    await browser.windows.update(tab.windowId, {focused: true})
  }
  window.close()
}
$('begin').onclick = () => {
  $('home').hidden = true
  $('setup').hidden = false
  refresh().catch(error => message(error.message))
}
$('newProject').onclick = () => chooseProject(false)
$('oldProject').onclick = () => chooseProject(true)
$('target').onchange = $('screens').onchange = $('ocr').onchange = $('loopback').onchange = describe
$('reset').onclick = async () => {
  if ((await storage.get('session')).session?.id === active.id) await storage.remove(['session', 'recorderTab'])
  if (!popup) window.close()
}

async function setup(tab, options) {
  const projects = new Map((await meetings()).map(m => [m.projectId, m.projectName]))
  $('project').replaceChildren(...Array.from(projects, ([id,name]) => new Option(name,id)))
  $('oldProject').disabled = !projects.size
  $('name').value = options?.projectName || (projects.size ? '' : 'My Project')
  if (options?.projectId) $('project').value = options.projectId
  chooseProject(Boolean(options?.projectId))
  chooseTab(tab)
  if (options) {
    $('title').value = options.title
    $('mic').checked = options.microphone
    $('system').checked = options.system
    $('screens').checked = options.screenshots
    $('target').value = options.tabScreens ? 'tab' : 'display'
    $('ocr').checked = options.slides
    for (const [id, value] of [['device', options.deviceId], ['loopback', options.loopback]]) {
      if (value) $(id).add(new Option('Selected device', value, true, true))
    }
  }
  await restorePrivacy($('consent'))
  await refresh()
  audioControls(describe, message)()
  if (popup) {
    $('source').textContent = tab?.title || 'New meeting'
    $('home').hidden = false
    message('')
  } else $('setup').hidden = false
}

async function toolbar() {
  const [tab] = await browser.tabs.query({active: true, currentWindow: true})
  const {session, recorderTab} = await storage.get(['session', 'recorderTab'])
  if (session) render(session)
  else if (recorderTab !== undefined) {
    $('open').hidden = false
    message('Finish setup in the recorder tab.')
  } else await setup(/^https?:/.test(tab?.url || '') ? tab : undefined)
  storage.onChanged.addListener(changes => {
    if (changes.session) render(changes.session.newValue)
    else if (changes.recorderTab && !changes.recorderTab.newValue && !active) location.reload()
  })
}

// The short-lived handoff is consumed once. Reloading a recorder must never start capture.
async function recorder(lock) {
  if (!lock) return message('A recorder is already open. Use the SessionMind toolbar button to return to it.')
  const {draft} = await storage.get('draft')
  if (!draft || draft.expires < Date.now() || draft.token !== location.hash.slice(1)) {
    return message('Open SessionMind from the toolbar on your meeting tab to start a recording.')
  }
  await storage.remove('draft')
  const {options} = draft
  const tab = await browser.tabs.getCurrent()
  await storage.set({recorderTab: tab.id})
  const source = options.sourceId ? {id: options.sourceId, title: options.sourceTitle, url: options.sourceUrl} : undefined
  const receive = (command, sender) => {
    if (!sender.url?.startsWith(browser.runtime.getURL('')) || command.target !== 'recorder' || !active) return
    if (command.id && command.id !== active.id) return
    if (!['snapshot', 'stop', 'retry', 'input', 'partial'].includes(command.type)) return
    return handle(command).then(() => ({ok: true}), error => ({error: error.message}))
  }
  // Only the recorder with the lock owns the command. It can handle it even
  // while Firefox has suspended the background page or closed the toolbar.
  function shortcut(name) {
    if (name === 'snapshot' && active?.phase === 'recording') {
      handle({type: 'snapshot'}).catch(error => message(error.message))
    }
  }
  browser.commands.onCommand.addListener(shortcut)
  browser.runtime.onMessage.addListener(receive)
  let release
  const finished = new Promise(resolve => { release = resolve })
  function changed(changes) {
    if (!changes.session) return
    const next = changes.session.newValue
    if (next) render(next)
    if (!next || completed(next)) {
      storage.onChanged.removeListener(changed)
      browser.commands.onCommand.removeListener(shortcut)
      browser.runtime.onMessage.removeListener(receive)
      release()
    }
  }
  storage.onChanged.addListener(changed)
  if (options.screenshots && !options.tabScreens) {
    // Firefox needs a fresh user gesture inside the recorder for the native picker.
    await setup(source, options)
    $('start').textContent = 'Choose screen & record'
  } else {
    message('Starting recording…')
    try { await handle(options) }
    catch (error) {
      await setup(source, options)
      message(error.message)
    }
  }
  return finished
}

settingsWidget(() => refresh().catch(error => message(error.message)))
const ready = popup ? toolbar() : navigator.locks.request('recorder', {ifAvailable: true}, recorder)
ready.catch(error => message(error.message))
