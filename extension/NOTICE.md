# Bundled dependencies

These files run locally inside the extension. The build script and checksums are in `scripts/extension/` in the SessionMind repository.

- [Transformers.js 3.8.1](https://github.com/huggingface/transformers.js/tree/3.8.1) by Hugging Face, [Apache 2.0](vendor/Apache-2.0.txt). SessionMind changes the default model and WASM paths to local-only. The browser distribution includes Microsoft [ONNX Runtime Web](https://github.com/microsoft/onnxruntime), [MIT](vendor/ONNX-LICENSE.txt).
- [Whisper Base](https://github.com/openai/whisper) by OpenAI, [MIT](vendor/Whisper-LICENSE.txt). The [Xenova quantized ONNX conversion and tokenizer](https://huggingface.co/Xenova/whisper-base/tree/64da57285918e20ea79ea5c88eed7197933abaa8) are distributed under [Apache 2.0](vendor/Apache-2.0.txt).
- [fflate 0.8.2](https://github.com/101arrowz/fflate) by Arjun Barrett, [MIT](vendor/fflate-LICENSE.txt).
