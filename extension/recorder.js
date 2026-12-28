import {profile, settingsForMeeting} from './providers.js'
import {fingerprint, isDuplicate} from './snapshots.js'
import {setupIssue, transcribe, readSlide, visionModel} from './api.js'
import {makeReport} from './report.js'
import {settings, meeting, meetings, saveMeeting, saveSnapshot} from './store.js'

let config
let record

let session
let playback
let rotation
let snapshots
let snapshotSave
let captureFrame
const frames = []
let progress = Promise.resolve()
const streams = []
const recorders = new Set()
const pending = new Set()
const failed = []
const queue = []

function publish(changes) {
  session = {...session, ...changes}
  const message = {target: 'worker', type: 'progress', session}
  progress = progress.catch(() => {}).then(() => chrome.runtime.sendMessage(message))
  return progress
}

async function processChunk(chunk) {
  try {
    const issue = setupIssue(config)
    if (issue) throw new Error(issue)
    const segments = await transcribe(config, chunk.blob)
    const lines = segments.filter(s => s.text?.trim()).map(s => ({
      chunk: chunk.id, speaker: chunk.speaker, text: s.text.trim(),
      timestamp: chunk.startedAt + Math.round((s.start || s.timestamp?.[0] || 0) * 1000)
    }))
    if (!lines.length) return
    record.lines = record.lines.filter(l => l.chunk !== chunk.id).concat(lines).sort((a, b) => a.timestamp - b.timestamp)
    await saveMeeting(record)
    const last = record.lines.at(-1)
    publish({lines: record.lines.length, latest: {text: last.text.slice(-260), speaker: last.speaker}})
  } catch (error) {
    failed.push(chunk)
    publish({error: error.message, unsent: failed.length})
  }
}

function pump() {
  const maxParallel = profile(config).speech ? 2 : 1
  while (pending.size < maxParallel && queue.length) {
    const job = processChunk(queue.shift()).finally(() => {
      pending.delete(job)
      pump()
    })
    pending.add(job)
  }
  if (queue.length + failed.length >= 120 && session.phase === 'recording') {
    finish('Recording stopped because transcription fell behind.')
  }
}

// Each audio segment needs a WebM header. A MediaRecorder timeslice alone can omit it.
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

async function saveFrame(video) {
  const timestamp = Date.now() / 1000
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(1280, video.videoWidth)
  canvas.height = Math.round(video.videoHeight * canvas.width / video.videoWidth)
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
  const pixels = fingerprint(canvas)
  const skip = () => publish({skipped: (session.skipped || 0) + 1})
  if (isDuplicate(frames, pixels)) return skip()
  const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.75))
  if (!image) throw new Error('Unable to capture the tab image.')
  let text = ''
  if (session.slides) {
    try {
      text = await readSlide(config, image)
    } catch {
      publish({warning: 'Some screenshots could not be read. Check your OCR model in settings.'})
    }
    if (text && isDuplicate(frames, pixels, text)) return skip()
  }
  await saveSnapshot({meetingId: session.id, time: timestamp, image})
  frames.push({pixels, text})
  publish({images: session.images + 1})
  if (text && text !== record.slides.at(-1)?.text) {
    record.slides.push({timestamp: timestamp * 1000, text})
    await saveMeeting(record)
  }
}

function watchVideo(stream) {
  const video = document.createElement('video')
  video.muted = true
  video.srcObject = stream
  captureFrame = () => {
    if (session.phase !== 'recording' || snapshotSave || !video.videoWidth) return
    snapshotSave = saveFrame(video)
      .catch(() => publish({warning: 'Some snapshots could not be saved.'}))
      .finally(() => { snapshotSave = null })
  }
  video.play().then(() => {
    if (config.snapshotSeconds && session.phase === 'recording') {
      captureFrame()
      snapshots = setInterval(captureFrame, config.snapshotSeconds * 1000)
    }
  }).catch(() => publish({warning: 'Snapshots unavailable.'}))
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
  if (!options.consent) throw new Error('Confirm recording permission before starting.')
  config = await settings()
  if (options.provider !== config.provider || setupIssue(config)) throw new Error('Reopen the popup to check AI settings.')
  const {base, speech} = profile(config)
  if ((config.provider === 'custom' && options.endpoint !== base) || options.localSpeech !== !speech) {
    throw new Error('Provider settings changed. Reopen the popup to check where your data goes.')
  }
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
  const projectId = options.projectId || crypto.randomUUID()
  record = {
    id: crypto.randomUUID(), projectId, projectName: options.projectName || 'My Project',
    endpoint: options.endpoint, localSpeech: !speech,
    speechModel: speech || 'Whisper Base',
    ocrModel: options.slides ? visionModel(config) : '',
    title: options.title, startedAt: Date.now(), lines: [], slides: [], provider: config.provider
  }
  await saveMeeting(record)
  session = {
    id: record.id, projectId, provider: record.provider, title: record.title, phase: 'recording', startedAt: record.startedAt,
    slides: Boolean(visionModel(config) && options.screenshots && options.slides),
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
  await publish({})
  if (options.screenshots) watchVideo(tab)
}

async function generate() {
  await publish({phase: 'generating', error: '', unsent: 0})
  try {
    record ??= await meeting(session.id)
    if (!record) throw new Error('The meeting was deleted from history.')
    config ??= settingsForMeeting(await settings(), record)
    const issue = setupIssue(config)
    if (issue) throw new Error(issue)
    record.endedAt = session.endedAt
    record.warning = session.warning
    await saveMeeting(record)
    record.report = await makeReport(config, record, await meetings())
    await saveMeeting(record)
    await publish({phase: 'ready', summary: record.report.summary.slice(0, 420)})
  } catch (error) {
    await publish({phase: 'failed', error: error.message})
  }
}

async function drain() {
  pump()
  while (pending.size) await Promise.all([...pending])
  await snapshotSave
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
  } else if (message.type === 'snapshot' && session?.phase === 'recording') {
    if (!captureFrame || snapshotSave) throw new Error('Wait for the current screenshot to finish.')
    captureFrame()
  } else if (message.type === 'stop') {
    finish()
  } else if (session?.phase === 'blocked') {
    if (message.type === 'retry') {
      config = settingsForMeeting(await settings(), record)
      publish({phase: 'draining', error: '', unsent: 0})
      queue.push(...failed.splice(0))
      drain()
    } else if (message.type === 'partial') {
      const skipped = new Set(failed.map(chunk => chunk.id))
      record.lines = record.lines.filter(line => !skipped.has(line.chunk))
      session.warning = 'Report excludes ' + failed.length + ' unprocessed audio segments.'
      generate()
    }
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target !== 'recorder') return
  handle(message).then(() => respond({ok: true}), error => respond({error: error.message}))
  return true
})
