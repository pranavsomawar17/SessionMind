import {useTab, tabInput} from './tab.js'

// Screen sharing supplies pictures only. Audio always has its own on/off control.
export async function capture(options, streams, resources, controller = {}) {
  let display
  if (options.manualTab) {
    // An unavailable manual target must not block microphone-only recording.
    try { display = await useTab(options.sourceId, options.sourceUrl, resources) }
    catch (error) { display = async () => { throw error } }
  } else if (options.screenshots) {
    if (options.tabScreens) display = await useTab(options.sourceId, options.sourceUrl, resources)
    else {
      display = await navigator.mediaDevices.getDisplayMedia({video: true, audio: false})
      resources.push(() => display.getTracks().forEach(track => track.stop()))
    }
  }
  controller.open = async kind => {
    const system = kind === 'system'
    const deviceId = system ? options.loopback : options.deviceId
    if (system && !deviceId) {
      if (!Number.isInteger(options.sourceId)) throw new Error('Open the toolbar on a meeting page or choose a loopback input.')
      return tabInput(options, controller)
    }
    const stream = await navigator.mediaDevices.getUserMedia({audio: {
      echoCancellation: !system, ...(deviceId ? {deviceId: {exact: deviceId}} : {})
    }})
    return {kind, stream, speaker: system ? 'Meeting Speaker' : 'Me'}
  }
  const errors = []
  for (const kind of ['microphone', 'system']) {
    if (!options[kind]) continue
    try { streams.push(await controller.open(kind)) }
    catch (error) { errors.push((kind === 'system' ? 'System' : 'Microphone') + ' unavailable. ' + error.message) }
  }
  controller.issue = errors.join(' ')
  if (!streams.length) throw new Error(controller.issue || 'Select an audio source.')
  return display
}

const badges = {capturing: '…', saved: '✓', duplicate: 'DUP', error: '!'}
let resetBadge

export async function notify(session) {
  await browser.storage.session.set({session})
  clearTimeout(resetBadge)
  const live = session.phase === 'recording'
  const feedback = session.snapshotFeedback
  const remaining = feedback && feedback.at + 2600 - Date.now()
  if (live && remaining > 0) {
    await browser.action.setBadgeText({text: badges[feedback.state]})
    resetBadge = setTimeout(() => browser.action.setBadgeText({text: 'REC'}), remaining)
  } else {
    const text = live ? 'REC' : ['draining','generating'].includes(session.phase) ? '…' : ''
    await browser.action.setBadgeText({text})
  }
}
