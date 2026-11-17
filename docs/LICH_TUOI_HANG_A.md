# Lịch tưới Hàng A: 1–24 lần/ngày

Trong **Cài đặt → Hàng A**, chọn **Số lần tưới trong ngày**, nhập giờ cho từng lần, rồi bấm **Lưu & Gửi thông số** bằng tài khoản Admin. Ví dụ 4 lần: 06:00, 10:30, 14:00, 17:00. Khi giảm số lần, các lịch cuối danh sách bị bỏ khỏi cấu hình.

Lịch lặp hằng ngày theo RTC của thiết bị, trong chế độ AUTO. Mỗi lần dùng cùng tiêu chí dừng theo thể tích hoặc thời lượng và giới hạn mở van tối đa. Nếu đến giờ mà van A còn mở hoặc đang khóa lỗi, thiết bị bỏ qua mốc đó, không xếp hàng tưới bù.

Hai mảng `scheduleHour` / `scheduleMinute` cùng độ dài 1–24 xác định số lần và giờ tưới. Không có trường đếm riêng trong MQTT. Cấu hình hai mốc cũ vẫn hợp lệ. Web, backend và firmware từ chối mảng rỗng, không khớp độ dài, giá trị ngoài miền hoặc trùng giờ/phút.

## Trạng thái triển khai

Web và backend đã triển khai lên **https://plantwatering.dpdns.org ngày 17/11/2026**. Backend đã được khởi động lại bằng helper kiểm tra đúng tiến trình; health healthy, database connected và MQTT connected sau khi khởi động lại. Đã đối chiếu SHA-256 của 19 tệp trên VPS; index, JavaScript và CSS qua HTTPS khớp bản build. Không thay cấu hình/lịch đang lưu và không gửi lệnh điều khiển thiết bị trong quá trình triển khai.

**Chưa nạp firmware STM32**. Firmware cũ chỉ đọc hai mốc đầu; chọn một mốc trên web cũng cần firmware mới để loại bỏ mốc thứ hai cũ trên thiết bị. Muốn sử dụng đầy đủ 1–24 lịch trên trạm, cần firmware tương ứng với bo đang dùng.

Bản quay lui web/API nằm tại `C:\backend\deployment-backups\row-a-schedule-20261117-191128`. Bản sao lưu toàn backend, SQLite nhất quán và môi trường đã tải về thư mục riêng ngoài Git; archive và database đã kiểm tra nguyên vẹn, bản khôi phục cục bộ đã qua smoke test trước khi cập nhật. Khi thay giao diện, giữ assets cũ và thay index cuối.

Kiểm thử chưa xác nhận phần cứng thực hiện tưới, firmware lưu bền vững hay thiết bị đã nhận cấu hình. API trả `mqtt_published` chỉ cho biết kết quả gửi MQTT, không phải ACK thiết bị.

## Kiểm tra đã thực hiện

- TypeScript typecheck và build VPS: đạt; build còn cảnh báo kích thước chunk trên 500 kB.
- Kiểm thử web: tăng/giảm 1–24 lịch, giữ hai giờ cũ, chặn lịch sai/trùng, chọn lịch kế tiếp và chuyển ngày: đạt.
- Ba kiểm thử backend: xác thực lịch, lưu/đọc đủ 24 mốc bằng SQLite tạm và mock MQTT, từ chối dữ liệu sai trước khi ghi/gửi: đạt.
- Kiểm thử controller C thật với GPIO/modem/RTC giả lập trên máy: đạt, gồm mốc cuối, một lần/ngày lặp sang ngày mới và điều kiện AUTO/bồn nước.
- Kiểm tra cú pháp controller bằng ARM GCC với header STM32F401 thật: đạt; chưa build/link toàn bộ firmware.
- Kiểm thử cũ `backend/test_mqtt_message_logs.py` lỗi import `MqttMessageLog` từ `db.py`; lỗi này nằm ngoài thay đổi lịch tưới.
- Chưa kiểm tra trực quan: công cụ truy cập trình duyệt không khả dụng.

Chạy từ thư mục gốc, với các công cụ đã cài:

```powershell
rtk npm --prefix web-hmi run typecheck
rtk npm --prefix web-hmi run test:schedule
rtk npm --prefix web-hmi run build:vps
rtk python -X utf8 firmware_stm32/tests/run_host_tests.py
```

Kiểm thử backend chạy tại `backend`:

```powershell
rtk .venv/Scripts/python.exe -X utf8 -m unittest test_row_a_schedule
```
