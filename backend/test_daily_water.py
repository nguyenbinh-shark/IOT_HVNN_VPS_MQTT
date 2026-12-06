"""Unit tests for daily per-row water usage aggregation and /devices/{id}/daily-water."""

import json
import unittest
from datetime import datetime, timedelta, timezone

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from api import router
from daily_water import get_daily_water_summary
from db import Base, Device, TelemetryLog, get_db


class DailyWaterTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.db.add(Device(id="stm32_01", name="Test Device"))
        self.db.commit()

        app = FastAPI()
        app.include_router(router)

        def _override_get_db():
            yield self.db

        app.dependency_overrides[get_db] = _override_get_db
        self.client = TestClient(app)

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def _add_log(self, recorded_at: str, received_at_utc: datetime, a: float, b: float, c: float, device_id: str = "stm32_01"):
        rows_json = json.dumps([
            {"id": 1, "valve": False, "daily_l": a, "flow_lpm": 0.0, "mode": "idle"},
            {"id": 2, "valve": False, "daily_l": b, "flow_lpm": 0.0, "mode": "idle"},
            {"id": 3, "valve": False, "daily_l": c, "flow_lpm": 0.0, "mode": "idle"},
        ])
        self.db.add(
            TelemetryLog(
                device_id=device_id,
                seq=1,
                recorded_at=recorded_at,
                received_at=received_at_utc.replace(tzinfo=None),
                soil_json="[50, 50, 50, 50]",
                rows_json=rows_json,
                tank_ok=1,
                pump_on=0,
                control_mode="auto",
            )
        )

    def test_multi_day_aggregation_and_summary(self):
        now_utc = datetime(2026, 12, 6, 8, 0, 0, tzinfo=timezone.utc)  # 15:00 VN
        self._add_log("2026-12-04T06:00:00+07:00", datetime(2026, 12, 3, 23, 0, 0, tzinfo=timezone.utc), 0.15, 0.50, 0.20)
        self._add_log("2026-12-04T23:55:00+07:00", datetime(2026, 12, 4, 16, 55, 0, tzinfo=timezone.utc), 0.60, 3.61, 1.82)

        self._add_log("2026-12-05T06:00:00+07:00", datetime(2026, 12, 4, 23, 0, 0, tzinfo=timezone.utc), 0.15, 0.40, 0.00)
        self._add_log("2026-12-05T23:55:00+07:00", datetime(2026, 12, 5, 16, 55, 0, tzinfo=timezone.utc), 0.60, 3.95, 0.61)

        self._add_log("2026-12-06T06:00:00+07:00", datetime(2026, 12, 5, 23, 0, 0, tzinfo=timezone.utc), 0.15, 0.30, 0.00)
        self._add_log("2026-12-06T12:00:00+07:00", datetime(2026, 12, 6, 5, 0, 0, tzinfo=timezone.utc), 0.30, 1.75, 0.41)
        self.db.commit()

        res = get_daily_water_summary(self.db, "stm32_01", days=7, now_utc=now_utc)
        self.assertEqual(len(res["days"]), 3)
        self.assertEqual(res["days"][0], {
            "date": "2026-12-04", "row_a_l": 0.60, "row_b_l": 3.61, "row_c_l": 1.82, "total_l": 6.03, "samples": 2, "reset_detected": False
        })
        self.assertEqual(res["days"][1], {
            "date": "2026-12-05", "row_a_l": 0.60, "row_b_l": 3.95, "row_c_l": 0.61, "total_l": 5.16, "samples": 2, "reset_detected": False
        })
        self.assertEqual(res["days"][2], {
            "date": "2026-12-06", "row_a_l": 0.30, "row_b_l": 1.75, "row_c_l": 0.41, "total_l": 2.46, "samples": 2, "reset_detected": False
        })
        self.assertEqual(res["summary"], {
            "total_a_l": 1.50, "total_b_l": 9.31, "total_c_l": 2.84, "total_l": 13.65, "days_with_data": 3
        })

    def test_midday_counter_reset_accumulates_both_segments(self):
        now_utc = datetime(2026, 12, 6, 8, 0, 0, tzinfo=timezone.utc)
        self._add_log("2026-12-06T10:00:00+07:00", datetime(2026, 12, 6, 3, 0, 0, tzinfo=timezone.utc), 0.30, 1.75, 0.41)
        # Reboot / reset mid-day -> B drops from 1.75 to 0.30 then climbs to 0.45
        self._add_log("2026-12-06T14:52:00+07:00", datetime(2026, 12, 6, 7, 52, 0, tzinfo=timezone.utc), 0.15, 0.30, 0.61)
        self._add_log("2026-12-06T15:00:00+07:00", datetime(2026, 12, 6, 8, 0, 0, tzinfo=timezone.utc), 0.15, 0.45, 0.61)
        self.db.commit()

        res = get_daily_water_summary(self.db, "stm32_01", days=7, now_utc=now_utc)
        self.assertEqual(len(res["days"]), 1)
        day = res["days"][0]
        self.assertTrue(day["reset_detected"])
        self.assertEqual(day["row_a_l"], 0.45)
        self.assertEqual(day["row_b_l"], 2.20)
        self.assertEqual(day["row_c_l"], 0.61)
        self.assertEqual(day["total_l"], 3.26)

    def test_midnight_carryover_not_double_counted(self):
        now_utc = datetime(2026, 12, 5, 8, 0, 0, tzinfo=timezone.utc)
        self._add_log("2026-12-04T23:59:55+07:00", datetime(2026, 12, 4, 16, 59, 55, tzinfo=timezone.utc), 0.60, 3.61, 1.82)
        # First packet on Dec 5 still carries Dec 4's counter before STM32 resets
        self._add_log("2026-12-05T00:00:02+07:00", datetime(2026, 12, 4, 17, 0, 2, tzinfo=timezone.utc), 0.60, 3.61, 1.82)
        self._add_log("2026-12-05T00:00:07+07:00", datetime(2026, 12, 4, 17, 0, 7, tzinfo=timezone.utc), 0.00, 0.00, 0.00)
        self._add_log("2026-12-05T08:00:00+07:00", datetime(2026, 12, 5, 1, 0, 0, tzinfo=timezone.utc), 0.15, 0.45, 0.20)
        self.db.commit()

        res = get_daily_water_summary(self.db, "stm32_01", days=7, now_utc=now_utc)
        self.assertEqual(len(res["days"]), 2)
        self.assertEqual(res["days"][1]["date"], "2026-12-05")
        self.assertEqual(res["days"][1]["row_a_l"], 0.15)
        self.assertEqual(res["days"][1]["row_b_l"], 0.45)
        self.assertEqual(res["days"][1]["row_c_l"], 0.20)

    def test_days_window_and_http_endpoint(self):
        now = datetime.now(timezone.utc).replace(microsecond=0)
        old_dt = now - timedelta(days=10)
        recent_dt = now - timedelta(days=1)
        self._add_log(old_dt.isoformat(), old_dt, 1.0, 2.0, 3.0)
        self._add_log(recent_dt.isoformat(), recent_dt, 0.5, 1.0, 1.5)
        self.db.commit()

        resp = self.client.get("/devices/stm32_01/daily-water?days=3")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["device_id"], "stm32_01")
        self.assertEqual(data["days_requested"], 3)
        self.assertEqual(len(data["days"]), 1)
        self.assertEqual(data["summary"]["total_l"], 3.0)


if __name__ == "__main__":
    unittest.main()
