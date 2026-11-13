"""Read-only capture of the running Windows VPS for maintenance recovery."""
import json
import os
import sqlite3
import subprocess
import tempfile
import zipfile
from pathlib import Path

root = Path(r"C:\backend")
out = Path(tempfile.gettempdir()) / "tomato-vps-maintenance.zip"
skip_dirs = {".venv", "__pycache__", "node_modules", "deployment-backups", "source-snapshots", ".git"}
skip_suffixes = {".db", ".db-wal", ".db-shm"}

def run(*args):
    p = subprocess.run(args, capture_output=True, text=True, errors="replace")
    return {"exit_code": p.returncode, "output": (p.stdout + p.stderr)[:100000]}

manifest = {"source": str(root), "files": [], "sqlite": [], "service_info": {}}
manifest["service_info"]["tasks"] = run("schtasks", "/query", "/fo", "csv", "/v")
manifest["service_info"]["services"] = run("sc", "query", "state=", "all")
manifest["service_info"]["mosquitto"] = run("sc", "qc", "mosquitto")
manifest["service_info"]["cloudflared"] = run("sc", "qc", "cloudflared")

with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for base, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in skip_dirs]
        for name in files:
            p = Path(base) / name
            rel = p.relative_to(root).as_posix()
            if name.lower().endswith(tuple(skip_suffixes)):
                if name.lower().endswith(".db"):
                    with tempfile.TemporaryDirectory() as td:
                        dst = Path(td) / name
                        src = sqlite3.connect(f"file:{p.as_posix()}?mode=ro", uri=True)
                        backup = sqlite3.connect(dst)
                        src.backup(backup)
                        backup.close()
                        src.close()
                        z.write(dst, "backend/" + rel)
                        manifest["sqlite"].append(rel)
                continue
            try:
                z.write(p, "backend/" + rel)
                manifest["files"].append(rel)
            except (OSError, PermissionError) as exc:
                manifest.setdefault("errors", []).append({"file": rel, "error": str(exc)})
    for path in [Path(r"C:\Program Files\mosquitto"), Path(r"C:\ProgramData\cloudflared"), Path(r"C:\Users\Administrator\.cloudflared")]:
        if path.exists():
            for base, dirs, files in os.walk(path):
                dirs[:] = [d for d in dirs if d not in {"__pycache__"}]
                for name in files:
                    p = Path(base) / name
                    if p.suffix.lower() in {".exe", ".dll", ".log"}:
                        continue
                    try:
                        z.write(p, "infra/" + p.as_posix().replace(":", ""))
                    except (OSError, PermissionError) as exc:
                        manifest.setdefault("errors", []).append({"file": str(p), "error": str(exc)})
    for task in ("TomatoBackend", "MosquittoMQTT"):
        result = run("schtasks", "/query", "/tn", task, "/xml")
        if result["exit_code"] == 0:
            z.writestr(f"infra/tasks/{task}.xml", result["output"])
        else:
            manifest.setdefault("errors", []).append({"task": task, "error": result["output"][:500]})
    z.writestr("capture-manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2))
print(json.dumps({"zip": str(out), "bytes": out.stat().st_size, "files": len(manifest["files"]), "sqlite": manifest["sqlite"], "errors": manifest.get("errors", [])}, ensure_ascii=False))
