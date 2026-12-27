import {settings, saveSettings} from './store.js'
import {verify, ollamaModels} from './api.js'

const $ = id => document.getElementById(id)
const config = await settings()
for (const [name, value] of Object.entries(config)) $(name).value = value
$('origin').textContent = location.origin
$('command').textContent = 'OLLAMA_ORIGINS=' + location.origin + ' ollama serve'

function feedback(text, error = false) {
  $('feedback').textContent = text
  $('feedback').classList.toggle('error', error)
  if (error && $('provider').value === 'ollama') $('help').open = true
}

async function refresh() {
  const selected = $('ollamaModel').value || config.ollamaModel
  $('refresh').disabled = true
  $('save').disabled = true
  try {
    const models = await ollamaModels()
    $('ollamaModel').replaceChildren(...models.map(model => new Option(model, model)))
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
    const next = Object.fromEntries(Object.keys(config).map(name => [name, $(name).value.trim()]))
    next.ollamaModel ||= config.ollamaModel
    const clearing = next.provider === 'groq' && !next.key
    if (!clearing) await verify(next)
    await saveSettings(next)
    Object.assign(config, next)
    feedback(clearing ? 'Key cleared. Enter a Groq key or choose Ollama before recording.' : 'Saved. Return to your meeting tab and open SessionMind.')
  } catch (error) {
    feedback(error.message, true)
  } finally {
    $('save').disabled = false
  }
}
