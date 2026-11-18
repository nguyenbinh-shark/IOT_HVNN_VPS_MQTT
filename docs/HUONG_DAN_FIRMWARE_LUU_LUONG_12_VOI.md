# STM32 nhận lưu lượng 12 vòi, lưu hiệu chuẩn và tính lượng nước theo thời gian

Ngày cập nhật: 17/11/2026. Đây là yêu cầu bàn giao cho người phụ trách firmware, bổ sung cho [hướng dẫn lịch tưới Hàng A](HUONG_DAN_SUA_FIRMWARE_STM32_LICH_TUOI_HANG_A.md).

**Đính chính theo chủ hệ thống: bản F407 là firmware sai, không dùng làm căn cứ.** Tài liệu dựa trên nguồn `firmware_stm32/` đang khai báo STM32F401CCU6 + EC600N; đối chiếu đúng project và bo thực tế khi áp dụng.

## 1. Cách tính đã thống nhất với chủ hệ thống

**Đo hiệu chuẩn từng vòi → nhập lưu lượng trên web → gửi STM32 → lưu trên thiết bị → tính lượng nước theo thời gian bơm/van hoạt động.**

Lưu lượng mỗi vòi có đơn vị **lít/giờ (L/h)**. STM32 phải dùng đúng thông số đã nhận, thay cho lưu lượng cố định 1,8 L/phút đang có trong nguồn F401 tham khảo. Phương pháp này không yêu cầu thêm cảm biến lưu lượng để tính thể tích.

Kết quả là **lượng nước ước tính theo hiệu chuẩn**, không phải phép đo thể tích liên tục. Nếu tắc vòi, tuột ống hoặc áp lực thay đổi thì lượng nước thật có thể khác; thời gian kích đầu ra bơm/van không tự chứng minh có nước chảy.

Lần cập nhật này chỉ sửa tài liệu. Chưa sửa/nạp firmware, chưa thay đổi cấu hình đang lưu trên VPS hoặc thiết bị.

## 2. Dữ liệu web đã có và cách gửi

Trong Cài đặt, mục **Định mức lưu lượng đầu nhỏ giọt từng chậu**, nhập giá trị hiệu chuẩn cho đủ 12 vòi rồi bấm **Lưu & Gửi thông số**. Chỉnh giá trị trên sơ đồ mới thay bản cấu hình trên giao diện; vẫn cần thao tác gửi để chuyển xuống thiết bị.

Web đã dùng khóa `potDripRateLph`. Backend hiện chuyển object cấu hình tới topic:

```text
iot/devices/{device_id}/config
```

Ví dụ phần hiệu chuẩn trong payload MQTT:

```json
{
  "potDripRateLph": {
    "A-1": 2.0, "A-2": 1.8, "A-3": 2.1, "A-4": 1.9,
    "B-1": 2.0, "B-2": 2.0, "B-3": 1.9, "B-4": 2.1,
    "C-1": 1.8, "C-2": 2.0, "C-3": 2.2, "C-4": 2.0
  }
}
```

Đây là đoạn minh họa. Gói thật còn có lịch A, ngưỡng B/C và các thông số khác; firmware không được làm mất chúng. MQTT nhận object trực tiếp, không bọc thêm `config`. Backend gửi retain nên thiết bị có thể nhận lại cùng dữ liệu khi kết nối lại.

| Khóa | Vị trí |
|---|---|
| `A-1` đến `A-4` | 4 vòi của hàng A, ứng với van hàng A. |
| `B-1` đến `B-4` | 4 vòi của hàng B, ứng với van hàng B. |
| `C-1` đến `C-4` | 4 vòi của hàng C, ứng với van hàng C. |

Phải đối chiếu mã vòi trên web với nhãn/ống thực tế. Các số ví dụ không phải kết quả hiệu chuẩn của trạm.

`flowCalPulsesPerL` là hệ số xung/lít của cách đo bằng cảm biến, **không phải** lưu lượng từng vòi. Đối với cách tính đã chọn, dùng `potDripRateLph`; không lấy `flowCalPulsesPerL`, mặc định 2 L/h hoặc hằng số 1,8 L/phút để thay dữ liệu hiệu chuẩn hợp lệ đã lưu.

## 3. Quy trình hiệu chuẩn từng vòi

1. Cho hệ thống chạy với áp lực và tổ hợp van gần với điều kiện tưới thường dùng; chờ dòng ổn định.
2. Hứng nước ở từng vòi trong một khoảng thời gian đã đo, ghi thể tích và thời gian. Không tính thời gian chờ ổn định vào khoảng hứng đo.
3. Tính lưu lượng:

```text
q_L_h = thể_tích_L × 3600 / thời_gian_giây
```

Ví dụ hứng được 100 mL trong 180 giây: `q = 0,100 × 3600 / 180 = 2,0 L/h`.

4. Đo lặp lại để kiểm tra độ ổn định, nhập giá trị đại diện cho đúng mã vòi.
5. Gửi cấu hình, đối chiếu log xác nhận STM32 đã áp dụng đủ 12 giá trị. Tắt/mở lại thiết bị khi ngắt mạng để kiểm tra hiệu chuẩn vẫn được giữ.

Nếu thay vòi, áp lực hoặc tổ hợp van làm lưu lượng thay đổi đáng kể, cần hiệu chuẩn lại. Không tự suy ra hệ số hiệu chỉnh khi chưa có số đo.

## 4. Firmware phải nhận, kiểm tra và lưu gì

### 4.1. Cấu trúc dữ liệu và kiểm tra

Có thể dùng mảng nội bộ `potRateLph[3][4]`, ánh xạ theo bảng mã ở trên. Tên mảng nội bộ không làm thay đổi khóa MQTT `potDripRateLph`.

- Parse object vào vùng tạm, kiểm tra đủ 12 mã khi nhận bộ hiệu chuẩn mới.
- Giá trị phải là số hữu hạn, dương. Giao diện hiện đặt giới hạn nhập 0,1–20 L/h; thống nhất miền này trong firmware. Nếu vòi thật nằm ngoài miền, cần đổi giới hạn ở các phía trước khi sử dụng.
- Từ chối giá trị âm, 0, chuỗi, `null`, thiếu mã hoặc vượt miền; giữ nguyên bộ hiệu chuẩn trước đó và báo rõ lý do. Không âm thầm điền 2 L/h vào vòi bị thiếu.
- Nếu bản cập nhật không có khóa `potDripRateLph`, giữ bộ hiệu chuẩn đang có; không xóa chỉ vì nhận cập nhật lịch riêng.
- Rà soát toàn tuyến nhận MQTT. Nguồn F401 tham khảo có `json_buf[512]` ở `Core/Src/main.c`: gói đầy đủ có thể bị bỏ qua trước khi đến parser. Xử lý theo mục bộ đệm của hướng dẫn lịch A.

Lựa chọn miền 0,1–20 là hợp đồng bàn giao theo giao diện hiện có; thuộc tính `min/max` trên input không thay thế kiểm tra ở firmware.

### 4.2. Lưu bền vững trên STM32

Lưu đủ 12 giá trị, phiên bản định dạng và thông tin kiểm tra toàn vẹn vào vùng cấu hình Flash/EEPROM mà project thực tế đang dùng. Khi ghi, cần cơ chế phục hồi bản hợp lệ trước đó nếu mất nguồn giữa chừng; cách bố trí cụ thể do người phụ trách đúng bo lựa chọn.

Sau khi khởi động: đọc, kiểm tra và dùng lại bộ hiệu chuẩn, kể cả khi chưa kết nối MQTT. Không ghi Flash lại nếu nhận retain có cùng dữ liệu; không ghi hiệu chuẩn theo mỗi vòng tính lượng nước.

Nếu chưa có bộ hiệu chuẩn hợp lệ, báo trạng thái **chưa hiệu chuẩn**, không trình bày mặc định 2 L/h như dữ liệu đã đo. Nếu cần giữ chế độ tưới theo thời lượng để vận hành, vẫn phải phân biệt số lít chưa có cơ sở; không cho dừng theo thể tích ước tính khi chưa có hiệu chuẩn hợp lệ của hàng.

### 4.3. Đổi hiệu chuẩn khi đang tưới

Chốt lượng nước tới thời điểm áp dụng bằng lưu lượng cũ. Phần thời gian sau thời điểm đó dùng lưu lượng mới. Không lấy lưu lượng mới nhân lại toàn bộ thời gian đã tưới trong ngày và không reset bộ đếm khi chỉ đổi hiệu chuẩn.

## 5. Công thức tính trên STM32

Với mỗi khoảng thời gian bơm và van hàng đang được kích hoạt:

```text
dt_s = số_mili_giây_đã_trôi / 1000
dV_vòi_L = q_vòi_L_h × dt_s / 3600
dV_hàng_L = tổng dV của 4 vòi thuộc hàng đó
```

Nếu 4 vòi đều 2 L/h, tổng hàng là 8 L/h:

| Thời gian hoạt động | Mỗi vòi | Cả hàng |
|---|---:|---:|
| 5 giây | 0,002778 L | 0,011111 L |
| 60 giây | 0,033333 L | 0,133333 L |
| 10 phút | 0,333333 L | 1,333333 L |

Đây là ví dụ tính toán, không phải số đo trạm. Lưu lượng hàng khi hoạt động: `flow_lpm = tổng q của 4 vòi / 60`. Ví dụ 8 L/h tương đương khoảng 0,133333 L/phút, không phải 1,8 L/phút.

### 5.1. Cộng theo thời gian và trạng thái đầu ra

- Áp dụng cùng cách tính cho tưới AUTO và THỦ CÔNG.
- Chỉ tích lũy thời gian hàng khi bơm đang bật và van hàng đó đang mở; khi tắt bơm/đóng van/E-STOP thì ngừng tích lũy tương ứng. Bồn cạn hoặc lỗi phải được xử lý bởi khối điều khiển đầu ra đang có.
- Dùng khoảng thời gian thật từ bộ đếm thời gian đơn điệu của MCU, không giả định vòng lặp luôn đúng 1 giây. Xử lý phép trừ bộ đếm theo kiểu không dấu và kiểm tra khi bộ đếm tràn.
- Tại mỗi lần thay trạng thái bơm/van, chốt tích lũy của trạng thái cũ tới đúng thời điểm chuyển, rồi mới cập nhật trạng thái. Không lấy trạng thái mới áp cho cả khoảng thời gian trước đó.
- Trong mỗi lần cộng, dùng một bộ hiệu chuẩn nhất quán; tránh callback MQTT thay một nửa mảng khi vòng tính đang đọc.
- Giữ phần lẻ trong bộ tích lũy; **không làm tròn về 0,01 L ở mỗi vòng lặp**. Chỉ làm tròn khi hiển thị/đóng gói dữ liệu. Ví dụ đợt 5 giây chỉ khoảng 0,011111 L/hàng, nên làm tròn quá sớm sẽ gây sai số lớn.

### 5.2. Tách lượng nước mỗi đợt và lượng nước trong ngày

| Bộ đếm nội bộ | Mục đích |
|---|---|
| `cycle_l` | Lượng nước ước tính của đợt đang chạy; dùng cho điều kiện dừng theo `targetL`. |
| `daily_l` | Lượng nước ước tính đã tưới trong ngày UTC+7; gửi về web. |
| Theo từng vòi | Có thể tích lũy nội bộ để đối chiếu hiệu chuẩn; không bắt buộc thêm trường telemetry mới trong thay đổi này. |

Khi bắt đầu đợt, đặt `cycle_l = 0`. Mỗi khoảng hoạt động cộng cùng lượng ước tính vào `cycle_l` và `daily_l`. Khi đổi ngày, chỉ chốt/reset phần ngày, không làm đợt đang tưới mất bộ đếm hoặc ngắt sai mục tiêu.

Không dùng hiệu `daily_l hiện tại − daily_l lúc bắt đầu` để tính thể tích đợt nếu `daily_l` có thể reset lúc nửa đêm hoặc khi nhận lệnh `reset_water`. Khi reset nước, phải thống nhất bộ đếm được reset; bộ đếm dùng để dừng đợt đang chạy không được vô tình mất giá trị.

Đổi ngày theo RTC giờ Việt Nam; nếu một khoảng tính vắt qua 00:00 thì phân bổ đúng phần trước/sau vào từng ngày. Khi RTC chưa hợp lệ hoặc bị đồng bộ lại, không tạo ngày mới giả hoặc cộng thời gian sai từ bước nhảy đồng hồ. Phần tính thời lượng vẫn dùng bộ đếm đơn điệu.

Khởi động mới không gán sẵn lượng nước minh họa 1,20 / 0,95 / 1,10 L. Đọc lại bộ đếm cùng ngày đã lưu nếu project có cơ chế lưu hợp lệ; nếu không phục hồi được, bắt đầu 0 và ghi nhận việc reset để không diễn giải nhầm là một ngày đầy đủ. Thiết kế lưu bộ đếm phải cân đối khả năng mất một đoạn dữ liệu và số lần ghi Flash; tách khỏi việc lưu hiệu chuẩn.

## 6. Dữ liệu gửi về web

Giữ cấu trúc telemetry hàng hiện có:

```json
{
  "rows": [
    {"id": 1, "valve": true, "daily_l": 1.333333, "flow_lpm": 0.133333, "mode": "auto"},
    {"id": 2, "valve": false, "daily_l": 0.0, "flow_lpm": 0.0, "mode": "idle"},
    {"id": 3, "valve": false, "daily_l": 0.0, "flow_lpm": 0.0, "mode": "idle"}
  ]
}
```

Đây là phần `rows` minh họa, cần giữ các trường telemetry còn lại của giao thức. `daily_l` tính bằng lít; `flow_lpm` bằng lít/phút. Trường lưu lượng là giá trị ước tính theo hiệu chuẩn khi đang kích bơm/van, không phải lưu lượng đo tức thời.

STM32 là nơi tích lũy và gửi số lít. Web Live không tự cộng thêm một lần nữa từ thời gian trình duyệt. Sau khi firmware hoàn tất, cần cập nhật lời giải thích trên giao diện để ghi rõ **ước tính theo lưu lượng đã hiệu chuẩn**. Giao diện hiện chưa được đổi nhãn trong lượt lập tài liệu.

Nếu dùng điều kiện dừng theo thể tích, `targetL` cũng là mục tiêu **thể tích ước tính** theo cách tính này. Các lỗi tắc vòi/không có dòng chảy không thể được xác nhận chỉ bằng phép nhân lưu lượng hiệu chuẩn với thời gian; không tạo xác nhận đo lưu lượng hay báo mất xung nếu trạm không có cảm biến tương ứng.

## 7. Các ca kiểm tra bắt buộc cho người sửa

| Thử nghiệm | Kết quả cần có |
|---|---|
| Nhận đủ 12 giá trị khác nhau | Ánh xạ đúng từng mã, tổng đúng từng hàng. |
| Gửi đầy đủ cấu hình web với 24 lịch | Gói không bị cắt; cả lịch và lưu lượng đều được áp dụng. |
| Mất mạng, tắt/mở lại thiết bị | Bộ hiệu chuẩn hợp lệ vẫn được đọc lại. |
| Nhận lại cùng cấu hình retain | Không reset số lít, không ghi Flash liên tục, không tự mở van. |
| 4 vòi 2 L/h, bật bơm/van 60 giây | Hàng tương ứng khoảng 0,133333 L; mỗi vòi khoảng 0,033333 L. |
| Bơm bật nhưng van hàng đóng; van mở nhưng bơm tắt | Hàng đó không tăng số lít. |
| Hai hàng cùng mở | Mỗi hàng dùng tổng lưu lượng của chính nó; kiểm tra điều kiện áp lực hiệu chuẩn. |
| AUTO/THỦ CÔNG | Cùng công thức, không nhánh nào còn cộng hằng số 1,8 L/phút. |
| Nhiều khoảng thời gian nhỏ cộng thành 60 giây | Kết quả tương đương một khoảng 60 giây, không mất phần lẻ. |
| Đổi hiệu chuẩn giữa đợt | Phần trước dùng hệ số cũ, phần sau dùng hệ số mới. |
| Mốc 00:00 khi đang tưới | `daily_l` thuộc đúng ngày; `cycle_l` vẫn liên tục để dừng đợt. |
| `reset_water` khi đang tưới | Không làm mục tiêu thể tích của đợt mất cơ sở tính. |
| Thiếu mã, sai kiểu, âm/0/vượt miền | Từ chối bộ mới, giữ bộ hợp lệ cũ và log lý do. |
| Hứng đo đối chứng sau hiệu chuẩn | So sánh lít ước tính với lượng hứng thật; ghi sai số và điều kiện chạy. |

Các ca kiểm thử controller đã có trong repo phục vụ lịch A, chưa xác nhận chức năng nhận/lưu/tính theo 12 vòi này. Người sửa cần bổ sung kiểm thử cho project thực tế và báo riêng kết quả trên máy, trên bo và phép hứng đo thật.

## 8. Các phần còn phải làm trong firmware thực tế

1. Parser `potDripRateLph`, kiểm tra và vùng lưu hiệu chuẩn.
2. Kiểm tra bộ đệm toàn tuyến MQTT cho cấu hình đầy đủ.
3. Thay mọi nơi dùng lưu lượng giả định bằng tổng lưu lượng vòi đã lưu.
4. Tích lũy theo thời gian hoạt động, giữ phần lẻ, tách bộ đếm đợt/ngày và xử lý reset.
5. Gửi telemetry theo hợp đồng hiện có và log xác nhận hiệu chuẩn đã áp dụng.
6. Build đúng MCU, kiểm thử các ca trên, bàn giao nguồn và BIN/ELF cùng phiên bản.

