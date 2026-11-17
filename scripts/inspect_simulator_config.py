"""Read simulator connection settings without exposing passwords or command lines."""
import json
from pathlib import Path
import re
import subprocess
import sys

root = Path(sys.argv[1])
allowed = {"MQTT_BROKER", "MQTT_PORT", "MQTT_USE_TLS", "DEFAULT_DEVICE_ID", "SIMULATOR_DEVICE_ID"}
env = {}
path = root / ".env"
if path.exists():
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            if key.strip() in allowed:
                env[key.strip()] = value.strip().strip("\"'")
command = "Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^python(w)?(\\d+(\\.\\d+)?)?\\.exe$' -and $_.CommandLine -like '*simulate_stm32.py*' } | Select-Object ProcessId,ParentProcessId,ExecutablePath,CommandLine | ConvertTo-Json -Compress"
result = subprocess.run(["powershell", "-NoProfile", "-Command", command], capture_output=True, text=True, encoding="utf-8", errors="replace")
processes = json.loads(result.stdout) if result.stdout.strip() else []
if isinstance(processes, dict):
    processes = [processes]
safe = []
for proc in processes:
    raw = proc.get("CommandLine") or ""
    settings = dict(env)
    # No fallback to the physical station's DEFAULT_DEVICE_ID.
    settings.setdefault("SIMULATOR_DEVICE_ID", "sim_stm32_local_01")
    settings["effective_simulator_device_id"] = settings["SIMULATOR_DEVICE_ID"]
    settings.setdefault("MQTT_PORT", "1883")
    settings["interval_seconds"] = 5.0
    for flag, key in [("device-id", "effective_simulator_device_id"), ("broker", "MQTT_BROKER"), ("port", "MQTT_PORT"), ("interval", "interval_seconds")]:
        match = re.search(r"--" + flag + r"(?:=|\s+)([^\s\"']+)", raw)
        if match:
            settings[key] = match[1]
    if "--no-tls" in raw:
        settings["MQTT_USE_TLS"] = "false"
    elif "--tls" in raw:
        settings["MQTT_USE_TLS"] = "true"
    safe.append({"pid": proc["ProcessId"], "parent_pid": proc.get("ParentProcessId"),
                 "python_path": proc.get("ExecutablePath"), "settings": settings})
print(json.dumps({"settings_file": str(path), "configured_defaults": env,
                  "simulator_processes": safe, "process_inspection_ok": result.returncode == 0}, ensure_ascii=True, indent=2))
