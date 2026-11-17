# CẨM NANG HƯỚNG DẪN SỬ DỤNG NHANH GIAO DIỆN WEB HMI

**Hệ thống:** Giám sát và điều khiển tưới nhỏ giọt đối chứng 3 hàng cà chua (STM32 · 4G MQTT · VPD)
**Địa chỉ truy cập:** [plantwatering.dpdns.org](https://plantwatering.dpdns.org)
**Mục đích tài liệu:** Hướng dẫn ngắn gọn, trực quan các thao tác sử dụng từng chức năng trên trang web dành cho người vận hành và nhóm nghiên cứu.

> [!NOTE]
> **3 quy tắc an toàn cần nhớ trước khi thao tác:**
> - **Kiểm tra chế độ:** Nhìn góc trên để biết đang ở **Live** (điều khiển vườn thật) hay **Demo** (mô phỏng trên trình duyệt).
> - **Quy tắc tưới thủ công:** Luôn **Mở van trước → Bật bơm sau**; khi dừng thì **Tắt bơm trước → Đóng van sau** để bảo vệ đường ống.
> - **Ý nghĩa lượng nước:** Hệ thống tính số lít nước từ định mức đầu nhỏ giọt (L/giờ) và thời gian tưới; cần kết hợp quan sát thực tế tại vườn khi kiểm tra đầu giọt.

---

## 1. Bố cục trang web và 4 khu vực chính

Giao diện gồm **Thanh trạng thái đầu trang** (giữ cố định) và **Thanh điều hướng bên trái** chia thành 4 khu vực chức năng:

![Tìm đúng khu vực trên trang web](./report_images/section5/s5_01.png)

*Hình 1. Bố cục tổng thể và 4 khu vực chức năng chính trên Web HMI.*

| Khu vực (Tab) | Chức năng cốt lõi | Khi nào sử dụng? |
| :--- | :--- | :--- |
| **1. Tổng quan** | Xem sơ đồ vườn 12 chậu, số đo đất/không khí, điều khiển bơm/van, xem biểu đồ và so sánh nước A/B/C | Sử dụng thường xuyên nhất khi theo dõi và tưới cây |
| **2. Nhật ký** | Xem lịch sử các lần tưới, cảnh báo kỹ thuật, lịch sử lệnh đã bấm và hoạt động tài khoản | Khi cần kiểm tra lại các đợt tưới hoặc đối chiếu thao tác |
| **3. Cài đặt** | Chỉnh thông số tưới 3 hàng, hiệu chuẩn cảm biến đất, nhập định mức 12 đầu giọt, quản lý tài khoản & sao lưu | Khi cần thay đổi ngưỡng tự động hoặc quản trị hệ thống |
| **4. Hướng dẫn** | Tra cứu nhanh cách dùng và bảng giải thích thuật ngữ ngay trên web | Khi cần xem lại ý nghĩa một nút bấm hoặc chỉ số |

---

## 2. Chọn trạm, đọc thanh trạng thái và Đăng nhập

### 2.1. Thanh công cụ và trạng thái đầu trang

![Đọc thanh trạng thái trước khi thao tác](./report_images/section5/s5_02.png)

*Hình 2. Thanh công cụ dùng chung ở đầu trang.*

- **Danh sách chọn trạm:** Chọn đúng trạm cần xem (ví dụ: *Vườn cà chua 3 hàng*). Mọi số liệu và nút bấm bên dưới đều tác động lên trạm đang chọn.
- **Chỉ báo kết nối & Sóng 4G:** Kiểm tra trạng thái `Online` và dòng chữ *Cập nhật ... trước* (hệ thống cập nhật mẫu mới mỗi 5 giây).
- **Nút Tóm tắt:** Mở nhanh bảng tổng hợp lượng nước, độ ẩm trung bình và số lượt tưới trong ngày.
- **Nút Làm mới:** Tải lại ngay dữ liệu mới nhất từ máy chủ.
- **Nút Dừng khẩn cấp (E-STOP màu đỏ):** Gửi lệnh ngắt bơm và đóng toàn bộ 3 van ngay lập tức khi cần dừng gấp.

### 2.2. Đăng nhập và 3 bậc quyền tài khoản

Bấm vào nút **Tài khoản** ở góc trên bên phải để mở cửa sổ đăng nhập:

![Đăng nhập để sử dụng đúng quyền](./report_images/section5/s5_03.png)

*Hình 3. Cửa sổ đăng nhập tài khoản.*

| Bậc quyền | Quyền hạn trên giao diện Web HMI |
| :--- | :--- |
| **Khách (Guest)** | Chỉ xem màn hình **Tổng quan** và **Hướng dẫn**; không được bấm điều khiển bơm/van, không mở được Nhật ký và Cài đặt ở chế độ Live. |
| **Vận hành (User)** | Được điều khiển **Bơm, Van A/B/C, chuyển chế độ Auto/Thủ công, Đặt lại số lít nước, Đồng bộ giờ RTC**, xem **Nhật ký** và tải tệp sao lưu. |
| **Quản trị (Admin)** | Có toàn bộ quyền của User, cộng thêm quyền **Lưu & Gửi bộ thông số cài đặt xuống STM32**, hiệu chuẩn cảm biến và **Quản lý tài khoản**. |

---

## 3. Đọc sơ đồ vườn và xem chi tiết từng vị trí

Sơ đồ thủy lực mô phỏng trực quan nguồn nước cấp, máy bơm, 3 van điện từ (Hàng A, Hàng B, Hàng C) và 12 chậu cà chua (ký hiệu từ `A-1` đến `C-4`):

![Nhận diện các điểm trên sơ đồ vườn](./report_images/section5/s5_05.png)

*Hình 4. Sơ đồ thủy lực tương tác của khu vườn 3 hàng cà chua.*

- **Tương tác trực tiếp trên sơ đồ:**
  - **Bấm vào Bơm hoặc Van A, B, C:** Bật/tắt bơm hoặc mở/đóng van tương ứng (khi đang ở chế độ Thủ công).
  - **Bấm vào 4 cảm biến đất (`B-1`, `B-3`, `C-1`, `C-3`):** Mở cửa sổ xem độ ẩm hiện tại, độ ẩm trung bình hàng, ngưỡng bật/ngắt và mốc ADC Khô/Ướt.
  - **Bấm vào nhãn định mức (`2.0 L/h`) trên từng chậu:** Xem và chỉnh sửa lưu lượng đầu nhỏ giọt của đúng chậu đó.
  - **Bấm vào cụm Không khí tại vườn:** Xem chi tiết nhiệt độ (°C), độ ẩm không khí (%) và chỉ số VPD (kPa).

![Xem rõ một cảm biến đất](./report_images/section5/s5_06.png)

*Hình 5. Cửa sổ chi tiết khi bấm vào một cảm biến độ ẩm đất trên sơ đồ.*

---

## 4. Điều khiển tưới Thủ công và Tự động (AUTO)

### 4.1. Quy trình 4 bước tưới Thủ công (Manual)

Khi muốn chủ động tưới nước cho một hàng cây (ví dụ tưới Hàng B):

![Tưới thủ công: mở van trước, bật bơm sau](./report_images/section5/s5_07.png)

*Hình 6. Thao tác tưới thủ công theo đúng trình tự an toàn.*

1. **Bước 1 — Chuyển chế độ:** Bấm nút chọn chế độ sang **THỦ CÔNG**.
2. **Bước 2 — Mở van nhánh:** Tại thẻ **Hàng B** (hoặc trên sơ đồ), bấm **Mở van** và xác nhận. Đợi biểu tượng van B chuyển sang màu xanh (đã mở).
3. **Bước 3 — Bật bơm:** Bấm vào biểu tượng **Bơm** để bắt đầu cấp nước (hệ thống có khóa an toàn: nếu cả 3 van đều đóng thì sẽ chặn không cho bật bơm).
4. **Bước 4 — Kết thúc tưới:** Bấm **Tắt bơm** trước, sau đó bấm **Đóng van B**.

### 4.2. Chế độ Tự động (AUTO) và 3 phương án tưới A / B / C

Khi chuyển nút chế độ sang **AUTO**, vi điều khiển STM32 tự động vận hành 3 hàng theo 3 phương pháp đối chứng:

![Đọc riêng trạng thái của A, B và C](./report_images/section5/s5_09.png)

*Hình 7. Theo dõi trạng thái hoạt động tự động của 3 hàng A, B, C.*

| Hàng cây | Nguyên lý tự động | Điều kiện bắt đầu & kết thúc mặc định |
| :--- | :--- | :--- |
| **Hàng A (Hẹn giờ)** | Tưới cố định theo lịch đồng hồ RTC | Bắt đầu lúc `06:00` và `17:00`; dừng khi cấp đủ `2,0 L` (hoặc đủ số giây cài đặt). |
| **Hàng B (Theo độ ẩm đất)** | Phản hồi theo trung bình 2 cảm biến `B-1`, `B-3` | Bật khi đất khô **dưới 35%**; dừng khi đạt **55%** (hoặc đủ `2,0 L`), sau đó **nghỉ chờ thấm 30 phút**. |
| **Hàng C (Đất + Khí hậu VPD)** | Kết hợp cảm biến `C-1`, `C-3` và chỉ số khô hạn `VPD` | Cơ sở: bật **dưới 38%**, dừng **58%**, mục tiêu `2,0 L`. Khi trời nóng khô (`VPD ≥ 1,50 kPa`), tự nâng ngưỡng lên **46% – 66%** và tăng nước lên **2,7 L (+35%)**. |

---

## 5. So sánh lượng nước, Đặt lại bộ đếm & Xem biểu đồ (1h–24h)

### 5.1. So sánh lượng nước A/B/C và Đặt lại về 0 Lít

![So sánh lượng nước trên cùng mốc theo dõi](./report_images/section5/s5_10.png)

*Hình 8. Khối so sánh lượng nước tích lũy giữa 3 hàng và nút đặt lại bộ đếm.*

- **Đọc mức chênh lệch:** Hàng A được dùng làm mốc đối chứng để tính tỷ lệ phần trăm tiết kiệm hoặc tăng thêm của Hàng B và Hàng C.
- **Đặt lại số lít về 0:** Bấm biểu tượng vòng tròn mũi tên cạnh số lít của từng hàng (hoặc nút **Đặt lại tổng** trên sơ đồ) khi muốn bắt đầu đo một đợt thí nghiệm mới. Giao diện sẽ hiển thị về `0,00 L` ngay lập tức và gửi lệnh đặt lại bộ đếm xuống mạch.

### 5.2. Xem biểu đồ nhanh và Cửa sổ phân tích chi tiết (1h – 24h)

Tại màn hình Tổng quan, bấm nút **Phóng to chi tiết** ở góc biểu đồ để mở cửa sổ phân tích chuyên sâu:

![Dùng biểu đồ chi tiết để đọc từng thời điểm](./report_images/section5/s5_11.png)

*Hình 9. Cửa sổ phân tích biểu đồ chi tiết theo khoảng thời gian.*

1. **Chọn nhóm thông số (4 tab):** *Độ ẩm đất (%)* · *Không khí & VPD* · *Nước theo hàng (L)* · *Bơm & Thiết bị*.
2. **Chọn khoảng thời gian:** Bấm các nút **`1 Giờ`**, **`3 Giờ`**, **`6 Giờ`**, **`12 Giờ`**, **`24 Giờ`** hoặc **`Toàn bộ`** để truy vấn lịch sử từ máy chủ VPS và vẽ xu hướng tương ứng.
3. **Bật/tắt từng đường vẽ:** Bấm vào các nút phía dưới biểu đồ để ẩn/hiện riêng từng cảm biến hoặc đường trung bình.
4. **Xem bảng số liệu & Xuất CSV nhanh:** Bấm **Xem bảng số liệu** để đọc từng dòng hoặc bấm **Xuất CSV** để tải nhanh các điểm đang hiển thị trên biểu đồ.

---

## 6. Cài đặt thông số tưới, Hiệu chuẩn cảm biến & Định mức giọt

*(Yêu cầu đăng nhập tài khoản **Admin** để chỉnh sửa và gửi xuống thiết bị)*

### 6.1. Chỉnh thông số tưới 3 hàng A, B, C

Mở tab **Cài đặt**, chỉnh các ô thông số theo đúng cột của từng hàng rồi bấm nút **Lưu & Gửi thông số** ở góc trên bên phải:

![Chỉnh đúng cột của từng phương án tưới](./report_images/section5/s5_14.png)

*Hình 10. Bảng cài đặt thông số tưới cho 3 hàng A, B và C.*

- **Cột Hàng A:** Đặt 2 mốc giờ tưới trong ngày, chọn kiểu dừng (theo Lít hoặc theo Giây), nhập định mức mỗi lần và thời gian chạy tối đa.
- **Cột Hàng B:** Nhập ngưỡng ẩm bắt đầu (thấp), ngưỡng ẩm dừng (cao), thể tích tối đa mỗi đợt và thời gian nghỉ chờ thấm (giây).
- **Cột Hàng C:** Nhập ngưỡng nền tương tự B, kèm 3 thông số bù khí hậu: **Ngưỡng VPD nóng khô (kPa)**, **Mức cộng thêm vào ngưỡng ẩm (%)** và **Hệ số tăng lượng nước**.

### 6.2. Hiệu chuẩn 4 cảm biến đất và Nhập định mức 12 đầu nhỏ giọt

Kéo xuống phần cấu hình phần cứng trong tab **Cài đặt**:

![Hiệu chuẩn đúng cảm biến, đúng hai mốc](./report_images/section5/s5_15.png)

*Hình 11. Hiệu chuẩn mốc ADC Khô (0%) và Ướt (100%) cho 4 cảm biến đất.*

- **Hiệu chuẩn cảm biến đất (`S1` tại `B-1`, `S2` tại `B-3`, `S3` tại `C-1`, `S4` tại `C-3`):** Nhập giá trị số đọc ADC khi để khô hoàn toàn vào ô **Khô** và khi ngâm nước vào ô **Ướt** (lưu ý với cảm biến điện dung: *Mốc Khô > Mốc Ướt*, mặc định `3100` và `1250`), sau đó bấm **Lưu mốc ADC**.

![Nhập định mức cho đủ 12 đầu nhỏ giọt](./report_images/section5/s5_15b.png)

*Hình 12. Nhập lưu lượng định mức (L/giờ) cho 12 vị trí đầu nhỏ giọt.*

- **Định mức 12 đầu nhỏ giọt (`A-1` đến `C-4`):** Nhập số lít/giờ của từng chậu (ví dụ đong được `100 mL` trong `180 giây` $\rightarrow$ nhập `2.0 L/h`). Hệ thống tự cộng tổng lưu lượng của từng hàng để ước tính lượng nước tưới.

---

## 7. Tra cứu Nhật ký, Xuất dữ liệu CSV và Sao lưu

### 7.1. Kiểm tra Nhật ký sự kiện và Lịch sử lệnh

Mở tab **Nhật ký** để đối chiếu hoạt động của hệ thống:

![Tìm sự kiện tưới và yêu cầu đã gửi](./report_images/section5/s5_12.png)

*Hình 13. Giao diện tra cứu sự kiện tưới và lịch sử lệnh điều khiển.*

- **Khối Sự kiện tưới (bên trái):** Ghi lại các lần bắt đầu/kết thúc tưới tự động hoặc thủ công, lượng nước và lý do dừng; có nút lọc riêng theo hàng `A`, `B`, `C`.
- **Khối Lịch sử lệnh (bên phải):** Ghi lại ai đã bấm lệnh gì trên web, vào lúc nào và đã phát qua MQTT thành công (`published_mqtt`) hay chưa.

### 7.2. Xuất tệp báo cáo CSV theo khoảng thời gian

Bấm nút **Xuất dữ liệu CSV** (tại màn hình Tổng quan hoặc Cài đặt) để tải bảng dữ liệu 27 cột phục vụ phân tích Excel:

![Xuất CSV: chọn → kiểm tra → tải](./report_images/section5/s5_17.png)

*Hình 14. Cửa sổ xuất dữ liệu CSV theo quy trình 2 bước.*

1. **Chọn trạm** và **Chọn khoảng thời gian** (Hôm nay, 24 giờ qua, 3 ngày qua, 7 ngày qua, Toàn bộ hoặc tự nhập ngày giờ).
2. Bấm **Bước 1: Xác thực kiểm tra dữ liệu** để xem trước số bản ghi tìm thấy.
3. Bấm **Bước 2: Tải file CSV về máy**.

### 7.3. Quản lý bản sao lưu trên VPS và Google Drive

Tại khối **Sao lưu dữ liệu** trong tab Cài đặt:

![Tìm nút tạo bản sao và tải tệp](./report_images/section5/s5_18.png)

*Hình 15. Khu vực quản lý tệp sao lưu hàng ngày và liên kết Google Drive.*

- Bấm **Sao lưu dữ liệu hôm nay ngay** để xuất tức thời tệp CSV của ngày hiện tại trên máy chủ VPS.
- Bấm biểu tượng tải xuống ở danh sách tệp bên dưới để lấy tệp về máy, hoặc bấm **Mở thư mục Drive** để truy cập kho lưu trữ đám mây tự động trên Google Drive.

---

## 8. Sử dụng chế độ Demo để làm quen và trình diễn

Khi muốn thử nghiệm giao diện hoặc thuyết trình báo cáo mà **không làm ảnh hưởng đến thiết bị thật ngoài vườn**, hãy chuyển sang chế độ **Demo**:

![Ba tình huống Demo dùng để làm quen](./report_images/section5/s5_20.png)

*Hình 16. Thanh công cụ tạo nhanh các tình huống mô phỏng trong chế độ Demo.*

- **Làm khô đất (test AUTO):** Hạ nhanh độ ẩm đất mô phỏng xuống dưới ngưỡng để quan sát hệ thống tự động mở van và bật bơm.
- **Trời nóng khô (VPD cao):** Tăng nhiệt độ và giảm độ ẩm không khí mô phỏng để đẩy chỉ số `VPD ≥ 1,50 kPa`, giúp quan sát trực tiếp cách Hàng C tự động nâng ngưỡng ẩm (+8%) và tăng lượng nước mục tiêu (+35%).
- **Chọn vai trò Demo (Guest / User / Admin):** Thử nghiệm ngay cách giao diện khóa hoặc mở các chức năng theo từng bậc phân quyền.
