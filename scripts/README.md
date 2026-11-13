# Công cụ vận hành được giữ lại

| File | Chức năng | Nơi chạy |
|---|---|---|
| `kiem_tra_he_thong_vps.py` | Kiểm tra health local/HTTPS, static assets và task; chỉ đọc | VPS Windows, thư mục backend ở `C:\backend` |
| `restart_drive_backend_vps.py` | Kiểm tra rồi restart đúng backend Uvicorn tại cổng 10000 | VPS Windows, chỉ chạy khi bảo trì |
| `inspect_simulator_config.py` | Xem cấu hình kết nối và tiến trình sim; không in mật khẩu | Windows, truyền đường dẫn thư mục backend |

Ví dụ trên máy phát triển, từ thư mục gốc repo:

```powershell
python scripts/inspect_simulator_config.py backend
```

Ví dụ trên VPS sau khi chép công cụ cần dùng vào `C:\backend`:

```powershell
C:\backend\.venv\Scripts\python.exe C:\backend\kiem_tra_he_thong_vps.py
```

Các script vá CSV, cài module Drive, đổi token, tạo dữ liệu thử và đóng gói bàn giao dùng một lần đã được chuyển ra bản lưu ngoài repo trong đợt dọn 13/11/2026. Mã chức năng sau khi sửa nằm trực tiếp trong `backend`, `web-hmi` và `google-apps-script`.
