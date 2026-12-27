export const server = 'http://127.0.0.1:8000'

export async function api(path, options = {}) {
  let response
  try {
    response = await fetch(server + '/api' + path, {
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      ...options
    })
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('SessionMind took too long to respond.')
    throw new Error('Cannot reach SessionMind. Start the local app with ./run.sh and retry.')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const message = typeof data?.detail === 'string' ? data.detail : 'SessionMind request failed (' + response.status + ').'
    throw new Error(message)
  }
  return data
}

export function post(path, data) {
  return api(path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(15000)
  })
}

export function setupIssue(status, screenshots) {
  if (!status.ffmpeg) return 'Install FFmpeg to decode meeting audio.'
  const {llm, stt, vision} = status.providers
  const problem = [llm, stt, ...(screenshots ? [vision] : [])].find(engine => !engine.ok)
  return problem?.detail || ''
}
