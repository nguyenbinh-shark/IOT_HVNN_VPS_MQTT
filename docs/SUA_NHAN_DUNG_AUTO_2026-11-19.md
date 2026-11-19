# Sửa nhãn dừng AUTO và người thực hiện — 19/11/2026

Đã triển khai lên VPS, release `event-history-20261119T014423Z`.

## Nguyên nhân và cách sửa

Thiết bị phát `target_volume` rồi phát thêm `manual_stop` với lý do
`Huy dot do trang thai khoa/huy`. Bộ ghi MQTT trước đây gán tên người gửi
lệnh `stop` cũ mà không giới hạn thời gian; API và web còn có cơ chế đoán
người thực hiện theo lệnh gần sự kiện.

`backend/event_history.py` tạo cùng một cách hiển thị cho REST và WebSocket:

- Chỉ đổi nhãn thành `auto_stop` khi sự kiện hủy nói trên nối tiếp sự kiện
  hoàn tất của cùng thiết bị, cùng hàng: thời gian nhận cách tối đa 30 giây,
  thời gian thiết bị cách tối đa 3 giây, lượng nước khớp trong 0,001 L nếu có.
- Nếu thiếu bằng chứng hoàn tất, hiển thị trung tính `cycle_cancelled`, không
  tự khẳng định đã tưới xong hoặc có người tắt.
- Các lệnh thủ công chỉ được đối chiếu trong 120 giây trước thời điểm nhận
  sự kiện, đúng thiết bị, hành động, hàng và trạng thái đã phát MQTT. Không
  dùng lệnh tương lai hoặc đang chờ do mất mạng.
- Web dùng tên do backend trả về, không tự suy đoán từ danh sách lệnh.
- Loại, lý do và nội dung lịch sử gốc được giữ nguyên trong cơ sở dữ liệu;
  API cung cấp thêm `source_type` và `source_reason` để đối chiếu.

Không đổi firmware STM32, đường gửi lệnh hay cấu hình tưới. Việc gán tên
cho thao tác thủ công vẫn là đối chiếu theo thời gian/hành động/hàng; firmware
hiện chưa trả mã lệnh để xác nhận quan hệ từng lệnh với từng sự kiện.

## Kiểm tra

- 12 kiểm thử hồi quy sự kiện và 3 kiểm thử lịch Hàng A: đạt.
- Render `LogsTab`: nhãn AUTO, hủy trung tính, bỏ đoán tên, giữ tên thao tác
  thủ công hợp lệ: đạt.
- TypeScript, Vite build VPS, `git diff --check`: đạt.
- Trước sửa, build từ nguồn cục bộ cho đúng tên asset JS/CSS của web đang chạy;
  hash `api.py`, `mqtt.py`, `static/index.html` cũng khớp VPS.
- Sau triển khai: 21 file khớp hash; backend healthy, MQTT connected.
- API trực tiếp và API công khai trả 28 sự kiện `auto_stop` không kèm người
  thực hiện. Sự kiện 721 trả `auto_stop`, giữ `source_type=manual_stop`.
- Cấu hình thiết bị và các bản ghi gốc 706, 709, 712, 715 trước/sau triển khai
  không đổi. Không gửi lệnh thử xuống thiết bị.

Đây là xác nhận cách ghi/hiển thị sự kiện và dịch vụ web, không phải thử nghiệm
thể tích nước thực tế hoặc xác nhận chuyển động vật lý của van.

## Triển khai và khôi phục

Bundle cục bộ: `artifacts/event-history/event-history.zip`.
Nguồn build: `artifacts/event-history/web/`.
Backup trên VPS: `C:/backend/deployment-backups/event-history-20261119T014423Z/`.
Backup gồm các file cũ, manifest và `verification.json`; không chứa `.env`.

`scripts/deploy_event_history.py` kiểm tra hash nguồn trước khi thay file,
không khởi động lại backend lúc đang nạp firmware, kiểm tra import trước khi
restart, phát trang index sau asset, tự phục hồi file nếu kiểm tra thất bại.
Script chuẩn bị bundle giữ hash của bản trước lần triển khai này, vì vậy
sẽ từ chối nếu dùng lại trực tiếp trên nguồn VPS đã thay đổi.
