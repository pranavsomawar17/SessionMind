const groq = 'https://api.groq.com/openai/v1'
const ollama = 'http://127.0.0.1:11434/api'

export function setupIssue(config) {
  if (config.provider === 'ollama') {
    return config.ollamaModel ? '' : 'Choose an installed Ollama model in AI settings.'
  }
  if (!config.key) return 'Open AI settings to use your Groq key or local Ollama.'
  if (!config.groqModel || !config.speechModel) return 'Set both Groq models in AI settings.'
  return ''
}

async function request(config, path, body, timeout = 15000) {
  const local = config.provider === 'ollama'
  const headers = {}
  if (!local) headers.Authorization = 'Bearer ' + config.key
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(body)
  }
  let response
  try {
    response = await fetch((local ? ollama : groq) + path, {
      method: body ? 'POST' : 'GET', headers, body, redirect: 'error', credentials: 'omit',
      cache: 'no-store', signal: AbortSignal.timeout(timeout)
    })
  } catch {
    throw new Error(local ? 'Cannot reach Ollama. Check that it is running on port 11434 and allows this extension.'
      : 'Cannot reach Groq. Check your connection and retry.')
  }
  if (local && response.status === 403) throw new Error('Ollama denied access. Allow the extension origin shown in AI settings, then restart Ollama.')
  if ([401, 403].includes(response.status)) throw new Error('Check your Groq API key in AI settings.')
  if (response.status === 429) throw new Error('Groq rate limit reached. Wait before retrying.')
  if (!response.ok) throw new Error((local ? 'Ollama' : 'Groq') + ' returned ' + response.status + '. Check the model names in AI settings.')
  return response.json()
}

export async function ollamaModels() {
  const data = await request({provider: 'ollama'}, '/tags')
  return data.models.filter(m => !m.remote_host && !m.name.endsWith(':cloud')).map(m => m.name)
}

export async function verify(config) {
  const issue = setupIssue(config)
  if (issue) throw new Error(issue)
  if (config.provider === 'ollama') {
    const models = await ollamaModels()
    if (!models.includes(config.ollamaModel)) throw new Error('Choose an installed local model from the list.')
    // A successful GET alone does not establish permission to POST from Chrome.
    await request(config, '/show', {model: config.ollamaModel})
  } else {
    const {data} = await request(config, '/models')
    for (const name of [config.groqModel, config.speechModel]) {
      if (!data.some(m => m.id === name)) throw new Error('Model unavailable for this key: ' + name)
    }
  }
}

export async function chat(config, system, input, schema = 'json') {
  const messages = [{role: 'system', content: system}, {role: 'user', content: JSON.stringify(input)}]
  if (config.provider === 'ollama') {
    const result = await request(config, '/chat', {
      model: config.ollamaModel, messages, stream: false, format: schema, think: false,
      options: {num_ctx: 8192, temperature: 0.1, num_predict: 1800, ...(config.cpu ? {num_gpu: 0} : {})}
    }, 600000)
    return result.message?.content
  }
  const result = await request(config, '/chat/completions', {
    model: config.groqModel, messages, temperature: 0.1, response_format: {type: 'json_object'}
  }, 180000)
  return result.choices?.[0]?.message?.content
}

let worker
function recognize(samples, language) {
  // The local queue processes one chunk at a time, reusing the same model.
  worker ??= new Worker('whisper.js', {type: 'module'})
  return new Promise((resolve, reject) => {
    const failure = () => {
      clearTimeout(timeout)
      worker.terminate()
      worker = null
      reject(new Error('Local Whisper could not process this audio. Check the extension installation.'))
    }
    const timeout = setTimeout(failure, 300000)
    worker.onerror = failure
    worker.onmessage = ({data}) => {
      clearTimeout(timeout)
      if (data.error) reject(new Error(data.error))
      else resolve(data.segments)
    }
    worker.postMessage({samples, language}, [samples.buffer])
  })
}

export async function transcribe(config, blob) {
  // Decode locally to filter silent/muted tracks before sending anything to a model.
  const ctx = new OfflineAudioContext(1, 16000, 16000)
  const audio = await ctx.decodeAudioData(await blob.arrayBuffer())
  if (audio.duration < 0.25) return []
  const samples = audio.getChannelData(0)
  if (!samples.some(value => Math.abs(value) > 0.006)) return []
  if (config.provider === 'ollama') return recognize(samples, config.language)
  const body = new FormData()
  body.append('model', config.speechModel)
  body.append('file', blob, 'meeting.webm')
  body.append('response_format', 'verbose_json')
  if (config.language) body.append('language', config.language)
  const data = await request(config, '/audio/transcriptions', body, 120000)
  if (Array.isArray(data.segments)) return data.segments.filter(s => !(s.no_speech_prob > 0.7))
  if (typeof data.text !== 'string') throw new Error('Invalid transcription response from Groq.')
  return [data]
}
