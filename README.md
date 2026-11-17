# Hệ thống tưới cây 3 hàng — VPS MQTT

Repo nội bộ cho nhóm cộng tác phát triển hệ thống **3 hàng A/B/C × 4 chậu**. Backend FastAPI nhận dữ liệu MQTT, lưu SQLite và đẩy WebSocket tới giao diện React. Thiết bị hiện có được mô phỏng bằng Python; firmware ESP32-S3 trong repo là bản tham khảo, giao thức cho thiết bị thật dùng A7670C nằm ở README riêng.

## Truy cập và tài liệu

| Thành phần | Địa chỉ / tài liệu |
|---|---|
| Web đang triển khai | https://plantwatering.dpdns.org |
| Health | https://plantwatering.dpdns.org/health |
| Swagger REST API | https://plantwatering.dpdns.org/docs |
| Bảng database | https://plantwatering.dpdns.org/docs/table |
| WebSocket | `wss://plantwatering.dpdns.org/ws/sensor_data` |
| MQTT Broker | `m12dfadd.ala.asia-southeast1.emqxsl.com:8883`, TLS |
| SSH | Alias `vps-tomato`, hostname `ssh.plantwatering.dpdns.org` |
| Thư mục backend trên VPS | `C:ackend` |

**Bắt đầu theo công việc:**

- Viết firmware: [README firmware MQTT](docs/README_FIRMWARE_MQTT.md) & [Tài liệu Firmware STM32F401 + EC600N](firmware_stm32/README.md).
- Tra cấu hình/tài khoản/API nội bộ: [Thông tin hệ thống](docs/THONG_TIN_HE_THONG.md).
- Vận hành và bảo trì VPS: [Hướng dẫn chi tiết](docs/HUONG_DAN_VAN_HANH_VPS.md).
- Sao lưu Drive: [Hướng dẫn Apps Script](docs/GOOGLE_DRIVE_APPS_SCRIPT.md).
- Làm frontend/API: [REST và WebSocket](web-hmi/API_CONTRACT.md).
- Tất cả tài liệu: [docs/README.md](docs/README.md).

Thông số kết nối, địa chỉ API và tài liệu nội bộ được giữ cho nhóm colab. Tài liệu hệ thống gốc đã được chuyển từ thư mục gốc vào `docs/THONG_TIN_HE_THONG.md`, giữ nguyên nội dung.

## Cấu trúc repo

```text
backend/                 FastAPI, MQTT, SQLite, CSV, API sao lưu Drive
  mosquitto/             Cấu hình broker tùy chọn để thử cục bộ
  templates/             Trang mô tả database
  test_*.py              Kiểm thử API sao lưu bằng SQLite tạm
web-hmi/                 Nguồn React/TypeScript, Vite và giao diện sáng/tối
firmware_stm32/          Firmware chính STM32F401CCU6 + Quectel EC600N 4G LTE (CMake/Ninja) & Bộ test_firmware.py
firmware/                Firmware ESP32-S3 tham khảo + A7670C
google-apps-script/      Mã sao lưu Drive và kiểm thử mock
scripts/                 Ba công cụ kiểm tra/restart/kiểm tra simulator
docs/                    Hướng dẫn, thông tin nội bộ, tài liệu thiết kế gốc
Dockerfile               Cách đóng gói backend + frontend tùy chọn
docker-compose.yml       Cấu hình container tùy chọn
run-simulator.bat        Chạy thiết bị mô phỏng trên Windows
```

`backend/static`, `web-hmi/dist`, CSV xuất ra, database, cache và gói ZIP là đầu ra lúc chạy/build, được bỏ qua trong Git. Mỗi tài liệu PDF/DOCX gốc giữ một bản trong `docs`.

## Chạy bản đầy đủ trên máy Windows

Cần Python 3.11/3.12 và Node.js tương thích Vite 8; dùng npm cùng lockfile trong repo. Từ thư mục gốc:

### 1. Chuẩn bị backend

```powershell
py -3 -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
```

Nếu chưa có `backend/.env`, sao chép `backend/.env.example` rồi điền cấu hình của nhóm. Không ghi đè `.env` đang dùng. Danh sách nhóm biến:

- `MQTT_BROKER`, `MQTT_PORT`, `MQTT_USE_TLS`, `MQTT_USERNAME`, `MQTT_PASSWORD`.
- `DEFAULT_DEVICE_ID`, `DEFAULT_DEVICE_NAME`.
- `DATABASE_URL`, `JWT_SECRET`, cấu hình ứng dụng.
- `BACKUP_READ_TOKEN` cho API sao lưu Drive.
- `CF_SYNC_ENABLED`, `CF_WORKER_API`, `CF_DEVICE_TOKEN` cho nhánh đồng bộ Worker tùy chọn.

Giá trị mặc định trong template không chứng minh dịch vụ phụ đã được cấp quyền hoặc đang bật trên VPS. Xem tài liệu nội bộ và cấu hình thực tế của môi trường đang chạy.

### 2. Build giao diện

```powershell
cd web-hmi
npm ci
npm run typecheck
npm run build:vps
cd ..
```

`build:vps` tạo `backend/static` để FastAPI phục vụ web cùng nguồn với API.

### 3. Chạy backend

```powershell
cd backend
.venv/Scripts/python.exe -m uvicorn main:app --host 127.0.0.1 --port 10000
```

Mở http://127.0.0.1:10000 và kiểm tra http://127.0.0.1:10000/health. Khi database mới được tạo, backend khởi tạo tài khoản theo logic trong `main.py`; thông tin tài khoản của nhóm nằm trong tài liệu nội bộ.

### 4. Chạy thiết bị mô phỏng nếu cần

Mở terminal riêng ở thư mục gốc, chạy `run-simulator.bat`, hoặc:

```powershell
cd backend
.venv/Scripts/python.exe simulate_stm32.py --device-id sim_stm32_local_01 --interval 5
```

Sim đọc cấu hình MQTT từ `.env`, nhưng dùng mã riêng `SIMULATOR_DEVICE_ID=sim_stm32_local_01`; không lấy `DEFAULT_DEVICE_ID` của trạm thật. ID truyền qua `--device-id` cũng phải bắt đầu bằng `sim_`, chỉ chứa chữ, số, `_` hoặc `-`. Khi dùng broker chung của VPS, sim xuất hiện dưới thiết bị riêng và chỉ gửi/nhận trên `iot/devices/sim_stm32_local_01/...`; không gán tiền tố `sim_` cho thiết bị thật. Mỗi sim chạy đồng thời cần ID riêng. Dừng rồi mở lại sim sau khi đổi ID.

## Phát triển frontend

Chạy backend ở cổng 10000. Từ `web-hmi`:

```powershell
npm run dev
```

Vite dùng cổng 5173 và có proxy cho các API chính. Để kiểm tra toàn bộ tính năng CSV/Drive sát bản triển khai, build bằng `npm run build:vps` rồi mở web do backend phục vụ tại cổng 10000.

## Kiểm tra trước khi cập nhật

Từ thư mục gốc:

```powershell
backend/.venv/Scripts/python.exe -m unittest discover -s backend -p "test_*.py"
node google-apps-script/test-incremental.mjs
```

Kiểm tra frontend trong `web-hmi`:

```powershell
npm run typecheck
npm run build:vps
```

Các kiểm thử Python dùng SQLite tạm; kiểm thử Apps Script dùng mock. Kết quả không thay thế chạy thử trigger Google thật hay kiểm tra bơm/van thật.

## Cập nhật VPS

Backend live có thể khác bản local. So sánh và lưu bản đang chạy trước khi cập nhật Python. Hướng dẫn thao tác nằm trong [tài liệu VPS](docs/HUONG_DAN_VAN_HANH_VPS.md).

Với frontend, upload assets trước rồi `index.html` cuối:

```powershell
scp -r backend/static/assets vps-tomato:C:/backend/static/
scp backend/static/index.html vps-tomato:C:/backend/static/index.html
```

Thay static không cần restart backend. Ba công cụ vận hành giữ tại `scripts`; xem [hướng dẫn công cụ](scripts/README.md).

## Google Drive và firmware thật

- `google-apps-script/DriveBackup.gs`: lấy thêm telemetry theo ID, có hàm cài lịch 15 phút; cần lưu mã và kiểm tra Triggers/Executions trong tài khoản Google.
- Nút tạo CSV trên web tạo lại CSV ở VPS, không trực tiếp chạy Apps Script.
- `firmware/platformio.ini` hiện cấu hình ESP32-S3. Người viết firmware STM32 phải dùng đúng bo và đối chiếu [giao thức MQTT](docs/README_FIRMWARE_MQTT.md).
- Nhánh firmware tham khảo/Worker có một số giao tiếp cũ; không dùng kết quả build để khẳng định thiết bị thật đã hỗ trợ đầy đủ lệnh của web.

## Đóng gói bằng Docker

Repo giữ `Dockerfile`, `docker-compose.yml` và cấu hình Mosquitto cho nhóm cần thử container. Triển khai VPS hiện tại sử dụng Python virtualenv và Scheduled Task; cấu hình container cần kiểm tra riêng trước khi dùng thay môi trường đó.

## Ghi chú sau khi dọn repo

- Script vá lỗi/cài bản chuyển tiếp dùng một lần, gói bàn giao cũ và file trùng đã được chuyển sang bản lưu ngoài repo.
- Các phần chức năng hiện hành nằm trực tiếp trong mã nguồn, không cần chạy lại script vá cũ khi clone repo.
- Cấu hình local, dependency và dữ liệu runtime vẫn ở máy phát triển theo `.gitignore`.
- Dọn cây làm việc không xóa các phiên bản cũ trong lịch sử Git.
