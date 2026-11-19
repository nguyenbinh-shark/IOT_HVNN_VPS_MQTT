"""Deploy only the event presentation fix; preserve config and raw audit rows."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile
from datetime import timedelta

ROOT = Path('C:/backend').resolve()


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None


def get(path, token=None):
    headers = {'Authorization': 'Bearer ' + token} if token else {}
    with urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:10000/' + path, headers=headers), timeout=10) as response:
        return json.load(response)


def restart(helper):
    result = subprocess.run([sys.executable, str(helper)], cwd=ROOT, capture_output=True, timeout=60)
    if result.returncode:
        raise RuntimeError('Guarded backend restart failed')
    for _ in range(30):
        health = get('health')
        if health.get('status') == 'healthy' and health.get('mqtt_connected'):
            return health
        time.sleep(1)
    raise RuntimeError('Backend MQTT did not reconnect')


def main():
    os.chdir(ROOT)
    sys.path.insert(0, str(ROOT))
    from dotenv import load_dotenv
    load_dotenv(ROOT / '.env')
    from auth import create_access_token
    from db import SessionLocal, User, Device, EventLog

    def audit_snapshot():
        with SessionLocal() as db:
            device = db.get(Device, 'stm32_hvnn_test_01')
            events = db.query(EventLog).filter(EventLog.id.in_((706, 709, 712, 715))).order_by(EventLog.id).all()
            return {'config': device.config_json,
                    'events': [(e.id, e.type, e.detail_json, e.recorded_at, e.liters) for e in events]}

    with SessionLocal() as db:
        admin = db.query(User).filter(User.role == 'admin').first()
        token = create_access_token({'sub': admin.id, 'role': 'admin'}, expires_delta=timedelta(minutes=3))
    firmware = get('firmware/status', token)
    if (firmware.get('operation') or {}).get('state') in ('queued', 'running'):
        raise RuntimeError('Firmware programming in progress; deployment not applied')
    before_audit = audit_snapshot()
    with tempfile.TemporaryDirectory(prefix='hvnn-event-history-') as directory:
        stage = Path(directory).resolve()
        with zipfile.ZipFile(Path(sys.argv[1]).resolve()) as archive:
            if archive.testzip() or any(not (stage / name).resolve().is_relative_to(stage) for name in archive.namelist()):
                raise RuntimeError('Invalid deployment bundle')
            archive.extractall(stage)
        manifest = json.loads((stage / 'manifest.json').read_text(encoding='utf-8'))
        if not re.fullmatch(r'event-history-[0-9TZ-]+', manifest['release']):
            raise RuntimeError('Invalid release name')
        for rel, expected in manifest['before'].items():
            if not (ROOT / rel).resolve().is_relative_to(ROOT) or digest(ROOT / rel) != expected:
                raise RuntimeError('Live source changed: ' + rel)
        for rel, expected in manifest['files'].items():
            if rel not in ('api.py', 'mqtt.py', 'event_history.py', 'static/index.html') and not re.fullmatch(r'static/assets/[A-Za-z0-9_.-]+', rel):
                raise RuntimeError('Unexpected payload file')
            if digest(stage / 'payload' / rel) != expected:
                raise RuntimeError('Payload hash mismatch: ' + rel)
        backup = ROOT / 'deployment-backups' / manifest['release']
        backup.mkdir(parents=True, exist_ok=False)
        existed = {}
        for rel in manifest['files']:
            source = ROOT / rel
            existed[rel] = source.is_file()
            if source.is_file():
                target = backup / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(source, target)
        (backup / 'manifest.json').write_text(json.dumps({'originals': existed, 'files': manifest['files']}), encoding='utf-8')
        helper = stage / 'restart_backend.py'
        try:
            for rel in sorted(manifest['files'], key=lambda value: value == 'static/index.html'):
                target = ROOT / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(stage / 'payload' / rel, target)
            check = subprocess.run([sys.executable, '-c', 'import main; from event_history import present_event'], cwd=ROOT, capture_output=True, timeout=30)
            if check.returncode:
                raise RuntimeError('New backend import failed')
            health = restart(helper)
            for rel, expected in manifest['files'].items():
                if digest(ROOT / rel) != expected:
                    raise RuntimeError('Post-deploy hash mismatch: ' + rel)
            if audit_snapshot() != before_audit:
                raise RuntimeError('Config or original audit rows changed during deployment')
            events = get('devices/stm32_hvnn_test_01/events?limit=200')['events']
            automatic = [e for e in events if e['type'] == 'auto_stop']
            if not automatic or any(e.get('performer_name') for e in automatic):
                raise RuntimeError('Live automatic-stop presentation failed')
            report = {'deployed': True, 'release': manifest['release'], 'health': health['status'],
                      'mqtt_connected': health['mqtt_connected'], 'files_verified': len(manifest['files']),
                      'raw_history_preserved': True, 'config_unchanged': True,
                      'automatic_events_without_operator': len(automatic), 'backup': str(backup)}
            (backup / 'verification.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
            print(json.dumps(report))
        except Exception:
            for rel, was_present in existed.items():
                target = (ROOT / rel).resolve()
                if not target.is_relative_to(ROOT):
                    raise RuntimeError('Unsafe rollback path')
                if was_present:
                    shutil.copy2(backup / rel, target)
                elif target.is_file():
                    target.unlink()
            restart(helper)
            raise


if __name__ == '__main__':
    main()
