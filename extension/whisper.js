// Dedicated worker so local inference cannot stall MediaRecorder or the controls.
import {env, pipeline} from './vendor/transformers.min.js'

const assets = new URL('./vendor/', import.meta.url).href
env.allowLocalModels = true
env.allowRemoteModels = false
env.localModelPath = assets
env.useBrowserCache = false
env.backends.onnx.wasm.wasmPaths = assets
env.backends.onnx.wasm.numThreads = 1
let transcriber

self.onmessage = async ({data}) => {
  try {
    transcriber ??= await pipeline('automatic-speech-recognition', 'whisper-base', {device: 'wasm', dtype: 'q8'})
    const result = await transcriber(data.samples, {
      task: 'transcribe', ...(data.language ? {language: data.language} : {}),
      chunk_length_s: 28, stride_length_s: 3, return_timestamps: false, max_new_tokens: 180, no_repeat_ngram_size: 6
    })
    self.postMessage({segments: result.chunks || [{text: result.text}]})
  } catch (error) {
    self.postMessage({error: 'Local Whisper failed. ' + error.message})
  }
}
