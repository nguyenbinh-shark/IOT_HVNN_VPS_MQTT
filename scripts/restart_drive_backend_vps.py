"""Validate imports and restart only the expected uvicorn listener on this VPS."""
import importlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import urllib.request

base = Path('C:/backend')
os.chdir(base)
sys.path.insert(0, str(base))
importlib.import_module('main')  # Verify imports before stopping the running service.
script = """
$owners = @(Get-NetTCPConnection -LocalPort 10000 -State Listen -ErrorAction Stop | Select-Object -ExpandProperty OwningProcess -Unique)
Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -in $owners } | Select-Object ProcessId,ExecutablePath,CommandLine | ConvertTo-Json -Compress
"""
result = subprocess.run(['powershell', '-NoProfile', '-Command', script], capture_output=True, text=True, check=True)
processes = json.loads(result.stdout)
if isinstance(processes, dict):
    processes = [processes]
if len(processes) != 1:
    raise SystemExit('Expected exactly one listener; service was not stopped.')
process = processes[0]
command = (process.get('CommandLine') or '').lower()
executable = Path(process.get('ExecutablePath') or '')
allowed = {base / '.venv/Scripts/python.exe', Path(sys.base_prefix) / 'python.exe'}
if 'uvicorn' not in command or 'main:app' not in command or '10000' not in command or executable not in allowed:
    raise SystemExit('Listener did not match expected backend; service was not stopped.')
task = subprocess.run(['schtasks', '/Query', '/TN', 'TomatoBackend', '/XML'], capture_output=True, text=True, check=True)
if 'C:\\backend\\run-background.vbs'.lower() not in task.stdout.lower():
    raise SystemExit('Scheduled task does not target the expected backend; no service stopped.')
subprocess.run(['taskkill', '/PID', str(process['ProcessId']), '/F'], capture_output=True, check=True)
subprocess.run(['schtasks', '/Run', '/TN', 'TomatoBackend'], capture_output=True, check=True)
for _ in range(25):
    try:
        with urllib.request.urlopen('http://127.0.0.1:10000/health', timeout=2) as response:
            health = json.load(response)
        if health.get('status') == 'healthy':
            print(json.dumps({'restarted': True, 'health': health.get('status'),
                              'mqtt_connected': health.get('mqtt_connected')}))
            break
    except Exception:
        pass
    time.sleep(1)
else:
    raise SystemExit('Backend did not recover within 25 seconds; inspect scheduled task and restore main.py backup.')
