# SessionMind for desktop Firefox

From the extracted source archive root, run `python3 scripts/extension/firefox.py` with Python 3.10 or later on Linux. No network access or package install is needed. The Firefox submission is `SessionMind-Firefox.zip`. Compare extracted files by content as archive timestamps can differ.

This is an unbundled WebExtension. The browser-specific files are in `firefox/`. The script copies shared modules and assets from `extension/`, updates browser wording in settings.html and verifies the SHA-256 hashes of the vendor files. Chrome-only files are excluded. In the Firefox output the builder removes two legacy Function constructors for browsers without globalThis and fixes the ONNX runtime import to the packaged module. These changes are made after verifying the original vendor checksums.

Vendor provenance and licenses are in `extension/NOTICE.md`. The bundled Transformers.js distribution and its ONNX Runtime WASM are from the version pinned in `scripts/extension/package-lock.json`. The changes to the upstream JS are documented in `local-runtime.mjs`. To recreate these vendor files with network access, use Node 22, npm, Bash, curl and sha256sum. From `scripts/extension`, run `npm ci --ignore-scripts`, then `bash vendor.sh`. The included model weights and tokenizer are data and are used locally. No executable code is downloaded by the add-on.
