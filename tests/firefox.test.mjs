import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {capture} from '../firefox/capture.js'

const manifest = JSON.parse(readFileSync(new URL('../firefox/manifest.json', import.meta.url)))
test('Firefox does not require cloud permissions for local transcription', async () => {
  assert.deepEqual(manifest.permissions, ['storage', 'activeTab'])
  assert.deepEqual(manifest.host_permissions, ['http://127.0.0.1/*'])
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

test('video-only sharing never falls back to microphone capture', async () => {
  const released = []
  const resources = []
  const streams = []
  const devices = {
    getDisplayMedia: async () => ({getAudioTracks: () => [], getTracks: () => [{stop: () => released.push('video')}]}),
    getUserMedia: () => assert.fail('Unexpected microphone access')
  }
  Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: devices})
  try {
    await assert.rejects(capture({sharedAudio: true, microphone: true}, streams, resources), /no shared audio/)
    resources.forEach(release => release())
    assert.deepEqual(released, ['video'])
    assert.deepEqual(streams, [])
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
    assert.deepEqual(streams, [{stream: input, speaker: 'Meeting Speaker'}])
  } finally {
    delete navigator.mediaDevices
  }
})
