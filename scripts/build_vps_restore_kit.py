"""Build a private Windows recovery kit from downloaded VPS snapshots."""
import argparse
import hashlib
import json
import shutil
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("root", type=Path)
parser.add_argument("--finalize", action="store_true")
args = parser.parse_args()
root = args.root.resolve()
kit = root / "restore-kit"
kit.mkdir(exist_ok=True)

def unpack(archive, target):
    with zipfile.ZipFile(archive) as z:
        if z.testzip():
            raise RuntimeError("Corrupt archive")
        for name in z.namelist():
            if not (target / name).resolve().is_relative_to(target.resolve()):
                raise RuntimeError("Unsafe ZIP path")
        z.extractall(target)

if not args.finalize:
    unpack(root / "vps-maintenance.zip", kit / "payload")
    unpack(root / "environment.zip", kit)
    env = json.loads((kit / "environment.json").read_text(encoding="utf-8"))
    print(json.dumps({"python": env["python"], "mosquitto": env["mosquitto"]["output"].splitlines()[:2], "cloudflared": env["cloudflared"]["output"].strip(), "packages": (kit / "requirements-vps-lock.txt").read_text().splitlines()}))
    runtime = kit / "runtime"
    runtime.mkdir(exist_ok=True)
    sources = {
        "python-3.12.10-amd64.exe": "https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe",
        "vc_redist.x64.exe": "https://aka.ms/vc14/vc_redist.x64.exe",
    }
    for name, url in sources.items():
        dest = runtime / name
        if not dest.exists():
            with urllib.request.urlopen(url, timeout=120) as response, dest.open("wb") as f:
                shutil.copyfileobj(response, f)
        if dest.read_bytes()[:2] != b"MZ":
            raise RuntimeError(f"Invalid executable: {name}")
    (runtime / "sources.json").write_text(json.dumps(sources, indent=2), encoding="utf-8")
else:
    repo = Path(__file__).resolve().parents[1]
    for p in (repo / "scripts" / "vps-restore").iterdir():
        if p.is_file():
            shutil.copy2(p, kit / p.name)
    shutil.copy2(repo / "docs" / "CAI_LAI_VPS_TU_DAU.md", kit / "DOC_TOI_TRUOC.md")
    files = {}
    for p in sorted(kit.rglob("*")):
        if p.is_file() and p.name != "SHA256-MANIFEST.json":
            files[p.relative_to(kit).as_posix()] = {"bytes": p.stat().st_size, "sha256": hashlib.sha256(p.read_bytes()).hexdigest()}
    (kit / "SHA256-MANIFEST.json").write_text(json.dumps({"built_utc": datetime.now(timezone.utc).isoformat(), "files": files}, indent=2), encoding="utf-8")
    out = root / "IOT_HVNN_VPS_KHOI_PHUC_DAY_DU_2026-11-14.zip"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p in sorted(kit.rglob("*")):
            if p.is_file():
                z.write(p, p.relative_to(kit).as_posix())
    with zipfile.ZipFile(out) as z:
        if z.testzip():
            raise RuntimeError("Final ZIP integrity failed")
    digest = hashlib.sha256(out.read_bytes()).hexdigest()
    out.with_suffix(".zip.sha256.txt").write_text(digest + "  " + out.name + "\n", encoding="ascii")
    print(json.dumps({"zip": str(out), "bytes": out.stat().st_size, "sha256": digest, "files": len(files) + 1}))
