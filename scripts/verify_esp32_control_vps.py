"""Read-only verification after deploying ESP32 web controls; no MQTT commands."""
import hashlib
import json
import os
import sys
import urllib.request
from pathlib import Path
from datetime import timedelta

root=Path('C:/backend')
os.chdir(root)
sys.path.insert(0,str(root))
from dotenv import load_dotenv
load_dotenv('.env')
from auth import create_access_token
from db import SessionLocal, User

with SessionLocal() as db:
    admin=db.query(User).filter(User.role=='admin').first()
    token=create_access_token({'sub':admin.id,'role':'admin'},expires_delta=timedelta(minutes=2))
def get(endpoint):
    req=urllib.request.Request('http://127.0.0.1:10000/'+endpoint,headers={'Authorization':'Bearer '+token})
    with urllib.request.urlopen(req,timeout=15) as response:return json.load(response)
health=get('health')
status=get('firmware/status')
paths=get('openapi.json')['paths']
print(json.dumps({
    'health':health['status'],'mqtt_connected':health['mqtt_connected'],
    'reset_route_present':'/firmware/reset-esp32' in paths,
    'reset_routes':{target:'/firmware/reset-'+target in paths for target in ('esp32','stm32','ec600n')},
    'programmer':status.get('programmer'),
    'reset':status.get('reset'),
    'operation_state':(status.get('operation') or {}).get('state'),
    'hashes':{p.relative_to(root).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in [root/'firmware_ota.py',root/'static/index.html',*(root/'static/assets').glob('*')] if p.is_file()},
},ensure_ascii=True))
