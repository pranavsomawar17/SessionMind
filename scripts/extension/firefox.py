"""Build the Firefox upload and its matching reviewer source archive with Python 3."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib, json

root = Path(__file__).resolve().parents[2]
build = root / 'scripts/extension'
shared = root / 'extension'
specific = root / 'firefox'
files = {}
for pattern in ('icons/*.png', 'vendor/**/*', 'NOTICE.md', '*.css', 'settings.*', 'history.*',
                'audio.js', 'widget.js', 'privacy.js', 'api.js', 'engine.js', 'providers.js', 'report.js', 'snapshots.js',
                'store.js', 'whisper.js', 'word.js'):
    for path in shared.glob(pattern):
        if path.is_file():
            files[path.relative_to(shared).as_posix()] = path
for path in specific.iterdir():
    if path.suffix in ('.html', '.css', '.js', '.json'):
        files[path.name] = path

for entry in (build/'assets.sha256').read_text().splitlines():
    digest, name = entry.split()
    asset = (build / name).resolve()
    if files.get(asset.relative_to(shared).as_posix()) != asset or hashlib.sha256(asset.read_bytes()).hexdigest() != digest:
        raise ValueError(f'Unexpected vendor file: {name}')

def package(dest, entries):
    with ZipFile(root / dest, 'w', compression=ZIP_DEFLATED) as z:
        for name, path in sorted(entries.items()):
            data = path.read_bytes()
            if name == 'settings.html':
                data = data.replace(b'Chrome', b'Firefox').replace(b'meeting tab', b'recorder tab')
            # Firefox supports globalThis. Remove the upstream legacy eval
            # fallback and pin the ONNX dynamic import to the shipped runtime.
            if name in ('vendor/ort-wasm-simd-threaded.jsep.mjs', 'vendor/transformers.min.js'):
                data = data.replace(b'"object"==typeof globalThis?globalThis:Function("return this")()', b'globalThis')
                data = data.replace(b'(await import(e)).default', b'(await import("./ort-wasm-simd-threaded.jsep.mjs")).default')
            z.writestr(name, data)
    with ZipFile(root / dest) as z:
        if z.testzip() or (root / dest).stat().st_size > 200_000_000:
            raise ValueError('Invalid archive')
        print(dest, len(z.namelist()), 'files')

manifest = json.loads(files['manifest.json'].read_text())
for page in [*manifest['background']['scripts'], manifest['options_ui']['page'],
             manifest['action']['default_popup'].split('?')[0], 'record.html', 'frames.html', 'listen.js',
             *manifest['icons'].values()]:
    if page not in files:
        raise ValueError(page)
package('SessionMind-Firefox.zip', files)
source = [*files.values(), Path(__file__).resolve(), build/'assets.sha256', build/'local-runtime.mjs',
          build/'vendor.sh', build/'package.json', build/'package-lock.json', specific/'BUILD.md']
package('SessionMind-Firefox-source.zip', {p.relative_to(root).as_posix(): p for p in source})
