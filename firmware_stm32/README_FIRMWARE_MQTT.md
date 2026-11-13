# README Tích hợp Firmware STM32F4 + Quectel EC600N với Web & Backend qua MQTT

**Ngày cập nhật:** 13/11/2026 · **Dự án:** Hệ thống tưới 3 hàng A/B/C · **Backend:** VPS FastAPI + MQTT · **Web HMI:** https://plantwatering.dpdns.org  
**Phần cứng mục tiêu:** STM32F401CCU6 (BlackPill) + Quectel EC600N 4G LTE Cat 1 (Firmware EC600NCNLAR03A16M08).

Tài liệu này quy định và mô tả đầy đủ toàn bộ giao thức MQTT, danh sách topic, định dạng payload JSON (`/data`, `/command`, `/config`, `/status`, `/events`), cùng sơ đồ chân phần cứng và trình tự lệnh AT thực tế trên STM32F4 giao tiếp với Quectel EC600N đã được tích hợp và kiểm chứng thành công trong firmware.

---

## 1. Sơ đồ kết nối phần cứng STM32F401 & Quectel EC600N

### 1.1 Giao tiếp UART 2 chiều DMA (USART1)
- **Baudrate:** 115200 bps, 8 data bits, no parity, 1 stop bit.
- **DMA RX:** `HAL_UARTEx_ReceiveToIdle_DMA` kết hợp bộ đệm vòng tròn FIFO (Circular Ring Buffer 2048 bytes).
- **DMA TX:** `HAL_UART_Transmit_DMA` không nghẽn CPU.

| Chân STM32F401 | Tên chân | Chân EC600N | Chức năng | Ghi chú |
|---|---|---|---|---|
| **PA9** | USART1_TX | **RXD** | MCU truyền lệnh AT sang modem | Chuẩn 3.3V CMOS |
| **PA10** | USART1_RX | **TXD** | MCU nhận phản hồi/URC từ modem | Chuẩn 3.3V CMOS |
| **GND** | Ground | **GND** | Mass chung hệ thống | Bắt buộc nối chung GND |
| *Nguồn ngoài 2A* | Buck 4.0V | **VBAT** | Cấp nguồn động lực modem EC600N | **Không lấy từ chân 3.3V của STM32!** |

### 1.2 Rơ-le điều khiển cơ cấu chấp hành (PB4, PB5, PB8, PB9)
| Chân STM32F401 | Nhãn phần cứng | Thiết bị điều khiển | Mức tích cực | Trạng thái mặc định |
|---|---|---|---|---|
| **PB4** | `motor_Pin` | Rơ-le Bơm nước tưới chính (Pump) | `HIGH` (3.3V) = BẬT | `LOW` (TẮT) |
| **PB5** | `valve1_Pin` | Rơ-le Van điện từ Nhánh A (Row 1) | `HIGH` (3.3V) = MỞ | `LOW` (ĐÓNG) |
| **PB8** | `valve2_Pin` | Rơ-le Van điện từ Nhánh B (Row 2) | `HIGH` (3.3V) = MỞ | `LOW` (ĐÓNG) |
| **PB9** | `valve3_Pin` | Rơ-le Van điện từ Nhánh C (Row 3) | `HIGH` (3.3V) = MỞ | `LOW` (ĐÓNG) |

### 1.3 Cảm biến analog & ngoại vi giám sát
| Chân STM32F401 | Chức năng | Thiết bị ngoại vi | Ý nghĩa dữ liệu |
|---|---|---|---|
| **PA0** | ADC1_IN0 | Cảm biến độ ẩm đất B-1 | Phần tử 1 trong mảng `soil_pct` |
| **PA1** | ADC1_IN1 | Cảm biến độ ẩm đất B-3 | Phần tử 2 trong mảng `soil_pct` |
| **PA2** | ADC1_IN2 | Cảm biến độ ẩm đất C-1 | Phần tử 3 trong mảng `soil_pct` |
| **PA3** | ADC1_IN3 | Cảm biến độ ẩm đất C-3 | Phần tử 4 trong mảng `soil_pct` |
| **PA11 / PA12** | USB_DM / USB_DP | USB Full-Speed CDC | Cổng COM ảo debug trực tiếp trên PC |
| **PC13** | GPIO Output | LED Onboard MCU | Heartbeat chớp tắt mỗi 1000ms |

---

## 2. Thông tin kết nối MQTT & SIM 4G

| Thông số | Giá trị |
|---|---|
| **Nhà mạng SIM** | MobiFone (Đã xác nhận hoạt động) |
| **APN** | `m-wap` |
| **MQTT Broker** | `m12dfadd.ala.asia-southeast1.emqxsl.com` |
| **Port** | `8883` |
| **TLS / SSL** | Bật TLS 1.2 (`AT+QSSLCFG="sslversion",1,4`, SNI bật) |
| **Client ID mẫu** | `ec600n_stm32_hvnn_test_01` (duy nhất cho từng thiết bị) |
| **Device ID** | `stm32_hvnn_test_01` (khớp topic và trường `device_id`) |
| **Username** | `STM32F4` |
| **Password** | `1` |
| **Keepalive** | `60` giây |
| **Giao diện Web giám sát** | https://plantwatering.dpdns.org |

### Quy tắc Device ID
- Thiết bị dùng mã `stm32_hvnn_test_01` để đồng bộ hoàn toàn với VPS backend và Web HMI.
- Khi cấp thiết bị thật thứ 2, đổi macro `EC600N_DEVICE_ID` thành `stm32_hvnn_02`, Client ID sẽ tự động chuyển thành `ec600n_stm32_hvnn_02`.
- Thiết bị gửi trùng mã `device_id` cả trong topic lẫn nội dung JSON.

---

## 3. Danh sách Topic MQTT

Chiều gửi/nhận tính từ góc độ **thiết bị STM32**:

| Chiều | Topic | Định dạng Payload | QoS | Retain | Chức năng |
|---|---|---|---|---|---|
| **Publish** | `iot/devices/stm32_hvnn_test_01/data` | JSON Object đầy đủ | 1 | `false` | Báo cáo cảm biến & trạng thái vận hành |
| **Subscribe** | `iot/devices/stm32_hvnn_test_01/command` | JSON Object lệnh | 1 | `false` | Nhận lệnh điều khiển từ web/server |
| **Subscribe** | `iot/devices/stm32_hvnn_test_01/config` | JSON Object cấu hình | 1 | `true` | Nhận thông số vận hành retain |
| **Publish** | `iot/devices/stm32_hvnn_test_01/status` | Văn bản thuần `online` / `offline` | 1 | `true` | LWT báo trạng thái kết nối modem |
| **Publish** | `iot/devices/stm32_hvnn_test_01/events` | JSON Object sự kiện | 1 | `false` | Gửi cảnh báo lỗi và sự kiện tức thời |

---

## 4. Topic `/data` — Telemetry cảm biến & trạng thái

- **Topic:** `iot/devices/stm32_hvnn_test_01/data`
- **QoS:** 1 · **Retain:** false
- **Chu kỳ gửi:** 60 giây/lần ở chế độ tuần hoàn bình thường, và **gửi ngay lập tức** sau khi thực hiện xong bất kỳ lệnh nào từ topic `/command`.

### Payload mẫu chuẩn
```json
{
  "device_id": "stm32_hvnn_test_01",
  "seq": 105,
  "recorded_at": "2026-11-13T08:00:00+07:00",
  "soil_pct": [42.5, 44.0, 46.2, 48.1],
  "temp_c": 29.4,
  "rh_pct": 71.0,
  "vpd_kpa": 1.22,
  "tank_ok": true,
  "pump_on": false,
  "control_mode": "manual",
  "rssi_dbm": -69,
  "rtc_time": "08:00:00",
  "rows": [
    {"id": 1, "valve": false, "daily_l": 1.20, "flow_lpm": 0.0, "mode": "idle"},
    {"id": 2, "valve": false, "daily_l": 0.95, "flow_lpm": 0.0, "mode": "idle"},
    {"id": 3, "valve": false, "daily_l": 1.10, "flow_lpm": 0.0, "mode": "idle"}
  ]
}
```

### Chi tiết các trường dữ liệu
| Trường | Kiểu dữ liệu | Ý nghĩa |
|---|---|---|
| `device_id` | string | Định danh thiết bị: `"stm32_hvnn_test_01"` |
| `seq` | integer | Số thứ tự gói tin tự tăng sau mỗi lần gửi telemetry |
| `recorded_at` | string | Thời gian ISO 8601 múi giờ Việt Nam UTC+7 (`YYYY-MM-DDTHH:mm:ss+07:00`) |
| `soil_pct` | array 4 số thực | `[B-1, B-3, C-1, C-3]` được tính từ ADC qua ngưỡng `soilDry` & `soilWet` |
| `temp_c` | number | Nhiệt độ môi trường (°C) |
| `rh_pct` | number | Độ ẩm không khí (%) |
| `vpd_kpa` | number | Áp suất hơi nước bão hòa thiếu hụt VPD (kPa) |
| `tank_ok` | boolean | Trạng thái bồn chứa nước (`true`: đủ nước, `false`: bồn cạn) |
| `pump_on` | boolean | Trạng thái đầu ra thực tế của bơm PB4 (`true`/`false`) |
| `control_mode` | string | Chế độ vận hành hiện tại: `"manual"` hoặc `"auto"` |
| `rssi_dbm` | number | Cường độ sóng LTE tính bằng dBm (ví dụ `-69`) |
| `rtc_time` | string | Giờ đồng hồ dạng `HH:mm:ss` |
| `rows` | array 3 object | 3 hàng A/B/C theo ID lần lượt là `1`, `2`, `3` |

### Chi tiết từng hàng trong mảng `rows`
| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `id` | integer | `1` = Hàng A, `2` = Hàng B, `3` = Hàng C |
| `valve` | boolean | Trạng thái van của hàng (`true`: MỞ, `false`: ĐÓNG) |
| `daily_l` | number | Tổng lượng nước tích lũy trong ngày của hàng (Lít) |
| `flow_lpm` | number | Lưu lượng tức thời (L/phút), ví dụ `1.8` khi bơm và van cùng mở, `0.0` khi đóng |
| `mode` | string | Một trong các giá trị: `idle`, `manual`, `auto`, `soaking`, `fault_locked` |

---

## 5. Topic `/command` — Nhận lệnh điều khiển từ Web

- **Topic:** `iot/devices/stm32_hvnn_test_01/command`
- **QoS:** 1 · **Retain:** false

Firmware STM32 đã xử lý đầy đủ toàn bộ 8 hành động chuẩn cùng lệnh đồng bộ RTC:

| Hành động | JSON Payload | Xử lý tại STM32 & Khóa an toàn | Sự kiện gửi lên `/events` |
|---|---|---|---|
| **Mở van A** | `{"action":"start","row":1}` | Mở van PB5, gán mode="manual". Nếu bồn cạn -> từ chối. | `manual_start` (row: 1) |
| **Mở van B** | `{"action":"start","row":2}` | Mở van PB8, gán mode="manual". Nếu bồn cạn -> từ chối. | `manual_start` (row: 2) |
| **Mở van C** | `{"action":"start","row":3}` | Mở van PB9, gán mode="manual". Nếu bồn cạn -> từ chối. | `manual_start` (row: 3) |
| **Đóng van A/B/C** | `{"action":"stop","row":1}` | Đóng van PB5. **Khóa an toàn:** Nếu cả 3 van đều đóng, tự động ngắt bơm PB4. | `manual_stop` (row: 1) |
| **Bật bơm** | `{"action":"pump_on"}` | **Khóa an toàn:** Kiểm tra bồn có nước (`tank_ok`) VÀ có ít nhất 1 van mở. Nếu thỏa mãn -> bật PB4. | `pump_on` (row: 0) |
| **Tắt bơm** | `{"action":"pump_off"}` | Ngắt PB4, đưa tất cả `flow_lpm` về `0.0`. | `pump_off` (row: 0) |
| **Chuyển AUTO** | `{"action":"set_mode","mode":"auto"}` | Kích hoạt logic tự động theo ngưỡng độ ẩm & VPD. | `mode_auto` (row: 0) |
| **Chuyển Thủ công** | `{"action":"set_mode","mode":"manual"}` | Đưa điều khiển về manual, ngắt các chu trình tự động. | `mode_manual` (row: 0) |
| **Dừng khẩn cấp** | `{"action":"estop"}` | Ngắt bơm PB4 ngay lập tức, đóng toàn bộ van PB5, PB8, PB9, đưa mode về manual. | `manual_stop` (row: 0, reason: "Dung khan cap E-STOP") |
| **Xóa lỗi** | `{"action":"clear_fault"}` | Đưa các hàng có mode="fault_locked" về "idle". | `fault_cleared` (row: 0) |
| **Đồng bộ RTC** | `{"action":"sync_rtc","epoch":1794531600,"iso":"2026-11-13T08:00:00+07:00"}` | Cập nhật epoch giây Unix cho đồng hồ nội bộ STM32. | `sync_rtc` (row: 0) |

> [!IMPORTANT]
> **Quy tắc phản hồi trạng thái:** Backend không lắng nghe topic `/ack`. Ngay sau khi xử lý bất kỳ lệnh nào từ `/command`, STM32 ngay lập tức đóng gói và publish một bản tin telemetry mới lên `iot/devices/stm32_hvnn_test_01/data` để giao diện Web cập nhật trạng thái van, bơm, chế độ thời gian thực.

---

## 6. Topic `/config` — Nhận cấu hình vận hành Retain

- **Topic:** `iot/devices/stm32_hvnn_test_01/config`
- **QoS:** 1 · **Retain:** true

Khi server cấu hình hoặc khi STM32 kết nối lại broker, bản tin retain được chuyển xuống:

```json
{
  "scheduleHour": [6, 17],
  "scheduleMinute": [0, 0],
  "row1Mode": "volume",
  "row1DurationSec": 45,
  "targetL": [2.0, 2.0, 2.0],
  "maxSeconds": [900, 900, 900],
  "low": [35, 38],
  "high": [55, 58],
  "soakSeconds": [1800, 1800],
  "vpdHot": 1.5,
  "vpdThresholdBoost": 8,
  "vpdVolumeBoost": 0.35,
  "soilDry": [3100, 3100, 3100, 3100],
  "soilWet": [1250, 1250, 1250, 1250],
  "floatLowLevel": true,
  "flowCalPulsesPerL": [450, 450, 450],
  "noFlowDelaySec": 5
}
```

Firmware STM32 phân tích toàn bộ các mảng và giá trị này vào biến cấu hình hệ thống `s_config` trong RAM, cập nhật tức thì công thức tính độ ẩm phần trăm và ngưỡng kích hoạt mà không làm gián đoạn trạng thái van hay tự động bật bơm ngoài ý muốn.

---

## 7. Topic `/status` — Quản lý trạng thái kết nối & LWT

- **Topic:** `iot/devices/stm32_hvnn_test_01/status`
- **QoS:** 1 · **Retain:** true

### Cơ chế Last Will and Testament (LWT)
Trước khi gửi lệnh `AT+QMTCONN`, firmware cấu hình LWT trực tiếp vào modem EC600N:
```text
AT+QMTCFG="will",1,1,1,1,"iot/devices/stm32_hvnn_test_01/status","offline"
```
Khi modem bị mất nguồn đột ngột hoặc mất kết nối 4G quá thời gian Keepalive (60s), EMQX Broker sẽ tự động phát bản tin `offline` kèm cờ retain=true.

### Trạng thái Online
Ngay sau khi `AT+QMTCONN` thành công và hoàn tất subscribe các topic `/command` & `/config`, firmware tự động publish bản tin báo online với cờ retain=true:
```text
online
```

---

## 8. Topic `/events` — Báo cáo sự kiện & Cảnh báo an toàn

- **Topic:** `iot/devices/stm32_hvnn_test_01/events`
- **QoS:** 1 · **Retain:** false

### Mẫu payload sự kiện
```json
{
  "device_id": "stm32_hvnn_test_01",
  "recorded_at": "2026-11-13T08:05:00+07:00",
  "row": 2,
  "type": "ERROR_NO_FLOW",
  "liters": 0.0,
  "detail": {
    "reason": "Van B đang mở nhưng không có dòng chảy"
  }
}
```

Các mã sự kiện được hỗ trợ:
- `manual_start`: Người dùng mở van qua Web.
- `manual_stop`: Người dùng đóng van qua Web.
- `pump_on`: Người dùng bật bơm qua Web.
- `pump_off`: Người dùng tắt bơm qua Web.
- `mode_auto`: Chuyển sang chế độ AUTO.
- `mode_manual`: Chuyển sang chế độ MANUAL.
- `auto_start`: Hệ thống tự động kích hoạt tưới nhánh khi độ ẩm dưới ngưỡng.
- `soil_high`: Đạt độ ẩm ngắt tưới hoặc hoàn thành thời gian ngâm.
- `target_volume`: Đạt lượng lít mục tiêu trong phiên tưới.
- `tank_empty`: Bồn nước bị cạn -> Khóa an toàn ngắt bơm.
- `ERROR_NO_FLOW`: Van mở hoặc bơm chạy nhưng không phát hiện dòng chảy.
- `ERROR_VALVE_LEAK`: Phát hiện rò rỉ khi các van đang đóng.
- `max_time`: Quá thời gian mở van tối đa cho phép.
- `fault_cleared`: Đã xóa cờ lỗi hệ thống.
- `sync_rtc`: Đã nhận đồng bộ đồng hồ từ máy chủ.

---

## 9. Trình tự lệnh AT thực tế trên Quectel EC600N

Trình tự khởi tạo và vận hành modem được quản lý qua máy trạng thái non-blocking trong file `Drivers/EC600N/Src/ec600n.c`:

```mermaid
sequenceDiagram
    autonumber
    participant MCU as STM32F401
    participant MODEM as Quectel EC600N
    participant BROKER as EMQX Broker (TLS 8883)

    MCU->>MODEM: AT
    MODEM-->>MCU: OK
    MCU->>MODEM: ATE0
    MODEM-->>MCU: OK
    MCU->>MODEM: AT+CPIN?
    MODEM-->>MCU: +CPIN: READY
    MCU->>MODEM: AT+CEREG?
    MODEM-->>MCU: +CEREG: 0,1 (Đã đăng ký mạng 4G)
    MCU->>MODEM: AT+QICSGP=1,1,"m-wap","","",0 (Cấu hình APN MobiFone)
    MODEM-->>MCU: OK
    MCU->>MODEM: AT+QIACT=1 (Kích hoạt PDP)
    MODEM-->>MCU: OK
    MCU->>MODEM: AT+QSSLCFG="sslversion",1,4 (TLS 1.2)
    MODEM-->>MCU: OK
    MCU->>MODEM: AT+QSSLCFG="sni",1,1
    MODEM-->>MCU: OK
    MCU->>MODEM: AT+QMTCFG="will",1,1,1,1,"iot/devices/stm32_hvnn_test_01/status","offline"
    MODEM-->>MCU: OK
    MCU->>MODEM: AT+QMTOPEN=1,"m12dfadd.ala.asia-southeast1.emqxsl.com",8883
    MODEM-->>MCU: +QMTOPEN: 1,0 (Mở socket TLS thành công)
    MCU->>MODEM: AT+QMTCONN=1,"ec600n_stm32_hvnn_test_01","STM32F4","1"
    MODEM-->>MCU: +QMTCONN: 1,0,0 (Đăng nhập MQTT thành công)
    MCU->>MODEM: AT+QMTSUB=1,1,"iot/devices/stm32_hvnn_test_01/command",1
    MODEM-->>MCU: +QMTSUB: 1,1,0,1
    MCU->>MODEM: AT+QMTSUB=1,2,"iot/devices/stm32_hvnn_test_01/config",1
    MODEM-->>MCU: +QMTSUB: 1,2,0,1
    MCU->>MODEM: AT+QMTPUBEX=1,1,1,1,"iot/devices/stm32_hvnn_test_01/status",6
    MODEM-->>MCU: >
    MCU->>MODEM: online
    MODEM-->>MCU: +QMTPUBEX: 1,1,0
    MCU->>BROKER: Telemetry đầu tiên gửi lên topic /data
```

---

## 10. Danh mục nghiệm thu & Xác nhận kỹ thuật

- [x] **Device ID & Client ID:** Sử dụng `stm32_hvnn_test_01` và `ec600n_stm32_hvnn_test_01`, kết nối MQTTS TLS 1.2 port 8883 thành công.
- [x] **Cơ chế LWT:** Đã cấu hình LWT trên `iot/devices/stm32_hvnn_test_01/status` với nội dung `offline`, QoS 1, retain=true.
- [x] **Trạng thái Online:** Đã cấu hình phát `online` với retain=true, QoS 1 ngay khi kết nối.
- [x] **Topic /data:** Đầy đủ 100% các trường JSON: `device_id`, `seq`, `recorded_at`, `soil_pct` (4 phần tử), `temp_c`, `rh_pct`, `vpd_kpa`, `tank_ok`, `pump_on`, `control_mode`, `rssi_dbm`, `rtc_time`, và `rows` (3 hàng A/B/C có `id`, `valve`, `daily_l`, `flow_lpm`, `mode`).
- [x] **Xử lý lệnh /command:** Hỗ trợ đủ các hành động `start`, `stop`, `pump_on`, `pump_off`, `set_mode`, `estop`, `clear_fault`, và `sync_rtc`.
- [x] **Phản hồi tức thời sau lệnh:** Tự động gửi lại telemetry cập nhật trên topic `/data` ngay sau thao tác.
- [x] **Topic /config:** Đã xây dựng parser xử lý đầy đủ cấu hình retain khi boot và khi đổi thiết lập.
- [x] **Topic /events:** Đã hỗ trợ tạo và gửi gói tin sự kiện với `detail.reason` và `liters`.
- [x] **Khóa liên động thủy lực (Safety Interlock):** Tuyệt đối không cho phép bơm chạy khi không có van nào mở hoặc khi bồn cạn; tự động ngắt bơm khi đóng hết các van; tuân thủ thứ tự mở van trước khi bật bơm và ngắt bơm trước khi đóng van.
- [x] **Biên dịch & Tài nguyên:** Biên dịch sạch 0 lỗi, 0 cảnh báo với ARM GCC 15.2 / CMake / Ninja (Chiếm 34.16% Flash, 22.39% RAM của STM32F401CCU6).

---

## 11. Hướng dẫn Build Firmware

Sử dụng CMake Presets và trình biên dịch ARM GNU Toolchain:

```powershell
# 1. Cấu hình build Debug
cmake --preset Debug

# 2. Biên dịch firmware
cmake --build --preset Debug
```

**File nạp kết quả:**
- ELF: `build/Debug/firmware.elf`
- Binary: `build/Debug/firmware.bin`
