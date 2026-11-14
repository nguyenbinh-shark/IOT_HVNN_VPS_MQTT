#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
test_firmware_serial.py - Bộ công cụ kiểm thử Firmware STM32 qua cổng USB CDC Virtual COM.

Chức năng:
1. Tự động quét và phát hiện cổng COM của STM32 BlackPill (STMicroelectronics Virtual COM Port).
2. Chạy kịch bản kiểm thử tự động (Automated Test Suite):
   - Kiểm tra giao tiếp CLI & menu trợ giúp (lệnh 'help')
   - Kiểm tra trạng thái hệ thống Uptime, RTC, AHT30, Bơm, Van (lệnh 'status')
   - Kiểm tra & đồng bộ giờ đồng hồ phần cứng RTC từ máy tính (lệnh 'time')
   - Kích hoạt chế độ SENSOR_DEBUG và kiểm tra tính hợp lệ của luồng dữ liệu 4 cảm biến đất + AHT30
   - Khôi phục an toàn về chế độ NORMAL (EC600N 4G + MQTT)
3. Chế độ giám sát tương tác trực tiếp (Live Monitor Mode):
   - Xem log cảm biến theo thời gian thực và gõ lệnh điều khiển trực tiếp từ bàn phím.

Cách dùng:
  python test_firmware_serial.py                     # Chạy kiểm thử tự động với cổng tự phát hiện
  python test_firmware_serial.py --port COM3         # Chạy kiểm thử với cổng chỉ định
  python test_firmware_serial.py --monitor           # Bật màn hình giám sát trực tiếp qua Serial
  python test_firmware_serial.py --test-dfu          # Kiểm tra chuyển sang bootloader DFU
"""

import sys
import time
import argparse
import re
from datetime import datetime
from typing import Optional, Tuple, List

try:
    import serial
    import serial.tools.list_ports
except ImportError:
    print("\n[LỖI] Thiếu thư viện 'pyserial'. Vui lòng cài đặt: pip install pyserial\n")
    sys.exit(1)


# Màu sắc hiển thị terminal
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


def auto_detect_stm32_port() -> Optional[str]:
    """Tự động tìm cổng COM của mạch STM32 USB CDC"""
    ports = list(serial.tools.list_ports.comports())
    if not ports:
        return None

    # Tìm theo VID/PID tiêu chuẩn của STM32 Virtual COM Port (0483:5740)
    for p in ports:
        desc = (p.description or "").lower()
        hwid = (p.hwid or "").lower()
        mfg = (p.manufacturer or "").lower()

        if "0483:5740" in hwid or "stmicroelectronics" in mfg or "stm32" in desc or "virtual com" in desc:
            return p.device

    # Nếu chỉ có 1 cổng COM và không phải cổng mặc định COM1 thì gợi ý cổng đó
    valid_candidates = [p.device for p in ports if p.device.upper() != "COM1"]
    if len(valid_candidates) == 1:
        return valid_candidates[0]

    return None


class STM32SerialTester:
    def __init__(self, port: str, baudrate: int = 115200, timeout: float = 2.0):
        self.port_name = port
        self.baudrate = baudrate
        self.timeout = timeout
        self.ser: Optional[serial.Serial] = None
        self.results: List[Tuple[str, bool, str]] = []

    def connect(self) -> bool:
        try:
            self.ser = serial.Serial(self.port_name, self.baudrate, timeout=self.timeout)
            time.sleep(0.1)
            self.ser.reset_input_buffer()
            self.ser.reset_output_buffer()
            return True
        except Exception as e:
            print(f"{Colors.RED}[LỖI KẾT NỐI] Không thể mở cổng {self.port_name}: {e}{Colors.RESET}")
            return False

    def close(self):
        if self.ser and self.ser.is_open:
            self.ser.close()

    def send_cmd(self, cmd: str, wait_sec: float = 0.5) -> str:
        """Gửi lệnh CLI và thu thập phản hồi"""
        if not self.ser or not self.ser.is_open:
            return ""
        self.ser.reset_input_buffer()
        cmd_bytes = (cmd.strip() + "\r\n").encode('utf-8')
        self.ser.write(cmd_bytes)
        self.ser.flush()

        time.sleep(wait_sec)
        response_bytes = self.ser.read_all()
        try:
            return response_bytes.decode('utf-8', errors='ignore')
        except Exception:
            return ""

    def read_stream_lines(self, duration_sec: float = 3.0) -> List[str]:
        """Thu thập các dòng log xuất ra trong khoảng thời gian nhất định"""
        lines = []
        start_time = time.time()
        buf = ""
        while time.time() - start_time < duration_sec:
            if self.ser.in_waiting > 0:
                chunk = self.ser.read(self.ser.in_waiting).decode('utf-8', errors='ignore')
                buf += chunk
                while '\n' in buf:
                    line, buf = buf.split('\n', 1)
                    line_clean = line.strip('\r\t ')
                    if line_clean:
                        lines.append(line_clean)
            time.sleep(0.05)
        return lines

    def record_result(self, test_name: str, passed: bool, detail: str = ""):
        self.results.append((test_name, passed, detail))
        status_text = f"{Colors.GREEN}[PASS]{Colors.RESET}" if passed else f"{Colors.RED}[FAIL]{Colors.RESET}"
        print(f"  {status_text} {Colors.BOLD}{test_name}{Colors.RESET}")
        if detail:
            print(f"         {Colors.DIM}-> {detail}{Colors.RESET}")

    def run_automated_suite(self):
        print(f"\n{Colors.HEADER}{Colors.BOLD}===================================================================={Colors.RESET}")
        print(f"{Colors.HEADER}{Colors.BOLD}   STM32F401 FIRMWARE HARDWARE TEST SUITE (USB CDC Virtual COM)     {Colors.RESET}")
        print(f"{Colors.HEADER}{Colors.BOLD}===================================================================={Colors.RESET}")
        print(f" * Port: {Colors.CYAN}{self.port_name}{Colors.RESET} | Baudrate: {Colors.CYAN}{self.baudrate}{Colors.RESET}")
        print(f" * Bắt đầu kiểm tra...\n")

        # TEST 1: Ping & Help Menu
        print(f"{Colors.CYAN}--- 1. Kiểm tra Giao tiếp Dòng lệnh CLI ('help') ---{Colors.RESET}")
        resp_help = self.send_cmd("help", wait_sec=0.4)
        has_help = ("CONSOLE COMMANDS" in resp_help) or ("debug" in resp_help and "status" in resp_help)
        self.record_result("CLI Menu & Command Parser", has_help, "Nhận dạng lệnh 'help' và in menu trợ giúp")

        # TEST 2: Status Command
        print(f"\n{Colors.CYAN}--- 2. Kiểm tra Đọc trạng thái Hệ thống ('status') ---{Colors.RESET}")
        resp_status = self.send_cmd("status", wait_sec=0.5)
        has_status = "SYSTEM STATUS" in resp_status and "Current Mode" in resp_status
        has_rtc = "Hardware RTC" in resp_status
        has_actuators = "Motor Pump" in resp_status and "Valves" in resp_status

        self.record_result("Doc trang thai System Status", has_status, "Hệ thống trả về khối SYSTEM STATUS")
        self.record_result("Doc trang thai Dong ho RTC", has_rtc, "Có trường Hardware RTC trong bản tin status")
        self.record_result("Doc trang thai Co cau chap hanh (Bom/Van)", has_actuators, "Có thông tin Motor Pump và 3 Van")

        # In tóm tắt hiện trạng
        for line in resp_status.splitlines():
            if any(k in line for k in ["Current Mode", "Hardware RTC", "AHT30 Sensor", "Motor Pump", "Valves"]):
                print(f"       {Colors.DIM}| {line.strip()}{Colors.RESET}")

        # TEST 3: RTC Time Command
        print(f"\n{Colors.CYAN}--- 3. Kiểm tra Ngoại vi RTC & Đồng bộ giờ qua USB ('time') ---{Colors.RESET}")
        resp_time = self.send_cmd("time", wait_sec=0.3)
        rtc_read_ok = "[RTC]" in resp_time and ("Epoch:" in resp_time or "Current Time:" in resp_time)
        self.record_result("Doc gio RTC hien tai", rtc_read_ok, resp_time.strip())

        # Test set RTC theo giờ máy tính PC hiện tại
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        set_cmd = f"time {now_str}"
        resp_set_time = self.send_cmd(set_cmd, wait_sec=0.4)
        rtc_set_ok = "Successfully set RTC" in resp_set_time or now_str[:10] in resp_set_time
        self.record_result("Dong bo gio RTC tu may tinh Host PC", rtc_set_ok, f"Gui: '{set_cmd}' -> Ket qua: {resp_set_time.strip()}")

        # TEST 4: SENSOR_DEBUG Mode & Data Stream Verification
        print(f"\n{Colors.CYAN}--- 4. Kiểm tra Chế độ Test Cảm biến ('debug') ---{Colors.RESET}")
        resp_debug = self.send_cmd("debug", wait_sec=0.3)
        mode_switched = "SWITCHED TO SENSOR DEBUG" in resp_debug or "Already in SENSOR DEBUG" in resp_debug
        self.record_result("Chuyen sang mode SENSOR_DEBUG", mode_switched, "Modem 4G tam dung, kich hoat doc cam bien lien tuc")

        print(f"       {Colors.YELLOW}Dang lang nghe luong du lieu cam bien trong 2.5 giay...{Colors.RESET}")
        stream_lines = self.read_stream_lines(duration_sec=2.5)

        has_soil_log = any("[SOIL SENSORS]" in line for line in stream_lines)
        has_aht30_log = any("[AHT30 I2C1" in line for line in stream_lines)
        has_rtc_log = any("[RTC CLOCK" in line for line in stream_lines)

        self.record_result("Luong log 4 Cam bien dien dung do am dat (PA0..PA3)", has_soil_log, "Xuat ADC Raw va phan tram am da qua loc")
        self.record_result("Luong log Cam bien AHT30 (I2C1 PB6/PB7)", has_aht30_log, "Xuat Nhiet do, Do am va chi so VPD")
        self.record_result("Luong log Dong ho RTC thoi gian thuc", has_rtc_log, "Xuat thoi gian va trang thai Cloud Synced")

        # In mẫu một vài dòng cảm biến thực
        soil_sample = next((l for l in stream_lines if "[SOIL SENSORS]" in l), None)
        aht_sample = next((l for l in stream_lines if "[AHT30 I2C1" in l), None)
        if soil_sample:
            print(f"       {Colors.GREEN}{soil_sample}{Colors.RESET}")
        if aht_sample:
            print(f"       {Colors.GREEN}{aht_sample}{Colors.RESET}")

        # TEST 5: Switch back to NORMAL Mode
        print(f"\n{Colors.CYAN}--- 5. Khôi phục về Chế độ Hoạt động Bình thường ('normal') ---{Colors.RESET}")
        resp_normal = self.send_cmd("normal", wait_sec=0.5)
        switched_normal = "SWITCHED TO NORMAL PRODUCTION MODE" in resp_normal or "Already in NORMAL" in resp_normal
        self.record_result("Chuyen ve mode NORMAL (4G LTE + MQTT)", switched_normal, "Modem EC600N duoc kich hoat lai de ket noi MQTT")

        # SUMMARY TABLE
        total = len(self.results)
        passed = sum(1 for _, p, _ in self.results if p)
        failed = total - passed

        print(f"\n{Colors.HEADER}{Colors.BOLD}===================================================================={Colors.RESET}")
        print(f"{Colors.BOLD}   TỔNG KẾT KẾT QUẢ KIỂM THỬ: {passed}/{total} BÀI TEST ĐẠT ĐIỀU KIỆN{Colors.RESET}")
        if failed == 0:
            print(f"   {Colors.GREEN}{Colors.BOLD}>>> TẤT CẢ CÁC BÀI TEST PHẦN CỨNG ĐỀU HOẠT ĐỘNG HOÀN HẢO! <<<{Colors.RESET}")
        else:
            print(f"   {Colors.RED}{Colors.BOLD}>>> CÓ {failed} BÀI TEST CHƯA ĐẠT! Vui lòng kiểm tra cáp USB và nguồn mạch. <<<{Colors.RESET}")
        print(f"{Colors.HEADER}{Colors.BOLD}===================================================================={Colors.RESET}\n")

    def run_live_monitor(self):
        """Màn hình Serial Terminal trực tiếp"""
        print(f"\n{Colors.HEADER}{Colors.BOLD}===================================================================={Colors.RESET}")
        print(f"{Colors.HEADER}{Colors.BOLD}   STM32 LIVE SERIAL MONITOR (Port: {self.port_name})               {Colors.RESET}")
        print(f"   Go cac lenh: 'help', 'status', 'debug', 'normal', 'time', 'dfu'  ")
        print(f"   Nhan Ctrl+C de thoat man hinh monitor                            ")
        print(f"{Colors.HEADER}{Colors.BOLD}===================================================================={Colors.RESET}\n")

        import threading

        running = True

        def read_thread_func():
            buf = ""
            while running:
                try:
                    if self.ser and self.ser.in_waiting > 0:
                        data = self.ser.read(self.ser.in_waiting).decode('utf-8', errors='ignore')
                        sys.stdout.write(data)
                        sys.stdout.flush()
                    else:
                        time.sleep(0.02)
                except Exception:
                    break

        t = threading.Thread(target=read_thread_func, daemon=True)
        t.start()

        try:
            while True:
                user_input = input()
                if not running:
                    break
                self.ser.write((user_input + "\r\n").encode('utf-8'))
                self.ser.flush()
        except KeyboardInterrupt:
            print(f"\n{Colors.YELLOW}[MONITOR] Da dung man hinh monitor.{Colors.RESET}")
        finally:
            running = False


def main():
    parser = argparse.ArgumentParser(description="Test Firmware STM32F401 qua cong USB CDC Virtual COM")
    parser.add_argument("--port", type=str, default=None, help="Cong COM (VD: COM3, COM4). Mac dinh tu dong tim kiem")
    parser.add_argument("--baud", type=int, default=115200, help="Baudrate (mac dinh: 115200)")
    parser.add_argument("--monitor", action="store_true", help="Bat che do Serial Monitor truc tiep")
    parser.add_argument("--test-dfu", action="store_true", help="Gui lenh 'dfu' de reboot sang STM32 Bootloader")
    parser.add_argument("--test-reboot", action="store_true", help="Gui lenh 'reboot' de khoi dong lai MCU")

    args = parser.parse_args()

    port = args.port
    if not port:
        print("[QUÉT CỔNG] Đang tự động tìm kiếm mạch STM32 USB CDC...")
        port = auto_detect_stm32_port()
        if port:
            print(f" -> Tìm thấy thiết bị trên cổng: {Colors.CYAN}{port}{Colors.RESET}")
        else:
            print(f"{Colors.RED}[LỖI] Không tìm thấy cổng COM của STM32!{Colors.RESET}")
            available = list(serial.tools.list_ports.comports())
            if available:
                print("Các cổng COM hiện có trên máy:")
                for p in available:
                    print(f"  - {p.device}: {p.description}")
                print("\nVui lòng cắm cáp Micro-USB hoặc chỉ định cổng: python test_firmware_serial.py --port <TÊN_CỔNG>")
            else:
                print("Không có cổng COM nào được cắm. Vui lòng cắm cáp Micro-USB giữa STM32 và máy tính.")
            sys.exit(1)

    tester = STM32SerialTester(port=port, baudrate=args.baud)
    if not tester.connect():
        sys.exit(1)

    try:
        if args.monitor:
            tester.run_live_monitor()
        elif args.test_dfu:
            print(f"\n{Colors.YELLOW}CẢNH BÁO: Gửi lệnh 'dfu' sẽ khiến STM32 reboot sang Bootloader để nạp ROM.{Colors.RESET}")
            resp = tester.send_cmd("dfu", wait_sec=1.0)
            print(resp)
        elif args.test_reboot:
            print(f"\n{Colors.YELLOW}Gửi lệnh 'reboot' khởi động lại MCU...{Colors.RESET}")
            resp = tester.send_cmd("reboot", wait_sec=1.0)
            print(resp)
        else:
            tester.run_automated_suite()
    finally:
        tester.close()


if __name__ == "__main__":
    main()
