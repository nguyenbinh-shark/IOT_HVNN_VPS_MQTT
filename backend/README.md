# Backend FastAPI + MQTT

Backend nhận telemetry/sự kiện/trạng thái từ MQTT, lưu SQLite, phát WebSocket và phục vụ bản build React tại `/`.

## Cài và chạy

Chạy từ thư mục `backend`:

```powershell
py -3 -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
```

Nếu chưa có `.env`, sao chép `.env.example` thành `.env` rồi điền cấu hình môi trường của nhóm. Tạo bản frontend từ thư mục `web-hmi` bằng `npm ci` và `npm run build:vps`.

```powershell
.venv/Scripts/python.exe -m uvicorn main:app --host 127.0.0.1 --port 10000
```

Trên VPS, task `TomatoBackend` dùng `run-background.vbs`, thư mục `C:ackend`, cổng 10000. `start-backend.bat` dùng để chạy thủ công; kiểm tra listener trước khi chạy để tránh trùng tiến trình.

## Thành phần

| File | Vai trò |
|---|---|
| `main.py` | Lifespan, static web, health và worker CSV |
| `api.py` | REST API, tài khoản, điều khiển, cấu hình, CSV và WebSocket |
| `mqtt.py` | MQTT client, nhận 3 nhóm dữ liệu, phát lệnh và cấu hình |
| `db.py` | Model và kết nối SQLAlchemy/SQLite |
| `csv_export.py` | Xuất CSV, tạo file theo ngày và danh sách file |
| `drive_backup.py` | API đọc telemetry để Apps Script sao lưu Drive |
| `bridge.py`, `websocket_manager.py` | Cầu nối dữ liệu và WebSocket |
| `cf_sync.py` | Đồng bộ Worker tùy cấu hình |
| `simulate_stm32.py` | Thiết bị mô phỏng MQTT |

Database mặc định nằm tại `backend/tomato_mqtt.db`, CSV nằm tại `backend/exports_csv`. Cả hai là dữ liệu lúc chạy, không đóng gói vào source. Giao diện build nằm ở `backend/static`.

## Endpoint chính

| Nhóm | Endpoint |
|---|---|
| Hệ thống | `/health`, `/docs`, `/docs/table` |
| Xác thực/tài khoản | `/login`, `/register`, `/users`, `/users/me` |
| Thiết bị/dữ liệu | `/devices`, `/devices/{device_id}/latest`, `/devices/{device_id}/history`, `/devices/{device_id}/events` |
| Điều khiển/cài đặt | `/commands`, `/config` |
| CSV | `/devices/{device_id}/export_csv`, `/backups`, `/backups/{filename}`, `/backups/generate_today` |
| Sao lưu Drive | `/drive-backup/changes` và các endpoint tương thích cũ trong router |
| WebSocket | `/ws/sensor_data` |

Tra method và payload cụ thể trong [API contract](../web-hmi/API_CONTRACT.md) hoặc Swagger của bản đang chạy.

## Kiểm thử

Từ thư mục gốc repo:

```powershell
backend/.venv/Scripts/python.exe -m unittest discover -s backend -p "test_*.py"
```

Hai file kiểm thử dùng database tạm cho API Drive và độ mới của CSV.

## Tài liệu liên quan

- [Thông số, tài khoản và API nội bộ](../docs/THONG_TIN_HE_THONG.md).
- [Vận hành và restart VPS](../docs/HUONG_DAN_VAN_HANH_VPS.md).
- [Payload MQTT cho người viết firmware](../docs/README_FIRMWARE_MQTT.md).
- [Cài Apps Script sao lưu Drive](../docs/GOOGLE_DRIVE_APPS_SCRIPT.md).
- [Công cụ kiểm tra và restart](../scripts/README.md).
