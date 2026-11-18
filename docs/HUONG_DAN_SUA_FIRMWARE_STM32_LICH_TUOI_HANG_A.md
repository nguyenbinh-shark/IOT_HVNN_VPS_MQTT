# Hướng dẫn sửa firmware STM32: số lần tưới và giờ tưới Hàng A

Ngày lập: 17/11/2026. Tài liệu bàn giao cho người phụ trách firmware; không phải bản firmware để nạp.

**Bổ sung theo yêu cầu đã chốt:** STM32 nhận lưu lượng hiệu chuẩn của 12 vòi qua `potDripRateLph`, lưu trên thiết bị và tính lượng nước theo thời gian bơm/van hoạt động. Đọc cùng [hướng dẫn lưu lượng 12 vòi](HUONG_DAN_FIRMWARE_LUU_LUONG_12_VOI.md); không dùng hằng số 1,8 L/phút để tính số lít. Phương pháp được chọn là ước tính theo hiệu chuẩn, không yêu cầu bổ sung cảm biến lưu lượng để tính thể tích.

## 1. Yêu cầu cần thực hiện

Web hiện cho chọn **1–24 lần tưới/ngày**, mỗi lần có giờ riêng. Firmware cần nhận đủ danh sách, chạy lặp hằng ngày theo đồng hồ thời gian thực (RTC) của thiết bị và dùng chung tiêu chí dừng cho các lần tưới Hàng A.

Ví dụ: chọn 4 lần, đặt 06:00, 10:30, 14:00, 17:00. Mỗi lần mở van trong 5 giây khi chọn chế độ thời lượng. Đây là ví dụ kiểm thử, không phải thông số khuyến nghị cho cây trồng.

Web và backend đã được triển khai trong công việc trước. Việc web báo đã gửi MQTT **không xác nhận** bo đã nhận cấu hình hoặc đã tưới thật. Trong lần lập tài liệu này chỉ bổ sung hướng dẫn, không sửa nguồn firmware hay nạp bo.

## 2. Chọn đúng project trước khi sửa

**Đính chính theo chủ hệ thống: bản F407 là firmware sai, không dùng làm căn cứ cho công việc này.** Hướng dẫn dưới đây dựa trên nguồn `firmware_stm32/` đang khai báo STM32F401CCU6 + EC600N, không dựa trên bản F407.

| Tài nguyên đang có | Cách sử dụng |
|---|---|
| `firmware_stm32/` | Nguồn tham khảo khai báo STM32F401CCU6 + EC600N. Phần danh sách 1–24 lịch đã được bổ sung trong công việc trước; dùng để đối chiếu thuật toán. |
| Project firmware thực tế của người phụ trách | Đây phải là nơi áp dụng thay đổi và build cho đúng bo, modem, RTC, chân van/bơm đang sử dụng. |

Người sửa cần ghi lại: mã MCU/bo, tên project, phiên bản hoặc commit nguồn, modem, loại RTC, Device ID và cách nạp đang dùng; đối chiếu nguồn `firmware_stm32/` với bo thực tế trước khi build/nạp. Khai báo MCU trong nguồn chưa phải xác nhận chip đang lắp trên trạm.

## 3. Giao thức cấu hình từ web xuống thiết bị

Thiết bị subscribe đúng topic:

```text
iot/devices/{device_id}/config
```

`{device_id}` phải trùng thiết bị đang chọn trên web. Backend publish QoS 1, **retain=true**: thiết bị có thể nhận lại cấu hình sau khi kết nối lại. Giữ nguyên thông tin kết nối hiện có; tài liệu này không chứa mật khẩu hay khóa.

Payload MQTT là object trực tiếp, không bọc thêm khóa `config`. Ví dụ riêng các trường liên quan đến Hàng A:

```json
{
  "scheduleHour": [6, 10, 14, 17],
  "scheduleMinute": [0, 30, 0, 0],
  "row1Mode": "duration",
  "row1DurationSec": 5,
  "targetL": [2.0, 2.0, 2.0],
  "maxSeconds": [900, 900, 900]
}
```

Đây là đoạn minh họa, không phải toàn bộ cấu hình web gửi. Payload thực tế còn có ngưỡng B/C, hiệu chuẩn cảm biến, lưu lượng 12 chậu và các trường khác. Giữ nguyên các trường không thuộc thay đổi này.

| Trường | Quy ước |
|---|---|
| `scheduleHour` | Mảng số nguyên từ 0 đến 23. |
| `scheduleMinute` | Mảng số nguyên từ 0 đến 59, cùng độ dài với `scheduleHour`. |
| Số lần tưới/ngày | Bằng độ dài hai mảng, từ 1 đến 24. **Web không gửi trường `scheduleCount` riêng.** |
| Phần tử thứ `i` | Giờ `scheduleHour[i]:scheduleMinute[i]` của lần thứ `i+1`. Không được trùng cặp giờ/phút. Không bắt buộc mảng đã sắp xếp theo thời gian. |
| `row1Mode` | `duration`: dừng theo số giây; `volume`: dừng theo thể tích mỗi đợt. |
| `row1DurationSec` | Thời lượng mỗi lần khi chọn `duration`. |
| `targetL[0]` | Mục tiêu thể tích mỗi lần của A khi chọn `volume`; phần tử 1/2 là B/C. |
| `maxSeconds[0]` | Giới hạn mở van tối đa của A, áp dụng theo logic bảo vệ đang dùng. |

Cấu hình cũ `[6,17]` / `[0,0]` vẫn phải hoạt động. Khi nhận một lịch `[6]` / `[0]`, số lần hoạt động phải giảm xuống **1**, không giữ lịch 17:00 cũ trong bộ nhớ.

## 4. Những nơi cần sửa trong project firmware

Các đường dẫn sau thuộc nguồn `firmware_stm32/` **khai báo F401**, là cơ sở mã nguồn của hướng dẫn này.

| Vị trí tham khảo | Nội dung cần kiểm tra/chuyển sang project thực tế |
|---|---|
| `Core/Inc/irrigation_ctrl.h` | Khai báo giới hạn 24, bộ đếm nội bộ và hai mảng giờ/phút. |
| `Core/Src/irrigation_ctrl.c` — `s_config` | Mặc định 2 lịch: 06:00 và 17:00. |
| `Core/Src/irrigation_ctrl.c` — `irrigation_handle_config()` | Parse đủ mảng, kiểm tra rồi mới áp dụng. |
| `Core/Src/irrigation_ctrl.c` — `irrigation_step_physics()` | Duyệt mọi lịch đang hoạt động, chống kích lặp trong cùng phút, phân biệt ngày. |
| `Core/Src/main.c` — `on_mqtt_message_received()` | Nhận đủ gói cấu hình và xử lý kết quả thành công/thất bại. |
| Driver MQTT và bộ nhớ cấu hình của project thực tế | Độ dài gói, nhận lại retain, lưu/đọc cấu hình khi khởi động. |

### 4.1. Mở rộng cấu trúc cấu hình

Đổi hai mảng cố định 2 phần tử thành mảng tối đa 24 phần tử. Ví dụ cấu trúc phần lịch:

```c
#define IRRIGATION_MAX_SCHEDULES 24

uint8_t scheduleCount;  /* Nội bộ: lấy từ độ dài mảng JSON */
uint8_t scheduleHour[IRRIGATION_MAX_SCHEDULES];
uint8_t scheduleMinute[IRRIGATION_MAX_SCHEDULES];
```

Giá trị mặc định: `scheduleCount = 2`, giờ `{6, 17}`, phút `{0, 0}`. Chỉ duyệt đến `scheduleCount`, không duyệt cả 24 phần tử: phần chưa dùng thường bằng 0, nếu duyệt hết có thể tạo nhầm lịch 00:00.

### 4.2. Kiểm tra cấu hình trước khi thay lịch đang chạy

1. Đọc hai mảng vào biến tạm và đếm số phần tử thực tế. Không ép về `uint8_t` trước khi kiểm tra miền giá trị: 256 có thể biến thành 0 khi ép kiểu.
2. Yêu cầu hai mảng có cùng số phần tử, trong khoảng 1–24. Không âm, không số lẻ, chuỗi, boolean hoặc giá trị ngoài miền giờ/phút.
3. Từ chối các cặp giờ/phút bị trùng và mảng vượt 24 phần tử; không âm thầm cắt bớt.
4. Chỉ khi hợp lệ mới thay đồng thời hai mảng và cập nhật `scheduleCount`. Nếu sai, giữ nguyên cấu hình trước đó, ghi log lý do.
5. Nếu chỉ xuất hiện một trong hai khóa lịch, từ chối. Nếu cả hai khóa đều vắng trong một bản cập nhật từng phần, giữ lịch cũ; đối chiếu chính sách cập nhật toàn bộ của project thực tế.

Nguồn tham khảo đã có `json_parse_schedule_array()` và khối kiểm tra trong `irrigation_handle_config()`. Người sửa có thể dùng thư viện JSON sẵn có của project thay vì sao chép parser này. Nếu callback MQTT và vòng điều khiển chạy ở các ngữ cảnh khác nhau, cần trao đổi cấu hình qua hàng đợi hoặc vùng bảo vệ để vòng điều khiển không đọc nửa cấu hình cũ, nửa cấu hình mới.

### 4.3. Sửa bộ đệm nhận MQTT — điểm cần xử lý thêm

**Trong nguồn F401 tham khảo hiện tại**, `on_mqtt_message_received()` ở `Core/Src/main.c` có:

```c
char json_buf[512] = {0};
if (len < sizeof(json_buf)) {
    memcpy(json_buf, payload, len);
    json_buf[len] = '\0';
} else {
    return;
}
```

Gói từ **512 byte trở lên sẽ bị bỏ qua trước khi đến hàm xử lý cấu hình**. Vì web gửi toàn bộ cấu hình, không chỉ hai mảng lịch, không được nghiệm thu bằng một JSON ngắn tự viết rồi cho rằng web sẽ hoạt động.

Người sửa cần:

- Đo độ dài payload đầy đủ khi chọn 24 lịch, dùng cả dữ liệu hiệu chuẩn/lưu lượng đang có trên web.
- Cấp đủ bộ đệm cho payload và ký tự kết thúc chuỗi; có thể dự trù bộ đệm ứng dụng 2 KiB nếu phù hợp RAM/stack của project, nhưng phải kiểm tra bằng kích thước gói thực tế.
- Rà soát cả đường nhận: DMA/ring buffer → ghép dòng phản hồi modem → trích payload MQTT → bộ đệm ứng dụng → parser JSON. Bộ đệm dòng modem còn chứa topic và phần bao phản hồi; tăng mỗi `json_buf` chưa bảo đảm toàn tuyến đủ chỗ.
- Từ chối gói quá dài với log rõ độ dài/giới hạn, không parse gói bị cắt. Không giữ con trỏ payload sau callback nếu vùng dữ liệu đó sẽ bị driver ghi đè.
- Kiểm tra giá trị trả về của hàm áp dụng cấu hình; chỉ ghi log “đã áp dụng” khi thành công. Không báo thành công chỉ vì callback đã được gọi.

Phần sửa bộ đệm này **chưa được thực hiện trong lượt lập tài liệu**. Các kiểm thử controller trước đó gọi trực tiếp `irrigation_handle_config()`, không kiểm chứng toàn tuyến nhận MQTT.

### 4.4. Duyệt lịch theo RTC và chống tưới lặp

Thay điều kiện chỉ so sánh lịch số 0/1 bằng vòng lặp:

```c
bool slot_match = false;
for (uint8_t i = 0; i < cfg.scheduleCount; ++i) {
    if (rtc_hour == cfg.scheduleHour[i] &&
        rtc_minute == cfg.scheduleMinute[i]) {
        slot_match = true;
        break;
    }
}
```

Đây chỉ là đoạn so khớp; vẫn cần khối kiểm tra chế độ và điều kiện mở van của project.

- Dùng giờ Việt Nam UTC+7 trong RTC, thống nhất với các giờ nhập trên web. Đồng hồ của trình duyệt không thay thế RTC.
- Chỉ xét khởi động tưới khi AUTO, RTC hợp lệ, bồn đủ nước và các điều kiện bảo vệ hiện có cho phép.
- Khi một mốc đã được xử lý, lưu **ngày + giờ + phút** để không kích lặp trong các vòng lặp còn lại của cùng phút. Chỉ lưu giờ/phút sẽ làm lịch một lần/ngày không chạy lại vào ngày hôm sau.
- Nếu A đang mở hoặc khóa lỗi khi tới giờ: theo hành vi nguồn tham khảo, bỏ qua mốc đó, không tạo hàng đợi tưới bù.
- Nhận cấu hình/retain không được tự gọi mở van hay bật bơm trong callback. Việc xét lịch thuộc vòng điều khiển AUTO.
- Không xóa dấu mốc đã xử lý mỗi lần nhận lại cùng cấu hình; một đợt tưới ngắn không được lặp lại vì nhận gói retain trong cùng phút.

Dấu chống lặp trong RAM của nguồn tham khảo không phải cơ chế chống lặp bền vững sau reset hoặc khi RTC bị chỉnh lùi. Người sửa phải thống nhất và kiểm thử hành vi khởi động lại/đồng bộ lại giờ, nhất là nếu bo khởi động đúng phút tưới. Không mặc định phát lại toàn bộ các mốc đã lỡ khi mất nguồn.

### 4.5. Dừng tưới và lưu cấu hình

Giữ lựa chọn dừng của A: theo thời lượng hoặc thể tích **ước tính từ đầu mỗi đợt**, kèm giới hạn thời gian tối đa. Thể tích phải tính từ lưu lượng 4 vòi đã hiệu chuẩn và thời gian hoạt động, theo tài liệu bổ sung. Dùng bộ đếm đợt riêng để reset nước/đổi ngày không làm sai điều kiện dừng. Giữ các bảo vệ bồn cạn, E-STOP, khóa lỗi và liên động bơm/van của project. Thay lịch không được làm mất bộ đếm đang theo dõi đợt tưới hoặc tạo đợt tưới chồng.

Nếu project lưu cấu hình vào Flash/EEPROM, cần lưu cả số lịch và hai mảng. Kiểm tra lại phiên bản cấu trúc lưu trữ vì kích thước đã đổi; chuyển cấu hình cũ hai lịch sang hai lịch tương ứng. Tránh ghi Flash lại chỉ vì nhận lại cùng gói retain. Nguồn tham khảo được rà soát chưa cung cấp bằng chứng phần lịch mới được lưu bền vững; người sửa phải xác nhận bằng thử tắt/mở nguồn khi ngắt mạng.

## 5. Trình tự kiểm tra sau khi sửa

Trước thử đầu ra, xác nhận đúng bo/firmware và người giám sát tại thiết bị; thử log hoặc tải thử phù hợp trước khi đưa bơm/van thật vào vận hành.

| Ca kiểm tra | Kết quả cần có |
|---|---|
| Cấu hình cũ 2 giờ | Nhận và chạy đủ 2 mốc, không cần đổi định dạng MQTT. |
| 1 lần/ngày | Chỉ có một mốc; ngày hôm sau vẫn chạy được cùng giờ. |
| 4 lần/ngày | Nhận đủ 4 cặp, thực hiện đúng từng giờ trong AUTO. |
| 24 lần/ngày | Nhận đủ payload thật từ web, mốc cuối hoạt động. Không bị cắt gói. |
| Giảm từ 4 xuống 1 | Ba mốc bị bỏ không còn kích hoạt. |
| Mảng không sắp xếp theo giờ | Mọi mốc hợp lệ vẫn được xét. |
| Có/không có 00:00 | Chỉ tưới 00:00 khi người dùng thực sự đặt mốc đó. |
| Thời lượng ngắn trong cùng phút | Kết thúc rồi không tự mở lại liên tục. |
| Nhận lặp cùng config/reconnect | Không sinh thêm đợt tưới ngoài quy tắc lịch. |
| Giờ 24, phút 60, trùng giờ, lệch độ dài, 0 hoặc 25 phần tử | Từ chối, giữ lịch trước đó; log rõ nguyên nhân. |
| Gói vượt bộ đệm | Từ chối rõ ràng; không áp dụng phần đầu gói. |
| Manual/bồn cạn/khóa lỗi | Không tự mở A trái điều kiện bảo vệ. |
| A còn mở khi tới mốc khác | Theo chính sách đã nêu: bỏ qua mốc mới. |
| Dừng theo giây/thể tích/giới hạn tối đa | Mỗi đợt kết thúc đúng tiêu chí; bơm/van về trạng thái phù hợp. |
| Chuyển ngày/tháng, đặt lại RTC, reset | Không mất lịch hoặc tưới lặp ngoài chính sách đã thống nhất. |
| Khởi động lại khi ngắt MQTT | Đọc lại lịch đã lưu nếu yêu cầu vận hành độc lập khi mất mạng. |

Với từng ca, ghi riêng: gói đã nhận, cấu hình đã áp dụng, điều kiện RTC/AUTO, lệnh đầu ra, telemetry/sự kiện và quan sát dòng nước thật nếu có. Log hoặc `auto_start` không tự chứng minh đã có nước chảy.

## 6. Các kiểm thử sẵn có để tham khảo

Từ thư mục gốc repo, kiểm thử controller C trên máy với GPIO/modem/RTC giả lập:

```powershell
rtk python -X utf8 firmware_stm32/tests/run_host_tests.py
```

Cần GCC cho máy tính và Python. Kiểm thử này đã có các ca danh sách 1–24, dữ liệu sai, giảm số lịch, lặp ngày mới và điều kiện AUTO/bồn nước. Nó **không chạy trên bo, không đi qua callback MQTT thật, không kiểm tra lưu Flash và không thay thế build/link firmware cho đúng bo thực tế**.

Các kiểm thử phía web/API, khi cần đối chiếu:

```powershell
rtk npm --prefix web-hmi run test:schedule
```

Trong thư mục `backend`:

```powershell
rtk .venv/Scripts/python.exe -X utf8 -m unittest test_row_a_schedule
```

Đây là lệnh trong môi trường phát triển hiện có. Người nhận dùng công cụ build của đúng project firmware và xác nhận đầy đủ compile/link trước khi tạo BIN/ELF.

## 7. Người phụ trách firmware cần bàn giao lại

1. Mã nguồn/commit hoặc bản diff đã áp dụng, ghi rõ MCU/bo và cách build.
2. BIN/ELF tạo từ đúng project, kèm phiên bản và SHA-256.
3. Log nhận **payload đầy đủ từ web** với 1, 4 và 24 lịch; in số lịch và các giờ đã áp dụng, không in mật khẩu/token.
4. Kết quả các ca quan trọng: không lặp trong cùng phút, lặp sang ngày mới, giảm số lịch, nhận lại retain, bộ đệm và lưu cấu hình sau mất nguồn.
5. Ghi rõ phần nào chỉ kiểm tra trên máy, phần nào đã nạp bo, phần nào đã kiểm tra đầu ra và nước chảy thật.

## 8. Tài liệu và mã đối chiếu

- [Giao thức MQTT đầy đủ](README_FIRMWARE_MQTT.md).
- [Trạng thái tính năng Hàng A trên web/VPS](LICH_TUOI_HANG_A.md).
- [Cấu trúc cấu hình F401 tham khảo](../firmware_stm32/Core/Inc/irrigation_ctrl.h).
- [Parser và thuật toán điều khiển F401 tham khảo](../firmware_stm32/Core/Src/irrigation_ctrl.c).
- [Callback nhận cấu hình F401 tham khảo](../firmware_stm32/Core/Src/main.c).
- [Bộ kiểm thử controller trên máy](../firmware_stm32/tests/host/test_row_a_schedule.c).

Các file nguồn trên là tài liệu tham khảo trong repo. Trạng thái đã có thay đổi trong nguồn không xác nhận bo đang chạy cùng phiên bản.
