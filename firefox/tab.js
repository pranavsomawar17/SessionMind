// Firefox exposes captureTab only in extension contexts created after the
// optional grant. Refresh the API context without reloading the live recorder.
let frame
function tabAPI() {
  return frame?.contentWindow?.browser?.tabs ?? browser.tabs
}

export function backgroundAvailable() {
  return typeof tabAPI().captureTab === 'function'
}

export async function enableBackground() {
  const granted = await browser.permissions.request({origins: ['<all_urls>']})
  if (!granted) return false
  if (!backgroundAvailable()) {
    frame?.remove()
    frame = document.createElement('iframe')
    frame.hidden = true
    frame.src = 'frames.html'
    await new Promise((resolve, reject) => {
      frame.onload = resolve
      frame.onerror = () => reject(new Error('Could not initialize tab screenshots.'))
      document.body.append(frame)
    })
  }
  return backgroundAvailable()
}

// The target comes from the toolbar gesture. Never follow focus or a navigation.
export async function selectedFrame(source, tabs, background = typeof tabs.captureTab === 'function') {
  async function check() {
    const tab = await tabs.get(source.id)
    if (tab.url !== source.url || tab.windowId !== source.windowId || tab.discarded) {
      throw new Error('Meeting tab changed. Restart sharing on the intended page.')
    }
    if (!background && !tab.active) {
      throw new Error('Return to the selected meeting tab or allow background screenshots in the recorder.')
    }
  }
  await check()
  const uri = background ? await tabs.captureTab(source.id, {format: 'png'}) :
    await tabs.captureVisibleTab(source.windowId, {format: 'png'})
  await check()
  const image = new Image()
  image.src = uri
  await image.decode()
  return image
}

export async function useTab(id, url, resources) {
  const tab = await browser.tabs.get(id)
  if (!/^https?:/.test(url || '') || tab.url !== url) throw new Error('Reopen SessionMind on the meeting tab.')
  let navigated = false
  const changed = (tabId, change) => {
    if (tabId === id && change.status === 'loading') navigated = true
  }
  browser.tabs.onUpdated.addListener(changed)
  resources.push(() => browser.tabs.onUpdated.removeListener(changed))
  return async () => {
    if (navigated) throw new Error('Tab navigation stopped screenshots. Start a new meeting to share this page.')
    // A previously opened extension context can keep an outdated API surface.
    const allowed = backgroundAvailable() && await browser.permissions.contains({origins: ['<all_urls>']})
    const frame = await selectedFrame(tab, tabAPI(), allowed)
    if (navigated) throw new Error('Tab changed during capture.')
    return frame
  }
}

// Only the recorder owns this connection. Firefox ports carry binary data directly.
export async function tabInput(options, controller) {
  const {sourceId: tabId, sourceUrl, chunkSeconds} = options
  const tab = await browser.tabs.get(tabId)
  if (tab.url !== sourceUrl || !/^https?:/.test(sourceUrl)) throw new Error('Open SessionMind on the meeting tab again.')
  await browser.scripting.executeScript({target: {tabId}, files: ['listen.js']})
  const port = browser.tabs.connect(tabId, {name: 'meeting-audio', frameId: 0})
  let closing = false
  let resolve
  const closed = new Promise(done => { resolve = done })
  const source = {
    kind: 'system', speaker: 'Meeting Speaker',
    start() { port.postMessage({type: 'start', sourceUrl, chunkSeconds}) },
    async close() {
      closing = true
      try { port.postMessage({type: 'stop'}) } catch { return }
      const timer = setTimeout(resolve, 4000)
      await closed
      clearTimeout(timer)
      port.disconnect()
    }
  }
  port.onMessage.addListener(data => {
    if (data.type === 'closed') resolve()
    if (data.type === 'status' && !closing) controller.status(source, data.message)
    if (data.type === 'audio' && data.bytes?.byteLength > 0) {
      controller.enqueue(new Blob([data.bytes], {type: 'audio/webm;codecs=opus'}), source.speaker, data.startedAt)
    }
  })
  port.onDisconnect.addListener(() => {
    resolve()
    if (!closing) controller.lost(source, 'Tab audio disconnected. Check the meeting tab or select a loopback input.')
  })
  return source
}
