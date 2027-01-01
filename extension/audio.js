export function audioConstraints(deviceId, echoCancellation = true) {
  return {audio: {echoCancellation, ...(deviceId ? {deviceId: {exact: deviceId}} : {})}}
}

export function audioControls(update, reportError) {
  const $ = id => document.getElementById(id)
  const device = $('device')
  const loopback = $('loopback')
  function populate(device, inputs, label) {
    const selected = device.value
    device.replaceChildren(new Option(label, ''))
    inputs.forEach((d, index) => device.add(new Option(d.label || 'Input ' + (index + 1), d.deviceId)))
    if (inputs.some(d => d.deviceId === selected)) device.value = selected
    else if (selected) {
      device.add(new Option('Disconnected – select another input', selected))
      device.value = selected
    }
  }
  async function list() {
    const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId)
    populate(device, inputs, 'Browser default')
    if (loopback) populate(loopback, inputs, 'Meeting tab')
  }
  function refresh() {
    $('micFields').hidden = !loopback && !$('mic').checked
    if (loopback || $('mic').checked) list().catch(error => reportError(error.message))
    update()
  }
  $('mic').onchange = refresh
  $('system').onchange = refresh
  $('devices').onclick = async () => {
    try {
      if (location.protocol === 'chrome-extension:' &&
          (await navigator.permissions.query({name: 'microphone'})).state !== 'granted') {
        await chrome.tabs.create({url: chrome.runtime.getURL('microphone.html')})
        return
      }
      const stream = await navigator.mediaDevices.getUserMedia({audio: true})
      try { await list() } finally { stream.getTracks().forEach(t => t.stop()) }
    } catch (error) { reportError(error.message) }
  }
  navigator.mediaDevices.addEventListener('devicechange', () => {
    if (loopback || $('mic').checked) list().catch(error => reportError(error.message))
  })
  return refresh
}
