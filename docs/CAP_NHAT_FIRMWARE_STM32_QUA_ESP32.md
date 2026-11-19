# Cập nhật firmware STM32 qua ESP32 trên web

**Quy tắc reset hiện tại (bản `esp32-control-20261118-135714`):** reset thủ công, không cooldown, không timeout chờ ACK và không khóa nút theo trạng thái nạp/bận/chờ phản hồi trên web/backend. Mỗi lần xác nhận gửi đúng một lệnh MQTT QoS 0, không retained, không tự gửi lại. Các phần cập nhật theo phiên bản bên dưới ghi lại những quy tắc cũ đã được thay thế. Timeout tải/nạp firmware và nhận biết trạng thái MQTT là các chức năng riêng, không phải timeout reset.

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
2. Bấm **Kiểm tra STM32**. Chờ ESP32 phản hồi probe đầy đủ có `DEV_ID=0x423`. Kết quả không tự hết hạn theo thời gian; cần kiểm tra lại sau reset, mất kết nối hoặc mỗi lần gửi lệnh nạp. Việc probe có thể tạm dừng lõi STM32 trong thời gian ngắn.
3. Chọn đúng `.bin` và bấm **Tải tệp lên máy chủ**. Kiểm tra tên, kích thước, SHA-256 và xác nhận đúng bản build. Tải tệp chưa gửi lệnh nạp.
4. Tích xác nhận điều kiện vận hành, rồi bấm **Cập nhật STM32** khi kết quả kiểm tra đang hợp lệ.
5. Theo dõi phản hồi: tải tệp → xóa flash → ghi → đọc lại kiểm tra. Phần trăm là tiến độ **từng giai đoạn**, không phải tổng tiến trình.
6. Chỉ khi nhận `flash: OK ...` sau tín hiệu bắt đầu của lần nạp hiện tại, web mới hiển thị **ESP32 báo nạp thành công**. Sau đó kiểm tra telemetry mới, cấu hình, đồng hồ và trạng thái bơm/van. Đây là bước xác nhận ứng dụng chạy lại trên phần cứng.

## Khi gặp lỗi

- **Máy chủ ↔ MQTT** chỉ mô tả kết nối backend với broker; không chứng minh ESP32 đang online hoặc STM32 đã nhận firmware. ESP32 upstream không có heartbeat định kỳ; thời gian phản hồi gần nhất không phải chỉ báo online liên tục.
- Không thấy STM32: kiểm tra đúng loại chip, nguồn, SWDIO/SWCLK/GND/NRST và bảo vệ đọc flash theo hướng dẫn bộ nạp. Không tự xóa bảo vệ từ web.
- Tải thất bại: kiểm tra URL công khai, Wi-Fi, DNS/TLS và các lớp xác thực của proxy. Tệp không cần được đặt trên PC cùng mạng ESP32.
- Đang tải firmware mà không có kết quả sau **120 giây**, tổng tác vụ quá 10 phút, máy chủ khởi động lại hoặc ESP32 báo bận: giữ kết quả **chưa xác nhận**, không tự gửi lại. ESP32 gửi bản tin `online` mới giữa tác vụ cũng chuyển ngay sang trạng thái này vì có thể đã khởi động lại hoặc kết nối lại MQTT. Kiểm tra STM32; probe đầy đủ mới cho phép mở khóa thử lại nhưng không biến lần nạp trước thành thành công.
- Web hiển thị giai đoạn tải/xóa/ghi/kiểm tra và thời gian đã chờ. Hết thời gian chờ chỉ thay đổi cách báo trạng thái và khóa gửi lại; không hủy tác vụ phần cứng hay tự reset ESP32/STM32.
- `verify 100%` chỉ xác nhận giai đoạn đọc lại dữ liệu. Web tiếp tục chờ `flash: OK`; nếu sau 120 giây không có kết quả cuối cùng thì báo **chưa xác nhận**, không coi đó là xác nhận STM32 đã chạy lại.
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

## Sửa trạng thái chờ ngày 18/11/2026

- Log do ESP32 báo: lần 11:06 tải 110.148 byte, ghi/đọc kiểm tra và báo `flash: OK` lúc 11:07:50. Lần 11:18 chỉ báo bắt đầu tải, sau đó có `online` mới mà không có kết quả nạp. Backend cũ không xử lý sự kiện kết nối lại này nên giữ dòng đang tải đến hạn chờ chung.
- Trong lúc kiểm tra, một tác vụ mới lúc 11:32 tải tệp 110.340 byte, báo program 100% và verify 100%; VPS chưa nhận `flash: OK`. Không dùng verify 100% thay cho xác nhận STM32 đã chạy lại.
- Bản sửa thêm hạn chờ 120 giây riêng cho tải tệp và bước chờ kết quả sau verify 100%, phát hiện ESP32 kết nối lại giữa tác vụ, giữ khóa gửi lại cho đến khi có yêu cầu kiểm tra và phản hồi chip mới. Web có tên giai đoạn và thời gian đã chờ.
- Đã qua 11 kiểm thử OTA cô lập, TypeScript và build VPS. Đã triển khai 23 tệp, kiểm tra checksum trên VPS; JS/CSS công khai khớp bản build. HTML công khai có thêm script thống kê Cloudflare. Health/MQTT đã kiểm tra sau triển khai; URL ký với User-Agent `ESP32HTTPClient` trả HTTP 200, 110.340 byte và đúng SHA-256 khi tải thử từ VPS. Đây không phải phép thử tải trên ESP32.
- Chỉ cập nhật dịch vụ web sau khi tác vụ đã báo verify 100% và không có kết quả cuối hơn 120 giây; giữ marker khóa tác vụ và lưu trạng thái/nhật ký trước cập nhật. Không gửi lệnh nạp, probe SWD hoặc reset thiết bị trong quá trình sửa. Bản sao trên VPS: `C:\backend\deployment-backups\ota-state-20261118-1140`.
- Chưa xác định nguyên nhân ESP32 dừng tải hoặc không gửi kết quả cuối. Cần mã nguồn đúng firmware ESP32 đang chạy và log nối tiếp để kiểm tra tải HTTPS, watchdog, mất nguồn/kết nối và khâu chạy lại STM32.
## Cập nhật 18/11/2026: reset và trạng thái MQTT ESP32

Bảng nạp firmware trên web đã bổ sung **Reset ESP32** và tách trạng thái máy chủ ↔ MQTT, ESP32 ↔ MQTT, ESP32 ↔ STM32. Thông tin ESP32 gồm ID, IP Wi-Fi, phiên bản firmware, RSSI, thời gian chạy, bận/rảnh và thời điểm phản hồi gần nhất khi thiết bị cung cấp.

Nút reset dành cho Admin có xác nhận, khóa khi đang nạp hoặc ESP32 báo bận, chờ tối đa 60 giây để nhận phản hồi/kết nối lại. Sau khi đã có phản hồi, chỉ cần cách lần gửi trước ít nhất 5 giây để bấm reset tiếp. Đã gửi lệnh không đồng nghĩa thiết bị đã reset; không tự gửi lại. Lần nạp `unknown` vẫn giữ nguyên sau reset và cần kiểm tra STM32 lại.

Firmware ESP32 `ota-reliability-v2` gửi heartbeat mỗi 30 giây và Last Will không retained; web báo mất tín hiệu sau 90 giây hoặc khi nhận Last Will. Firmware cũ chưa có heartbeat sẽ được hiển thị là có phản hồi gần đây/chưa xác định, không coi backend MQTT connected là ESP32 online. Cần nạp bản v2 qua USB để có tín hiệu định kỳ; không nạp ảnh ESP32 bằng bảng STM32.

Bản web/backend: `esp32-control-20261118-131308`; 23 tệp đã được kiểm tra checksum khi triển khai, có bản sao tại `C:\backend\deployment-backups\esp32-control-20261118-131308`. Kiểm tra local: 20 test backend, typecheck/build, browser desktop/mobile với API giả và 9 tình huống host OTA đạt. Chưa reset hoặc nạp ESP32 thật trong lượt triển khai này.

## Bổ sung Reset STM32 và Reset EC600N

Bản `esp32-control-20261118-133237` thêm hai nút **Reset STM32** và **Reset EC600N** cạnh **Reset ESP32** trong tab cập nhật firmware, dành cho Admin ở chế độ Live. Các topic đã có trong mã ESP32:

| Nút | Topic MQTT | Phản hồi dùng trên web |
| --- | --- | --- |
| Reset ESP32 | `stm32/to_esp32/reset` | Đợi báo nhận lệnh và kết nối MQTT lại |
| Reset STM32 | `esp32/to_stm32/reset/stm32` | Đợi `reset stm32: OK` hoặc `FAILED`; phản hồi OK chưa chứng minh ứng dụng đã chạy lại |
| Reset EC600N | `esp32/to_stm32/reset/ec600n` | Đợi phát xung và `pulse done`/`burst done`; cần telemetry mới để xác nhận modem đã lên mạng |

Payload `reset`, QoS 0, không retained, không gửi lại tự động. Ba API `/firmware/reset-esp32`, `/firmware/reset-stm32`, `/firmware/reset-ec600n` yêu cầu Admin, đúng trạm và xác nhận. Khóa khi đang nạp, ESP32 báo bận hoặc đang chờ reset trước; khoảng cách giữa các lệnh reset ít nhất 5 giây sau khi đã có phản hồi. Nếu chưa có phản hồi, chờ tối đa 60 giây rồi báo `unknown` và cho thử lại thủ công. Tất cả reset làm hết hiệu lực kiểm tra SWD trước đó. Reset không xóa hoặc xác nhận thành công phiên nạp `unknown`.

Reset EC600N đi qua chân PING_STM32 và bộ xử lý tín hiệu trong STM32; cần dây tín hiệu và firmware STM32 phù hợp. Chỉ nhận `online` của ESP32 không xác nhận reset STM32/EC600N. Hai nút mới dùng giao thức sẵn có, không sửa firmware trong lượt này.

26 test backend và browser test ba nút trên desktop/mobile với API giả đạt; kiểm tra quyền, topic, xác nhận/hủy, khóa khi nạp, chờ xung, lỗi, timeout và chống gửi chồng lệnh. Lượt triển khai không phát lệnh reset tới thiết bị thật. Bản sao trước triển khai: `C:\backend\deployment-backups\esp32-control-20261118-133237`.

## Điều chỉnh thời gian bấm lại reset

Bản `esp32-control-20261118-134945` bỏ khóa cố định 60 giây sau mọi lệnh reset. Backend trả `retry_at` (sau lúc gửi 5 giây) và `deadline_at` (giới hạn chờ phản hồi 60 giây), web đếm ngược và tự mở lại nút. Có phản hồi ACK/xung/kết nối lại hoặc lỗi/từ chối thì được bấm tiếp sau khoảng cách tối thiểu 5 giây. Chưa có phản hồi vẫn khóa đến timeout 60 giây; không tự gửi lại lệnh. Khóa khi đang nạp hoặc ESP32 báo bận được giữ nguyên.

28 test backend và browser test có tình huống bấm lại sau ACK, đang chờ dù đã qua 5 giây, timeout mở nút và không tự gửi lại đều đạt. Bản sao trước triển khai: `C:\backend\deployment-backups\esp32-control-20261118-134945`. Không phát lệnh reset lên thiết bị thật để kiểm thử.

## Reset thủ công không khóa và GPIO một xung

Theo yêu cầu người dùng, bản `esp32-control-20261118-135714` bỏ toàn bộ cooldown/timeout/gate chờ phản hồi của reset trên web/backend. Nút reset không bị khóa bởi lần reset trước, trạng thái nạp hoặc busy; việc có chấp nhận thao tác hay không được firmware ESP32 phản hồi. Giữ xác thực Admin, chọn đúng trạm và xác nhận thao tác. API lỗi MQTT không tự gửi lại; GET trạng thái không phát lệnh GPIO.

Người dùng xác nhận “không ping liên tục” áp dụng cho **GPIO reset EC600N**, không phải heartbeat MQTT. Firmware ESP32 `ota-reliability-v3` dùng `esp_timer` one-shot hạ GPIO26 xuống LOW sau **300 ms**, độc lập với vòng xử lý MQTT/TLS. Lệnh trùng khi xung đang HIGH không kéo dài xung, không xếp hàng phát lại. GPIO chỉ lên HIGH khi có lệnh reset được chấp nhận; vòng đọc trạng thái/heartbeat không tự tạo xung. STM32 và heartbeat MQTT không thay đổi trong lượt này.

28 test backend, browser test bấm lặp ngay cả khi thiếu ACK/đang nạp, 10 tình huống host OTA/GPIO và build ESP32 đạt. Firmware v3 đã build thành tệp để nạp USB; chưa nạp ESP32 thật. Bản sao web/backend: `C:\backend\deployment-backups\esp32-control-20261118-135714`.
