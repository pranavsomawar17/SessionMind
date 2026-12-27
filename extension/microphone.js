const button = document.getElementById('allow')
button.onclick = async () => {
  const message = document.getElementById('message')
  button.disabled = true
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio: true})
    for (const track of stream.getTracks()) track.stop()
    document.getElementById('explain').textContent = 'Microphone access granted. Return to your meeting and enable the microphone in SessionMind to record your voice.'
    message.hidden = true
    button.textContent = 'Close tab'
    button.onclick = () => window.close()
  } catch (error) {
    message.textContent = 'Check Chrome’s microphone permissions and input device. ' + error.message
    message.hidden = false
  } finally {
    button.disabled = false
  }
}
