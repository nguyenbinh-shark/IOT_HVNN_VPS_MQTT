# Sao lưu Google Drive mỗi 15 phút — bản v2

## Cập nhật từ bản đang dùng

1. Mở [DriveBackup.gs](../google-apps-script/DriveBackup.gs), sao chép **toàn bộ** nội dung. Trong dự án Apps Script hiện tại, thay toàn bộ mã `Code.gs` rồi lưu. Giữ ba Script properties đang có: `API_BASE`, `BACKUP_READ_TOKEN`, `FOLDER_ID`.
2. Chạy **`backupNow`**. Lần đầu sẽ đọc lại toàn bộ telemetry đang có trong database để thiết lập mốc v2; các dòng đã có trong CSV được đối chiếu ID để tránh thêm trùng. Mở Drive để kiểm tra file thực, tiếng Việt và số dòng.
3. Sau khi chạy thành công, chạy **`installBackupTriggers`**. Hàm này thay các lịch `backupDaily`/`backupIncremental` cũ bằng đúng **một lịch 15 phút**, giữ các lịch khác của dự án.
4. Mở **Triggers** xác nhận handler là `backupIncremental`, chạy mỗi 15 phút. Mở **Executions** xem ít nhất một lượt tự động hoàn thành.

Không cần Deploy thành Web App. Nếu dùng màn hình chọn hàm, `testBackupYesterday` của bản cũ đã được thay bằng `backupNow`.

## Cấu hình nếu tạo dự án mới

Tạo dự án ở [Google Apps Script](https://script.google.com/), thêm mã trên và [appsscript.json](../google-apps-script/appsscript.json). Trong **Project Settings → Script properties** thêm:

| Thuộc tính | Giá trị |
|---|---|
| `API_BASE` | `https://plantwatering.dpdns.org` |
| `FOLDER_ID` | `16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ` |
| `BACKUP_READ_TOKEN` | Giá trị mới nhất trong `C:\backend\.env` trên VPS, bỏ hai dấu nháy bao quanh nếu có |

Bạn tự cấp quyền Google cho dự án của mình ở lượt chạy đầu. Khóa chỉ đặt trong `.env` trên VPS và Script properties, không dán vào mã nguồn/chat/ảnh chụp. Người có quyền sửa dự án Apps Script có thể đọc các properties, nên chỉ chia sẻ quyền sửa với người tin cậy.

## Tên thư mục dễ đọc

Mã cập nhật đặt tên theo dạng `Trạm tưới 01`, `Trạm tưới 02`… thay cho `stm32_hvnn_test_01_b59b2065`. Thiết bị thử `backup_test_drive` dùng tên `Thử nghiệm sao lưu`. File vẫn là `Tuoi_cay_YYYY-MM-DD.csv`.

Sau khi thay mã `Code.gs` và lưu, chạy **`renameBackupFolders`** để đổi tên các thư mục cũ ngay. Chức năng đổi tên trực tiếp thư mục hiện có, giữ ID thư mục và các file bên trong. Nếu không chạy tay, lần sao lưu tiếp theo sẽ thực hiện chuyển tên một lần, kể cả khi không có dữ liệu mới.

Mã thiết bị được giữ trong mô tả thư mục để script nhận diện đúng, kể cả khi bạn đổi tên thủ công về sau. Nếu hai thiết bị có cùng số trạm hoặc một tên đã được dùng cho thư mục khác, script báo lỗi và không gộp dữ liệu.

Nếu muốn đặt tên riêng, thêm Script property tùy chọn `DEVICE_FOLDER_NAMES`, ví dụ:

```json
{"stm32_hvnn_test_01":"Vườn cà chua"}
```

Cấu hình tùy chọn này áp dụng khi tạo hoặc chuyển tên thư mục cũ. Thư mục đã có mã nhận diện có thể đổi tên thủ công trong Drive mà script vẫn tìm được.

## Mỗi lượt chạy làm gì?

- Đọc `BACKUP_CURSOR_V2` để biết ID cuối đã lưu chắc chắn.
- Gọi `GET /drive-backup/changes?after_id=...` bằng HTTPS và header `X-Backup-Token`. Chỉ tải các bản ghi mới có ID lớn hơn mốc.
- API chốt snapshot và phân trang 500 bản ghi; mỗi nhóm thiết bị/ngày chứa CSV mã hóa Base64, SHA256 và danh sách ID. Kiểm tra checksum sau khi giải mã Base64, tránh việc HTTP client loại UTF-8 BOM như bản cũ.
- Nhóm theo `recorded_at`, đổi sang UTC+7. Timestamp không có múi giờ được hiểu là UTC, phù hợp cách frontend hiện xử lý.
- Mỗi thiết bị có một thư mục riêng với tên dễ đọc như `Trạm tưới 01` trong [thư mục Drive đã chọn](https://drive.google.com/drive/folders/16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ), mỗi ngày một file `Tuoi_cay_YYYY-MM-DD.csv`.
- Đọc CSV hiện có, ghép thêm các ID chưa có, ghi lại file và kiểm tra nội dung đọc lại từ Drive. **Dữ liệu truyền từ VPS là phần mới; file CSV trên Drive vẫn được ghi lại khi bổ sung dòng.** Khi không có dữ liệu mới, không đọc/ghi lại CSV.
- Chỉ tăng cursor sau khi tất cả nhóm trong một trang đã được ghi và xác minh. Nếu dừng giữa chừng, lượt sau phát lại trang đó và đối chiếu ID trong file thật để tránh trùng.
- Chạy tối đa 12 trang/lượt và đặt mục tiêu dừng trước khoảng 4 phút. Nếu còn dữ liệu, lượt sau tiếp tục từ trang đã hoàn thành.

## Chuyển ngày và dữ liệu gửi muộn

Bản ghi của ngày mới tạo file ngày mới. Nếu STM32 gửi muộn bản ghi thuộc ngày trước, ID mới vẫn được đọc và bổ sung vào file ngày tương ứng, kể cả ngày cũ hơn hôm qua. Không khóa cứng file cũ sau nửa đêm, không cần tác vụ chốt ngày riêng.

Lịch 15 phút không bảo đảm đúng từng giây; khi Google trì hoãn hoặc VPS mất mạng, lần sau sẽ lấy bù từ cursor cuối. Không coi 15 phút là cam kết tuyệt đối về độ trễ hoặc lượng dữ liệu có thể mất.

## Tính toàn vẹn và giới hạn

- Chỉ sao lưu **telemetry CSV**. Chưa gồm toàn bộ database: tài khoản, cấu hình, lịch sử lệnh và sự kiện khác.
- Cơ chế dựa trên telemetry **chỉ thêm mới**, ID tăng dần. Nếu sửa nội dung các bản ghi có ID cũ trên VPS, thay đổi đó không tự được nhận diện sau khi đã vượt cursor.
- Nếu database được thay/phục hồi, cần kiểm tra cursor. API trả HTTP 409 khi mốc vượt database. Trường hợp cần lấy lại từ đầu, sau khi đối chiếu nguồn dữ liệu và thư mục đích, xóa **duy nhất `BACKUP_CURSOR_V2`** trong Script properties rồi chạy `backupNow`; dữ liệu đang có trên Drive được đối chiếu ID, không tự xóa.
- Cursor được ràng buộc với URL API và thư mục đích. Nếu đổi API/thư mục, script yêu cầu kiểm tra trước khi đặt lại mốc để tránh bỏ sót lịch sử.
- Không xóa dữ liệu trên VPS. Không tự xóa file Drive. Gặp file/thư mục trùng tên, ID trùng hoặc cùng ID khác nội dung thì báo lỗi để đối chiếu.
- File trên 40 MB sẽ báo lỗi và không tăng cursor của trang đó (Google Apps Script giới hạn tối đa 50 MB cho mỗi Blob); cần chia nhỏ CSV khi gặp giới hạn này.
- Hạn mức trigger dùng chung theo tài khoản. Kiểm tra thời gian thực tế trong Executions; nếu lượt chạy tăng lâu, cần tăng khoảng lịch hoặc chia dữ liệu.

## Đã kiểm tra / còn cần xác minh

Ngày 13/11/2026 đã cập nhật router v2 lên VPS và kiểm tra qua HTTPS công khai: 734 bản ghi, hai trang; checksum và danh sách ID hợp lệ, yêu cầu không có khóa bị từ chối. Backend healthy, MQTT đã kết nối lại sau restart. Bản module cũ được giữ ở `C:\backend\drive_backup-v1-20261113.py`.

Kiểm thử SQLite tạm và mock Apps Script đã đạt các tình huống: ID mới, snapshot, dữ liệu gửi muộn, chuyển ngày, CSV có dấu phẩy/xuống dòng, lỗi sau khi ghi file nhưng trước khi lưu cursor, phát lại không trùng, tiếp tục file v1, kiểm tra checksum, khóa sai và tạo đúng một lịch 15 phút.

Sau mốc kiểm tra trên, người dùng đã báo chạy tay thành công một lượt với thông báo thêm 733 bản ghi, lưu đến ID 734. Chưa quan sát trực tiếp bản mã mới nhất có đổi tên thư mục hoặc lượt trigger 15 phút trên Google. Cần kiểm tra mã đang lưu, thư mục Drive và ít nhất một lượt tự động trong Executions; không cần thay khóa đã cấu hình đúng chỉ để cập nhật mã.

## Tài liệu chính thức

- [ClockTriggerBuilder: everyMinutes](https://developers.google.com/apps-script/reference/script/clock-trigger-builder)
- [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas)
- [HTTPResponse](https://developers.google.com/apps-script/reference/url-fetch/http-response)
- [Script properties](https://developers.google.com/apps-script/guides/properties)
