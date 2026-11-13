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

### Các lệnh quản trị nhanh:
* **Kiểm tra tiến trình Backend:**
  ```powershell
  Get-Process -Name python
  ```
* **Khởi động lại Backend:**
  ```powershell
  Stop-Process -Name python -Force -ErrorAction SilentlyContinue
  Start-ScheduledTask -TaskName "TomatoBackend"
  ```
* **Kiểm tra trạng thái dịch vụ tại chỗ:**
  ```powershell
  curl.exe -s http://localhost:10000/health
  ```
