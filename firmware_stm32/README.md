# Tài liệu Kiến trúc & Chức năng Firmware STM32F401 — Hệ thống IoT Tưới Nông Nghiệp Thông Minh

**Thiết bị:** STM32F401CCU6 (BlackPill Core ARM Cortex-M4 @ 84MHz, 256KB Flash, 64KB RAM)  
**Modem truyền thông:** Quectel EC600N 4G LTE Cat 1 (USART1 DMA 2 chiều)  
**Nền tảng Cloud:** EMQX Cloud MQTT Broker (TLS 1.2 MQTTS, Port 8883)  
**Cảm biến tích hợp:** 4 Cảm biến điện dung độ ẩm đất (PA0..PA3) + AHT30 Nhiệt độ & Độ ẩm không khí (I2C1)  
**Cơ cấu chấp hành:** Động cơ Bơm tưới (PB4) + 3 Van điện từ 3 hàng cây (PB5, PB8, PB9)  
**Giao tiếp máy tính:** USB CDC Virtual COM Port (CLI Terminal & Debugger)  

---

## 1. Sơ đồ phần cứng & Kết nối chân (Pinout Mapping)

| Chân MCU | Chức năng ngoại vi | Thiết bị kết nối | Mô tả hoạt động |
|---|---|---|---|
| **PA0** | ADC1_IN0 | Cảm biến độ ẩm đất Hàng A (S1) | Đo điện dung analog (0 – 3.3V) |
| **PA1** | ADC1_IN1 | Cảm biến độ ẩm đất Hàng A (S2) | Đo điện dung analog (0 – 3.3V) |
| **PA2** | ADC1_IN2 | Cảm biến độ ẩm đất Hàng B (S3) | Đo điện dung analog (0 – 3.3V) |
| **PA3** | ADC1_IN3 | Cảm biến độ ẩm đất Hàng C (S4) | Đo điện dung analog (0 – 3.3V) |
| **PB6** | I2C1_SCL | Cảm biến AHT30 (SCL) | Xung nhịp I2C 100kHz, Pull-up nội |
| **PB7** | I2C1_SDA | Cảm biến AHT30 (SDA) | Đường dữ liệu I2C, Pull-up nội |
| **PA9** | USART1_TX (DMA2_Stream7) | EC600N UART_RXD | Truyền lệnh AT non-blocking qua DMA |
| **PA10** | USART1_RX (DMA2_Stream2) | EC600N UART_TXD | Nhận URC & Response qua DMA IDLE |
| **PB4** | GPIO Output | Rơ-le Động cơ Bơm (Motor) | Mức HIGH = Bật bơm, LOW = Tắt bơm |
| **PB5** | GPIO Output | Rơ-le Van điện từ Hàng 1 (V1) | Mức HIGH = Mở van, LOW = Đóng van |
| **PB8** | GPIO Output | Rơ-le Van điện từ Hàng 2 (V2) | Mức HIGH = Mở van, LOW = Đóng van |
| **PB9** | GPIO Output | Rơ-le Van điện từ Hàng 3 (V3) | Mức HIGH = Mở van, LOW = Đóng van |
| **PA11** | USB_OTG_FS_DM | Cổng Micro-USB (D-) | USB CDC Virtual COM / DFU Bootloader |
| **PA12** | USB_OTG_FS_DP | Cổng Micro-USB (D+) | USB CDC Virtual COM / DFU Bootloader |
| **PC13** | GPIO Output | LED Tích hợp trên board | Heartbeat LED (nhấp nháy 1s/lần) |
| **PC14** | RCC_OSC32_IN | Thạch anh LSE 32.768kHz | Bộ dao động ngoài chính xác cho RTC phần cứng |
| **PC15** | RCC_OSC32_OUT | Thạch anh LSE 32.768kHz | Bộ dao động ngoài chính xác cho RTC phần cứng |

---

## 2. Hệ thống Chế độ Kép & Giao diện Dòng lệnh (USB CDC CLI)

Firmware hỗ trợ **chuyển đổi động 2 chế độ vận hành** và **chuyển sang nạp code DFU** ngay trong lúc đang chạy thông qua cổng USB ảo mà không cần biên dịch lại hay can thiệp phần cứng.

```
       +-------------------------------------------------------+
       |             STM32F401 Runtime Firmware                |
       |                                                       |
       |   [ Cổng USB CDC Virtual COM: Nhận lệnh từ User ]      |
       +---------------------------+---------------------------+
                                   |
         +-------------------------+-------------------------+
         | Gõ 'debug'              | Gõ 'normal'             | Gõ 'dfu'
         v                         v                         v
+------------------+     +--------------------+     +-------------------+
|  SENSOR DEBUG    |     | NORMAL PRODUCTION  |     |  USB DFU BOOT     |
|  - Tắt 4G EC600N |     | - Bật 4G EC600N    |     | - Set BKP0R Flag  |
|  - Log 4 cảm     |     | - MQTTS EMQX 8883  |     | - System Reset    |
|    biến đất      |     | - Gửi Telemetry    |     | - Nhảy vào ST ROM |
|  - Log AHT30/VPD |     | - Nhận lệnh Web    |     |   để nạp firmware |
+------------------+     +--------------------+     +-------------------+
```

### 2.1 Bảng lệnh CLI tương tác qua Serial Terminal

Mở bất kỳ phần mềm Serial Monitor (VSCode Serial Monitor, Arduino IDE, PuTTY, Tera Term, Hercules,... chọn Baudrate bất kỳ, ví dụ 115200) và gõ lệnh:

| Câu lệnh | Chức năng chi tiết |
|---|---|
| **`debug`** hoặc **`test`** | **Kích hoạt Chế độ Test Cảm biến:** Tạm dừng modem EC600N 4G, bắt đầu đọc và in liên tục thông số 4 cảm biến đất (ADC Raw + %) và cảm biến AHT30 (Nhiệt độ, Độ ẩm, VPD) định kỳ mỗi 1 giây qua USB. |
| **`normal`** hoặc **`run`** | **Kích hoạt Chế độ Chạy thật:** Khởi động modem EC600N 4G LTE, cấu hình APN, kích hoạt PDP context, kết nối MQTT Broker EMQX qua cổng bảo mật 8883 (TLS 1.2), gửi dữ liệu định kỳ và xử lý lệnh điều khiển từ xa. |
| **`dfu`** hoặc **`boot`** | **Reboot sang USB DFU Bootloader:** Ghi mã cờ `0xDEADBEEF` vào thanh ghi `RTC->BKP0R`, thực hiện Software Reset và nhảy thẳng vào ROM Bootloader của ST. Thiết bị nhận diện là `STM32 BOOTLOADER` trên PC để nạp firmware mới. |
| **`status`** | **Xem chẩn đoán hệ thống:** In chế độ đang chạy, thời gian uptime, thời gian RTC phần cứng, thông số AHT30, trạng thái sóng 4G (CSQ / RSSI dBm), trạng thái kết nối MQTT, trạng thái Bơm và 3 Van. |
| **`time [val]`** | **Xem hoặc cài đặt RTC:** Gõ `time` để xem giờ hiện tại; hoặc gõ `time 2026-11-13 15:30:00` / `time 1794531600` để cài đặt thời gian trực tiếp qua cổng USB. |
| **`reboot`** hoặc **`reset`** | Khởi động lại vi điều khiển (Software System Reset). |
| **`help`** hoặc **`?`** | In bảng trợ giúp các câu lệnh trên terminal. |

### 2.2 Cấu hình Chế độ Khởi động mặc định (Boot Mode)
Được cấu hình tại macro `DEFAULT_BOOT_MODE` trong `Core/Src/main.c`:
* `SYS_MODE_DEBUG`: Khi cắm nguồn hoặc bấm nút Reset phần cứng, thiết bị tự động vào chế độ Test cảm biến qua USB.
* `SYS_MODE_NORMAL`: Khi cắm nguồn, thiết bị tự động bật 4G EC600N và kết nối MQTT chạy độc lập ngoài vườn.

---

## 3. Thuật toán Xử lý & Bộ lọc Cảm biến

### 3.1 Bộ lọc 2 tầng cho 4 Cảm biến độ ẩm đất (PA0..PA3)
Tránh xung nhiễu điện áp cao tần khi modem 4G phát công suất RF (đặc biệt khi truyền gói tin TCP/TLS) hoặc khi cuộn hút rơ-le bơm đóng/ngắt:
1. **Tầng 1 — Lọc loại bỏ ngoại lai (Trimmed Mean Filter):**
   * Lấy liên tiếp **16 mẫu ADC** cho mỗi kênh với thời gian trễ nạp tụ `ADC_SAMPLETIME_84CYCLES`.
   * Sử dụng thuật toán sắp xếp chèn (Insertion Sort) 16 mẫu theo thứ tự tăng dần.
   * Cắt bỏ **2 mẫu nhỏ nhất** và **2 mẫu lớn nhất** (loại bỏ hoàn toàn các đỉnh gai nhiễu điện áp đột biến).
   * Lấy trung bình cộng của **12 mẫu ở giữa**.
2. **Tầng 2 — Bộ lọc thông thấp hàm mũ (Exponential Moving Average - EMA):**
   $$\text{Soil}_{\text{filtered}} = 0.30 \times \text{Soil}_{\text{mới}} + 0.70 \times \text{Soil}_{\text{cũ}}$$
   * Giúp đường cong độ ẩm biến thiên mượt mà, không bị hiện tượng nhảy số giật cục giữa các chu kỳ.

### 3.2 Driver Cảm biến AHT30 & Tính toán VPD (I2C1 PB6/PB7)
* Giao tiếp chuẩn I2C tốc độ 100kHz, địa chỉ 7-bit `0x38` (địa chỉ 8-bit HAL `0x70`).
* Tự động kiểm tra trạng thái hiệu chuẩn (Calibration bit `0x08`), gửi lệnh kích hoạt đo `0xAC 0x33 0x00`, chờ 80ms và giải mã 6 bytes dữ liệu thô (20-bit RH và 20-bit Nhiệt độ).
* **Tính toán chỉ số thâm hụt áp suất hơi nước VPD (Vapor Pressure Deficit):**
  $$e_s = 0.6108 \times \exp\left(\frac{17.27 \times T}{T + 237.3}\right) \quad (\text{kPa})$$
  $$e_a = e_s \times \left(\frac{RH}{100}\right) \quad (\text{kPa})$$
  $$VPD = e_s - e_a \quad (\text{kPa})$$
  *Chỉ số VPD phản ánh chính xác nhu cầu thoát hơi nước và mức độ căng thẳng nhiệt của cây trồng.*

---

## 4. Khối Đồng Hồ Thời Gian Thực Phần Cứng (Hardware RTC + LSE 32.768kHz)

Firmware tích hợp toàn diện ngoại vi RTC phần cứng độc lập sử dụng thạch anh ngoài LSE 32.768kHz (PC14/PC15) và bộ lịch (Calendar):

1. **Bảo toàn thời gian khi Reset / Khởi động lại (Zero-Time Loss on Reboot):**
   * Sử dụng cờ khởi tạo `RTC_BKP_DR1 = 0x32F2`. Khi MCU khởi động lại (bấm nút reset, software reset, hoặc mất nguồn tạm thời khi có pin backup), hàm `MX_RTC_Init()` kiểm tra cờ này và lập tức bỏ qua bước set giờ mặc định, giúp RTC tiếp tục chạy liên tục không bị reset về 00:00:00.
   * Phân vùng thanh ghi sao lưu Backup Domain an toàn:
     - `RTC_BKP_DR0` (`RTC->BKP0R`): Dành riêng cho cờ kích hoạt DFU Bootloader (`0xDEADBEEF`).
     - `RTC_BKP_DR1` (`RTC->BKP1R`): Cờ xác nhận RTC đã khởi tạo (`0x32F2`).
     - `RTC_BKP_DR2` (`RTC->BKP2R`): Cờ xác nhận đã đồng bộ giờ chuẩn từ Cloud (`0x594E`).
2. **Đồng bộ thời gian tức thời từ Backend qua MQTT (`sync_rtc`):**
   * Backend và Web HMI điều khiển đồng bộ giờ chuẩn qua topic lệnh điều khiển duy nhất:
     - **Topic:** `iot/devices/stm32_hvnn_test_01/command`
     - **Payload:** `{"action": "sync_rtc", "epoch": 1794531600, "iso": "2026-11-14T00:06:00+07:00"}`
   * Khi nhận lệnh:
     - Hàm chuyển đổi nhanh theo thuật toán Howard Hinnant giải mã lịch/thời gian với độ phức tạp $O(1)$ và hỗ trợ năm nhuận chính xác.
     - Thanh ghi phần cứng RTC được nạp giá trị tức thời từ `epoch` hoặc `iso`.
     - STM32 ngay lập tức tiếp tục đếm giờ tiến về phía trước từ mốc vừa đồng bộ.
     - Gửi bản tin sự kiện xác nhận `{"type": "sync_rtc", ...}` lên topic `/events` và cập nhật trường `rtc_time` trong gói `/data`.
3. **Đồng bộ dự phòng qua sóng di động (Cellular NITZ Fallback):**
   * Khi 4G EC600N kết nối mạng thành công, nếu RTC chưa từng được đồng bộ (`!rtc_is_synced()`), firmware tự động đọc giờ trạm BTS qua lệnh `AT+CCLK?` để nạp vào RTC.

---

## 5. Cơ chế Điều khiển Thủy lực & Khóa liên động An toàn (Safety Interlocks)

Để bảo vệ đường ống không bị nổ và máy bơm không bị cháy do chạy quá áp hoặc chạy khô, firmware tích hợp bộ luật khóa liên động cấp phần cứng:

1. **Luật an toàn Bơm (PB4):**
   * Động cơ bơm **CHỈ ĐƯỢC PHÉP CHẠY** khi thỏa mãn đồng thời 2 điều kiện:
     1. Bồn nước còn nước (`tank_ok = true`).
     2. Có **ít nhất 1 van** và **tối đa 3 van** đang mở (`1 <= open_valves <= 3`).
   * Nếu tất cả các van đều đóng mà có lệnh bật bơm $\rightarrow$ Firmware từ chối kích hoạt bơm và gửi cảnh báo `INTERLOCK_TRIPPED`.
2. **Trình tự đóng ngắt thủy lực (Hydraulic Sequencing):**
   * **Khi bật:** Mở các van được yêu cầu trước $\rightarrow$ Trễ ổn định $\rightarrow$ Kích hoạt bật bơm.
   * **Khi tắt:** Tắt bơm trước $\rightarrow$ Đợi áp suất đường ống xả $\rightarrow$ Đóng các van.
3. **Cơ chế dừng khẩn cấp (Emergency Stop):**
   * Hàm `irrigation_emergency_stop()` ngay lập tức ngắt toàn bộ relay bơm và van về mức LOW khi phát hiện cạn bồn hoặc nhận lệnh khẩn cấp từ Web.

---

## 6. Kiến trúc Truyền thông 4G LTE & MQTT (Quectel EC600N)

Firmware tuân thủ 100% tài liệu quy chuẩn tích hợp MQTT tại `docs/README_FIRMWARE_MQTT.md`:

### 6.1 Danh sách Topic MQTT

| Topic | Hướng | QoS | Retain | Nội dung |
|---|---|---|---|---|
| `iot/devices/stm32_hvnn_test_01/status` | Publish | 1 | true | Báo trạng thái kết nối `online` khi vừa kết nối, hoặc `offline` qua LWT (Last Will & Testament) nếu mất sóng. |
| `iot/devices/stm32_hvnn_test_01/data` | Publish | 1 | false | Bản tin Telemetry định kỳ chứa toàn bộ dữ liệu cảm biến thật (AHT30, 4 cảm biến đất, VPD, trạng thái bơm/van, lưu lượng tưới, `rtc_time`). |
| `iot/devices/stm32_hvnn_test_01/events` | Publish | 1 | false | Báo sự kiện phản hồi sau thao tác điều khiển (ví dụ: `command_applied`, `pump_started`, `sync_rtc`). |
| `iot/devices/stm32_hvnn_test_01/command`| Subscribe | 1 | false | Nhận lệnh điều khiển tức thời từ Web/App (bật/tắt bơm, mở van, đổi chế độ auto/manual, và đồng bộ giờ `sync_rtc`). |
| `iot/devices/stm32_hvnn_test_01/config` | Subscribe | 1 | true | Nhận thông số cấu hình tưới (ngưỡng ẩm đất, lịch tưới, thể tích tưới mục tiêu Lít, bù VPD). |

### 6.2 Cơ chế Chống Treo Modem 4G & Tránh Nghẽn Mạng
1. **Hàng đợi sự kiện bất đồng bộ (Circular FIFO Event Queue):**
   * Các sự kiện phản hồi khi nhận lệnh không publish trực tiếp trong ngắt nhận tin (tránh lỗi Re-entrancy gây treo modem).
   * Sự kiện được đẩy vào hàng đợi `s_event_queue` dung lượng `MAX_PENDING_EVENTS = 4`. Vòng lặp `main()` sẽ tuần tự lấy từng gói ra gửi lên MQTT an toàn. Nếu hàng đợi đầy, sự kiện cũ nhất sẽ tự động nhường chỗ cho sự kiện mới nhất.
2. **Bộ làm nguội chống bắn tin liên tiếp (`MIN_TELEMETRY_INTERVAL_MS = 1500ms`):**
   * Khi người dùng click nút điều khiển liên tục trên Web, cờ yêu cầu gửi trạng thái được kích hoạt. Bộ đếm Cooldown 1.5s sẽ gom tất cả các thao tác bấm nhanh lại thành 1 gói tin Telemetry duy nhất gửi lên server, giảm tải băng thông 4G.
3. **Chu kỳ Telemetry định kỳ (`TELEMETRY_INTERVAL_MS = 30000ms`):**
   * Định kỳ 30 giây gửi 1 gói dữ liệu cảm biến tổng hợp lên broker.
4. **Xử lý Khởi động lại nóng (Hot-Reboot Idempotence):**
   * Khi STM32 bị reset nhưng module EC600N vẫn đang có nguồn, driver tự động phát hiện PDP context đang hoạt động để bỏ qua bước cấu hình lại APN, đồng thời gửi lệnh `AT+QMTCLOSE=1` dọn sạch socket cũ trước khi mở socket mới, giúp hệ thống kết nối lại trong vòng chưa đầy 3 giây.

---

## 7. Hướng dẫn Biên dịch & Nạp Firmware

### 7.1 Yêu cầu công cụ
* Trình biên dịch: `arm-none-eabi-gcc` (phiên bản 10 trở lên).
* Hệ thống sinh mã: `CMake` (tối thiểu 3.22) & `Ninja`.
* Công cụ nạp: `STM32CubeProgrammer` hoặc `dfu-util`.

### 7.2 Lệnh biên dịch
Mở terminal tại thư mục gốc của project:
```powershell
# Biên dịch phiên bản Debug
cmake --build firmware_stm32/build/Debug
```
Đầu ra sau khi biên dịch:
* File ELF: `firmware_stm32/build/Debug/firmware.elf`
* File Binary: `firmware_stm32/build/Debug/firmware.bin`

### 7.3 Hướng dẫn nạp firmware không cần bấm nút (Software DFU Jump)
1. Cắm cáp Micro-USB từ board STM32 vào máy tính.
2. Mở Serial Terminal (Baudrate 115200) kết nối tới cổng COM của board.
3. Gõ lệnh:
   ```text
   dfu
   ```
4. STM32 sẽ tự động khởi động lại và xuất hiện thiết bị `STM32 BOOTLOADER` trên Windows Device Manager.
5. Mở phần mềm **STM32CubeProgrammer**:
   * Mục **Port** chọn **USB**.
   * Bấm nút **Connect**.
   * Chọn file `firmware.bin` và bấm **Download** để nạp code hoàn tất!
   *(Hoặc nạp bằng lệnh: `dfu-util -a 0 -s 0x08000000:leave -D firmware_stm32/build/Debug/firmware.bin`)*

---

## 8. Cơ chế Tưới Tự Động (Auto Mode Engine)

Khi thiết bị nhận lệnh `{"action": "set_mode", "mode": "auto"}` hoặc khởi động ở chế độ Auto, chu trình tính toán vật lý `irrigation_step_physics()` sẽ đánh giá các điều kiện độc lập cho 3 hàng cây định kỳ mỗi 100ms:

1. **Hàng A (Row 1 — Đối chứng theo Lịch RTC):**
   * Sử dụng giờ thực từ RTC phần cứng (`sTime.Hours` và `sTime.Minutes`) so sánh với `scheduleHour[0..1]` và `scheduleMinute[0..1]`.
   * Cơ chế chốt (Latch): Đảm bảo chỉ kích hoạt tưới đúng 1 lần duy nhất cho mỗi khung giờ đặt trước.
   * Dừng tưới theo 2 chế độ (`row1Mode`):
     - `"duration"`: Tự động đóng van khi chạy đủ `row1DurationSec` giây.
     - `"volume"`: Tự động đóng van khi tích lũy đủ thể tích `targetL[0]` lít.
     - Bảo vệ quá thời gian `maxSeconds[0]`.
2. **Hàng B (Row 2 — Cảm biến Độ ẩm Đất B1 + B2):**
   * Kích hoạt mở van khi độ ẩm trung bình $\text{Avg}_B = \frac{S_1 + S_2}{2} < \text{low}[0]$.
   * Dừng tưới khi $\text{Avg}_B \ge \text{high}[0]$, hoặc đạt `targetL[1]` lít, hoặc vượt quá `maxSeconds[1]`.
   * Sau khi tưới xong, chuyển sang trạng thái ngâm nước (`ROW_MODE_SOAKING`) đếm lùi `soakSeconds[0]` giây trước khi trở lại sẵn sàng (`ROW_MODE_IDLE`).
3. **Hàng C (Row 3 — Cảm biến Độ ẩm Đất C1 + C2 + Bù Khí Hậu VPD):**
   * Đọc liên tục nhiệt độ & độ ẩm không khí từ AHT30, tính toán $VPD$.
   * Nếu $VPD \ge \text{vpdHot}$ (trời khô nóng), tự động cộng thêm $\text{vpdThresholdBoost}$ vào ngưỡng bật và tăng thể tích mục tiêu lên $(1 + \text{vpdVolumeBoost}) \times \text{targetL}[2]$.
   * Tự động hoàn tất và phục hồi qua bộ đếm ngâm nước `soakSeconds[1]`.
4. **Khóa liên động Bơm & Xuất Bản Tin Sự Kiện (`/events`):**
   * Khi có bất kỳ van nào mở trong chế độ Auto $\rightarrow$ Bơm tự động bật đồng thời gửi sự kiện `auto_start`.
   * Khi tất cả các van đã hoàn thành chu kỳ tưới $\rightarrow$ Bơm tự động ngắt an toàn và gửi sự kiện `pump_off` lên topic `/events`.

---

## 9. Bộ Công Cụ Kiểm Thử Tự Động (Python Test Suite)

Trong thư mục `firmware_stm32/` tích hợp sẵn bộ kiểm thử tự động toàn diện bằng Python:

### 9.1 Lệnh chạy nhanh qua bộ điều phối (`test_firmware.py`)
Mở terminal tại thư mục `firmware_stm32/`:
```powershell
# 1. Kiểm thử logic offline (không cần cắm mạch, chạy cực nhanh)
python test_firmware.py unit

# 2. Kiểm thử phần cứng qua cổng USB CDC Virtual COM (tự động nhận diện cổng)
python test_firmware.py serial
python test_firmware.py serial --port COM3

# 3. Mở Serial Monitor tương tác gõ lệnh trực tiếp
python test_firmware.py monitor

# 4. Kiểm thử End-to-End qua mạng 4G LTE & MQTT Broker EMQX
python test_firmware.py mqtt

# 5. Mở màn hình giám sát Telemetry & Events thời gian thực từ Cloud
python test_firmware.py mqtt-monitor

# 6. Đồng bộ tức thời giờ máy tính PC sang RTC STM32 qua MQTT
python test_firmware.py sync-rtc
```

### 9.2 Chi tiết các file kiểm thử
1. **`test_firmware_unit.py` (Unit Test Offline):**
   * Xác thực công thức toán học $VPD$ chuẩn xác theo bảng nhiệt ẩm.
   * Kiểm tra chuyển đổi ADC thô sang % độ ẩm đất theo các ngưỡng hiệu chuẩn `soilDry`/`soilWet`.
   * Kiểm tra thuật toán lọc 16 mẫu Trimmed Mean và bộ lọc thông thấp EMA.
   * Kiểm tra logic khóa liên động an toàn thủy lực Bơm - Van.
   * Kiểm tra logic tưới tự động (Hàng 1 theo RTC Latch, Hàng 2 theo ngưỡng ẩm, Hàng 3 theo bù VPD).
   * Kiểm tra cấu trúc JSON schema cho `/data` và `/events`.
2. **`test_firmware_serial.py` (Hardware In-the-Loop Test via USB CDC):**
   * Tự động quét cổng COM có VID:PID của STM32 (`0483:5740`).
   * Kiểm tra và đo đạc phản hồi lệnh `help`, `status`, `time`, `debug`, `normal`.
   * Kiểm tra luồng dữ liệu 4 cảm biến đất, AHT30 và RTC.
   * Hỗ trợ cờ `--test-dfu` để tự động kích hoạt bootloader nạp ROM.
3. **`test_firmware_mqtt.py` (End-to-End Cloud MQTT Test):**
   * Kết nối tới Broker EMQX (Port 8883 MQTTS TLS 1.2).
   * Kiểm tra gói tin `/status` (`online`/`offline`).
   * Phân tích và xác thực gói `/data` (đầy đủ các trường `seq`, `rtc_time`, `sensors`, `actuators`).
   * Gửi lệnh `sync_rtc`, `set_mode`, `start`/`stop` van và xác thực phản hồi sự kiện `/events`.
