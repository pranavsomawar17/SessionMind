import {migrateHistory} from './store.js'

chrome.runtime.onInstalled.addListener(({reason}) => {
  if (reason === 'update') migrateHistory().catch(() => console.warn('Meeting migration did not finish.'))
})

// Only the recorder owns live streams. The worker can sleep between messages.
const recorderURL = chrome.runtime.getURL('recorder.html')
const badges = {
  recording: ['REC', '#be2547'],
  draining: ['…', '#465ACF'],
  generating: ['…', '#465ACF'],
  ready: ['✓', '#007962'],
  blocked: ['!', '#b55310'],
  failed: ['!', '#b55310']
}

async function save(session) {
  const [text, color] = badges[session?.phase] || ['', '#465ACF']
  await chrome.storage.session.set({session})
  await chrome.action.setBadgeBackgroundColor({color})
  await chrome.action.setBadgeText({text})
}

async function hasRecorder() {
  const matches = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [recorderURL]
  })
  return matches.length > 0
}

async function ensureRecorder() {
  if (await hasRecorder()) return
  await chrome.offscreen.createDocument({
    url: 'recorder.html',
    reasons: ['USER_MEDIA'],
    justification: 'Record meeting audio and optional tab snapshots while the popup is closed.'
  })
}

async function command(message) {
  const response = await chrome.runtime.sendMessage({...message, target: 'recorder'})
  if (!response?.ok) throw new Error(response?.error || 'Recorder unavailable. Try again.')
}

function chooseDisplay() {
  return new Promise((resolve, reject) => {
    chrome.desktopCapture.chooseDesktopMedia(['tab', 'window', 'screen'], id => {
      const error = chrome.runtime.lastError
      if (!id || error) reject(new Error(error?.message || 'Sharing cancelled.'))
      else resolve(id)
    })
  })
}

async function handle(message, sender) {
  if (sender.url === recorderURL && message.type === 'progress') {
    if (message.session.phase === 'recording' && !message.session.lines) {
      await chrome.storage.local.set({projectId: message.session.projectId})
    }
    await save(message.session)
    if (['ready', 'failed'].includes(message.session.phase)) await chrome.offscreen.closeDocument()
    return
  }
  if (sender.url?.startsWith(chrome.runtime.getURL('history.html') + '?') && message.type === 'deleted') {
    const {session} = await chrome.storage.session.get('session')
    if (session?.id === message.id && ['ready', 'failed'].includes(session.phase)) await save(null)
    return
  }
  if (sender.url !== chrome.runtime.getURL('popup.html')) return
  const {session} = await chrome.storage.session.get('session')
  if (message.type === 'status') {
    if (session && !['ready', 'failed'].includes(session.phase) && !await hasRecorder()) {
      await save({...session, phase: 'failed', error: 'Recording interrupted. Retry with the transcript already saved.'})
    }
    return
  }
  if (message.type === 'reset') {
    if (['ready', 'failed'].includes(session?.phase)) await save(null)
    return
  }
  if (message.type === 'start') {
    if (session) throw new Error('A meeting is already open.')
    const [tab] = await chrome.tabs.query({active: true, lastFocusedWindow: true})
    if (tab?.id !== message.tabId || !/^https?:/.test(tab?.url || '')) {
      throw new Error('Open SessionMind from the meeting tab.')
    }
    await ensureRecorder()
    try {
      if (!message.microphone && !message.system) throw new Error('Select an audio source.')
      const displayId = message.screenshots && message.pickDisplay ? await chooseDisplay() : undefined
      const needsTab = message.system || (message.screenshots && !displayId)
      const streamId = needsTab ? await chrome.tabCapture.getMediaStreamId({targetTabId: tab.id}) : undefined
      await command({...message, streamId, displayId})
    } catch (error) {
      if (await hasRecorder()) await chrome.offscreen.closeDocument()
      throw error
    }
  } else if (message.type === 'retry' && session?.phase === 'failed') {
    await ensureRecorder()
    await command({type: 'rebuild', session})
  } else if (['snapshot', 'stop', 'retry', 'partial'].includes(message.type) && session) {
    await command(message)
  }
}

// Serialize popup actions across windows, allowing recorder progress during startup.
let actions = Promise.resolve()
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target !== 'worker') return
  const run = () => handle(message, sender)
  let pending
  if (sender.url === recorderURL) {
    pending = run()
  } else {
    pending = actions.then(run)
    actions = pending.catch(() => {})
  }
  pending.then(() => respond({ok: true}), error => respond({error: error.message}))
  return true
})

chrome.commands.onCommand.addListener(async type => {
  if (type !== 'snapshot') return
  const {session} = await chrome.storage.session.get('session')
  if (session?.phase === 'recording' && session.screenshots) {
    await command({type}).catch(() => {})
  }
})
