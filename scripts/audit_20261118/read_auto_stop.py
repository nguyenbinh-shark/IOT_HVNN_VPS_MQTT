"""Read-only VPS event/command correlation for the reported AUTO stop window."""
import os
import sys
import json
from datetime import datetime

os.chdir('C:/backend')
sys.path.insert(0, 'C:/backend')
from dotenv import load_dotenv
load_dotenv('.env')
from db import SessionLocal, Device, EventLog, Command, MqttMessageLog, User

dev_id = 'stm32_hvnn_test_01'
lo = datetime(2026, 11, 18, 19, 20)
hi = datetime(2026, 11, 18, 21, 10)
out = {}
with SessionLocal() as db:
    dev = db.get(Device, dev_id)
    cfg = json.loads(dev.config_json or '{}')
    out['config'] = {k: cfg.get(k) for k in (
        'targetL', 'soakSeconds', 'low', 'high', 'maxSeconds', 'potDripRateLph')}
    evs = db.query(EventLog).filter(
        EventLog.device_id == dev_id, EventLog.received_at >= lo,
        EventLog.received_at <= hi, EventLog.row == 3,
    ).order_by(EventLog.id).limit(40).all()
    out['events'] = [{k: str(getattr(e, k)) for k in (
        'id', 'type', 'liters', 'recorded_at', 'received_at', 'detail_json')}
        for e in evs]
    cmds = db.query(Command, User.name).outerjoin(
        User, Command.performer_id == User.id,
    ).filter(Command.device_id == dev_id).order_by(
        Command.created_at.desc()).limit(40).all()
    out['commands'] = [{'action': c.action, 'params': c.params_json,
                        'created': str(c.created_at), 'user': name}
                       for c, name in cmds]
    msgs = db.query(MqttMessageLog).filter(
        MqttMessageLog.device_id == dev_id, MqttMessageLog.received_at >= lo,
        MqttMessageLog.received_at <= hi, MqttMessageLog.topic.like('%/events'),
    ).order_by(MqttMessageLog.id).limit(80).all()
    out['raw_events'] = [
        {'received': str(m.received_at), 'payload': m.payload}
        for m in msgs if 'manual_stop' in m.payload or 'target_volume' in m.payload]
print(json.dumps(out, ensure_ascii=True, indent=2))
