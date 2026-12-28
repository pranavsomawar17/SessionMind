// Shared by extension pages and the offscreen document (which cannot use chrome.storage).
let connection
function database() {
  return connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('sessionmind', 1)
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('settings')
      db.createObjectStore('meetings', {keyPath: 'id'})
      db.createObjectStore('snapshots', {keyPath: ['meetingId', 'time']})
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function transact(stores, mode, work) {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode)
    const request = work(...stores.map(name => tx.objectStore(name)))
    tx.oncomplete = () => resolve(request?.result)
    tx.onabort = () => reject(tx.error || new Error('Could not save meeting data. Check available storage.'))
  })
}

export const defaults = {
  provider: 'groq', profiles: {}, keys: [], groqModel: 'openai/gpt-oss-120b',
  snapshotSeconds: 30, groqVision: 'qwen/qwen3.8-27b', localVision: '',
  speechModel: 'whisper-large-v3-turbo', ollamaModel: '', language: 'en'
}

// Only extension pages can access this IndexedDB. The non-extractable key
// protects against reading the raw settings record, not a compromised profile.
let cachedKey
function profileKey() {
  return cachedKey ??= navigator.locks.request('profile-key', async () => {
    const key = await transact(['settings'], 'readonly', s => s.get('profileKey'))
    if (key) return key
    const created = await crypto.subtle.generateKey({name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt'])
    await transact(['settings'], 'readwrite', s => s.add(created, 'profileKey'))
    return created
  })
}

const encoder = new TextEncoder()
async function seal(data, label) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const bytes = data instanceof Blob ? await data.arrayBuffer() : encoder.encode(JSON.stringify(data))
  const encrypted = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: encoder.encode(label)}, await profileKey(), bytes)
  return {iv, encrypted}
}

async function openRecord(value, label) {
  const bytes = await crypto.subtle.decrypt({
    name: 'AES-GCM', iv: value.iv, additionalData: encoder.encode(label)
  }, await profileKey(), value.encrypted)
  return label.startsWith('image:') ? new Blob([bytes], {type: 'image/jpeg'}) : JSON.parse(new TextDecoder().decode(bytes))
}

async function writeSettings(config) {
  const value = await seal(Object.fromEntries(Object.keys(defaults).map(k => [k, config[k] ?? defaults[k]])), 'settings')
  await transact(['settings'], 'readwrite', s => s.put(value, 'ai'))
}

export const saveSettings = value => navigator.locks.request('settings', () => writeSettings(value))
export const settings = () => navigator.locks.request('settings', async () => {
  const saved = await transact(['settings'], 'readonly', s => s.get('ai'))
  if (!saved) return {...defaults, keys: []}
  if (saved.encrypted) return {...defaults, ...await openRecord(saved, 'settings')}
  // Upgrade the old plaintext single-key record and retired default models.
  const {key, ...options} = saved
  const config = {...defaults, ...options, keys: key ? [key] : []}
  if (['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'].includes(config.groqModel)) {
    config.groqModel = defaults.groqModel
  }
  await writeSettings(config)
  return config
})

const readMeeting = row => row?.encrypted ? openRecord(row, 'meeting:' + row.id) : row
export async function meeting(id) {
  return readMeeting(await transact(['meetings'], 'readonly', m => m.get(id)))
}

// Capture each revision before async encryption. Keep writes in capture order
// even when a microphone segment and tab audio finish at the same time.
export function saveMeeting(value) {
  const data = structuredClone(value)
  return navigator.locks.request('meeting:' + data.id, async () => {
    const row = {id: data.id, ...await seal(data, 'meeting:' + data.id)}
    await transact(['meetings'], 'readwrite', m => m.put(row))
  })
}

export async function meetings() {
  const rows = await transact(['meetings'], 'readonly', m => m.getAll())
  const history = await Promise.all(rows.map(readMeeting))
  return history.sort((a, b) => b.startedAt - a.startedAt)
}

const imageRange = id => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER])
const imageLabel = (id, time) => 'image:' + id + ':' + time
export async function saveSnapshot({meetingId, time, image}) {
  const row = {meetingId, time, ...await seal(image, imageLabel(meetingId, time))}
  await transact(['snapshots'], 'readwrite', s => s.put(row))
}

export async function snapshots(id) {
  const rows = await transact(['snapshots'], 'readonly', s => s.getAll(imageRange(id)))
  return Promise.all(rows.map(async row => row.encrypted
    ? {meetingId: id, time: row.time, image: await openRecord(row, imageLabel(id, row.time))}
    : row))
}

export const removeMeeting = id => navigator.locks.request('meeting:' + id, () =>
  transact(['meetings', 'snapshots'], 'readwrite', (m, s) => {
    m.delete(id)
    s.delete(imageRange(id))
  }))

// Upgrade 2.0 records one at a time, keeping the original until the encrypted
// replacement is ready. A deleted or concurrently updated row must stay that way.
export async function migrateHistory() {
  await settings()
  for (const store of ['meetings', 'snapshots']) {
    const ids = await transact([store], 'readonly', s => s.getAllKeys())
    for (const id of ids) {
      const row = await transact([store], 'readonly', s => s.get(id))
      if (!row || row.encrypted) continue
      const next = store === 'meetings'
        ? {id, ...await seal(row, 'meeting:' + id)}
        : {meetingId: id[0], time: id[1], ...await seal(row.image, imageLabel(...id))}
      await transact([store], 'readwrite', s => {
        const request = s.get(id)
        request.onsuccess = () => {
          if (request.result && !request.result.encrypted) s.put(next)
        }
      })
    }
  }
}
