import {useTab, tabInput} from './tab.js'

// Screen sharing supplies pictures only. Audio always has its own on/off control.
export async function capture(options, streams, resources, controller = {}) {
  let display
  if (options.screenshots) {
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

export async function notify(session) {
  await browser.storage.session.set({session})
  const text = session.phase === 'recording' ? 'REC' : ['draining','generating'].includes(session.phase) ? '…' : ''
  await browser.action.setBadgeText({text})
}
