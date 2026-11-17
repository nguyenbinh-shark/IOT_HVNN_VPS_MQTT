"""
Thiết bị ảo giả lập mạch STM32 + Module 4G giao tiếp MQTT.
Dùng để test end-to-end luồng: STM32 ảo -> MQTT Broker -> Backend -> WebSocket -> Webapp.

Cách chạy (trong thư mục backend/):
  .\.venv\Scripts\python.exe simulate_stm32.py
Hoặc truyền broker test trực tiếp:
  .\.venv\Scripts\python.exe simulate_stm32.py --broker broker.hivemq.com --port 1883 --no-tls

Mã thiết bị mô phỏng mặc định: sim_stm32_local_01.
Chỉ đọc SIMULATOR_DEVICE_ID hoặc --device-id; không dùng DEFAULT_DEVICE_ID của trạm thật.
Mã sim phải bắt đầu bằng sim_ để tránh dùng nhầm topic của thiết bị thật.
"""

import argparse
import json
import math
import os
import re
import ssl
import sys
import threading
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

import paho.mqtt.client as mqtt
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

DEFAULT_SIMULATOR_DEVICE_ID = "sim_stm32_local_01"


def validate_simulator_device_id(value: str) -> str:
    value = value.strip()
    if not re.fullmatch(r"sim_[A-Za-z0-9_-]{1,64}", value):
        raise ValueError("ID mo phong phai bat dau bang sim_ va chi chua chu, so, _ hoac -. Khong dung ID cua tram that.")
    return value


def make_mqtt_client(client_id: str) -> mqtt.Client:
    if hasattr(mqtt, "CallbackAPIVersion"):
        return mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=client_id, clean_session=True)
    return mqtt.Client(client_id=client_id, clean_session=True)


def calc_vpd_kpa(temp_c: float, rh_pct: float) -> float:
    es = 0.6108 * math.exp((17.27 * temp_c) / (temp_c + 237.3))
    ea = es * (rh_pct / 100.0)
    return round(max(0.0, es - ea), 2)


class VirtualSTM32:
    def __init__(self, device_id: str, broker: str, port: int, username: str, password: str, use_tls: bool, interval: float):
        device_id = validate_simulator_device_id(device_id)
        self.device_id = device_id
        self.broker = broker
        self.port = port
        self.username = username
        self.password = password
        self.use_tls = use_tls
        self.interval = interval

        self.topic_data = f"iot/devices/{device_id}/data"
        self.topic_events = f"iot/devices/{device_id}/events"
        self.topic_status = f"iot/devices/{device_id}/status"
        self.topic_cmd = f"iot/devices/{device_id}/command"
        self.topic_cfg = f"iot/devices/{device_id}/config"

        self.lock = threading.Lock()
        self.connected = False
        self.running = True
        self.seq = 1

        # Trạng thái giả lập phần cứng 3 hàng (A=1, B=2, C=3)
        self.control_mode = "manual"  # "auto" | "manual"
        self.tank_ok = True
        self.pump_on = False
        self.blocked_row2 = False
        self.rssi_dbm = -67
        self.temp_c = 29.8
        self.rh_pct = 68.0
        self.soil_pct = [41.5, 43.0, 44.5, 46.0]  # [B-1, B-3, C-1, C-3]
        self.rows = [
            {"id": 1, "valve": False, "daily_l": 1.20, "flow_lpm": 0.0, "mode": "idle"},
            {"id": 2, "valve": False, "daily_l": 0.95, "flow_lpm": 0.0, "mode": "idle"},
            {"id": 3, "valve": False, "daily_l": 1.10, "flow_lpm": 0.0, "mode": "idle"},
        ]
        self.config: dict = {}

        client_id = f"sim_{device_id}_{uuid.uuid4().hex[:6]}"
        self.client = make_mqtt_client(client_id)
        if self.username:
            self.client.username_pw_set(self.username, self.password or None)
        self.client.will_set(self.topic_status, payload="offline", qos=1, retain=True)
        self.client.on_connect = self.on_connect
        self.client.on_disconnect = self.on_disconnect
        self.client.on_message = self.on_message

    def now_iso(self) -> str:
        return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")

    def on_connect(self, client, userdata, flags, reason_code, properties=None):
        is_ok = (reason_code == 0) if isinstance(reason_code, int) else (not reason_code.is_failure)
        if is_ok:
            self.connected = True
            print(f"\n[MQTT] Da ket noi Broker {self.broker}:{self.port} (TLS={self.use_tls})", flush=True)
            client.subscribe(self.topic_cmd, qos=1)
            client.subscribe(self.topic_cfg, qos=1)
            client.publish(self.topic_status, payload="online", qos=1, retain=True)
            print(f"[MQTT] Subscribe: {self.topic_cmd} & {self.topic_cfg}", flush=True)
            self.publish_telemetry()
        else:
            print(f"\n[MQTT] Ket noi that bai, ma loi={reason_code}", flush=True)

    def on_disconnect(self, client, userdata, disconnect_flags=None, reason_code=None, properties=None):
        self.connected = False
        if self.running:
            print(f"\n[MQTT] Mat ket noi (rc={reason_code}), dang tu ket noi lai...", flush=True)

    def on_message(self, client, userdata, msg):
        topic = msg.topic
        raw = msg.payload.decode("utf-8", errors="replace")
        print(f"\n[NHAN TU SERVER] {topic} -> {raw}")
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            print("[LOI] Payload khong phai JSON hop le")
            return

        if topic == self.topic_cmd:
            self.handle_command(payload)
        elif topic == self.topic_cfg:
            with self.lock:
                self.config = payload
            print("[CONFIG] Da cap nhat thong so moi vao bo nho gia lap STM32!")

    def handle_command(self, cmd: dict):
        action = str(cmd.get("action", "")).lower()
        row = cmd.get("row")

        with self.lock:
            if action == "start" and row in (1, 2, 3):
                if not self.tank_ok:
                    print("[AN TOAN] Bon dang can -> Tu choi mo van!")
                    self._emit_event("tank_empty", 0, None)
                    return
                r = self.rows[row - 1]
                r["valve"] = True
                r["mode"] = "manual"
                # Chi mo van, khong tu bat bom (nguoi dung mo van truoc roi bam bat bom sau)
                r["flow_lpm"] = 1.8 if (self.pump_on and not (row == 2 and self.blocked_row2)) else 0.0
                self._emit_event("manual_start", row, None)

            elif action == "stop" and row in (1, 2, 3):
                r = self.rows[row - 1]
                r["valve"] = False
                r["flow_lpm"] = 0.0
                r["mode"] = "idle"
                # Neu dong not van cuoi cung thi tat bom de chong nen ap duong ong
                if not any(item["valve"] for item in self.rows):
                    self.pump_on = False
                self._emit_event("manual_stop", row, None)

            elif action == "pump_on":
                if not self.tank_ok:
                    print("[AN TOAN] Bon dang can -> Tu choi bat bom!", flush=True)
                    return
                if not any(item["valve"] for item in self.rows):
                    print("[AN TOAN] Ca 3 van dang dong -> Tu choi bat bom (hay mo it nhat 1 van truoc)!", flush=True)
                    return
                self.pump_on = True
                for idx, item in enumerate(self.rows):
                    item["flow_lpm"] = 1.8 if (item["valve"] and not (idx == 1 and self.blocked_row2)) else 0.0
                self._emit_event("pump_on", 0, None)

            elif action == "pump_off":
                self.pump_on = False
                for item in self.rows:
                    item["flow_lpm"] = 0.0
                self._emit_event("pump_off", 0, None)

            elif action == "estop":
                self.pump_on = False
                self.control_mode = "manual"
                for item in self.rows:
                    item["valve"] = False
                    item["flow_lpm"] = 0.0
                    item["mode"] = "idle"
                self._emit_event("manual_stop", 0, None, {"reason": "Dung khan cap E-STOP"})

            elif action == "set_mode":
                next_mode = str(cmd.get("mode", "")).lower()
                if next_mode in ("auto", "manual"):
                    self.control_mode = next_mode
                    if next_mode == "manual":
                        self.pump_on = False
                        for item in self.rows:
                            if item.get("mode") == "auto":
                                item["valve"] = False
                                item["flow_lpm"] = 0.0
                                item["mode"] = "idle"
                        self._emit_event("mode_manual", 0, None)
                    else:
                        self._emit_event("mode_auto", 0, None)
                        if self.tank_ok:
                            self._evaluate_auto_locked()

            elif action == "clear_fault":
                self.blocked_row2 = False
                for item in self.rows:
                    if item.get("mode") == "fault_locked":
                        item["mode"] = "idle"
                self._emit_event("fault_cleared", 0, None)

            elif action == "sync_rtc":
                print(f"[RTC] Da dong bo dong ho DS3231 theo gio he thong: {datetime.now().strftime('%H:%M:%S')}", flush=True)

            elif action == "reset_water":
                target_r = cmd.get("row")
                if isinstance(target_r, int) and 1 <= target_r <= 3:
                    self.rows[target_r - 1]["daily_l"] = 0.0
                else:
                    for r in self.rows:
                        r["daily_l"] = 0.0
                self._emit_event("reset_water", target_r or 0, 0.0, {"reason": "Dat lai the tich nuoc (Reset ve 0 L)"})

        self.publish_telemetry()

    def _evaluate_auto_locked(self):
        lows = self.config.get("low") if isinstance(self.config.get("low"), list) else [35, 38]
        highs = self.config.get("high") if isinstance(self.config.get("high"), list) else [55, 58]
        vpd_hot = float(self.config.get("vpdHot", 1.5))
        vpd_boost = float(self.config.get("vpdThresholdBoost", 8))

        # Hang B: do am dat TB S1 & S2
        r2 = self.rows[1]
        if r2.get("mode") != "fault_locked" and not self.blocked_row2:
            avg_b = (self.soil_pct[0] + self.soil_pct[1]) / 2.0
            if not r2["valve"] and r2.get("mode") != "soaking" and avg_b < float(lows[0]):
                r2["valve"] = True
                r2["mode"] = "auto"
                self._emit_event("auto_start", 2, None, {"reason": f"AUTO Hang B: am TB {avg_b:.1f}% < {lows[0]}%"})
            elif r2["valve"] and avg_b >= float(highs[0]):
                r2["valve"] = False
                r2["flow_lpm"] = 0.0
                r2["mode"] = "soaking"
                self._emit_event("soil_high", 2, round(r2["daily_l"], 2), {"reason": f"Dat dat nguong {highs[0]}%"})

        # Hang C: do am dat TB S3 & S4 + bu VPD SHT31
        r3 = self.rows[2]
        if r3.get("mode") != "fault_locked":
            avg_c = (self.soil_pct[2] + self.soil_pct[3]) / 2.0
            vpd = calc_vpd_kpa(self.temp_c, self.rh_pct)
            boost = vpd_boost if vpd >= vpd_hot else 0.0
            if not r3["valve"] and r3.get("mode") != "soaking" and avg_c < float(lows[1]) + boost:
                r3["valve"] = True
                r3["mode"] = "auto"
                self._emit_event("auto_start", 3, None, {"reason": f"AUTO Hang C (VPD {vpd:.2f}): am TB {avg_c:.1f}%"})
            elif r3["valve"] and avg_c >= float(highs[1]) + boost:
                r3["valve"] = False
                r3["flow_lpm"] = 0.0
                r3["mode"] = "soaking"
                self._emit_event("soil_high", 3, round(r3["daily_l"], 2), {"reason": f"Dat dat nguong {float(highs[1]) + boost:.0f}%"})

        # Che do AUTO tu dong bat/tat bom dong bo theo van
        self.pump_on = any(item["valve"] for item in self.rows)
        for idx, item in enumerate(self.rows):
            item["flow_lpm"] = 1.8 if (item["valve"] and self.pump_on and not (idx == 1 and self.blocked_row2)) else 0.0

    def _emit_event(self, ev_type: str, row: int, liters: float | None, detail: dict | None = None):
        if not self.connected:
            return
        body = {
            "device_id": self.device_id,
            "recorded_at": self.now_iso(),
            "row": row,
            "type": ev_type,
            "liters": liters,
        }
        if detail is not None:
            body["detail"] = detail
        self.client.publish(self.topic_events, json.dumps(body, ensure_ascii=False), qos=1)
        print(f"[EVENT ->] {ev_type} (row={row})")

    def step_physics(self):
        with self.lock:
            if not self.tank_ok:
                self.pump_on = False
                for r in self.rows:
                    r["valve"] = False
                    r["flow_lpm"] = 0.0
                return

            if self.control_mode == "auto":
                self._evaluate_auto_locked()

            if not any(r["valve"] for r in self.rows):
                self.pump_on = False
                for r in self.rows:
                    r["flow_lpm"] = 0.0
                return

            for idx, r in enumerate(self.rows):
                if r["valve"] and self.pump_on:
                    if idx == 1 and self.blocked_row2:
                        r["flow_lpm"] = 0.0
                        continue
                    r["flow_lpm"] = 1.8
                    added = round((1.8 / 60.0) * self.interval, 2)
                    r["daily_l"] = round(r["daily_l"] + max(0.05, added), 2)
                    if idx == 1:
                        self.soil_pct[0] = round(min(85.0, self.soil_pct[0] + 1.8), 1)
                        self.soil_pct[1] = round(min(85.0, self.soil_pct[1] + 1.6), 1)
                    elif idx == 2:
                        self.soil_pct[2] = round(min(85.0, self.soil_pct[2] + 1.8), 1)
                        self.soil_pct[3] = round(min(85.0, self.soil_pct[3] + 1.6), 1)
                else:
                    r["flow_lpm"] = 0.0

            if self.control_mode == "auto":
                self._evaluate_auto_locked()

    def publish_telemetry(self):
        if not self.connected:
            return
        with self.lock:
            self.seq += 1
            self.rssi_dbm = (-71, -68, -66, -65)[self.seq % 4]
            payload = {
                "device_id": self.device_id,
                "seq": self.seq,
                "recorded_at": self.now_iso(),
                "soil_pct": list(self.soil_pct),
                "temp_c": self.temp_c,
                "rh_pct": self.rh_pct,
                "vpd_kpa": calc_vpd_kpa(self.temp_c, self.rh_pct),
                "rows": [dict(r) for r in self.rows],
                "tank_ok": self.tank_ok,
                "pump_on": self.pump_on,
                "control_mode": self.control_mode,
                "rssi_dbm": self.rssi_dbm,
                "rtc_time": datetime.now().strftime("%H:%M:%S"),
            }
        self.client.publish(self.topic_data, json.dumps(payload, ensure_ascii=False), qos=1)
        print(
            f"[DATA #{payload['seq']}] Mode={payload['control_mode'].upper()} | Bom={'ON' if payload['pump_on'] else 'OFF'} | "
            f"Bon={'OK' if payload['tank_ok'] else 'CAN'} | "
            f"A={payload['rows'][0]['daily_l']}L B={payload['rows'][1]['daily_l']}L C={payload['rows'][2]['daily_l']}L",
            flush=True,
        )

    def start(self):
        if self.use_tls:
            self.client.tls_set(tls_version=ssl.PROTOCOL_TLS_CLIENT)
        print(f"[INIT] Dang ket noi STM32 ao '{self.device_id}' toi {self.broker}:{self.port}...")
        self.client.connect(self.broker, self.port, keepalive=60)
        self.client.loop_start()

        def telemetry_loop():
            while self.running:
                time.sleep(self.interval)
                if self.running and self.connected:
                    self.step_physics()
                    self.publish_telemetry()

        t = threading.Thread(target=telemetry_loop, daemon=True)
        t.start()

        print("\n=== LENH TEST NHANH TRONG TERMINAL ===")
        print("  auto/manual : Chuyen che do AUTO <-> THU CONG")
        print("  dry         : Ha do am dat thap (de test AUTO tu mo van & bom)")
        print("  1 / 2 / 3   : Mo/dong van Hang A / B / C (khong tu bat bom)")
        print("  pump        : Bat/tat bom 12V (chi bat khi >= 1 van dang mo)")
        print("  tank      : Gia lap Bon Can <-> Bon Day")
        print("  block     : Gia lap tac ong Hang B (ERROR_NO_FLOW)")
        print("  leak      : Gia lap ro ri van Hang A (ERROR_VALVE_LEAK)")
        print("  max       : Gia lap qua thoi gian mo van Hang C (max_time)")
        print("  sensor    : Gia lap loi cam bien dat/SHT31 (sensor_fault)")
        print("  soak      : Gia lap trang thai nghi tham Hang B (soaking)")
        print("  hot       : Doi thoi tiet nong kho (35.5C, 46% RH)")
        print("  send      : Gui ngay 1 goi telemetry")
        print("  q         : Ngat ket noi (offline) va thoat\n")

        try:
            while self.running:
                cmd = input().strip().lower()
                if cmd in ("1", "2", "3"):
                    idx = int(cmd) - 1
                    with self.lock:
                        if not self.tank_ok:
                            print("[!] Bon dang can, khong mo duoc van!")
                            continue
                        new_state = not self.rows[idx]["valve"]
                        self.rows[idx]["valve"] = new_state
                        self.rows[idx]["mode"] = "manual" if new_state else "idle"
                        if not any(r["valve"] for r in self.rows):
                            self.pump_on = False
                        self.rows[idx]["flow_lpm"] = (
                            1.8 if (new_state and self.pump_on and not (idx == 1 and self.blocked_row2)) else 0.0
                        )
                    self.publish_telemetry()
                elif cmd == "pump":
                    with self.lock:
                        if self.pump_on:
                            self.pump_on = False
                            for r in self.rows:
                                r["flow_lpm"] = 0.0
                        else:
                            if not self.tank_ok or not any(r["valve"] for r in self.rows):
                                print("[!] Can it nhat 1 van dang mo & bon OK moi bat duoc bom!")
                                continue
                            self.pump_on = True
                            for i, r in enumerate(self.rows):
                                r["flow_lpm"] = 1.8 if (r["valve"] and not (i == 1 and self.blocked_row2)) else 0.0
                    self.publish_telemetry()
                elif cmd == "tank":
                    with self.lock:
                        self.tank_ok = not self.tank_ok
                        if not self.tank_ok:
                            self.pump_on = False
                            for r in self.rows:
                                r["valve"] = False
                                r["flow_lpm"] = 0.0
                            self._emit_event("tank_empty", 0, None)
                    self.publish_telemetry()
                elif cmd == "block":
                    with self.lock:
                        self.blocked_row2 = True
                        self.rows[1]["valve"] = True
                        self.rows[1]["flow_lpm"] = 0.0
                        self.rows[1]["mode"] = "fault_locked"
                        self.pump_on = True
                        self._emit_event("ERROR_NO_FLOW", 2, 0.0, {"reason": "Van B mo nhung YF-S201 = 0 L/phut"})
                    self.publish_telemetry()
                elif cmd == "leak":
                    self._emit_event("ERROR_VALVE_LEAK", 1, 0.25, {"reason": "Van A dang dong nhung YF-S201 van dem xung"})
                elif cmd == "max":
                    with self.lock:
                        self.rows[2]["valve"] = False
                        self.rows[2]["flow_lpm"] = 0.0
                        self.rows[2]["mode"] = "fault_locked"
                        self.pump_on = any(r["valve"] for r in self.rows)
                        self._emit_event("max_time", 3, 2.0, {"reason": "Vuot thoi gian mo toi da hang C"})
                    self.publish_telemetry()
                elif cmd == "sensor":
                    self._emit_event(
                        "sensor_fault",
                        2,
                        None,
                        {"sensor": "s1", "reason": "S1 (Chau B-1) doc ADC cham nguong 0/4095 - nghi dut day"},
                    )
                elif cmd == "soak":
                    with self.lock:
                        self.rows[1]["valve"] = False
                        self.rows[1]["flow_lpm"] = 0.0
                        self.rows[1]["mode"] = "soaking" if self.rows[1].get("mode") != "soaking" else "idle"
                        self.pump_on = self.pump_on and any(r["valve"] for r in self.rows)
                    self.publish_telemetry()
                elif cmd == "hot":
                    with self.lock:
                        self.temp_c = 35.5
                        self.rh_pct = 46.0
                    self.publish_telemetry()
                elif cmd in ("auto", "manual"):
                    self.handle_command({"action": "set_mode", "mode": cmd})
                elif cmd == "dry":
                    with self.lock:
                        self.soil_pct = [29.0, 30.5, 31.0, 32.0]
                        for r in self.rows:
                            if r.get("mode") == "soaking":
                                r["mode"] = "idle"
                        if self.control_mode == "auto" and self.tank_ok:
                            self._evaluate_auto_locked()
                    self.publish_telemetry()
                elif cmd == "send":
                    self.publish_telemetry()
                elif cmd == "q":
                    break
        except (KeyboardInterrupt, EOFError):
            pass
        finally:
            self.running = False
            if self.connected:
                self.client.publish(self.topic_status, payload="offline", qos=1, retain=True)
                time.sleep(0.3)
            self.client.loop_stop()
            self.client.disconnect()
            print("\n[EXIT] Da ngat ket noi STM32 ao.")


def main():
    parser = argparse.ArgumentParser(description="Thiet bi ao gia lap STM32 + 4G MQTT")
    parser.add_argument(
        "--device-id",
        type=validate_simulator_device_id,
        default=os.getenv("SIMULATOR_DEVICE_ID", DEFAULT_SIMULATOR_DEVICE_ID),
        help="ID rieng cua sim, bat dau bang sim_ (mac dinh: SIMULATOR_DEVICE_ID hoac sim_stm32_local_01)",
    )
    parser.add_argument("--broker", default=os.getenv("MQTT_BROKER", "").strip())
    parser.add_argument("--port", type=int, default=int(os.getenv("MQTT_PORT", "1883")))
    parser.add_argument("--username", default=os.getenv("MQTT_USERNAME", "").strip())
    parser.add_argument("--password", default=os.getenv("MQTT_PASSWORD", "").strip())
    parser.add_argument("--no-tls", action="store_true", help="Tat TLS (dung port 1883 TCP thuong)")
    parser.add_argument("--tls", action="store_true", help="Bat TLS (dung port 8883)")
    parser.add_argument("--interval", type=float, default=5.0, help="Chu ky gui telemetry (giay)")
    args = parser.parse_args()

    if not args.broker or "your-cluster" in args.broker:
        print("[!] Chua co MQTT_BROKER hop le trong .env.")
        print("    Hay dien MQTT_BROKER vao backend/.env, hoac truyen tham so --broker <host> --port 1883 --no-tls")
        sys.exit(1)

    tls_env = os.getenv("MQTT_USE_TLS", "").strip().lower()
    use_tls = True if args.tls else (False if args.no_tls else ((tls_env == "true") or (tls_env == "" and args.port == 8883)))

    sim = VirtualSTM32(
        device_id=args.device_id,
        broker=args.broker,
        port=args.port,
        username=args.username,
        password=args.password,
        use_tls=use_tls,
        interval=args.interval,
    )
    sim.start()


if __name__ == "__main__":
    main()
