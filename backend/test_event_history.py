"""Regression for AUTO completion, legacy attribution, REST and realtime."""
import json
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from api import router
from db import Base, Command, Device, EventLog, User, get_db
from event_history import present_event
from mqtt import MQTTHandler


class EventHistoryTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.now = datetime.now(timezone.utc).replace(microsecond=0)
        self.db.add_all([
            User(id="admin", email="test@example.invalid", name="Admin", role="admin", password_hash="fixture"),
            Device(id="test", name="Fixture", config_json='{"targetL":[22,0.15,0.15]}'),
            Device(id="other", name="Other"),
        ])
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def command(self, age=10, action="stop", row=3, status="published_mqtt", device="test", params=None):
        command = Command(device_id=device, performer_id="admin", action=action,
                          params_json=json.dumps({"row": row}) if params is None else params,
                          created_at=self.now - timedelta(seconds=age), status=status)
        self.db.add(command)
        self.db.commit()
        return command

    def event(self, kind="manual_stop", row=3, age=0, reason=None, name=None, liters=0.1502, device="test"):
        event = EventLog(device_id=device, type=kind, row=row, liters=liters,
                         received_at=self.now - timedelta(seconds=age),
                         recorded_at=(self.now - timedelta(seconds=age)).isoformat(),
                         detail_json=json.dumps({"reason": reason, "performer_name": name}))
        self.db.add(event)
        self.db.commit()
        return event

    def completion_pair(self, completion="target_volume"):
        previous = self.event(completion, age=8)
        cancel = self.event(reason="Huy dot do trang thai khoa/huy", name="Admin")
        cancel.recorded_at = previous.recorded_at
        self.db.commit()
        return cancel

    def test_old_admin_name_is_removed_and_original_record_is_preserved(self):
        self.command(age=9 * 3600)
        event = self.completion_pair()
        original = event.detail_json
        view = present_event(self.db, event)
        self.assertEqual(view["type"], "auto_stop")
        self.assertIsNone(view["performer_name"])
        self.assertIn("đạt lượng nước", view["reason"])
        self.assertEqual(view["source_type"], "manual_stop")
        self.db.refresh(event)
        self.assertEqual(event.type, "manual_stop")
        self.assertEqual(event.detail_json, original)
        self.assertEqual(self.db.get(Device, "test").config_json, '{"targetL":[22,0.15,0.15]}')

    def test_completion_types_and_recent_command_cannot_name_auto_cancel(self):
        self.command(age=1)
        for completion in ("target_volume", "soil_high", "max_time"):
            with self.subTest(completion=completion):
                view = present_event(self.db, self.completion_pair(completion))
                self.assertEqual(view["type"], "auto_stop")
                self.assertIsNone(view["performer_name"])

    def test_unknown_cancel_stays_neutral(self):
        self.command()
        view = present_event(self.db, self.event(reason="Huy dot do trang thai khoa/huy", name="Admin"))
        self.assertEqual(view["type"], "cycle_cancelled")
        self.assertIsNone(view["performer_name"])

    def test_unrelated_or_old_completion_does_not_claim_success(self):
        for variant in ("other-row", "old", "intervening", "volume", "bad-clock"):
            with self.subTest(variant=variant):
                self.db.query(EventLog).delete()
                previous = self.event("target_volume", row=2 if variant == "other-row" else 3,
                                      age=60 if variant == "old" else 8)
                if variant == "intervening":
                    self.event("auto_start", age=4)
                event = self.event(reason="Huy dot do trang thai khoa/huy")
                event.recorded_at = "invalid" if variant == "bad-clock" else previous.recorded_at
                if variant == "volume":
                    event.liters = 0.3
                self.db.commit()
                self.assertEqual(present_event(self.db, event)["type"], "cycle_cancelled")

    def test_real_manual_stop_and_start_keep_operator(self):
        for kind, action in (("manual_stop", "stop"), ("manual_start", "start")):
            self.command(action=action)
            event = self.event(kind)
            # Use backend receive time even if the device clock is wrong.
            event.recorded_at = "2000-01-01T00:00:00+07:00"
            self.db.commit()
            self.assertEqual(present_event(self.db, event)["performer_name"], "Admin")

    def test_old_future_wrong_row_missing_row_offline_and_other_device_commands_are_ignored(self):
        cases = [dict(age=121), dict(age=-1), dict(row=2), dict(row=None),
                 dict(status="queued_offline"), dict(device="other"), dict(params="not json")]
        for kwargs in cases:
            with self.subTest(kwargs=kwargs):
                self.db.query(Command).delete()
                self.command(**kwargs)
                view = present_event(self.db, self.event(name="stale Admin"))
                self.assertIsNone(view["performer_name"])

    def test_auto_start_never_inherits_manual_start_operator(self):
        self.command(action="start")
        self.assertIsNone(present_event(self.db, self.event("auto_start", name="Admin"))["performer_name"])

    def test_automatic_pump_interlock_has_no_operator(self):
        self.command(action="pump_off", row=0)
        event = self.event("pump_off", row=0, reason="Tat ca cac van deu da dong -> Tat bom (Safety Interlock)", name="Admin")
        self.assertIsNone(present_event(self.db, event)["performer_name"])

    def test_estop_matches_estop_instead_of_row_stop(self):
        self.command(action="estop", row=0)
        event = self.event(row=0, reason="Dung khan cap E-STOP")
        self.assertEqual(present_event(self.db, event)["performer_name"], "Admin")

    def test_backend_reset_audit_keeps_authenticated_operator(self):
        self.assertEqual(present_event(self.db, self.event("reset_water", name="Admin"))["performer_name"], "Admin")

    def test_rest_limit_boundary_finds_completion_and_keeps_raw_history(self):
        event = self.completion_pair()
        original = event.detail_json
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_db] = lambda: self.db
        with TestClient(app) as client:
            response = client.get("/devices/test/events?limit=1")
        self.assertEqual(response.status_code, 200)
        view = response.json()["events"][0]
        self.assertEqual(view["type"], "auto_stop")
        self.assertIsNone(view["performer_name"])
        self.db.refresh(event)
        self.assertEqual(event.detail_json, original)

    def test_realtime_and_rest_agree_without_changing_raw_event_or_publishing(self):
        previous = self.event("target_volume", age=1)
        self.command(age=3600)
        messages = []
        handler = MQTTHandler()
        handler.loop = SimpleNamespace(call_soon_threadsafe=lambda fn, value: fn(value))
        payload = {"type": "manual_stop", "row": 3, "liters": 0.1502,
                   "recorded_at": previous.recorded_at, "detail": {"reason": "Huy dot do trang thai khoa/huy"}}
        with patch("mqtt.SessionLocal", lambda: Session(self.engine)), \
             patch("mqtt.data_queue", SimpleNamespace(put_nowait=messages.append)), \
             patch.object(handler.client, "publish") as publish:
            handler.handle_event("test", payload)
            publish.assert_not_called()
        self.assertEqual(len(messages), 1)
        view = messages[0]["data"]
        self.assertEqual(view["type"], "auto_stop")
        self.assertIsNone(view["performer_name"])
        event = self.db.get(EventLog, view["id"])
        self.assertEqual(present_event(self.db, event)["type"], view["type"])
        self.assertEqual(event.type, "manual_stop")
        self.assertNotIn("performer_name", json.loads(event.detail_json))
        self.assertEqual(messages[0]["cf_payload"]["type"], "manual_stop")
        self.assertEqual(payload["detail"], {"reason": "Huy dot do trang thai khoa/huy"})


if __name__ == "__main__":
    unittest.main()
