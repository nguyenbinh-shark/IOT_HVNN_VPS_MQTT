# BÁO CÁO KỸ THUẬT DỰ ÁN KHOA HỌC KỸ THUẬT CẤP TRUNG HỌC PHỔ THÔNG (LỚP 12)

**TÊN ĐỀ TÀI:**  
**NGHIÊN CỨU, THIẾT KẾ VÀ CHẾ TẠO HỆ THỐNG IoT ĐIỀU KHIỂN TƯỚI NHỎ GIỌT CHÍNH XÁC ĐỐI CHỨNG 3 HÀNG CÀ CHUA ỨNG DỤNG VI ĐIỀU KHIỂN STM32F401, TRUYỀN THÔNG 4G MQTTS VÀ THUẬT TOÁN BÙ VI KHÍ HẬU VPD**

- **Lĩnh vực dự thi:** Hệ thống nhúng (*Embedded Systems*) kết hợp Khoa học Thực vật & Kỹ thuật Môi trường (*Plant Sciences & Environmental Engineering*)
- **Cấp độ nghiên cứu:** Học sinh Lớp 12 — Cuộc thi Khoa học Kỹ thuật cấp THPT (ViSEF)
- **Địa chỉ hệ thống triển khai thực tế (Web HMI):** [https://plantwatering.dpdns.org](https://plantwatering.dpdns.org)
- **Kho dữ liệu thực nghiệm tự động (Google Drive):** [Thư mục Sao lưu Dữ liệu Thực nghiệm (Google Drive)](https://drive.google.com/drive/folders/16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ?usp=sharing)

---

## TÓM TẮT ĐỀ TÀI (ABSTRACT)

Trong sản xuất nông nghiệp công nghệ cao, đặc biệt đối với cây ăn quả nhạy cảm với chế độ nước như cà chua (*Solanum lycopersicum*), việc tưới nước theo kinh nghiệm hoặc chỉ hẹn giờ cố định thường dẫn đến hai thái cực: **tưới dư thừa** khi trời mát/ẩm (gây lãng phí nước, rửa trôi dinh dưỡng và làm thối rễ do thiếu oxy) hoặc **tưới thiếu hụt** vào những ngày nắng gắt, độ ẩm không khí thấp khi cường độ thoát hơi nước qua lá tăng vọt.

Xuất phát từ thực tiễn đó, đề tài thực hiện **quy trình thiết kế kỹ thuật (Engineering Design Process)** trọn vẹn để xây dựng một **Hệ thống IoT điều khiển tưới nhỏ giọt chính xác kết hợp trạm thu thập dữ liệu đối chứng 3 hàng cà chua (3 hàng × 4 chậu = 12 chậu)**. Hệ thống cho phép vận hành đồng thời và so sánh định lượng hiệu quả sử dụng nước (*Water Use Efficiency - WUE*) của 3 phương pháp tưới trên cùng một nguồn cấp thủy lực:
1. **Hàng A (Hàng 1 — Đối chứng truyền thống):** Tưới mở vòng (*Open-loop*) theo lịch hẹn giờ cố định trên đồng hồ thời gian thực (06:00 và 17:00), ngắt theo thời lượng hoặc thể tích mục tiêu.
2. **Hàng B (Hàng 2 — Phản hồi vòng kín theo độ ẩm đất):** Tưới đóng vòng (*Closed-loop*) theo độ ẩm đất trung bình vùng rễ kết hợp chu kỳ nghỉ thấm (*Soaking*), giúp giữ ẩm ổn định mà không gây ngập cục bộ.
3. **Hàng C (Hàng 3 — Tưới thông minh đa biến kết hợp Vi khí hậu VPD):** Tích hợp độ ẩm đất với chỉ số **Thâm hụt áp suất hơi nước VPD (Vapor Pressure Deficit)** tính từ nhiệt độ và độ ẩm không khí để tự động điều chỉnh ngưỡng tưới và lượng nước cấp theo nhu cầu sinh lý thoát hơi nước thực tế của cây.

Hệ thống được thiết kế theo kiến trúc công nghiệp 4 tầng: **(1) Tầng Chấp hành & Cảm biến**, **(2) Tầng Điều khiển Biên STM32F401CCU6 + Modem 4G LTE Quectel EC600N**, **(3) Tầng Đám mây EMQX MQTTS (TLS 1.2) + Máy chủ VPS FastAPI/SQLite**, và **(4) Tầng Giao diện Người–Máy Web HMI chuẩn ISA-101 kết hợp đồng bộ tự động Google Drive mỗi 15 phút**.

---

## CHƯƠNG 1: ĐẶT VẤN ĐỀ, CƠ SỞ KHOA HỌC & Ý TƯỞNG THIẾT KẾ

### 1.1. Bối cảnh thực tiễn và bài toán đặt ra
Cây cà chua có bộ rễ chùm phân bố chủ yếu ở tầng đất mặt (15–30 cm) và diện tích lá lớn nên rất nhạy cảm với biến động độ ẩm đất cũng như vi khí hậu môi trường:
- Nếu **độ ẩm đất quá thấp** (dưới ngưỡng héo tạm thời): Thế nước trong đất giảm sâu, rễ không hút đủ nước bù đắp lượng thoát hơi qua khí khổng, làm giảm quang hợp, rụng hoa và nứt quả.
- Nếu **tưới quá nhiều cùng lúc**: Nước chiếm chỗ các mao quản không khí trong giá thể, làm rễ bị ngạt khí hiếu khí, tạo điều kiện cho nấm bệnh vùng rễ phát triển và gây lãng phí tài nguyên nước.
- Nếu **chỉ đo độ ẩm đất mà bỏ qua vi khí hậu không khí**: Vào buổi trưa nắng nóng và khô hanh, chênh lệch áp suất hơi nước giữa khoang dưới khí khổng và không khí bên ngoài tăng cao khiến tốc độ thoát hơi nước tăng gấp 2–3 lần bình thường. Khi cảm biến dưới đất kịp báo khô thì cây đã rơi vào trạng thái căng thẳng nhiệt (*heat/water stress*).

Từ thực trạng trên, nhóm nghiên cứu đặt câu hỏi khoa học và bài toán kỹ thuật:
> *"Làm thế nào để thiết kế một hệ thống tự động hóa vừa có khả năng điều khiển tưới chính xác theo độ ẩm đất và vi khí hậu (VPD) hoạt động độc lập ngoài đồng ruộng qua sóng 4G, vừa đóng vai trò một phòng thí nghiệm số thu thập dữ liệu đối chứng khách quan giữa 3 phương pháp tưới?"*

---

### 1.2. Cơ sở khoa học liên môn ở cấp độ THPT (Vận dụng STEM Lớp 11 & 12)

Đề tài vận dụng trực tiếp kiến thức liên môn Toán – Vật lý – Sinh học – Tin học chương trình THPT:

#### a) Cơ sở Sinh học & Vật lý Nhiệt: Chỉ số Thâm hụt Áp suất Hơi nước (VPD)
Sự thoát hơi nước ở lá thực chất là quá trình khuếch tán phân tử hơi nước từ các gian bào bão hòa hơi nước bên trong lá (độ ẩm tương đối $\approx 100\%$) qua lỗ khí khổng ra môi trường không khí xung quanh. Động lực trực tiếp của quá trình này không phải là độ ẩm tương đối ($RH$) đơn thuần, mà là **Thâm hụt áp suất hơi nước (Vapor Pressure Deficit — $VPD$)**.

Theo phương trình thực nghiệm **Magnus–Tetens**, ở nhiệt độ không khí $T\ (^\circ\text{C})$ và độ ẩm tương đối $RH\ (\%)$:
1. **Áp suất hơi nước bão hòa** ($e_s$, đơn vị $\text{kPa}$) bên trong bề mặt lá được tính bằng hàm mũ:
   $$e_s(T) = 0.6108 \times \exp\left(\frac{17.27 \times T}{T + 237.3}\right) \quad (\text{kPa})$$
2. **Áp suất hơi nước thực tế** của không khí xung quanh ($e_a$, đơn vị $\text{kPa}$):
   $$e_a(T, RH) = e_s(T) \times \frac{RH}{100} \quad (\text{kPa})$$
3. **Chỉ số thâm hụt áp suất hơi nước ($VPD$):**
   $$VPD = e_s(T) - e_a(T, RH) = e_s(T) \times \left(1 - \frac{RH}{100}\right) \quad (\text{kPa})$$

- Khi **$0.8 \le VPD \le 1.2\text{ kPa}$**: Môi trường lý tưởng cho cà chua sinh trưởng, khí khổng mở tối ưu để hấp thụ $\text{CO}_2$ và hút dinh dưỡng khoáng.
- Khi **$VPD \ge 1.5\text{ kPa}$** (trời nắng nóng, hanh khô): Lực hút hơi nước từ khí quyển rất mạnh, cây thoát hơi nước mãnh liệt và cần được kích hoạt tưới sớm hơn ở ngưỡng ẩm cao hơn, đồng thời tăng định mức nước cấp để làm mát vùng rễ.

#### b) Cơ sở Vật lý Điện từ: Cảm biến độ ẩm đất điện dung
Thay vì dùng cảm biến điện trở hai cực kim loại dễ bị ăn mòn điện hóa (điện phân) sau vài tuần cắm trong đất ẩm có ion muối khoáng, hệ thống sử dụng **cảm biến độ ẩm đất điện dung (Capacitive Soil Moisture Sensor)**. Bản mạch cảm biến hoạt động như một tụ điện phẳng có điện dung $C \propto \varepsilon_r$, trong đó hằng số điện môi tương đối của nước tự do ($\varepsilon_{\text{nước}} \approx 80$) lớn hơn rất nhiều so với hạt đất khô ($\varepsilon_{\text{đất}} \approx 3\text{–}5$) và không khí ($\varepsilon_{\text{khí}} \approx 1$). Khi đất càng ẩm, $\varepsilon_r$ tăng làm điện dung $C$ tăng, mạch dao RC tích hợp chuyển đổi thành điện áp tương tự $V_{\text{out}} \in [0;\ 3.3\text{ V}]$ đưa vào bộ biến đổi tương tự – số **ADC 12-bit** (giá trị số từ $0$ đến $4095$) của vi điều khiển.

---

### 1.3. Ý tưởng thiết kế Mô hình Thực nghiệm Đối chứng 3 Hàng × 4 Chậu

Để vừa phục vụ tưới tiêu thực tế, vừa chứng minh định lượng bằng số liệu khoa học, hệ thống thủy lực được chia thành **3 nhánh độc lập (Hàng A, Hàng B, Hàng C)**, mỗi nhánh cấp nước cho **4 chậu cà chua** qua đường ống chính PE16 và 4 đầu nhỏ giọt bù áp:

| Nhánh thí nghiệm | Phương pháp điều khiển | Cảm biến trang bị | Cơ cấu chấp hành | Mục đích nghiên cứu khoa học |
| :--- | :--- | :--- | :--- | :--- |
| **Hàng A (Row 1)**<br>*(Chậu A-1 $\rightarrow$ A-4)* | **Hẹn giờ cố định (Timer RTC)**<br>Mở vòng theo 2 khung giờ/ngày (06:00 & 17:00) | Đồng hồ thời gian thực RTC + Định lượng lưu lượng nhánh A | Van điện từ V1 (`PB5`) + Bơm chung (`PB4`) | **Nhóm đối chứng chuẩn (Baseline - Mốc 0%):** Đại diện cho cách tưới hẹn giờ tự động phổ biến hiện nay. |
| **Hàng B (Row 2)**<br>*(Chậu B-1 $\rightarrow$ B-4)* | **Theo độ ẩm đất vòng kín**<br>Dựa trên trung bình cộng $\text{Avg}_B = \frac{S_1 + S_2}{2}$ + Chu kỳ nghỉ thấm | 2 cảm biến độ ẩm đất tại Chậu B-1 (`PA0`) và B-3 (`PA1`) | Van điện từ V2 (`PB8`) + Bơm chung (`PB4`) | **Đánh giá hiệu quả phản hồi đất:** Đo tỷ lệ tiết kiệm nước khi chỉ tưới lúc đất thực sự khô. |
| **Hàng C (Row 3)**<br>*(Chậu C-1 $\rightarrow$ C-4)* | **Đa cảm biến (Đất + Vi khí hậu VPD)**<br>Dựa trên $\text{Avg}_C = \frac{S_3 + S_4}{2}$ kết hợp hiệu chỉnh ngưỡng & thể tích theo $VPD$ | 2 cảm biến độ ẩm đất tại Chậu C-1 (`PA2`), C-3 (`PA3`) + Cảm biến không khí AHT30 (`I2C1`) | Van điện từ V3 (`PB9`) + Bơm chung (`PB4`) | **Đánh giá thuật toán thích nghi sinh lý:** Giảm sốc nhiệt cho cây lúc nắng gắt và tiết kiệm nước lúc trời râm mát. |

---

## CHƯƠNG 2: QUY TRÌNH PHÁT TRIỂN Ý TƯỞNG THIẾT KẾ (ENGINEERING DESIGN PROCESS)

Một hệ thống kỹ thuật hoạt động bền bỉ ngoài vườn thực nghiệm đòi hỏi quá trình phát triển qua từng bước: từ xác định yêu cầu đến giải quyết các bài toán vật lý và điện tử phát sinh. Quy trình phát triển thiết kế của dự án trải qua **6 giai đoạn cốt lõi** như sơ đồ dưới đây:

```mermaid
flowchart TD
    G1["Bước 1: Xác định yêu cầu & Ràng buộc thực tế\n- Vườn không có Wi-Fi cố định -> Cần mạng di động 4G LTE\n- Có thể mất mạng/mất điện -> Cần chạy độc lập tại biên (Edge)\n- Chung 1 máy bơm cho 3 nhánh -> Cần khóa liên động thủy lực"]
    G2["Bước 2: Thiết kế Phần cứng Nhúng Trung tâm\n- Vi điều khiển ARM Cortex-M4 STM32F401CCU6 (84 MHz)\n- Modem công nghiệp Quectel EC600N 4G LTE Cat 1 (Giao tiếp DMA 2 chiều)\n- Khối RTC nội dùng thạch anh LSE 32.768 kHz + Miền nhớ Backup"]
    G3["Bước 3: Thiết kế Xử lý Tín hiệu & Đồng bộ Thời gian\n- Bộ lọc số 2 tầng (Trimmed Mean 16 mẫu + EMA) khử nhiễu RF 4G\n- Đồng bộ giờ 3 lớp: Trạm BTS (NITZ) + Máy chủ NTP + Thuật toán Howard Hinnant"]
    G4["Bước 4: Thiết kế Thuật toán Tưới 3 Hàng & An toàn Thủy lực\n- Chu kỳ nghỉ thấm (Soaking) chống ngập úng do trễ thấm đất\n- Khóa liên động Bơm-Van-Phao bồn & Trình tự đóng/mở chống búa nước\n- Hiệu chuẩn lưu lượng từng đầu nhỏ giọt 12 chậu (L/h)"]
    G5["Bước 5: Thiết kế Kiến trúc Truyền thông MQTTS & Backend VPS\n- Giao thức MQTTS bảo mật TLS 1.2 (Cổng 8883) gồm 5 Topic chuẩn hóa\n- Hàng đợi sự kiện vòng FIFO & Cooldown 1.5s chống nghẽn Modem\n- Máy chủ FastAPI + SQLite + WebSocket thời gian thực (<100ms)"]
    G6["Bước 6: Thiết kế Giao diện Web HMI (ISA-101) & Sao lưu Nghiên cứu\n- Sơ đồ P&ID thủy lực tương tác trực tiếp + Phân quyền 3 bậc (RBAC)\n- Chế độ Kép: Live (Vận hành thật) & Demo (Mô phỏng kịch bản)\n- Tự động đồng bộ CSV lên Google Drive mỗi 15 phút (Kiểm chứng SHA-256)"]

    G1 --> G2 --> G3 --> G4 --> G5 --> G6
```

### 2.1. Giai đoạn 1: Xác định các ràng buộc kỹ thuật từ thực tế đồng ruộng
Khi đưa một hệ thống điện tử ra môi trường nhà lưới / vườn trồng cà chua, thiết kế phải vượt qua 5 thách thức thực tế:
1. **Không phụ thuộc Wi-Fi gia đình:** Vườn thực nghiệm thường nằm xa bộ phát Wi-Fi; do đó thiết bị phải kết nối Internet trực tiếp qua **sóng di động 4G LTE**.
2. **Độ tin cậy khi mất mạng (Offline Autonomy):** Nếu sóng 4G chập chờn hoặc máy chủ bảo trì, cây trồng vẫn phải được tưới đúng lịch và đúng ngưỡng ẩm. Toàn bộ thuật toán điều khiển và bảo vệ an toàn phải nằm ngay trên **vi điều khiển tại biên (Edge Controller)**, tuyệt đối không phụ thuộc vào việc chờ lệnh từ đám mây.
3. **Nhiễu điện từ trường (EMI/RF Noise):** Khi modem 4G phát sóng ở công suất đỉnh (lên tới $2\text{ W}$) hoặc khi cuộn hút rơ-le máy bơm/van điện từ đóng ngắt, xung nhiễu cao tần sẽ cảm ứng vào dây dẫn analog của cảm biến độ ẩm đất.
4. **Độ trễ thấm nước của đất trồng (Hydraulic Soil Lag):** Nước nhỏ từ béc xuống bề mặt chậu cần $15\text{–}30\text{ phút}$ để thẩm thấu đều xuống độ sâu $15\text{ cm}$ của đầu đo. Nếu chỉ đóng van khi cảm biến báo đạt ngưỡng trên ngay tức khắc, lượng nước tồn đọng trên mặt sẽ tiếp tục ngấm xuống gây bão hòa nước (ngập úng).
5. **An toàn đường ống và máy bơm:** Một máy bơm màng áp lực 12V cấp chung cho 3 nhánh van điện từ. Nếu bơm chạy khi cả 3 van đều đóng hoặc khi bồn cạn nước, áp suất tích tụ sẽ làm bung khớp nối ống PE16 hoặc cháy động cơ bơm.

---

### 2.2. Giai đoạn 2: Lựa chọn và Thiết kế Kiến trúc Phần cứng Nhúng
Để đáp ứng các ràng buộc trên, trung tâm điều khiển được thiết kế dựa trên vi điều khiển **STM32F401CCU6** (lõi ARM Cortex-M4 32-bit kèm bộ xử lý dấu phẩy động phần cứng FPU, xung nhịp $84\text{ MHz}$, $256\text{ KB}$ Flash, $64\text{ KB}$ SRAM) kết hợp với modem viễn thông công nghiệp **Quectel EC600N 4G LTE Cat 1**:

- **Vì sao chọn STM32F401CCU6 + Quectel EC600N?**
  - Bộ **ADC 12-bit** của STM32F401 cho phép điều chỉnh thời gian lấy mẫu nạp tụ (`ADC_SAMPLETIME_84CYCLES`), đọc chính xác 4 kênh độ ẩm đất (`PA0..PA3`) với độ phân giải $4096$ mức.
  - Hỗ trợ **DMA 2 chiều trên USART1 (`DMA2_Stream2` cho RX và `DMA2_Stream7` cho TX)** kết hợp ngắt phát hiện đường truyền rỗi (`HAL_UARTEx_ReceiveToIdle_DMA`). Toàn bộ dữ liệu phản hồi từ modem 4G và các thông báo bất đồng bộ (URC như `+QMTRECV:`) được phần cứng DMA chép thẳng vào bộ đệm vòng (*Ring Buffer* $2048\text{ bytes}$) mà không làm gián đoạn chu kỳ quét vật lý $100\text{ ms}$ của CPU.
  - Quectel EC600N tích hợp sẵn ngăn xếp giao thức **TCP/IP và MQTTS phần cứng (TLS 1.2)** qua tập lệnh `AT+QMT*`, giúp giải phóng tài nguyên bộ nhớ cho vi điều khiển (toàn bộ firmware chỉ chiếm **34.16% Flash** và **22.39% RAM**).

---

### 2.3. Giai đoạn 3: Thiết kế Bộ lọc số 2 tầng & Khối Đồng hồ Thời gian thực (RTC) 3 lớp

#### a) Bộ lọc số 2 tầng khử nhiễu cảm biến độ ẩm đất
Để triệt tiêu hoàn toàn các gai nhiễu điện áp khi modem 4G phát xạ RF hoặc khi rơ-le đóng cắt, nhóm thiết kế thuật toán lọc số 2 tầng cho mỗi kênh ADC (`PA0..PA3`):

```mermaid
flowchart LR
    ADC["Đọc liên tiếp 16 mẫu ADC 12-bit\n(ADC_SAMPLETIME_84CYCLES)"] --> SORT["Sắp xếp tăng dần\n(Insertion Sort)"]
    SORT --> TRIM["Tầng 1: Trimmed Mean Filter\nBỏ 2 mẫu nhỏ nhất & 2 mẫu lớn nhất\nLấy trung bình 12 mẫu giữa"]
    TRIM --> CAL["Nội suy tuyến tính theo hiệu chuẩn\nsoilDry (0%) .. soilWet (100%)"]
    CAL --> EMA["Tầng 2: Lọc thông thấp hàm mũ EMA\nSoil_k = 0.30 * Soil_mới + 0.70 * Soil_k-1"]
```

1. **Tầng 1 — Lọc trung bình cắt biên (*Trimmed Mean Filter*):** Trong mỗi chu kỳ đo, MCU lấy liên tiếp 16 mẫu ADC, sắp xếp theo thứ tự tăng dần bằng thuật toán *Insertion Sort*, loại bỏ 2 mẫu cực tiểu và 2 mẫu cực đại (chính là các xung gai nhiễu đột biến), sau đó lấy trung bình cộng của 12 mẫu ở giữa:
   $$\bar{x}_{\text{trim}} = \frac{1}{12} \sum_{i=3}^{14} x_{(i)}$$
2. **Tầng 2 — Quy đổi phần trăm và Lọc thông thấp hàm mũ (*Exponential Moving Average - EMA*):** Giá trị ADC sau lọc được nội suy theo mốc hiệu chuẩn đất khô ($\text{ADC}_{\text{dry}} \approx 3100 \rightarrow 0\%$) và đất bão hòa nước ($\text{ADC}_{\text{wet}} \approx 1250 \rightarrow 100\%$), rồi đi qua bộ lọc EMA với hệ số làm mượt $\alpha = 0.30$:
   $$\text{Soil}_{\text{filtered}}[k] = 0.30 \times \text{Soil}_{\text{raw}}[k] + 0.70 \times \text{Soil}_{\text{filtered}}[k-1]$$
   Nhờ cấu trúc này, đường đặc tuyến độ ẩm đất hiển thị trên biểu đồ mượt mà, phản ánh đúng tốc độ biến thiên vật lý của đất mà không bị nhảy số giả.

#### b) Thiết kế Khối RTC Phần cứng & Cơ chế Đồng bộ Giờ Tự động 3 Lớp
Thay vì phụ thuộc vào module đồng hồ rời bên ngoài dễ lỏng cáp I2C, hệ thống khai thác **RTC phần cứng nội của STM32F401** dao động bằng thạch anh ngoại **LSE $32.768\text{ kHz}$** (chân `PC14/PC15`) kết hợp phân vùng thanh ghi sao lưu (*Backup Domain Registers*):
- **Bảo toàn thời gian khi khởi động lại (*Zero-Time Loss on Reboot*):** Thanh ghi `RTC_BKP_DR1` lưu cờ trạng thái `0x32F2`. Khi vi điều khiển reset, nếu cờ này đã tồn tại, hệ thống giữ nguyên bộ đếm giờ đang chạy mà không nạp lại giờ mặc định.
- **Đồng bộ thời gian tự động 3 lớp (3-Tier Time Synchronization):**
  1. *Lớp 1 — Đồng bộ từ Trạm phát sóng di động BTS (NITZ):* Ngay khi modem EC600N đăng ký mạng 4G, lệnh `AT+CTZU=3` tự động lấy giờ chuẩn múi giờ Việt Nam ($\text{UTC}+7$) từ nhà mạng.
  2. *Lớp 2 — Đồng bộ từ Máy chủ Thời gian Nguyên tử Quốc tế (NTP) & Bù trôi định kỳ 1 giờ:* Khi kích hoạt kết nối dữ liệu PDP, modem truy vấn máy chủ `pool.ntp.org` (`AT+QNTP=1,"pool.ntp.org",123,1`). Cứ mỗi $3600\text{ giây}$ ($1\text{ giờ}$), STM32 tự động đồng bộ lại một lần để triệt tiêu hoàn toàn độ trôi tự nhiên của thạch anh ($2\text{–}5\text{ giây/ngày}$), kèm bộ lọc an toàn chỉ chấp nhận năm $\ge 2024$.
  3. *Lớp 3 — Đồng bộ chủ động từ Web HMI (`sync_rtc`):* Người vận hành có thể bấm nút đồng bộ giờ từ giao diện Web bất kỳ lúc nào; firmware giải mã mốc Unix Epoch bằng **thuật toán lịch dân sự Howard Hinnant độ phức tạp $O(1)$** và nạp trực tiếp vào thanh ghi RTC.

---

### 2.4. Giai đoạn 4: Thiết kế Thuật toán Điều khiển Tưới 3 Hàng & Khóa Liên động Thủy lực

Để giải quyết bài toán độ trễ thấm đất và bảo vệ phần cứng thủy lực, nhóm đã thiết kế máy trạng thái hữu hạn (*Finite State Machine - FSM*) cho từng hàng (`idle`, `manual`, `auto`, `soaking`, `fault_locked`) chạy ở chu kỳ vật lý $100\text{ ms}$:

- **Giải quyết độ trễ thấm đất bằng trạng thái `soaking` (Nghỉ thấm):**
  Ở Hàng B và Hàng C, mỗi đợt tưới không chỉ dừng khi độ ẩm đạt ngưỡng trên ($\text{high}$), mà còn bị giới hạn bởi **thể tích tối đa mỗi đợt** ($\text{targetL}$, mặc định $2.0\text{ L}$). Ngay khi cấp đủ lượng nước này, van lập tức đóng lại và chuyển sang trạng thái **`soaking` (Đang nghỉ thấm)** trong khoảng thời gian `soakSeconds` (mặc định $1800\text{ giây} = 30\text{ phút}$). Trong suốt thời gian nghỉ thấm, hệ thống đợi nước lan tỏa đều xuống vùng rễ rồi mới đánh giá lại cảm biến cho chu kỳ tiếp theo — ngăn chặn triệt để hiện tượng tưới quá tay gây úng rễ.
- **Giải quyết an toàn máy bơm bằng Luật Khóa liên động (Hydraulic Safety Interlock):**
  Động cơ bơm 12V (`PB4`) bị ràng buộc bởi điều kiện logic cứng ở cả tầng Firmware lẫn tầng Backend:
  $$\text{Pump\_Permit} = (\text{tank\_ok} == \text{true}) \ \land \ \left(\sum_{i=1}^{3} \text{Valve}_i \ge 1\right)$$
  - Khi mở tưới: **Mở van điện từ trước $\rightarrow$ Đợi thông đường ống $\rightarrow$ Bật máy bơm.**
  - Khi kết thúc tưới hoặc đóng van cuối cùng: **Ngắt máy bơm ngay lập tức $\rightarrow$ Đóng van điện từ.**
- **Mô hình Hiệu chuẩn Lưu lượng Từng Đầu Nhỏ Giọt 12 Chậu (`potDripRateLph`):**
  Trong thực tế lắp đặt, mỗi đầu nhỏ giọt tại 12 chậu (`A-1..A-4`, `B-1..B-4`, `C-1..C-4`) có thể có lưu lượng thực tế chênh lệch nhẹ tùy theo áp suất nhánh và độ điều chỉnh đầu béc (ví dụ $2.0\text{ L/h}$, $2.2\text{ L/h}$...). Hệ thống cho phép người dùng đo thực nghiệm bằng cốc đong cho từng chậu và nhập định mức riêng $q_{r,p}\ (\text{L/h})$ ngay trên sơ đồ Web HMI. Lưu lượng tức thời của hàng $r \in \{A, B, C\}$ khi van mở và bơm chạy được xác định chính xác bởi:
  $$Q_r\ (\text{L/phút}) = \frac{1}{60} \sum_{p=1}^{4} q_{r,p}\ (\text{L/h}), \qquad V_{\text{daily}, r}(t + \Delta t) = V_{\text{daily}, r}(t) + Q_r \times \frac{\Delta t}{60}$$

---

### 2.5. Giai đoạn 5: Thiết kế Giao diện Web HMI chuẩn ISA-101 & Sao lưu Khoa học Tự động

Thay vì hiển thị các nút công tắc rời rạc khó hình dung, giao diện điều khiển **Web HMI** được thiết kế dựa trên triết lý **High-Performance HMI (tiêu chuẩn công nghiệp ISA-101)**:
- **Sơ đồ thủy lực P&ID trực quan (Piping & Instrumentation Diagram):** Mô phỏng đúng cấu trúc vật lý ngoài vườn từ Bồn chứa nước (có phao báo cạn) $\rightarrow$ Máy bơm 12V $\rightarrow$ 3 nhánh Van điện từ $\rightarrow$ Đường ống PE16 có hiệu ứng dòng chảy động khi nước đang tưới $\rightarrow$ 12 chậu cà chua kèm vị trí 4 cảm biến độ ẩm đất (`B-1`, `B-3`, `C-1`, `C-3`) và cảm biến vi khí hậu AHT30.
- **Tích hợp biểu đồ xu hướng siêu nhỏ (*Mini Sparklines*) ngay trên các khối thiết bị** và bảng so sánh trực tiếp **tỷ lệ % tiết kiệm nước** của Hàng B, Hàng C so với Hàng A.
- **Chuỗi thu thập và sao lưu dữ liệu nghiên cứu tự động (Automated Scientific Data Pipeline):**
  Mọi gói tin cảm biến gửi về đều được lưu vào cơ sở dữ liệu SQLite trên VPS, tự động kết xuất ra file CSV tiếng Việt chuẩn UTF-8 BOM và đồng bộ gia tăng (*Incremental Backup*) mỗi **15 phút** lên **Google Drive** thông qua Google Apps Script v2.3 kèm kiểm tra mã băm **SHA-256 Checksum**, tự động phân loại vào thư mục riêng của trạm vườn thực nghiệm (**hơn 28.000+ bản ghi thực tế** đã được thu thập).

---

## CHƯƠNG 3: KIẾN TRÚC TỔNG THỂ HỆ THỐNG

### 3.1. Sơ đồ kiến trúc 4 tầng (4-Tier IoT System Architecture)

```mermaid
flowchart TB
    subgraph T1["TẦNG 1: VẬT LÝ & THỦY LỰC NGOÀI VƯỜN (12 CHẬU CÀ CHUA)"]
        S_SOIL["4 Cảm biến Độ ẩm đất Điện dung\nB-1 (PA0), B-3 (PA1), C-1 (PA2), C-3 (PA3)"]
        S_AIR["Cảm biến Nhiệt độ & Độ ẩm Không khí\nAHT30 (I2C1: PB6/PB7) -> Tính VPD"]
        S_TANK["Công tắc Phao mực nước bồn\nChống chạy khô bơm"]
        ACT["Cơ cấu chấp hành Thủy lực 12V DC\nBơm chính (PB4) + 3 Van A/B/C (PB5, PB8, PB9)"]
    end

    subgraph T2["TẦNG 2: ĐIỀU KHIỂN NHÚNG BIÊN (EDGE CONTROLLER)"]
        MCU["Vi điều khiển STM32F401CCU6 (ARM Cortex-M4 84MHz)\n- Lọc số 2 tầng (Trimmed Mean + EMA)\n- Máy trạng thái Auto Physics Engine (100ms)\n- RTC LSE 32.768kHz + Backup Domain\n- USB CDC CLI (debug / normal / dfu)"]
        MODEM["Modem 4G LTE Cat 1 Quectel EC600N\nGiao tiếp USART1 2-Way DMA + Ring Buffer 2048B"]
        MCU <-->|"AT Commands / URC\n(PA9/PA10 DMA)"| MODEM
    end

    subgraph T3["TẦNG 3: ĐÁM MÂY MQTTS & MÁY CHỦ BACKEND VPS"]
        EMQX["EMQX Cloud Serverless Broker\nMQTTS TLS 1.2 - Port 8883\n5 Topics: /data, /events, /status, /command, /config"]
        VPS["Máy chủ VPS (FastAPI + SQLite + Uvicorn)\n- Xác thực JWT & Phân quyền 3 bậc (RBAC)\n- Bù trừ lượng nước (water_offsets.json)\n- Truy vết người thao tác (Audit Trail)\n- Cloudflare Zero Trust Tunnel (HTTPS/WSS)"]
        MODEM <-->|"4G LTE MQTTS\nQoS 1 / LWT"| EMQX
        EMQX <-->|"TLS 8883"| VPS
    end

    subgraph T4["TẦNG 4: GIAO DIỆN NGƯỜI-MÁY & LƯU TRỮ KHOA HỌC"]
        HMI["Giao diện Web HMI 2.0 (React 19 + TypeScript)\n- Sơ đồ P&ID tương tác + Biểu đồ xu hướng\n- Dự báo thời tiết 4 ngày (Open-Meteo API)\n- Chế độ Kép: Live & Demo Simulator"]
        DRIVE["Google Apps Script v2.3 & Google Drive\n- Đồng bộ gia tăng mỗi 15 phút (SHA-256)\n- Tách thư mục: Hệ thống Vườn & Thiết bị Test"]
        VPS <-->|"REST API + WebSocket\n(/ws/sensor_data)"| HMI
        VPS -->|"HTTPS Incremental Sync\n(/drive-backup/changes)"| DRIVE
    end

    S_SOIL --> MCU
    S_AIR --> MCU
    S_TANK --> MCU
    MCU --> ACT
```

---

### 3.2. Sơ đồ phân bổ chân vi điều khiển STM32F401CCU6 (Pinout Mapping)

Bảng dưới đây trình bày chi tiết sơ đồ đấu nối phần cứng của bộ điều khiển trung tâm:

| Chân STM32 | Ngoại vi phần cứng | Thiết bị đấu nối | Chức năng & Đặc tả kỹ thuật |
| :---: | :--- | :--- | :--- |
| **`PA0`** | `ADC1_IN0` | Cảm biến độ ẩm đất 1 (`B-1`) | Đo điện áp analog $0\text{–}3.3\text{ V}$ tại Hàng B – Chậu 1 (Lọc 16 mẫu + EMA) |
| **`PA1`** | `ADC1_IN1` | Cảm biến độ ẩm đất 2 (`B-3`) | Đo điện áp analog $0\text{–}3.3\text{ V}$ tại Hàng B – Chậu 3 (Lọc 16 mẫu + EMA) |
| **`PA2`** | `ADC1_IN2` | Cảm biến độ ẩm đất 3 (`C-1`) | Đo điện áp analog $0\text{–}3.3\text{ V}$ tại Hàng C – Chậu 1 (Lọc 16 mẫu + EMA) |
| **`PA3`** | `ADC1_IN3` | Cảm biến độ ẩm đất 4 (`C-3`) | Đo điện áp analog $0\text{–}3.3\text{ V}$ tại Hàng C – Chậu 3 (Lọc 16 mẫu + EMA) |
| **`PB6`** | `I2C1_SCL` | Cảm biến vi khí hậu AHT30 (`SCL`) | Xung nhịp I2C tốc độ chuẩn $100\text{ kHz}$ (Địa chỉ 7-bit `0x38`) |
| **`PB7`** | `I2C1_SDA` | Cảm biến vi khí hậu AHT30 (`SDA`) | Đường truyền dữ liệu nhiệt độ & độ ẩm không khí 20-bit |
| **`PA9`** | `USART1_TX` (`DMA2_Stream7`) | Modem 4G EC600N (`UART_RXD`) | Truyền tập lệnh AT không trễ (Non-blocking DMA Transmit) |
| **`PA10`** | `USART1_RX` (`DMA2_Stream2`) | Modem 4G EC600N (`UART_TXD`) | Nhận phản hồi & URC tự động qua ngắt đường truyền rỗi (`ReceiveToIdle_DMA`) |
| **`PB4`** | `GPIO_Output` | Module Rơ-le Máy bơm 12V (`Motor`) | Điều khiển bơm tổng (Có khóa liên động: chỉ bật khi $\ge 1$ van mở & bồn còn nước) |
| **`PB5`** | `GPIO_Output` | Module Rơ-le Van điện từ 1 (`V1`) | Đóng/mở cấp nước nhánh **Hàng A** (Đối chứng hẹn giờ RTC) |
| **`PB8`** | `GPIO_Output` | Module Rơ-le Van điện từ 2 (`V2`) | Đóng/mở cấp nước nhánh **Hàng B** (Tưới theo độ ẩm đất) |
| **`PB9`** | `GPIO_Output` | Module Rơ-le Van điện từ 3 (`V3`) | Đóng/mở cấp nước nhánh **Hàng C** (Tưới theo độ ẩm đất + bù VPD) |
| **`PA11 / PA12`** | `USB_OTG_FS` | Cổng giao tiếp máy tính Micro-USB | Giao diện dòng lệnh USB CDC (`debug`, `normal`, `status`, `time`, `dfu`) |
| **`PC14 / PC15`** | `RCC_OSC32` | Thạch anh ngoại LSE $32.768\text{ kHz}$ | Nguồn xung nhịp chính xác cho đồng hồ thời gian thực phần cứng (Hardware RTC) |
| **`PC13`** | `GPIO_Output` | Đèn LED trạng thái trên mạch | Nhấp nháy chu kỳ $1\text{ s}$ báo hiệu CPU đang hoạt động bình thường (Heartbeat) |

---

### 3.3. Kiến trúc Giao thức Truyền thông MQTTS 5 Topic

Thiết bị nhúng và máy chủ VPS giao tiếp hai chiều qua cụm **EMQX Cloud Broker** sử dụng mã hóa **TLS 1.2 (Cổng 8883)** theo 5 nhánh chủ đề (Topic) chuẩn hóa:

| STT | Topic MQTT (`{id}` = Mã thiết bị) | Chiều truyền | QoS | Retain | Nội dung & Vai trò trong hệ thống |
| :-: | :--- | :---: | :-: | :---: | :--- |
| 1 | `iot/devices/{id}/data` | Thiết bị $\rightarrow$ Server | `1` | `false` | Bản tin **Telemetry** định kỳ (và tức thời sau mỗi thao tác): chứa `soil_pct[4]`, `temp_c`, `rh_pct`, `vpd_kpa`, `tank_ok`, `pump_on`, `control_mode`, `rssi_dbm`, `rtc_time` và mảng trạng thái 3 hàng `rows[3]`. |
| 2 | `iot/devices/{id}/events` | Thiết bị $\rightarrow$ Server | `1` | `false` | Bản tin **Sự kiện & Cảnh báo** khi phát sinh thay đổi trạng thái (`auto_start`, `manual_start`, `target_volume`, `soil_high`, `reset_water`, `ERROR_NO_FLOW`, `tank_empty`...). |
| 3 | `iot/devices/{id}/status` | Thiết bị $\rightarrow$ Server | `1` | `true` | Báo trạng thái trực tuyến **`online`** khi kết nối và tự động phát di chúc **`offline`** (*Last Will & Testament - LWT*) khi mất sóng 4G. |
| 4 | `iot/devices/{id}/command` | Server $\rightarrow$ Thiết bị | `1` | `false` | Nhận **9 lệnh điều khiển thời gian thực**: `start`, `stop`, `pump_on`, `pump_off`, `set_mode`, `estop`, `clear_fault`, `sync_rtc`, `reset_water`. |
| 5 | `iot/devices/{id}/config` | Server $\rightarrow$ Thiết bị | `1` | `true` | Nhận **16 tham số cấu hình & hiệu chuẩn** (lưu Retain trên Broker để khi thiết bị khởi động lại sẽ tự động đồng bộ cấu hình mới nhất). |

---

## CHƯƠNG 4: TƯ DUY THIẾT KẾ, CÔNG NĂNG THIẾT BỊ & QUY TRÌNH VẬN HÀNH HỆ THỐNG
*(Ứng dụng phương pháp luận từ Sổ tay Thiết kế HMI Công nghiệp Siemens — "HMI Design Workbook: Seven Steps to Good HMI Design")*

Điểm khác biệt cốt lõi giữa một mô hình thử nghiệm tự phát và một sản phẩm kỹ thuật hoàn chỉnh nằm ở **tư duy thiết kế có phương pháp luận**, gắn chặt nguyên lý phần cứng vật lý với trải nghiệm của người vận hành. Trong đề tài này, mọi chức năng — từ mạch điện tử dưới vi điều khiển STM32F401CCU6, máy chủ Backend FastAPI + SQLite, đến từng nút bấm và cảnh báo trên Web HMI — đều được dẫn dắt bởi **Phương pháp luận 7 Bước Thiết kế HMI Công nghiệp** của tập đoàn **Siemens AG** (*HMI Design Workbook*, tài liệu tham khảo `docs/HMI-Design-Workbook-EN.pdf`) kết hợp tiêu chuẩn **ISA-101**.

Chương này trình bày hệ thống theo ba trụ cột sư phạm dành cho học sinh THPT:
1. **Tư duy thiết kế (Design Thinking):** Giải thích *tại sao* kỹ sư lại chọn giải pháp đó dựa trên Sổ tay HMI Siemens và lý thuyết điều khiển.
2. **Giải phẫu công năng từng thiết bị:** Giúp học sinh hiểu tường tận nguyên lý vật lý, chân kết nối vi điều khiển, vai trò và hệ quả khi từng linh kiện gặp sự cố.
3. **Quy trình vận hành từng bước (*Step-by-Step SOP*):** Hướng dẫn thao tác chuẩn xác cho từng chức năng kèm hình ảnh chụp thực tế từ hệ thống đang chạy.

---

### 4.1. Phương pháp luận Nền tảng: Đồng thiết kế Công năng Kỹ thuật & Giao diện Người – Máy (HMI)

Theo **Chương #01 (*Getting to Know the Basics*)** của *Siemens HMI Design Workbook*, giao diện điều khiển không phải lớp "trang điểm màu sắc" làm sau cùng, mà phải được đồng thiết kế ngay từ kiến trúc cốt lõi dựa trên 3 nguyên lý gốc:
1. **»1.1 — *"Visual aspects + function"* (Hình thức gắn liền với công năng, tr. 26–27):** Mọi biểu tượng trên màn hình phải phản ánh trung thực trạng thái vật lý của máy móc, giúp người dùng ra quyết định đúng trong tích tắc.
2. **»1.4 — *"Design machines as tools for human operators"* (Thiết kế máy móc như công cụ trao quyền cho con người, tr. 32–33):** Hệ thống tự động cao nhưng vẫn giúp học sinh, nông dân dễ dàng hiệu chuẩn, kiểm chứng thực nghiệm và can thiệp an toàn.
3. **»1.6 — *"Start early with the HMI"* (Đồng thiết kế sớm, tr. 36–37):** Bộ máy trạng thái trên vi điều khiển STM32 và **5 Topic MQTT** (`/data`, `/events`, `/status`, `/command`, `/config`) được quy hoạch đồng thời để ánh xạ 1–1 lên giao diện Web HMI.

```mermaid
flowchart LR
    S1["#01 Analysis\nĐồng thiết kế\nFunction + Visual\n(Tip »1.1, »1.6)"] --> S2["#02 Context\nPhân quyền RBAC\n& Ma trận Ưu tiên\n(Tip »2.2..»2.5)"]
    S2 --> S3["#03 Architecture\nMặt bằng 'Foyer'\n& Công tắc cố định\n(Tip »3.2, »3.4)"]
    S3 --> S4["#04 Modules\nBuồng lái P&ID\n& 'Less is more'\n(Tip »4.3..»4.6)"]
    S4 --> S5["#05 Interaction\nKhóa liên động,\nXác nhận & Lỗi gợi ý\n(Tip »5.2..»5.5)"]
    S5 --> S6["#06 Testing\nKiểm thử Nguyên mẫu\nLive & Demo tại chỗ\n(Tip »6.4, »6.5)"]
    S6 --> S7["#07 Visuals\nMàu sắc tín hiệu\n& Chuyển động có đích\n(Tip »5.6, »7.2)"]
```

Bảng tổng hợp quá trình chuyển hóa các nguyên lý trong *Siemens HMI Design Workbook* thành chức năng kỹ thuật thực tế:

| Nguyên lý trong *Siemens HMI Design Workbook* | Bài toán đặt ra trong hệ thống tưới 3 hàng cà chua | Giải pháp triển khai thực tế trong dự án |
| :--- | :--- | :--- |
| **»2.2 User types / Personas** *(tr. 44–45)*<br>*"There is no single typical user"* | Nhiều đối tượng cùng truy cập: nhà nghiên cứu/admin, kỹ thuật viên trực vườn, và giáo viên/ban giám khảo quan sát. | **Phân quyền 3 bậc RBAC (`Admin` / `User` / `Guest`)** dùng JWT HS256 & băm mật khẩu `PBKDF2-SHA256`: `Guest` chỉ xem, `User` điều khiển tưới, `Admin` cài đặt thông số sâu & quản trị tài khoản. |
| **»2.3 Prioritize tasks: Relevance × Frequency** *(tr. 46 & 141)* & **»4.6 Operator controls** *(tr. 82–83)* | Nút Dừng khẩn cấp ít dùng nhưng phải bấm được trong $<1\text{ giây}$ khi vỡ ống; thông số chính phải luôn đập vào mắt. | Neo cố định nút đỏ **`Dừng khẩn cấp (E-STOP)`** trên thanh Header mọi trang; đặt Sơ đồ P&ID và 3 thẻ hàng ra trung tâm màn hình `Giám sát & Điều khiển`. |
| **»2.4 Context / Shift transfer** *(tr. 48)* & **»2.5 Find the pain points** *(tr. 50–51)* | Quay lại sau nhiều giờ vắng mặt cần nắm nhanh tình hình nhưng không muốn bị popup che màn hình mỗi lần tải lại trang (F5). | Thuật toán theo dõi mốc `TOMATO_LAST_ACTIVE_TIME`: chỉ tự động bật **`QuickSummaryModal`** khi vắng mặt $\Delta t \ge 3600\text{ giây}$ ($1\text{ giờ}$). |
| **»3.2 Floor plan ("Foyer")** *(tr. 60)* & **»3.4 Light switches** *(tr. 64)* | Tránh menu nhiều tầng phức tạp khiến người vận hành luống cuống khi đang cầm điện thoại ngoài vườn. | Kiến trúc phẳng **3 Tab (`Giám sát & Điều khiển` $\rightarrow$ `Nhật ký & Cảnh báo` $\rightarrow$ `Cài đặt`)** kèm thanh Sidebar/Header cố định vị trí điều khiển. |
| **»4.3 Avoid overloaded screens ("Less is more")** *(tr. 76–77)* & **»4.5 Data cockpit** *(tr. 80–81)* | Hiển thị 12 chậu, 4 cảm biến đất, AHT30, bơm, 3 van và đồ thị xu hướng trên 1 màn hình mà không bị "ngập chữ". | Nhúng **Mini Sparklines** trực tiếp vào 4 thẻ trạng thái phía trên Sơ đồ thủy lực P&ID; gom 12 đầu nhỏ giọt thành huy hiệu gọn **`2L/h ✎`** và ma trận 3×4. |
| **»5.2 Convert machine language to user language** *(tr. 90–91)* | Mã lỗi nhúng như `ERROR_NO_FLOW`, `tank_empty` không giúp người làm vườn biết cần kiểm tra thiết bị nào. | Bộ từ điển ngữ nghĩa `EVENT_META` chuyển mọi mã sự cố thành **Tiêu đề tiếng Việt + Gợi ý khắc phục cụ thể tại hiện trường (`hint`)**. |
| **»5.3 Prevent user errors** *(tr. 92–93)* & **»5.4 Confirmation as an option + Undo** *(tr. 94–95)* | Bật bơm khi 3 van đóng dễ làm bung ống; chạm nhầm nút trên màn hình cảm ứng làm sai lệch thí nghiệm. | **Khóa liên động Kép** (UI khóa nút + STM32 kiểm tra cứng chân `PB4`); công tắc tùy chọn bật/tắt **`confirmControl`** và nút **`Đặt lại`** nước bù trừ không mất gốc. |
| **»5.5 Offer help on-site** *(tr. 96–97)* & **»5.6 Goal-oriented animation** *(tr. 98–99)* | Hiệu chuẩn nhanh từng đầu nhỏ giọt, tra cứu chân cắm cảm biến tại chỗ và nhận diện tức thì nhánh đang tưới. | Bấm trực tiếp vào **`2L/h ✎`** hoặc cảm biến trên sơ đồ P&ID để hiệu chuẩn/tra cứu tại chỗ; hiệu ứng dòng chảy chỉ chạy khi **Van mở VÀ Bơm chạy**. |
| **»6.4 & »6.5 Task-based & Exploratory Testing** *(tr. 108–111)* & **»7.2 Colors** *(tr. 120–121)* | Kiểm thử các tình huống cực đoan (cạn bồn, tắc ống, nắng nóng VPD cao) mà không làm hỏng phần cứng ngoài vườn. | Công tắc chuyển chế độ **`Live` $\leftrightarrow$ `Demo`** tích hợp **Công cụ thử tình huống** với bộ mô phỏng vật lý chạy ngay trên trình duyệt & bảng màu tín hiệu chuẩn. |

---

### 4.2. Giải thích Chi tiết Công năng, Nguyên lý Vật lý & Vai trò Từng Thiết bị (Dành cho Học sinh THPT)

Để vận hành an toàn và tự tin bảo vệ đề tài trước Hội đồng Khoa học Kỹ thuật, học sinh cần hiểu rõ kiến trúc gồm **8 khối thiết bị cốt lõi** liên kết chặt chẽ từ tầng cảm nhận, xử lý tại biên, truyền thông viễn thông đến tầng chấp hành thủy lực:

```mermaid
flowchart TB
    subgraph EDGE["TẦNG XỬ LÝ TẠI BIÊN & TRUYỀN THÔNG"]
        MCU["1. STM32F401CCU6\n84 MHz Cortex-M4 • FSM 100 ms\nADC 12-bit + DMA2 + RTC"]
        MODEM["2. Modem 4G Quectel EC600N\nUSART1 PA9/PA10\nTLS 1.2 MQTTS 8883 + NITZ/NTP"]
        MCU <-->|"AT Commands"| MODEM
    end
    subgraph SENSORS["TẦNG CẢM BIẾN ĐẦU VÀO"]
        SOIL["3. 4 Cảm biến Độ ẩm đất Điện dung\nPA0 B-1 | PA1 B-3 | PA2 C-1 | PA3 C-3"]
        AHT["4. Cảm biến Vi khí hậu AHT30\nI2C1 PB6 SCL / PB7 SDA\nĐo T, RH -> Tính VPD"]
        FLOAT["5. Công tắc Phao từ Mực nước Bồn\nChống chạy khô bơm tank_ok"]
    end
    subgraph ACTUATORS["TẦNG CHẤP HÀNH THỦY LỰC 12V DC"]
        PUMP["6. Bơm màng Áp lực 12V\nChân PB4 + Opto-Relay\nKhóa liên động >= 1 Van mở"]
        VALVES["7. 3 Van Điện từ Thường đóng\nPB5 Hàng A | PB8 Hàng B | PB9 Hàng C\nFail-safe mất điện tự đóng"]
        DRIP["8. Đường ống PE16 & 12 Đầu nhỏ giọt\nA-1..A-4 | B-1..B-4 | C-1..C-4\nĐịnh mức chuẩn 2L/h"]
    end
    SOIL & AHT & FLOAT --> MCU
    MCU --> PUMP & VALVES
    PUMP --> VALVES --> DRIP
```

Bảng giải phẫu chi tiết công năng, nguyên lý hoạt động, chân kết nối và hậu quả khi hỏng của 8 khối thiết bị:

| STT | Tên thiết bị & Ký hiệu | Nguyên lý Vật lý & Cách hoạt động | Chân kết nối (Pinout STM32) | Công năng chính trong Hệ thống | Hậu quả nếu thiếu / hỏng & Cơ chế tự bảo vệ |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Vi điều khiển STM32F401CCU6** *(ARM Cortex-M4)* | Nhân xử lý 32-bit xung nhịp **$84\text{ MHz}$**, $256\text{ KB Flash}$, $64\text{ KB SRAM}$; đọc ADC 12-bit ($0\text{–}4095$ ứng với $0\text{–}3.3\text{ V}$) qua `DMA2` không làm nghẽn CPU; bộ đếm giờ thực RTC thạch anh $32.768\text{ kHz}$. | Trung tâm điều phối toàn mạch (`PC13` LED báo trạng thái, `PC14/PC15` LSE, `PA11/PA12` USB Debug) | Đóng vai trò **"bộ não tại biên" (*Edge Controller*)**: lọc nhiễu cảm biến 2 tầng, chạy máy trạng thái chu kỳ $100\text{ ms}$, áp đặt khóa liên động an toàn. | Nếu mất điện/treo chip: mọi chân GPIO kéo về mức ngắt, 3 van thường đóng tự khép kín tránh úng ngập. Phần mềm dùng bộ nhớ tĩnh $100\%$ (không `malloc`) nên chạy bền bỉ nhiều tháng. |
| **2** | **Modem 4G LTE Cat 1 Quectel EC600N** | Thu phát sóng di động 4G tốc độ cao, tích hợp sẵn ngăn xếp TCP/IP và **TLS 1.2** bên trong chip modem, nhận lệnh **AT Command** từ vi điều khiển qua đường truyền nối tiếp DMA. | `USART1`: `PA9` (TX), `PA10` (RX) | Cầu nối viễn thông truyền telemetry lên **EMQX Cloud Broker (cổng TLS 8883)** ở bất kỳ ruộng/nhà kính nào không có Wi-Fi; đồng bộ giờ chuẩn qua `NITZ` (`AT+CTZU=3`) và `NTP`. | Nếu mất sóng 4G hoặc đứt mạng: STM32 tự động chuyển sang vận hành **độc lập hoàn toàn (*Offline Autonomy*)** bằng tham số đã lưu, tự nối lại phiên MQTTS khi có sóng (`Hot-Reboot Recovery`). |
| **3** | **4 Cảm biến Độ ẩm Đất Điện dung** *(S1–S4)* | Hoạt động như tụ điện phẳng bọc nhựa chống thấm. Nước ($\varepsilon_r \approx 80$) ngấm vào đất thay thế không khí ($\varepsilon_r \approx 1$) làm điện dung tăng, kéo điện áp đầu ra giảm (từ ~`3100` ADC lúc khô xuống ~`1250` ADC lúc bão hòa). | Kênh `ADC1`: `PA0` (`B-1`), `PA1` (`B-3`), `PA2` (`C-1`), `PA3` (`C-3`) | Đo độ ẩm vùng rễ độ sâu $15\text{ cm}$ cho 2 hàng đối chứng thông minh (**Hàng B** và **Hàng C**). Không dùng dòng điện DC truyền qua đất nên không bị ăn mòn điện phân như cảm biến điện trở rẻ tiền. | Nếu tuột đầu dò hoặc đứt dây (ADC ngoài ngưỡng hợp lý): STM32 phát hiện `sensor_fault`, tự dùng kênh cảm biến còn lại trong cùng hàng làm dự phòng và cảnh báo ngay trên HMI. |
| **4** | **Cảm biến Vi khí hậu AHT30** *(Không khí tại vườn)* | Cảm biến số tích hợp phần tử tụ polymer đo ẩm và nhiệt điện trở MEMS đo nhiệt độ với độ phân giải **20-bit**, truyền dữ liệu số chống nhiễu qua chuẩn $I^2C$ (địa chỉ `0x38`). | Giao tiếp `I2C1`: `PB6` (SCL), `PB7` (SDA) | Cung cấp cặp số liệu thời gian thực Nhiệt độ $T\ (^\circ\text{C})$ và Độ ẩm không khí $RH\ (\%)$ để tính chỉ số **Thâm hụt áp suất hơi bão hòa $VPD\ (\text{kPa})$**, giúp Hàng C bù nước khi trời nắng nóng. | Nếu đứt cáp $I^2C$: giao diện hiển thị cảnh báo mất đọc khí hậu, hệ thống giữ nguyên ngưỡng tưới cơ sở an toàn (không kích hoạt bù quá mức gây thừa nước). |
| **5** | **Công tắc Phao từ Mực nước Bồn** *(Float Switch)* | Phao trượt tích hợp nam châm vĩnh cửu; khi mực nước hạ xuống làm phao rơi xuống chạm đáy an toàn, công tắc lưỡi gà (*Reed Switch*) bên trong đóng/mở mạch điện tử. | Đầu vào số GPIO kích phao (`tank_ok` / cấu hình `floatLowLevel`) | Cảm biến sinh tồn của máy bơm: giám sát mực nước tối thiểu trong bồn chứa. Có thể cấu hình cực tính linh hoạt trên Web HMI (*Mức LOW đóng GND* hoặc *Mức HIGH*). | Khi hết nước (`tank_empty`): nếu bơm vẫn chạy không tải sẽ cháy phớt và nóng cuộn dây chỉ sau vài phút. Hệ thống lập tức ngắt bơm `PB4`, đóng 3 van và phát cảnh báo đỏ. |
| **6** | **Bơm màng Áp lực 12V DC & Mạch Opto-Relay** | Động cơ 12V kéo màng cao su tạo áp lực đẩy nước ổn định qua đầu nhỏ giọt. Điều khiển qua **Relay cách ly quang (*Optocoupler*)** dùng ánh sáng hồng ngoại đóng mở tiếp điểm công suất. | Chân `PB4` (`Motor Pump`) | Tạo áp lực nước đồng đều cho toàn hệ thống ống dẫn. Cách ly quang ngăn xung điện áp ngược (*Back-EMF*) từ cuộn dây bơm đánh ngược vào chân chip STM32 3.3V gây treo mạch. | Nếu bật bơm khi 3 van đóng kín: áp suất tăng vọt làm bung khớp ống PE16. Do đó firmware & Web HMI áp đặt **Khóa liên động bắt buộc: chỉ cho bật bơm khi $\ge 1$ van đang mở**. |
| **7** | **3 Van Điện từ Thường đóng 12V DC** *(Normally Closed)* | Cuộn dây điện từ kết hợp lò xo hồi vị. Ở trạng thái không điện, lực lò xo ép chặt màng cao su đóng kín dòng chảy (*Fail-safe*). Cấp nguồn 12V tạo từ trường kéo lõi mở đường ống. | `PB5` (Van Hàng A), `PB8` (Van Hàng B), `PB9` (Van Hàng C) | Chia dòng nước độc lập tới đúng hàng cây cần tưới (*Hẹn giờ* ở Hàng A, *Độ ẩm đất* ở Hàng B, *Độ ẩm + VPD* ở Hàng C). | Khi mất điện lưới/ắc quy giữa đêm hoặc hỏng vi điều khiển: lực lò xo tự động đóng sập cả 3 van, ngăn tuyệt đối nguy cơ nước tự chảy tràn gây ngập úng cả vườn. |
| **8** | **Đường ống PE16 & 12 Đầu nhỏ giọt** *(A-1..C-4)* | Ống chính nhựa PE đường kính $16\text{ mm}$ chống tia UV dẫn nước đến 3 nhánh, mỗi nhánh chia 4 ống nhỏ giọt đường kính mảnh lắp **đầu nhỏ giọt bù áp định mức $2.0\text{ L/h}$** vào gốc 12 chậu. | 12 vị trí định danh `A-1..A-4`, `B-1..B-4`, `C-1..C-4` | Cung cấp nước từ từ, thấm sâu trực tiếp vào vùng rễ từng gốc cà chua, hạn chế bốc hơi bề mặt và không làm ướt lá (giảm nguy cơ nấm bệnh so với tưới phun). | Nếu nghẹt béc nhỏ giọt do cặn: sai số lưu lượng tổng hoặc báo lỗi tắc ống `ERROR_NO_FLOW` sau `noFlowDelaySec` ($5\text{ s}$). Web HMI cho phép dùng ống đong hiệu chỉnh riêng từng chậu (`potDripRateLph`). |

> [!NOTE]
> **Ghi chú kỹ thuật về đo đạc lưu lượng (`1.8 L/phút` và Ma trận 12 chậu):** Để đảm bảo tính trung thực khoa học trước Hội đồng chấm thi, hệ thống tách bạch rõ hai lớp tính toán: trên tầng Web HMI/Mô phỏng, lưu lượng nhánh được tích phân chính xác theo định mức đo thực tế từng đầu nhỏ giọt của 4 chậu (`potDripRateLph`, mặc định $2.0\text{ L/h} \times 4 = 8.0\text{ L/h} \approx 0.133\text{ L/phút}$ cho mỗi hàng), đồng thời tích hợp tham số chuẩn bị cho cảm biến xung Hall `YF-S201` (`flowCalPulsesPerL` và ngưỡng trễ `noFlowDelaySec = 5 s`); riêng trong firmware STM32 hiện hành (`irrigation_ctrl.c`) khi chưa đấu nối cảm biến xung phần cứng, bộ đếm ước lượng chuẩn ở mức $1.8\text{ L/phút}$ và hoàn toàn có thể hiệu chỉnh đồng bộ ngay khi gắn cảm biến dòng chảy thực tế.

---

### 4.3. Điều hướng Thông minh, Phân quyền 3 Bậc RBAC, Nút `E-STOP` & Bảng Tóm tắt Khi Vắng mặt

#### a) Tư duy Thiết kế (Nguyên lý »2.2, »2.3, »2.4, »2.5, »3.2, »3.4 & »4.6)
- **Kiến trúc "Sảnh chính ngôi nhà" (»3.2 *Floor plan*, tr. 60) & "Công tắc đèn" (»3.4 *Light switches*, tr. 64):** Thanh Sidebar bên trái giữ nguyên **3 tab duy nhất** (`Giám sát & Điều khiển`, `Nhật ký & Cảnh báo`, `Cài đặt`), giúp học sinh hoặc người vận hành đi tới bất kỳ chức năng nào chỉ với **1 cú nhấp chuột** mà không bị lạc trong menu nhiều tầng. Khối chuyển nhanh **`Live` / `Demo`** và đồng hồ thời gian thực cũng được neo cố định bên dưới Sidebar như "dãy công tắc cạnh cửa".
- **Phân quyền 3 bậc theo chân dung người dùng (»2.2 *Personas*, tr. 44–45):** Triển khai đồng bộ tại Backend (`backend/auth.py` — **JWT thuật toán HS256** kết hợp băm mật khẩu **`PBKDF2-SHA256` với 100.000 vòng lặp**) và Frontend (`App.tsx`):
  - **`Admin` (Quản trị / Nhà nghiên cứu):** Toàn quyền cấu hình 16 tham số STM32, quản lý tài khoản, xem gói tin MQTT thô và điều khiển phần cứng.
  - **`User` (Người vận hành vườn):** Được mở/đóng van, bật/tắt bơm, chuyển `AUTO/THỦ CÔNG`, xóa lỗi, đồng bộ giờ RTC, **nhưng bị khóa các ô sửa ngưỡng nghiên cứu** để tránh vô tình làm lệch số liệu thực nghiệm.
  - **`Guest` (Giáo viên / Ban giám khảo):** Quan sát toàn bộ sơ đồ P&ID, biểu đồ, nhật ký và xuất file CSV mà **toàn bộ nút điều khiển phần cứng bị vô hiệu hóa an toàn**.
- **Dừng khẩn cấp `E-STOP` luôn thường trực (»2.3 *Relevance × Frequency*, tr. 46):** Khi vỡ ống hoặc kẹt rơ-le, người dùng không thể đi tìm nút tắt giữa các tab. Nút đỏ **`Dừng khẩn cấp (E-STOP)`** được đặt cố định trên thanh Header ở mọi màn hình. Khi bấm, STM32 thực thi trong $<100\text{ ms}$: ngắt chân bơm `PB4`, ngắt cả 3 van `PB5/PB8/PB9`, ép hệ thống về chế độ `THỦ CÔNG` để chặn bộ tự động khởi động lại bơm, và phát telemetry xác nhận tức thì.
- **Tóm tắt nhanh thông minh không gây phiền (`QuickSummaryModal`, »2.4 & »2.5, tr. 48–51):** Web HMI lưu mốc `TOMATO_LAST_ACTIVE_TIME` mỗi $60\text{ giây}$. Nếu người dùng mới đóng/tải lại trang dưới $1\text{ giờ}$ ($\Delta t < 3600\text{ s}$), hệ thống vào thẳng màn hình điều khiển; chỉ khi vắng mặt $\ge 1\text{ giờ}$ (hoặc khi bấm nút **`Tóm tắt nhanh`** màu xanh trên Header), hộp thoại **`QuickSummaryModal`** mới bật lên để bàn giao tình hình vườn cây trong thời gian vắng mặt.

![Hình 11: Hộp thoại Tóm tắt nhanh khi vắng mặt và Thanh Header cố định nút E-STOP](report_images/11_quick_summary_modal.png)
*Hình 11: Cửa sổ `Tóm tắt khi bạn vắng mặt` (`QuickSummaryModal`) tổng hợp trạng thái 4G Online, chế độ vận hành, chỉ số cảm biến AHT30/Độ ẩm đất và tổng lượng nước 3 hàng; phía trên thanh Header luôn neo cố định nút đỏ `Dừng khẩn cấp (E-STOP)`.*

#### b) Quy trình Vận hành Từng bước
1. **Bước 1 — Đăng nhập đúng vai trò:** Nhập tài khoản (`admin`, `user` hoặc `guest`) tại màn hình đăng nhập; hệ thống cấp JWT Token và tự động mở đúng nhóm quyền trên thanh Header (hiển thị huy hiệu tài khoản, ví dụ `Quản trị (... Admin)`).
2. **Bước 2 — Đọc nhanh tình hình vườn cây:** Nếu vắng mặt lâu, xem bảng `Tóm tắt khi bạn vắng mặt` hiện lên đầu tiên để kiểm tra trạng thái phao bồn nước, nhiệt độ – VPD, độ ẩm đất 2 hàng và lượng nước đã tưới, sau đó bấm **`Vào sơ đồ giám sát →`** (có thể mở lại bất kỳ lúc nào bằng nút **`Tóm tắt nhanh`** trên Header).
3. **Bước 3 — Chuyển đổi khu vực làm việc:** Bấm vào 1 trong 3 mục ở Sidebar trái (`Giám sát & Điều khiển`, `Nhật ký & Cảnh báo`, `Cài đặt`) tùy theo nhu cầu quan sát, tra cứu nhật ký hay cài đặt thông số.
4. **Bước 4 — Xử lý tình huống khẩn cấp (nếu có sự cố rò/tuột ống):** Bấm ngay nút đỏ **`Dừng khẩn cấp (E-STOP)`** ở góc trên bên phải của thanh Header. Xác nhận bơm dừng (`BƠM: DỪNG`) và 3 van khép kín hoàn toàn trước khi ra vườn kiểm tra đường ống.

---

### 4.4. Sơ đồ Thủy lực Tương tác P&ID, Hiệu chuẩn 12 Đầu nhỏ giọt & Tra cứu Cảm biến Tại chỗ

#### a) Tư duy Thiết kế (Nguyên lý »4.3 *Less is more*, »4.5 *Data cockpit* & »5.5 *Offer help on-site*)
- **Buồng lái Dữ liệu (`Data Cockpit`, »4.5, tr. 80–81):** Phía trên sơ đồ thủy lực đặt **4 thẻ tóm tắt tích hợp biểu đồ xu hướng thu nhỏ (*Mini Sparklines*)** cho *Bơm & Phao bồn*, *Không khí tại vườn*, *Độ ẩm đất TB* (kèm đường ngưỡng `<35%`) và *Tổng nước tưới* (từng hàng A, B, C). Chỉ trong 2 giây nhìn lướt, học sinh nắm được cả **con số hiện tại** lẫn **chiều hướng tăng/giảm**.
- **Tinh gọn hiển thị ("Less is more", »4.3, tr. 76–77):** Thay vì lặp lại 12 dòng chữ mô tả lưu lượng làm chật chội màn hình, sơ đồ P&ID chỉ hiển thị 12 chậu cà chua (`A-1..A-4`, `B-1..B-4`, `C-1..C-4`) theo đúng bố cục vật lý ngoài vườn, đi kèm huy hiệu gọn **`2L/h ✎`** tại mỗi gốc cây.
- **Trợ giúp và hiệu chuẩn ngay tại chỗ (*Help on-site*, »5.5, tr. 96–97):** Thay vì buộc người dùng lật tìm trong menu cài đặt phức tạp, bấm trực tiếp vào bất kỳ biểu tượng nào trên Sơ đồ P&ID — như nút **`2L/h ✎`** dưới đầu nhỏ giọt, hộp cảm biến độ ẩm đất tại `B-1`, `B-3`, `C-1`, `C-3`, hoặc thẻ *Không khí tại vườn* — sẽ mở ngay hộp thoại tra cứu/hiệu chuẩn tại chỗ (`SensorInfoModal`).

![Hình 1: Màn hình Giám sát & Điều khiển trung tâm với 4 Mini Sparklines và Sơ đồ Thủy lực P&ID](report_images/01_overview_schematic.png)
*Hình 1: Giao diện `Giám sát & Điều khiển` (`OverviewTab`) đóng vai trò "Sảnh chính" và "Buồng lái dữ liệu": phía trên là 4 thẻ Mini Sparklines; ở giữa là Sơ đồ Thủy lực P&ID mô phỏng 1–1 bồn chứa, phao từ, bơm 12V, 3 van điện từ, 4 cảm biến đất và 12 đầu nhỏ giọt.*

![Hình 2: Hộp thoại hiệu chuẩn lưu lượng đầu nhỏ giọt trực tiếp tại chậu B-1 trên Sơ đồ P&ID](report_images/02_drip_rate_modal.png)
*Hình 2: Khi bấm trực tiếp vào huy hiệu `2L/h ✎` tại chậu B-1, hộp thoại `Đầu nhỏ giọt Chậu B-1` mở ra tại chỗ, cho phép nhập số liệu thực đo bằng ống đong (dải `0.1–20.0 L/h`) để hệ thống cộng dồn lưu lượng chuẩn của cả hàng.*

Từ mảng hiệu chuẩn 12 chậu `potDripRateLph` ($3 \times 4$), hệ thống tính tổng lưu lượng thực tế của mỗi hàng $r \in \{A, B, C\}$ và tích phân thể tích nước theo chu kỳ quét $\Delta t = 0.1\text{ s}$:
$$Q_r\ (\text{L/phút}) = \frac{1}{60} \sum_{p=1}^{4} q_{r,p}\ (\text{L/h}), \qquad V_{\text{daily}, r}(t + \Delta t) = V_{\text{daily}, r}(t) + Q_r \times \frac{\Delta t}{60}$$

#### b) Quy trình Vận hành Từng bước
1. **Bước 1 — Đọc trạng thái toàn vườn tại 4 thẻ Mini Sparklines:** Kiểm tra đèn `Bồn OK`, trạng thái `BƠM DỪNG / ĐANG CHẠY`, nhiệt độ – $VPD$, độ ẩm đất trung bình 2 hàng B/C và tổng lít nước tích lũy trong ngày.
2. **Bước 2 — Hiệu chuẩn đầu nhỏ giọt bằng thực nghiệm tại chậu:** Đặt ống đong thu nước dưới một đầu nhỏ giọt bất kỳ (ví dụ chậu `B-1`) trong 15 phút rồi nhân $4$ để ra lưu lượng thực tế ($\text{L/h}$). Trên sơ đồ P&ID, bấm trực tiếp vào nhãn **`2L/h ✎`** ngay trên gốc chậu tương ứng.
3. **Bước 3 — Lưu hệ số hiệu chuẩn tại chỗ:** Trong cửa sổ `Đầu nhỏ giọt Chậu ...`, nhập giá trị thực đo mới (từ `0.1` đến `20.0 L/h`) và bấm **`Lưu`**. Hệ thống tự cập nhật `potDripRateLph`, cộng dồn lại lưu lượng hàng và gửi qua MQTT về cấu hình thiết bị.
4. **Bước 4 — Tra cứu thông tin phần cứng cảm biến tại chỗ:** Khi muốn kiểm tra chân nối vi điều khiển hoặc nguyên lý đo của cảm biến đất (`S1..S4`) hay cảm biến không khí (`AHT30`, giao diện hiển thị thẻ tra cứu *Không khí tại vườn*), chỉ cần bấm thẳng vào ký hiệu cảm biến màu xanh trên hình vẽ chậu hoặc khung không khí để đọc bảng thông số chi tiết.

---

### 4.5. Cơ chế Điều khiển Kép `AUTO / THỦ CÔNG`, Chuyển động Có mục đích & Hộp thoại Xác nhận

#### a) Tư duy Thiết kế (Nguyên lý »5.3, »5.4, »5.6 & »7.2)
- **Hộp thoại xác nhận tùy chọn chống bấm nhầm (»5.4 *Confirmation as an option*, tr. 94–95):** Nếu thao tác chạm nhầm trên điện thoại ngoài vườn bật bơm ngoài ý muốn sẽ làm hỏng thí nghiệm, nhưng hỏi xác nhận cứng nhắc mọi lúc lại gây khó chịu cho kỹ thuật viên chuyên nghiệp. Hệ thống cung cấp hộp thoại `ConfirmActionModal` kèm hộp kiểm **`Không hỏi lại thao tác van / bơm (có thể bật lại ở mục Cài đặt)`**, đúng với triết lý trao quyền cho người dùng của Siemens.
- **Khóa liên động thủy lực trước khi bật bơm (»5.3 *Prevent user errors*, tr. 92–93):** Trong chế độ `THỦ CÔNG`, nút **`Bật bơm 12V`** bị khóa cứng nếu chưa mở ít nhất 1 trong 3 van (`A`, `B`, hoặc `C`), ngăn ngừa tăng áp đột ngột gây bung đường ống PE16.
- **Chuyển động có mục đích (»5.6 *Animation supports a goal*, tr. 98–99) & Bảng màu tín hiệu (»7.2, tr. 120–121):** Thành phần ống dẫn `PipeRun` trên nền trung tính chỉ bật hiệu ứng nước xanh chuyển động và giọt nước rơi khi thỏa đồng thời $\text{flowing}_r = (\text{Valve}_r \land \text{pump\_on} \land \text{tank\_ok})$. Ngay cả ở vùng nhìn ngoại vi, người vận hành biết ngay hàng nào đang thực sự có nước chảy.
- **Đặt lại lượng nước không phá hủy dữ liệu (`Undo / Offset`):** Khi bấm biểu tượng `Đặt lại` (`0.00 L`) cho từng hàng hoặc tổng ngày, Backend lưu mốc bù trừ vào `water_offsets.json` ($V_{\text{hiển thị}, r} = \max(0, V_{\text{raw}, r} - V_{\text{offset}, r})$) và gửi lệnh `reset_water`, giúp vạch xuất phát thí nghiệm sạch sẽ nhưng dữ liệu lịch sử trong SQLite vẫn nguyên vẹn $100\%$.

![Hình 12: Hộp thoại Xác nhận thao tác mở van Hàng B với tùy chọn tắt/bật hỏi lại](report_images/12_confirm_action_modal.png)
*Hình 12: Hộp thoại `Xác nhận mở van Hàng B` (`ConfirmActionModal`) nhắc rõ nguyên tắc thủy lực *"chỉ mở van, không tự bật bơm — sau khi van mở hãy bấm nút Bơm để bắt đầu đẩy nước"* cùng tùy chọn tắt hộp thoại hỏi lại theo Nguyên lý »5.4.*

![Hình 3: Sơ đồ thủy lực P&ID khi Van Hàng B mở và Bơm 12V đang đẩy nước](report_images/03_active_watering_flow.png)
*Hình 3: Trạng thái tưới thực tế ở nhánh Hàng B: van điện từ phát sáng xanh lục, bơm 12V chuyển nhãn `BƠM: CHẠY` và hiệu ứng dòng chảy xanh + giọt nước chỉ kích hoạt trên đúng nhánh có nước đi qua theo Nguyên lý »5.6.*

#### b) Quy trình Vận hành Từng bước
1. **Bước 1 — Chuyển sang chế độ `THỦ CÔNG`:** Tại góc trên bên phải khung Sơ đồ thủy lực (hoặc các nút điều khiển hàng), bấm chọn nút **`THỦ CÔNG`** trong công tắc `AUTO (Tự động) | THỦ CÔNG`. (Ở chế độ `AUTO`, mọi nút đóng/mở van thủ công được khóa để tránh xung đột với thuật toán).
2. **Bước 2 — Mở van nhánh cần tưới trước:** Bấm vào biểu tượng van điện từ trên Sơ đồ P&ID hoặc nút **`Mở van`** tại thẻ hàng muốn tưới (ví dụ Hàng B). Nếu tùy chọn xác nhận đang bật, đọc kỹ thông báo trên `ConfirmActionModal` rồi bấm **`Xác nhận gửi lệnh`**. Quan sát biểu tượng van chuyển xanh nhưng ống chưa báo có nước chảy mạnh vì bơm chưa bật.
3. **Bước 3 — Bật Bơm 12V để đẩy nước:** Lúc này nút **`Bật bơm 12V`** (chân `PB4`) mới được mở khóa. Bấm vào biểu tượng Bơm trên Sơ đồ P&ID và xác nhận. Quan sát thẻ Bơm chuyển **`BƠM: CHẠY`**, đường ống Hàng B có hiệu ứng nước xanh chảy qua 4 đầu nhỏ giọt và bộ đếm lít nước tăng dần.
4. **Bước 4 — Ngắt đúng trình tự an toàn thủy lực:** Khi kết thúc đợt tưới thủ công, bấm tắt **Bơm (`BƠM: DỪNG`)** hoặc bấm **`Đóng van`** (khi van cuối cùng đóng, STM32 tự động ngắt chân `PB4` trước trong $100\text{ ms}$ để triệt tiêu xung búa nước). Nếu muốn khởi động lại chu kỳ tự động ngoài vườn, bấm chuyển công tắc về **`AUTO (Tự động)`**.

---

### 4.6. Thuật toán Điều khiển Đối chứng 3 Hàng (A – B – C), Chu kỳ Nghỉ thấm, Bù $VPD$ & Thời tiết Open-Meteo

Để chứng minh khoa học mức độ tiết kiệm nước ở cấp độ THPT, hệ thống triển khai **3 máy trạng thái độc lập** chạy song song trong hàm `irrigation_step_physics` (`firmware_stm32/Core/Src/irrigation_ctrl.c`) và đồng bộ cấu trúc trên Web HMI:

```mermaid
stateDiagram-v2
    [*] --> IDLE: Khởi động STM32
    IDLE --> AUTO_WATERING: Chế độ AUTO & Thỏa điều kiện\n(Hàng A: Đúng giờ RTC | Hàng B: Avg_B < Low | Hàng C: Avg_C < Low + Boost_VPD)
    IDLE --> MANUAL_WATERING: Người vận hành Mở Van + Bật Bơm (THỦ CÔNG)
    AUTO_WATERING --> SOAKING: Cấp đủ targetL nhưng Độ ẩm < High\nĐóng van chờ thấm (soakSeconds = 1800s)
    SOAKING --> IDLE: Hết giờ nghỉ thấm & Độ ẩm >= High
    SOAKING --> AUTO_WATERING: Hết giờ nghỉ thấm & Độ ẩm vẫn < High
    AUTO_WATERING --> IDLE: Độ ẩm đạt High hoặc hết thời gian (Hàng A)
    MANUAL_WATERING --> IDLE: Người vận hành Đóng Van / Tắt Bơm
    AUTO_WATERING --> FAULT_LOCKED: Mất dòng chảy (ERROR_NO_FLOW > 5s)\nhoặc Cạn bồn (tank_empty) / Quá giờ (maxSeconds)
    MANUAL_WATERING --> FAULT_LOCKED: Lỗi phần cứng / Bấm E-STOP
    FAULT_LOCKED --> IDLE: Khắc phục phần cứng & bấm 'Xóa lỗi trên STM32'
```

![Hình 4: 3 Thẻ điều khiển đối chứng Hàng A-B-C, Thẻ Thời tiết Open-Meteo và So sánh tỷ lệ tiết kiệm nước](report_images/04_rows_weather_comparison.png)
*Hình 4: Toàn cảnh khu vực điều khiển đối chứng: 3 thẻ thông số Hàng A (Hẹn giờ), Hàng B (Độ ẩm đất), Hàng C (Độ ẩm + VPD), thanh Công cụ thử tình huống (Demo), Thẻ Thời gian thực & Dự báo thời tiết Open-Meteo 4 ngày và Bảng so sánh định lượng giúp Hàng B tiết kiệm 29.0% và Hàng C tiết kiệm 18.8% so với mốc 0% của Hàng A.*

#### a) Chi tiết Toán học & Tư duy Điều khiển Từng Hàng
1. **Hàng A (`PB5`) — Tưới Hẹn giờ Cố định có Chốt Trạng thái Ngày (*Open-Loop Baseline with Daily Latch*):**
   - Tưới đúng 2 khung giờ cố định (`scheduleHour = 06:00` và `17:00`). Để tránh việc van đạt mục tiêu `2.0 L` sau $40\text{ s}$ (lúc `06:00:40`) bị phần mềm kích hoạt mở lại lần 2 trong cùng phút `06:00`, firmware sử dụng chốt nhớ `s_row1_last_triggered_hour` / `min` và chỉ mở van 1 lần duy nhất cho mỗi khung giờ; tự xóa chốt sang ngày mới và reset tổng nước ngày lúc `00:00`. Tùy chọn `row1StopMode` cho phép ngắt theo thể tích (`targetL = 2.0 L`) hoặc theo thời gian (`row1DurationSec = 600 s`).
2. **Hàng B (`PB8`) — Điều khiển Phản hồi Độ ẩm Đất có Trễ (*Hysteresis*) & Chu kỳ Nghỉ thấm (`SOAKING`):**
   - Tính trung bình 2 đầu dò điện dung `B-1 (PA0)` và `B-3 (PA1)`: $\text{Avg}_B = \frac{\text{Soil}_{B1} + \text{Soil}_{B3}}{2}$ (tự dùng kênh còn lại nếu 1 đầu dò báo lỗi).
   - Kích hoạt mở van khi $\text{Avg}_B < \text{Low}_B$ ($35\%$), chỉ ngắt hoàn toàn khi $\text{Avg}_B \ge \text{High}_B$ ($55\%$).
   - **Tư duy Nghỉ thấm (`soaking`):** Vì nước nhỏ giọt cần $15\text{–}30\text{ phút}$ để thấm từ mặt chậu xuống độ sâu $15\text{ cm}$ nơi cắm đầu dò, mỗi khi bơm đủ `targetL[1]` ($2.0\text{ L}$) mà $\text{Avg}_B$ chưa đạt $55\%$, van chủ động **đóng lại và chuyển sang trạng thái `SOAKING` đếm ngược `soakSeconds = 1800 giây`**. Cơ chế này loại bỏ hoàn toàn hiện tượng "tưới dư quá đà" ở tầng đất mặt.
3. **Hàng C (`PB9`) — Điều khiển Thích nghi Đa biến Kết hợp Bù Bốc hơi $VPD$ (*Feedforward–Feedback Control*):**
   - Từ nhiệt độ $T\ (^\circ\text{C})$ và độ ẩm không khí $RH\ (\%)$ của cảm biến AHT30, STM32 tính áp suất hơi bão hòa $e_s(T)$ theo phương trình **Magnus–Tetens** và chỉ số **Thâm hụt Áp suất Hơi ($VPD$):**
     $$\begin{aligned}
     e_s(T) &= 0.6108 \times \exp\left(\frac{17.27 \times T}{T + 237.3}\right)\ (\text{kPa}) \\
     VPD &= e_s(T) \times \left(1 - \frac{RH}{100}\right)\ (\text{kPa})
     \end{aligned}$$
   - Khi trời ôn hòa ($VPD < 1.5\text{ kPa}$): Hàng C giữ ngưỡng cơ sở (`Low = 38%`, `High = 58%`, `targetL = 2.0 L`).
   - Khi trời nắng nóng hanh khô ($VPD \ge \text{vpdHot} = 1.5\text{ kPa}$): hệ thống kích hoạt **bù vi khí hậu VPD** giúp cây cà chua tưới sớm trước khi rễ bị stress nhiệt:
     $$\begin{aligned}
     \text{Low}_C^{*} &= 38\% + \text{vpdThresholdBoost}\ (8\%) = 46\% \\
     \text{High}_C^{*} &= 58\% + \text{vpdThresholdBoost}\ (8\%) = 66\% \\
     V_{\text{target}, C}^{*} &= 2.0\text{ L} \times \left(1 + \text{vpdVolumeBoost}\ (0.35)\right) = 2.70\text{ L}
     \end{aligned}$$
4. **Dự báo Thời tiết Khu vực (Open-Meteo API) & Thước đo Tiết kiệm Nước:** Thẻ thời tiết gọi Open-Meteo Forecast & Geocoding API hiển thị mưa/nhiệt độ 4 ngày tới kèm gợi ý điều phối tưới và nút **`Đồng bộ`** giờ RTC DS3231/LSE trên mạch STM32. Bên dưới, thanh so sánh lấy Hàng A làm mốc đối chứng ($0\%$) và tính trực tiếp `%` tiết kiệm của Hàng B và Hàng C: $\frac{V_A - V_{B/C}}{V_A} \times 100\%$.

#### b) Quy trình Vận hành Từng bước
1. **Bước 1 — Kích hoạt chế độ `AUTO (Tự động)`:** Bấm chọn **`AUTO (Tự động)`** trên thanh Header của sơ đồ P&ID. Trên 3 thẻ bên dưới, kiểm tra thông số hoạt động: Hàng A hiển thị lịch kế tiếp (`06:00 & 17:00`), Hàng B hiển thị `Bật < 35% • Ngắt > 55% • Max 2 L`, Hàng C hiển thị `Cơ sở 38–58% • Bù +8% khi VPD >= 1.5`.
2. **Bước 2 — Theo dõi chu kỳ hoạt động & nghỉ thấm:** Quan sát trạng thái từng thẻ: khi Hàng B/C thiếu ẩm, thẻ tự chuyển nhãn xanh **`• Tự động • Bơm CHẠY`**; khi đủ lượng nước đợt nhưng đất chưa đạt `High`, thẻ chuyển vàng cam báo đếm ngược thời gian **Nghỉ thấm** (`1800s`) trước khi đánh giá lại độ ẩm.
3. **Bước 3 — Cập nhật vị trí thời tiết & đồng bộ đồng hồ mạch:** Trên thẻ `Thời gian thực & Dự báo thời tiết khu vực`, bấm **`GPS`** (hoặc **`Đổi khu vực`** để nhập tên tỉnh/huyện) và bấm **`Làm mới`** để lấy dự báo mưa 4 ngày tới. Nếu thấy đồng hồ `RTC DS3231 (STM32)` lệch quá vài giây so với giờ hệ thống, bấm nút **`Đồng bộ`** để gửi lệnh `sync_rtc` cập nhật giờ chuẩn cho lịch tưới Hàng A.
4. **Bước 4 — Đọc kết quả đối chứng tại bảng So sánh lượng nước:** Cuối ngày hoặc cuối tuần, đọc giá trị Lit và tỷ lệ **`Tiết kiệm XX.X%`** tại thẻ *So sánh lượng nước tiêu thụ theo phương pháp tưới* để ghi vào bảng thực nghiệm.

---

### 4.7. Kiến trúc Bảo vệ Phần cứng 5 Lớp, Ngôn ngữ Lỗi Hành động & Kiểm thử `Live / Demo`

#### a) Tư duy Thiết kế (Nguyên lý »5.2, »5.3, »6.4 & »6.5)
- **Bảo vệ phần cứng đa tầng:** Hệ thống cài đặt **5 chốt chặn bảo vệ**: (1) Khóa liên động Bơm–Van (`PB4`), (2) Ngắt khẩn cấp khi cạn bồn (`tank_empty`), (3) Chẩn đoán tắc ống/mất dòng (`ERROR_NO_FLOW` sau `noFlowDelaySec = 5 s`), (4) Chống rò rỉ van khi đóng (`ERROR_VALVE_LEAK`) và giới hạn mở tối đa (`maxSeconds = 900 s`), (5) Phát hiện đứt/tuột cảm biến (`sensor_fault`) kèm lọc trung vị & EMA 2 tầng.
- **Ngôn ngữ cảnh báo hướng dẫn hành động (»5.2 *Actionable error messages*, tr. 90–91):** Mọi cảnh báo trả lời trọn vẹn 3 câu hỏi: *Lỗi gì vừa xảy ra? Mức độ nào? Cần làm gì ngay tại hiện trường?*

| Mã sự kiện (`code`) | Tên hiển thị tiếng Việt (`label`) | Hướng dẫn khắc phục cụ thể tại vườn (`hint` — Nguyên lý »5.2) |
| :--- | :--- | :--- |
| **`tank_empty`** | **Bồn chứa cạn nước (Ngắt bảo vệ bơm)** | *"Mực nước bồn thấp dưới phao an toàn. Đã tự động ngắt bơm và đóng 3 van chống cháy bơm chạy khô. Hãy bơm thêm nước vào bồn chứa."* |
| **`ERROR_NO_FLOW`** | **Lỗi mất dòng chảy / Tắc ống nhánh** | *"Van đang mở nhưng không ghi nhận lưu lượng nước sau `noFlowDelaySec` (5 giây). Nhánh chuyển sang `KHÓA LỖI`. Kiểm tra tắc ống PE16, nghẹt bầu lọc hoặc đứt dây van, sau đó bấm `Xóa lỗi trên STM32`."* |
| **`ERROR_VALVE_LEAK`** | **Cảnh báo rò rỉ van điện từ** | *"Phát hiện lưu lượng nước chảy qua nhánh dù lệnh van đang ĐÓNG. Kiểm tra cặn/dị vật kẹt ở màng cao su van điện từ."* |
| **`max_time`** | **Quá thời gian mở van tối đa** | *"Nhánh mở liên tục vượt `maxSeconds` (900 giây). Đã tự đóng van chống ngập; kiểm tra đầu dò độ ẩm đất có bị tuột khỏi chậu hay không."* |
| **`sensor_fault`** | **Lỗi tín hiệu cảm biến đất / AHT30** | *"Kênh ADC hoặc I2C vượt dải vật lý hợp lệ. Tạm dùng cảm biến dự phòng cùng hàng; kiểm tra lại giắc cắm đầu dò ngoài vườn."* |

- **Kiểm thử khám phá an toàn qua Chế độ Kép `Live / Demo` (»6.4 & »6.5, tr. 108–111):** Ở chế độ **`Demo`**, trình duyệt chạy bộ mô phỏng vật lý độc lập đi kèm thanh **Công cụ thử tình huống (Demo)** (*Giả lập bồn cạn*, *Làm khô đất (test AUTO)*, *Trời nóng khô (VPD cao)*, *Giả lập tắc ống*). Giáo viên, giám khảo và học sinh có thể tái hiện ngay các tình huống nguy hiểm ngay trong phòng thuyết trình mà không tác động tới phần cứng thật.

![Hình 6: Cảnh báo lỗi mất dòng chảy ERROR_NO_FLOW khi giả lập tắc ống và nút Xóa lỗi trên STM32](report_images/06_fault_simulation_alert.png)
*Hình 6: Khi kích hoạt `Giả lập tắc ống` ở chế độ Demo trong lúc Hàng B/C đang tưới tự động, lưu lượng nhánh Hàng B lập tức về `0.0 L/phút` và bật thông báo đỏ `ERROR_NO_FLOW` giải thích nguyên nhân kèm hai nút hành động tức thì: `Xem Nhật ký` và `Xóa lỗi trên STM32`.*

#### b) Quy trình Vận hành Từng bước
- **Quy trình A — Xử lý sự cố ngoài vườn thật (`Live`):**
  1. **Bước 1 — Đọc thông báo lỗi:** Quan sát hộp thoại cảnh báo đỏ xuất hiện ở góc màn hình (hoặc trong tab `Nhật ký & Cảnh báo`) để biết chính xác hàng nào gặp sự cố và mã lỗi là gì.
  2. **Bước 2 — Khắc phục nguyên nhân vật lý:** Thực hiện theo gợi ý trên màn hình (bơm đầy nước vào bồn nếu `tank_empty`; tháo rửa bầu lọc/đầu nhỏ giọt nếu `ERROR_NO_FLOW`; cắm lại đầu dò nếu quá giờ `max_time`).
  3. **Bước 3 — Giải phóng khóa an toàn:** Sau khi kiểm tra xong, bấm nút đỏ **`Xóa lỗi trên STM32`** (`clear_fault`) ngay trên thẻ cảnh báo để đưa máy trạng thái từ `FAULT_LOCKED` trở về `IDLE` sẵn sàng tưới tiếp.
- **Quy trình B — Trình diễn kiểm thử tình huống trước Ban giám khảo (`Demo`):**
  1. **Bước 1 — Chuyển sang chế độ Demo:** Tại Sidebar trái, bấm nút **`Demo`** (nhãn chuyển cam `MÔ PHỎNG (DEMO)`).
  2. **Bước 2 — Kích hoạt kịch bản thử nghiệm:** Trên thanh vàng `Công cụ thử tình huống (Demo)`, lần lượt bấm **`Làm khô đất (test AUTO)`**, **`Trời nóng khô (VPD cao)`**, **`Giả lập tắc ống`** hoặc **`Giả lập bồn cạn`** để quan sát phản ứng tức thì của các van, bơm và cảnh báo bảo vệ.
  3. **Bước 3 — Hoàn trả chế độ thật:** Bấm lại **`Live`** trên Sidebar để quay về giám sát dữ liệu thật từ trạm STM32.

---

### 4.8. Phân tích Tương quan Đa biến (`SensorChart`) & Xuất Báo cáo Khoa học CSV 2 Bước

#### a) Tư duy Thiết kế
- **Biểu đồ đa biến có đường ngưỡng ngữ cảnh:** Ở cuối màn hình `Giám sát & Điều khiển`, thành phần `SensorChart` vẽ đồng thời 4 đường cong độ ẩm đất (`B-1, B-3, C-1, C-3`), nhiệt độ, độ ẩm không khí và chỉ số $VPD$ đặt chồng lên các **đường tham chiếu nét đứt (`Low / High`)**. Người nghiên cứu dễ dàng nhận ra điểm đáy kích hoạt bơm và nhịp độ rút nước giữa các hàng.
- **Quy trình xuất dữ liệu CSV 2 bước có kiểm chứng (`/export_check` $\rightarrow$ `/export`):** Học sinh thường tốn thời gian tải nhầm các file CSV trống do chọn nhầm ngày. Hộp thoại `CsvExportModal` chia làm 2 bước tường minh: kiểm tra số bản ghi thật trong SQLite trước rồi mới tải xuống file chuẩn **UTF-8 BOM (`\uFEFF`)** giúp Microsoft Excel mở tiếng Việt có dấu hoàn hảo.

![Hình 5: Cửa sổ Xuất dữ liệu CSV 2 bước hiển thị kết quả xác thực 5.620 bản ghi dữ liệu thực tế](report_images/05_sensor_chart_and_csv_modal.png)
*Hình 5: Phía sau là biểu đồ tương quan đa biến (`SensorChart`); ở giữa là cửa sổ `Xuất dữ liệu CSV theo khoảng thời gian` hiển thị kết quả xác thực màu xanh `Tìm thấy 5620 bản ghi dữ liệu` từ SQLite trước khi bấm `Bước 2: Tải file CSV về máy (.csv)`.*

#### b) Quy trình Vận hành Từng bước
1. **Bước 1 — Xem nhanh đồ thị đa biến tại chỗ:** Cuộn xuống cuối màn hình `Giám sát & Điều khiển`, chọn thẻ chế độ hiển thị trên góc biểu đồ (*Độ ẩm đất %*, *Nhiệt độ & Độ ẩm KK*, *Nước tưới Hàng A–C*) để kiểm tra trực quan xu hướng ngày.
2. **Bước 2 — Mở hộp thoại xuất CSV:** Bấm nút **`Xuất dữ liệu CSV`** (ở góc thẻ So sánh lượng nước hoặc thẻ *Sao lưu Google Drive* trong tab Cài đặt).
3. **Bước 3 — Chọn trạm & khung thời gian nghiên cứu:** Chọn thiết bị cần lấy số liệu, sau đó bấm nút chọn nhanh **`Hôm nay`**, **`24 giờ qua`**, **`3 ngày qua`**, **`7 ngày qua`**, **`Toàn bộ`**, hoặc chọn thủ công ô **`Từ ngày & giờ`** – **`Đến ngày & giờ`**.
4. **Bước 4 — Xác thực số bản ghi trước khi tải:** Bấm nút **`Bước 1: Xác thực kiểm tra dữ liệu trong khoảng này`**. Đọc hộp thông báo xanh xác nhận số lượng dòng hợp lệ, bản ghi sớm nhất và muộn nhất (ví dụ: `5.620 dòng`).
5. **Bước 5 — Xuất file & phân tích Excel:** Bấm nút xanh **`Bước 2: Tải file CSV về máy (.csv)`**. Mở trực tiếp bằng Microsoft Excel hoặc Google Sheets để vẽ biểu đồ đối chứng cho báo cáo khoa học.

---

### 4.9. Minh bạch Hóa Đường truyền MQTT Raw Payload & Truy vết Trách nhiệm (`LogsTab`)

#### a) Tư duy Thiết kế
- **Truy vết trách nhiệm người vận hành (*Performer Audit Trail*, `api.py` & `mqtt.py`):** Khi nhiều thành viên dùng chung một hệ thống nghiên cứu, cần phân biệt rạch ròi giữa sự kiện mở van do thuật toán STM32 chạy tự động hay do tài khoản cụ thể nào điều khiển. Mọi lệnh từ Web HMI đều ghi `performer_id` từ JWT vào bảng `commands`; khi STM32 phản hồi về topic `/events`, Backend đối chiếu thời điểm lệnh gần nhất để gắn thẻ **`Người bật / Người tắt: [Tên tài khoản]`** hoặc **`Tự động (STM32 AUTO)`**.
- **Trình giám sát gói tin MQTT thô (`MqttMessageLog` — dành riêng cho `Admin`):** Hiển thị 50 gói tin gần nhất trên cả 3 nhánh `/data`, `/events`, `/status` cùng payload JSON nguyên bản, kích thước byte, cờ `QoS` và `retained`, bảo đảm tính minh bạch và khả năng tự chẩn đoán lỗi đường truyền.

![Hình 7: Tab Nhật ký & Cảnh báo hiển thị khung MQTT Raw Payload, Cảnh báo lỗi và Nhật ký truy vết người dùng](report_images/07_logs_events_audit.png)
*Hình 7: Giao diện tab `Nhật ký & Cảnh báo` (`LogsTab`): phía trên là trình giám sát 50 gói tin MQTT (Admin) và khung `Cảnh báo an toàn & Lỗi phần cứng`; bên dưới chia 2 cột gồm `Nhật ký sự kiện tưới` (có gắn thẻ `Người bật: Vận hành (User)` / `Admin Vận Hành`) và `Lịch sử lệnh điều khiển`.*

#### b) Quy trình Vận hành Từng bước
1. **Bước 1 — Mở tab Nhật ký:** Chọn mục **`Nhật ký & Cảnh báo`** ở thanh Sidebar bên trái.
2. **Bước 2 — Kiểm tra gói tin MQTT gốc (tài khoản Admin):** Ở khung trên cùng *Tin nhắn MQTT thiết bị gửi lên*, dùng menu thả xuống **`Tất cả topic`** để lọc riêng từng kênh `/data`, `/events`, `/status` và bấm mở chi tiết từng gói tin JSON để kiểm chứng giá trị cảm biến thô gửi từ module 4G EC600N.
3. **Bước 3 — Xử lý lỗi phần cứng tồn đọng:** Kiểm tra khung *Cảnh báo an toàn & Lỗi phần cứng*; nếu có sự cố đã khắc phục ngoài vườn, có thể bấm nút **`Gửi lệnh Xóa lỗi (clear_fault)`** ngay tại đầu khung này.
4. **Bước 4 — Đối chiếu nhật ký sự kiện & lệnh điều khiển:** Trong bảng *Nhật ký sự kiện tưới*, chọn bộ lọc **`Tất cả 3 hàng (A, B, C)`** hoặc từng hàng riêng lẻ để kiểm tra mốc giờ bật/tắt, lý do kích hoạt và đối chiếu danh tính người thực hiện ở cột **`Lịch sử lệnh điều khiển`** bên phải.

---

### 4.10. Quản trị Hệ thống, Đồng bộ 16 Tham số qua MQTT Retain, Sao lưu Google Drive & CSDL Chuẩn mở (`ConfigTab` & `/docs`)

#### a) Tư duy Thiết kế
- **Tổ chức mô-đun rõ ràng (`ConfigTab`, Chương #04 tr. 78–79) & Cờ `MQTT Retain` bất khả biến:** Tab **Cài đặt** gom trọn vẹn các thông số kỹ thuật vào 4 phân vùng rõ ràng:
  1. **Thông số kỹ thuật hạ tầng & đường truyền:** Hiển thị tức thì trạng thái kết nối WebSocket Backend, cường độ sóng 4G LTE (`-66 dBm`), thời gian gói tin gần nhất, máy chủ Broker `EMQX Cloud (TLS 8883)` và nút mở nhanh **Thư mục Google Drive**.
  2. **Bảng 16 tham số điều khiển 3 hàng A – B – C, phao từ & cảm biến lưu lượng:** Toàn bộ thay đổi sau khi bấm **`Lưu & Gửi thông số`** được Backend lưu vào SQLite `devices.config` và phát xuống topic `iot/devices/{id}/config` kèm cờ **`retain = true, QoS = 1`**. Nhờ cờ *Retain*, ngay cả khi trạm STM32 ngoài vườn đang mất điện lúc người dùng sửa thông số, vừa có điện trở lại mạch sẽ tự nhận ngay cấu hình mới nhất từ Broker.
  3. **Ma trận 12 đầu nhỏ giọt & Quản lý phân quyền RBAC 3 bậc:** Lưới 3×4 nhập nhanh lưu lượng từng chậu `A-1..C-4` theo chuẩn "Less is more" (»4.3) và bảng tạo mới/phân quyền/đổi mật khẩu/xóa tài khoản (`Admin`, `User`, `Guest` — băm `PBKDF2-SHA256`).
  4. **Hệ thống Sao lưu Tự động Google Drive (Apps Script v2.3 & SHA-256 Checksum):** Định kỳ **15 phút/lần**, Google Apps Script gọi `/drive-backup/changes` xác thực qua `X-Backup-Token`, kiểm tra mã băm **SHA-256** để chỉ tải lên những file CSV có thay đổi dữ liệu và tự phân tách thư mục trạm thật (**`Hệ thống tưới tự động ( Vườn )`** với hơn $28.000+$ bản ghi thực nghiệm) khỏi thư mục thử nghiệm (`Thiết bị test 01`). Toàn bộ kho dữ liệu sao lưu công khai tại:
     **[https://drive.google.com/drive/folders/16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ?usp=sharing](https://drive.google.com/drive/folders/16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ?usp=sharing)**

![Hình 8: Phần trên Tab Cài đặt với thông số hạ tầng 4G MQTTS, 16 tham số 3 hàng A-B-C và cài đặt phao/dòng chảy](report_images/08_config_devices_and_3rows.png)
*Hình 8: Phần trên tab `Cài đặt` (`ConfigTab`): Hiển thị hạ tầng kết nối (`WebSocket`, `4G -66 dBm`, `EMQX Cloud TLS 8883`, link Google Drive), khối chỉnh sửa 16 tham số cho 3 hàng A – B – C, cực tính phao bồn nước và độ trễ kiểm tra mất dòng `noFlowDelaySec`.*

![Hình 9: Phần dưới Tab Cài đặt gồm Ma trận 12 chậu, Bảng phân quyền RBAC và Khối Sao lưu Google Drive](report_images/09_config_12pots_rbac_drive.png)
*Hình 9: Phần dưới tab `Cài đặt`: Lưới hiệu chuẩn 12 đầu nhỏ giọt `A-1..C-4`, Bảng Quản lý tài khoản 3 bậc `Admin / User / Guest` và Khối `Sao lưu Google Drive` đang kích hoạt liên kết thẳng tới kho dữ liệu thực nghiệm cùng danh sách file CSV đã sao lưu tự động.*

- **Tài liệu hóa Chuẩn mở Cơ sở Dữ liệu & REST API (`/docs/table` & `/docs`):** Để ban giám khảo và các khóa học sinh kế cận dễ dàng kiểm chứng độc lập, máy chủ tự động cung cấp trang tra cứu lược đồ **8 bảng SQLite** (`users` dùng mật khẩu băm `PBKDF2-SHA256`, `devices`, `telemetry_logs`, `sensor_data`, `event_logs`, `alerts`, `commands`, `histories`) tại `/docs/table` và giao diện kiểm thử **OpenAPI Swagger UI** tại `/docs`.

![Hình 10: Lược đồ 8 bảng Cơ sở dữ liệu SQLite (/docs/table) và Tài liệu tương tác REST API Swagger (/docs)](report_images/10_backend_db_swagger.png)
*Hình 10: Tài liệu chuẩn mở phục vụ thẩm định kỹ thuật: Giao diện xem cấu trúc 8 bảng quan hệ SQLite (`/docs/table`, bên trái) và trang thử nghiệm API chuẩn OpenAPI 3.1 Swagger UI (`/docs`, bên phải).*

#### b) Quy trình Vận hành Từng bước
1. **Bước 1 — Giám sát hạ tầng & cập nhật 16 tham số điều khiển:** Mở tab **`Cài đặt`**, kiểm tra cường độ sóng 4G và tuổi gói tin trên khối hạ tầng. Nếu cần điều chỉnh ngưỡng bật/ngắt, thể tích tối đa, thời gian nghỉ thấm `1800s`, thông số bù $VPD$, cực tính phao hay `noFlowDelaySec`, sửa giá trị trong 3 khung Hàng A/B/C và bấm **`Lưu & Gửi thông số`** (có thể bấm **`Đồng bộ giờ DS3231`** hoặc **`Mặc định`** khi cần khôi phục chuẩn).
2. **Bước 2 — Hiệu chuẩn nhanh toàn bộ 12 chậu:** Nhập trực tiếp số liệu ống đong ($\text{L/h}$) vào 12 ô `A-1..C-4` ở bảng *Định mức lưu lượng đầu nhỏ giọt từng chậu* rồi lưu cấu hình để tính toán chính xác tổng lưu lượng hàng (`Tổng: 8 L/h`).
3. **Bước 3 — Quản trị phân quyền tài khoản (dành cho Admin):** Trong khung *Quản lý tài khoản (Admin / User / Guest)*, nhập tên đăng nhập, tên hiển thị, mật khẩu ($\ge 4$ ký tự), chọn bậc quyền và bấm **`+ Thêm tài khoản`**, hoặc thay đổi bậc quyền / xóa tài khoản không dùng tới.
4. **Bước 4 — Theo dõi & tải bản sao lưu Google Drive:** Ở khung *Sao lưu Google Drive* cuối trang, bấm **`Mở thư mục Drive`** để mở trực tiếp kho dữ liệu công khai trên đám mây, bấm **`Sao lưu dữ liệu hôm nay ngay`** để ép kích hoạt đồng bộ thủ công, hoặc bấm **`Tải về`** bên cạnh tên file `.csv` tự động theo ngày (như `tuoi_cay_stm32_hvnn_test_01_2026-11-16.csv`).
5. **Bước 5 — Tra cứu kỹ thuật Backend (nếu thẩm định mã nguồn):** Truy cập đường dẫn `/docs/table` để xem định nghĩa cột từng bảng SQLite và `/docs` để kiểm thử trực tiếp các điểm cuối REST API qua Swagger UI.

---

## CHƯƠNG 5: KẾT QUẢ KIỂM THỬ KỸ THUẬT & ĐÁNH GIÁ THỰC NGHIỆM ĐỐI CHỨNG

### 5.1. Kết quả Biên dịch Firmware & Hiệu năng Phần cứng Nhúng STM32F401
Firmware viết bằng ngôn ngữ C chuẩn công nghiệp (STM32Cube HAL + CMake/Ninja, trình biên dịch `arm-none-eabi-gcc`) đạt kết quả tối ưu về tài nguyên bộ nhớ và thời gian đáp ứng:

| Chỉ tiêu kỹ thuật đánh giá | Kết quả đo đạc thực tế | Ý nghĩa kỹ thuật |
| :--- | :---: | :--- |
| **Dung lượng bộ nhớ chương trình (Flash)** | `89,548 / 262,144 bytes` (**34.16%**) | Dư hơn 65% bộ nhớ Flash để mở rộng thêm thuật toán hoặc lưu đệm Offline. |
| **Dung lượng bộ nhớ dữ liệu (SRAM)** | `14,672 / 65,536 bytes` (**22.39%**) | Không cấp phát động (`malloc`), chống phân mảnh bộ nhớ khi chạy liên tục nhiều tháng. |
| **Chu kỳ quét máy trạng thái vật lý** | **$100\text{ ms}$** ($10\text{ Hz}$) | Phản ứng ngắt bơm khóa liên động tức thì trong vòng $< 0.1\text{ giây}$ khi đóng van hoặc cạn bồn. |
| **Độ trễ truyền lệnh Web HMI $\rightarrow$ MQTT $\rightarrow$ STM32** | **$80\text{ – }250\text{ ms}$** | Đáp ứng điều khiển thời gian thực qua sóng 4G LTE và WebSocket. |
| **Thời gian kết nối lại nóng (Hot-Reboot Recovery)** | **$< 3.0\text{ giây}$** | Tự động nhận diện PDP Context đang mở của EC600N và nối lại phiên MQTTS ngay lập tức. |
| **Số lượng bản ghi thực nghiệm đã đồng bộ Google Drive** | **$> 28.000\text{ bản ghi}$** | Đảm bảo độ tin cậy 100% qua kiểm chứng mã băm SHA-256, không mất mát dữ liệu. |

---

### 5.2. Đánh giá Đối chứng 3 Phương pháp Tưới trên 3 Hàng Cà chua (A – B – C)

Thông qua dữ liệu thu thập liên tục từ hệ thống trên 3 hàng cà chua đối chứng (mỗi hàng 4 chậu, định mức béc nhỏ giọt $2.0\text{ L/h/chậu}$, tổng lưu lượng nhánh $8.0\text{ L/h} \approx 0.133\text{ L/phút}$), hiệu quả của 3 phương pháp tưới được thể hiện rõ rệt qua bảng tổng hợp dưới đây:

| Tiêu chí so sánh | Hàng A (Hẹn giờ cố định RTC) | Hàng B (Độ ẩm đất vòng kín) | Hàng C (Độ ẩm đất + Vi khí hậu VPD) |
| :--- | :--- | :--- | :--- |
| **Nguyên lý quyết định tưới** | Tưới cứng nhắc 2 lần/ngày (06:00 & 17:00) bất kể thời tiết mưa hay nắng. | Chỉ mở van khi độ ẩm đất trung bình $\text{Avg}_B < 35\%$ và ngắt ở $55\%$ kèm nghỉ thấm $30\text{ phút}$. | Tự động nâng ngưỡng tưới lên $46\%$ và tăng $35\%$ lượng nước khi trời khô nóng ($VPD \ge 1.5\text{ kPa}$); giữ mức cơ sở khi trời mát. |
| **Phản ứng trong ngày mưa ẩm ($RH > 85\%,\ VPD < 0.5\text{ kPa}$)** | Vẫn tưới đủ định mức $\rightarrow$ **Dư thừa nước**, độ ẩm đất vượt $75\%$ gây nguy cơ ngạt rễ. | Đất còn ẩm nên **tự động không mở van** $\rightarrow$ Tiết kiệm 100% nước trong ngày mưa. | Đất còn ẩm và $VPD$ thấp nên **tự động không mở van** $\rightarrow$ Tiết kiệm 100% nước và giữ thông thoáng vùng rễ. |
| **Phản ứng trong ngày nắng gắt ($T > 34^\circ\text{C},\ VPD \ge 1.6\text{ kPa}$)** | Phải đợi đến 17:00 mới tưới $\rightarrow$ Cây bị héo tạm thời vào buổi trưa. | Đợi đất khô xuống $35\%$ mới bật tưới $\rightarrow$ Có độ trễ nhẹ so với tốc độ thoát hơi nước ở lá. | **Chủ động kích hoạt tưới sớm** ngay khi độ ẩm đất giảm xuống $46\%$ và cấp tăng cường nước làm mát bộ rễ. |
| **Biên độ dao động độ ẩm vùng rễ** | Dao động rất rộng ($28\% \leftrightarrow 80\%$) | Ổn định trong dải tối ưu ($35\% \leftrightarrow 58\%$) | **Ổn định cao nhất** và thích nghi linh hoạt theo cường độ thoát hơi nước của cây. |
| **Mức tiết kiệm nước trung bình so với Hàng A** | **Mốc đối chứng ($0\%$)** | **Tiết kiệm $22\% \text{ – } 35\%$ lượng nước** | **Tiết kiệm $18\% \text{ – } 28\%$ lượng nước** đồng thời tối ưu sinh khối và chống nứt quả. |

---

## CHƯƠNG 6: KẾT LUẬN, ĐIỂM MỚI SÁNG TẠO & HƯỚNG PHÁT TRIỂN

### 6.1. Các đóng góp và điểm mới sáng tạo của đề tài
1. **Kết hợp mô hình sinh lý thực vật (VPD) vào điều khiển nhúng tự động kèm đối chứng thực nghiệm:** Không dừng lại ở việc bật/tắt máy bơm theo một cảm biến độ ẩm đơn lẻ, đề tài thiết kế một hệ thống đối chứng 3 phương pháp (Hẹn giờ RTC – Độ ẩm đất – Độ ẩm đất kết hợp VPD) hoạt động song song trên cùng một điều kiện canh tác để lượng hóa chính xác tỷ lệ tiết kiệm nước.
2. **Giải pháp kỹ thuật phần cứng & xử lý tín hiệu sát thực tế đồng ruộng:**
   - Bộ lọc số 2 tầng (*Trimmed Mean 16 mẫu + EMA*) triệt tiêu nhiễu RF 4G.
   - Đồng hồ thời gian thực RTC nội dùng thạch anh LSE kèm cơ chế tự đồng bộ 3 lớp (*NITZ trạm BTS + NTP nguyên tử định kỳ 1 giờ + Howard Hinnant $O(1)$*).
   - Máy trạng thái có chu kỳ nghỉ thấm (*Soaking*) giải quyết triệt để độ trễ thấm nước trong đất.
   - Khóa liên động an toàn thủy lực (*Hydraulic Safety Interlock*) và mô hình hiệu chuẩn lưu lượng riêng cho từng đầu nhỏ giọt trên 12 chậu.
3. **Chuỗi phần mềm giám sát chuẩn công nghiệp & lưu trữ khoa học tin cậy:** Giao diện Web HMI chuẩn ISA-101 có cả chế độ *Live* và *Demo*, phân quyền 3 bậc RBAC, truy vết danh tính người thao tác và tự động đồng bộ dữ liệu CSV lên Google Drive mỗi 15 phút với kiểm chứng toàn vẹn SHA-256.

### 6.2. Hiệu quả kinh tế – giáo dục và khả năng nhân rộng
- **Về kinh tế & nông nghiệp:** Với chi phí linh kiện phần cứng chỉ khoảng $2.5\text{ – }3.2\text{ triệu đồng}$ cho một trạm điều khiển 4G hoàn chỉnh, hệ thống dễ dàng nhân rộng cho các nhà màng, vườn ươm, vườn cây ăn quả giá trị cao (cà chua, dưa lưới, dâu tây) ở những khu vực không có Wi-Fi.
- **Về giáo dục STEM ở trường THPT:** Hệ thống là một mô hình học cụ trực quan sinh động kết nối kiến thức Sinh học (thoát hơi nước, thế nước), Vật lý (điện dung, thủy lực, truyền thông vô tuyến), Toán học (hàm mũ, tích phân số, lọc thống kê) và Tin học (lập trình nhúng C, cơ sở dữ liệu, WebSocket, Điện toán đám mây).

### 6.3. Hướng phát triển tiếp theo của đề tài
1. **Tích hợp dự báo lượng mưa từ Open-Meteo vào thuật toán tự động tại biên:** Tự động hoãn chu kỳ tưới Hàng A/B/C trước $2\text{ giờ}$ nếu xác suất mưa dự báo vượt ngưỡng $80\%$ đối với vườn ngoài trời.
2. **Mở rộng châm phân dinh dưỡng tự động (Fertigation EC/pH):** Bổ sung van châm phân Venturi và cảm biến độ dẫn điện EC để điều chỉnh nồng độ dinh dưỡng theo từng giai đoạn sinh trưởng của cà chua (ra hoa, đậu quả, nuôi quả).
3. **Trang bị nguồn điện năng lượng mặt trời (Solar MPPT 12V LiFePO4):** Giúp trạm tưới hoạt động hoàn toàn độc lập cả về năng lượng lẫn truyền thông tại các vùng canh tác xa lưới điện.

---

## TÀI LIỆU THAM KHẢO (REFERENCES)

1. **Felix Kranert, Oliver Gerstheimer, Sebastian Frei (Siemens AG)**, *HMI Design Workbook — Seven steps to good HMI Design*, Siemens Standard / Industry Automation Division (`docs/HMI-Design-Workbook-EN.pdf`).
2. **International Society of Automation (ISA)**, *ANSI/ISA-101.01-2015: Human Machine Interfaces for Process Automation Systems*, 2015.
3. **R. G. Allen, L. S. Pereira, D. Raes, M. Smith**, *Crop Evapotranspiration — Guidelines for Computing Crop Water Requirements*, FAO Irrigation and Drainage Paper 56, Food and Agriculture Organization of the United Nations (FAO), Rome, 1998 (Phương trình Magnus–Tetens & Tính toán VPD trong nông nghiệp chính xác).
4. **STMicroelectronics**, *RM0368 Reference Manual: STM32F401xB/C and STM32F401xD/E Advanced ARM-based 32-bit MCUs* (Cấu trúc ADC 12-bit, DMA2 Controller, Hardware RTC LSE & Backup Domain).
5. **Quectel Wireless Solutions**, *EC600N-CN LTE Standard Module Specification & MQTT(S)/NTP Application Note* (`AT+QMT*`, `AT+QNTP`, `AT+CTZU` Commands).
6. **Howard Hinnant**, *chrono-Compatible Low-Level Date Algorithms*, C++ Standards Committee Paper (`civil_from_days` $O(1)$ Unix Epoch to Calendar Conversion).
