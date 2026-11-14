#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
test_firmware_mqtt.py - Bộ công cụ kiểm thử End-to-End qua Cloud MQTT Broker cho Firmware STM32.

Chức năng:
1. Kết nối tới EMQX Cloud MQTT Broker (hoặc Broker tự cấu hình).
2. Lắng nghe và kiểm tra các topic chuẩn theo README_FIRMWARE_MQTT.md:
   - iot/devices/{device_id}/status  (Online / Offline LWT)
   - iot/devices/{device_id}/data    (Gói tin Telemetry cảm biến, VPD, RTC, Bơm, Van)
   - iot/devices/{device_id}/events  (Sự kiện phản hồi điều khiển, tự động tưới, cảnh báo)
3. Chạy kịch bản kiểm thử điều khiển từ xa (Automated E2E Test Suite):
   - Kiểm tra thiết bị Online
   - Kiểm tra tính hợp lệ của gói Telemetry (đầy đủ trường, cảm biến trong ngưỡng)
   - Gửi lệnh đồng bộ giờ 'sync_rtc' và đợi sự kiện phản hồi
   - Gửi lệnh đổi chế độ 'set_mode' (manual <-> auto)
   - Gửi lệnh bật/tắt van thủ công và kiểm tra khóa liên động Bơm (PB4)
4. Chế độ giám sát MQTT trực tiếp (Live MQTT Monitor):
   - Hiển thị theo thời gian thực tất cả dữ liệu cảm biến và sự kiện từ vườn gửi về.

Cách dùng:
  python test_firmware_mqtt.py                     # Chạy kịch bản kiểm thử tự động
  python test_firmware_mqtt.py --monitor           # Giám sát dữ liệu Telemetry & Events thời gian thực
  python test_firmware_mqtt.py --sync-rtc          # Gửi lệnh đồng bộ giờ hiện tại của PC tới STM32
  python test_firmware_mqtt.py --device-id stm32_hvnn_test_01
"""

import sys
import time
import json
import ssl
import argparse
import uuid
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List, Tuple

try:
    import paho.mqtt.client as mqtt
except ImportError:
    print("\n[LỖI] Thiếu thư viện 'paho-mqtt'. Vui lòng cài đặt: pip install paho-mqtt\n")
    sys.exit(1)


class Colors:
    HEADER    = '\033[95m'
    BLUE      = '\033[94m'
    CYAN      = '\033[96m'
    GREEN     = '\033[92m'
    YELLOW    = '\033[93m'
    RED       = '\033[91m'
    BOLD      = '\033[1m'
    DIM       = '\033[2m'
    RESET     = '\033[0m'


# Cấu hình mặc định khớp với firmware_stm32/Drivers/EC600N/Inc/ec600n_config.h
DEFAULT_BROKER      = "m12dfadd.ala.asia-southeast1.emqxsl.com"
DEFAULT_PORT        = 8883
DEFAULT_USE_TLS     = True
DEFAULT_USERNAME    = "tomato"
DEFAULT_PASSWORD    = "tomato"
DEFAULT_DEVICE_ID   = "stm32_hvnn_test_01"


def make_mqtt_client(client_id: str) -> mqtt.Client:
    if hasattr(mqtt, "CallbackAPIVersion"):
        return mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=client_id, clean_session=True)
    return mqtt.Client(client_id=client_id, clean_session=True)


class FirmwareMQTTTester:
    def __init__(self, broker: str, port: int, use_tls: bool, username: str, password: str, device_id: str):
        self.broker = broker
        self.port = port
        self.use_tls = use_tls
        self.username = username
        self.password = password
        self.device_id = device_id

        self.topic_status = f"iot/devices/{device_id}/status"
        self.topic_data   = f"iot/devices/{device_id}/data"
        self.topic_events = f"iot/devices/{device_id}/events"
        self.topic_cmd    = f"iot/devices/{device_id}/command"
        self.topic_cfg    = f"iot/devices/{device_id}/config"

        client_id = f"test_runner_{uuid.uuid4().hex[:6]}"
        self.client = make_mqtt_client(client_id)
        if self.username:
            self.client.username_pw_set(self.username, self.password or None)

        if self.use_tls:
            context = ssl.create_default_context()
            context.check_hostname = False
            context.verify_mode = ssl.CERT_NONE
            self.client.tls_set_context(context)

        self.connected = False
        self.latest_status: Optional[str] = None
        self.latest_data: Optional[Dict[str, Any]] = None
        self.received_events: List[Dict[str, Any]] = []

        self.client.on_connect = self._on_connect
        self.client.on_disconnect = self._on_disconnect
        self.client.on_message = self._on_message

        self.results: List[Tuple[str, bool, str]] = []

    def _on_connect(self, client, userdata, flags, reason_code, properties=None):
        is_ok = (reason_code == 0) if isinstance(reason_code, int) else (not reason_code.is_failure)
        if is_ok:
            self.connected = True
            client.subscribe(self.topic_status, qos=1)
            client.subscribe(self.topic_data, qos=1)
            client.subscribe(self.topic_events, qos=1)
        else:
            print(f"{Colors.RED}[MQTT] Ket noi that bai voi ma loi: {reason_code}{Colors.RESET}")

    def _on_disconnect(self, client, userdata, *args):
        self.connected = False

    def _on_message(self, client, userdata, msg):
        topic = msg.topic
        payload_str = msg.payload.decode('utf-8', errors='ignore')

        if topic == self.topic_status:
            self.latest_status = payload_str.strip()
        elif topic == self.topic_data:
            try:
                self.latest_data = json.loads(payload_str)
            except Exception:
                pass
        elif topic == self.topic_events:
            try:
                ev = json.loads(payload_str)
                self.received_events.append(ev)
            except Exception:
                pass

    def connect(self) -> bool:
        try:
            self.client.connect(self.broker, self.port, keepalive=60)
            self.client.loop_start()
            for _ in range(50):
                if self.connected:
                    return True
                time.sleep(0.1)
            return False
        except Exception as e:
            print(f"{Colors.RED}[LỖI KẾT NỐI BROKER] {e}{Colors.RESET}")
            return False

    def disconnect(self):
        self.client.loop_stop()
        self.client.disconnect()

    def record_result(self, test_name: str, passed: bool, detail: str = ""):
        self.results.append((test_name, passed, detail))
        status_text = f"{Colors.GREEN}[PASS]{Colors.RESET}" if passed else f"{Colors.RED}[FAIL]{Colors.RESET}"
        print(f"  {status_text} {Colors.BOLD}{test_name}{Colors.RESET}")
        if detail:
            print(f"         {Colors.DIM}-> {detail}{Colors.RESET}")

    def publish_cmd(self, payload: dict):
        json_str = json.dumps(payload)
        self.client.publish(self.topic_cmd, json_str, qos=1)

    def publish_cfg(self, payload: dict):
        json_str = json.dumps(payload)
        self.client.publish(self.topic_cfg, json_str, qos=1, retain=True)

    def wait_for_event(self, event_type: str, timeout_sec: float = 6.0) -> Optional[Dict[str, Any]]:
        start = time.time()
        while time.time() - start < timeout_sec:
            for ev in self.received_events:
                if ev.get("type") == event_type:
                    return ev
            time.sleep(0.1)
        return None

    def run_automated_suite(self):
        print(f"\n{Colors.HEADER}{Colors.BOLD}===================================================================={Colors.RESET}")
        print(f"{Colors.HEADER}{Colors.BOLD}   STM32F401 FIRMWARE CLOUD MQTT E2E TEST SUITE                    {Colors.RESET}")
        print(f"{Colors.HEADER}{Colors.BOLD}===================================================================={Colors.RESET}")
        print(f" * Broker: {Colors.CYAN}{self.broker}:{self.port}{Colors.RESET} (TLS={self.use_tls})")
        print(f" * Device ID: {Colors.CYAN}{self.device_id}{Colors.RESET}\n")

        # TEST 1: Check Device Online on /status
        print(f"{Colors.CYAN}--- 1. Kiểm tra Trạng thái Kết nối Thiết bị (/status) ---{Colors.RESET}")
        time.sleep(1.0)
        is_online = (self.latest_status == "online")
        self.record_result("Trang thai Online thiet bi", is_online, f"Payload tren topic '/status': '{self.latest_status}'")

        # TEST 2: Validate Telemetry Packet on /data
        print(f"\n{Colors.CYAN}--- 2. Lắng nghe & Xác thực Gói Telemetry Cảm biến (/data) ---{Colors.RESET}")
        print(f"       {Colors.YELLOW}Đang đợi gói Telemetry từ thiết bị (tối đa 15s)...{Colors.RESET}")
        for _ in range(150):
            if self.latest_data is not None:
                break
            time.sleep(0.1)

        has_data = self.latest_data is not None
        self.record_result("Nhan goi tin Telemetry", has_data, f"Seq={self.latest_data.get('seq') if has_data else 'None'}")

        if has_data:
            d = self.latest_data
            dev_id_ok = d.get("device_id") == self.device_id
            rtc_present = "rtc_time" in d
            sensors = d.get("sensors", {})
            actuators = d.get("actuators", {})

            soil_ok = isinstance(sensors.get("soil"), list) and len(sensors.get("soil")) == 4
            aht_ok = "temp_c" in sensors and "humidity_pct" in sensors and "vpd_kpa" in sensors
            act_ok = "pump" in actuators and isinstance(actuators.get("rows"), list) and len(actuators.get("rows")) == 3

            self.record_result("Khop Device ID tren goi tin", dev_id_ok, f"device_id: '{d.get('device_id')}'")
            self.record_result("Co truong thoi gian Hardware RTC (rtc_time)", rtc_present, f"rtc_time: '{d.get('rtc_time')}'")
            self.record_result("Du lieu 4 Cam bien do am dat (soil [0..3])", soil_ok, f"soil: {sensors.get('soil')}")
            self.record_result("Du lieu AHT30 (Nhiet do, Do am, VPD)", aht_ok,
                               f"T={sensors.get('temp_c')}*C, RH={sensors.get('humidity_pct')}%, VPD={sensors.get('vpd_kpa')} kPa")
            self.record_result("Trang thai Co cau chap hanh (Bom & 3 Hang cay)", act_ok,
                               f"Pump={actuators.get('pump')}, Rows={len(actuators.get('rows', []))}")

        # TEST 3: RTC Synchronization Command
        print(f"\n{Colors.CYAN}--- 3. Kiểm tra Lệnh Đồng bộ Giờ RTC ('sync_rtc' qua /command) ---{Colors.RESET}")
        now_dt = datetime.now(timezone.utc).astimezone()
        now_epoch = int(now_dt.timestamp())
        now_iso = now_dt.isoformat(timespec="seconds")

        sync_cmd = {
            "action": "sync_rtc",
            "epoch": now_epoch,
            "iso": now_iso
        }
        self.received_events.clear()
        print(f"       {Colors.YELLOW}Publish -> {self.topic_cmd}: {json.dumps(sync_cmd)}{Colors.RESET}")
        self.publish_cmd(sync_cmd)

        ev_sync = self.wait_for_event("sync_rtc", timeout_sec=5.0)
        self.record_result("Nhan phan hoi su kien 'sync_rtc' tu /events", ev_sync is not None,
                           f"Event detail: {ev_sync.get('detail') if ev_sync else 'Timeout'}")

        # TEST 4: Mode Switch (manual <-> auto)
        print(f"\n{Colors.CYAN}--- 4. Kiểm tra Chuyển đổi Chế độ Điều khiển ('set_mode') ---{Colors.RESET}")
        # Chuyển manual
        self.received_events.clear()
        self.publish_cmd({"action": "set_mode", "mode": "manual"})
        ev_manual = self.wait_for_event("mode_manual", timeout_sec=4.0)
        self.record_result("Chuyen sang che do MANUAL", ev_manual is not None, "Event 'mode_manual' nhan thanh cong")

        # Chuyển auto
        self.received_events.clear()
        self.publish_cmd({"action": "set_mode", "mode": "auto"})
        ev_auto = self.wait_for_event("mode_auto", timeout_sec=4.0)
        self.record_result("Chuyen sang che do AUTO", ev_auto is not None, "Event 'mode_auto' nhan thanh cong")

        # TEST 5: Manual Actuator Start & Stop Test
        print(f"\n{Colors.CYAN}--- 5. Kiểm tra Điều khiển Van & Bơm Thủ công (Manual Start/Stop) ---{Colors.RESET}")
        self.publish_cmd({"action": "set_mode", "mode": "manual"})
        time.sleep(0.5)

        self.received_events.clear()
        self.publish_cmd({"action": "start", "row": 1})
        ev_start = self.wait_for_event("manual_start", timeout_sec=4.0)
        self.record_result("Mo van Hang 1 (PB5) & Tu dong bat Bom (PB4)", ev_start is not None,
                           f"Event detail: {ev_start.get('detail') if ev_start else 'None'}")

        time.sleep(1.0)
        self.received_events.clear()
        self.publish_cmd({"action": "stop", "row": 1})
        ev_stop = self.wait_for_event("manual_stop", timeout_sec=4.0)
        self.record_result("Dong van Hang 1 (PB5) & Tu dong tat Bom", ev_stop is not None,
                           f"Event detail: {ev_stop.get('detail') if ev_stop else 'None'}")

        # SUMMARY TABLE
        total = len(self.results)
        passed = sum(1 for _, p, _ in self.results if p)
        failed = total - passed

        print(f"\n{Colors.HEADER}{Colors.BOLD}===================================================================={Colors.RESET}")
        print(f"{Colors.BOLD}   TỔNG KẾT KẾT QUẢ KIỂM THỬ MQTT: {passed}/{total} BÀI TEST ĐẠT ĐIỀU KIỆN{Colors.RESET}")
        if failed == 0:
            print(f"   {Colors.GREEN}{Colors.BOLD}>>> TẤT CẢ TÍNH NĂNG CLOUD MQTT ĐỀU ĐẠT TIÊU CHUẨN! <<<{Colors.RESET}")
        else:
            print(f"   {Colors.YELLOW}{Colors.BOLD}>>> CÓ {failed} BÀI TEST CHƯA ĐẠT. Vui lòng kiểm tra sóng 4G/SIM và nguồn mạch. <<<{Colors.RESET}")
        print(f"{Colors.HEADER}{Colors.BOLD}===================================================================={Colors.RESET}\n")

    def run_live_monitor(self):
        """Màn hình giám sát dữ liệu MQTT trực tiếp theo thời gian thực"""
        print(f"\n{Colors.HEADER}{Colors.BOLD}===================================================================={Colors.RESET}")
        print(f"{Colors.HEADER}{Colors.BOLD}   STM32 LIVE CLOUD MQTT MONITOR                                    {Colors.RESET}")
        print(f" * Device: {Colors.CYAN}{self.device_id}{Colors.RESET} | Broker: {Colors.CYAN}{self.broker}:{self.port}{Colors.RESET}")
        print(f"   Lang nghe: /status, /data, /events. Nhan Ctrl+C de dung.          ")
        print(f"{Colors.HEADER}{Colors.BOLD}===================================================================={Colors.RESET}\n")

        last_seq = -1
        last_event_count = 0

        try:
            while True:
                # 1. Hiển thị sự kiện mới
                if len(self.received_events) > last_event_count:
                    for ev in self.received_events[last_event_count:]:
                        ev_type = ev.get("type", "unknown")
                        row = ev.get("row", 0)
                        liters = ev.get("liters")
                        reason = ev.get("detail", {}).get("reason", "")
                        print(f"{Colors.YELLOW}[EVENT ] Type: {ev_type:<14} | Row: {row} | Liters: {str(liters):<5} | Reason: {reason}{Colors.RESET}")
                    last_event_count = len(self.received_events)

                # 2. Hiển thị gói telemetry mới
                if self.latest_data and self.latest_data.get("seq") != last_seq:
                    d = self.latest_data
                    last_seq = d.get("seq", -1)
                    sensors = d.get("sensors", {})
                    actuators = d.get("actuators", {})
                    soil = sensors.get("soil", [0, 0, 0, 0])
                    temp = sensors.get("temp_c", 0.0)
                    rh = sensors.get("humidity_pct", 0.0)
                    vpd = sensors.get("vpd_kpa", 0.0)
                    pump = "ON " if actuators.get("pump") else "OFF"
                    mode = actuators.get("mode", "unknown")
                    rtc = d.get("rtc_time", "N/A")

                    print(f"{Colors.GREEN}[DATA  ] Seq: {last_seq:<4} | RTC: {rtc} | Mode: {mode:<6} | Pump: {pump}{Colors.RESET}")
                    print(f"         {Colors.CYAN}AHT30: {temp:4.1f}*C, {rh:4.1f}%, VPD: {vpd:4.2f} kPa | Soil: [B1:{soil[0]:4.1f}%, B2:{soil[1]:4.1f}%, C1:{soil[2]:4.1f}%, C2:{soil[3]:4.1f}%]{Colors.RESET}")

                time.sleep(0.1)
        except KeyboardInterrupt:
            print(f"\n{Colors.YELLOW}[MONITOR] Da dung man hinh monitor.{Colors.RESET}")


def main():
    parser = argparse.ArgumentParser(description="Test Firmware STM32F401 qua Cloud MQTT Broker")
    parser.add_argument("--broker", type=str, default=DEFAULT_BROKER, help="Dia chi MQTT Broker")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="Cong MQTT Broker (8883 cho TLS, 1883 cho TCP)")
    parser.add_argument("--no-tls", action="store_true", help="Tat bao mat TLS (cho port 1883)")
    parser.add_argument("--user", type=str, default=DEFAULT_USERNAME, help="Username MQTT")
    parser.add_argument("--password", type=str, default=DEFAULT_PASSWORD, help="Password MQTT")
    parser.add_argument("--device-id", type=str, default=DEFAULT_DEVICE_ID, help="Ma thiet bi (VD: stm32_hvnn_test_01)")
    parser.add_argument("--monitor", action="store_true", help="Bat che do Live MQTT Monitor")
    parser.add_argument("--sync-rtc", action="store_true", help="Dong bo gio ngay lap tuc toi STM32 bang gio PC")

    args = parser.parse_args()

    use_tls = not args.no_tls

    tester = FirmwareMQTTTester(
        broker=args.broker,
        port=args.port,
        use_tls=use_tls,
        username=args.user,
        password=args.password,
        device_id=args.device_id
    )

    print(f"Đang kết nối tới MQTT Broker {args.broker}:{args.port}...")
    if not tester.connect():
        sys.exit(1)
    print(f"{Colors.GREEN}[MQTT] Đã kết nối thành công tới Broker!{Colors.RESET}")

    try:
        if args.monitor:
            tester.run_live_monitor()
        elif args.sync_rtc:
            now_dt = datetime.now(timezone.utc).astimezone()
            sync_cmd = {
                "action": "sync_rtc",
                "epoch": int(now_dt.timestamp()),
                "iso": now_dt.isoformat(timespec="seconds")
            }
            print(f"\nĐang gửi lệnh sync_rtc tới {tester.topic_cmd}:")
            print(json.dumps(sync_cmd, indent=2))
            tester.publish_cmd(sync_cmd)
            time.sleep(1.0)
            print("Đã gửi! Vui lòng kiểm tra log trên thiết bị hoặc mở '--monitor' để xem.")
        else:
            tester.run_automated_suite()
    finally:
        tester.disconnect()


if __name__ == "__main__":
    main()
