"""Isolated OTA bridge tests: no broker, device commands, or production DB."""
import os
import struct
import tempfile
import time
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import urlsplit

from fastapi import FastAPI
from fastapi.testclient import TestClient

import firmware_ota as ota
from auth import get_current_active_user, require_admin
from mqtt import mqtt_handler, MQTTHandler


class FirmwareOtaTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {"OTA_STORAGE_DIR": self.temp.name, "OTA_DEVICE_ID": "station_test", "OTA_PUBLIC_BASE_URL": "https://ota.example.test"})
        self.env.start()
        self.state = patch.object(ota, "ota_state", ota.ProgrammerState())
        self.state.start()
        self.connected = patch.object(mqtt_handler, "connected", True)
        self.connected.start()
        self.publish = patch.object(mqtt_handler.client, "publish", return_value=SimpleNamespace(rc=0)).start()
        app = FastAPI()
        app.include_router(ota.router)
        self.app = app
        self.client = TestClient(app)
        self.image = struct.pack("<II", 0x20010000, 0x08000009) + bytes(64)

    def tearDown(self):
        patch.stopall()
        self.env.stop()
        self.temp.cleanup()

    def admin(self):
        self.app.dependency_overrides[require_admin] = lambda: SimpleNamespace(role="admin")

    def upload(self):
        result = self.client.post("/firmware/upload", files={"file": ("firmware.bin", self.image)})
        self.assertEqual(result.status_code, 200, result.text)
        return result.json()["id"]

    def probe(self):
        response = self.client.post("/firmware/check", json={"device_id": "station_test"})
        self.assertEqual(response.status_code, 200)
        ota.ota_state.receive("stm32: CONNECTED DP=0x2BA01477 DEV_ID=0x423 REV=0x1000 Flash=256KB RDP=0xAA")

    def flash(self, image_id):
        return self.client.post("/firmware/flash", json={"device_id": "station_test", "image_id": image_id, "confirm_target_and_stopped": True})

    def test_auth_and_non_admin(self):
        for path in ["/firmware/status", "/firmware/check", "/firmware/upload", "/firmware/flash"]:
            response = self.client.get(path) if path.endswith("status") else self.client.post(path)
            self.assertEqual(response.status_code, 401)
        self.app.dependency_overrides[get_current_active_user] = lambda: SimpleNamespace(role="user")
        self.assertEqual(self.client.get("/firmware/status").status_code, 403)
        self.assertEqual(self.publish.call_count, 0)

    def test_bad_images_never_publish(self):
        self.admin()
        for name, raw in [("image.elf", self.image), ("empty.bin", b""), ("large.bin", bytes(ota.MAX_IMAGE + 1)), ("bad.bin", bytes(64)), ("f407.bin", struct.pack("<II", 0x20020000, 0x08000009) + bytes(64))]:
            response = self.client.post("/firmware/upload", files={"file": (name, raw)})
            self.assertEqual(response.status_code, 400, response.text)
        self.assertEqual(self.publish.call_count, 0)

    def test_upload_probe_flash_and_signed_download(self):
        self.admin()
        image_id = self.upload()
        self.assertEqual(self.publish.call_count, 0)
        self.assertEqual(self.flash(image_id).status_code, 409)
        self.probe()
        self.assertEqual(self.flash(image_id).status_code, 200)
        topic, payload = self.publish.call_args.args
        self.assertEqual(topic, ota.FLASH_TOPIC)
        import json
        url = urlsplit(json.loads(payload)["url"])
        self.assertEqual(self.client.get(f"{url.path}?{url.query}").content, self.image)
        self.assertEqual(self.client.get(f"{url.path}?expires=1&sig=bad").status_code, 403)
        self.assertEqual(self.client.get(f"{url.path}?{url.query.replace('sig=', 'sig=bad')}").status_code, 403)
        self.assertEqual(self.flash(image_id).status_code, 409)
        ota.ota_state.receive("flash: OK 72 B in 1 ms, STM32 running", retained=True)
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"], "queued")
        ota.ota_state.receive(f"flash: downloading https://ota.example.test/file?sig=secret")
        ota.ota_state.receive("flash: verify 100%")
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"], "running")
        ota.ota_state.receive("flash: OK 72 B in 1 ms, STM32 running")
        state = ota.ota_state.snapshot()
        self.assertEqual(state["operation"]["state"], "succeeded")
        self.assertNotIn("sig=", str(state))
        self.assertFalse((ota.storage_dir() / "active.json").exists())
        self.assertEqual(self.publish.call_args.kwargs, {"qos": 0, "retain": False})

    def test_wrong_station_retained_and_expired_probe(self):
        self.admin()
        image_id = self.upload()
        self.assertEqual(self.client.post("/firmware/check", json={"device_id": "other"}).status_code, 409)
        ota.ota_state.check_requested = time.time()
        ota.ota_state.receive("stm32: CONNECTED DEV_ID=0x423", retained=True)
        self.assertEqual(self.flash(image_id).status_code, 409)
        ota.ota_state.receive("stm32: CONNECTED DEV_ID=0x413")
        self.assertEqual(self.flash(image_id).status_code, 409)
        self.probe()
        ota.ota_state.probe_at -= 61
        self.assertEqual(self.flash(image_id).status_code, 409)
        self.probe()
        ota.ota_state.receive("stm32: DISCONNECTED (no SWD ACK)")
        self.assertEqual(self.flash(image_id).status_code, 409)

    def test_disconnect_timeout_restart_and_failed_flash(self):
        self.admin()
        image_id = self.upload()
        self.probe()
        mqtt_handler.connected = False
        self.assertEqual(self.flash(image_id).status_code, 503)
        self.assertFalse((ota.storage_dir() / "active.json").exists())
        mqtt_handler.connected = True
        self.assertEqual(self.flash(image_id).status_code, 200)
        recovered = ota.ProgrammerState()
        self.assertEqual(recovered.snapshot()["operation"]["state"], "unknown")
        ota.ota_state.operation["started_at"] -= 601
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"], "unknown")
        self.assertEqual(self.flash(image_id).status_code, 409)
        self.probe()
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"], "unconfirmed")
        self.assertEqual(self.flash(image_id).status_code, 200)
        ota.ota_state.receive("flash: FAILED download - HTTP GET failed: 404")
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"], "failed")

    def test_mqtt_status_is_routed_before_json_device_parser(self):
        handler = MQTTHandler()
        with patch("mqtt.ota_state", ota.ota_state):
            handler.on_message(None, None, SimpleNamespace(topic=ota.STATUS_TOPIC, payload=b"stm32: DISCONNECTED", retain=False))
        self.assertEqual(ota.ota_state.link, "disconnected")


if __name__ == "__main__":
    unittest.main()
