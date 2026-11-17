"""Raw inbound messages remain inspectable even when event JSON is invalid."""

import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from api import router
from auth import require_admin
from db import Base, MqttMessageLog, get_db
from mqtt import MQTTHandler


class MqttMessageLogTests(unittest.TestCase):
    def test_malformed_message_is_logged_and_admin_can_read_it(self):
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine)
        app = FastAPI()
        app.include_router(router)
        with Session(engine) as db, patch("mqtt.SessionLocal", lambda: Session(engine)):
            app.dependency_overrides[get_db] = lambda: db
            handler = MQTTHandler()
            handler.on_message(None, None, SimpleNamespace(
                topic="iot/devices/stm32_test/events",
                payload=b'AT+QMTPUBEX=1,77,1,0,"topic",120',
                qos=1,
                retain=False,
            ))
            row = db.query(MqttMessageLog).one()
            self.assertEqual(row.device_id, "stm32_test")
            self.assertTrue(row.payload.startswith("AT+QMTPUBEX="))
            with TestClient(app) as client:
                self.assertEqual(client.get("/devices/stm32_test/mqtt-messages").status_code, 401)
                app.dependency_overrides[require_admin] = lambda: SimpleNamespace(role="admin")
                response = client.get("/devices/stm32_test/mqtt-messages")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["messages"][0]["payload"], row.payload)
        engine.dispose()


if __name__ == "__main__":
    unittest.main()
