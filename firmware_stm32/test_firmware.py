#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
test_firmware.py - Trình điều phối kiểm thử tập trung (Unified Test Runner) cho Firmware STM32.

Cung cấp giao diện dòng lệnh duy nhất để chạy tất cả các bài test:
  python test_firmware.py unit          # 1. Chạy test logic offline (không cần cắm mạch)
  python test_firmware.py serial        # 2. Chạy test tự động qua cổng USB CDC Virtual COM
  python test_firmware.py mqtt          # 3. Chạy test End-to-End qua mạng 4G & MQTT Broker
  python test_firmware.py monitor       # 4. Bật màn hình Serial Terminal tương tác
  python test_firmware.py mqtt-monitor  # 5. Bật màn hình giám sát Telemetry/Events MQTT
  python test_firmware.py sync-rtc      # 6. Đồng bộ tức thì giờ PC sang STM32 qua MQTT
"""

import sys
import subprocess
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


def print_banner():
    print("""
====================================================================
      BỘ CÔNG CỤ TEST FIRMWARE STM32F401 + EC600N 4G LTE
====================================================================
  1. python test_firmware.py unit          -> Test logic offline
  2. python test_firmware.py serial        -> Test phan cung qua USB CDC
  3. python test_firmware.py mqtt          -> Test qua mang 4G LTE & MQTT
  4. python test_firmware.py monitor       -> Man hinh USB Serial Monitor
  5. python test_firmware.py mqtt-monitor  -> Man hinh giam sat MQTT
  6. python test_firmware.py sync-rtc      -> Dong bo gio PC toi STM32
====================================================================
""")


def main():
    if len(sys.argv) < 2 or sys.argv[1] in ["-h", "--help", "help"]:
        print_banner()
        sys.exit(0)

    mode = sys.argv[1].lower()
    extra_args = sys.argv[2:]

    if mode == "unit":
        script = BASE_DIR / "test_firmware_unit.py"
        cmd = [sys.executable, str(script)] + extra_args
        sys.exit(subprocess.call(cmd))

    elif mode == "serial":
        script = BASE_DIR / "test_firmware_serial.py"
        cmd = [sys.executable, str(script)] + extra_args
        sys.exit(subprocess.call(cmd))

    elif mode == "monitor":
        script = BASE_DIR / "test_firmware_serial.py"
        cmd = [sys.executable, str(script), "--monitor"] + extra_args
        sys.exit(subprocess.call(cmd))

    elif mode == "mqtt":
        script = BASE_DIR / "test_firmware_mqtt.py"
        cmd = [sys.executable, str(script)] + extra_args
        sys.exit(subprocess.call(cmd))

    elif mode == "mqtt-monitor":
        script = BASE_DIR / "test_firmware_mqtt.py"
        cmd = [sys.executable, str(script), "--monitor"] + extra_args
        sys.exit(subprocess.call(cmd))

    elif mode == "sync-rtc":
        script = BASE_DIR / "test_firmware_mqtt.py"
        cmd = [sys.executable, str(script), "--sync-rtc"] + extra_args
        sys.exit(subprocess.call(cmd))

    elif mode == "all":
        print("\n>>> BƯỚC 1: CHẠY UNIT TEST OFFLINE <<<")
        ret_unit = subprocess.call([sys.executable, str(BASE_DIR / "test_firmware_unit.py")])

        print("\n>>> BƯỚC 2: CHẠY KIỂM THỬ PHẦN CỨNG USB SERIAL <<<")
        ret_serial = subprocess.call([sys.executable, str(BASE_DIR / "test_firmware_serial.py")] + extra_args)

        print("\n>>> BƯỚC 3: CHẠY KIỂM THỬ QUA MQTT BROKER <<<")
        ret_mqtt = subprocess.call([sys.executable, str(BASE_DIR / "test_firmware_mqtt.py")] + extra_args)

        sys.exit(ret_unit or ret_serial or ret_mqtt)

    else:
        print(f"[LỖI] Không nhận dạng được chế độ '{mode}'.")
        print_banner()
        sys.exit(1)


if __name__ == "__main__":
    main()
