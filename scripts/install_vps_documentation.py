"""Install the curated private handoff and verify hashes; does not restart services."""
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
import shutil
import zipfile

root = Path(r"C:\backend")
bundle = root / "tai-lieu-va-ma-nguon-vps-2026-11-13.zip"
stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
backup = root / "deployment-backups" / ("documentation-" + stamp)
backend_files = ["main.py", "api.py", "csv_export.py", "drive_backup.py", "db.py", "auth.py", "mqtt.py", "bridge.py", "cf_sync.py", "websocket_manager.py", "requirements.txt", "run-background.vbs", "start-backend.bat", "restart_drive_backend_vps.py"]
(root / "source-snapshots").mkdir(exist_ok=True)
snapshot = root / "source-snapshots" / ("backend-live-source-" + stamp + ".zip")
with zipfile.ZipFile(snapshot, "w", zipfile.ZIP_DEFLATED) as archive:
    for name in backend_files:
        path = root / name
        if path.is_file():
            archive.write(path, "backend/" + name)
    templates = root / "templates"
    if templates.is_dir():
        for path in templates.rglob("*"):
            if path.is_file() and path.suffix in {".html", ".css"}:
                archive.write(path, "backend/" + path.relative_to(root).as_posix())
    archive.writestr("SOURCE_INFO.txt", "Source from running VPS files. Does not contain .env, SQLite, CSV data, dependencies or compiled web. Restore only after comparing the target files.\n")
with zipfile.ZipFile(snapshot) as archive:
    assert archive.testzip() is None

with zipfile.ZipFile(bundle) as archive:
    manifest = json.loads(archive.read("HANDOFF_MANIFEST.json"))
    assert set(archive.namelist()) == set(manifest) | {"HANDOFF_MANIFEST.json"}
    for name, digest in manifest.items():
        target = (root / name).resolve()
        assert target.is_relative_to(root.resolve()) and not name.startswith(("static/", ".env"))
        data = archive.read(name)
        assert hashlib.sha256(data).hexdigest() == digest, name
    for name in manifest:
        target = root / name
        if target.exists():
            saved = backup / name
            saved.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(target, saved)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(archive.read(name))

verified = {}
for name, expected in manifest.items():
    actual = hashlib.sha256((root / name).read_bytes()).hexdigest()
    assert actual == expected, name
    verified[name] = {"sha256": actual, "bytes": (root / name).stat().st_size}
backend_hashes = {name: hashlib.sha256((root / name).read_bytes()).hexdigest() for name in backend_files if (root / name).is_file()}
index = (root / "static/index.html").read_text(encoding="utf-8")
report = {"verified_at_utc": datetime.now(timezone.utc).isoformat(), "date_vietnam": "2026-11-13",
          "files": verified, "backend_snapshot": str(snapshot), "backend_source_sha256": backend_hashes,
          "served_assets": re.findall(r'/assets/[^"\s>]+', index),
          "apps_script_google_trigger_verified": False,
          "runtime_files_modified": False, "service_restarted": False}
(root / "docs/BAN_GIAO_DA_XAC_MINH.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({"installed_files": len(verified), "all_sha256_match": True, "guide": str(root / "BAT_DAU_TAI_DAY.html"),
                  "backend_snapshot": snapshot.name, "old_documents_saved": str(backup) if backup.exists() else None,
                  "runtime_files_modified": False, "service_restarted": False}, ensure_ascii=True, indent=2))
