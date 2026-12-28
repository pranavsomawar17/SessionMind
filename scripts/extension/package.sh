#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ -n "$(git status --porcelain -- extension)" ]]; then
  echo "Commit extension changes before packaging HEAD." >&2
  exit 1
fi
(cd scripts/extension && sha256sum -c assets.sha256)
node tests/extension.test.mjs
git archive --format=zip -o SessionMind-Chrome.zip HEAD:extension
python3 - <<'PY'
import json, struct, zipfile
from pathlib import Path
with zipfile.ZipFile('SessionMind-Chrome.zip') as z:
    assert z.testzip() is None
    m = json.loads(z.read('manifest.json'))
    assert m['manifest_version'] == 3 and len(m['description']) <= 132
    for path in [*m['icons'].values(),m['background']['service_worker'],m['options_page'],m['action']['default_popup']]:
        assert path in z.namelist(), path
    for name in z.namelist():
        assert not name.startswith(('.', '_')) and not name.endswith(('.pem','.env','.docx','.db','.map')), name
        if not name.endswith('/'):
            assert z.read(name) == (Path('extension') / name).read_bytes()
    for path in Path('store/images').glob('*.png'):
        data = path.read_bytes()
        expected = (440,280) if path.name == 'tile.png' else (1280,800)
        assert struct.unpack('>II', data[16:24]) == expected and data[24:26]==bytes([8,2]), path
    print('Verified SessionMind-Chrome.zip', m['version'])
PY
