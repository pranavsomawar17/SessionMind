import {audioConstraints} from './audio.js'
export function notify(session) {
  return chrome.runtime.sendMessage({target: 'worker', type: 'progress', session})
}

export async function capture(options, streams, resources) {
  let tab
  if (options.streamId) {
    const mandatory = {chromeMediaSource: 'tab', chromeMediaSourceId: options.streamId}
    tab = await navigator.mediaDevices.getUserMedia({
      audio: options.system ? {mandatory} : false,
      video: options.screenshots && !options.displayId ? {mandatory: {...mandatory, maxFrameRate: 2}} : false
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
  let display = tab
  if (options.displayId) {
    display = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {mandatory: {chromeMediaSource: 'desktop', chromeMediaSourceId: options.displayId, maxFrameRate: 2}}
    })
    resources.push(() => display.getTracks().forEach(track => track.stop()))
  }
  if (options.microphone) {
    const mic = await navigator.mediaDevices.getUserMedia(audioConstraints(options.deviceId))
    streams.push({stream: mic, speaker: options.speaker || 'Me'})
  }
  return display
}
