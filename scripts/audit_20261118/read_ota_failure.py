"""Read-only VPS OTA diagnostics. No commands to devices; no tokens/URLs printed."""
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

os.chdir('C:/backend')
sys.path.insert(0, 'C:/backend')
from dotenv import load_dotenv
load_dotenv('.env')
from auth import create_access_token
from db import SessionLocal, User
with SessionLocal() as db:
    admin = db.query(User).filter(User.role == 'admin').first()
    token = create_access_token({'sub': admin.id, 'role': 'admin'}, expires_delta=timedelta(minutes=2))

def get(path):
    request = urllib.request.Request('http://127.0.0.1:10000/'+path, headers={'Authorization': 'Bearer '+token})
    with urllib.request.urlopen(request, timeout=15) as response:
        return json.load(response)

def safe(value):
    return re.sub(r'https?://\S+', '[firmware URL]', str(value))[:600]

status = get('firmware/status')
health = get('health')
operation = status.get('operation') or {}
out = {
    'checked_at': datetime.now(timezone.utc).isoformat(),
    'health': {k: health.get(k) for k in ('status', 'mqtt_connected')},
    'status': {k: status.get(k) for k in ('probe_ready', 'stm32_link', 'last_seen', 'programmer')},
    'operation': {k: safe(operation[k]) for k in ('state', 'phase', 'detail', 'started_at', 'last_progress_at', 'size', 'sha256') if k in operation},
    'logs': [{'time': row.get('time'), 'message': safe(row.get('message', ''))} for row in status.get('logs', [])][-50:],
}
storage = Path(os.getenv('OTA_STORAGE_DIR', 'C:/backend/firmware_uploads'))
if storage.exists():
    files = sorted(storage.glob('*.json'), key=lambda p: p.stat().st_mtime, reverse=True)
    out['recent_images'] = []
    for path in files[:6]:
        if path.name == 'active.json':
            continue
        record = json.loads(path.read_text(encoding='utf-8'))
        image = path.with_suffix('.bin')
        import struct
        vectors = struct.unpack('<II', image.read_bytes()[:8]) if image.exists() else None
        out['recent_images'].append({k: record.get(k) for k in ('size', 'sha256')})
        out['recent_images'][-1]['vectors'] = [hex(v) for v in vectors] if vectors else None
print(json.dumps(out, ensure_ascii=True, indent=2))
