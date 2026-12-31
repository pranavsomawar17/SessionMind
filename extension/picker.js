import './recorder.js'
// A visible extension page owns the chooser. Toolbar popups close when focus changes.
chrome.desktopCapture.chooseDesktopMedia(['tab', 'window', 'screen'], async displayId => {
  const error = chrome.runtime.lastError?.message
  try {
    const result = await chrome.runtime.sendMessage({target: 'picker', displayId, error})
    if (result?.error) {
      window.alert(result.error)
      window.close()
    } else if (!displayId || !result) window.close()
    else {
      const end = document.createElement('button')
      end.className = 'stop'
      end.textContent = 'End meeting'
      end.onclick = async () => {
        end.disabled = true
        await chrome.runtime.sendMessage({target: 'worker', type: 'stop'})
      }
      document.querySelector('main').append(end)
      chrome.storage.session.onChanged.addListener(({session}) => {
        if (session?.newValue && session.newValue.phase !== 'recording') {
          end.hidden = true
          document.querySelector('h1').textContent = 'Processing meeting'
        }
      })
      document.querySelector('h1').textContent = 'Recording in progress'
      document.querySelector('p').textContent = 'Keep this window open. Click the SessionMind toolbar icon for controls and to end the meeting.'
    }
  } catch { window.close() }
})
