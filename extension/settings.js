import {settings, saveSettings, defaults} from './store.js'
import {verify, ollamaModels, groqKeys} from './api.js'

const $ = id => document.getElementById(id)
const config = await settings()
const fields = ['provider', 'groqModel', 'speechModel', 'language', 'ollamaModel', 'groqVision', 'localVision', 'snapshotSeconds']
for (const name of fields) $(name).value = config[name]

function addKey(value = '') {
  const row = document.createElement('div')
  const input = document.createElement('input')
  input.type = 'password'
  input.autocomplete = 'off'
  input.placeholder = 'gsk_…'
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
    row.firstChild.setAttribute('aria-label', 'Groq key ' + (i + 1))
    row.lastChild.setAttribute('aria-label', 'Remove key ' + (i + 1))
  })
}

for (const key of config.keys.length ? config.keys : ['']) addKey(key)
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

function providerChanged() {
  const local = $('provider').value === 'ollama'
  $('groq').hidden = local
  $('ollama').hidden = !local
  $('groqModel').required = $('speechModel').required = !local
  feedback('')
  if (local) refresh()
}

$('provider').onchange = providerChanged
$('refresh').onclick = refresh
providerChanged()

$('config').onsubmit = async event => {
  event.preventDefault()
  $('save').disabled = true
  try {
    const next = Object.fromEntries(fields.map(name => [name, $(name).value.trim()]))
    next.snapshotSeconds = Number(next.snapshotSeconds)
    if (next.provider !== 'ollama') next.localVision = config.localVision
    const inputs = Array.from($('keys').querySelectorAll('input'), input => input.value.trim()).filter(Boolean)
    next.keys = next.provider === 'ollama' ? config.keys : groqKeys({keys: inputs})
    if (next.provider === 'groq' && next.keys.length !== inputs.length) throw new Error('Remove duplicate keys before saving.')
    feedback('Checking settings…')
    next.ollamaModel ||= config.ollamaModel
    const clearing = next.provider === 'groq' && !next.keys.length
    if (!clearing) await verify(next)
    await saveSettings(next)
    Object.assign(config, next)
    feedback(clearing ? 'Keys cleared. Enter a Groq key or choose Ollama before recording.' : 'Saved. Return to your meeting tab and open SessionMind.')
  } catch (error) {
    feedback(error.message, true)
  } finally {
    $('save').disabled = false
  }
}
