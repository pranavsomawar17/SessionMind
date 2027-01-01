// Isolated content script. No page messages, network calls, or device access.
(() => {
  if (globalThis.sessionMindListener) return
  globalThis.sessionMindListener = true
  browser.runtime.onConnect.addListener(port => {
    if (port.name !== 'meeting-audio') return
    let context, output, interval, rotation, recorder, lastStatus, closed = false
    const captured = new Map()
    const nodes = new Map()
    const pending = new Set()
    function send(message) {
      try { port.postMessage(message) } catch { close() }
    }
    function status(message) {
      if (lastStatus === message) return
      lastStatus = message
      send({type: 'status', message})
    }
    function segment() {
      if (recorder?.state === 'recording') recorder.stop()
      recorder = null
      if (closed || !nodes.size || context.state !== 'running') return
      const next = new MediaRecorder(output.stream, {mimeType: 'audio/webm;codecs=opus'})
      const startedAt = Date.now()
      const chunks = []
      next.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      next.start()
      recorder = next
      const done = new Promise(resolve => {
        next.onstop = async () => {
          try {
            if (chunks.length) send({type: 'audio', startedAt, bytes: await new Blob(chunks).arrayBuffer()})
          } finally { resolve() }
        }
      })
      pending.add(done)
      done.finally(() => pending.delete(done))
      next.onerror = close
    }
    function release(element) {
      const stream = captured.get(element)?.stream
      stream?.getTracks().forEach(track => track.stop())
      captured.delete(element)
    }
    function scan() {
      if (closed) return
      const wanted = new Map()
      const playing = new Set()
      for (const element of document.querySelectorAll('audio, video')) {
        if (element.paused || element.ended || element.muted || !element.volume) continue
        playing.add(element)
        try {
          // Never stop a page-owned track, including the call's remote WebRTC streams.
          let stream = element.srcObject
          if (!stream?.getAudioTracks) {
            if (captured.get(element)?.url !== element.currentSrc) {
              release(element)
              stream = element.captureStream?.() ?? element.mozCaptureStream()
              captured.set(element, {url: element.currentSrc, stream})
            }
            stream = captured.get(element).stream
          }
          for (const track of stream.getAudioTracks()) {
            if (track.readyState === 'live' && track.enabled && !track.muted) wanted.set(track.id, track)
          }
        } catch { /* Protected media may not be capturable. */ }
      }
      for (const el of captured.keys()) if (!playing.has(el)) release(el)
      for (const [id, node] of nodes) {
        if (!wanted.has(id)) {
          node.disconnect()
          nodes.delete(id)
        }
      }
      for (const [id, track] of wanted) {
        if (nodes.has(id)) continue
        try {
          const node = context.createMediaStreamSource(new MediaStream([track]))
          node.connect(output)
          nodes.set(id, node)
        } catch { /* Other tracks may still be available. */ }
      }
      if (nodes.size && context.state === 'suspended') context.resume().catch(close)
      const ready = nodes.size > 0 && context.state === 'running'
      status(ready ? '' : 'Waiting for playable audio in the meeting tab. For other apps, choose a loopback input.')
      if (ready !== Boolean(recorder)) segment()
    }
    async function close() {
      if (closed) return
      closed = true
      clearInterval(interval)
      clearInterval(rotation)
      window.removeEventListener('pagehide', close)
      segment()
      for (const node of nodes.values()) node.disconnect()
      for (const el of captured.keys()) release(el)
      output?.stream.getTracks().forEach(track => track.stop())
      context?.close()
      await Promise.all(pending)
      send({type: 'closed'})
      port.disconnect()
    }
    function guard(callback) {
      try { callback() } catch { close() }
    }
    port.onDisconnect.addListener(close)
    port.onMessage.addListener(message => guard(() => {
      if (message.type === 'stop') return close()
      if (closed || context || message.type !== 'start') return
      if (location.href !== message.sourceUrl) return close()
      context = new AudioContext()
      output = context.createMediaStreamDestination()
      window.addEventListener('pagehide', close, {once: true})
      interval = setInterval(() => guard(scan), 750)
      rotation = setInterval(() => guard(segment), message.chunkSeconds * 1000)
      scan()
    }))
  })
})()
