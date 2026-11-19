# Công cụ vận hành được giữ lại

| File | Chức năng | Nơi chạy |
|---|---|---|
| `kiem_tra_he_thong_vps.py` | Kiểm tra health local/HTTPS, static assets và task; chỉ đọc | VPS Windows, thư mục backend ở `C:\backend` |
| `restart_drive_backend_vps.py` | Kiểm tra rồi restart đúng backend Uvicorn tại cổng 10000 | VPS Windows, chỉ chạy khi bảo trì |
| `inspect_simulator_config.py` | Xem cấu hình kết nối và tiến trình sim; không in mật khẩu | Windows, truyền đường dẫn thư mục backend |
| `backup_vps_code.py` | Chụp mã nguồn backend đang chạy trên VPS sang repo backup riêng, lọc secret | VPS Windows |
| `secure_vps_github.py` | Bảo vệ credential GitHub trên VPS bằng Windows DPAPI (hỗ trợ `backup_vps_code.py`) | VPS Windows |
| `deploy_firmware_web.py` | Triển khai gói cập nhật web/OTA có kiểm tra SHA-256 và tự rollback | VPS Windows |

Ví dụ trên máy phát triển, từ thư mục gốc repo:

```powershell
python scripts/inspect_simulator_config.py backend
```

Ví dụ trên VPS sau khi chép công cụ cần dùng vào `C:\backend`:

```powershell
C:\backend\.venv\Scripts\python.exe C:\backend\kiem_tra_he_thong_vps.py
```

Các script audit, deploy dùng một lần, phục hồi VPS 14/11 và script sinh báo cáo/biểu đồ đã được dọn khỏi workspace. Mã chức năng hiện hành nằm trực tiếp trong `backend`, `web-hmi`, `firmware_stm32` và `google-apps-script`.
