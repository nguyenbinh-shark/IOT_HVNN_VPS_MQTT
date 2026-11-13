"""Patch only the incorrect backup URL in the current VPS source."""
import py_compile
import shutil
from datetime import datetime
from pathlib import Path

base = Path(__file__).resolve().parent
if base != Path('C:/backend'):
    raise SystemExit('Run only from C:/backend on the VPS.')
target = base / 'csv_export.py'
source = target.read_text(encoding='utf-8-sig')
old = '"download_url": f"/api/backups/{fname}"'
new = '"download_url": "/backups/" + quote(fname, safe="")'
if old not in source:
    if new in source:
        print('Backup download URL already fixed.')
        raise SystemExit(0)
    raise SystemExit('Unexpected CSV export source; nothing changed.')
backup = base / 'deployment-backups' / ('download-fix-' + datetime.now().strftime('%Y%m%d-%H%M%S'))
backup.mkdir(parents=True, exist_ok=False)
shutil.copy2(target, backup / 'csv_export.py')
source = source.replace(old, new, 1)
if 'from urllib.parse import quote' not in source:
    source = 'from urllib.parse import quote\n' + source
candidate = base / 'csv_export.download-candidate.py'
candidate.write_text(source, encoding='utf-8')
py_compile.compile(str(candidate), doraise=True)
candidate.replace(target)
print('Fixed backup download URL; source backup: ' + str(backup))
