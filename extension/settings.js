import {settings, saveSettings, defaults} from './store.js'
import {verify, ollamaModels, uniqueKeys} from './api.js'

import {providers, normalizeBase, profile, providerPermissions, firefox} from './providers.js'

const $ = id => document.getElementById(id)
const embedded = window.parent !== window
if (embedded) {
  const back = document.querySelector('header a')
  back.textContent = '← Back'
  back.onclick = event => {
    event.preventDefault()
    parent.postMessage('settings-close', location.origin)
  }
}
const config = await settings()
const fields = ['provider', 'groqModel', 'speechModel', 'language', 'ollamaModel', 'groqVision', 'localVision', 'snapshotSeconds']
for (const name of fields) $(name).value = config[name]

function addKey(value = '') {
  const row = document.createElement('div')
  const input = document.createElement('input')
  input.type = 'password'
  input.autocomplete = 'off'
  input.placeholder = $('provider').value === 'groq' ? 'gsk_…' : 'API key'
  input.value = value
  const remove = document.createElement('button')
  remove.type = 'button'
  remove.textContent = 'Remove'
  remove.onclick = () => {
    row.remove()
    if (!$('keys').children.length) addKey()
    labelKeys()
  }
  row.append(input, remove)
  $('keys').append(row)
  labelKeys()
  return input
}

function labelKeys() {
  Array.from($('keys').children).forEach((row, i) => {
    row.firstChild.setAttribute('aria-label', 'API key ' + (i + 1))
    row.lastChild.setAttribute('aria-label', 'Remove key ' + (i + 1))
  })
}

function showKeys(keys) {
  $('keys').replaceChildren()
  for (const key of keys.length ? keys : ['']) addKey(key)
}
$('addKey').onclick = () => addKey().focus()
$('preset').onclick = () => {
  $('groqModel').value = defaults.groqModel
  $('speechModel').value = defaults.speechModel
  $('groqVision').value = defaults.groqVision
}

$('origin').textContent = location.origin
$('command').textContent = 'OLLAMA_ORIGINS=' + location.origin + ' ollama serve'

function feedback(text, error = false) {
  $('feedback').textContent = text
  $('feedback').classList.toggle('error', error)
  if (error && $('provider').value === 'ollama') $('help').open = true
}

async function refresh() {
  const vision = $('localVision').options.length > 1 ? $('localVision').value : config.localVision
  const selected = $('ollamaModel').value || config.ollamaModel
  $('refresh').disabled = true
  $('save').disabled = true
  try {
    const models = await ollamaModels()
    $('ollamaModel').replaceChildren(...models.map(model => new Option(model, model)))
    $('localVision').replaceChildren(new Option('Off', ''), ...models.map(model => new Option(model, model)))
    if (models.includes(vision)) $('localVision').value = vision
    if (models.includes(selected)) $('ollamaModel').value = selected
    if (!models.length) throw new Error('Install a local Ollama chat model and refresh.')
    feedback('')
  } catch (error) {
    feedback(error.message, true)
  } finally {
    $('refresh').disabled = false
    $('save').disabled = false
  }
}

function updateDisclosure() {
  const provider = $('provider').value
  const target = providers[provider].base || $('base').value.trim()
  const upload = provider === 'groq' || $('remoteSpeech').value.trim()
  $('sharing').textContent = (target || 'Your chosen endpoint') + ' receives ' +
    (upload ? 'audio, ' : '') + 'meeting text and project context.'
}

function providerChanged() {
  const provider = $('provider').value
  const local = provider === 'ollama'
  const groq = provider === 'groq'
  const other = !local && !groq
  $('groq').hidden = local
  $('ollama').hidden = !local
  $('cloudName').textContent = providers[provider].name
  $('baseField').hidden = provider !== 'custom'
  $('base').disabled = provider !== 'custom'
  $('getKey').hidden = !groq
  $('compatibility').hidden = $('otherModels').hidden = !other
  $('groqModels').hidden = !groq
  $('groqModel').required = $('speechModel').required = groq
  const selected = config.profiles[provider] || {}
  $('base').value = selected.base || ''
  $('reportModel').value = selected.model || providers[provider].model || ''
  $('remoteSpeech').value = selected.speech || ''
  $('remoteVision').value = selected.vision || ''
  showKeys(groq ? config.keys : selected.keys || [])
  updateDisclosure()
  feedback('')
  if (local) refresh()
}

$('base').oninput = () => {
  showKeys([])
  updateDisclosure()
}
$('remoteSpeech').oninput = updateDisclosure
$('provider').onchange = providerChanged
$('refresh').onclick = refresh
providerChanged()

$('config').onsubmit = async event => {
  event.preventDefault()
  $('save').disabled = true
  try {
    const next = {...config, provider: $('provider').value, language: $('language').value,
      snapshotSeconds: Number($('snapshotSeconds').value)}
    const provider = next.provider
    const inputs = Array.from($('keys').querySelectorAll('input'), input => input.value.trim()).filter(Boolean)
    const keys = uniqueKeys(inputs)
    if (keys.length !== inputs.length) throw new Error('Remove duplicate keys before saving.')
    const clearing = provider !== 'ollama' && !keys.length
    if (provider === 'groq') {
      next.keys = keys
      for (const field of ['groqModel', 'speechModel', 'groqVision']) next[field] = $(field).value.trim()
    } else if (provider === 'ollama') {
      next.ollamaModel = $('ollamaModel').value
      next.localVision = $('localVision').value
    } else {
      const base = providers[provider].base || (clearing ? '' : normalizeBase($('base').value))
      const model = $('reportModel').value.trim()
      if (!clearing && !model) throw new Error('Enter a report model ID.')
      next.profiles = {...config.profiles, [provider]: {base, model, keys,
        speech: $('remoteSpeech').value.trim(), vision: $('remoteVision').value.trim()}}
    }
    if (!clearing) {
      if (provider !== 'ollama' && (firefox || provider !== 'groq')) {
        const api = globalThis.browser ?? globalThis.chrome
        const granted = await api.permissions.request(providerPermissions(profile(next).base))
        if (!granted) throw new Error('Allow access to use this API or select local Ollama.')
      }
      feedback('Checking settings…')
      await verify(next)
    }
    await saveSettings(next)
    Object.assign(config, next)
    if (embedded) parent.postMessage('settings-saved', location.origin)
    feedback(clearing ? 'Keys cleared for this provider.' : 'Saved. Return to SessionMind to start recording.')
  } catch (error) {
    feedback(error.message, true)
  } finally {
    $('save').disabled = false
  }
}
