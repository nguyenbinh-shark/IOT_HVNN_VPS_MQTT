# README tích hợp firmware với web tưới cây qua MQTT

**Ngày cập nhật:** 13/11/2026 · **Dự án:** Hệ thống tưới 3 hàng A/B/C · **Backend:** VPS FastAPI + MQTT.

Tài liệu gửi cho người viết firmware thiết bị dùng module 4G **A7670C**. Bo điều khiển, phiên bản firmware modem và chân UART cần được xác nhận riêng; tài liệu này quy định giao tiếp với server, không quy định pinout hoặc chuỗi lệnh AT cho một phiên bản modem cụ thể.

## 1. Phạm vi công việc phía firmware

Firmware cần:

1. Kết nối mạng 4G và MQTT qua TLS.
2. Gửi dữ liệu cảm biến, trạng thái và sự kiện theo định dạng dưới đây.
3. Nhận, kiểm tra và thực hiện các lệnh điều khiển/cấu hình.
4. Gửi lại trạng thái thực tế sau thao tác để web cập nhật.
5. Duy trì điều khiển và các bảo vệ tại thiết bị khi mất kết nối mạng.

Payload **không tùy ý đặt tên trường**. Backend/web hiện xử lý các khóa và kiểu dữ liệu trong tài liệu này. Những trường mới chưa tự xuất hiện trên web nếu chưa bổ sung xử lý.

Đây là đặc tả tích hợp theo mã backend, web và simulator hiện có; không phải chứng nhận firmware thiết bị thật đã chạy đầy đủ.

## 2. Thông tin kết nối

| Thông số | Giá trị |
|---|---|
| MQTT Broker | `m12dfadd.ala.asia-southeast1.emqxsl.com` |
| Port | `8883` |
| TLS | Bật, xác minh chứng chỉ máy chủ |
| Username / Password | Chủ hệ thống cấp qua kênh riêng |
| Device ID mặc định của sim Python | `sim_stm32_local_01` (`SIMULATOR_DEVICE_ID`) |
| Ví dụ Device ID cho thiết bị thật mới | `stm32_hvnn_02` |
| MQTT Client ID cho thiết bị thật mới | Ví dụ `a7670c_stm32_hvnn_02`, riêng biệt cho mỗi kết nối thiết bị |
| Web để kiểm tra | https://plantwatering.dpdns.org |

Tài khoản MQTT phải có quyền publish `data`, `events`, `status` và subscribe `command`, `config` của thiết bị tương ứng. Thông tin xác thực MQTT khác tài khoản đăng nhập web và khác khóa sao lưu Google Drive.

### Quy tắc Device ID

- Các ví dụ topic/payload bên dưới dùng `stm32_hvnn_test_01` để mô tả giao thức tích hợp. Sim Python dùng ID riêng `sim_stm32_local_01`, đọc từ `SIMULATOR_DEVICE_ID` và không dùng `DEFAULT_DEVICE_ID` của trạm thật.
- Khi thêm thiết bị mới, thay **đồng bộ** mã này trong topic và trường `device_id` bằng ID được cấp, ví dụ `stm32_hvnn_02`.
- Backend hiện xác định thiết bị bằng **ID trong topic**; không đối chiếu bắt buộc với `device_id` bên trong JSON. Firmware cần gửi trùng nhau để tránh nhầm thiết bị.
- Tiền tố `sim_` dành riêng cho mô phỏng; không cấp tiền tố này cho trạm thật. Sim Python chỉ chấp nhận ID có tiền tố `sim_`, đồng thời chặn `/`, `+`, `#` để tránh dùng nhầm topic hoặc wildcard. Hai nguồn cùng ID sẽ trộn dữ liệu và cùng có thể nhận lệnh, nên mỗi sim chạy đồng thời cũng phải có ID riêng.
- Không gửi nguyên ký hiệu `{device_id}` hoặc dấu ngoặc nhọn vào topic thực tế.

## 3. Danh sách topic

Chiều gửi/nhận bên dưới tính từ **thiết bị**.

| Chiều | Topic ví dụ | Payload | QoS mục tiêu | Retain |
|---|---|---|---|---|
| Publish | `iot/devices/stm32_hvnn_test_01/data` | JSON object cảm biến | 1 | false |
| Subscribe | `iot/devices/stm32_hvnn_test_01/command` | JSON object lệnh | 1 | false ở bên server |
| Subscribe | `iot/devices/stm32_hvnn_test_01/config` | JSON object cấu hình | 1 | true ở bên server |
| Publish | `iot/devices/stm32_hvnn_test_01/status` | Văn bản `online` / `offline` | 1 | true |
| Publish | `iot/devices/stm32_hvnn_test_01/events` | JSON object sự kiện | 1 | false |

Backend hiện subscribe dữ liệu ở QoS 1. Bên publish cần chọn QoS phù hợp với thư viện/modem, ưu tiên QoS 1 cho bản triển khai. QoS 1 có thể giao lại message; cần xét khả năng nhận lặp khi viết firmware.

**Mã hóa:** UTF-8. **JSON:** dùng dấu nháy kép, boolean `true`/`false`, số không kèm đơn vị. Không gửi `NaN`, `Infinity`, chú thích hoặc dấu phẩy thừa trong JSON.

## 4. Topic `/data` — gửi cảm biến và trạng thái vận hành

Topic: `iot/devices/stm32_hvnn_test_01/data`.

### Mẫu đầy đủ

Số liệu bên dưới chỉ là ví dụ, cần thay bằng giá trị đo thật.

```json
{
  "device_id": "stm32_hvnn_test_01",
  "seq": 105,
  "recorded_at": "2026-11-13T08:00:00+07:00",
  "soil_pct": [42.5, 44.0, 46.2, 48.1],
  "temp_c": 29.4,
  "rh_pct": 71.0,
  "vpd_kpa": 1.22,
  "tank_ok": true,
  "pump_on": false,
  "control_mode": "manual",
  "rssi_dbm": -69,
  "rtc_time": "08:00:00",
  "rows": [
    {"id": 1, "valve": false, "daily_l": 1.20, "flow_lpm": 0.0, "mode": "idle"},
    {"id": 2, "valve": false, "daily_l": 0.95, "flow_lpm": 0.0, "mode": "idle"},
    {"id": 3, "valve": false, "daily_l": 1.10, "flow_lpm": 0.0, "mode": "idle"}
  ]
}
```

### Quy định các trường

| Trường | Kiểu | Quy ước |
|---|---|---|
| `device_id` | string | Trùng ID trong topic |
| `seq` | integer | Số thứ tự gói tin, nên tăng dần và được giữ qua khởi động lại |
| `recorded_at` | string | ISO 8601 có múi giờ; thời điểm đo thực tế |
| `soil_pct` | array 4 phần tử | `[B-1, B-3, C-1, C-3]`; số từ 0–100 hoặc `null` khi không đọc được |
| `temp_c` | number / null | Nhiệt độ không khí, °C |
| `rh_pct` | number / null | Độ ẩm không khí, % |
| `vpd_kpa` | number / null | VPD, kPa; firmware gửi giá trị đã tính khi có dữ liệu hợp lệ |
| `tank_ok` | boolean | `true` đủ nước, `false` bồn cạn; gửi kết quả phao đã xử lý đúng cực tính |
| `pump_on` | boolean | Trạng thái đầu ra điều khiển bơm hiện tại; không suy diễn từ việc vừa nhận lệnh |
| `control_mode` | string | `"auto"` hoặc `"manual"` |
| `rssi_dbm` | number / null | Cường độ sóng tính bằng dBm; không gửi trực tiếp chỉ số CSQ thô |
| `rtc_time` | string / null | Giờ RTC dạng `HH:mm:ss` |
| `rows` | array 3 object | Đúng thứ tự A/B/C, ID lần lượt 1/2/3 |

Mỗi phần tử `rows`:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `id` | integer | 1=A, 2=B, 3=C |
| `valve` | boolean | Trạng thái điều khiển van của hàng |
| `daily_l` | number | Lít tích lũy trong ngày của riêng hàng đó |
| `flow_lpm` | number / null | Lưu lượng hiện tại, L/phút |
| `mode` | string | `idle`, `manual`, `auto`, `soaking`, `fault_locked` |

`daily_l` không phải lượng tăng thêm của mỗi gói tin. Cần thống nhất reset theo ngày Việt Nam UTC+7 và giữ số tích lũy qua khởi động lại để số liệu nghiên cứu không bị đứt đoạn. Trạng thái đầu ra điều khiển không thay thế phản hồi vật lý nếu phần cứng không có cảm biến phản hồi tương ứng.

### Thời gian và chu kỳ

- Ưu tiên gửi timestamp có offset `+07:00`; nếu gửi `Z` thì giá trị phải thực sự là UTC. Không gắn `Z` vào giờ địa phương.
- Khi gửi bù dữ liệu offline, giữ nguyên thời gian đo và `seq` ban đầu, không đổi toàn bộ thành giờ gửi lại.
- Sim hiện tại gửi định kỳ mỗi **5 giây**. Đề xuất thiết bị thật bắt đầu ở **60 giây/lần**, đồng thời gửi ngay sau khi đổi van/bơm/chế độ hoặc phát sinh lỗi.
- Nếu chưa có giờ hợp lệ, cần thống nhất chính sách với phía backend trước khi triển khai ghi bù lịch sử. Không tự bịa thời gian đo.

### Hành vi backend hiện tại cần biết

Backend chưa ép schema chặt cho MQTT. Khi thiếu trường, hiện có các mặc định: `tank_ok=true`, `pump_on=false`, `control_mode="manual"`, `seq=0`; thiếu thời gian dùng thời gian server nhận. Vì vậy firmware cần gửi đầy đủ các trường trạng thái, không dựa vào mặc định.

Backend hiện lưu mỗi lần nhận telemetry, chưa loại trùng theo `(device_id, seq)`. Không coi `seq` hoặc QoS 1 là cơ chế bảo đảm lưu đúng một lần. Cần thống nhất bổ sung chống trùng nếu firmware có hàng đợi phát lại.

## 5. Topic `/command` — nhận lệnh từ web/backend

Topic: `iot/devices/stm32_hvnn_test_01/command`.

Mỗi dòng dưới là **một message riêng**; không gửi cả bảng hoặc nhiều JSON nối tiếp trong một message.

| Chức năng | Payload mẫu |
|---|---|
| Mở van A | `{"action":"start","row":1}` |
| Mở van B | `{"action":"start","row":2}` |
| Mở van C | `{"action":"start","row":3}` |
| Đóng van A/B/C | `{"action":"stop","row":1}` — thay `row` bằng 1/2/3 |
| Bật bơm | `{"action":"pump_on"}` |
| Tắt bơm | `{"action":"pump_off"}` |
| Chuyển AUTO | `{"action":"set_mode","mode":"auto"}` |
| Chuyển thủ công | `{"action":"set_mode","mode":"manual"}` |
| Dừng khẩn cấp | `{"action":"estop"}` |
| Xóa lỗi | `{"action":"clear_fault"}` |

### Đồng bộ RTC

Backend tự thêm `epoch` và `iso` vào lệnh `sync_rtc`. Ví dụ minh họa thời điểm 08:00 ngày 13/11/2026 tại Việt Nam:

```json
{
  "action": "sync_rtc",
  "epoch": 1794531600,
  "iso": "2026-11-13T08:00:00+07:00"
}
```

`epoch` tính bằng **giây Unix**, không phải mili giây. Offset trong `iso` thực tế tùy múi giờ server; firmware nên ưu tiên epoch làm mốc tuyệt đối và chuyển sang UTC+7 theo quy ước RTC. Ví dụ trên là một mốc minh họa, không phải giờ dùng để đồng bộ khi nạp firmware.

### Yêu cầu xử lý lệnh

- `start`: mở van nhánh chỉ định; theo thao tác thủ công trên web hiện tại, việc bật bơm là lệnh riêng `pump_on`.
- `stop`: đóng van nhánh; khi không còn van mở thì phải ngắt bơm theo trình tự bảo vệ phần cứng.
- `pump_on`: kiểm tra bồn đủ nước và có ít nhất một van đã mở theo điều kiện phần cứng trước khi chạy.
- `estop`: chuyển sang thủ công, ngắt bơm và đóng các van theo trình tự an toàn tại thiết bị.
- `clear_fault`: chỉ xóa/chuyển trạng thái lỗi khi điều kiện xử lý cho phép; không chỉ xóa cờ để tiếp tục chạy khi nguyên nhân còn tồn tại.
- Lệnh sai JSON, sai `action`, sai hàng hoặc sai kiểu dữ liệu phải bị từ chối, không kích đầu ra ngoài dự kiến.
- Gửi telemetry sau khi xử lý; nếu có lỗi thì gửi thêm sự kiện.
- Thiết kế các lệnh đặt trạng thái chịu được nhận lặp: `start` là yêu cầu mở van, không phải đảo trạng thái van; `pump_on` là yêu cầu bật, không phải toggle.

Backend hiện **không gắn command ID/TTL và chưa có quy trình ACK từ thiết bị**. Thông báo web “đã gửi MQTT” chưa chứng minh thiết bị thực thi. Không tự giả định có topic `/ack` đang được backend xử lý. Nếu cần ACK/TTL phải thống nhất nâng cấp cả hai phía.

## 6. Topic `/config` — nhận cấu hình vận hành

Topic: `iot/devices/stm32_hvnn_test_01/config`.

MQTT payload là **object cấu hình trực tiếp**, không bọc thêm `{"config": ...}` hoặc cấu trúc REST API.

```json
{
  "scheduleHour": [6, 17],
  "scheduleMinute": [0, 0],
  "row1Mode": "volume",
  "row1DurationSec": 45,
  "targetL": [2.0, 2.0, 2.0],
  "maxSeconds": [900, 900, 900],
  "low": [35, 38],
  "high": [55, 58],
  "soakSeconds": [1800, 1800],
  "vpdHot": 1.5,
  "vpdThresholdBoost": 8,
  "vpdVolumeBoost": 0.35,
  "soilDry": [3100, 3100, 3100, 3100],
  "soilWet": [1250, 1250, 1250, 1250],
  "floatLowLevel": true,
  "flowCalPulsesPerL": [450, 450, 450],
  "potDripRateLph": {
    "A-1": 2.0, "A-2": 2.0, "A-3": 2.0, "A-4": 2.0,
    "B-1": 2.0, "B-2": 2.0, "B-3": 2.0, "B-4": 2.0,
    "C-1": 2.0, "C-2": 2.0, "C-3": 2.0, "C-4": 2.0
  },
  "noFlowDelaySec": 5
}
```

Các giá trị trên là ví dụ cấu hình, không phải yêu cầu áp dụng nguyên xi vào phần cứng.

| Trường | Quy ước |
|---|---|
| `scheduleHour`, `scheduleMinute` | Hai mảng cùng độ dài 1–24, tương ứng số lần tưới hàng A/ngày; giờ nguyên 0–23, phút nguyên 0–59, không trùng cặp giờ/phút. Ví dụ `[6,12,17]` / `[0,30,0]` là 06:00, 12:30, 17:00 theo RTC giờ Việt Nam. Cấu hình 2 lần cũ vẫn hợp lệ. |
| `row1Mode` | `volume`: dừng theo thể tích; `duration`: dừng theo thời gian |
| `row1DurationSec` | Thời gian tưới hàng A khi chọn duration, giây |
| `targetL` | `[A,B,C]`, lít mục tiêu/giới hạn mỗi đợt theo logic từng hàng |
| `maxSeconds` | `[A,B,C]`, thời gian mở van tối đa, giây |
| `low`, `high` | `[B,C]`, ngưỡng độ ẩm bật/ngắt, % |
| `soakSeconds` | `[B,C]`, khoảng nghỉ giữa các lần tưới, giây |
| `vpdHot` | Ngưỡng VPD của hàng C, kPa |
| `vpdThresholdBoost` | Số điểm phần trăm cộng vào ngưỡng ẩm hàng C khi đạt ngưỡng VPD |
| `vpdVolumeBoost` | Hệ số tăng thể tích; `0.35` nghĩa là tăng 35% |
| `soilDry`, `soilWet` | ADC hiệu chuẩn `[B-1,B-3,C-1,C-3]`; giao diện hiện dùng quy ước ADC 12-bit |
| `floatLowLevel` | `true`: mức LOW ở ngõ vào phao biểu thị bồn cạn |
| `flowCalPulsesPerL` | `[A,B,C]`, số xung trên lít |
| `potDripRateLph` | Object 12 mã `A-1`…`C-4`, lưu lượng đã hiệu chuẩn từng vòi (L/h). Theo yêu cầu hiện tại, STM32 lưu các giá trị này và tính lít bằng lưu lượng × thời gian bơm/van hoạt động; `flowCalPulsesPerL` không thay thế dữ liệu này. |
| `noFlowDelaySec` | Độ trễ kiểm tra mất dòng sau khi mở van, giây |

Firmware cần kiểm tra kiểu dữ liệu, chiều dài mảng, ngưỡng trên/dưới, giới hạn thời gian/thể tích và hiệu chuẩn phù hợp phần cứng trước khi áp dụng. Khi hợp lệ, lưu cấu hình bền vững để chạy độc lập khi mất mạng. Cần thống nhất cách xử lý cấu hình thiếu trường trước khi phát hành.

Server publish cấu hình với **retain=true**. Sau khi subscribe hoặc reconnect, thiết bị có thể nhận lại cấu hình gần nhất; xử lý việc áp dụng lặp mà không tự khởi động một đợt tưới ngoài dự kiến. Payload hiện chưa có trường version/ACK cấu hình bắt buộc.

Yêu cầu tính lượng nước theo hiệu chuẩn và thời gian được mô tả trong [hướng dẫn lưu lượng 12 vòi](HUONG_DAN_FIRMWARE_LUU_LUONG_12_VOI.md). Đây là yêu cầu cho firmware thực tế, không phải xác nhận firmware đang nạp đã hỗ trợ. Số lít theo cách này là ước tính; cần phân biệt với phép đo dòng chảy liên tục.

## 7. Topic `/status` — báo kết nối

Topic: `iot/devices/stm32_hvnn_test_01/status`.

Cách gửi theo simulator hiện tại: payload văn bản UTF-8 thuần, **không thêm dấu nháy kép**:

```text
online
```

Khi ngắt kết nối có chủ đích:

```text
offline
```

Backend cũng hỗ trợ object JSON:

```json
{"status":"online"}
```

Không gửi JSON string `"online"` có hai dấu nháy trong nội dung; parser hiện tại không xử lý dạng đó như trạng thái online.

- Trước CONNECT, cấu hình Last Will trên cùng topic, payload `offline`, QoS 1, retain=true.
- Khi kết nối thành công, subscribe command/config rồi publish `online`, retain=true và gửi telemetry.
- Khi ngắt chủ động, publish `offline` và bảo đảm gửi hoàn tất trước DISCONNECT nếu thư viện cho phép.
- LWT phụ thuộc broker phát hiện mất kết nối/keepalive; không coi offline là tín hiệu tức thời khi vừa mất điện.

## 8. Topic `/events` — gửi sự kiện và lỗi

Topic: `iot/devices/stm32_hvnn_test_01/events`.

```json
{
  "device_id": "stm32_hvnn_test_01",
  "recorded_at": "2026-11-13T08:05:00+07:00",
  "row": 2,
  "type": "ERROR_NO_FLOW",
  "liters": 0.0,
  "detail": {
    "reason": "Van B đang mở nhưng không có dòng chảy"
  }
}
```

| Trường | Kiểu / ý nghĩa |
|---|---|
| `device_id` | string, trùng ID topic |
| `recorded_at` | string, thời điểm phát sinh sự kiện có múi giờ |
| `row` | integer: 1=A, 2=B, 3=C; 0=sự kiện hệ thống chung |
| `type` | string, tên loại sự kiện |
| `liters` | number hoặc null; lượng nước liên quan sự kiện, ghi rõ ý nghĩa nếu bổ sung loại mới |
| `detail` | object, thường có `reason`; **không dùng khóa `details`** |

Các tên loại đang được dùng trong hệ thống:

```text
auto_start
manual_start
manual_stop
pump_on
pump_off
target_volume
soil_high
tank_empty
ERROR_NO_FLOW
ERROR_VALVE_LEAK
max_time
sensor_fault
fault_cleared
mode_auto
mode_manual
sync_rtc
```

Backend tạo cảnh báo cho loại bắt đầu bằng `ERROR_` và các loại `tank_empty`, `max_time`, `sensor_fault`. Với `detail` là object, web lấy mô tả từ `detail.reason`. Gửi sự kiện theo lần phát sinh/chuyển trạng thái thay vì lặp cùng lỗi ở mỗi gói telemetry.

Backend chưa chống trùng sự kiện theo `event_id`; thêm trường đó một phía chưa tạo cơ chế chống trùng.

## 9. Trình tự tích hợp và nghiệm thu

1. Chủ hệ thống cấp Device ID, tài khoản MQTT và quyền topic. Nếu dùng ID sim cũ thì dừng sim trước.
2. Người viết firmware xác nhận bo điều khiển, UART, nguồn modem, SIM/APN và firmware A7670C; cấu hình kết nối TLS đúng phiên bản đang dùng.
3. Kết nối MQTT với Client ID riêng; thiết lập LWT trước CONNECT.
4. Subscribe command/config. Publish online và telemetry bằng số liệu đo thật.
5. Backend tự tạo thiết bị khi nhận dữ liệu hợp lệ. Trên web chọn Live, làm mới và chọn thiết bị tương ứng.
6. So sánh từng trường trên web với log UART/đo thực tế: vị trí 4 cảm biến, hàng A/B/C, đơn vị, phao và thời gian.
7. Kiểm tra lệnh và cấu hình với người giám sát tại phần cứng: lệnh nhận, hành vi thực hiện, telemetry phản hồi và sự kiện khi có lỗi.
8. Kiểm tra mất mạng/reconnect, nhận lại cấu hình retain, bảo vệ khi bồn cạn, điều kiện chạy bơm, giới hạn tưới và dữ liệu gửi bù nếu có.
9. Kiểm tra CSV theo thiết bị và số liệu gần thời điểm chuyển ngày UTC+7. Nếu có phát lại telemetry, cần đánh giá bản ghi trùng trước khi dùng dữ liệu nghiên cứu.

### Các mục cần người viết firmware xác nhận

- [ ] Device ID và Client ID riêng, kết nối TLS thành công.
- [ ] Publish đúng data/status/events; subscribe đúng command/config.
- [ ] Đủ trường telemetry, đúng kiểu dữ liệu và thứ tự các mảng.
- [ ] Đã xử lý đủ 8 action: start, stop, pump_on, pump_off, set_mode, estop, clear_fault, sync_rtc.
- [ ] Kiểm tra và lưu cấu hình bền vững; reconnect không tự mở bơm/van do thao tác nhận bản tin.
- [ ] Có trình tự bảo vệ phần cứng và chính sách vận hành khi mất mạng.
- [ ] Telemetry sau thao tác phản ánh trạng thái đầu ra đã áp dụng; phân biệt với phản hồi vật lý nếu phần cứng chưa có.
- [ ] Xác nhận chính sách thời gian, reset daily_l, seq và lưu/gửi bù offline.
- [ ] Hiểu rằng backend hiện chưa có ACK/TTL lệnh và chống trùng telemetry/sự kiện hoàn chỉnh.

## 10. Tài liệu nguồn và thông tin bàn giao

Tài liệu được đối chiếu với mã trong dự án:

- `backend/mqtt.py`: topic, xử lý telemetry/status/events, publish command/config.
- `backend/api.py`: cấu trúc lệnh và đồng bộ giờ.
- `backend/simulate_stm32.py`: thiết bị mô phỏng đang dùng để thử web.
- `web-hmi/src/types.ts`: kiểu dữ liệu và cấu hình mà giao diện sử dụng.

Sim chạy trên máy tính, không chứng minh firmware thật đã hỗ trợ các chức năng tương ứng. Firmware mẫu trong repo hiện có cấu hình build ESP32-S3; cần xác nhận bo trước khi dùng cho thiết bị của người nhận tài liệu.

Chủ hệ thống sẽ cấp riêng thông tin đăng nhập MQTT. README này không chứa mật khẩu, khóa sao lưu, JWT, thông tin SSH hoặc bí mật của máy chủ.
