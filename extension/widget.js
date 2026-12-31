export function settingsWidget(onSave) {
  const trigger = document.getElementById('settings')
  trigger.onclick = event => {
    event.preventDefault()
    const dialog = document.createElement('dialog')
    dialog.className = 'settingsWidget'
    dialog.setAttribute('aria-label', 'AI settings')
    const frame = document.createElement('iframe')
    frame.title = 'AI settings'
    frame.src = 'settings.html'
    dialog.append(frame)
    document.body.append(dialog)
    function receive(event) {
      if (event.origin !== location.origin || event.source !== frame.contentWindow) return
      if (!['settings-saved', 'settings-close'].includes(event.data)) return
      dialog.close()
      if (event.data === 'settings-saved') onSave()
    }
    window.addEventListener('message', receive)
    dialog.onclose = () => {
      window.removeEventListener('message', receive)
      dialog.remove()
      trigger.focus()
    }
    dialog.showModal()
  }
}
