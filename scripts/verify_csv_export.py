import csv
import io
import json
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

base = 'https://plantwatering.dpdns.org'


def fetch(path):
    with urlopen(Request(base + path, headers={'User-Agent': 'TomatoCsvCheck/1.0'}), timeout=20) as response:
        return response.read()


def check(content):
    assert content.startswith(b'\xef\xbb\xbf')
    assert not content.startswith(b'\xef\xbb\xbf' * 2)
    assert b'\r\r\n' not in content
    rows = list(csv.reader(io.StringIO(content.decode('utf-8-sig'), newline='')))
    assert rows and all(rows)
    assert all(len(row) == 27 for row in rows)
    return {'records': len(rows) - 1, 'blank_rows': 0, 'bom_count': 1, 'columns': 27}


files = json.loads(fetch('/backups'))
assert files, 'No saved CSV to verify'
item = files[0]
saved = check(fetch(item['download_url']))
device, day = item['filename'].removeprefix('tuoi_cay_').removesuffix('.csv').rsplit('_', 1)
params = urlencode({'start_time': day + 'T00:00:00', 'end_time': day + 'T23:59:59'})
direct = check(fetch('/devices/' + quote(device, safe='') + '/export_csv?' + params))
print(json.dumps({'saved_download': saved, 'direct_export': direct, 'checks': 'passed'}))
