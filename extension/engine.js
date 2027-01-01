import {capture, notify} from './capture.js'
import {profile, settingsForMeeting} from './providers.js'
import {fingerprint, isDuplicate} from './snapshots.js'
import {setupIssue, transcribe, readSlide, visionModel} from './api.js'
import {makeReport} from './report.js'
import {settings, meeting, meetings, saveMeeting, saveSnapshot} from './store.js'

let config
let record

let session
const resources = []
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
  const state = session
  progress = progress.catch(() => {}).then(() => notify(state))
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

function enqueue(blob, speaker, startedAt) {
  if (!blob.size) return
  queue.push({id: crypto.randomUUID(), blob, startedAt, speaker})
  pump()
}

const closing = new Set()
const changing = new Set()
const inputs = {
  enqueue,
  status(source, audioStatus) {
    if (streams.includes(source) && session?.phase === 'recording') publish({audioStatus})
  },
  lost(source, audioIssue) {
    if (!streams.includes(source) || session?.phase !== 'recording') return
    if (!source.kind) return finish(audioIssue)
    detach(source)
    publish({[source.kind]: false, audioIssue, ...(source.kind === 'system' ? {audioStatus: ''} : {})})
  }
}

function detach(source) {
  streams.splice(streams.indexOf(source), 1)
  for (const entry of recorders) {
    if (entry.source === source && entry.recorder.state === 'recording') entry.recorder.stop()
  }
  if (source.close) {
    const done = source.close().finally(() => closing.delete(done))
    closing.add(done)
    return done
  }
  for (const track of source.stream.getTracks()) {
    track.onended = null
    track.stop()
  }
}

function attach(source) {
  if (source.start) return source.start()
  const track = source.stream.getAudioTracks()[0]
  if (track.readyState === 'ended') throw new Error('The audio source closed.')
  track.onended = () => inputs.lost(source, 'The audio source closed.')
  recordSegment(source)
}

async function setInput(kind, enabled) {
  if (!inputs.open || !['system', 'microphone'].includes(kind) || typeof enabled !== 'boolean') return
  if (changing.has(kind)) throw new Error('Waiting for the previous audio change.')
  const current = streams.find(item => item.kind === kind)
  if (Boolean(current) === enabled) return
  changing.add(kind)
  try {
    if (enabled) {
      const next = await inputs.open(kind)
      streams.push(next)
      if (session.phase !== 'recording') return detach(next)
      try { attach(next) } catch (error) { detach(next); throw error }
    } else {
      await detach(current)
    }
    if (session.phase === 'recording') await publish({[kind]: enabled, audioIssue: '',
      ...(kind === 'system' && !enabled ? {audioStatus: ''} : {})})
  } finally { changing.delete(kind) }
}

// Each audio segment needs a WebM header. A MediaRecorder timeslice alone can omit it.
function recordSegment(source) {
  const {stream, speaker} = source
  const audio = new MediaStream(stream.getAudioTracks())
  const recorder = new MediaRecorder(audio, {mimeType: 'audio/webm;codecs=opus'})
  const startedAt = Date.now()
  const stopped = new Promise(resolve => {
    recorder.onstop = () => {
      recorders.delete(entry)
      resolve()
    }
  })
  const entry = {recorder, stopped, source}
  recorder.ondataavailable = event => enqueue(event.data, speaker, startedAt)
  recorder.onerror = () => finish('The recorder encountered an audio error.')
  recorder.start()
  recorders.add(entry)
}

function rotate() {
  for (const {recorder} of recorders) {
    if (recorder.state === 'recording') recorder.stop()
  }
  for (const source of streams) if (source.stream) recordSegment(source)
}

async function saveFrame(video, previous) {
  const timestamp = Date.now() / 1000
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(1280, video.videoWidth || video.naturalWidth)
  canvas.height = Math.round((video.videoHeight || video.naturalHeight) * canvas.width / (video.videoWidth || video.naturalWidth))
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
  // Freeze the frame at keypress time, even when the preceding slide is still in OCR.
  await previous
  const pixels = fingerprint(canvas)
  const skip = () => {
    publish({skipped: (session.skipped || 0) + 1})
    return 'duplicate'
  }
  if (isDuplicate(frames, pixels)) return skip()
  const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.75))
  if (!image) throw new Error('Unable to capture the screenshot.')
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
  return 'saved'
}

function watchFrames(read) {
  let manualPending = false
  captureFrame = (manual = false) => {
    if (session.phase !== 'recording' || (manual ? manualPending : snapshotSave)) return
    const previous = snapshotSave
    const feedback = state => manual ? {snapshotFeedback: {state, at: Date.now()}} : {}
    if (manual) {
      manualPending = true
      publish(feedback('capturing'))
    }
    const job = read().then(image => saveFrame(image, previous))
      .then(state => (manual || session.frameError) && publish({frameError: '', ...feedback(state)}))
      .catch(async error => {
        await previous
        return publish({frameError: error.message || 'Screenshot unavailable.', ...feedback('error')})
      })
      .finally(() => {
        if (manual) manualPending = false
        if (snapshotSave === job) snapshotSave = null
      })
    snapshotSave = job
  }
  if (session.automaticScreens && session.phase === 'recording') {
    captureFrame()
    snapshots = setInterval(captureFrame, config.snapshotSeconds * 1000)
  }
}

function watchVideo(stream) {
  if (typeof stream === 'function') return watchFrames(stream)
  const video = document.createElement('video')
  video.muted = true
  video.srcObject = stream
  video.play().then(() => {
    watchFrames(async () => {
      if (!video.videoWidth) throw new Error('Waiting for video. Try again.')
      return video
    })
  }).catch(() => publish({warning: 'Snapshots unavailable.'}))
}

function releaseMedia() {
  clearInterval(rotation)
  clearInterval(snapshots)
  for (const source of [...streams]) detach(source)
  for (const release of resources.splice(0)) release()
}

async function start(options) {
  if (!options.consent) throw new Error('Confirm recording permission before starting.')
  config = await settings()
  if (options.provider !== config.provider || setupIssue(config)) throw new Error('Reopen SessionMind to check AI settings.')
  const {base, speech} = profile(config)
  if ((config.provider === 'custom' && options.endpoint !== base) || options.localSpeech !== !speech) {
    throw new Error('Provider settings changed. Reopen SessionMind to check where your data goes.')
  }
  const display = await capture(options, streams, resources, inputs)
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
    lines: 0, images: 0, unsent: 0, screenshots: Boolean(options.screenshots || options.manualTab),
    tabScreens: Boolean(options.tabScreens || options.manualTab),
    automaticScreens: Boolean(options.screenshots && config.snapshotSeconds),
    system: inputs.open ? streams.some(s => s.kind === 'system') : options.system,
    microphone: inputs.open ? streams.some(s => s.kind === 'microphone') : options.microphone,
    audioIssue: inputs.issue
  }
  if (display?.getVideoTracks?.().length) {
    const video = display.getVideoTracks()[0]
    video.onended = () => finish('Screen sharing ended.')
    if (video.readyState === 'ended') return finish('Screen sharing ended.')
  }
  for (const source of streams) attach(source)
  rotation = setInterval(() => {
    try {
      rotate()
    } catch {
      finish('The browser could not continue recording.')
    }
  }, Math.max(5, options.chunkSeconds) * 1000)
  await publish({})
  if (session.screenshots) watchVideo(display)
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
  await Promise.all([...finalSegments, ...closing])
  await drain()
}

export async function handle(message) {
  if (message.type === 'start') {
    try {
      await start(message)
    } catch (error) {
      session = undefined
      record = undefined
      releaseMedia()
      throw error
    }
  } else if (message.type === 'rebuild') {
    session = message.session
    generate()
  } else if (message.type === 'snapshot' && session?.phase === 'recording') {
    if (!captureFrame) {
      const frameError = session.screenshots ? 'Waiting for the shared screen. Try again.' :
        'Start the meeting on a web tab or choose a screen to capture.'
      return publish({frameError, snapshotFeedback: {state: 'error', at: Date.now()}})
    }
    captureFrame(true)
  } else if (message.type === 'input' && session?.phase === 'recording') {
    await setInput(message.kind, message.enabled)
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
