# HƯỚNG DẪN SỬA CHỮA, TỐI ƯU VÀ NÂNG CẤP HỆ THỐNG IoT TƯỚI CÀ CHUA

> **Tài liệu kỹ thuật nội bộ** — Cập nhật: 11/11/2026  
> **Dự án:** Hệ thống tưới tự động 3 hàng cà chua (12 chậu) so sánh 3 phương pháp tưới  
> **Đơn vị:** Dự án IoT nông nghiệp thông minh — Học viện Nông nghiệp Việt Nam (HVNN)

---

## MỤC LỤC
1. [Tổng kết các vấn đề phát hiện và đánh giá hệ thống](#1-tong-ket-cac-van-de-phat-hien-va-danh-gia-he-thong)
2. [Chi tiết vấn đề P0: Đồng bộ Firmware và Cloudflare Worker API](#2-chi-tiet-van-de-p0-dong-bo-firmware-va-cloudflare-worker-api)
3. [Chi tiết vấn đề P0: Khắc phục giao diện Web HMI (Báo động giả, E-STOP, Cấu hình)](#3-chi-tiet-van-de-p0-khac-phuc-giao-dien-web-hmi)
4. [Kế hoạch nâng cấp P1: Giám sát, Báo động chủ động & So sánh nước](#4-ke-hoach-nang-cap-p1-giam-sat-bao-dong-chu-dong--so-sanh-nuoc)
5. [So sánh chuyên sâu với các nền tảng IoT phổ biến (ThingsBoard, Blynk, Home Assistant)](#5-so-sanh-chuyen-sau-voi-cac-nen-tang-iot-pho-bien)
6. [Quy trình bảo mật & Đổi thông tin xác thực](#6-quy-trinh-bao-mat--doi-thong-tin-xac-thuc)

---

## 1. TỔNG KẾT CÁC VẤN ĐỀ PHÁT HIỆN VÀ ĐÁNH GIÁ HỆ THỐNG

Sau khi rà soát toàn diện giữa mã nguồn Firmware (`src/main.cpp`), Backend Cloudflare Worker (`cloudflare-worker/src/api.ts`) và Frontend Dashboard (`app/dashboard.tsx`), các điểm yếu cốt lõi được nhận diện như sau:

| STT | Vấn đề phát hiện | Mức độ | Hiện trạng & Rủi ro | Giải pháp xử lý |
| :---: | :--- | :---: | :--- | :--- |
| **01** | **Firmware và API không khớp giao thức** | **P0 (Nghiêm trọng)** | Firmware đang code gửi MQTT và webhook Apps Script cũ; trong khi backend là HTTPS Worker API. Thiết bị thật chưa thể ghi dữ liệu vào D1. | Chuyển toàn bộ module mạng 4G trong `main.cpp` sang gửi HTTPS lệnh AT hoặc TinyGsmClientSecure gọi đúng 4 endpoint v1. |
| **02** | **Báo động giả trên Web khi chưa có dữ liệu** | **P0 (Giao diện)** | Khi D1 trống (`latest == null`), code tính `latest?.tank_ok === 1` cho ra `false`, dẫn tới bật đèn đỏ "BỒN CẠN!" và khóa nút bấm tưới. | Tách trạng thái `latest == null` thành trạng thái "Đang chờ thiết bị", chỉ báo cạn khi thiết bị thật gửi `tank_ok = false`. |
| **03** | **Hiểu nhầm về nút E-STOP** | **P0 (An toàn)** | Web ghi "ngắt điện ngay lập tức", nhưng thực chất chỉ xếp lệnh `stop` vào hàng đợi Worker để thiết bị kéo về (độ trễ 4G). | Sửa lại nhãn thành "Dừng khẩn cấp qua 4G (phần mềm)" kèm khuyến cáo: "Sự cố rò rỉ/chập điện tại chỗ phải dập aptomat vật lý ngay". |
| **04** | **Lệnh điều khiển thiếu thời hạn (TTL)** | **Đã sửa trên Worker** | Lệnh tưới bấm lúc 10h sáng nếu thiết bị mất mạng thì 3 ngày sau có mạng lại có thể bị kích hoạt tưới bất ngờ. | Đã nạp cơ chế `COMMAND_TTL_MS = 600.000` (10 phút). Quá 10 phút chưa ACK thì lệnh tự chuyển thành `expired`. |
| **05** | **Thiếu trường hiệu chuẩn trong Cài đặt** | **P0 (Kỹ thuật)** | Form Cài đặt trên HMI bị lược bỏ phần hiệu chuẩn ADC khô/ướt 4 cảm biến, thời gian tối đa, thời gian nghỉ thấm, cực tính phao. | Khôi phục toàn bộ biểu mẫu hiệu chuẩn cảm biến và bảo vệ chống chạy khô. |
| **06** | **Nội dung giả định không có thực** | **P0 (Trung thực)** | Xuất hiện số liệu bịa như áp suất 2.5 bar, số hotline giả, trạng thái "đã thiết kế PCB", "khung AI sẵn sàng". | Làm sạch hoàn toàn, chỉ giữ lại các thông số có thực trong tài liệu yêu cầu. |
| **07** | **Thiếu bảng so sánh lượng nước 3 hàng** | **P1 (Nghiên cứu)** | Đề tài nhằm so sánh 3 phương pháp tưới nhưng Web chưa có bảng/biểu đồ so sánh trực quan % nước tiết kiệm giữa 3 hàng theo ngày. | Bổ sung widget "Hiệu quả sử dụng nước & Đối chứng 3 phương pháp". |
| **08** | **Chưa có cảnh báo chủ động (Alert Push)** | **P1 (Vận hành)** | Chỉ thấy sự cố khi mở web. Nếu nửa đêm bồn cạn hoặc nghẹt ống thì không ai biết. | Tích hợp Webhook Telegram Bot gửi tin nhắn cảnh báo đỏ đến điện thoại người quản lý. |

---

## 2. CHI TIẾT VẤN ĐỀ P0: ĐỒNG BỘ FIRMWARE VÀ CLOUDFLARE WORKER API

### 2.1. Bảng đối chiếu định dạng dữ liệu (Payload Contract)

Thiết bị (ESP32/STM32 + modem A7670C) bắt buộc phải giao tiếp qua HTTPS với Cloudflare Worker theo chuẩn sau:

#### A. Gửi dữ liệu đo chu kỳ (Mỗi 60 giây)
- **Endpoint:** `POST https://automatic-plant-watering-api.datahub-shark.workers.dev/api/v1/telemetry`
- **Header:**  
  `Authorization: Bearer <DEVICE_TOKEN>`  
  `Content-Type: application/json`
- **Body JSON:**
```json
{
  "device_id": "stm32_01",
  "seq": 101,
  "recorded_at": "2026-11-11T08:00:00+07:00",
  "soil_pct": [38.5, 42.0, 45.2, 44.0],
  "temp_c": 29.4,
  "rh_pct": 71.0,
  "vpd_kpa": 1.22,
  "rows": [
    {"id": 1, "daily_l": 2.1, "valve": false},
    {"id": 2, "daily_l": 1.8, "valve": true},
    {"id": 3, "daily_l": 2.4, "valve": false}
  ],
  "tank_ok": true,
  "pump_on": true
}
```
*Lưu ý:* `seq` phải là số nguyên tăng dần bền vững (lưu vào Flash/NVS), không reset về 0 khi khởi động lại để đảm bảo chống ghi trùng trên D1.

#### B. Gửi sự kiện tưới / Sự cố tức thời
- **Endpoint:** `POST https://automatic-plant-watering-api.datahub-shark.workers.dev/api/v1/events`
- **Body JSON:**
```json
{
  "device_id": "stm32_01",
  "event_id": "evt-20261111-0012",
  "recorded_at": "2026-11-11T08:05:00+07:00",
  "row": 2,
  "type": "target_volume",
  "liters": 2.0,
  "details": {"duration_sec": 420, "pulses": 900}
}
```

#### C. Lấy lệnh điều khiển từ Web (Polling chu kỳ 5–10 giây khi có 4G)
- **Endpoint:** `GET https://automatic-plant-watering-api.datahub-shark.workers.dev/api/v1/commands?device_id=stm32_01`
- **Phản hồi:**
```json
{
  "device_id": "stm32_01",
  "commands": [
    {"id": 15, "action": "start", "row": 2, "created_at": "2026-11-11T08:10:00Z"}
  ]
}
```

#### D. Xác nhận đã thi hành lệnh (ACK)
- **Endpoint:** `POST https://automatic-plant-watering-api.datahub-shark.workers.dev/api/v1/commands/ack?device_id=stm32_01`
- **Body JSON:** `{"id": 15}`

---

## 3. CHI TIẾT VẤN ĐỀ P0: KHẮC PHỤC GIAO DIỆN WEB HMI

### 3.1. Sửa lỗi logic hiển thị bồn nước & sự kiện
- **Trước khi sửa:** `const tankOk = latest?.tank_ok === 1;` ➔ Khi `latest = null`, web hiển thị `tankOk = false`, giao diện chuyển màu đỏ cảnh báo bồn cạn giả tạo và khóa cứng toàn bộ nút bấm.
- **Sau khi sửa:**
  ```typescript
  const hasData = mode === "demo" || latest !== null;
  const tankOk = mode === "demo" ? simTankOk : (latest ? latest.tank_ok === 1 : null);
  ```
  Nếu `tankOk === null`: Hiển thị huy hiệu xám **"Chờ kết nối thiết bị"**, không bật báo động đỏ.

### 3.2. Sửa nội dung an toàn nút Dừng Khẩn Cấp (E-STOP)
- Đổi nhãn nút và hộp thoại cảnh báo:
  > **DỪNG KHẨN CẤP QUA MẠNG 4G:**  
  > *Lệnh này sẽ phát lệnh dừng phần mềm tới bộ điều khiển qua đường truyền 4G (thiết bị nhận và cắt van/bơm trong vòng 5-10 giây). Nếu có sự cố rò rỉ điện, chập cháy hoặc vỡ ống nước khẩn cấp ngay tại vườn, công nhân phải gạt Aptomat vật lý trong tủ điện IP65 ngay lập tức!*

### 3.3. Khôi phục đầy đủ các thông số Cấu hình & Hiệu chuẩn
Trong tab `Cài đặt & Hiệu chuẩn`, phải bổ sung đầy đủ các trường mà firmware cần:
1. **Lịch tưới Hàng 1:** Giờ/phút lần 1, lần 2, thể tích đặt (L), thời gian tối đa (giây).
2. **Ngưỡng Hàng 2:** Ngưỡng mở Low (%), Ngưỡng ngắt High (%), Thể tích đặt (L), Thời gian nghỉ thấm (giây), Thời gian tối đa (giây).
3. **Ngưỡng Hàng 3 & Vi khí hậu:** Ngưỡng mở/ngắt cơ sở, Ngưỡng VPD Nóng (kPa), % Tăng ngưỡng ẩm khi nóng, Hệ số tăng nước thể tích khi nóng, Thời gian nghỉ thấm.
4. **Hiệu chuẩn ADC 4 Cảm biến độ ẩm đất:** Giá trị ADC Khô (đất khô kiệt) và Giá trị ADC Ướt (đất bão hòa) cho từng chậu 1, 3 của Hàng 2 và Hàng 3.
5. **Cực tính công tắc phao:** Chọn mức tín hiệu LOW là bồn cạn hay bồn đầy để phù hợp với phao cơ thực tế.

---

## 4. KẾ HOẠCH NÂNG CẤP P1: GIÁM SÁT, BÁO ĐỘNG CHỦ ĐỘNG & SO SÁNH NƯỚC

### 4.1. Bổ sung Widget So sánh Lượng nước 3 Hàng (Mục tiêu nghiên cứu chính)
Mục tiêu cốt lõi của đề tài là trả lời câu hỏi: **Phương pháp nào tiết kiệm nước nhất và hiệu quả nhất cho cây cà chua?**
Web cần có:
- Thống kê tổng lít nước tích lũy hôm nay, 7 ngày qua, và toàn vụ theo từng hàng.
- Tỷ lệ phần trăm chênh lệch:
  $$\text{Tỷ lệ tiết kiệm} = \frac{V_{\text{Hàng 1}} - V_{\text{Hàng } 2/3}}{V_{\text{Hàng 1}}} \times 100\%$$
- Nút bấm **"Xuất dữ liệu CSV"** để sinh viên/kỹ sư tải bảng số liệu phục vụ viết báo cáo khoa học hoặc khóa luận tốt nghiệp.

### 4.2. Tích hợp Cảnh báo qua Telegram Bot (Miễn phí & Tin cậy)
Thay vì chờ người mở web mới thấy lỗi:
- Tạo 1 Telegram Bot miễn phí qua `@BotFather`.
- Cloudflare Worker khi phát hiện `tank_empty` hoặc `ERROR_NO_FLOW` sẽ tự động kích hoạt `fetch('https://api.telegram.org/bot<TOKEN>/sendMessage')`.
- Nội dung tin nhắn gửi thẳng vào nhóm Zalo/Telegram của đội vận hành vườn:
  ```text
  🚨 [CẢNH BÁO VƯỜN CÀ CHUA]
  Thời gian: 08:15:30 11/11/2026
  Sự cố: MẤT DÒNG CHẢY HÀNG 2 (ERROR_NO_FLOW)
  Hiện tượng: Van 2 đang mở nhưng lưu lượng kế không đếm xung.
  Hành động: Kiểm tra màng lọc đầu hút và bơm 12V ngay!
  ```

---

## 5. SO SÁNH CHUYÊN SÂU VỚI CÁC NỀN TẢNG IoT PHỔ BIẾN

| Tiêu chí | Web Tự Xây (Hiện tại) | ThingsBoard (Mã nguồn mở) | Blynk IoT (Thương mại) | Home Assistant (Nhà thông minh) |
| :--- | :--- | :--- | :--- | :--- |
| **Phù hợp đề tài** | ⭐⭐⭐⭐⭐ Tùy biến 100% theo đúng 3 hàng cà chua và thuật toán VPD | ⭐⭐⭐⭐ Rất mạnh về biểu đồ và phân tích đối chứng dữ liệu | ⭐⭐⭐ Dễ làm app điện thoại, nhưng giới hạn logic phức tạp | ⭐⭐⭐ Mạnh về tự động hóa gia đình, nông nghiệp cần cấu hình nhiều |
| **Chi phí vận hành** | **0 VNĐ / tháng** (Cloudflare Worker + Pages + D1 miễn phí) | Cần thuê VPS (100k - 200k/tháng) nếu tự host | Có phí gói Pro nếu vượt số lượng widget/thiết bị | Cần máy tính mini (Raspberry Pi / mini PC) chạy liên tục tại vườn |
| **Cảnh báo di động** | Cần code thêm Telegram Bot | Có sẵn Rule Engine gửi Email, SMS, Telegram | Có sẵn Notification trên App điện thoại | Có sẵn App Companion push notification |
| **Giao diện công nhân** | **Rất tốt** (SOP tiếng Việt, mô phỏng tập sự, sơ đồ P&ID) | Phức tạp, giao diện dashboard thiên về kỹ sư giám sát | Giao diện nút bấm đơn giản, dễ dùng trên điện thoại | Giao diện thẻ phẳng, trực quan |
| **Khả năng ngoại tuyến** | Firmware chạy độc lập, web chỉ giám sát | Firmware chạy độc lập | Đòi hỏi kết nối server Blynk liên tục | Local broker trong mạng LAN |

**Khuyến nghị chiến lược:**
- Tiếp tục duy trì giao diện Web tự xây hiện tại vì nó **được đo ni đóng giày cho quy trình vận hành nông nghiệp** (chế độ tập sự, sơ đồ thủy lực 12 chậu, SOP tiếng Việt cho công nhân).
- Bổ sung thêm tính năng **Xuất CSV** và **Telegram Bot** vào Worker là hệ thống sẽ hoàn chỉnh tương đương một giải pháp chuyên nghiệp mà hoàn toàn không mất chi phí duy trì hàng tháng.

---

## 6. QUY TRÌNH BẢO MẬT & ĐỔI THÔNG TIN XÁC THỰC

Do trong quá trình thử nghiệm, một số thông tin xác thực mẫu đã xuất hiện trên màn hình, chủ dự án cần thực hiện quy trình sau trước khi bàn giao đưa vào vận hành thực địa:

### 6.1. Đổi mật khẩu tài khoản Admin
1. Mở trang Web: <https://datahub-shark.github.io/automatic-plant-watering/>
2. Đăng nhập bằng tài khoản `admin` / `Tomato@2026!`.
3. Bấm nút **[Đổi MK]** ở góc trên bên phải.
4. Nhập mật khẩu mới (tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số). Mật khẩu mới sẽ được mã hóa bằng chuẩn PBKDF2 (100.000 vòng lặp) và lưu đè an toàn vào Cloudflare D1.

### 6.2. Thay đổi Tokens Cloudflare Secrets (Khi nạp bo thật)
Chạy 3 lệnh sau trong terminal thư mục `backend-site`:
```powershell
cd P:\prj_2026.1\IOT_HVNN\backend-site
npx wrangler secret put DEVICE_TOKEN --config cloudflare-worker/wrangler.jsonc
npx wrangler secret put ADMIN_TOKEN --config cloudflare-worker/wrangler.jsonc
npx wrangler secret put BACKUP_TOKEN --config cloudflare-worker/wrangler.jsonc
```
Nhập chuỗi token bí mật mới ngẫu nhiên và bảo mật. Sau đó nạp token mới này vào file cấu hình của STM32 và Google Apps Script.
