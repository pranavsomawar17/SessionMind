import {api, post} from './api.js'

let session
let playback
let rotation
let snapshots
let snapshotUpload
let progress = Promise.resolve()
const streams = []
const recorders = new Set()
const pending = new Set()
const failed = []
const queue = []
const maxParallel = 2

function publish(changes) {
  session = {...session, ...changes}
  const message = {target: 'worker', type: 'progress', session}
  progress = progress.catch(() => {}).then(() => chrome.runtime.sendMessage(message))
  return progress
}

async function upload(chunk) {
  const body = new FormData()
  body.append('audio', chunk.blob, 'meeting.webm')
  body.append('started_at', String(chunk.startedAt / 1000))
  body.append('speaker', chunk.speaker)
  body.append('chunk_id', chunk.id)
  try {
    const result = await api('/meetings/' + session.id + '/audio', {
      method: 'POST', body, signal: AbortSignal.timeout(600000)
    })
    const lines = result.segments || []
    if (lines.length) {
      const last = lines.at(-1)
      const changes = {lines: session.lines + lines.length}
      if (!session.latest || last.timestamp >= session.latest.timestamp) {
        changes.latest = {timestamp: last.timestamp, text: last.text.slice(-260), speaker: last.speaker}
      }
      publish(changes)
    }
  } catch (error) {
    failed.push(chunk)
    publish({error: error.message, unsent: failed.length})
  }
}

function pump() {
  while (pending.size < maxParallel && queue.length) {
    const job = upload(queue.shift()).finally(() => {
      pending.delete(job)
      pump()
    })
    pending.add(job)
  }
  if (queue.length + failed.length >= 120 && session.phase === 'recording') {
    finish('Recording stopped because transcription fell behind.')
  }
}

// Each upload needs a WebM header. A MediaRecorder timeslice alone can omit it.
function recordSegment({stream, speaker}) {
  const audio = new MediaStream(stream.getAudioTracks())
  const recorder = new MediaRecorder(audio, {mimeType: 'audio/webm;codecs=opus'})
  const startedAt = Date.now()
  const stopped = new Promise(resolve => {
    recorder.onstop = () => {
      recorders.delete(entry)
      resolve()
    }
  })
  const entry = {recorder, stopped}
  recorder.ondataavailable = event => {
    if (!event.data.size) return
    queue.push({id: crypto.randomUUID(), blob: event.data, startedAt, speaker})
    pump()
  }
  recorder.onerror = () => finish('The recorder encountered an audio error.')
  recorder.start()
  recorders.add(entry)
}

function rotate() {
  for (const {recorder} of recorders) {
    if (recorder.state === 'recording') recorder.stop()
  }
  for (const source of streams) recordSegment(source)
}

async function uploadSnapshot(video) {
  const timestamp = Date.now() / 1000
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(1280, video.videoWidth)
  canvas.height = Math.round(video.videoHeight * canvas.width / video.videoWidth)
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
  const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.75))
  if (!image) throw new Error('Unable to capture the tab image.')
  const body = new FormData()
  body.append('image', image, 'tab.jpg')
  body.append('timestamp', String(timestamp))
  await api('/meetings/' + session.id + '/screenshot', {method: 'POST', body, signal: AbortSignal.timeout(650000)})
  publish({images: session.images + 1})
}

function watchVideo(stream) {
  const video = document.createElement('video')
  video.muted = true
  video.srcObject = stream
  const capture = () => {
    if (session.phase !== 'recording' || snapshotUpload || !video.videoWidth) return
    snapshotUpload = uploadSnapshot(video)
      .catch(() => publish({warning: 'Some snapshots could not be saved.'}))
      .finally(() => { snapshotUpload = null })
  }
  video.play().then(capture).catch(() => publish({warning: 'Snapshots unavailable.'}))
  snapshots = setInterval(capture, 30000)
}

function releaseMedia() {
  clearInterval(rotation)
  clearInterval(snapshots)
  for (const {stream} of streams) {
    for (const track of stream.getTracks()) track.stop()
  }
  playback?.close()
}

async function start(options) {
  const mandatory = {chromeMediaSource: 'tab', chromeMediaSourceId: options.streamId}
  const tab = await navigator.mediaDevices.getUserMedia({
    audio: {mandatory},
    video: options.screenshots ? {mandatory: {...mandatory, maxFrameRate: 2}} : false
  })
  streams.push({stream: tab, speaker: 'Meeting Speaker'})
  // Chrome redirects captured tab sound to the stream. Restore it for the listener.
  playback = new AudioContext()
  playback.createMediaStreamSource(tab).connect(playback.destination)
  await playback.resume()
  if (options.microphone) {
    const mic = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true}})
    streams.push({stream: mic, speaker: options.speaker || 'Me'})
  }
  const projectId = options.projectId || (await post('/projects', {name: options.projectName})).id
  const meeting = await post('/meetings', {project_id: projectId, title: options.title})
  session = {
    id: meeting.id, projectId, title: meeting.title, phase: 'recording', startedAt: Date.now(),
    lines: 0, images: 0, unsent: 0, microphone: options.microphone, screenshots: options.screenshots
  }
  for (const source of streams) {
    const track = source.stream.getAudioTracks()[0]
    track.onended = () => finish('The audio source closed.')
    if (track.readyState === 'ended') return finish('The audio source closed.')
  }
  rotate()
  rotation = setInterval(() => {
    try {
      rotate()
    } catch {
      finish('Chrome could not continue recording.')
    }
  }, Math.max(5, options.chunkSeconds) * 1000)
  if (options.screenshots) watchVideo(tab)
  await publish({})
}

async function generate() {
  await publish({phase: 'generating', error: '', unsent: 0, reportWarning: ''})
  try {
    const report = await api('/meetings/' + session.id + '/end', {method: 'POST'})
    await publish({
      phase: 'ready', summary: report.executive_summary?.slice(0, 420),
      reportWarning: (report.warnings || []).join(' ')
    })
  } catch (error) {
    await publish({phase: 'failed', error: error.message})
  }
}

async function drain() {
  pump()
  while (pending.size) await Promise.all([...pending])
  await snapshotUpload
  if (failed.length) {
    await publish({phase: 'blocked', unsent: failed.length})
  } else {
    await generate()
  }
}

async function finish(warning) {
  if (session?.phase !== 'recording') return
  publish({phase: 'draining', endedAt: Date.now(), warning: warning || session.warning})
  clearInterval(rotation)
  clearInterval(snapshots)
  const finalSegments = [...recorders].map(({recorder, stopped}) => {
    if (recorder.state !== 'inactive') recorder.stop()
    return stopped
  })
  releaseMedia()
  await Promise.all(finalSegments)
  await drain()
}

async function handle(message) {
  if (message.type === 'start') {
    try {
      await start(message)
    } catch (error) {
      releaseMedia()
      throw error
    }
  } else if (message.type === 'rebuild') {
    session = message.session
    generate()
  } else if (message.type === 'stop') {
    finish()
  } else if (session?.phase === 'blocked') {
    if (message.type === 'retry') {
      publish({phase: 'draining', error: '', unsent: 0})
      queue.push(...failed.splice(0))
      drain()
    } else if (message.type === 'partial') {
      session.warning = 'Report excludes ' + failed.length + ' unsent audio segments.'
      generate()
    }
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target !== 'recorder') return
  handle(message).then(() => respond({ok: true}), error => respond({error: error.message}))
  return true
})
