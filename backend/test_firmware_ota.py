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
        for path in ["/firmware/status", "/firmware/check", "/firmware/upload", "/firmware/flash", "/firmware/reset-esp32", "/firmware/reset-stm32", "/firmware/reset-ec600n"]:
            response = self.client.get(path) if path.endswith("status") else self.client.post(path)
            self.assertEqual(response.status_code, 401)
        self.app.dependency_overrides[get_current_active_user] = lambda: SimpleNamespace(role="user")
        self.assertEqual(self.client.get("/firmware/status").status_code, 403)
        self.assertEqual(self.publish.call_count, 0)

    def test_presence_legacy_does_not_claim_heartbeat_online(self):
        ota.ota_state.receive("online esp_test ip=172.20.10.11 stm32=CONNECTED(0x2BA01477)")
        peer = ota.ota_state.snapshot()["programmer"]
        self.assertEqual(peer["device_id"], "esp_test")
        self.assertEqual(peer["ip"], "172.20.10.11")
        self.assertEqual(peer["mqtt_state"], "recent")
        self.assertFalse(peer["heartbeat_supported"])
        with patch("firmware_ota.time.time", return_value=ota.ota_state.last_seen + 91):
            self.assertEqual(ota.ota_state.snapshot()["programmer"]["mqtt_state"], "unknown")

    def test_heartbeat_updates_presence_without_probe_or_log_flood(self):
        ota.ota_state.receive("heartbeat esp_test ip=172.20.10.11 fw=ota-reliability-v2 uptime_s=123 rssi=-62 busy=1 presence=1")
        state = ota.ota_state.snapshot()
        self.assertEqual(state["programmer"]["mqtt_state"], "online")
        self.assertEqual(state["programmer"]["rssi"], -62)
        self.assertEqual(state["programmer"]["uptime_s"], 123)
        self.assertTrue(state["programmer"]["busy"])
        self.assertFalse(state["probe_ready"])
        self.assertEqual(state["logs"], [])
        with patch("firmware_ota.time.time", return_value=ota.ota_state.last_seen + 91):
            self.assertEqual(ota.ota_state.snapshot()["programmer"]["mqtt_state"], "offline")
        ota.ota_state.receive("heartbeat esp_test ip=bad fw=<bad> uptime_s=bad rssi=bad presence=1")
        self.assertEqual(ota.ota_state.snapshot()["programmer"]["ip"], "172.20.10.11")

    def test_last_will_invalidates_probe_and_running_flash(self):
        self.admin()
        image_id = self.upload()
        self.probe()
        self.flash(image_id)
        ota.ota_state.receive("heartbeat esp_test presence=1")
        ota.ota_state.receive("offline another_esp")
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"], "queued")
        ota.ota_state.receive("offline esp_test", retained=True)
        self.assertEqual(ota.ota_state.snapshot()["programmer"]["mqtt_state"], "online")
        ota.ota_state.receive("offline esp_test")
        state = ota.ota_state.snapshot()
        self.assertEqual(state["programmer"]["mqtt_state"], "offline")
        self.assertEqual(state["operation"]["state"], "unknown")
        self.assertFalse(state["probe_ready"])
        ota.ota_state.receive("heartbeat esp_test presence=1")
        self.assertEqual(ota.ota_state.snapshot()["programmer"]["mqtt_state"], "online")
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"], "unknown")

    def reset(self, **changes):
        return self.client.post("/firmware/reset-esp32", json={"device_id": "station_test", "confirm_restart": True, **changes})

    def reset_target(self, target, **changes):
        return self.client.post(f"/firmware/reset-{target}", json={"device_id": "station_test", "confirm_restart": True, **changes})

    def test_target_resets_require_admin_station_and_confirmation(self):
        self.app.dependency_overrides[get_current_active_user] = lambda: SimpleNamespace(role="user")
        for target in ("stm32", "ec600n"):
            self.assertEqual(self.reset_target(target).status_code, 403)
        self.admin()
        for target in ("stm32", "ec600n"):
            self.assertEqual(self.reset_target(target, device_id="other").status_code, 409)
            self.assertEqual(self.reset_target(target, confirm_restart=False).status_code, 400)
        self.assertEqual(self.publish.call_count, 0)

    def test_resets_publish_once_per_click_without_software_busy_gates(self):
        self.admin()
        image_id = self.upload()
        self.probe()
        self.flash(image_id)
        self.publish.reset_mock()
        for state in ("queued", "running"):
            ota.ota_state.operation["state"] = state
            for target in ("esp32", "stm32", "ec600n"):
                self.assertEqual(self.reset_target(target).status_code, 200)
        ota.ota_state.mark_unknown("test recovery")
        ota.ota_state.receive("heartbeat esp_test busy=1 presence=1")
        for target in ("esp32", "stm32", "ec600n"):
            self.assertEqual(self.reset_target(target).status_code, 200)
        self.assertEqual(self.publish.call_count, 9)

    def test_stm32_reset_topic_and_ack_are_separate_from_esp32_reconnect(self):
        self.admin()
        result = self.reset_target("stm32")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["target"], "stm32")
        self.publish.assert_called_once_with("esp32/to_stm32/reset/stm32", "reset", qos=0, retain=False)
        ota.ota_state.receive("online esp_test presence=1")
        ota.ota_state.receive("reset ec600n: pulse done (PING_STM32 LOW)")
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "requested")
        ota.ota_state.receive("reset stm32: OK", retained=True)
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "requested")
        ota.ota_state.receive("reset stm32: OK")
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "acknowledged")
        self.assertFalse(ota.ota_state.snapshot()["probe_ready"])
        self.assertEqual(self.reset_target("ec600n").status_code, 200)
        self.assertEqual(self.publish.call_count, 2)

    def test_ec600n_reset_tracks_pulse_not_modem_connectivity(self):
        self.admin()
        result = self.reset_target("ec600n")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["target"], "ec600n")
        self.publish.assert_called_once_with("esp32/to_stm32/reset/ec600n", "reset", qos=0, retain=False)
        ota.ota_state.receive("online esp_test presence=1")
        ota.ota_state.receive("reset stm32: OK")
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "requested")
        ota.ota_state.receive("reset ec600n: HIGH 1200 ms on PING_STM32 (GPIO26)")
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "pulsing")
        self.assertEqual(self.client.post("/firmware/check",json={"device_id":"station_test"}).status_code,200)
        ota.ota_state.receive("reset ec600n: pulse done (PING_STM32 LOW)")
        state = ota.ota_state.snapshot()["reset"]
        self.assertEqual(state["state"], "pulse_sent")
        self.assertIn("telemetry", state["detail"])

    def test_target_reset_failures_and_mqtt_failure_do_not_auto_retry(self):
        self.admin()
        mqtt_handler.connected = False
        for target in ("stm32", "ec600n"):
            self.assertEqual(self.reset_target(target).status_code, 503)
        self.assertIsNone(ota.ota_state.reset)
        mqtt_handler.connected = True
        self.reset_target("stm32")
        ota.ota_state.receive("reset stm32: FAILED - no SWD ACK")
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "failed")
        self.reset_target("ec600n")
        ota.ota_state.receive("reset ec600n: refused, flash/check job in progress")
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "refused")
        self.reset_target("ec600n")
        ota.ota_state.receive("reset ec600n: FAILED - pulse timer unavailable")
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "failed")
        ota.ota_state.reset["state"] = "requested"
        with patch("firmware_ota.time.time",return_value=ota.ota_state.reset["requested_at"]+61):
            state=ota.ota_state.snapshot()["reset"]
            self.assertEqual(state["state"],"requested")
            self.assertIn("EC600N",state["detail"])

    def test_target_reset_does_not_clear_unknown_flash(self):
        self.admin()
        image_id=self.upload()
        self.probe()
        self.flash(image_id)
        ota.ota_state.mark_unknown("interrupted")
        self.reset_target("stm32")
        ota.ota_state.receive("reset stm32: OK")
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"],"unknown")
        self.assertTrue((ota.storage_dir()/"active.json").exists())

    def test_reset_can_repeat_immediately_after_ack(self):
        self.admin()
        first=self.reset_target("stm32")
        self.assertEqual(first.status_code,200)
        reset=first.json()
        self.assertNotIn("retry_at",reset)
        self.assertNotIn("deadline_at",reset)
        ota.ota_state.receive("reset stm32: OK")
        with patch("firmware_ota.time.time",return_value=reset["requested_at"]):
            result=self.reset_target("ec600n")
            self.assertEqual(result.status_code,200)
            self.assertEqual(result.json()["target"],"ec600n")
        self.assertEqual(self.publish.call_count,2)

    def test_pending_reset_has_no_timeout_or_gate_and_never_republishes(self):
        self.admin()
        first=self.reset_target("ec600n").json()
        for elapsed in (0,6,30,59,61,3600):
            with patch("firmware_ota.time.time",return_value=first["requested_at"]+elapsed):
                self.assertEqual(ota.ota_state.snapshot()["reset"]["state"],"requested")
                self.assertEqual(self.publish.call_count,1)
        with patch("firmware_ota.time.time",return_value=first["requested_at"]+61):
            self.assertEqual(ota.ota_state.snapshot()["reset"]["state"],"requested")
            self.assertEqual(self.publish.call_count,1)
            self.assertEqual(self.reset_target("stm32").status_code,200)
        self.assertEqual(self.publish.call_count,2)

    def test_reset_requires_admin_station_and_confirmation(self):
        self.app.dependency_overrides[get_current_active_user] = lambda: SimpleNamespace(role="user")
        self.assertEqual(self.reset().status_code, 403)
        self.admin()
        self.assertEqual(self.reset(device_id="other").status_code, 409)
        self.assertEqual(self.reset(confirm_restart=False).status_code, 400)
        image_id = self.upload()
        self.probe()
        self.flash(image_id)
        self.publish.reset_mock()
        self.assertEqual(self.reset().status_code, 200)
        self.assertEqual(self.publish.call_count, 1)

    def test_reset_records_ack_reconnect_without_locking_other_actions(self):
        self.admin()
        image_id = self.upload()
        self.probe()
        self.publish.reset_mock()
        result = self.reset()
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["state"], "requested")
        self.publish.assert_called_once_with(ota.RESET_ESP32_TOPIC, "reset", qos=0, retain=False)
        self.assertFalse(ota.ota_state.snapshot()["probe_ready"])

        self.assertEqual(self.reset().status_code, 200)
        self.assertEqual(self.client.post("/firmware/check", json={"device_id":"station_test"}).status_code, 200)
        self.assertEqual(self.flash(image_id).status_code, 409)
        ota.ota_state.receive("reset esp32: restarting")
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "restarting")
        ota.ota_state.receive("heartbeat esp_test presence=1")
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "restarting")
        ota.ota_state.receive("online esp_test ip=172.20.10.11 fw=ota-reliability-v2 presence=1")
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "reconnected")
        self.assertFalse(ota.ota_state.snapshot()["probe_ready"])

    def test_reset_reports_firmware_refusal_instead_of_software_busy_lock(self):
        self.admin()
        ota.ota_state.receive("heartbeat esp_test busy=1 presence=1")
        self.assertEqual(self.reset().status_code, 200)
        self.assertEqual(self.publish.call_count, 1)
        ota.ota_state.receive("reset esp32: refused, flash job in progress")
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"],"refused")
        ota.ota_state.receive("heartbeat esp_test busy=0 presence=1")
        self.assertEqual(self.reset().status_code, 200)

    def test_reset_refusal_and_publish_failure_stay_honest_without_timeout(self):
        self.admin()
        mqtt_handler.connected = False
        self.assertEqual(self.reset().status_code, 503)
        self.assertIsNone(ota.ota_state.reset)
        mqtt_handler.connected = True
        self.reset()
        ota.ota_state.receive("reset esp32: refused, flash job in progress")
        self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "refused")
        ota.ota_state.reset["state"] = "requested"
        with patch("firmware_ota.time.time", return_value=ota.ota_state.reset["requested_at"] + 3600):
            self.assertEqual(ota.ota_state.snapshot()["reset"]["state"], "requested")

    def test_reset_recovery_never_confirms_unknown_flash(self):
        self.admin()
        image_id = self.upload()
        self.probe()
        self.flash(image_id)
        ota.ota_state.mark_unknown("test interrupted flash")
        self.assertEqual(self.reset().status_code, 200)
        ota.ota_state.receive("online esp_test presence=1")
        state = ota.ota_state.snapshot()
        self.assertEqual(state["operation"]["state"], "unknown")
        self.assertTrue((ota.storage_dir()/"active.json").exists())
        self.assertFalse(state["probe_ready"])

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

    def test_wrong_station_retained_and_disconnected_probe(self):
        self.admin()
        image_id = self.upload()
        self.assertEqual(self.client.post("/firmware/check", json={"device_id": "other"}).status_code, 409)
        ota.ota_state.check_requested = time.time()
        ota.ota_state.receive("stm32: CONNECTED DEV_ID=0x423", retained=True)
        self.assertEqual(self.flash(image_id).status_code, 409)
        ota.ota_state.receive("stm32: CONNECTED DEV_ID=0x413")
        self.assertEqual(self.flash(image_id).status_code, 409)
        self.probe()
        ota.ota_state.receive("stm32: DISCONNECTED (no SWD ACK)")
        self.assertEqual(self.flash(image_id).status_code, 409)

    def test_successful_probe_does_not_expire_with_elapsed_time(self):
        self.admin()
        image_id = self.upload()
        self.probe()
        ota.ota_state.probe_at -= 3600
        self.assertTrue(ota.ota_state.snapshot()["probe_ready"])
        self.assertEqual(self.flash(image_id).status_code, 200)
        # A successful probe is still consumed when a flash is requested.
        self.assertFalse(ota.ota_state.snapshot()["probe_ready"])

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

    def test_reconnect_during_download_blocks_retry_until_new_explicit_probe(self):
        self.admin()
        image_id = self.upload()
        self.probe()
        self.assertEqual(self.flash(image_id).status_code, 200)
        ota.ota_state.receive("flash: downloading https://ota.example.test/file?sig=secret")
        online = "online esp32_hvnn_test_01 ip=172.20.10.11 stm32=CONNECTED(0x2BA01477)"
        ota.ota_state.receive(online, retained=True)
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"], "running")
        ota.ota_state.check_requested = time.time()
        ota.ota_state.receive(online)
        state = ota.ota_state.snapshot()
        self.assertEqual(state["operation"]["state"], "unknown")
        self.assertIn("MQTT", state["operation"]["detail"])
        self.assertFalse(state["probe_ready"])
        self.assertTrue((ota.storage_dir() / "active.json").exists())
        # A late success or an unsolicited probe cannot unlock a different job.
        ota.ota_state.receive("flash: OK 72 B in 1 ms, STM32 running")
        ota.ota_state.receive("stm32: CONNECTED DEV_ID=0x423")
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"], "unknown")
        self.assertEqual(self.flash(image_id).status_code, 409)
        self.probe()
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"], "unconfirmed")
        self.assertEqual(self.flash(image_id).status_code, 200)

    def test_download_stall_ignores_unrelated_messages_and_does_not_resend(self):
        self.admin()
        image_id = self.upload()
        self.probe()
        self.flash(image_id)
        ota.ota_state.receive("flash: downloading https://ota.example.test/file?sig=secret")
        ota.ota_state.operation["last_progress_at"] -= ota.DOWNLOAD_WAIT_SECONDS + 1
        count = self.publish.call_count
        ota.ota_state.receive("stm32 alert: cleared (STM32_STATUS GPIO25 LOW)")
        state = self.client.get("/firmware/status").json()
        self.assertEqual(state["operation"]["state"], "unknown")
        self.assertIn("120", state["operation"]["detail"])
        self.assertFalse(state["probe_ready"])
        self.assertEqual(self.flash(image_id).status_code, 409)
        self.assertEqual(self.publish.call_count, count)

    def test_download_deadline_does_not_apply_to_programming_or_completed_job(self):
        self.admin()
        image_id = self.upload()
        self.probe()
        self.flash(image_id)
        ota.ota_state.receive("flash: downloading https://ota.example.test/file")
        ota.ota_state.receive("flash: downloaded 72 B, flashing STM32 over SWD")
        self.assertEqual(ota.ota_state.snapshot()["operation"]["phase"], "flash")
        ota.ota_state.receive("flash: program 25%")
        ota.ota_state.operation["last_progress_at"] -= 121
        state = ota.ota_state.snapshot()
        self.assertEqual(state["operation"]["state"], "running")
        self.assertEqual(state["operation"]["phase"], "program")
        ota.ota_state.receive("flash: verify 100%")
        ota.ota_state.receive("flash: OK 72 B in 1 ms, STM32 running")
        ota.ota_state.receive("online esp32_hvnn_test_01 stm32=CONNECTED")
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"], "succeeded")

    def test_server_recovery_preserves_image_identity_and_blocks_corrupt_marker(self):
        self.admin()
        image_id = self.upload()
        self.probe()
        self.flash(image_id)
        recovered = ota.ProgrammerState().snapshot()
        self.assertEqual(recovered["operation"]["state"], "unknown")
        self.assertEqual(recovered["operation"]["sha256"], image_id)
        self.assertEqual(recovered["operation"]["filename"], "firmware.bin")
        (ota.storage_dir() / "active.json").write_text("{broken", encoding="utf-8")
        self.assertEqual(ota.ProgrammerState().snapshot()["operation"]["state"], "unknown")

    def test_verify_100_without_final_result_is_not_reported_as_success(self):
        self.admin()
        image_id = self.upload()
        self.probe()
        self.flash(image_id)
        ota.ota_state.receive("flash: downloading https://ota.example.test/file")
        ota.ota_state.receive("flash: verify 100%")
        self.assertEqual(ota.ota_state.snapshot()["operation"]["phase"], "finalize")
        ota.ota_state.operation["last_progress_at"] -= ota.FINALIZE_WAIT_SECONDS + 1
        state = self.client.get("/firmware/status").json()
        self.assertEqual(state["operation"]["state"], "unknown")
        self.assertIn("100%", state["operation"]["detail"])
        self.assertTrue((ota.storage_dir() / "active.json").exists())
        self.assertEqual(self.flash(image_id).status_code, 409)

    def test_esp32_reliability_v1_status_messages_remain_compatible(self):
        self.admin()
        image_id = self.upload()
        self.probe()
        self.flash(image_id)
        for message in [
            "flash: downloading firmware (heap=120000, RSSI=-61 dBm)",
            "flash: HTTP 200, downloading 72 B",
            "flash: download 25% (18/72 B)",
        ]:
            ota.ota_state.receive(message)
        self.assertEqual(ota.ota_state.snapshot()["operation"]["phase"], "download")
        ota.ota_state.receive("flash: downloaded 72 B, flashing STM32 over SWD")
        ota.ota_state.receive("flash: verify 100%")
        ota.ota_state.receive("flash: restart 0%")
        self.assertEqual(ota.ota_state.snapshot()["operation"]["phase"], "finalize")
        ota.ota_state.receive("flash: restart 100%")
        ota.ota_state.receive("flash: OK 72 B in 100 ms, verified; STM32 reset requested")
        self.assertEqual(ota.ota_state.snapshot()["operation"]["state"], "succeeded")


if __name__ == "__main__":
    unittest.main()
