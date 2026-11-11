# Hướng Dẫn Triển Khai Trên VPS (`vps-iot` — `VPS 4-4 IP NAT`)

Tài liệu này dành riêng cho cấu hình VPS (`vps-iot` — gói **`VPS 4-4 IP NAT`**, đăng nhập RDP `remote.io.vn:12925`, user `Administrator`).

---

## ⚠️ Lưu Ý Quan Trọng Về Gói `VPS 4-4 IP NAT`

1. **Không có IP Public riêng:** Địa chỉ `remote.io.vn:12925` mặc định chỉ mở cổng chuyển tiếp cho Remote Desktop (RDP).
2. **Bảo trì & Không backup:** Gói VPS giá rẻ có lịch bảo trì (ví dụ `14/11/2026 07:00–10:00`) và không kèm backup tự động. Khi bật `CF_SYNC_ENABLED=true` trong `.env`, mọi bản tin MQTT nhận tại VPS sẽ tự động sao chép đồng bộ sang Cloudflare D1 + Google Drive, và nếu VPS tạm ngừng thì ESP32 tự failover đẩy thẳng về Cloudflare.

---

## Cách 1: Chạy Bằng Docker (Khuyên Dùng Trên Linux VPS / Có Docker)

```bash
cp backend/.env.example backend/.env
# Điền thông tin vào backend/.env

# 1. Chạy Web HMI + FastAPI + MQTT Client (nối HiveMQ Cloud TLS 8883):
docker compose up -d --build

# 2. Chạy kèm Mosquitto nội bộ + Cloudflare Tunnel (vượt IP NAT):
docker compose --profile local-mqtt --profile tunnel up -d --build
```

Nếu build image ở máy cá nhân và copy file `.tar.gz` lên VPS:
```bash
docker save tomato-iot-mqtt:latest | gzip > tomato-iot-mqtt.tar.gz
# Trên VPS:
docker load < tomato-iot-mqtt.tar.gz
docker compose up -d --no-build
```

---

## Cách 2: Chạy Trực Tiếp Python Trên VPS Windows (`setup-vps-windows.ps1`)

Nếu VPS Windows IP NAT không bật nested virtualization để cài Docker Linux container:
1. Build sẵn `web-hmi` trên máy cá nhân (`cd web-hmi && npm run build:vps`) hoặc cài Node để build thẳng vào `backend/static/`.
2. Trên VPS, mở PowerShell tại thư mục `backend\` và chạy:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\setup-vps-windows.ps1
   ```
3. Mở file `.env` điền `MQTT_BROKER`, `MQTT_USERNAME`, `MQTT_PASSWORD`, `CF_DEVICE_TOKEN`, `ADMIN_INITIAL_PASSWORD`.
4. Chạy **`start-backend.bat`** (cổng `10000`) và **`start-tunnel.bat`** (`cloudflared` lấy URL `https://...`).
5. Cấu hình **Windows Task Scheduler** (*At startup*) để tự chạy lại sau mỗi lần VPS reboot/bảo trì.
