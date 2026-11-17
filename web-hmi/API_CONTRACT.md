# API, WebSocket & MQTT Contract — Hệ Thống Tưới Cà Chua 3 Hàng (STM32 + 4G)

Tài liệu mô tả đầy đủ giao thức giữa **Web HMI (`web-hmi/src/services/api.ts`)**, **Backend FastAPI (`backend/api.py`, `backend/mqtt.py`)** và **STM32 + Module 4G (`backend/simulate_stm32.py`)**.

---

## 1. Xác thực & Phân quyền 3 Bậc (`admin` / `user` / `guest`)

### `POST /login`
- `Content-Type: application/x-www-form-urlencoded` (`username`, `password`) — hỗ trợ đăng nhập bằng **tên đăng nhập** (không cần email).
- 3 tài khoản khởi tạo mặc định: `admin / 1111`, `user / 2222`, `guest / 3333` (hỗ trợ gõ `gues`).
- Response:
```json
{
  "access_token": "jwt_token",
  "token_type": "bearer",
  "username": "Quản trị (Admin)",
  "role": "admin"
}
```

### `POST /register`
- Body: `{ "username": "khach1", "name": "Tên hiển thị (tùy chọn)", "password": "****" }` (`username >= 3` ký tự không dấu cách, `password >= 4` ký tự).
- Mặc định tạo tài khoản bậc **`guest`** (chỉ xem).

### Quản lý tài khoản (Chỉ `admin` — `Authorization: Bearer <token>`)
- `GET /users` → Danh sách tài khoản (`id`, `username`, `name`, `role`, `created_at`)
- `POST /users` → Tạo tài khoản mới với `{ "username", "name?", "password", "role": "admin" | "user" | "guest" }`
- `PATCH /users/{user_id}` → Đổi `role`, `name`, hoặc đặt lại `password` (chặn hạ quyền Admin duy nhất)
- `DELETE /users/{user_id}` → Xóa tài khoản (chặn tự xóa hoặc xóa Admin duy nhất)

### Ma trận quyền HTTP
| Nhóm API | `admin` | `user` | `guest` / Chưa đăng nhập |
| :--- | :---: | :---: | :---: |
| `GET /devices`, `/latest`, `/history`, `/events`, `/alerts`, `/commands`, `/config`, `WS /ws/sensor_data` | `200` | `200` | `200` |
| `POST /commands` | `201` | `201` | `403 Forbidden` |
| `POST /config`, `POST /devices`, `/users*` | `200/201` | `403 Forbidden` | `403 Forbidden` |

---

## 2. Thiết bị & Dữ liệu cảm biến (REST + WebSocket)

### `GET /devices` & `POST /devices`
- `GET /devices`: trả về danh sách thiết bị (`id`, `name`, `type`, `status`, `last_seq`, `last_seen_at`, `created_at`).
- `POST /devices` *(chỉ `admin`)*: đăng ký thêm thiết bị mới.

### `GET /devices/{device_id}/latest`
```json
{
  "device_id": "stm32_hvnn_test_01",
  "device_status": "online",
  "mqtt_connected": true,
  "telemetry": {
    "device_id": "stm32_hvnn_test_01",
    "seq": 105,
    "recorded_at": "2026-11-12T15:00:00+07:00",
    "received_at": "2026-11-12T08:00:01+00:00",
    "soil_pct": [42.5, 44.0, 46.2, 48.1],
    "temp_c": 29.4,
    "rh_pct": 71.0,
    "vpd_kpa": 1.22,
    "rows": [
      { "id": 1, "valve": false, "daily_l": 2.4, "flow_lpm": 0.0, "mode": "idle" },
      { "id": 2, "valve": true,  "daily_l": 1.6, "flow_lpm": 1.8, "mode": "manual" },
      { "id": 3, "valve": false, "daily_l": 1.9, "flow_lpm": 0.0, "mode": "soaking" }
    ],
    "tank_ok": true,
    "pump_on": true,
    "control_mode": "manual",
    "rssi_dbm": -69,
    "rtc_time": "15:00:00"
  }
}
```
> `soil_pct` tương ứng `[B-1, B-3, C-1, C-3]`. Frontend chấp nhận cả mảng `soil_pct`/`rows` lẫn chuỗi `soil_json`/`rows_json`.

### `GET /devices/{device_id}/history?limit=120`
- Trả `{ "device_id": "...", "samples": [...] }` gồm cả `control_mode`, `rssi_dbm`, `rtc_time`.

### `WS /ws/sensor_data`
Hỗ trợ 2 kiểu bản tin JSON push realtime:
1. Có phân loại `kind`:
   - `{"kind": "telemetry", "device_id": "...", "data": { ... }}`
   - `{"kind": "event", "device_id": "...", "data": { "id": 1, "recorded_at": "...", "row": 2, "type": "target_volume", "liters": 2.0, "reason": "..." }}`
   - `{"kind": "status", "device_id": "...", "data": { "status": "online" | "offline" }}`
2. Dạng phẳng (`data` + `timestamp`).

---

## 3. Điều khiển & Cấu hình từ xa (MQTT Bridge)

### `POST /commands` *(Quyền `admin` hoặc `user`)*
- Body:
```json
{
  "device_id": "stm32_hvnn_test_01",
  "action": "start",
  "row": 2,
  "mode": "manual"
}
```
- Các `action` hỗ trợ (Backend publish xuống `iot/devices/{device_id}/command`):
  - `"start"` / `"stop"` (kèm `"row": 1 | 2 | 3`)
  - `"pump_on"` / `"pump_off"` (bật/tắt riêng bơm ở chế độ `manual`)
  - `"set_mode"` (kèm `"mode": "auto" | "manual"`)
  - `"estop"` (đóng toàn bộ van, ngắt bơm, chuyển về `manual`)
  - `"clear_fault"`
  - `"sync_rtc"` (Backend tự gắn thêm `"epoch"` và `"iso"` giờ hiện tại)
- **Kiểm tra an toàn phía Backend (trả `400 Bad Request`):**
  - Chặn `"start"` và `"pump_on"` khi `tank_ok == 0`.
  - Chặn `"pump_on"` khi cả 3 van đang đóng.

### `GET /commands?device_id=...&limit=50`
- Trả danh sách lệnh đã gửi kèm `row` (đã tách sẵn từ `params_json`), `status` (`published_mqtt` / `queued_offline`), `created_at`.

### `GET /config?device_id=...` & `POST /config`
- `GET /config`: trả `{ "device_id": "...", "config": { ... } | null }` (mọi bậc đều xem được).
- `POST /config` *(chỉ `admin`)*: lưu vào `devices.config_json` và publish (`retain=true`) xuống MQTT topic `iot/devices/{device_id}/config`:
  - Hàng A: `scheduleHour` và `scheduleMinute` là hai mảng cùng độ dài **1–24**, mỗi cặp là một lần tưới/ngày (giờ nguyên 0–23, phút nguyên 0–59; không trùng giờ/phút). Ví dụ `[6, 12, 17]` / `[0, 30, 0]` là 06:00, 12:30, 17:00. Cấu hình cũ `[6, 17]` / `[0, 0]` vẫn hợp lệ. `row1Mode: "volume" | "duration"`, `row1DurationSec: 45` áp dụng cho mỗi lần.
  - Firmware STM32 phải hỗ trợ danh sách 1–24 lịch; firmware cũ chỉ đọc 2 mốc đầu. API lưu và publish cấu hình không phải xác nhận thiết bị đã áp dụng. Cấu hình có lịch sai bị từ chối HTTP 422 trước khi ghi database/publish MQTT.
  - Chung 3 hàng: `targetL: [2.0, 2.0, 2.0]`, `maxSeconds: [900, 900, 900]`
  - Hàng B & C: `low: [35, 38]`, `high: [55, 58]`, `soakSeconds: [1800, 1800]`
  - VPD Hàng C: `vpdHot: 1.5`, `vpdThresholdBoost: 8`, `vpdVolumeBoost: 0.35`
  - Hiệu chuẩn & an toàn: `soilDry: [3100, ...]`, `soilWet: [1250, ...]`, `floatLowLevel: true`, `flowCalPulsesPerL: [450, 450, 450]`, `noFlowDelaySec: 5`

---

## 4. Nhật ký, Sự kiện & Cảnh báo

### `GET /devices/{device_id}/events?limit=50`
- Trả `{ "device_id": "...", "events": [...] }` (`id`, `recorded_at`, `row`, `type`, `liters`, `reason`).
- Các loại `type`: `auto_start`, `manual_start`, `manual_stop`, `pump_on`, `pump_off`, `target_volume`, `soil_high`, `max_time`, `ERROR_NO_FLOW`, `ERROR_VALVE_LEAK`, `tank_empty`, `sensor_fault`, `fault_cleared`, `sync_rtc`, `mode_auto`, `mode_manual`.

### `GET /alerts?device_id=...&limit=50`
- Trả danh sách cảnh báo đã lưu (`id`, `device_id`, `type`, `message`, `timestamp`, `active`).
- Tự động ghi Alert cho `ERROR_NO_FLOW`, `ERROR_VALVE_LEAK`, `TANK_EMPTY` (chống lặp khi bồn đang cạn liên tục), `max_time`, `sensor_fault`.
