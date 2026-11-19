"""Run on VPS via stdin. Read-only diagnostics; print a strict allowlist."""
import os
import sys
import json
import hashlib
import urllib.request
from datetime import datetime, timezone, timedelta

os.chdir('C:/backend')
sys.path.insert(0, 'C:/backend')
from dotenv import load_dotenv
load_dotenv('.env')
from auth import create_access_token
from db import SessionLocal, User, Device, TelemetryLog, engine
from sqlalchemy import inspect, text

out = {'checked_at': datetime.now(timezone.utc).isoformat()}
from pathlib import Path
out['source_hashes'] = {name: hashlib.sha256(Path(name).read_bytes()).hexdigest() for name in ('api.py','db.py','mqtt.py','main.py','auth.py','firmware_ota.py')}
with SessionLocal() as db:
    admin = db.query(User).filter(User.role == 'admin').first()
    token = create_access_token({'sub': admin.id, 'role': 'admin'}, expires_delta=timedelta(minutes=2))
    dev = db.get(Device, 'stm32_hvnn_test_01')
    cfg = json.loads(dev.config_json or '{}') if dev else {}
    out['device'] = {'status': dev.status, 'last_seen_at': str(dev.last_seen_at), 'last_seq': dev.last_seq} if dev else None
    out['config'] = {k: cfg.get(k) for k in ('scheduleHour','scheduleMinute','row1Mode','row1DurationSec','autoSliceSeconds','targetL','maxSeconds','potDripRateLph','low','high','soakSeconds')}
    out['config_wire_bytes'] = len(json.dumps(cfg).encode())
    latest = db.query(TelemetryLog).filter(TelemetryLog.device_id == 'stm32_hvnn_test_01').order_by(TelemetryLog.id.desc()).first()
    out['latest'] = {k: str(getattr(latest,k)) for k in ('id','seq','received_at','recorded_at','pump_on','control_mode','soil_json','rows_json')} if latest else None
    out['raw_log_table_exists'] = 'mqtt_message_logs' in inspect(engine).get_table_names()
    if engine.dialect.name == 'sqlite':
        out['telemetry_sql'] = db.execute(text("SELECT sql FROM sqlite_master WHERE name='telemetry_logs'")).scalar()

for endpoint in ('health','firmware/status','devices/stm32_hvnn_test_01/mqtt-messages?limit=1'):
    try:
        req = urllib.request.Request('http://127.0.0.1:10000/'+endpoint, headers={'Authorization':'Bearer '+token})
        with urllib.request.urlopen(req,timeout=15) as response:
            data=json.load(response)
        if endpoint.startswith('devices/'):
            out['mqtt_log_endpoint_status']=200
        elif endpoint == 'health':
            out['health']={k:v for k,v in data.items() if k in ('status','mqtt_connected','mqtt_configured','database','version')}
        else:
            out['ota_keys']=list(data)
            out['ota']={k:data.get(k) for k in ('mqtt_connected','probe_ready','last_seen','stm32_link')}
            op=data.get('operation') or {}
            out['operation']={k:op.get(k) for k in ('id','state','phase','started_at','updated_at','finished_at','sha256','size')}
            records=data.get('logs') or data.get('messages') or []
            out['esp_new_marker_seen']=any('fw=ota-reliability-v1' in str(item) for item in records)
            out['firmware']={k:v for k,v in (data.get('firmware') or {}).items() if k in ('filename','size','sha256','uploaded_at')}
    except Exception as exc:
        out[endpoint+'_error']=getattr(exc,'code',type(exc).__name__)
print(json.dumps(out,ensure_ascii=True,indent=2))
