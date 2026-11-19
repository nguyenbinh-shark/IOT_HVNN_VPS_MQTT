"""Apply a hash-checked OTA web bundle on the Windows VPS, with rollback.

Run using the VPS venv Python and a prepared ZIP argument. Never prints .env,
JWTs or download capabilities. Does not send any programmer/device commands.
"""
import hashlib
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from datetime import timedelta

ROOT = Path("C:/backend").resolve()
bundle = Path(sys.argv[1]).resolve()
device_id = sys.argv[2] if len(sys.argv) > 2 else ""
if device_id and not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", device_id):
    raise ValueError("Invalid confirmed station ID")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run_restart(helper):
    result = subprocess.run([sys.executable, str(helper)], capture_output=True, text=True, timeout=60)
    if result.returncode:
        raise RuntimeError("Backend restart failed; inspect Scheduled Task TomatoBackend")


with tempfile.TemporaryDirectory(prefix="hvnn-ota-web-") as temp:
    stage = Path(temp).resolve()
    with zipfile.ZipFile(bundle) as archive:
        if archive.testzip() or any(not (stage / n).resolve().is_relative_to(stage) for n in archive.namelist()):
            raise RuntimeError("Invalid deployment archive")
        archive.extractall(stage)
    manifest = json.loads((stage / "manifest.json").read_text(encoding="utf-8"))
    for rel, expected in manifest["before"].items():
        path = ROOT / rel
        actual = digest(path) if path.is_file() else None
        if actual != expected:
            raise RuntimeError(f"Live file changed since backup: {rel}; no deployment applied")
    files = manifest["files"]
    for rel, expected in files.items():
        if not (ROOT / rel).resolve().is_relative_to(ROOT) or not (stage / "payload" / rel).resolve().is_relative_to(stage / "payload"):
            raise RuntimeError("Path outside backend")
        if digest(stage / "payload" / rel) != expected:
            raise RuntimeError(f"Bundle checksum failed: {rel}")
    if manifest.get("require_idle_programmer"):
        # Read the running process, not a new ProgrammerState reconstructed from
        # active.json. Never restart the web bridge during a known active flash.
        sys.path.insert(0, str(ROOT))
        from dotenv import load_dotenv
        load_dotenv(ROOT / ".env")
        from auth import create_access_token
        from db import SessionLocal, User
        with SessionLocal() as db:
            admin = db.query(User).filter(User.role == "admin").first()
            if admin is None:
                raise RuntimeError("No admin available for read-only deployment preflight")
            token = create_access_token({"sub": admin.id, "role": "admin"}, expires_delta=timedelta(minutes=2))
        request = urllib.request.Request("http://127.0.0.1:10000/firmware/status", headers={"Authorization": "Bearer " + token})
        with urllib.request.urlopen(request, timeout=10) as response:
            current = json.load(response)
        if (current.get("operation") or {}).get("state") in ("queued", "running"):
            raise RuntimeError("Programmer is flashing; no deployment applied")
    backup = ROOT / "deployment-backups" / manifest["release"]
    backup.mkdir(parents=True, exist_ok=False)
    originals = {}
    for rel in [*files, ".env"]:
        path = ROOT / rel
        originals[rel] = path.is_file()
        if path.is_file():
            dest = backup / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, dest)
    (backup / "manifest.json").write_text(json.dumps({"originals": originals, "bundle_sha256": digest(bundle)}), encoding="utf-8")
    helper = stage / "restart_backend.py"
    os.chdir(ROOT)
    try:
        # Publish the entry page only after all of its new assets are present.
        for rel in sorted(files, key=lambda path: path == "static/index.html"):
            dest = ROOT / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(stage / "payload" / rel, dest)
        # Set the station only when explicitly confirmed by the user.
        env_path = ROOT / ".env"
        env = env_path.read_text(encoding="utf-8") if env_path.exists() else ""
        if not any(line.strip().startswith("OTA_PUBLIC_BASE_URL=") for line in env.splitlines()):
            env += "\nOTA_PUBLIC_BASE_URL=https://plantwatering.dpdns.org\n"
        if device_id:
            env = "\n".join(line for line in env.splitlines() if not line.strip().startswith("OTA_DEVICE_ID=")) + f"\nOTA_DEVICE_ID={device_id}\n"
        env_path.write_text(env, encoding="utf-8")
        # Import-check before stopping the live listener. No lifespan is run.
        result = subprocess.run([sys.executable, "-c", "import main; assert '/firmware/status' in main.app.openapi()['paths']"], cwd=ROOT, capture_output=True, timeout=30)
        if result.returncode:
            raise RuntimeError("Backend import validation failed")
        run_restart(helper)
        for rel, expected in files.items():
            if digest(ROOT / rel) != expected:
                raise RuntimeError(f"Post-deploy checksum failed: {rel}")
        with urllib.request.urlopen("http://127.0.0.1:10000/health", timeout=5) as response:
            health = json.load(response)
        if device_id:
            # A station may have no telemetry yet. Add its selector entry only;
            # do not fabricate online state or modify any existing station.
            code = "from db import Device, SessionLocal; import sys; db=SessionLocal(); key=sys.argv[1]; exists=db.get(Device,key); db.add(Device(id=key,name='STM32F401 (ESP32 OTA)',type='tomato_irrigation_3row',status='offline')) if exists is None else None; db.commit(); db.close()"
            result = subprocess.run([sys.executable, "-c", code, device_id], cwd=ROOT, capture_output=True, timeout=15)
            if result.returncode:
                raise RuntimeError("Confirmed station registration failed")
        print(json.dumps({"deployed": True, "release": manifest["release"], "health": health["status"], "mqtt_connected": health["mqtt_connected"], "files_verified": len(files), "backup": str(backup)}))
    except Exception:
        for rel, existed in originals.items():
            dest = (ROOT / rel).resolve()
            if not dest.is_relative_to(ROOT):
                raise RuntimeError("Unsafe rollback path")
            if existed:
                shutil.copy2(backup / rel, dest)
            elif dest.is_file():
                dest.unlink()
        try:
            run_restart(helper)
        except Exception:
            print("Rollback files restored; verify TomatoBackend startup manually.")
        raise
