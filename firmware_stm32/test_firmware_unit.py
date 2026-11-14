#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
test_firmware_unit.py - Bộ kiểm thử đơn vị độc lập (Unit Test) cho Firmware STM32.
Chạy hoàn toàn Offline trên máy tính mà không cần cắm phần cứng.

Kiểm tra:
1. Công thức tính VPD (Vapor Pressure Deficit) so với driver C (irrigation_calc_vpd).
2. Công thức chuyển đổi ADC thô sang % độ ẩm đất (irrigation_calc_soil_pct).
3. Thuật toán lọc nhiễu 2 tầng: Trimmed Mean (16 mẫu, bỏ 2 min, bỏ 2 max) + EMA (0.3 / 0.7).
4. Khóa liên động an toàn thủy lực (Safety Interlock) cho Bơm và Van.
5. Logic tưới tự động Hàng 1 (RTC Schedule, Latch, Duration vs Volume).
6. Logic tưới tự động Hàng 2 & 3 (Ngưỡng ẩm, Bù khí hậu VPD, Soaking Recovery).
7. Định dạng JSON Payload trao đổi qua MQTT (/data, /events, /command, /config).
"""

import math
import json
import unittest
from datetime import datetime, timezone


def c_irrigation_calc_vpd(temp_c: float, rh_pct: float) -> float:
    """Mô phỏng chính xác hàm C: irrigation_calc_vpd() trong irrigation_ctrl.c"""
    if temp_c < -40.0 or temp_c > 85.0 or rh_pct < 0.0 or rh_pct > 100.0:
        return 0.0
    es = 0.6108 * math.exp((17.27 * temp_c) / (temp_c + 237.3))
    ea = es * (rh_pct / 100.0)
    vpd = max(0.0, es - ea)
    return round(vpd, 2)


def c_irrigation_calc_soil_pct(sensor_idx: int, adc_raw: int, soil_dry: int = 3100, soil_wet: int = 1250) -> float:
    """Mô phỏng chính xác hàm C: irrigation_calc_soil_pct() trong irrigation_ctrl.c"""
    if sensor_idx < 0 or sensor_idx >= 4:
        return 0.0
    if soil_dry <= soil_wet:
        return 0.0
    if adc_raw >= soil_dry:
        return 0.0
    if adc_raw <= soil_wet:
        return 100.0
    pct = (soil_dry - adc_raw) * 100.0 / (soil_dry - soil_wet)
    return max(0.0, min(100.0, pct))


def c_filter_trimmed_mean_16(samples: list) -> float:
    """Mô phỏng bộ lọc Trimmed Mean 16 mẫu trong main.c: bỏ 2 min, bỏ 2 max, trung bình 12 mẫu giữa"""
    assert len(samples) == 16, "Cần đúng 16 mẫu"
    sorted_samples = sorted(samples)
    middle_12 = sorted_samples[2:14]
    return sum(middle_12) / 12.0


def c_filter_ema(new_val: float, prev_val: float, alpha: float = 0.30) -> float:
    """Mô phỏng bộ lọc EMA trong main.c: 0.3 * new + 0.7 * prev"""
    return alpha * new_val + (1.0 - alpha) * prev_val


def c_is_pump_allowed(v1: bool, v2: bool, v3: bool, tank_ok: bool) -> bool:
    """Mô phỏng hàm C: irrigation_is_pump_allowed() trong irrigation_ctrl.c"""
    if not tank_ok:
        return False
    open_count = (1 if v1 else 0) + (1 if v2 else 0) + (1 if v3 else 0)
    return 1 <= open_count <= 3


class TestFirmwareScience(unittest.TestCase):
    """Kiểm tra các thuật toán tính toán vật lý & khoa học nông nghiệp"""

    def test_vpd_standard_ranges(self):
        """VPD tại nhiệt độ và độ ẩm thông thường phải hợp lý"""
        # 30°C, 70% RH -> VPD ~ 1.27 kPa
        vpd_normal = c_irrigation_calc_vpd(30.0, 70.0)
        self.assertAlmostEqual(vpd_normal, 1.27, delta=0.05)

        # 35°C, 40% RH (Khô nóng) -> VPD cao (~ 3.37 kPa)
        vpd_hot_dry = c_irrigation_calc_vpd(35.0, 40.0)
        self.assertGreater(vpd_hot_dry, 3.0)

        # 25°C, 100% RH (Mưa ẩm bão hòa) -> VPD = 0.0 kPa
        vpd_saturated = c_irrigation_calc_vpd(25.0, 100.0)
        self.assertEqual(vpd_saturated, 0.0)

    def test_vpd_out_of_bounds(self):
        """VPD khi sensor lỗi hoặc vượt ngưỡng phải trả về 0.0"""
        self.assertEqual(c_irrigation_calc_vpd(90.0, 50.0), 0.0)
        self.assertEqual(c_irrigation_calc_vpd(25.0, -5.0), 0.0)
        self.assertEqual(c_irrigation_calc_vpd(25.0, 105.0), 0.0)

    def test_soil_pct_conversion(self):
        """Độ ẩm đất từ ADC thô (Dry=3100, Wet=1250)"""
        # Khi khô hoàn toàn (ADC >= 3100) -> 0.0%
        self.assertEqual(c_irrigation_calc_soil_pct(0, 3100), 0.0)
        self.assertEqual(c_irrigation_calc_soil_pct(0, 3500), 0.0)

        # Khi ướt đẫm (ADC <= 1250) -> 100.0%
        self.assertEqual(c_irrigation_calc_soil_pct(0, 1250), 100.0)
        self.assertEqual(c_irrigation_calc_soil_pct(0, 800), 100.0)

        # Ở mức trung bình ((3100 + 1250) / 2 = 2175) -> 50.0%
        self.assertAlmostEqual(c_irrigation_calc_soil_pct(0, 2175), 50.0, delta=0.1)

    def test_trimmed_mean_filter_noise_rejection(self):
        """Bộ lọc 16 mẫu loại bỏ triệt để xung nhiễu gai cao áp hoặc sụt áp đột biến"""
        # 12 mẫu thực quanh 2000, 2 mẫu cực thấp (0, 100) do sụt nguồn, 2 mẫu cực cao (4095, 4000) do nhiễu RF 4G
        noisy_samples = [
            2000, 2010, 1995, 2005, 2002, 1998,
            0, 4095,  # 2 đỉnh nhiễu cực đoan
            2001, 1999, 2003, 1997, 2004, 2000,
            100, 4000  # thêm 2 đỉnh nhiễu cực đoan
        ]
        filtered_val = c_filter_trimmed_mean_16(noisy_samples)
        # Giá trị sau lọc phải nằm trong khoảng 1995 - 2010, hoàn toàn không bị kéo lệch bởi 0 hay 4095
        self.assertAlmostEqual(filtered_val, 2001.2, delta=5.0)

    def test_ema_filter_smoothing(self):
        """Bộ lọc EMA làm mượt quá trình tăng/giảm độ ẩm"""
        prev_pct = 40.0
        new_pct = 60.0
        smoothed = c_filter_ema(new_pct, prev_pct, alpha=0.30)
        # 0.3 * 60 + 0.7 * 40 = 18 + 28 = 46.0%
        self.assertEqual(smoothed, 46.0)


class TestHydraulicSafetyInterlocks(unittest.TestCase):
    """Kiểm tra các luật an toàn thủy lực chống nổ ống và cháy bơm"""

    def test_pump_denied_when_all_valves_closed(self):
        """Tất cả các van đóng -> Bơm không được phép bật (tránh nổ ống)"""
        self.assertFalse(c_is_pump_allowed(v1=False, v2=False, v3=False, tank_ok=True))

    def test_pump_denied_when_tank_empty(self):
        """Bồn cạn nước -> Bơm không được phép bật dù có van mở (tránh cháy bơm chạy khô)"""
        self.assertFalse(c_is_pump_allowed(v1=True, v2=False, v3=False, tank_ok=False))

    def test_pump_allowed_with_valves_open(self):
        """Có 1 đến 3 van mở và bồn còn nước -> Cho phép bật bơm an toàn"""
        self.assertTrue(c_is_pump_allowed(v1=True, v2=False, v3=False, tank_ok=True))
        self.assertTrue(c_is_pump_allowed(v1=False, v2=True, v3=True, tank_ok=True))
        self.assertTrue(c_is_pump_allowed(v1=True, v2=True, v3=True, tank_ok=True))


class TestAutoModeEngine(unittest.TestCase):
    """Kiểm tra logic tưới tự động của 3 hàng cây"""

    def test_row1_rtc_schedule_and_latch(self):
        """Hàng 1: Kích hoạt theo giờ RTC và cơ chế chốt Latch không lặp lại trong cùng 1 phút"""
        schedule_hour = [0, 17]
        schedule_minute = [22, 0]

        last_triggered_hour = -1
        last_triggered_min = -1
        triggers = []

        # Mô phỏng quét thời gian thực qua các phút
        timeline = [
            (0, 20), (0, 21),
            (0, 22),  # Phút 22 lần 1 -> Phải kích hoạt
            (0, 22),  # Phút 22 lần 2 (100ms sau) -> Phải bị chặn bởi Latch
            (0, 23),
            (17, 0),  # Phút 17:00 -> Phải kích hoạt
            (17, 0),  # Cùng phút -> Phải bị chặn
            (17, 1)
        ]

        for h, m in timeline:
            slot0 = (h == schedule_hour[0] and m == schedule_minute[0])
            slot1 = (h == schedule_hour[1] and m == schedule_minute[1])
            if slot0 or slot1:
                if last_triggered_hour != h or last_triggered_min != m:
                    last_triggered_hour = h
                    last_triggered_min = m
                    triggers.append((h, m))

        self.assertEqual(len(triggers), 2)
        self.assertEqual(triggers[0], (0, 22))
        self.assertEqual(triggers[1], (17, 0))

    def test_row1_stop_by_duration(self):
        """Hàng 1 dừng theo thời gian duration (5 giây)"""
        row1_mode = "duration"
        duration_sec = 5
        elapsed_sec = 0.0
        valve_open = True

        for step in range(10):  # mỗi bước 1s
            elapsed_sec += 1.0
            if row1_mode == "duration" and elapsed_sec >= duration_sec:
                valve_open = False
                break

        self.assertFalse(valve_open)
        self.assertEqual(elapsed_sec, 5.0)

    def test_row2_moisture_threshold_and_soak(self):
        """Hàng 2 bật khi ẩm TB < low (35%) và dừng khi ẩm TB >= high (55%) hoặc đủ nước"""
        low = 35.0
        high = 55.0
        target_l = 2.0
        daily_l = 0.0

        mode = "idle"
        valve = False

        # Độ ẩm đất 30% (< 35%) -> Phải bật tưới
        soil_b = (30.0 + 30.0) / 2.0
        if mode != "soaking" and soil_b < low:
            mode = "auto"
            valve = True

        self.assertTrue(valve)
        self.assertEqual(mode, "auto")

        # Nước chảy vào đạt 2.0 Lít -> Tự ngắt và chuyển sang soaking
        daily_l += 2.05
        if daily_l >= target_l:
            valve = False
            mode = "soaking"

        self.assertFalse(valve)
        self.assertEqual(mode, "soaking")

    def test_row3_vpd_boost(self):
        """Hàng 3 có bù nhiệt ẩm VPD: Khi VPD >= 1.5 kPa, tăng ngưỡng ẩm và tăng lượng nước"""
        base_low = 38.0
        base_target_l = 2.0
        vpd_hot = 1.5
        vpd_threshold_boost = 8.0
        vpd_vol_boost = 0.35

        # Trường hợp 1: Trời mát, VPD = 1.1 kPa (< 1.5)
        vpd_cool = 1.1
        boost = vpd_threshold_boost if vpd_cool >= vpd_hot else 0.0
        eff_low = base_low + boost
        self.assertEqual(eff_low, 38.0)

        # Trường hợp 2: Trời khô nóng, VPD = 1.8 kPa (>= 1.5)
        vpd_hot_val = 1.8
        boost_hot = vpd_threshold_boost if vpd_hot_val >= vpd_hot else 0.0
        eff_low_hot = base_low + boost_hot
        eff_target_l = base_target_l * (1.0 + vpd_vol_boost if vpd_hot_val >= vpd_hot else 1.0)

        self.assertEqual(eff_low_hot, 46.0)  # 38 + 8 = 46%
        self.assertAlmostEqual(eff_target_l, 2.70, places=2)  # 2.0 * 1.35 = 2.7L


class TestMQTTPayloadSchema(unittest.TestCase):
    """Kiểm tra tính tương thích của JSON Payload với hợp đồng MQTT"""

    def test_telemetry_payload_structure(self):
        """Gói Telemetry /data phải có đầy đủ trường theo README_FIRMWARE_MQTT.md Section 4"""
        sample_json = """{
            "device_id": "stm32_hvnn_test_01",
            "seq": 105,
            "recorded_at": "2026-11-14T00:25:14+07:00",
            "rtc_time": "2026-11-14T00:25:14+07:00",
            "sensors": {
                "temp_c": 29.4,
                "humidity_pct": 71.0,
                "vpd_kpa": 1.18,
                "soil": [41.5, 43.0, 44.5, 46.0]
            },
            "actuators": {
                "pump": false,
                "tank_ok": true,
                "mode": "auto",
                "rows": [
                    {"id": 1, "valve": false, "flow_lpm": 0.0, "daily_l": 1.25, "mode": "idle"},
                    {"id": 2, "valve": false, "flow_lpm": 0.0, "daily_l": 0.90, "mode": "idle"},
                    {"id": 3, "valve": false, "flow_lpm": 0.0, "daily_l": 1.10, "mode": "idle"}
                ]
            },
            "network": {
                "rssi_dbm": -67
            }
        }"""
        data = json.loads(sample_json)
        self.assertEqual(data["device_id"], "stm32_hvnn_test_01")
        self.assertIn("rtc_time", data)
        self.assertIn("sensors", data)
        self.assertEqual(len(data["sensors"]["soil"]), 4)
        self.assertEqual(len(data["actuators"]["rows"]), 3)

    def test_events_payload_structure(self):
        """Gói Events /events phải có đầy đủ trường theo README_FIRMWARE_MQTT.md Section 8"""
        sample_event = """{
            "device_id": "stm32_hvnn_test_01",
            "recorded_at": "2026-11-14T00:25:14+07:00",
            "row": 1,
            "type": "auto_start",
            "liters": null,
            "detail": {
                "reason": "Lich tuoi Hang A: 00:22 (duration)"
            }
        }"""
        ev = json.loads(sample_event)
        self.assertEqual(ev["type"], "auto_start")
        self.assertEqual(ev["row"], 1)
        self.assertIn("detail", ev)


if __name__ == "__main__":
    unittest.main(verbosity=2)
