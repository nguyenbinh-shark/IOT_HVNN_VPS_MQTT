"""Capture runtime versions and executables; no secret values are printed."""
import json
import platform
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

def run(args):
    p = subprocess.run(args, capture_output=True, text=True, errors="replace")
    return {"code": p.returncode, "output": p.stdout + p.stderr}

out = Path(tempfile.gettempdir()) / "tomato-environment.zip"
data = {"python": sys.version, "platform": platform.platform(), "architecture": platform.machine()}
data["pip_freeze"] = run([sys.executable, "-m", "pip", "freeze"])
data["mosquitto"] = run([r"C:\Program Files\mosquitto\mosquitto.exe", "-h"])
data["cloudflared"] = run([r"C:\Program Files (x86)\cloudflared\cloudflared.exe", "--version"])
data["firewall"] = run(["netsh", "advfirewall", "firewall", "show", "rule", "name=all"])
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("environment.json", json.dumps(data, indent=2, ensure_ascii=False))
    if data["pip_freeze"]["code"] != 0:
        raise RuntimeError("Could not freeze Python packages")
    z.writestr("requirements-vps-lock.txt", data["pip_freeze"]["output"])
    for folder in [Path(r"C:\Program Files\mosquitto"), Path(r"C:\Program Files (x86)\cloudflared")]:
        for p in folder.rglob("*"):
            if p.is_file() and p.suffix.lower() in (".exe", ".dll"):
                z.write(p, "binaries/" + p.as_posix().replace(":", ""))
print(json.dumps({"zip": str(out), "bytes": out.stat().st_size, "python": sys.version.split()[0], "architecture": platform.machine()}))
