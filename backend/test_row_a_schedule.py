"""Row A schedules validate before any database write or MQTT publish."""
import json
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from api import ConfigPublishRequest, router
from auth import require_admin, require_operator_or_admin
from db import Base, Device, User, get_db


class RowAScheduleTests(unittest.TestCase):
    def test_valid_legacy_single_and_maximum_schedules(self):
        for hours in ([6, 17], [6], list(range(24))):
            config = {"scheduleHour": hours, "scheduleMinute": [0] * len(hours)}
            self.assertEqual(ConfigPublishRequest(device_id="test", config=config).config, config)
        self.assertEqual(ConfigPublishRequest(device_id="test", config={"row1DurationSec": 5}).config, {"row1DurationSec": 5})

    def test_reject_invalid_schedule(self):
        for hours, minutes in [([], []), ([6], [0, 0]), ([6] * 25, [0] * 25),
                               ([24], [0]), ([-1], [0]), ([6], [60]),
                               ([6.5], [0]), ([True], [0]), (["6"], [0]),
                               ([6, 6], [0, 0]), ([6], None)]:
            with self.subTest(hours=hours, minutes=minutes), self.assertRaises(ValidationError):
                ConfigPublishRequest(device_id="test", config={"scheduleHour": hours, "scheduleMinute": minutes})

    def test_save_read_and_publish_all_slots_without_actuation(self):
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine)
        app = FastAPI()
        app.include_router(router)
        with Session(engine) as db:
            admin = User(id="admin-test", email="admin-test@example.invalid", name="Admin", role="admin", password_hash="test-only")
            db.add(admin)
            db.commit()
            app.dependency_overrides[get_db] = lambda: db
            app.dependency_overrides[require_admin] = lambda: admin
            app.dependency_overrides[require_operator_or_admin] = lambda: admin
            config = {"scheduleHour": list(range(24)), "scheduleMinute": [30] * 24, "row1DurationSec": 5}
            with TestClient(app) as client, patch("api.mqtt_handler.publish_config", return_value=True) as publish:
                response = client.post("/config", json={"device_id": "schedule-test", "config": config})
                self.assertEqual(response.status_code, 200, response.text)
                publish.assert_called_once_with("schedule-test", config)
                self.assertEqual(client.get("/config", params={"device_id": "schedule-test"}).json()["config"], config)
                publish.reset_mock()
                response = client.post("/config", json={"device_id": "schedule-test", "config": {"scheduleHour": [24], "scheduleMinute": [0]}})
                self.assertEqual(response.status_code, 422)
                publish.assert_not_called()
                self.assertEqual(json.loads(db.get(Device, "schedule-test").config_json), config)
        engine.dispose()


if __name__ == "__main__":
    unittest.main()
