"""Package Microsoft Edge from the verified Chrome ZIP, keeping Chromium API names."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json

root = Path(__file__).resolve().parents[2]
out = root / 'SessionMind-Edge.zip'
with ZipFile(root / 'SessionMind-Chrome.zip') as original, ZipFile(out, 'w', ZIP_DEFLATED) as target:
    for entry in original.infolist():
        if entry.is_dir():
            continue
        name = entry.filename
        data = original.read(name)
        if data != (root / 'extension' / name).read_bytes():
            raise ValueError(f'Rebuild the Chrome package before packaging Edge: {name}')
        if name in ('settings.html', 'microphone.js', 'popup.js'):
            data = data.replace(b'Chrome', b'Microsoft Edge')
        target.writestr(name, data)

with ZipFile(out) as z:
    manifest = json.loads(z.read('manifest.json'))
    assert manifest['manifest_version'] == 3 and 'update_url' not in manifest
    assert z.testzip() is None
    print('Verified', out.name, manifest['version'])
