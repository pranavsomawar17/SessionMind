import {useTab} from './tab.js'
// The browser picker decides which tracks are available. Never switch to
// the microphone because the user shared a window without a sound track.
export async function capture(options, streams, resources) {
  let display
  const pinned = options.screenshots && Number.isInteger(options.sourceId)
  if ((options.screenshots && !pinned) || options.sharedAudio) {
    display = await navigator.mediaDevices.getDisplayMedia({video: true, audio: options.sharedAudio})
    resources.push(() => display.getTracks().forEach(track => track.stop()))
    if (options.sharedAudio) {
      if (!display.getAudioTracks().length) {
        throw new Error('Firefox supplied no shared audio. Choose a microphone or a system audio input instead.')
      }
      streams.push({stream: display, speaker: 'Meeting Speaker'})
    }
  }
  if (options.microphone) {
    const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, ...(options.deviceId ? {deviceId: {exact: options.deviceId}} : {})}})
    streams.push({stream, speaker: options.speaker || 'Meeting Speaker'})
  }
  if (!streams.length) throw new Error('Select an audio source.')
  if (pinned) return useTab(options.sourceId, resources)
  return display
}

export async function notify(session) {
  await browser.storage.session.set({session})
  await browser.action.setPopup({popup: 'live.html'})
  const text = session.phase === 'recording' ? 'REC' : ['draining','generating'].includes(session.phase) ? '…' : ''
  await browser.action.setBadgeText({text})
}
