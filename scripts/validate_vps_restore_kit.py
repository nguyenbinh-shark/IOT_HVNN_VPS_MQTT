"""Record checks against the environment installed offline from the recovery kit."""
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

root = Path(sys.argv[1]).resolve()
kit = root / 'restore-kit'
test = root / 'kit-test'
python = test / 'local-backend/.venv/Scripts/python.exe'

def run(args):
    p = subprocess.run([str(a) for a in args], capture_output=True, encoding='utf-8', errors='replace')
    if p.returncode:
        raise RuntimeError(p.stdout + p.stderr)
    return p.stdout.strip()

report = {
    'validated_utc': datetime.now(timezone.utc).isoformat(),
    'scope': 'Windows local installation from bundled Python installer and offline wheelhouse; not a clean VPS deployment',
    'pip_check': run([python, '-m', 'pip', 'check']),
    'sqlite': json.loads(run([python, '-X', 'utf8', kit / 'verify_database.py', test / 'local-backend/tomato_mqtt.db'])),
    'http_smoke': json.loads(run([python, '-X', 'utf8', kit / 'smoke_test.py', test / 'local-backend']).splitlines()[-1]),
    'not_tested': ['clean Windows VPS restore branch and Windows service registration', 'public Cloudflare tunnel', 'production MQTT/device execution', 'VPS reboot'],
}
installed = json.loads(run([python, '-m', 'pip', 'list', '--format=json']))
versions = {p['name'].lower().replace('_', '-'): p['version'] for p in installed}
lock = {}
for line in (kit / 'requirements-vps-lock.txt').read_text().splitlines():
    if line.strip():
        name, version = line.strip().split('==')
        lock[name.lower().replace('_', '-')] = version
assert all(versions.get(name) == version for name, version in lock.items())
report['locked_packages_verified'] = len(lock)
report['python'] = run([python, '--version'])
report['mosquitto'] = run([kit / 'binaries/C/Program Files/mosquitto/mosquitto.exe', '-h']).splitlines()[0]
report['cloudflared'] = run([kit / 'binaries/C/Program Files (x86)/cloudflared/cloudflared.exe', '--version'])
(kit / 'VALIDATION.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(report, ensure_ascii=False))
