# Cập nhật firmware STM32 qua ESP32 trên web

Tính năng ở tab riêng **Cập nhật firmware STM32 qua ESP32**, ngay dưới **Hướng dẫn sử dụng**, chỉ hiển thị cho **Admin**; gửi lệnh khi ở chế độ **Live**. Đã đưa phần này ra khỏi Cài đặt để tránh thao tác nhầm. Giao thức tương thích mã nguồn `ESP_OTA_STM32` trên `origin/main`, commit `2b6c377` ngày 17/11/2026.

Thông tin URL tải, Device ID riêng cho ESP32, bảng topic/payload và hướng dẫn cấp tài khoản/ACL: [MQTT ESP32 nạp STM32](MQTT_ESP32_OTA_STM32.md).

## Phạm vi bo mạch

Bộ nạp ESP32 hiện kiểm tra `DEV_ID=0x423`, chỉ hỗ trợ **STM32F401xB/C**, ảnh `.bin` tại `0x08000000`, giới hạn 256 KiB. Chip ít flash hơn vẫn bị ESP32 kiểm tra dung lượng thực trước khi ghi. **Không dùng bộ nạp này cho STM32F407 hoặc dùng tệp build F407 cho F401.** Kiểm tra vector khởi động trên máy chủ chỉ lọc một số tệp không hợp lệ; không xác định đầy đủ chip, chân GPIO hoặc chức năng của bản firmware.

ESP32 cần được nạp sẵn chương trình bộ nạp, có Wi-Fi và dây SWDIO, SWCLK, GND; dây NRST theo cấu hình phần cứng. Web không tự cập nhật firmware ESP32.

## Cấu hình máy chủ

Thêm vào `.env` riêng của backend rồi khởi động lại dịch vụ:

```dotenv
# Mã trạm thực sự được nối với ESP32 này; không phải client ID của ESP32.
OTA_DEVICE_ID=stm32_hvnn_test_01
# URL gốc của backend mà ESP32 tải tệp được, gồm tiền tố đường dẫn nếu có.
OTA_PUBLIC_BASE_URL=https://ten-mien-backend-cua-ban
# Tùy chọn; mặc định backend/firmware_uploads, ngoài thư mục static.
# OTA_STORAGE_DIR=C:/backend/firmware_uploads
```

Dùng kết nối MQTT hiện có của backend; thông tin đăng nhập chỉ nằm phía máy chủ. ACL của tài khoản MQTT backend cần cho phép subscribe `esp32/status`, publish `esp32/to_stm32/check` và `esp32/to_stm32/flash`. ACL của ESP32 cần quyền ngược lại. Không đưa thông tin đăng nhập broker vào mã web.

URL gốc phải phục vụ trực tiếp backend, ESP32 truy cập được và không bị trang đăng nhập/proxy challenge chặn. Tệp được cấp liên kết ký có hiệu lực 30 phút để ESP32 tải mà không cần JWT của trình duyệt. Liên kết và log HTTP chứa liên kết này cần được giữ riêng. Backend không tải các URL tùy ý do người dùng nhập. Tệp tải lên nằm ngoài static, được định danh SHA-256; sao lưu thư mục này nếu cần giữ các bản firmware. Có thể dọn thủ công các bản cũ khi bộ nạp rảnh.

**Giao thức upstream dùng topic dùng chung, không có mã trạm hoặc mã tác vụ trong phản hồi.** Chỉ cấu hình **một ESP32 nạp / một trạm** trong cùng namespace broker; không chạy đồng thời `test_web`, công cụ publish bên ngoài hoặc bộ nạp khác trên các topic này. Nếu có nhiều trạm, cần nâng cấp giao thức ESP32 để có topic riêng từng thiết bị và mã tác vụ trước khi mở rộng.

## Thao tác

1. Chọn đúng trạm gắn ESP32. Dừng tưới, kiểm tra bơm và các van đã tắt; giữ nguồn ổn định.
2. Bấm **Kiểm tra STM32**. Chờ ESP32 phản hồi probe đầy đủ có `DEV_ID=0x423`. Kết quả có hiệu lực 60 giây. Việc probe có thể tạm dừng lõi STM32 trong thời gian ngắn.
3. Chọn đúng `.bin` và bấm **Tải tệp lên máy chủ**. Kiểm tra tên, kích thước, SHA-256 và xác nhận đúng bản build. Tải tệp chưa gửi lệnh nạp.
4. Tích xác nhận điều kiện vận hành, kiểm tra lại STM32 nếu quá 60 giây, rồi bấm **Cập nhật STM32**.
5. Theo dõi phản hồi: tải tệp → xóa flash → ghi → đọc lại kiểm tra. Phần trăm là tiến độ **từng giai đoạn**, không phải tổng tiến trình.
6. Chỉ khi nhận `flash: OK ...` sau tín hiệu bắt đầu của lần nạp hiện tại, web mới hiển thị **ESP32 báo nạp thành công**. Sau đó kiểm tra telemetry mới, cấu hình, đồng hồ và trạng thái bơm/van. Đây là bước xác nhận ứng dụng chạy lại trên phần cứng.

## Khi gặp lỗi

- **Máy chủ ↔ MQTT** chỉ mô tả kết nối backend với broker; không chứng minh ESP32 đang online hoặc STM32 đã nhận firmware. ESP32 upstream không có heartbeat định kỳ; thời gian phản hồi gần nhất không phải chỉ báo online liên tục.
- Không thấy STM32: kiểm tra đúng loại chip, nguồn, SWDIO/SWCLK/GND/NRST và bảo vệ đọc flash theo hướng dẫn bộ nạp. Không tự xóa bảo vệ từ web.
- Tải thất bại: kiểm tra URL công khai, Wi-Fi, DNS/TLS và các lớp xác thực của proxy. Tệp không cần được đặt trên PC cùng mạng ESP32.
- Mất phản hồi trong 10 phút, máy chủ khởi động lại hoặc ESP32 báo bận: giữ kết quả **chưa xác nhận**, không tự gửi lại. Kiểm tra STM32; probe đầy đủ mới cho phép mở khóa thử lại nhưng không biến lần nạp trước thành thành công.
- Phản hồi retained bị bỏ qua. Lệnh gửi không retained, không tự thử lại. Giao thức hiện chưa có xác nhận tác vụ gắn ID; cần giữ quy tắc chỉ một nguồn gửi lệnh.

## Kiểm tra phần mềm

```powershell
rtk npm run typecheck
rtk npm run build:vps
# Từ backend, dùng môi trường Python có requirements.txt:
rtk .venv/Scripts/python.exe -X utf8 -m unittest test_firmware_ota -v
```

Các kiểm thử API dùng broker giả và thư mục tạm; không gửi lệnh đến thiết bị thật. Build và kiểm thử phần mềm không thay thế một lần nạp STM32 thực tế có giám sát.

## Bàn giao ngày 17/11/2026

- Đã triển khai giao diện và API lên `https://plantwatering.dpdns.org`, gán bộ nạp cho trạm **`stm32_hvnn_test_01`** theo thông tin người dùng. Không tạo trạm `stm32_01`.
- Người dùng xác nhận mục tiêu STM32F401 và **chưa lắp phần cứng bộ nạp**. Chưa gửi lệnh check SWD, flash hoặc reset đến thiết bị thật. Trạng thái sau triển khai: chưa có tác vụ nạp, chưa có probe hợp lệ nên nút nạp vẫn khóa.
- Typecheck/build, 6 nhóm kiểm thử OTA và thao tác giao diện với API giả trên desktop/mobile đã qua. Các kiểm thử hiện có về lịch hàng A và Drive backup đã qua. Test `test_backup_freshness` lỗi 401 do thiếu xác thực; đã tái hiện trên backend trước thay đổi này, chưa sửa trong phạm vi OTA.
- Kiểm tra trực tiếp VPS: health healthy, MQTT đã kết nối; `/firmware/status` trả 401 khi không xác thực, 200 với Admin; tải tệp với chữ ký sai trả 403. Đã kiểm tra checksum 25 tệp triển khai; HTML công khai khớp bản build.
- Bản sao trước triển khai và bản kiểm tra khôi phục nằm riêng ngoài Git ở `P:\prj_2026.1\_vps_maintenance_2026-11-17_ota`. Thư mục này chứa dữ liệu riêng và không được công khai. Bản backend cũ đã chạy kiểm tra khôi phục cục bộ với MQTT tắt.
