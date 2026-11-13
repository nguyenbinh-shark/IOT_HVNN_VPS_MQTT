import json
import sqlite3
import sys
from pathlib import Path

path = Path(sys.argv[1]).resolve()
with sqlite3.connect(f"file:{path.as_posix()}?mode=ro", uri=True) as db:
    integrity = db.execute("pragma integrity_check").fetchone()[0]
    tables = [r[0] for r in db.execute("select name from sqlite_master where type='table' order by name")]
if integrity != 'ok':
    raise SystemExit('Database integrity failed')
print(json.dumps({'integrity': integrity, 'tables': len(tables)}))
