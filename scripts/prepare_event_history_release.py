"""Package tested backend files and the built HMI, without unrelated sources."""
import hashlib
import json
from pathlib import Path
from datetime import datetime, timezone
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / 'artifacts' / 'event-history' / 'web'
release = 'event-history-' + datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
output = BUILD.parent / 'event-history.zip'
files = {name: ROOT / 'backend' / name for name in ('api.py', 'mqtt.py', 'event_history.py')}
files['static/index.html'] = BUILD / 'index.html'
files.update({'static/' + file.relative_to(BUILD).as_posix(): file for file in (BUILD / 'assets').rglob('*') if file.is_file()})
manifest = {
    'release': release,
    'before': {
        'mqtt.py': '516ac195f7ef8252495d905ecbfb75647fe1d393c1c79c64ebb806bfccfc0b67',
        'api.py': 'f30673f14a19badffd71f9d9434fa239b047a02f83c7a792177899dd40e2c113',
        'event_history.py': None,
        'static/index.html': 'c6af9709f9daf4bcb3077ff648a9e69e1bb5eff70c9dfc8445dbb98c91fdc6b7',
    },
    'files': {name: hashlib.sha256(path.read_bytes()).hexdigest() for name, path in files.items()},
}
with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
    archive.writestr('manifest.json', json.dumps(manifest))
    for name, path in files.items():
        archive.write(path, 'payload/' + name)
    archive.write(ROOT / 'scripts' / 'restart_drive_backend_vps.py', 'restart_backend.py')
print(json.dumps({'bundle': str(output), 'release': release, 'files': len(files)}))
