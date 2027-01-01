import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {capture} from '../firefox/capture.js'

const manifest = JSON.parse(readFileSync(new URL('../firefox/manifest.json', import.meta.url)))
test('Firefox does not require cloud permissions for local transcription', async () => {
  assert.deepEqual(manifest.permissions, ['storage', 'activeTab', 'scripting'])
  assert.deepEqual(manifest.host_permissions, ['http://127.0.0.1/*'])
  assert.deepEqual(manifest.optional_host_permissions, ['<all_urls>'])
  assert.equal(manifest.action.default_popup, 'record.html?popup')
  const data = manifest.browser_specific_settings.gecko.data_collection_permissions
  assert.deepEqual(data.required, ['none'])
  globalThis.location = {protocol: 'moz-extension:'}
  try {
    const {providerPermissions} = await import('../extension/providers.js?firefox-test')
    assert.deepEqual(providerPermissions('https://example.com/v1'), {
      origins: ['https://example.com/*'], data_collection: data.optional
    })
  } finally {
    delete globalThis.location
  }
})

test('video-only sharing keeps an explicitly selected microphone running', async () => {
  const released = []
  const resources = []
  const streams = []
  const devices = {
    getDisplayMedia: async () => ({getAudioTracks: () => [], getTracks: () => [{stop: () => released.push('video')}]}),
    getUserMedia: async () => 'headset'
  }
  Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: devices})
  try {
    const controller = {}
    await capture({screenshots: true, system: true, microphone: true}, streams, resources, controller)
    assert.match(controller.issue, /System unavailable/)
    assert.deepEqual(streams, [{kind: 'microphone', stream: 'headset', speaker: 'Me'}])
    resources.forEach(release => release())
    assert.deepEqual(released, ['video'])
  } finally {
    delete navigator.mediaDevices
  }
})

test('microphone-only mode never opens a display picker', async () => {
  const input = {label: 'simulated microphone'}
  const streams = []
  Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: {
    getUserMedia: async () => input,
    getDisplayMedia: () => assert.fail('Unexpected screen access')
  }})
  try {
    const display = await capture({microphone: true}, streams, [])
    assert.equal(display, undefined)
    assert.deepEqual(streams, [{kind: 'microphone', stream: input, speaker: 'Me'}])
  } finally {
    delete navigator.mediaDevices
  }
})

test('tab screenshots reject a change of selection even during capture', async () => {
  const {selectedFrame} = await import('../firefox/tab.js')
  const source = {id: 12, windowId: 3, url: 'https://meeting.example/'}
  let active = false
  let captures = 0
  const tabs = {
    get: async id => ({...source, id, active}),
    captureVisibleTab: async windowId => {
      assert.equal(windowId, source.windowId)
      captures++
      active = false
    }
  }
  await assert.rejects(selectedFrame(source, tabs), /Return to the selected/)
  assert.equal(captures, 0)
  active = true
  await assert.rejects(selectedFrame(source, tabs), /Return to the selected/)
  assert.equal(captures, 1)
})

test('advanced microphone choice is exact and the browser default stays unconstrained', async () => {
  const {audioConstraints} = await import('../extension/audio.js')
  assert.equal(audioConstraints('').audio.deviceId, undefined)
  assert.deepEqual(audioConstraints('headset').audio.deviceId, {exact: 'headset'})
})

test('Firefox 2.4 preserves the cross-browser screenshot shortcut', () => {
  const chrome = JSON.parse(readFileSync(new URL('../extension/manifest.json', import.meta.url)))
  assert.equal(manifest.version, '2.4.1')
  assert.deepEqual(chrome.commands.snapshot, manifest.commands.snapshot)
  assert.equal(manifest.commands.snapshot.suggested_key.default, 'Alt+Shift+M')
})

test('system never silently opens the default microphone or a screen picker', async () => {
  const calls = []
  Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: {
    getUserMedia: async options => { calls.push(options); return 'monitor' },
    getDisplayMedia: () => assert.fail('Unexpected display picker')
  }})
  try {
    await assert.rejects(capture({system: true}, [], []), /meeting page/)
    assert.deepEqual(calls, [])
    const streams = []
    await capture({system: true, loopback: 'speaker-monitor'}, streams, [])
    assert.deepEqual(calls, [{audio: {echoCancellation: false, deviceId: {exact: 'speaker-monitor'}}}])
    assert.equal(streams[0].kind, 'system')
  } finally {
    delete navigator.mediaDevices
  }
})

test('background screenshots always use the selected tab ID and reject navigation', async () => {
  const {selectedFrame} = await import('../firefox/tab.js')
  const source = {id: 41, windowId: 3, url: 'https://meeting.example/'}
  let url = source.url
  const tabs = {
    get: async () => ({...source, url, active: false}),
    captureVisibleTab: () => assert.fail('Would capture a different tab'),
    captureTab: async id => { assert.equal(id, 41); return 'frame' }
  }
  globalThis.Image = class { async decode() {} }
  try {
    assert.equal((await selectedFrame(source, tabs)).src, 'frame')
    tabs.captureTab = async () => { url = 'https://another.example/'; return 'other' }
    await assert.rejects(selectedFrame(source, tabs), /Meeting tab changed/)
  } finally {
    delete globalThis.Image
  }
})

test('tab capture drains the last system audio chunk before disconnecting and can restart', async () => {
  const {tabInput} = await import('../firefox/tab.js')
  const options = {sourceId: 19, sourceUrl: 'https://meeting.example/room', chunkSeconds: 22}
  const events = []
  function connect(id, {frameId}) {
    assert.equal(id, options.sourceId)
    assert.equal(frameId, 0)
    let receive, lost
    return {
      onMessage: {addListener(fn) { receive = fn }},
      onDisconnect: {addListener(fn) { lost = fn }},
      postMessage(message) {
        events.push(message.type)
        if (message.type === 'start') {
          assert.equal(message.sourceUrl, options.sourceUrl)
          assert.equal(message.chunkSeconds, 22)
        } else {
          queueMicrotask(() => {
            receive({type: 'audio', bytes: new Uint8Array([1, 2]).buffer, startedAt: 123})
            receive({type: 'closed'})
          })
        }
      },
      disconnect() { events.push('disconnect'); lost() }
    }
  }
  let url = options.sourceUrl
  globalThis.browser = {
    tabs: {get: async () => ({url, active: false}), connect},
    scripting: {executeScript: async ({target, files}) => {
      assert.deepEqual(target, {tabId: options.sourceId})
      assert.deepEqual(files, ['listen.js'])
    }}
  }
  const controller = {
    enqueue(blob, speaker, at) {
      assert.equal(blob.size, 2)
      assert.equal(speaker, 'Meeting Speaker')
      assert.equal(at, 123)
      events.push('audio')
    },
    lost: () => assert.fail('Manual stop must not report a lost tab')
  }
  try {
    for (let i = 0; i < 2; i++) {
      const source = await tabInput(options, controller)
      source.start()
      await source.close()
      assert.deepEqual(events.splice(0), ['start', 'stop', 'audio', 'disconnect'])
    }
    url = 'https://another.example/'
    await assert.rejects(tabInput(options, controller), /meeting tab again/)
  } finally {
    delete globalThis.browser
  }
})

test('a revoked screenshot permission cannot be used by a stale Firefox context', async () => {
  const {selectedFrame} = await import('../firefox/tab.js')
  const tab = {id: 14, windowId: 2, url: 'https://meeting.example/', active: false}
  const tabs = {
    get: async () => tab,
    captureTab: () => assert.fail('Background screenshot permission was revoked'),
    captureVisibleTab: () => assert.fail('Another tab is in front')
  }
  await assert.rejects(selectedFrame(tab, tabs, false), /Return to the selected/)
})

test('manual tab screenshots are idle until requested and stay bound to the original page', async () => {
  const source = {id: 8, windowId: 1, active: true, url: 'https://meeting.example/'}
  const resources = []
  const reads = []
  let changed
  globalThis.browser = {tabs: {
    get: async id => { assert.equal(id, source.id); return source },
    captureVisibleTab: async id => { reads.push(id); return 'meeting frame' },
    onUpdated: {
      addListener(fn) { changed = fn },
      removeListener(fn) { assert.equal(changed, fn); changed = null }
    }
  }}
  globalThis.Image = class { async decode() {} }
  Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: {
    getUserMedia: async () => 'headset',
    getDisplayMedia: () => assert.fail('Manual mode must not open a screen picker')
  }})
  try {
    const read = await capture({
      manualTab: true, screenshots: false, microphone: true,
      sourceId: source.id, sourceUrl: source.url
    }, [], resources)
    assert.deepEqual(reads, [])
    assert.equal((await read()).src, 'meeting frame')
    assert.deepEqual(reads, [source.windowId])
    changed(source.id, {status: 'loading'})
    await assert.rejects(read(), /navigation stopped/)
    assert.equal(reads.length, 1)
    resources.forEach(release => release())
    assert.equal(changed, null)
  } finally {
    delete globalThis.browser
    delete globalThis.Image
    delete navigator.mediaDevices
  }
})

test('shortcut results give distinct toolbar feedback and never restore REC after stop', async () => {
  const {notify} = await import('../firefox/capture.js')
  const badges = []
  globalThis.browser = {
    action: {setBadgeText: async ({text}) => badges.push(text)},
    storage: {session: {set: async () => {}}}
  }
  try {
    for (const state of ['capturing', 'saved', 'duplicate', 'error']) {
      await notify({phase: 'recording', snapshotFeedback: {state, at: Date.now()}})
    }
    await notify({phase: 'ready'})
    assert.deepEqual(badges, ['…', '✓', 'DUP', '!', ''])
  } finally {
    delete globalThis.browser
  }
})
