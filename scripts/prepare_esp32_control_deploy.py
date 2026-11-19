"""Prepare a checksum-guarded web/backend bundle; only reads the live VPS.
Apply the emitted bundle separately with deploy_firmware_web.py.
"""
import hashlib
import json
import subprocess
import zipfile
from datetime import datetime, timezone, timedelta
from pathlib import Path

root=Path(__file__).resolve().parents[1]
release='esp32-control-'+datetime.now(timezone(timedelta(hours=7))).strftime('%Y%m%d-%H%M%S')
stage=root.parent/'_vps_maintenance_2026-11-18_ota'/release
stage.mkdir(parents=True)
files={'firmware_ota.py':root/'backend/firmware_ota.py'}
files.update({p.relative_to(root/'backend').as_posix():p for p in (root/'backend/static').rglob('*') if p.is_file()})
code="import json,hashlib\nfrom pathlib import Path\nr=Path('C:/backend')\npaths="+repr(list(files))+"\nprint(json.dumps({p:hashlib.sha256((r/p).read_bytes()).hexdigest() if (r/p).is_file() else None for p in paths}))"
result=subprocess.run(['rtk','proxy','ssh','-o','BatchMode=yes','-o','ConnectTimeout=10','vps-tomato','C:/backend/.venv/Scripts/python.exe','-'],input=code,text=True,capture_output=True,check=True)
before=json.loads(result.stdout)
manifest={'release':release,'before':before,'files':{rel:hashlib.sha256(p.read_bytes()).hexdigest() for rel,p in files.items()},'require_idle_programmer':True}
(stage/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
bundle=stage/(release+'.zip')
with zipfile.ZipFile(bundle,'w',zipfile.ZIP_DEFLATED) as archive:
    archive.writestr('manifest.json',json.dumps(manifest))
    for rel,p in files.items(): archive.write(p,'payload/'+rel)
    archive.write(root/'scripts/restart_drive_backend_vps.py','restart_backend.py')
print(json.dumps({'release':release,'bundle':str(bundle),'files':len(files),'sha256':hashlib.sha256(bundle.read_bytes()).hexdigest()}))
