# Bản sao VPS trước bảo trì (14/11/2026)

## Gói đã tải về

Đã tạo thêm gói phục hồi đầy đủ `P:\prj_2026.1\_vps_maintenance_2026-11-14\IOT_HVNN_VPS_KHOI_PHUC_DAY_DU_2026-11-14.zip`, có bộ cài, thư viện offline và script thiết lập. Xem [hướng dẫn cài từ đầu](CAI_LAI_VPS_TU_DAU.md). Đã cài thử offline trên local bằng Python 3.12.10, đủ 28 thư viện theo bản VPS, HTTP/JS/CSS đều đạt. Lỗi exit code của script kiểm tra cũ đã được sửa; kiểm tra mới trả exit code 0.

- Gói riêng tư: `P:\prj_2026.1\_vps_maintenance_2026-11-14\vps-maintenance.zip`
- SHA-256: `4844691e6d49efe1ba1177a91c1ea3ce0801376a5e72f4a0793364b33849e50a`
- Bản đã giải nén: `P:\prj_2026.1\_vps_maintenance_2026-11-14\recovery`
- `backend/`: mã Python đang chạy, `.env`, SQLite nhất quán, giao diện `static`, CSV, tài liệu và Apps Script được lưu trên VPS.
- `infra/C/Program Files/mosquitto/`: cấu hình và dữ liệu cấu hình của Mosquitto (không gồm chương trình `.exe`/`.dll`).
- `infra/C/ProgramData/cloudflared/token`: token tunnel.
- `infra/tasks/`: XML của `TomatoBackend` và `MosquittoMQTT`.
- `capture-manifest.json`: danh sách file và thông tin dịch vụ tại lúc chụp.

Gói chứa khóa và dữ liệu riêng. Giữ ngoài Git, không chia sẻ công khai. Bản sao là ảnh chụp theo thời điểm; dữ liệu mới phát sinh sau đó sẽ không có trong gói. Nếu có thể, chụp lại ngay trước lúc dừng VPS.

## Đã kiểm tra local

- ZIP đọc được toàn bộ, không có lỗi chụp file.
- SQLite `PRAGMA integrity_check` trả `ok`; có 10 bảng chính.
- Bản sao cách ly khởi động FastAPI và trả HTTP 200 ở `/health`, `/`, `/docs`; `/health` báo database kết nối và web đã đóng gói.
- Khi thử local đã bỏ `.env` và tắt MQTT/Cloudflare để tránh giao tiếp với thiết bị thật. Vì vậy kết quả này chưa xác nhận kết nối broker, tunnel, Scheduled Tasks hoặc phần cứng sau phục hồi.

## Phục hồi trên VPS Windows

1. Cài Python, Mosquitto và cloudflared; kiểm tra đường dẫn cài đặt trước khi phục hồi. Gói không chứa executable của Mosquitto hoặc môi trường `.venv`.
2. Kiểm tra SHA-256 của ZIP trước khi giải nén. Giải nén `backend/` thành `C:\backend`, phần `infra/C/...` về đường dẫn `C:\...` tương ứng. Giữ ACL chặt cho `.env`, token và file mật khẩu broker.
3. Tạo virtualenv tại `C:\backend\.venv`, rồi cài `C:\backend\requirements.txt`. Xem lại `.env` để khớp host, cổng và tên miền mới. Tránh cho backend kết nối thiết bị trước khi các tham số đã đúng.
4. Nhập XML trong `infra/tasks/` bằng Task Scheduler hoặc `schtasks /create /xml ... /tn ...`, kiểm tra tài khoản chạy và quyền. Dịch vụ `Cloudflared` cần được cài lại với lệnh có `--token-file C:\ProgramData\cloudflared\token`; `Mosquitto` là dịch vụ Windows riêng. Kiểm tra cấu hình Mosquitto và đường dẫn file chứng chỉ/mật khẩu nếu có.
5. Chạy `python -m uvicorn main:app --host 127.0.0.1 --port 10000` từ `C:\backend` để kiểm tra `/health` trước. Sau đó mới bật nhiệm vụ và tunnel, kiểm tra HTTPS, MQTT, dữ liệu mới và quy tắc tường lửa.

Không chép nguyên gói lên web công khai. Nếu VPS mới khác hệ điều hành/đường dẫn, cần chỉnh các lệnh tác vụ và đường dẫn cấu hình trước khi chạy.
