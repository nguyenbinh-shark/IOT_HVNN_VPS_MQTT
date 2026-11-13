"""Verify a newly generated CSV is downloadable immediately without cache reuse."""
import csv
import io
import os
import tempfile
import unittest
from datetime import date
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from api import router
from db import Base, Device, TelemetryLog, get_db


class BackupFreshnessTests(unittest.TestCase):
    def test_regenerate_returns_current_file_with_version_and_no_store(self):
        engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        Base.metadata.create_all(engine)
        with Session(engine) as db, tempfile.TemporaryDirectory() as output:
            app = FastAPI()
            app.include_router(router)
            app.dependency_overrides[get_db] = lambda: db
            db.add(Device(id='test', name='Test'))
            db.commit()
            def add(seq):
                db.add(TelemetryLog(device_id='test', seq=seq,
                    recorded_at=date.today().isoformat() + 'T12:00:00',
                    soil_json='[40,41,42,43]', rows_json='[]'))
                db.commit()
            with patch('csv_export.EXPORTS_DIR', output), patch('csv_export.GOOGLE_DRIVE_PATH', ''), \
                 patch.dict(os.environ, {'GOOGLE_DRIVE_BACKUP_PATH': ''}), TestClient(app) as client:
                add(1)
                generated = client.post('/backups/generate_today')
                self.assertEqual(generated.status_code, 200)
                self.assertEqual(generated.json()['files_created'][0]['records_count'], 1)
                first = client.get('/backups')
                self.assertIn('no-store', first.headers['cache-control'])
                link1 = first.json()[0]['download_url']
                self.assertIn('?v=', link1)
                download1 = client.get(link1)
                self.assertIn('no-store', download1.headers['cache-control'])
                self.assertEqual(download1.headers['cloudflare-cdn-cache-control'], 'no-store')
                add(2)
                self.assertEqual(client.post('/backups/generate_today').json()['files_created'][0]['records_count'], 2)
                link2 = client.get('/backups').json()[0]['download_url']
                self.assertNotEqual(link1, link2)
                download2 = client.get(link2)
                self.assertNotEqual(download1.content, download2.content)
                rows = list(csv.reader(io.StringIO(download2.content.decode('utf-8-sig'))))
                self.assertEqual(len(rows) - 1, 2)
                self.assertEqual(client.get(link1).content, download2.content)
        engine.dispose()


if __name__ == '__main__':
    unittest.main()
