export function notify(session) {
  return chrome.runtime.sendMessage({target: 'worker', type: 'progress', session})
}

export async function capture(options, streams, resources) {
  const mandatory = {chromeMediaSource: 'tab', chromeMediaSourceId: options.streamId}
  const tab = await navigator.mediaDevices.getUserMedia({
    audio: {mandatory},
    video: options.screenshots ? {mandatory: {...mandatory, maxFrameRate: 2}} : false
  })
  streams.push({stream: tab, speaker: 'Meeting Speaker'})
  // Chrome redirects captured tab sound to the stream. Restore it for the listener.
  const playback = new AudioContext()
  resources.push(() => playback.close())
  playback.createMediaStreamSource(tab).connect(playback.destination)
  await playback.resume()
  if (options.microphone) {
    const mic = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true}})
    streams.push({stream: mic, speaker: options.speaker || 'Me'})
  }
  return tab
}
