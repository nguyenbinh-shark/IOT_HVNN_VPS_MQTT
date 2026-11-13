import csv
import io
import json
import sys
from pathlib import Path

path = Path(sys.argv[1])
content = path.read_bytes()
prefix = content
boms = 0
while prefix.startswith(b'\xef\xbb\xbf'):
    boms += 1
    prefix = prefix[3:]
rows = list(csv.reader(io.StringIO(prefix.decode('utf-8'), newline='')))
print(json.dumps({'bytes': len(content), 'bom_count': boms,
    'crcrlf': content.count(b'\r\r\n'), 'crlf': content.count(b'\r\n'),
    'rows': len(rows), 'blank_rows': sum(not row for row in rows),
    'nonempty_records': sum(bool(row) for row in rows) - 1,
    'columns': len(rows[0]) if rows else 0}, ensure_ascii=False))
