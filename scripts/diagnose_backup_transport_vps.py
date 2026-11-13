"""Inspect compression/checksums on public backup API without printing keys or CSV."""
import gzip
import hashlib
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from dotenv import dotenv_values

key = dotenv_values(Path(__file__).resolve().parent / '.env')['BACKUP_READ_TOKEN']
day = (datetime.now(timezone(timedelta(hours=7))).date() - timedelta(days=1)).isoformat()
base = 'https://plantwatering.dpdns.org'
headers = {'X-Backup-Token': key, 'User-Agent': 'Mozilla/5.0 (compatible; Google-Apps-Script)',
           'Accept-Encoding': 'gzip, deflate'}
with urlopen(Request(base + '/drive-backup/manifest?day=' + day, headers=headers), timeout=20) as r:
    data = r.read()
    if r.headers.get('Content-Encoding') == 'gzip': data = gzip.decompress(data)
    manifest = json.loads(data)
for f in manifest['files']:
    q = urlencode({'day': day, 'device_id': f['device_id'], 'snapshot_id': manifest['snapshot_id']})
    with urlopen(Request(base + '/drive-backup/csv?' + q, headers=headers), timeout=20) as r:
        data = r.read()
        expected = r.headers['X-Backup-SHA256']
        encoding = r.headers.get('Content-Encoding', 'identity')
        decoded = gzip.decompress(data) if encoding == 'gzip' else data
        print(json.dumps({'encoding': encoding, 'bytes': len(data), 'decoded_bytes': len(decoded),
            'raw_matches': hashlib.sha256(data).hexdigest() == expected,
            'decoded_matches': hashlib.sha256(decoded).hexdigest() == expected}))
