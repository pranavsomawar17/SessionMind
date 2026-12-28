#!/usr/bin/env bash
# Rebuild the extension's offline assets after npm ci --ignore-scripts.
set -eu
cd "$(dirname "$0")"
dest=../../extension/vendor
model="$dest/whisper-base"
mkdir -p "$model/onnx"
cp node_modules/@huggingface/transformers/dist/{transformers.min.js,ort-wasm-simd-threaded.jsep.{wasm,mjs}} "$dest/"
node local-runtime.mjs
cp node_modules/@huggingface/transformers/LICENSE "$dest/Apache-2.0.txt"
cp node_modules/fflate/LICENSE "$dest/fflate-LICENSE.txt"
cp node_modules/fflate/esm/browser.js "$dest/fflate.js"
fetch_asset() {
  curl --retry 3 --fail --silent --show-error --location --output "$2.part" "$1"
  mv "$2.part" "$2"
}
fetch_asset https://raw.githubusercontent.com/microsoft/onnxruntime/v1.22.0/LICENSE "$dest/ONNX-LICENSE.txt"
fetch_asset https://raw.githubusercontent.com/openai/whisper/main/LICENSE "$dest/Whisper-LICENSE.txt"
revision=64da57285918e20ea79ea5c88eed7197933abaa8
for file in config.json generation_config.json tokenizer.json tokenizer_config.json preprocessor_config.json onnx/{encoder_model,decoder_model_merged}_quantized.onnx; do
  if test -f "$model/$file" && test -f assets.sha256 && grep "  $model/$file$" assets.sha256 | sha256sum --check --status; then continue; fi
  fetch_asset "https://huggingface.co/Xenova/whisper-base/resolve/$revision/$file" "$model/$file"
done
if test -f assets.sha256; then sha256sum --check assets.sha256; fi
