"""Run ON THE VPS from C:\\backend. Never prints secrets; does not restart services."""
import hashlib
import json
import os
import py_compile
import secrets
import shutil
from datetime import datetime
from pathlib import Path
from dotenv import dotenv_values, set_key

base = Path(__file__).resolve().parent
if base != Path('C:/backend'):
    raise SystemExit('Installer must be uploaded to C:/backend before running.')
module = base / 'drive_backup.py'
py_compile.compile(str(module), doraise=True)
main = base / 'main.py'
source = main.read_text(encoding='utf-8-sig')
if 'from api import router' not in source or 'app.include_router(router)' not in source:
    raise SystemExit('Unexpected main.py; no changes made.')
stamp = datetime.now().strftime('%Y%m%d-%H%M%S')
backup = base / 'deployment-backups' / ('drive-backup-' + stamp)
backup.mkdir(parents=True, exist_ok=False)
shutil.copy2(main, backup / 'main.py')
if 'from drive_backup import router as drive_backup_router' not in source:
    source = source.replace('from api import router', 'from api import router\nfrom drive_backup import router as drive_backup_router', 1)
if 'app.include_router(drive_backup_router)' not in source:
    source = source.replace('app.include_router(router)', 'app.include_router(router)\napp.include_router(drive_backup_router)', 1)
candidate = base / 'main.drive-candidate.py'
candidate.write_text(source, encoding='utf-8')
py_compile.compile(str(candidate), doraise=True)
env = base / '.env'
values = dotenv_values(env)
token = values.get('BACKUP_READ_TOKEN') or ''
if len(token) < 32:
    set_key(str(env), 'BACKUP_READ_TOKEN', secrets.token_urlsafe(48))
os.replace(candidate, main)
print(json.dumps({'installed': True, 'main_backup': str(backup / 'main.py'),
    'reader_key_configured': True, 'secrets_printed': False,
    'module_sha256': hashlib.sha256(module.read_bytes()).hexdigest()}))
