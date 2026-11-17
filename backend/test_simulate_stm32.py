"""Simulator identity stays separate from physical-device MQTT topics; no network calls."""

import contextlib
import io
import os
import unittest
from unittest.mock import patch

import simulate_stm32 as simulator


class SimulatorIdentityTests(unittest.TestCase):
    def run_main(self, args=(), env=None):
        with patch.dict(os.environ, env or {}, clear=True), patch("sys.argv", ["simulate_stm32.py", *args]), patch.object(simulator, "VirtualSTM32") as virtual:
            simulator.main()
            return virtual

    def test_default_does_not_inherit_physical_device_id(self):
        virtual = self.run_main(env={"MQTT_BROKER": "test.invalid", "DEFAULT_DEVICE_ID": "stm32_hvnn_test_01"})
        self.assertEqual(virtual.call_args.kwargs["device_id"], "sim_stm32_local_01")

    def test_simulator_env_and_explicit_override_are_independent(self):
        env = {"MQTT_BROKER": "test.invalid", "DEFAULT_DEVICE_ID": "stm32_01", "SIMULATOR_DEVICE_ID": "sim_lab_02"}
        self.assertEqual(self.run_main(env=env).call_args.kwargs["device_id"], "sim_lab_02")
        self.assertEqual(self.run_main(["--device-id", "sim_lab_03"], env).call_args.kwargs["device_id"], "sim_lab_03")

    def test_physical_ids_and_topic_wildcards_are_rejected_before_client_creation(self):
        with patch.object(simulator, "make_mqtt_client") as make_client:
            for invalid in ("stm32_01", "stm32_hvnn_test_01", "sim_", "sim_+/data", "sim_#", "sim_a/b"):
                with self.subTest(device_id=invalid), self.assertRaises(ValueError):
                    simulator.VirtualSTM32(invalid, "test.invalid", 1883, "", "", False, 5)
            make_client.assert_not_called()

    def test_invalid_environment_or_cli_id_exits_before_starting(self):
        for args, env in (([], {"SIMULATOR_DEVICE_ID": "stm32_01"}), (["--device-id", "stm32_01"], {})):
            with self.subTest(args=args), contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
                self.run_main(args, {"MQTT_BROKER": "test.invalid", **env})
            self.assertEqual(error.exception.code, 2)

    def test_all_simulator_topics_and_payload_share_the_new_identity(self):
        with patch.object(simulator, "make_mqtt_client"):
            virtual = simulator.VirtualSTM32("sim_stm32_local_01", "test.invalid", 1883, "", "", False, 5)
        for attribute, suffix in (("topic_data", "data"), ("topic_events", "events"), ("topic_status", "status"), ("topic_cmd", "command"), ("topic_cfg", "config")):
            self.assertEqual(getattr(virtual, attribute), f"iot/devices/sim_stm32_local_01/{suffix}")
        self.assertEqual(virtual.device_id, "sim_stm32_local_01")


if __name__ == "__main__":
    unittest.main()
