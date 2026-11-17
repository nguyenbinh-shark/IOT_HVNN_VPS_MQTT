# Hướng dẫn vận hành, sao lưu và bảo trì web tưới cây

Cập nhật ngày **13/11/2026**, giờ Việt Nam (UTC+7). Tài liệu dành cho bản **VPS Windows + MQTT + FastAPI + React** đang phục vụ tại https://plantwatering.dpdns.org.

## 1. Mở tài liệu và tìm mã nguồn

Trên VPS, mở **`C:\backend\BAT_DAU_TAI_DAY.html`** bằng trình duyệt để đọc bản hướng dẫn này. Đây là file HTML nội bộ, không cần đưa vào thư mục web công khai.

| Vị trí trên VPS | Nội dung |
|---|---|
| `C:\backend` | Backend đang chạy |
| `C:\backend\.env` | Cấu hình và khóa riêng của máy chủ |
| `C:\backend\tomato_mqtt.db` | Database SQLite mặc định |
| `C:\backend\static` | Giao diện đã build; không phải mã nguồn React |
| `C:\backend\exports_csv` | CSV được tạo và tải từ web |
| `C:\backend\docs` | Hướng dẫn vận hành, hướng dẫn Drive, nhật ký thay đổi |
| `C:\backend\google-apps-script` | `DriveBackup.gs` và `appsscript.json` để sao chép sang Google |
| `C:\backend\source-snapshots` | ZIP mã nguồn giao diện và ZIP mã backend tại lúc bàn giao |
| `C:\backend\kiem_tra_he_thong_vps.py` | Công cụ kiểm tra chỉ đọc, không gửi lệnh tưới |
| `C:\backend\docs\BAN_GIAO_DA_XAC_MINH.json` | Thời điểm kiểm tra và checksum các file đã bàn giao |

Mã nguồn phát triển trên máy cá nhân: `P:\prj_2026.1\IOT_HVNN_VPS_MQTT`. ZIP React lưu trên VPS chứa `src`, cấu hình build và lockfile; không chứa `node_modules`, `.env` hoặc database. ZIP backend lấy từ **file thật trên VPS**, tránh nhầm với bản local có thể khác.

## 2. Luồng hoạt động

```text
STM32 / thiết bị thử → MQTT → Backend C:\backend → SQLite
                                  ↓                    ↓
                          WebSocket → Web       Xuất CSV tại VPS
                                                       
Google Apps Script → HTTPS /drive-backup/changes → Google Drive
```

Web được FastAPI phục vụ tại cổng `10000`, đi qua Cloudflare Tunnel ra HTTPS. Tác vụ Windows **`TomatoBackend`** gọi `wscript.exe C:\backend\run-background.vbs`; VBS đặt thư mục làm việc và chạy Uvicorn ẩn. Tác vụ có trigger khi máy khởi động.

Hệ thống chính trong hướng dẫn này là VPS/MQTT. Các tài liệu cũ mô tả Worker/D1 là bối cảnh của một nhánh khác; không dùng endpoint Worker để thay endpoint VPS. Kiểm tra hiện tại cho thấy `cloudflare_sync_enabled: false`.

## 3. Dùng giao diện web

### 3.1. Đăng nhập và chọn thiết bị

1. Mở https://plantwatering.dpdns.org.
2. Đăng nhập bằng tài khoản đã được quản trị viên cấp. Hộp thoại đã bỏ ô địa chỉ máy chủ và danh sách tài khoản mẫu.
3. Chọn đúng thiết bị ở thanh trên. Thiết bị đã dùng trong phiên kiểm tra là `stm32_hvnn_test_01` — “Hệ thống tưới tự động (Trạm 1)”.
4. Kiểm tra kết nối, thời điểm gói tin cuối và chế độ Live/Demo trước khi đọc số liệu.

| Vai trò | Mục đích |
|---|---|
| Admin | Vận hành, chỉnh thông số và quản lý tài khoản |
| User | Vận hành; chỉ xem thông số cấu hình |
| Guest | Theo dõi số liệu và nhật ký |

Tài liệu không ghi mật khẩu, JWT hay khóa sao lưu. Quyền truy cập thực tế cần được kiểm tra ở API khi bàn giao tài khoản; việc nút bị ẩn trên web không tự chứng minh API đã giới hạn đúng.

### 3.2. Ba tab chính

- **Giám sát & Điều khiển:** sơ đồ bồn/bơm/van, cảm biến, thời tiết và biểu đồ. Hàng A dùng lịch; B dùng độ ẩm đất; C dùng độ ẩm kết hợp điều kiện không khí/VPD.
- **Nhật ký & Cảnh báo:** xem sự kiện, cảnh báo và lịch sử thao tác.
- **Cài đặt:** thông số điều khiển, hiệu chuẩn cảm biến, tài khoản và khu vực CSV.

Sơ đồ có 12 chậu. B-1/B-3 là hai điểm đo của hàng B; C-1/C-3 là hai điểm đo của hàng C. Giá trị `daily_l` là lượng tích lũy trong ngày, không phải lượng nước tăng thêm ở mỗi dòng.

Biểu đồ nhỏ **Tổng nước tưới** so sánh ba đường A/B/C trên cùng thang đo bắt đầu từ 0; tổng số lít vẫn hiển thị riêng. Khi phân tích CSV, không cộng toàn bộ cột “nước hôm nay” qua các dòng vì sẽ đếm lặp. Muốn tính nước theo ngày cần xét giá trị tích lũy, lần reset bộ đếm và dữ liệu thiếu.

### 3.3. F5 giữ nguyên vị trí

- Web ghi nhớ tab đang mở và vị trí cuộn riêng của từng tab trong **sessionStorage** của cửa sổ/tab trình duyệt đang dùng.
- Nhấn **F5** sẽ tải dữ liệu mới và trở về tab/vị trí đã lưu.
- Chuyển giữa các tab của web cũng khôi phục vị trí từng tab.
- Khi nội dung chưa đủ chiều cao, web theo dõi thay đổi kích thước tối đa khoảng 8 giây để khôi phục; thao tác cuộn/chạm/bấm phím của người dùng sẽ dừng chờ khôi phục.
- Đây không phải chức năng lưu biểu mẫu nháp. Thông số chưa bấm lưu có thể mất khi F5.
- Khi trình duyệt chặn storage hoặc phiên được kết thúc/xóa, không bảo đảm giữ vị trí; mở một tab mới có thể bắt đầu ở trang giám sát.

Mã liên quan: `web-hmi/src/utils/usePagePosition.ts`, được gọi trong `App.tsx`. Khóa lưu: `TOMATO_CURRENT_TAB`, `TOMATO_TAB_SCROLL_overview`, `TOMATO_TAB_SCROLL_logs`, `TOMATO_TAB_SCROLL_config`.

### 3.4. Điều khiển và cài đặt

Trong chế độ thủ công, mở van nhánh cần tưới trước khi bật bơm. Quan sát lại telemetry để biết trạng thái thiết bị sau khi gửi lệnh. Thông báo REST/MQTT “đã gửi” chưa phải xác nhận cơ khí rằng bơm/van đã thực hiện.

Tại Cài đặt, kiểm tra đơn vị trước khi lưu: độ ẩm là %, thể tích là lít, lưu lượng L/phút, thời gian là giây và VPD là kPa. **Lưu & Gửi thông số** gửi cấu hình tới thiết bị qua MQTT; cần xác nhận lại tại thiết bị khi nghiệm thu. E-STOP trên web phụ thuộc đường truyền và bộ điều khiển.

Theme sáng/tối đổi ở thanh trên; phần tóm tắt giữ gradient với chữ đã tăng tương phản. Bản bàn giao đã sửa nhãn SVG và chữ trên nền sáng/tối; chưa có kiểm tra đầy đủ mọi kích thước điện thoại.

## 4. CSV trên VPS và Google Drive khác nhau thế nào?

| Thao tác/cơ chế | Nguồn | Nơi lưu | Khi nào cập nhật |
|---|---|---|---|
| “Sao lưu dữ liệu hôm nay ngay” trên web | SQLite | `exports_csv` trên VPS | Khi bấm; tạo lại toàn bộ CSV của ngày theo logic backend |
| Worker CSV chạy trong backend | SQLite | `exports_csv` trên VPS | Lặp khoảng 30 phút khi backend đang chạy |
| “Xuất CSV theo khoảng thời gian” | SQLite theo bộ lọc | File tải về máy người dùng | Khi yêu cầu xuất |
| Apps Script `backupNow` / `backupIncremental` | API riêng của VPS | Thư mục Google Drive | Khi chạy tay / lịch 15 phút đã cài trên Google |

**Nút trên web không trực tiếp chạy Apps Script và không xác nhận file trên Google Drive đã cập nhật.** Với phương án không cài app, lịch Drive chạy trên Google, độc lập việc trình duyệt đang mở hay đóng. Tùy chọn cũ `GOOGLE_DRIVE_BACKUP_PATH` chỉ sao chép ra thư mục đồng bộ cục bộ nếu được cấu hình; phương án Apps Script không cần dùng nó.

Worker CSV tại VPS dùng ngày hệ thống VPS và so sánh chuỗi `recorded_at` trong mã hiện tại. Apps Script nhóm ngày theo UTC+7. Cần thống nhất timestamp thiết bị và múi giờ VPS khi đối chiếu dữ liệu gần nửa đêm; không mặc định hai cơ chế sẽ luôn chọn cùng tập dòng nếu timestamp lẫn múi giờ.

### 4.1. Tải file mới nhất từ web

1. Vào Cài đặt → **Sao lưu Google Drive**.
2. Bấm **Sao lưu dữ liệu hôm nay ngay** và chờ hoàn thành.
3. Web tải lại danh sách trước khi báo thành công; nút tải bị khóa trong lúc đang tạo/lấy danh sách.
4. Kiểm tra thời gian sửa, dung lượng rồi bấm **Tải về** ở danh sách vừa cập nhật.
5. Mở đúng file vừa tải. Chrome có thể thêm `(1)`, `(2)` khi tên đã tồn tại trong Downloads; file cũ đang mở trong Excel không tự đổi nội dung.

Tên hiển thị/tải từ web: **`Tuoi_cay_YYYY-MM-DD.csv`**. Tên file thật trên VPS vẫn có mã thiết bị, ví dụ `tuoi_cay_stm32_hvnn_test_01_2026-11-13.csv`, giúp phân biệt các thiết bị.

### 4.2. Các lỗi CSV đã xử lý

- Sửa URL tải về đúng `/backups/{filename}`, bỏ nhầm tiền tố `/api`.
- Ghi CSV với đúng một UTF-8 BOM và kết thúc dòng CRLF, không để Windows tự nhân đôi xuống dòng.
- CSV có 27 cột, dùng dấu phẩy, trường có dấu phẩy/xuống dòng được quote.
- Danh sách và tải file dùng `Cache-Control: no-store`; URL file có `?v=` theo thời gian sửa/kích thước, request frontend cũng bỏ cache.
- Không dùng bookmark URL tải cũ để kết luận dữ liệu mới. Tải từ danh sách vừa làm mới.

Nếu Excel hiện một cột: dùng **Data → From Text/CSV**, chọn UTF-8 và dấu phân cách comma. Nếu đã tải bản cách dòng trước đây, xuất/tải lại file mới; bản cũ trong Downloads không được tự sửa.

## 5. Cài/cập nhật sao lưu Google Drive không cần app

Mã hiện tại: **v2**, lấy thêm telemetry theo ID, lịch **15 phút**. Có hướng dẫn riêng đầy đủ hơn ở `GOOGLE_DRIVE_APPS_SCRIPT.md` cùng thư mục.

### 5.1. Các bước thao tác trong Apps Script

1. Mở https://script.google.com và chọn đúng dự án sao lưu đang dùng.
2. Mở file `C:\backend\google-apps-script\DriveBackup.gs` trên VPS. Sao chép **toàn bộ nội dung** thay mã trong `Code.gs` (hoặc file `.gs` đang dùng). Tránh giữ hai bản khai báo cùng hàm/const trong một dự án.
3. Lưu mã. Với dự án mới, dùng manifest `appsscript.json` đi kèm; múi giờ là `Asia/Ho_Chi_Minh`.
4. Vào **Project Settings → Script properties**, cấu hình bảng dưới.
5. Ở danh sách chọn hàm trên thanh công cụ, chọn **`backupNow`** → **Run**. Cấp quyền Google cho đúng dự án của mình trong lượt đầu.
6. Kiểm tra kết quả trong **Executions** và mở Drive xem file thực.
7. Chọn **`renameBackupFolders`** → Run nếu cần đổi tên thư mục cũ ngay. Bản mã mới cũng tự chuyển tên một lần trong lượt sao lưu.
8. Chọn **`installBackupTriggers`** → Run. Hàm thay lịch backup cũ bằng một lịch `backupIncremental` mỗi 15 phút; giữ trigger khác của dự án.
9. Vào **Triggers**, kiểm tra handler và lịch. Sau đó xem **Executions** có ít nhất một lượt tự động thành công.

**Không cần bấm Deploy và không cần triển khai Web App.** Chỉ lưu code rồi chạy các hàm trên. Trên VPS chỉ lưu bản mã; phải cập nhật đúng dự án Google để mã mới có hiệu lực trên Google.

| Script property | Giá trị |
|---|---|
| `API_BASE` | `https://plantwatering.dpdns.org` |
| `FOLDER_ID` | `16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ` |
| `BACKUP_READ_TOKEN` | Giá trị hiện tại của biến cùng tên trong `C:\backend\.env`; bỏ dấu nháy bao ngoài nếu có |
| `DEVICE_FOLDER_NAMES` | Tùy chọn, JSON ánh xạ mã thiết bị sang tên thư mục |

Ví dụ thuộc tính tùy chọn, không chứa khóa:

```json
{"stm32_hvnn_test_01":"Vườn cà chua"}
```

Mở `.env` trực tiếp trên VPS để lấy khóa hiện tại. Không đưa khóa vào mã `.gs`, ảnh chụp, tài liệu hoặc console. Người có quyền sửa Apps Script có thể đọc Script properties.

### 5.2. Cơ chế lấy thêm dữ liệu

1. Đọc cursor **`BACKUP_CURSOR_V2`**: ID telemetry cuối đã lưu thành công.
2. Gọi `/drive-backup/changes` với header `X-Backup-Token`, chỉ lấy ID mới hơn cursor. Backend chốt snapshot và phân trang 500 bản ghi.
3. Giải mã CSV Base64, kiểm SHA-256, số dòng và ID trước khi ghi.
4. Nhóm theo thiết bị/ngày Việt Nam. Mỗi thiết bị có thư mục như **Trạm tưới 01**, mỗi ngày một file **`Tuoi_cay_YYYY-MM-DD.csv`**.
5. Tải CSV hiện có trên Drive, ghép ID chưa có, ghi lại file khi có bổ sung và đọc kiểm tra lại. Dữ liệu truyền từ VPS là phần mới; **file CSV trên Drive được ghi lại**, không có thao tác append tại chỗ.
6. Chỉ tăng cursor sau khi toàn bộ nhóm của trang đã ghi và xác minh. Lỗi giữa chừng sẽ được thử lại; đối chiếu ID giúp tránh thêm trùng.
7. Nếu không có dữ liệu mới, không đọc/ghi lại CSV. Mỗi lượt tối đa 12 trang, có thời hạn mục tiêu khoảng 4 phút; lượt sau tiếp tục phần còn lại.

Thông báo “thêm 733 bản ghi; đã lưu đến ID 734” là số dòng telemetry, không phải số lần tưới. Lượt đầu lấy bù lịch sử nên có thể nhiều; ID cũng có thể có khoảng trống và không đồng nghĩa tổng số bản ghi.

### 5.3. Qua ngày và dữ liệu muộn

Ngày mới tạo file mới. Dữ liệu có ID mới nhưng thời gian đo thuộc ngày cũ được thêm vào file ngày cũ tương ứng. Ngày được xác định từ `recorded_at` đổi sang UTC+7; timestamp không có múi giờ được hiểu là UTC trong router Drive hiện tại.

Lịch 15 phút là lịch được cài, không phải cam kết chạy đúng từng giây. Xem Executions để biết thời gian chạy thực tế. Khi Google/VPS gián đoạn, lượt tiếp theo lấy bù từ cursor cuối nếu dữ liệu nguồn còn tồn tại.

### 5.4. Phạm vi sao lưu và phục hồi

- Bản Drive chỉ chứa **telemetry CSV**; chưa sao lưu tài khoản, cấu hình, lịch sử lệnh, toàn bộ cảnh báo hay toàn bộ SQLite.
- Sửa nội dung một ID cũ sau khi đã vượt cursor không tự đồng bộ lại.
- File trên 40 MB bị từ chối theo giới hạn chủ động của mã hiện tại (được nâng từ 8 MB lên 40 MB để phù hợp khi hệ thống ghi nhận > 100.000 bản ghi/ngày); cần kế hoạch chia nhỏ trước khi tiếp tục, không tăng cursor bằng tay.
- Sau khi thay/phục hồi database, kiểm tra cursor và ID trước khi chạy tiếp. HTTP 409 yêu cầu đối chiếu nguồn; không tùy tiện đặt lại mốc.
- Chỉ khi đã xác nhận đúng nguồn và thư mục đích, có thể xóa **riêng `BACKUP_CURSOR_V2`** trong Script properties để lấy lại lịch sử; không xóa token hoặc toàn bộ properties. Dữ liệu cùng ID khác nội dung sẽ bị báo lỗi để kiểm tra.
- CSV chưa có công cụ tự động khôi phục ngược đầy đủ về SQLite. Muốn khôi phục toàn hệ thống phải có bản SQLite nhất quán và cấu hình riêng được quản lý an toàn.

## 6. Kiểm tra VPS

Các lệnh dưới chạy bằng PowerShell trên VPS. Trong phiên Codex có RTK thì thêm `rtk` trước lệnh shell; VPS không bắt buộc cài RTK.

```powershell
# Công cụ chỉ đọc: kiểm tra API, task và file giao diện, không điều khiển tưới
C:\backend\.venv\Scripts\python.exe C:\backend\kiem_tra_he_thong_vps.py

# Health tại máy chủ và qua Internet
Invoke-RestMethod http://127.0.0.1:10000/health
Invoke-RestMethod https://plantwatering.dpdns.org/health

# Kiểm tra tác vụ và listener
Get-ScheduledTask -TaskName TomatoBackend
Get-ScheduledTaskInfo -TaskName TomatoBackend
Get-NetTCPConnection -LocalPort 10000 -State Listen

# Kiểm tra tiến trình tunnel
Get-Process -Name cloudflared -ErrorAction SilentlyContinue
```

`status: healthy` chứng minh endpoint trả lời, chưa chứng minh cảm biến/bơm thật đang hoạt động. Kiểm tra thêm `mqtt_connected`, dữ liệu thiết bị có mới và xác nhận ở hiện trường. `cloudflare_sync_enabled: false` là trạng thái nhánh đồng bộ phụ tại lần kiểm tra, không đồng nghĩa Tunnel HTTPS bị tắt.

### 6.1. Khởi động lại backend khi cần

Chỉ restart khi bảo trì, vì việc này ngắt API/WebSocket/MQTT tạm thời. Sửa tài liệu hoặc thay static frontend không cần restart Python.

```powershell
# Khi backend vẫn có listener: helper xác minh đúng Uvicorn và task trước khi dừng
C:\backend\.venv\Scripts\python.exe C:\backend\restart_drive_backend_vps.py
```

Helper kiểm tra import, đúng tiến trình phục vụ cổng 10000, đúng đường dẫn Python và task. Nếu báo không khớp hoặc không có listener, dừng để kiểm tra thông báo. Khi xác nhận backend đã dừng và không còn listener cổng 10000, khởi động task:

```powershell
Start-ScheduledTask -TaskName TomatoBackend
```

Sau đó kiểm tra health và chờ MQTT kết nối lại, có thể cần 30–60 giây. Không dùng lệnh dừng tất cả tiến trình Python. Trạng thái task sau khi VBS đã tách tiến trình không thay thế kiểm tra listener/health.

## 7. Cập nhật giao diện về sau

1. Giải nén ZIP React vào thư mục làm việc riêng hoặc dùng repo local hiện tại. Không sửa trực tiếp file JS đã minify trong `static/assets`.
2. Trong thư mục `web-hmi`, cài dependency từ lockfile và kiểm tra:

```powershell
npm ci
npm run typecheck
npm run build:vps
```

3. `build:vps` ghi bản build vào `backend/static` tương đối từ cây nguồn. Chạy trong cây làm việc, rồi sao chép bản build tới VPS.
4. Trước khi thay web đang phục vụ, lưu toàn bộ `C:\backend\static` vào một thư mục phiên bản trong `deployment-backups`.
5. Upload **assets trước**, rồi thay `index.html` cuối; giữ assets cũ cho các tab đang mở.
6. Từ máy cá nhân đã có SSH alias, có thể dùng:

```powershell
scp -r backend/static/assets vps-tomato:C:/backend/static/
scp backend/static/index.html vps-tomato:C:/backend/static/index.html
```

7. Mở HTTPS, kiểm tra sáng/tối, đăng nhập, tab Cài đặt/Nhật ký, cuộn rồi F5; thử tạo/tải CSV. Không cần gửi lệnh bơm/van để kiểm tra thay đổi giao diện.
8. Nếu cần quay lui, khôi phục đúng `index.html` và các assets của cùng phiên bản đã lưu. Không ghép index một bản với JS/CSS bản khác.

Backend live có thể khác backend local. Trước lần cập nhật Python tiếp theo, lấy và so sánh file trên VPS; không upload đè toàn bộ `C:\backend` từ checkout chưa đối chiếu. Giữ riêng `.env`, SQLite, CSV và virtualenv.

## 8. Tra lỗi nhanh

| Hiện tượng | Kiểm tra / xử lý |
|---|---|
| F5 về trang chính | Nạp bản mới bằng Ctrl+F5 một lần, chọn tab cần dùng rồi thử F5; kiểm tra trình duyệt có chặn sessionStorage không |
| Tab còn đúng nhưng vị trí lệch | Nội dung có thể thay chiều cao, quyền tài khoản hoặc dữ liệu chưa tải xong; chờ tải và tránh cuộn trong lúc khôi phục |
| CSV HTTP 404 | Làm mới danh sách; dùng URL `/backups/...` do API trả, không `/api/backups/...`; kiểm tra file còn trong `exports_csv` |
| Web báo tạo CSV xong nhưng đang xem file cũ | Tải từ danh sách mới; kiểm tra tên `(1)/(2)`, thời gian sửa và file Excel đang mở; không dùng bản cũ trong Downloads |
| CSV có dòng trống xen kẽ | Tạo/tải lại bằng bản đã sửa newline; đừng sửa bằng cách xóa dòng tùy ý nếu có trường chứa xuống dòng |
| Drive chưa cập nhật sau khi bấm web | Nút web tạo file trên VPS; chạy `backupNow` trong Apps Script hoặc chờ trigger đã xác nhận |
| Apps Script không thấy `backupNow` | Thay toàn bộ mã v2, lưu, kiểm tra lỗi cú pháp và chọn hàm ở thanh công cụ; không tìm nút Deploy |
| Drive checksum sai | Kiểm tra đã thay toàn bộ mã v2 dùng Base64; không bỏ kiểm checksum để lưu file lỗi |
| HTTP 401 khi sao lưu Drive | Kiểm tra token mới nhất giữa `.env` và Script properties, bỏ dấu nháy bao ngoài; không in token để debug |
| HTTP 409 | Kiểm tra database/cursor/nguồn và thư mục đích trước khi cân nhắc reset cursor |
| Trùng tên thư mục/file hoặc cùng ID khác nội dung | Đối chiếu file thực, giữ bản cần bảo toàn; không tự gộp/xóa để vượt lỗi |
| Web mở được nhưng số liệu đứng | Phân biệt API, WebSocket, MQTT và tuổi gói tin thiết bị; health xanh chưa đủ |
| Local health được nhưng HTTPS lỗi | Kiểm tra cloudflared/Tunnel/DNS; tránh restart backend nhiều lần khi local API vẫn tốt |
| Không thấy lượt tự động trên Drive | Kiểm tra đúng tài khoản Google, Triggers và Executions; chạy `installBackupTriggers` rồi xác nhận lượt thật |

## 9. Nội dung đã xác minh và việc còn lại

**Đã làm trong đợt 13/11/2026:**

- Cải thiện sáng/tối, đăng nhập gọn, chữ SVG/tóm tắt rõ hơn, biểu đồ nước A/B/C.
- Sửa đường tải, BOM/newline CSV và cơ chế bỏ cache cho file mới.
- Triển khai nhớ tab/vị trí cuộn; kiểm tra trực tiếp trên Chrome: F5 tại phần dưới Cài đặt vẫn ở đúng tab và vị trí ổn định.
- Typecheck/build giao diện đạt; HTTPS đang tham chiếu JS `index-DC_mTU3j.js`, CSS `index-Cdvd-muR.css` tại thời điểm bàn giao.
- Backend `/health` trả healthy, MQTT connected, frontend bundled; đã đối chiếu task và đường dẫn file trên VPS.
- Các kiểm thử backend/Apps Script trong đợt sửa trước đã đạt; người dùng đã báo chạy tay thành công một lượt thêm 733 dòng. Đây không phải bằng chứng rằng trigger 15 phút hoặc bản đổi tên mới nhất đã chạy trên Google.

**Còn cần xác nhận khi vận hành/nghiệm thu:**

- Đúng bản Apps Script trong tài khoản Google, tên thư mục và ít nhất một lượt trigger 15 phút thực sự thành công.
- Mobile và toàn bộ màn hình ở cả hai theme; quyền API từng vai trò và phiên đăng nhập hết hạn.
- ACK/timeout lệnh và cấu hình, tuổi dữ liệu trước lệnh khởi động, telemetry xác nhận xóa lỗi. Không coi “publish MQTT” là thiết bị đã thi hành.
- Thống nhất timestamp gần nửa đêm, sao lưu SQLite đầy đủ và diễn tập phục hồi.
- Kiểm tra bơm/van/phao/bảo vệ vật lý với thiết bị thật có người giám sát; đợt viết tài liệu không gửi lệnh điều khiển.

Chi tiết đề xuất cải thiện nằm trong `RA_SOAT_WEB_2026-11-13.md`; đó là ghi nhận tại thời điểm rà soát, không phải danh sách chức năng đã triển khai hết.
