"""Patch only backup cache headers and revisioned download links on the VPS."""
import os
import py_compile
import shutil
from datetime import datetime
from pathlib import Path

base = Path(__file__).resolve().parent
if base != Path('C:/backend'):
    raise SystemExit('Run only from C:/backend on the VPS.')
headers = ('    response.headers["Cache-Control"] = "no-store, max-age=0"\n'
           '    response.headers["Cloudflare-CDN-Cache-Control"] = "no-store"\n')
replacements = {
    'api.py': [
        ('def get_backups_list():', 'def get_backups_list(response: Response):'),
        ('    from csv_export import list_saved_backups\n    return list_saved_backups()',
         '    from csv_export import list_saved_backups\n' + headers + '    return list_saved_backups()'),
        ('        filename=safe_name,\n', '        filename=safe_name,\n        headers={"Cache-Control": "no-store, max-age=0", "Cloudflare-CDN-Cache-Control": "no-store"},\n'),
        ('def trigger_backup_today(db: Session = Depends(get_db)):', 'def trigger_backup_today(response: Response, db: Session = Depends(get_db)):'),
        ('    from csv_export import perform_daily_backup\n    return perform_daily_backup(db)',
         '    from csv_export import perform_daily_backup\n' + headers + '    return perform_daily_backup(db)'),
    ],
    'csv_export.py': [
        ('            size = os.path.getsize(full_path)\n            mtime = datetime.fromtimestamp(os.path.getmtime(full_path))',
         '            stat = os.stat(full_path)\n            size = stat.st_size\n            mtime = datetime.fromtimestamp(stat.st_mtime)'),
        ('"download_url": "/backups/" + quote(fname, safe=""),',
         '"download_url": "/backups/" + quote(fname, safe="") + f"?v={stat.st_mtime_ns}-{stat.st_size}",'),
    ],
}
prepared = []
for name, pairs in replacements.items():
    path = base / name
    source = path.read_text(encoding='utf-8-sig')
    for old, new in pairs:
        if new in source:
            continue
        if old not in source:
            raise SystemExit('Unexpected source in ' + name + '; nothing changed.')
        source = source.replace(old, new, 1)
    candidate = base / (path.stem + '.cache-candidate.py')
    candidate.write_text(source, encoding='utf-8')
    py_compile.compile(str(candidate), doraise=True)
    prepared.append((path, candidate))
backup = base / 'deployment-backups' / ('csv-cache-' + datetime.now().strftime('%Y%m%d-%H%M%S'))
backup.mkdir(parents=True, exist_ok=False)
for path, candidate in prepared:
    shutil.copy2(path, backup / path.name)
    os.replace(candidate, path)
print('Backup cache disabled and download links versioned. Source backup: ' + str(backup))
