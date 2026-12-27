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
  provider: 'groq', key: '', groqModel: 'llama-3.3-70b-versatile',
  speechModel: 'whisper-large-v3-turbo', ollamaModel: '', language: 'en'
}

export async function settings() {
  const saved = await transact(['settings'], 'readonly', s => s.get('ai'))
  return {...defaults, ...saved}
}

export const saveSettings = value => transact(['settings'], 'readwrite', s => s.put(value, 'ai'))
export const meeting = id => transact(['meetings'], 'readonly', m => m.get(id))
export const saveMeeting = value => transact(['meetings'], 'readwrite', m => m.put(value))
export async function meetings() {
  const rows = await transact(['meetings'], 'readonly', m => m.getAll())
  return rows.sort((a, b) => b.startedAt - a.startedAt)
}

const imageRange = id => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER])
export const saveSnapshot = value => transact(['snapshots'], 'readwrite', s => s.put(value))
export const snapshots = id => transact(['snapshots'], 'readonly', s => s.getAll(imageRange(id)))
export const removeMeeting = id => transact(['meetings', 'snapshots'], 'readwrite', (m, s) => {
  m.delete(id)
  s.delete(imageRange(id))
})
