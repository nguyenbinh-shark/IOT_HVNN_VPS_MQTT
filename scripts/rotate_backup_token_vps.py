"""Rotate the read-only backup token on the VPS without printing its value."""
from pathlib import Path
import secrets
from dotenv import set_key

base = Path(__file__).resolve().parent
if base != Path('C:/backend'):
    raise SystemExit('Run only from C:/backend on the VPS.')
env = base / '.env'
if not env.is_file():
    raise SystemExit('VPS .env is missing; no key changed.')
set_key(str(env), 'BACKUP_READ_TOKEN', secrets.token_urlsafe(48))
print('Backup read token rotated. Restart backend to activate it.')
