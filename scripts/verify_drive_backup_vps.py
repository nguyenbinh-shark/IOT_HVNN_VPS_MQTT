"""Run on VPS; read-only requests and summaries, never prints secret/telemetry rows."""
import base64
import csv
import hashlib
import io
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from dotenv import dotenv_values

base = Path(__file__).resolve().parent
key = dotenv_values(base / '.env').get('BACKUP_READ_TOKEN', '')
day = (datetime.now(timezone(timedelta(hours=7))).date() - timedelta(days=1)).isoformat()
api = 'https://plantwatering.dpdns.org' if '--public' in sys.argv else 'http://127.0.0.1:10000'


def request(path, authorized=True):
    headers = {'User-Agent': 'TomatoBackupCheck/1.0'}
    if authorized:
        headers['X-Backup-Token'] = key
    return urllib.request.urlopen(urllib.request.Request(api + path, headers=headers), timeout=20)


if '--incremental' in sys.argv:
    try:
        request('/drive-backup/changes', authorized=False)
        raise SystemExit('ERROR: unauthenticated incremental access was allowed')
    except urllib.error.HTTPError as error:
        assert error.code == 401, error.code
    after, snapshot, count, pages = 0, None, 0, 0
    seen = set()
    while True:
        path = '/drive-backup/changes?after_id=' + str(after)
        if snapshot is not None:
            path += '&snapshot_id=' + str(snapshot)
        with request(path) as response:
            page = json.load(response)
        if snapshot is not None:
            assert page['snapshot_id'] == snapshot
        snapshot = page['snapshot_id']
        assert page['after_id'] == after
        page_ids = []
        for group in page['groups']:
            content = base64.b64decode(group['csv_base64'], validate=True)
            assert hashlib.sha256(content).hexdigest() == group['sha256']
            assert content.startswith(b'\xef\xbb\xbf')
            rows = list(csv.reader(io.StringIO(content.decode('utf-8-sig'))))[1:]
            assert len(rows) == group['records']
            assert [int(row[0]) for row in rows] == group['ids']
            assert not (set(group['ids']) & seen)
            assert all(after < value <= snapshot for value in group['ids'])
            page_ids.extend(group['ids'])
            seen.update(group['ids'])
        assert len(page_ids) == page['records']
        assert page['next_id'] == max(page_ids, default=after)
        count += len(page_ids)
        after = page['next_id']
        pages += 1
        if not page['has_more']:
            break
    print(json.dumps({'incremental': 'passed', 'transport': 'HTTPS public' if '--public' in sys.argv else 'localhost',
        'unauthorized': 'rejected', 'snapshot_id': snapshot, 'cursor_after': after,
        'records': count, 'pages': pages, 'csv_checksum_ids': 'passed'}))
    sys.exit(0)


try:
    request('/drive-backup/manifest?day=' + day, authorized=False)
    raise SystemExit('ERROR: unauthenticated backup access was allowed')
except urllib.error.HTTPError as error:
    if error.code != 401:
        print(json.dumps({'request_without_key': error.code, 'server': error.headers.get('Server'),
            'cf_mitigated': error.headers.get('cf-mitigated'), 'content_type': error.headers.get('Content-Type')}))
        raise SystemExit('Public access was blocked before backup authentication; investigate proxy/WAF policy.')
with request('/drive-backup/manifest?day=' + day) as response:
    manifest = json.load(response)
checks = []
for item in manifest['files']:
    after, count, pages = 0, 0, 0
    while True:
        from urllib.parse import urlencode
        params = urlencode({'day': day, 'device_id': item['device_id'],
                            'snapshot_id': manifest['snapshot_id'], 'after_id': after})
        with request('/drive-backup/csv?' + params) as response:
            content = response.read()
            assert content.startswith(b'\xef\xbb\xbf') and not content.startswith(b'\xef\xbb\xbf' * 2)
            assert hashlib.sha256(content).hexdigest() == response.headers['X-Backup-SHA256']
            rows = list(csv.reader(io.StringIO(content.decode('utf-8-sig'))))
            assert len(rows) - 1 == int(response.headers['X-Backup-Count'])
            count += len(rows) - 1
            after = int(response.headers['X-Backup-Next-Id'])
            pages += 1
        if not after:
            break
    assert count == item['records'], (count, item['records'])
    checks.append({'records': count, 'pages': pages, 'checksum_and_csv': 'passed'})
print(json.dumps({'transport': 'HTTPS public' if '--public' in sys.argv else 'localhost',
    'unauthorized': 'rejected', 'day_vietnam': day, 'devices': len(checks), 'checks': checks}))
