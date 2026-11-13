"""Exercise generate/list/download over public HTTPS; prints only summary metadata."""
import csv
import hashlib
import io
import json
import time
from urllib.request import Request, urlopen

base = 'https://plantwatering.dpdns.org'


def request(path, method='GET'):
    req = Request(base + path, method=method, headers={'User-Agent': 'TomatoBackupFreshness/1.0'})
    with urlopen(req, timeout=30) as response:
        return response.read(), response.headers


generated, _ = request('/backups/generate_today', 'POST')
created = json.loads(generated)['files_created']
assert created, 'No CSV generated'
listed, headers = request('/backups?t=' + str(time.time_ns()))
assert 'no-store' in headers['Cache-Control']
files = {f['filename']: f for f in json.loads(listed)}
result = []
for item in created:
    metadata = files[item['filename']]
    assert '?v=' in metadata['download_url']
    first, headers = request(metadata['download_url'])
    second, again = request(metadata['download_url'])
    assert 'no-store' in headers['Cache-Control']
    assert 'no-store' in again['Cache-Control']
    assert headers.get('CF-Cache-Status') != 'HIT'
    assert again.get('CF-Cache-Status') != 'HIT'
    assert len(first) == metadata['size_bytes']
    assert first == second
    rows = list(csv.reader(io.StringIO(first.decode('utf-8-sig'))))
    assert all(rows) and len(rows) - 1 == item['records_count']
    result.append({'records': len(rows) - 1, 'bytes': len(first),
        'cache_status': headers.get('CF-Cache-Status'), 'repeat_cache_status': again.get('CF-Cache-Status'),
        'response_no_store': True, 'same_verified_contents': hashlib.sha256(first).digest() == hashlib.sha256(second).digest()})
print(json.dumps({'generate_list_download': 'passed', 'files': result}))
