"""Read-only deployment inventory. Never prints environment values or telemetry."""
import hashlib
import json
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path

root = Path(r"C:\backend")
names = ["main.py", "api.py", "csv_export.py", "drive_backup.py", "db.py", "auth.py", "mqtt.py", "run-background.vbs", "restart_drive_backend_vps.py", "static/index.html"]
files = {}
for name in names:
    path = root / name
    if path.is_file():
        data = path.read_bytes()
        files[name] = {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
        if name == "static/index.html":
            files[name]["assets"] = re.findall(r'/assets/[^"\s>]+', data.decode("utf-8"))
env = root / ".env"
env_keys = set()
if env.exists():
    for line in env.read_text(encoding="utf-8-sig").splitlines():
        if line.strip() and not line.lstrip().startswith("#") and "=" in line:
            env_keys.add(line.split("=", 1)[0].strip())
ps = "Get-ScheduledTask -TaskName TomatoBackend | Select-Object TaskName,State,@{n='Actions';e={$_.Actions | Select-Object Execute,Arguments,WorkingDirectory}},@{n='Triggers';e={$_.Triggers | ForEach-Object {$_.CimClass.CimClassName}}} | ConvertTo-Json -Depth 5"
task = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True, encoding="utf-8", errors="replace")
report = {"checked_at_utc": datetime.now(timezone.utc).isoformat(), "files": files,
          "backup_token_configured": "BACKUP_READ_TOKEN" in env_keys,
          "database_file_exists": (root / "tomato_mqtt.db").is_file(),
          "task": json.loads(task.stdout) if task.returncode == 0 else {"inspection_failed": True}}
print(json.dumps(report, ensure_ascii=True, indent=2))
