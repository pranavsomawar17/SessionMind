const dialog = $('settings')
const settingsForm = $('settingsForm')
const fields = settingsForm.elements
let savedSettings
let installedModels

function showField(element, visible) {
  element.hidden = !visible
  for (const input of element.querySelectorAll('input')) input.disabled = !visible
}

async function loadOllamaModels() {
  $('ollamaHint').textContent = 'Looking for installed models…'
  try {
    const {models} = await api('/api/settings/ollama-models')
    installedModels = models
    $('installedModels').replaceChildren(...models.map(name => new Option(name, name)))
    updateModelHint()
  } catch (error) {
    $('ollamaHint').textContent = error.message
  }
}

function updateModelHint() {
  if (!installedModels) return
  const name = fields.ollama_model.value.trim()
  const installed = installedModels.includes(name) || installedModels.includes(name + ':latest')
  $('ollamaHint').textContent = installed
    ? 'Model installed. Larger contexts use more memory.'
    : 'Choose an installed model or run ollama pull ' + name
}

function updateFields() {
  const engine = fields.llm_provider.value
  const speech = fields.stt_provider.value === 'groq' ? 'groq' : 'local'
  const vision = fields.vision_provider.value === 'auto' ? engine : fields.vision_provider.value
  for (const [type, value] of Object.entries({engine, speech, vision})) {
    for (const element of settingsForm.querySelectorAll('[data-' + type + ']')) {
      showField(element, element.dataset[type] === value)
    }
  }
  const cloud = []
  if (engine === 'groq') cloud.push('transcripts and report context')
  if (speech === 'groq') cloud.push('audio')
  if (vision === 'groq') cloud.push('screenshots')
  showField($('keySettings'), cloud.length > 0 || savedSettings.has_saved_key)
  $('removeKey').hidden = !savedSettings.has_saved_key
  fields.groq_api_key.disabled = fields.remove_saved_key.checked || $('keySettings').hidden
  $('routingHint').textContent = cloud.length
    ? 'Groq receives ' + cloud.join(', ') + '. Your provider’s usage limits apply.'
    : 'Local processing with Ollama and Whisper. No API key needed.'
  if (engine === 'ollama' && !installedModels) loadOllamaModels()
}

$('settingsButton').onclick = async () => {
  $('settingsButton').disabled = true
  try {
    savedSettings = await api('/api/settings')
    settingsForm.reset()
    for (const [name, value] of Object.entries(savedSettings)) {
      if (fields.namedItem(name)) fields.namedItem(name).value = value
    }
    installedModels = null
    fields.groq_api_key.placeholder = savedSettings.has_key ? 'Leave blank to keep existing key' : 'Enter your key'
    $('keyHint').textContent = (savedSettings.has_saved_key ? 'Key saved. ' : savedSettings.has_key ? 'Using environment key. ' : '') +
      'Keys are stored in a private file on this computer.'
    $('settingsMessage').textContent = ''
    updateFields()
    dialog.showModal()
  } catch (error) {
    notice(esc(error.message), 'error')
  } finally {
    $('settingsButton').disabled = false
  }
}

fields.llm_provider.onchange = () => {
  const local = fields.llm_provider.value === 'ollama'
  fields.stt_provider.value = local ? 'faster_whisper' : 'groq'
  fields.vision_provider.value = 'auto'
  if (local) fields.ollama_num_ctx.value = 4096
  updateFields()
}
fields.ollama_model.oninput = updateModelHint
fields.stt_provider.onchange = updateFields
fields.vision_provider.onchange = updateFields
fields.remove_saved_key.onchange = updateFields
$('cancelSettings').onclick = () => dialog.close()
dialog.onclose = () => {
  settingsForm.reset()
  if (location.hash === '#settings') window.history.replaceState(null, '', location.pathname)
}

settingsForm.onsubmit = async event => {
  event.preventDefault()
  const payload = Object.fromEntries(new FormData(settingsForm))
  if (payload.remove_saved_key) payload.remove_saved_key = true
  if (!payload.groq_api_key) delete payload.groq_api_key
  $('saveSettings').disabled = true
  $('settingsMessage').textContent = 'Saving…'
  try {
    await api('/api/settings', {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload)
    })
    dialog.close()
    notice('AI settings saved.', 'success')
    await health()
  } catch (error) {
    $('settingsMessage').textContent = error.message
  } finally {
    $('saveSettings').disabled = false
  }
}

function openLinkedSettings() {
  if (location.hash === '#settings' && !dialog.open) $('settingsButton').click()
}
window.addEventListener('hashchange', openLinkedSettings)
openLinkedSettings()
