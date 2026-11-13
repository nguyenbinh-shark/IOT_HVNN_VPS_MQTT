# Dọn repo để cập nhật bản nguồn — 13/11/2026

## Kết quả

- Chuyển 37 file, tổng 20.562.745 byte, sang bản lưu ngoài repo.
- Loại khỏi cây nguồn các gói bàn giao đã sinh, CSV thử nghiệm, build cũ và file SQLite rỗng ở thư mục gốc.
- Giữ một bản PDF và một bản DOCX gốc trong `docs`; bản trùng ở thư mục gốc được lưu bên ngoài.
- Chuyển các script vá lỗi/cài chuyển tiếp/tạo dữ liệu thử/đóng gói dùng một lần và hướng dẫn Worker/setup cũ ra bản lưu.
- Giữ kiểm thử backend và kiểm thử Apps Script hiện hành; giữ ba công cụ vận hành trong `scripts`.
- Viết lại README gốc và backend, thêm mục lục tài liệu và hướng dẫn công cụ.
- Sửa đường dẫn/tên topic cũ trong tài liệu pinout; giữ thông số phần cứng tham khảo.
- Bổ sung `.gitignore`/`.dockerignore` cho đầu ra CSV, build, ZIP bàn giao và cache.

## Thông số nội bộ được giữ

Theo yêu cầu dùng repo private cho nhóm cộng tác, tài liệu thông số kết nối/tài khoản/API được giữ nguyên nội dung. File `THONG_TIN_HE_THONG.md` chuyển từ thư mục gốc sang `docs/THONG_TIN_HE_THONG.md`; checksum trước/sau trùng nhau.

Các template cấu hình `backend/.env.example`, `firmware/include/secrets.example.h` và cấu hình local đang dùng không bị sửa trong đợt dọn. Mã chức năng Python, React, firmware và Apps Script không bị thay đổi.

## Bản lưu và cách khôi phục

Bản lưu nằm ngoài repo tại:

```text
P:\prj_2026.1\_repo_cleanup\IOT_HVNN_VPS_MQTT_20261113_092315
```

- `removed/`: các file/thư mục đã chuyển ra, giữ cây đường dẫn tương ứng trong repo.
- `originals/`: README và các file cấu hình/tài liệu trước khi chỉnh nội dung.
- `cleanup-manifest.json`: danh sách file, dung lượng và SHA-256 đã đối chiếu sau khi di chuyển.

Muốn phục hồi một file, sao chép đúng file từ `removed` hoặc `originals` về đường dẫn tương ứng trong repo; đối chiếu bản hiện có trước khi ghi đè. Không cần chép lại toàn bộ thư mục cũ.

## Kiểm tra đã thực hiện

- TypeScript: `npm run typecheck` đạt.
- Frontend: `npm run build:vps` đạt, tạo lại static với JS `index-DC_mTU3j.js`, CSS `index-Cdvd-muR.css`.
- Backend: 8 kiểm thử unittest đạt bằng SQLite tạm.
- Apps Script: 9 nhóm tình huống mock đạt.
- Các liên kết file trong README/tài liệu hiện hành đã được kiểm tra tồn tại.

Đợt dọn này chỉ tác động repo local, không triển khai thay đổi hoặc restart trên VPS. Các kiểm thử không gửi lệnh tới bơm/van thật.

## Khi cập nhật repo private

Stage cả file mới/di chuyển và các file đã loại bỏ để bản remote phản ánh đúng cây nguồn đã dọn. Dọn cây làm việc không xóa các bản cũ trong lịch sử Git.

Bản ZIP nguồn sạch được tạo bên cạnh thư mục repo, không nằm trong chính repo; gói chỉ chứa các file nguồn/tài liệu được chọn theo Git, không kèm `.git`, dependency hoặc dữ liệu phát sinh.
