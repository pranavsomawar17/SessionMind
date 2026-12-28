// Built-in endpoints cannot be overridden by fields from another provider.
export const providers = {
  groq: {name: 'Groq', base: 'https://api.groq.com/openai/v1'},
  ollama: {name: 'Ollama', base: 'http://127.0.0.1:11434/api'},
  openai: {name: 'OpenAI', base: 'https://api.openai.com/v1'},
  gemini: {name: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai'},
  openrouter: {name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', model: 'openrouter/free'},
  custom: {name: 'Custom API'}
}

export function normalizeBase(input) {
  const value = input?.trim() || ''
  let url
  try { url = new URL(value) } catch {}
  if (!url || !/^https:\/\//i.test(value) || /[?#\\\s]/.test(value) ||
      url.username || url.password || url.hostname.includes('*')) {
    throw new Error('Enter an HTTPS API base URL without credentials, wildcards, query or fragment.')
  }
  const path = url.pathname.replace(/\/+$/, '')
  if (/\/(chat\/completions|audio\/transcriptions|models)$/i.test(path)) {
    throw new Error('Use the base URL only, for example https://provider.example/v1.')
  }
  return url.origin + path
}

export function providerLabel(config) {
  return providers[config.provider]?.name || 'Unknown provider'
}

// Groq and Ollama keep their original storage fields for version 2.1 upgrades.
export function profile(config) {
  const {provider} = config
  if (!Object.hasOwn(providers, provider)) throw new Error('Unknown provider. Check AI settings.')
  const {base} = providers[provider]
  if (provider === 'ollama') return {base, model: config.ollamaModel, vision: config.localVision, keys: []}
  if (provider === 'groq') return {
    base, model: config.groqModel, vision: config.groqVision, speech: config.speechModel,
    keys: config.keys ?? [config.key]
  }
  const saved = config.profiles?.[provider] || {}
  return {
    base: base || normalizeBase(saved.base),
    keys: saved.keys || [], model: saved.model, vision: saved.vision, speech: saved.speech
  }
}

export function settingsForMeeting(saved, meeting) {
  const config = {...saved, provider: meeting.provider}
  const {base, speech} = profile(config)
  if (meeting.provider === 'custom' && base !== meeting.endpoint) {
    throw new Error('Restore the original custom API URL and its keys in AI settings before retrying.')
  }
  if (meeting.localSpeech !== undefined && meeting.localSpeech !== !speech) {
    throw new Error('Restore the original transcription mode in AI settings before retrying.')
  }
  return config
}

// Firefox lets users revoke consent independently of host access. Ask when
// saving a cloud provider and check again before each outbound request.
export const firefox = globalThis.location?.protocol === 'moz-extension:'
export function providerPermissions(base) {
  const origins = ['https://' + new URL(base).hostname + '/*']
  if (!firefox) return {origins}
  return {origins, data_collection: ['personallyIdentifyingInfo', 'authenticationInfo', 'personalCommunications', 'websiteContent']}
}
