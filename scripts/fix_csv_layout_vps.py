"""Patch only CSV newline/encoding statements and repair known affected archives."""
import os
import py_compile
import shutil
from datetime import datetime
from pathlib import Path
from repair_csv_layout import clean_csv

base = Path(__file__).resolve().parent
if base != Path('C:/backend'):
    raise SystemExit('Run only from C:/backend on the VPS.')
backup = base / 'deployment-backups' / ('csv-layout-' + datetime.now().strftime('%Y%m%d-%H%M%S'))
patches = {
    'csv_export.py': [
        ('output = io.StringIO()', 'output = io.StringIO(newline="")'),
        ('writer = csv.writer(output, delimiter=",", quoting=csv.QUOTE_MINIMAL)',
         'writer = csv.writer(output, delimiter=",", quoting=csv.QUOTE_MINIMAL, lineterminator="\\r\\n")'),
        ('with open(file_path, "w", encoding="utf-8-sig") as f:',
         'with open(file_path, "w", encoding="utf-8", newline="") as f:'),
    ],
    'api.py': [('content=csv_text.encode("utf-8-sig"),', 'content=csv_text.encode("utf-8"),')],
}
prepared = []
for name, replacements in patches.items():
    path = base / name
    source = path.read_text(encoding='utf-8-sig')
    for old, new in replacements:
        if old in source:
            source = source.replace(old, new, 1)
        elif new not in source:
            raise SystemExit('Unexpected source in ' + name + '; no files changed.')
    prepared.append((path, source))
backup.mkdir(parents=True, exist_ok=False)
for path, source in prepared:
    candidate = base / (path.stem + '.csv-layout-candidate.py')
    candidate.write_text(source, encoding='utf-8')
    py_compile.compile(str(candidate), doraise=True)
for path, source in prepared:
    shutil.copy2(path, backup / path.name)
    os.replace(base / (path.stem + '.csv-layout-candidate.py'), path)
fixed = 0
for path in (base / 'exports_csv').glob('tuoi_cay_*.csv'):
    original = path.read_bytes()
    clean, records = clean_csv(original)
    if clean != original:
        shutil.copy2(path, backup / path.name)
        candidate = path.with_suffix('.csv.tmp')
        candidate.write_bytes(clean)
        os.replace(candidate, path)
        fixed += 1
print('CSV encoding/newline fix installed; archives repaired: ' + str(fixed))
print('Backup: ' + str(backup))
