# Web tưới cây — hướng dẫn trên VPS

Cập nhật 13/11/2026. Thư mục vận hành: `C:\backend`.

**Mở `BAT_DAU_TAI_DAY.html`** bằng trình duyệt để đọc hướng dẫn chi tiết.

- [Hướng dẫn vận hành, CSV, Drive và bảo trì](docs/HUONG_DAN_VAN_HANH_VPS.md)
- [Cài/cập nhật Apps Script](docs/GOOGLE_DRIVE_APPS_SCRIPT.md)
- [Nhật ký thay đổi và phạm vi đã kiểm tra](docs/THAY_DOI_2026-11-13.md)
- Mã Apps Script: `google-apps-script/DriveBackup.gs` và `appsscript.json`.
- Nguồn React và bản backend thực tế: `source-snapshots`.
- Chạy kiểm tra chỉ đọc: `.venv\Scripts\python.exe kiem_tra_he_thong_vps.py`.

Web: https://plantwatering.dpdns.org · Health: https://plantwatering.dpdns.org/health.

F5 giữ tab/vị trí cuộn trong phiên trình duyệt. Nút sao lưu trên web tạo CSV tại VPS; lịch Drive 15 phút chạy riêng trong Google Apps Script, cần xác nhận trong Triggers/Executions.

Tài liệu này và hướng dẫn vận hành mới là tài liệu cho nhánh VPS/MQTT. Các ghi chú cũ về Worker/D1, tài khoản mẫu hoặc đường dẫn API khác chỉ dùng tham khảo lịch sử. Không sao chép thông tin xác thực từ tài liệu cũ để cấu hình.
