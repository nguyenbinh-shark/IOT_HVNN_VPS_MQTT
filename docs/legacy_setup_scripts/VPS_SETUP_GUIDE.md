# Hướng Dẫn Triển Khai Trên VPS Windows 10 (`VPS IP NAT` + Tên Miền Miễn Phí DigitalPlat)

Hướng dẫn chạy trực tiếp bằng Python trên **VPS Windows 10** (không cần cài Docker/WSL2), kết hợp **DigitalPlat FreeDomain** + **Cloudflare Named Tunnel** để có tên miền HTTPS/WSS cố định (ví dụ `https://tuoicachua.dpdns.org`) dù VPS dùng IP NAT.

---

## Phần 1: Cài Đặt Backend & Web HMI Trên VPS Windows 10

1. Copy thư mục `backend\` lên VPS Windows 10 *(giao diện Web HMI đã build sẵn trong `backend\static\`; nếu vừa sửa code frontend thì chạy `cd web-hmi && npm run build:vps` trước khi copy)*.
2. Mở PowerShell tại thư mục `backend\` và chạy:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\setup-vps-windows.ps1
   ```
   Script sẽ tự cài Python (nếu thiếu), tạo `.venv`, cài thư viện từ `requirements.txt`, tạo `.env` với `JWT_SECRET` ngẫu nhiên và tải `cloudflared.exe`.
3. Mở file `backend\.env`, điền thông tin EMQX Cloud (hoặc MQTT Broker của bạn):
   ```env
   MQTT_BROKER=m12dfadd.ala.asia-southeast1.emqxsl.com
   MQTT_PORT=8883
   MQTT_USE_TLS=true
   MQTT_USERNAME=<username_tren_EMQX_Cloud>
   MQTT_PASSWORD=<password_tren_EMQX_Cloud>
   ```
4. Chạy **`start-backend.bat`** để khởi động Web HMI + FastAPI + MQTT + WebSocket trên cổng **`10000`** (`http://localhost:10000/`).
5. Đăng nhập Web HMI bằng 3 tài khoản mặc định: **`admin / 1111`**, **`user / 2222`**, **`guest / 3333`**.

---

## Phần 2: Gắn Tên Miền Miễn Phí Cố Định (`DigitalPlat FreeDomain` + `Cloudflare Tunnel`)

Thay vì dùng link tạm `*.trycloudflare.com` bị đổi mỗi lần khởi động lại, làm 4 bước sau để có tên miền cố định miễn phí:

### Bước 1: Đăng ký tên miền miễn phí trên DigitalPlat
1. Truy cập https://dash.domain.digitalplat.org/ (tham khảo tài liệu tại https://github.com/DigitalPlatDev/FreeDomain) và đăng nhập bằng GitHub.
2. Đăng ký 1 tên miền miễn phí (ví dụ `tuoicachua.dpdns.org`, `.qzz.io`, `.us.kg`...).

### Bước 2: Ủy quyền DNS sang Cloudflare
1. Đăng nhập https://dash.cloudflare.com/ → chọn **Add a site / Add domain** → nhập tên miền vừa tạo → chọn gói **Free**.
2. Cloudflare sẽ cấp 2 **Nameserver** (dạng `xxx.ns.cloudflare.com`, `yyy.ns.cloudflare.com`).
3. Quay lại trang quản trị **DigitalPlat FreeDomain**, điền 2 Nameserver của Cloudflare vào phần External Nameservers và lưu lại (đợi 5–30 phút để Cloudflare xác nhận *Active*).

### Bước 3: Tạo Cloudflare Named Tunnel trỏ về `localhost:10000`
1. Trong Cloudflare Dashboard → vào **Zero Trust → Networks → Tunnels → Create a tunnel → Cloudflared**.
2. Đặt tên tunnel (ví dụ `tomato-vps`) và lưu lại; trang sẽ hiện đoạn lệnh chứa chuỗi **`eyJh...`** (đó là `CLOUDFLARE_TUNNEL_TOKEN`).
3. Ở tab **Public Hostname** của tunnel vừa tạo, bấm **Add a public hostname**:
   - **Domain:** chọn tên miền DigitalPlat của bạn (ví dụ `tuoicachua.dpdns.org`, để trống Subdomain hoặc đặt `hmi`).
   - **Service Type:** `HTTP`
   - **URL:** `localhost:10000`
4. Lưu lại.

### Bước 4: Dán Token vào `.env` và bật `start-tunnel.bat`
1. Mở `backend\.env`, thêm hoặc điền dòng:
   ```env
   CLOUDFLARE_TUNNEL_TOKEN=eyJh...chuoi_token_cua_ban...
   ```
2. Chạy **`start-tunnel.bat`**: script sẽ tự đọc `CLOUDFLARE_TUNNEL_TOKEN` và mở đường hầm cố định tới `http://localhost:10000`.
3. Mở trình duyệt truy cập **`https://tuoicachua.dpdns.org`** (hoặc subdomain đã chọn) — WebSocket `/ws/sensor_data` tự động chuyển sang `wss://...` và có chứng chỉ SSL xanh sẵn từ Cloudflare.

---

## Phần 3: Tự Chạy Khi Khởi Động VPS (Windows Task Scheduler)

1. Mở **Task Scheduler** → **Create Task...**
2. Đặt 2 task với Trigger **At startup** (hoặc *When the computer starts*), chọn *Run whether user is logged on or not*:
   - Task 1 chạy `C:\...\backend\start-backend.bat` (Start in: `C:\...\backend\`)
   - Task 2 chạy `C:\...\backend\start-tunnel.bat` (Start in: `C:\...\backend\`)

---

## Phần 4: Bật SSH Vào VPS Windows 10 Để Mở VS Code & AI Hỗ Trợ Trực Tiếp

Vì VPS dùng **IP NAT** (chỉ mở sẵn cổng RDP, chưa mở cổng `22` ra Internet), bạn cài **OpenSSH Server** trên VPS rồi đi qua **Cloudflare Tunnel** (dùng chung tên miền DigitalPlat) hoặc **Tailscale**:

### Bước 1: Bật OpenSSH Server trên VPS Windows 10
Mở PowerShell **Run as Administrator** tại thư mục `backend\` trên VPS và chạy:
```powershell
powershell -ExecutionPolicy Bypass -File .\setup-openssh-windows.ps1
```
Script sẽ cài `OpenSSH.Server`, đặt dịch vụ `sshd` tự khởi động cùng Windows và mở Firewall cổng `22`.

### Bước 2: Mở đường truyền SSH qua NAT (chọn 1 trong 2 cách)

#### Cách A: Dùng chung Cloudflare Tunnel + tên miền DigitalPlat (tận dụng tunnel sẵn có)
1. Trên **Cloudflare Zero Trust → Networks → Tunnels → chọn tunnel của bạn → Public Hostname → Add a public hostname**:
   - **Subdomain:** `ssh` — **Domain:** `<ten-mien-digitalplat>` (tạo thành `ssh.tuoicachua.dpdns.org`)
   - **Service Type:** `SSH` — **URL:** `localhost:22`
2. Trên **máy cá nhân** (Windows):
   - Cài `cloudflared`: `winget install Cloudflare.cloudflared`
   - Trong VS Code, cài extension **Remote - SSH**.
   - Mở `C:\Users\<TenMayBan>\.ssh\config` và thêm:
     ```sshconfig
     Host vps-tomato
       HostName ssh.tuoicachua.dpdns.org
       User Administrator
       ProxyCommand cloudflared access ssh --hostname %h
     ```

#### Cách B: Dùng Tailscale (nhanh nhất, không cần `ProxyCommand`)
1. Cài **Tailscale** (gói Personal miễn phí) trên cả **VPS Windows 10** và **máy cá nhân**, đăng nhập cùng 1 tài khoản.
2. Xem IP Tailscale của VPS (dạng `100.x.y.z`), thêm vào `C:\Users\<TenMayBan>\.ssh\config`:
   ```sshconfig
   Host vps-tomato
     HostName 100.x.y.z
     User Administrator
   ```

### Bước 3: Kết nối từ VS Code trên máy cá nhân
1. Mở VS Code → bấm `F1` → chọn **`Remote-SSH: Connect to Host...`** → chọn **`vps-tomato`**.
2. Chọn hệ điều hành đích là **Windows** và nhập mật khẩu `Administrator` của VPS (nên dùng SSH Key để đỡ gõ mật khẩu; lưu ý với user thuộc nhóm `Administrators` trên Windows thì khóa public key đặt tại `C:\ProgramData\ssh\administrators_authorized_keys`).
3. Sau khi nối xong, bấm **Open Folder** chọn thư mục dự án trên VPS là có thể sửa code, chạy terminal và dùng trợ lý AI ngay trên VPS.
