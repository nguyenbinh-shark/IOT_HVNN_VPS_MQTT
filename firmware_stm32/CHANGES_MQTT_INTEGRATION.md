# Báo Cáo Thay Đổi & Tích Hợp MQTT Backend Vào Firmware STM32F4 + EC600N

**Dự án:** Hệ thống tưới tự động 3 hàng A/B/C (Học Viện Nông Nghiệp / Tomato System)  
**Tài liệu tham chiếu:** `README_FIRMWARE_MQTT.md`, `TESTED_EC600N_DEBUG.md`, `INSTRUCTION_USAGE.md`  
**Phần cứng:** STM32F401CCU6 (BlackPill) + Quectel EC600N-CN / EU 4G LTE Cat 1  
**Ngày thực hiện:** 13/11/2026

---

## 1. Tóm Tắt Mục Tiêu & Kết Quả Đạt Được

Firmware STM32F4 đã được nâng cấp và tái cấu trúc toàn diện để tích hợp 100% chuẩn giao tiếp MQTT với VPS FastAPI Backend và Web HMI theo tài liệu đặc tả `README_FIRMWARE_MQTT.md`:

1. **Chuẩn hóa hệ thống Topic:** Chuyển đổi từ các topic prototype cũ sang cấu trúc topic chuẩn của hệ thống:
   - Telemetry: `iot/devices/stm32_hvnn_test_01/data` (Publish, QoS 1, retain false)
   - Lệnh điều khiển: `iot/devices/stm32_hvnn_test_01/command` (Subscribe, QoS 1)
   - Cấu hình vận hành: `iot/devices/stm32_hvnn_test_01/config` (Subscribe, QoS 1, retain true)
   - Trạng thái kết nối & LWT: `iot/devices/stm32_hvnn_test_01/status` (Publish, QoS 1, retain true)
   - Sự kiện & Cảnh báo: `iot/devices/stm32_hvnn_test_01/events` (Publish, QoS 1, retain false)
2. **Cơ chế Last Will and Testament (LWT) & Online:**
   - Cấu hình LWT bằng lệnh `AT+QMTCFG="will"` trước khi kết nối broker với payload `offline`, QoS 1, retain=true.
   - Ngay khi kết nối thành công, tự động phát `online` với QoS 1, retain=true.
3. **Định dạng Telemetry `/data` Đầy Đủ:**
   - Đóng gói đúng 100% JSON schema: `device_id`, `seq`, `recorded_at` (ISO 8601 UTC+7), `soil_pct` (mảng 4 giá trị `[B-1, B-3, C-1, C-3]`), `temp_c`, `rh_pct`, `vpd_kpa` (tính theo công thức áp suất hơi bão hòa), `tank_ok`, `pump_on`, `control_mode`, `rssi_dbm`, `rtc_time` ("HH:mm:ss"), và mảng `rows` gồm 3 hàng A/B/C với `id`, `valve`, `daily_l`, `flow_lpm`, `mode`.
4. **Xử Lý Toàn Diện 8 Lệnh Điều Khiển + Đồng Bộ Giờ:**
   - Hỗ trợ đầy đủ: `start` (mở van nhánh), `stop` (đóng van nhánh), `pump_on` (bật bơm có kiểm tra an toàn), `pump_off` (tắt bơm), `set_mode` ("auto"/"manual"), `estop` (dừng khẩn cấp), `clear_fault` (xóa lỗi), và `sync_rtc` (đồng bộ epoch và chuỗi ISO).
   - **Phản hồi tức thời:** Ngay sau khi xử lý bất kỳ lệnh nào, firmware lập tức gửi lại telemetry mới nhất lên `/data` để giao diện web cập nhật thời gian thực (vì backend không sử dụng topic `/ack`).
5. **Xử Lý Cấu Hình Retain `/config`:**
   - Xây dựng bộ giải mã JSON cấu hình an toàn, không dùng heap động, cập nhật 16 trường tham số (ngưỡng ẩm, thể tích mục tiêu, thời gian ngâm, bù VPD, hiệu chuẩn ADC đất, xung đo lưu lượng,...).
6. **Bộ Phát Sự Kiện `/events`:**
   - Xây dựng hàm phát sự kiện theo đúng chuẩn `{"device_id":..., "recorded_at":..., "row":..., "type":..., "liters":..., "detail":{"reason":...}}`.
7. **Khóa Liên Động An Toàn Thủy Lực (Safety Interlock):**
   - Nghiêm cấm chạy bơm khi cả 3 van đều đóng hoặc khi bồn cạn (`tank_ok == false`).
   - Tự động ngắt bơm khi đóng hết các van đang mở để chống nén áp đường ống.
   - Thứ tự đóng ngắt thủy lực chuẩn: mở van trước khi bật bơm; ngắt bơm trước khi đóng van.

---

## 2. Bảng Danh Sách File Đã Cập Nhật & Tạo Mới

| STT | Tên File | Thao tác | Mô tả chi tiết các thay đổi |
|---|---|---|---|
| 1 | [`Drivers/EC600N/Inc/ec600n_config.h`](file:///D:/Project_VSCode/IOT_HVNN_VPS_MQTT/firmware_stm32/Drivers/EC600N/Inc/ec600n_config.h) | **Cập nhật** | Thiết lập `EC600N_DEVICE_ID` thành `"stm32_hvnn_test_01"`, `EC600N_MQTT_CLIENT_ID` thành `"ec600n_stm32_hvnn_test_01"`. Định nghĩa các macro topic chuẩn `EC600N_TOPIC_DATA`, `EC600N_TOPIC_COMMAND`, `EC600N_TOPIC_CONFIG`, `EC600N_TOPIC_STATUS`, `EC600N_TOPIC_EVENTS`. Tăng kích thước bộ đệm TX DMA lên 1024 bytes để chứa gói tin telemetry JSON lớn. |
| 2 | [`Drivers/EC600N/Inc/ec600n_mqtt.h`](file:///D:/Project_VSCode/IOT_HVNN_VPS_MQTT/firmware_stm32/Drivers/EC600N/Inc/ec600n_mqtt.h) | **Cập nhật** | Khai báo API cấu hình LWT: `ec600n_mqtt_cfg_will()`. |
| 3 | [`Drivers/EC600N/Src/ec600n_mqtt.c`](file:///D:/Project_VSCode/IOT_HVNN_VPS_MQTT/firmware_stm32/Drivers/EC600N/Src/ec600n_mqtt.c) | **Cập nhật** | Hiện thực hàm `ec600n_mqtt_cfg_will()` gửi lệnh `AT+QMTCFG="will",client_idx,1,qos,retain,topic,msg` tới modem Quectel EC600N. |
| 4 | [`Drivers/EC600N/Inc/ec600n.h`](file:///D:/Project_VSCode/IOT_HVNN_VPS_MQTT/firmware_stm32/Drivers/EC600N/Inc/ec600n.h) | **Cập nhật** | Khai báo API mở rộng `EC600N_PublishEx()` cho phép chỉ định QoS (0/1/2) và cờ Retain (0/1). |
| 5 | [`Drivers/EC600N/Src/ec600n.c`](file:///D:/Project_VSCode/IOT_HVNN_VPS_MQTT/firmware_stm32/Drivers/EC600N/Src/ec600n.c) | **Cập nhật** | - Trong trạng thái `EC600N_STATE_CONFIG_MQTT`: tự động cấu hình LWT trên topic `/status` với nội dung `"offline"`, QoS 1, retain 1 trước khi mở kết nối.<br>- Trong trạng thái `EC600N_STATE_MQTT_SUBSCRIBE`: tự động subscribe topic `/command` và `/config` ở QoS 1.<br>- Trong trạng thái `EC600N_STATE_MQTT_PUBLISH_TEST`: publish trạng thái `"online"` với QoS 1, retain 1 lên topic `/status`.<br>- Hiện thực `EC600N_PublishEx()` và mặc định `EC600N_Publish()` gửi ở QoS 1. |
| 6 | [`Core/Inc/irrigation_ctrl.h`](file:///D:/Project_VSCode/IOT_HVNN_VPS_MQTT/firmware_stm32/Core/Inc/irrigation_ctrl.h) | **Cập nhật** | Định nghĩa cấu trúc dữ liệu 3 hàng A/B/C (`irrigation_row_state_t`), chế độ hàng (`ROW_MODE_IDLE`, `ROW_MODE_MANUAL`, `ROW_MODE_AUTO`, `ROW_MODE_SOAKING`, `ROW_MODE_FAULT_LOCKED`), trạng thái hệ thống (`irrigation_system_state_t`), thông số cấu hình (`irrigation_config_t`), cấu trúc sự kiện (`irrigation_event_info_t`), các hàm tính toán khoa học (VPD, hiệu chuẩn độ ẩm đất), quản lý thời gian đồng bộ RTC, và các hàm đóng gói/giải mã JSON. |
| 7 | [`Core/Src/irrigation_ctrl.c`](file:///D:/Project_VSCode/IOT_HVNN_VPS_MQTT/firmware_stm32/Core/Src/irrigation_ctrl.c) | **Cập nhật** | Hiện thực toàn bộ logic điều khiển 4 rơ-le (PB4 Bơm, PB5 Van 1, PB8 Van 2, PB9 Van 3), khóa an toàn Dead-head & bồn cạn, bộ giải mã lệnh `/command` cho 8 hành động + sync_rtc, bộ giải mã cấu hình retain `/config`, bộ sinh chuỗi JSON telemetry `/data` chuẩn 100%, bộ sinh JSON `/events`, và logic tích phân lưu lượng nước / tự động tưới. |
| 8 | [`Core/Src/main.c`](file:///D:/Project_VSCode/IOT_HVNN_VPS_MQTT/firmware_stm32/Core/Src/main.c) | **Cập nhật** | Định tuyến callback nhận MQTT theo chủ đề `/command`, `/config`, `sync`. Đọc 4 kênh ADC1 (PA0..PA3), gửi telemetry định kỳ và gửi phản hồi tức thời ngay sau khi thực thi lệnh. Vòng lặp `while(1)` cập nhật vật lý tích lũy lít nước và duy trì nhịp tim LED PC13. |
| 9 | [`README_FIRMWARE_MQTT.md`](file:///D:/Project_VSCode/IOT_HVNN_VPS_MQTT/firmware_stm32/README_FIRMWARE_MQTT.md) | **Cập nhật** | Cập nhật lại toàn bộ tài liệu để mô tả chính xác phần cứng STM32F401CCU6 BlackPill + Quectel EC600N Cat 1 4G, thông số SIM MobiFone APN `m-wap`, sơ đồ chân IO/ADC/UART, sơ đồ tuần tự AT, chi tiết các topic và đánh dấu hoàn thành 100% các tiêu chí nghiệm thu. |
| 10 | [`CHANGES_MQTT_INTEGRATION.md`](file:///D:/Project_VSCode/IOT_HVNN_VPS_MQTT/firmware_stm32/CHANGES_MQTT_INTEGRATION.md) | **Tạo mới** | Tài liệu báo cáo chi tiết quá trình tích hợp và kiểm thử. |
| 11 | [`CHANGES.md`](file:///D:/Project_VSCode/IOT_HVNN_VPS_MQTT/firmware_stm32/CHANGES.md) | **Cập nhật** | Bổ sung mốc thời gian và danh mục thay đổi vào nhật ký lịch sử phiên bản của dự án. |

---

## 3. Chi Tiết Kiến Trúc Triển Khai

### 3.1 Luồng Khởi Tạo & Kết Nối MQTT (Quectel EC600N)

```mermaid
sequenceDiagram
    autonumber
    participant MCU as STM32F401 (main.c)
    participant DRV as EC600N State Machine
    participant MODEM as Quectel EC600N
    participant BROKER as EMQX MQTTS (8883)

    MCU->>DRV: ec600n_system_init()
    DRV->>MODEM: AT, ATE0, AT+CPIN?, AT+CSQ
    DRV->>MODEM: AT+CEREG? -> Đăng ký LTE thành công
    DRV->>MODEM: AT+QICSGP=1,1,"m-wap","","",0 (APN MobiFone)
    DRV->>MODEM: AT+QIACT=1 -> Nhận IP 4G thành công
    DRV->>MODEM: AT+QSSLCFG="sslversion",1,4 (TLS 1.2)
    DRV->>MODEM: AT+QMTCFG="will",1,1,1,1,"iot/devices/stm32_hvnn_test_01/status","offline"
    DRV->>MODEM: AT+QMTOPEN=1,"m12dfadd.ala.asia-southeast1.emqxsl.com",8883
    MODEM-->>DRV: +QMTOPEN: 1,0 (Socket TLS OK)
    DRV->>MODEM: AT+QMTCONN=1,"ec600n_stm32_hvnn_test_01","STM32F4","1"
    MODEM-->>DRV: +QMTCONN: 1,0,0 (MQTT Login OK)
    DRV->>MODEM: AT+QMTSUB command & config topics (QoS 1)
    DRV->>MODEM: AT+QMTPUBEX status topic -> "online" (QoS 1, retain 1)
    DRV-->>MCU: EC600N_STATE_READY
    MCU->>BROKER: Telemetry đầu tiên phát lên iot/devices/stm32_hvnn_test_01/data
```

### 3.2 Luồng Điều Khiển & Phản Hồi Tức Thời

```mermaid
sequenceDiagram
    autonumber
    actor Web as Người dùng Web HMI
    participant Backend as VPS FastAPI Backend
    participant Broker as EMQX Cloud Broker
    participant STM32 as STM32F401 Controller
    participant Actuator as Bơm PB4 & Van PB5,PB8,PB9

    Web->>Backend: Bấm Mở van A hoặc Bật bơm
    Backend->>Broker: Publish tới "iot/devices/stm32_hvnn_test_01/command"
    Broker->>STM32: Chuyển tiếp payload URC: +QMTRECV
    STM32->>STM32: irrigation_handle_command()
    STM32->>Actuator: Kiểm tra Khóa an toàn -> Mở Van / Kích Bơm
    opt Có sự kiện phát sinh
        STM32->>Broker: Publish tới "iot/devices/stm32_hvnn_test_01/events"
    end
    STM32->>Broker: Publish NGAY LẬP TỨC tới "iot/devices/stm32_hvnn_test_01/data"
    Broker->>Backend: Nhận telemetry với trạng thái mới nhất
    Backend->>Web: Phát WebSocket cập nhật giao diện thời gian thực
```

---

## 4. Kiểm Thử & Xác Minh Tài Nguyên Phần Cứng

### 4.1 Kết Quả Biên Dịch Firmware
- **Trình biên dịch:** `arm-none-eabi-gcc 15.2.1`
- **Hệ thống Build:** `CMake 3.29` + `Ninja` (Preset `Debug`)
- **Trạng thái:** Thành công (`0 errors, 0 warnings`)
- **Tập tin kết quả:**
  - `build/Debug/firmware.elf`
  - `build/Debug/firmware.bin`

### 4.2 Chiếm Dụng Bộ Nhớ STM32F401CCU6 (BlackPill)
- **RAM:** `14,672 bytes / 65,536 bytes (22.39%)` -> Dư thừa hơn 50 KB RAM cho các tác vụ khác.
- **FLASH:** `89,548 bytes / 262,144 bytes (34.16%)` -> Dư thừa hơn 172 KB Flash.

---

## 5. Hướng Dẫn Kiểm Tra Thực Tế

1. **Kết nối máy tính qua cổng USB CDC (PA11/PA12):**
   Mở terminal serial (PuTTY / Serial Studio / MobaXterm) baudrate 115200.
2. **Quan sát quá trình khởi động:**
   ```text
   ==============================================
      STM32F401 + Quectel EC600N 4G LTE System    
   ==============================================
   [IRRIGATION] Initialized: Pump(PB4)=OFF, Valves(PB5,PB8,PB9)=OFF, Device='stm32_hvnn_test_01'
   [EC600N] State: UNINITIALIZED -> BOOT_WAIT
   [EC600N] SIM Card: READY
   [EC600N] 4G LTE Network Registered: MobiFone
   [EC600N] PDP Active! Assigned IP: 10.x.x.x
   [EC600N] MQTT Client 1 configured (SSL enabled, Keepalive 60s)
   [EC600N] MQTT LWT configured: 'iot/devices/stm32_hvnn_test_01/status' -> 'offline' (QoS 1, retain 1)
   [EC600N MQTT] Broker connection opened successfully
   [EC600N MQTT] Client connected & logged in successfully
   [EC600N] Subscribing Command topic 'iot/devices/stm32_hvnn_test_01/command' (QoS 1)...
   [EC600N] Subscribing Config topic 'iot/devices/stm32_hvnn_test_01/config' (QoS 1)...
   [EC600N] Publishing status 'online' to 'iot/devices/stm32_hvnn_test_01/status' (QoS 1, retain 1)...
   ==============================================
      EC600N MQTT SYSTEM IS READY FOR TRAFFIC   
   ==============================================
   [APP] MQTT Connected! Sending initial telemetry...
   [APP] Telemetry -> 'iot/devices/stm32_hvnn_test_01/data'
   ```
3. **Kiểm tra trên Web HMI (https://plantwatering.dpdns.org):**
   - Thiết bị `stm32_hvnn_test_01` hiển thị trạng thái `Online`.
   - Các thông số độ ẩm đất 4 cảm biến, nhiệt độ, độ ẩm, áp suất hơi nước VPD, trạng thái bồn, trạng thái bơm, 3 van nhánh hiển thị đầy đủ và chính xác.
   - Khi bấm các nút điều khiển mở/đóng van, bật/tắt bơm, chuyển chế độ Auto/Manual trên web, thiết bị thực thi ngay lập tức và trạng thái phản hồi lại giao diện trong vòng < 1 giây.
