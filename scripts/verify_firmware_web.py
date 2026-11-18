"""Read-only VPS verification. Never publishes MQTT or exposes credentials."""
import json
import os
from pathlib import Path
import sys
from datetime import timedelta
import urllib.error
import urllib.request

root = Path('C:/backend')
os.chdir(root)
sys.path.insert(0, str(root))
from dotenv import load_dotenv
load_dotenv(root / '.env')
from auth import create_access_token
from db import SessionLocal, User

base = 'http://127.0.0.1:10000'
with urllib.request.urlopen(base + '/health', timeout=10) as response:
    health = json.load(response)
result = {'healthy': health['status'] == 'healthy', 'mqtt_connected': health['mqtt_connected']}
try:
    urllib.request.urlopen(base + '/firmware/status', timeout=10)
    raise AssertionError('OTA status unexpectedly public')
except urllib.error.HTTPError as exc:
    assert exc.code == 401
    result['unauthenticated_status'] = exc.code
secret = os.getenv('JWT_SECRET', '').strip()
if secret and not secret.startswith('CHANGE_ME'):
    with SessionLocal() as db:
        admin = db.query(User).filter(User.role == 'admin').first()
        assert admin is not None
        token = create_access_token({'sub': admin.id, 'role': 'admin'}, expires_delta=timedelta(minutes=2))
    req = urllib.request.Request(base + '/firmware/status', headers={'Authorization': 'Bearer ' + token})
    with urllib.request.urlopen(req, timeout=10) as response:
        state = json.load(response)
    assert state['device_id'] == 'stm32_hvnn_test_01' and state['configured']
    result.update(authenticated_status=200, ota_station=state['device_id'], probe_ready=state['probe_ready'], operation=state['operation']['state'] if state['operation'] else None)
else:
    result.update(authenticated_status='skipped: ephemeral server signing key', ota_station=os.getenv('OTA_DEVICE_ID'))
try:
    urllib.request.urlopen(base + '/firmware/files/' + '0' * 64 + '.bin?expires=1&sig=invalid', timeout=10)
    raise AssertionError('Unsigned firmware download allowed')
except urllib.error.HTTPError as exc:
    assert exc.code == 403
    result['invalid_download_signature'] = exc.code
print(json.dumps(result))
