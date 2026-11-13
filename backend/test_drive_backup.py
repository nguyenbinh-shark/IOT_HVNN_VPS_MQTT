"""Security, Vietnamese day boundaries and snapshot pagination; isolated SQLite only."""
import base64
import csv
import hashlib
import io
import os
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from db import Base, Device, TelemetryLog, get_db
from drive_backup import router


class BackupTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.add('a', '2026-11-11T16:59:59Z')  # before the Vietnamese day
        self.add('a', '2026-11-11T17:00:00Z')  # first instant
        self.add('a', '2026-11-12T12:00:00+07:00')
        self.add('a', '2026-11-12T16:59:59.999Z')
        self.add('a', '2026-11-12T17:00:00+00:00')  # next day, excluded
        self.add('b', '2026-11-12T08:00:00')  # naive timestamps are UTC
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_db] = lambda: self.db
        self.client = TestClient(app)
        self.env = patch.dict(os.environ, {'BACKUP_READ_TOKEN': 'test-reader-key-' + 'x' * 32})
        self.env.start()
        self.headers = {'X-Backup-Token': os.environ['BACKUP_READ_TOKEN']}

    def add(self, device, timestamp):
        self.db.add(TelemetryLog(device_id=device, recorded_at=timestamp,
            received_at=datetime(2026, 11, 12), soil_json='[1,2,3,4]', rows_json='[]'))
        self.db.commit()

    def tearDown(self):
        self.env.stop()
        self.client.close()
        self.db.close()
        self.engine.dispose()

    def test_auth_fail_closed_and_no_write_routes(self):
        url = '/drive-backup/manifest?day=2026-11-12'
        self.assertEqual(self.client.get(url).status_code, 401)
        self.assertEqual(self.client.get(url, headers={'X-Backup-Token': 'wrong'}).status_code, 401)
        with patch.dict(os.environ, {'BACKUP_READ_TOKEN': ''}):
            self.assertEqual(self.client.get(url, headers=self.headers).status_code, 503)
        self.assertEqual(self.client.post(url, headers=self.headers).status_code, 405)
        self.assertEqual(self.client.post('/commands', headers=self.headers).status_code, 404)

    def test_manifest_timezone_counts_and_complete_days(self):
        r = self.client.get('/drive-backup/manifest?day=2026-11-12', headers=self.headers)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.headers['cache-control'], 'no-store')
        self.assertEqual({f['device_id']: f['records'] for f in r.json()['files']}, {'a': 3, 'b': 1})
        self.assertEqual(self.client.get('/drive-backup/manifest?day=2099-01-01', headers=self.headers).status_code, 422)
        self.assertEqual(self.client.get('/drive-backup/manifest?day=bad', headers=self.headers).status_code, 422)

    def test_snapshot_pages_checksum_and_csv_bom(self):
        manifest = self.client.get('/drive-backup/manifest?day=2026-11-12', headers=self.headers).json()
        self.add('a', '2026-11-12T08:00:00Z')  # late row must not enter an existing snapshot
        after, seen = 0, []
        while True:
            r = self.client.get('/drive-backup/csv', params={'day': '2026-11-12', 'device_id': 'a',
                'snapshot_id': manifest['snapshot_id'], 'after_id': after, 'limit': 2}, headers=self.headers)
            self.assertEqual(r.status_code, 200)
            self.assertTrue(r.content.startswith(b'\xef\xbb\xbf'))
            self.assertFalse(r.content.startswith(b'\xef\xbb\xbf' * 2))
            self.assertEqual(hashlib.sha256(r.content).hexdigest(), r.headers['x-backup-sha256'])
            rows = list(csv.reader(io.StringIO(r.content.decode('utf-8-sig'))))[1:]
            self.assertEqual(len(rows), int(r.headers['x-backup-count']))
            seen.extend(row[0] for row in rows)
            after = int(r.headers['x-backup-next-id'])
            if not after:
                break
        self.assertEqual(len(seen), 3)
        self.assertEqual(len(set(seen)), 3)
        self.assertEqual(set(seen), {'2', '3', '4'})

    def test_cursor_validation_and_empty_day(self):
        params = {'day': '2026-11-12', 'device_id': 'a', 'snapshot_id': 6, 'after_id': -1}
        self.assertEqual(self.client.get('/drive-backup/csv', params=params, headers=self.headers).status_code, 422)
        r = self.client.get('/drive-backup/manifest?day=2026-10-01', headers=self.headers)
        self.assertEqual(r.json()['files'], [])

    def test_incremental_current_day_late_data_and_snapshot(self):
        self.assertEqual(self.client.get('/drive-backup/changes').status_code, 401)
        first = self.client.get('/drive-backup/changes?limit=2', headers=self.headers).json()
        self.assertEqual(first['next_id'], 2)
        self.assertTrue(first['has_more'])
        self.assertEqual({g['day'] for g in first['groups']}, {'2026-11-11', '2026-11-12'})
        self.add('a', '2026-11-11T06:00:00Z')  # a late-arriving previous-day measurement
        today = datetime.now().astimezone().isoformat()
        self.add('a', today)
        second = self.client.get('/drive-backup/changes', params={'after_id': 2,
            'snapshot_id': first['snapshot_id']}, headers=self.headers).json()
        self.assertEqual(second['next_id'], 6)
        self.assertFalse(second['has_more'])
        delta = self.client.get('/drive-backup/changes?after_id=6', headers=self.headers).json()
        self.assertEqual(delta['records'], 2)
        self.assertEqual(delta['next_id'], 8)
        self.assertIn('2026-11-11', {g['day'] for g in delta['groups']})
        for group in delta['groups']:
            content = base64.b64decode(group['csv_base64'], validate=True)
            self.assertEqual(hashlib.sha256(content).hexdigest(), group['sha256'])
            rows = list(csv.reader(io.StringIO(content.decode('utf-8-sig'))))[1:]
            self.assertEqual([int(row[0]) for row in rows], group['ids'])
        empty = self.client.get('/drive-backup/changes?after_id=8', headers=self.headers).json()
        self.assertEqual(empty['records'], 0)
        self.assertEqual(empty['next_id'], 8)

    def test_incremental_bad_date_and_database_reset_fail_closed(self):
        self.assertEqual(self.client.get('/drive-backup/changes?after_id=999', headers=self.headers).status_code, 409)
        self.assertEqual(self.client.get('/drive-backup/changes?snapshot_id=999', headers=self.headers).status_code, 409)
        self.assertEqual(self.client.get('/drive-backup/changes?limit=1001', headers=self.headers).status_code, 422)
        self.add('a', 'not-a-date')
        r = self.client.get('/drive-backup/changes?after_id=6', headers=self.headers)
        self.assertEqual(r.status_code, 422)
        self.assertIn('ID 7', r.json()['detail'])

    def test_windows_daily_csv_single_bom_and_no_blank_rows(self):
        from csv_export import perform_daily_backup
        self.db.add_all([Device(id='a', name='Trạm thử A'), Device(id='b', name='Trạm thử B')])
        self.db.commit()
        with tempfile.TemporaryDirectory() as output:
            with patch('csv_export.EXPORTS_DIR', output), patch('csv_export.GOOGLE_DRIVE_PATH', ''), \
                 patch.dict(os.environ, {'GOOGLE_DRIVE_BACKUP_PATH': ''}):
                result = perform_daily_backup(self.db, '2026-11-12')
            self.assertTrue(result['files_created'])
            for item in result['files_created']:
                content = (Path(output) / item['filename']).read_bytes()
                self.assertTrue(content.startswith(b'\xef\xbb\xbf'))
                self.assertFalse(content.startswith(b'\xef\xbb\xbf' * 2))
                self.assertNotIn(b'\r\r\n', content)
                rows = list(csv.reader(io.StringIO(content.decode('utf-8-sig'), newline='')))
                self.assertTrue(all(rows))
                self.assertEqual(len(rows) - 1, item['records_count'])
                self.assertEqual(len(rows[0]), 27)


if __name__ == '__main__':
    unittest.main()
