"""Verify and unpack a VPS maintenance archive without printing secrets."""
import hashlib
import json
import sqlite3
import sys
import zipfile
from pathlib import Path

archive = Path(sys.argv[1])
target = archive.parent / "recovery"
with zipfile.ZipFile(archive) as z:
    bad = z.testzip()
    if bad:
        raise SystemExit(f"Corrupt ZIP member: {bad}")
    manifest = json.loads(z.read("capture-manifest.json"))
    for item in z.infolist():
        dest = (target / item.filename).resolve()
        if not dest.is_relative_to(target.resolve()):
            raise SystemExit("Unsafe ZIP path")
    z.extractall(target)
checks = {}
for rel in manifest["sqlite"]:
    db = sqlite3.connect(f"file:{(target / 'backend' / rel).as_posix()}?mode=ro", uri=True)
    checks[rel] = {"integrity": db.execute("pragma integrity_check").fetchone()[0], "tables": [r[0] for r in db.execute("select name from sqlite_master where type='table' order by name")]}
    db.close()
print(json.dumps({"archive": str(archive), "bytes": archive.stat().st_size, "sha256": hashlib.sha256(archive.read_bytes()).hexdigest(), "entries": len(manifest["files"]), "sqlite": checks, "capture_errors": manifest.get("errors", []), "infra_files": [p.relative_to(target).as_posix() for p in (target / "infra").rglob("*") if p.is_file()] if (target / "infra").exists() else []}, ensure_ascii=False))
