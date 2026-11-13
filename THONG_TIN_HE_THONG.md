# 📋 TỔNG HỢP TOÀN BỘ THÔNG TIN HỆ THỐNG, TÀI KHOẢN, API & KẾT NỐI

Tài liệu này lưu trữ toàn bộ các thông tin đăng nhập, địa chỉ kết nối, cấu hình MQTT Broker, Cloudflare Tunnel, VPS và danh mục REST API / WebSocket của dự án **Hệ Thống Tưới Cà Chua Tự Động 3 Hàng**.

---

## 🌐 1. Tên Miền & Đường Hầm Cloudflare (Zero Trust Tunnel)

* **Tên miền chính (Web HMI):** [`https://plantwatering.dpdns.org`](https://plantwatering.dpdns.org)
* **Tên miền phụ (SSH):** `ssh.plantwatering.dpdns.org`
* **Nhà cung cấp tên miền:** DigitalPlat FreeDomain ([https://dash.domain.digitalplat.org](https://dash.domain.digitalplat.org))
* **Cloudflare Nameservers đã ủy quyền:**
  * `benedict.ns.cloudflare.com`
  * `ryleigh.ns.cloudflare.com`
* **Cloudflare Zero Trust Tunnel:**
  * **Tên Tunnel:** `plantwatering`
  * **Tunnel ID:** `86cda228-5735-40fb-9a61-98e4a2ea06f5`
  * **Định tuyến Route 1 (Web HMI):** `plantwatering.dpdns.org` ➔ `http://localhost:10000`
  * **Định tuyến Route 2 (SSH VS Code):** `ssh.plantwatering.dpdns.org` ➔ `ssh://localhost:22`

---

## 🖥️ 2. Máy Chủ VPS Windows 10 & Truy Cập SSH

* **Tên máy VPS:** `DESKTOP-T40KHJ4`
* **Hệ điều hành:** Windows 10 Pro (Mạng IP NAT nội bộ)
* **Thư mục dự án trên VPS:** `C:\backend`
* **Tác vụ chạy ngầm 24/7:** Windows Scheduled Task **`TomatoBackend`** (kích hoạt ngầm qua `C:\backend\run-background.vbs`, tự khởi động cùng máy `AtStartup` bằng tài khoản `SYSTEM`).
* **Dịch vụ SSH:** OpenSSH for Windows (Cổng 22, dịch vụ `sshd` chạy tự động).
* **Khóa SSH Public Key đã nạp vào VPS:**
  ```text
  ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIP/qS/bUiaKjNZuZt3PWH9zGhym2PiDv4Aov/L84bMMq trannguyenbinh.shark@gmail.com
  ```
* **Cấu hình SSH Client trên máy cá nhân (`~/.ssh/config`):**
  ```sshconfig
  Host vps-tomato
    HostName ssh.plantwatering.dpdns.org
    User Administrator
    IdentityFile ~/.ssh/id_ed25519
    ProxyCommand "C:\Program Files (x86)\cloudflared\cloudflared.exe" access ssh --hostname %h
  ```

---

## 🔑 3. Tài Khoản Đăng Nhập Web HMI (Phân Quyền 3 Bậc)

Đăng nhập tại: [https://plantwatering.dpdns.org](https://plantwatering.dpdns.org)

| Tên đăng nhập | Mật khẩu | Bậc (Role) | Phạm vi quyền hạn |
| :--- | :--- | :---: | :--- |
| **`admin`** | **`1111`** | `admin` | **Toàn quyền Quản trị**: Bật/tắt bơm & 3 van, đổi chế độ `AUTO`/`THỦ CÔNG`, chỉnh ngưỡng độ ẩm/lưu lượng, lưu cấu hình vào Flash STM32, quản lý thêm/xóa/sửa người dùng (`/users`). |
| **`user`** | **`2222`** | `user` | **Vận hành**: Đổi chế độ, mở/đóng van, bật/tắt bơm màng, dừng khẩn cấp E-STOP, xóa cờ lỗi, đồng bộ đồng hồ RTC DS3231. |
| **`guest`** *(hoặc `gues`)* | **`3333`** | `guest` | **Chỉ xem**: Theo dõi sơ đồ thủy lực, chỉ số độ ẩm 4 chậu, biểu đồ xu hướng, thời tiết (khóa các nút bấm điều khiển). |

> **Ghi chú bảo mật:** Hệ thống sử dụng JWT Bearer Token với thuật toán mã hóa `HS256`. Token có hiệu lực 24 giờ.

---

## 📡 4. Cụm MQTT Broker (EMQX Cloud Serverless)

* **Nhà cung cấp:** EMQX Cloud ([https://cloud-intl.emqx.com](https://cloud-intl.emqx.com))
* **Tên triển khai (Deployment Name):** `deployment-m12dfadd`
* **Mã triển khai (Deployment ID):** `m12dfadd`
* **Địa chỉ Broker (Host):** `m12dfadd.ala.asia-southeast1.emqxsl.com`
* **Cổng kết nối:**
  * **Cổng MQTT over TLS/SSL:** `8883` *(Bắt buộc bật SSL/TLS trên Backend & Module 4G A7670C/ESP32)*
  * **Cổng WebSocket over TLS/SSL:** `8084`
* **Tài khoản xác thực MQTT:**
  * **Username:** `tomato`
  * **Password:** `tomato`
* **Mã thiết bị mặc định (`device_id`):** `stm32_01` (hoặc `stm32_hvnn_test_01`)
* **File lưu sẵn cho vi điều khiển:** `firmware/include/secrets.h`

---

## 📮 5. Cây Topic MQTT Đang Sử Dụng

| Hướng dữ liệu | Topic chính | Topic tương thích | QoS / Retain | Ý nghĩa |
| :--- | :--- | :--- | :---: | :--- |
| **Thiết bị ➔ Server** | `iot/devices/{device_id}/data` | `tomato_sys/{device_id}/telemetry` | QoS `1` | Dữ liệu định kỳ: độ ẩm 4 chậu (`soil_pct`), nhiệt độ (`temp_c`), độ ẩm (`rh_pct`), `vpd_kpa`, 3 van (`rows`), bơm (`pump_on`), `rtc_time`, `rssi_dbm`. |
| **Thiết bị ➔ Server** | `iot/devices/{device_id}/events` | `tomato_sys/{device_id}/events` | QoS `1` | Báo cáo sự kiện (`auto_start`, `manual_start`, `pump_on`, `ERROR_NO_FLOW`, `ERROR_VALVE_LEAK`, `tank_empty`). |
| **Thiết bị ➔ Server** | `iot/devices/{device_id}/status` | `tomato_sys/{device_id}/status` | QoS `1`, Retain | Trạng thái sống: `"online"` khi kết nối, Last Will (LWT) `"offline"` khi mất sóng 4G. |
| **Server ➔ Thiết bị** | `iot/devices/{device_id}/command` | — | QoS `1` | Lệnh điều khiển tức thời: `start`, `stop`, `pump_on`, `pump_off`, `set_mode`, `estop`, `clear_fault`, `sync_rtc`. |
| **Server ➔ Thiết bị** | `iot/devices/{device_id}/config` | — | QoS `1`, Retain | Gửi cấu hình ngưỡng độ ẩm, lịch tưới để lưu Flash STM32. |

---

## 🚀 6. Danh Mục REST API & WebSocket Endpoints

* **Base URL:** `https://plantwatering.dpdns.org`

### 6.1. Nhóm Hệ Thống & Giao Diện
* `GET /`: Giao diện Web HMI 2.0 (React 19, Tailwind CSS).
* `GET /health`: Trả về trạng thái chi tiết của Backend, Database, kết nối EMQX Cloud và số lượng client WebSocket đang kết nối.
* `GET /docs`: Swagger UI tương tác & kiểm thử trực tiếp các API.
* `GET /docs/table`: Bảng mô tả chi tiết lược đồ các bảng cơ sở dữ liệu (SQLite).
* `WS /ws/sensor_data`: Kênh WebSocket nhận dữ liệu cảm biến thời gian thực cho Web HMI.

### 6.2. Nhóm Xác Thực & Tài Khoản
* `POST /login`: Đăng nhập bằng Form Data (`username`, `password`) nhận về JWT Token.
* `GET /users`: Danh sách tài khoản (chỉ `admin`).
* `POST /users`: Tạo người dùng mới (chỉ `admin`).
* `PUT /users/{user_id}/role`: Cập nhật nâng/hạ bậc người dùng (chỉ `admin`).

### 6.3. Nhóm Thiết Bị & Điều Khiển
* `GET /devices`: Lấy danh sách thiết bị và trạng thái mới nhất.
* `POST /devices/{device_id}/control`: Gửi lệnh điều khiển van, bơm, chế độ (chỉ `admin` và `user`).
* `GET /devices/{device_id}/config`: Đọc cấu hình ngưỡng tưới hiện tại.
* `POST /devices/{device_id}/config`: Cập nhật cấu hình ngưỡng và đẩy xuống STM32 qua MQTT (chỉ `admin`).
* `GET /devices/{device_id}/history`: Lấy dữ liệu lịch sử độ ẩm, lưu lượng để vẽ biểu đồ.
* `GET /alerts`: Lấy danh sách sự cố và cảnh báo hệ thống.
* `GET /weather`: Lấy dữ liệu thời tiết thực tế & dự báo 4 ngày tự động qua API Open-Meteo.

---

## ☁️ 7. Kênh Dự Phòng Failover (Cloudflare Worker D1)
* **Kênh phụ (REST Failover khi MQTT mất mạng):**
  * **Host:** `automatic-plant-watering-api.datahub-shark.workers.dev`
  * **Port:** `443` (HTTPS)
  * **Mã thiết bị:** `stm32_01`
