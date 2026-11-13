"""Create one clearly labeled backup test record; never commands physical equipment."""
import json
import os
import sys
from datetime import datetime, time, timedelta, timezone
from pathlib import Path

base = Path(__file__).resolve().parent
if base != Path('C:/backend'):
    raise SystemExit('Run only from C:/backend on the VPS.')
os.chdir(base)
sys.path.insert(0, str(base))
from db import Device, SessionLocal, TelemetryLog

zone = timezone(timedelta(hours=7))
day = datetime.now(zone).date() - timedelta(days=1)
timestamp = datetime.combine(day, time(hour=12), zone).isoformat()
device_id = 'backup_test_drive'
source = 'drive_backup_test'
with SessionLocal() as session:
    device = session.get(Device, device_id)
    if device and device.name != 'THU NGHIEM SAO LUU DRIVE':
        raise SystemExit('Test device ID is already in use; no data changed.')
    if not device:
        session.add(Device(id=device_id, name='THU NGHIEM SAO LUU DRIVE', status='offline'))
        session.flush()
    existing = session.query(TelemetryLog).filter_by(
        device_id=device_id, recorded_at=timestamp, source=source).first()
    if existing:
        print(json.dumps({'created': False, 'device_id': device_id, 'day': day.isoformat(), 'id': existing.id}))
    else:
        record = TelemetryLog(device_id=device_id, seq=0, recorded_at=timestamp,
            soil_json=json.dumps([41, 43, 46, 48]), temperature_c=26, rh_pct=70, vpd_kpa=0.99,
            rows_json=json.dumps([{'id': 1, 'valve': False, 'daily_l': 1.0},
                                  {'id': 2, 'valve': False, 'daily_l': 0.8},
                                  {'id': 3, 'valve': False, 'daily_l': 0.6}]),
            tank_ok=1, pump_on=0, control_mode='manual', source=source)
        session.add(record)
        session.commit()
        print(json.dumps({'created': True, 'device_id': device_id, 'day': day.isoformat(), 'id': record.id}))
