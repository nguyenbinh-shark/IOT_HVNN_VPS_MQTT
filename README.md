# Hệ Thống Tưới Cà Chua Tự Động 3 Hàng (KHKT — Phiên Bản Độc Lập VPS + MQTT + Docker)

Dự án IoT nông nghiệp thông minh điều khiển và giám sát **3 hàng cà chua (12 chậu)** theo thời gian thực qua **MQTT + FastAPI WebSocket + Docker**, có đồng bộ dự phòng song song sang Cloudflare D1 và lưu đệm LittleFS trên ESP32-S3.

---

## 📁 Cấu Trúc Dự Án Độc Lập

```text
tomato-iot-vps-mqtt/
├── web-hmi/              # Giao diện HMI 2.0 (React 19 + Vite + Tailwind v4, Bản đồ 2D + P&ID + SOP)
├── backend/              # FastAPI + MQTT Client + WebSocket (/ws/sensor_data) + SQLite/Postgres + CF Sync
├── firmware/             # Firmware PlatformIO (ESP32-S3 + SIM 4G A7672X, Dual MQTT + HTTPS Failover)
├── Dockerfile            # Multi-stage: Build web-hmi -> nhúng trực tiếp vào backend/static
└── docker-compose.yml    # Chạy All-in-One trên VPS (kèm profile local-mqtt và cloudflared tunnel)
```

---

## ⚡ 1. Chạy Nhanh Bằng Docker (Khuyên Dùng)

```bash
cp backend/.env.example backend/.env
# Mở backend/.env cấu hình MQTT_BROKER, MQTT_USERNAME, MQTT_PASSWORD, JWT_SECRET, ADMIN_INITIAL_PASSWORD

# Bật Backend + Web HMI (cổng 10000):
docker compose up -d --build

# Hoặc chạy kèm Mosquitto Broker nội bộ + Cloudflare Tunnel (vượt IP NAT):
docker compose --profile local-mqtt --profile tunnel up -d --build
```

Sau khi chạy:
- **Giao diện Web HMI 2.0 (tự động nhận WebSocket same-origin):** `http://localhost:10000/`
- **API Swagger Docs:** `http://localhost:10000/docs`
- **Database Schema Viewer:** `http://localhost:10000/docs/table`
- **Health Check:** `http://localhost:10000/health`

Chi tiết triển khai lên VPS Windows/Linux (`VPS 4-4 IP NAT`) xem tại [`backend/VPS_SETUP_GUIDE.md`](backend/VPS_SETUP_GUIDE.md).

---

## 🤖 2. Nạp Firmware ESP32-S3 + SIM 4G (`firmware/`)

```bash
cp firmware/include/secrets.example.h firmware/include/secrets.h
# Điền APN SIM 4G, MQTT Broker (port 8883 TLS hoặc 1883 TCP) và DEVICE_TOKEN dự phòng
cd firmware
pio run -e esp32s3 -t upload
```

---

## 🚀 3. Đẩy Thư Mục Này Lên Một Repository GitHub Mới

Thư mục này đã được khởi tạo là một **Git Repository độc lập** (nhánh `main`, không dính tới repo cũ). Để đẩy lên một repo GitHub mới tinh của bạn:

1. Tạo một repository mới trống trên GitHub (ví dụ `https://github.com/<username>/tomato-iot-vps-mqtt.git`).
2. Chạy 2 lệnh sau ngay trong thư mục `tomato-iot-vps-mqtt`:
   ```bash
   git remote add origin https://github.com/<username>/tomato-iot-vps-mqtt.git
   git push -u origin main
   ```
