# Hệ Thống Tưới Cà Chua Tự Động 3 Hàng (STM32 + Module 4G + VPS Windows 10 MQTT)

Dự án IoT nông nghiệp thông minh điều khiển và giám sát mô hình **3 hàng cà chua × 4 chậu (12 chậu: `A-1..A-4`, `B-1..B-4`, `C-1..C-4`)** theo thời gian thực qua **MQTT + FastAPI WebSocket + React Web HMI**, triển khai trực tiếp trên **VPS Windows 10** qua **Cloudflare Zero Trust Tunnel** và tên miền **`plantwatering.dpdns.org`**.

---

## 🌐 1. Địa Chỉ Truy Cập Hệ Thống Đang Hoạt Động (Live)

| Thành phần | Địa chỉ truy cập / Kết nối | Ghi chú |
| :--- | :--- | :--- |
| **Web HMI 2.0 (HTTPS)** | [https://plantwatering.dpdns.org](https://plantwatering.dpdns.org) | Giao diện điều khiển & giám sát trực quan |
| **Swagger API Docs** | [https://plantwatering.dpdns.org/docs](https://plantwatering.dpdns.org/docs) | Tài liệu kiểm thử REST API tương tác |
| **Database Schema** | [https://plantwatering.dpdns.org/docs/table](https://plantwatering.dpdns.org/docs/table) | Trực quan hóa cấu trúc bảng SQLite |
| **Health Check API** | [https://plantwatering.dpdns.org/health](https://plantwatering.dpdns.org/health) | Trạng thái Backend & kết nối MQTT |
| **VS Code Remote-SSH** | `ssh.plantwatering.dpdns.org:22` | Host alias: `vps-tomato` (qua `cloudflared`) |
| **MQTT Broker (EMQX Cloud)** | `m12dfadd.ala.asia-southeast1.emqxsl.com:8883` | TLS/SSL, User: `tomato`, Pass: `tomato` |

---

## 🔑 2. Tài Khoản Đăng Nhập Web HMI (Phân Quyền 3 Bậc)

Đăng nhập trực tiếp bằng **Tên đăng nhập** (không cần email) trên giao diện Web:

| Tên đăng nhập | Mật khẩu | Bậc | Quyền hạn |
| :--- | :--- | :---: | :--- |
| **`admin`** | **`1111`** | `admin` | **Toàn quyền**: Bật/tắt bơm & 3 van, đổi chế độ `AUTO`/`THỦ CÔNG`, đổi ngưỡng tưới, lưu cấu hình Flash STM32, quản lý tài khoản (`/users`). |
| **`user`** | **`2222`** | `user` | **Vận hành**: Mở/đóng van, bật/tắt bơm, chuyển chế độ, E-STOP, xóa lỗi, đồng bộ RTC; chỉ xem thông số cài đặt. |
| **`guest`** *(hoặc `gues`)* | **`3333`** | `guest` | **Chỉ xem**: Theo dõi sơ đồ thủy lực, độ ẩm 4 chậu, biểu đồ thời gian thực, dự báo thời tiết Open-Meteo (các nút điều khiển bị khóa). |

---

## 💻 3. Hướng Dẫn Dành Cho Đồng Đội / Cộng Sự Remote Vào VPS Qua VS Code

VPS chạy **Windows 10 Pro**, mã máy `DESKTOP-T40KHJ4`, mã nguồn nằm tại thư mục: **`C:\backend`**. Để kết nối từ máy tính cá nhân vào VPS bằng VS Code:

### Bước 1: Cài đặt `cloudflared` trên máy tính cá nhân
`cloudflared` dùng để chuyển tiếp luồng SSH an toàn qua đường hầm Cloudflare Tunnel:
* **Windows**: Mở PowerShell chạy:
  ```powershell
  winget install --id Cloudflare.cloudflared
  ```
  *(Hoặc tải file cài đặt `.msi` từ [Cloudflare Releases](https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.msi)).*
* **macOS**: `brew install cloudflared`
* **Linux (Ubuntu/Debian)**: `sudo apt install cloudflared`

### Bước 2: Cấu hình SSH Client trên máy tính cá nhân
Mở file cấu hình SSH (đường dẫn: `C:\Users\<Tên_bạn>\.ssh\config` trên Windows, hoặc `~/.ssh/config` trên Mac/Linux). Thêm khối sau vào cuối tệp:

```sshconfig
Host vps-tomato
  HostName ssh.plantwatering.dpdns.org
  User Administrator
  IdentityFile ~/.ssh/id_ed25519
  ProxyCommand "cloudflared" access ssh --hostname %h
```
*(Nếu trên Windows file `cloudflared.exe` cài ở `C:\Program Files (x86)\cloudflared\cloudflared.exe`, bạn có thể ghi đường dẫn tuyệt đối vào `ProxyCommand`).*

### Bước 3: Cung cấp SSH Public Key để được cấp quyền
1. Mở PowerShell hoặc Terminal trên máy bạn, chạy:
   * Windows: `type $HOME\.ssh\id_ed25519.pub` (hoặc `id_rsa.pub`)
   * Mac/Linux: `cat ~/.ssh/id_ed25519.pub`
   *(Nếu chưa có SSH key, gõ `ssh-keygen -t ed25519` rồi ấn Enter liên tục để tạo mới)*.
2. Gửi dòng Public Key (dạng `ssh-ed25519 AAAAC3... email@...`) cho người quản trị VPS.
3. Người quản trị sẽ thêm dòng key đó vào file:
   `C:\ProgramData\ssh\administrators_authorized_keys` trên VPS.

### Bước 4: Mở dự án trong VS Code
1. Mở **VS Code** trên máy tính của bạn.
2. Nhấn **`Ctrl + Shift + P`** (hoặc `F1`) → chọn **`Remote-SSH: Connect to Host...`**.
3. Chọn máy chủ: **`vps-tomato`**.
4. VS Code sẽ tự động kết nối qua Cloudflare Tunnel vào VPS **không cần hỏi mật khẩu**.
5. Chọn menu **File → Open Folder** → gõ **`C:\backend`** để lập trình trực tiếp trên VPS.

---

## 🛠️ 4. Quản Lý Dịch Vụ Backend Trên VPS

Backend được cài đặt chạy ngầm tự động 24/7 dưới dạng **Windows Scheduled Task (`TomatoBackend`)**:
* **Tự khởi động cùng Windows**: Nhiệm vụ `TomatoBackend` được đặt lịch chạy lúc hệ thống khởi động (`AtStartup`) với quyền `SYSTEM`.
* **Không làm gián đoạn màn hình**: Chạy qua `run-background.vbs`, không chiếm cửa sổ console.

### Các lệnh quản trị nhanh (chạy qua PowerShell SSH hoặc trực tiếp trên VPS):
* **Kiểm tra tiến trình Backend:**
  ```powershell
  Get-Process -Name python
  ```
* **Khởi động lại Backend:**
  ```powershell
  # Dừng tiến trình cũ
  Stop-Process -Name python -Force -ErrorAction SilentlyContinue
  # Chạy lại tác vụ nền
  Start-ScheduledTask -TaskName "TomatoBackend"
  ```
* **Kiểm tra trạng thái dịch vụ tại chỗ:**
  ```powershell
  curl.exe -s http://localhost:10000/health
  ```
* **Xem trạng thái Cloudflare Tunnel:**
  ```powershell
  Get-Process -Name cloudflared
  ```

---

## 📡 5. Thông Số Cấu Hình MQTT (EMQX Cloud Serverless) & Firmware

### 5.1. Thông số Broker
* **Địa chỉ:** `m12dfadd.ala.asia-southeast1.emqxsl.com`
* **Cổng MQTT TLS:** `8883` (SSL/TLS bắt buộc)
* **Tài khoản xác thực:** `tomato` / `tomato`
* **Mã thiết bị mặc định:** `stm32_01` (hoặc `stm32_hvnn_test_01`)
* File nạp cho vi điều khiển: [firmware/include/secrets.h](firmware/include/secrets.h)

### 5.2. Danh Sách Topic MQTT

| Hướng | Topic | QoS / Retain | Ý nghĩa |
| :--- | :--- | :---: | :--- |
| **Thiết bị → Server** | `iot/devices/{device_id}/data` | QoS `1` | Gửi định kỳ cảm biến độ ẩm 4 chậu, nhiệt độ, độ ẩm, vpd, trạng thái 3 van, bơm, rtc, rssi. |
| **Thiết bị → Server** | `iot/devices/{device_id}/events` | QoS `1` | Báo sự kiện tưới, cảnh báo rỗng bồn, rò rỉ van, nghẹt dòng. |
| **Thiết bị → Server** | `iot/devices/{device_id}/status` | QoS `1`, Retain | Trạng thái kết nối (`"online"` / LWT `"offline"`). |
| **Server → Thiết bị** | `iot/devices/{device_id}/command` | QoS `1` | Lệnh điều khiển (`start`, `stop`, `pump_on`, `pump_off`, `set_mode`, `estop`, `clear_fault`, `sync_rtc`). |
| **Server → Thiết bị** | `iot/devices/{device_id}/config` | QoS `1`, Retain | Cấu hình ngưỡng độ ẩm, lịch hẹn giờ, lưu vào Flash STM32. |

---

## 📁 6. Cấu Trúc Thư Mục Dự Án

```text
IOT_HVNN_VPS_MQTT/
├── backend/                       # Mã nguồn FastAPI Backend triển khai trên VPS (C:\backend)
│   ├── .env                       # Cấu hình biến môi trường production
│   ├── api.py                     # Định nghĩa REST API (Auth, Telemetry, History, Config, Control)
│   ├── auth.py                    # Phân quyền 3 bậc admin / user / guest (JWT Token)
│   ├── db.py                      # SQLAlchemy Models (Device, Telemetry, Alert, ControlLog, User, IrrigationConfig)
│   ├── main.py                    # FastAPI App, vòng đời kết nối, mount static Web HMI
│   ├── mqtt.py                    # MQTT Client kết nối EMQX Cloud Serverless TLS 8883
│   ├── websocket_manager.py       # Quản lý luồng WebSocket thời gian thực cho Web HMI
│   ├── simulate_stm32.py          # Giả lập mạch STM32 + 4G đẩy dữ liệu test
│   ├── run-background.vbs         # Script kích hoạt backend ngầm 24/7
│   ├── register-service.ps1       # Script đăng ký Windows Scheduled Task
│   ├── start-backend.bat          # File khởi động thủ công khi cần debug console
│   └── static/                    # Bản build hoàn chỉnh của React Web HMI 2.0
├── web-hmi/                       # Mã nguồn phát triển Web HMI (React 19 + Vite + Tailwind CSS)
│   └── API_CONTRACT.md            # Tài liệu đặc tả chuẩn JSON API, WebSocket, MQTT
├── firmware/                      # Mã nguồn mẫu Firmware vi điều khiển (PlatformIO)
│   ├── include/secrets.h          # Cấu hình APN 4G, EMQX Cloud Host & Credentials
│   └── src/main.cpp               # Logic thu thập cảm biến, điều khiển van/bơm & FSM
└── docs/                          # Sơ đồ chân & tài liệu kỹ thuật phần cứng
```
