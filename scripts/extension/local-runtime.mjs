// Strip the upstream CDN defaults as well as disabling them at runtime.
// The store package must stay self-contained even during WASM initialization.
import {readFileSync, writeFileSync} from 'node:fs'
const path = new URL('../../extension/vendor/transformers.min.js', import.meta.url)
const source = readFileSync(path, 'utf8')
const local = source.replace(/`https:\/\/cdn\.jsdelivr\.net\/npm\/@huggingface\/transformers@[^\x60]+`/, "new URL('./',import.meta.url).href")
  .replace('allowRemoteModels:!0,remoteHost:"https://huggingface.co/"', 'allowRemoteModels:!1,remoteHost:""')
if (local.includes('cdn.jsdelivr.net') || !local.includes('allowRemoteModels:!1')) throw new Error('Inspect upstream network defaults')
writeFileSync(path, '// SessionMind modification: local-only model and WASM defaults.\n' + local)
