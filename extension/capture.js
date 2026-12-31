import {audioConstraints} from './audio.js'
export function notify(session) {
  return chrome.runtime.sendMessage({target: 'worker', type: 'progress', session})
}

export async function capture(options, streams, resources) {
  let tab
    if (options.system || options.screenshots) {
    const mandatory = {chromeMediaSource: 'tab', chromeMediaSourceId: options.streamId}
    tab = await navigator.mediaDevices.getUserMedia({
      audio: options.system ? {mandatory} : false,
      video: options.screenshots ? {mandatory: {...mandatory, maxFrameRate: 2}} : false
    })
  resources.push(() => tab.getTracks().forEach(track => track.stop()))
  }
    if (options.system) {
    streams.push({stream: tab, speaker: 'Meeting Speaker'})
    // Chrome redirects captured tab sound to the stream. Restore it for the listener.
    const playback = new AudioContext()
    resources.push(() => playback.close())
    playback.createMediaStreamSource(tab).connect(playback.destination)
  await playback.resume()
  }
  if (options.microphone) {
    const mic = await navigator.mediaDevices.getUserMedia(audioConstraints(options.deviceId))
    streams.push({stream: mic, speaker: options.speaker || 'Me'})
  }
  return tab
}
