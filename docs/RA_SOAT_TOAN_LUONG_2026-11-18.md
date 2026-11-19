# Rà soát ESP32 – STM32 – MQTT – backend – web, 18/11/2026

Kết luận: còn lỗi cần sửa trước khi nghiệm thu tưới tự động ngoài vườn. Chia lượt nhiều hàng đã có và chạy đúng trong mô phỏng cơ bản, nhưng kết thúc đợt tưới và giới hạn vùng nạp chưa hoàn chỉnh. Người dùng đã xác nhận hệ thống không có phao; việc không đọc tín hiệu phao không được tính là lỗi hay yêu cầu bổ sung phần cứng.

## Phạm vi và phiên bản

- Web/backend: `P:\prj_2026.1\IOT_HVNN_VPS_MQTT`, HEAD `f4ffb95` cộng các thay đổi OTA đang có trong workspace.
- STM32: đúng mã người dùng cung cấp tại `94a72926e8dd189306558014b4ab4c801fc92f5c`, trong worktree `P:\prj_2026.1\IOT_HVNN_OTA_fix_94a7292`.
- ESP32: bản vá `f22b3b4`, cùng worktree trên. Rà soát này không sửa firmware sản phẩm.
- VPS: kiểm tra chỉ đọc lúc **12:53:51 ngày 18/11/2026, UTC+7**. Snapshot đã lọc trường tại `scripts/audit_20261118/vps_snapshot.json`; không chứa token, mật khẩu hoặc URL nạp có chữ ký.
- Các bài mô phỏng dùng GPIO/RTC/Flash giả và MQTT giả. Không phát lệnh kiểm tra SWD, reset, nạp hay điều khiển bơm lên thiết bị thật.

## Các vấn đề còn tồn tại, theo ưu tiên

### 1. Cao — kết thúc đợt tưới chạy hai lần và bỏ qua thời gian chờ thủy lực

Đã tái hiện bằng **chính `irrigation_ctrl.c` của commit 94a7292**:

```text
auto_start row=1 time=400
completion_event time=1400 type=target_volume liters=0.0022
completion_event time=1500 type=manual_stop liters=0.0022
completion_count=2 pump_stop=1400 valve_close=1500 wait=100 required=250
```

Đợt hàng A 1 giây phát hai sự kiện kết thúc cùng lượng nước, đóng van sau 100 ms thay vì tối thiểu 250 ms. Với một vòng cập nhật bị chậm 1.000 ms, bơm tắt và van đóng **trong cùng lần gọi**, thời gian chờ thực bằng 0.

Nguyên nhân: STEP 4 tại dòng 1257 vẫn xét `active_row` khi đang ở `STOP_PUMP`; `pending=false` vừa đặt ở dòng 1318 khiến vòng sau vào nhánh kết thúc lần nữa. Ngoài ra STEP 6 dòng 1425 cộng cả `delta_ms` của khoảng thời gian trước khi bước chờ bắt đầu.

Cần làm kết thúc đợt chỉ xảy ra một lần, giới hạn trạng thái được phép xét hoàn tất và đo chờ từ thời điểm vào pha. Kiểm thử lại cả kết thúc mục tiêu, hết thời gian, nhường lượt và vòng lặp chậm.

### 2. Cao — bộ nạp cho phép ghi đè vùng cấu hình Flash

Linker `STM32F401XX_FLASH.ld:59` dành **128 KiB đầu cho chương trình**, 128 KiB còn lại từ `0x08020000` cho cấu hình. `irrigation_ctrl.c:23` và `:457` đọc/ghi/xóa sector 5 để lưu cấu hình.

Trong khi đó `backend/firmware_ota.py:25` và `ESP_OTA_STM32/src/config.h:78` cho phép ảnh **256 KiB**; `stm32_flash.cpp:266` xóa mọi sector bị ảnh bao phủ. Thử upload ảnh vector hợp lệ dài **131.080 byte** vào API cô lập: **HTTP 200**, không gọi MQTT.

Hệ quả: ảnh trên 128 KiB có thể phá cấu hình; nếu chứa mã tại sector 5, một lần lưu cấu hình sau đó có thể xóa cả mã ứng dụng. Cần thống nhất hồ sơ ứng dụng có vùng cấu hình và giới hạn ở cả backend, ESP32 và kiểm tra ảnh. Ảnh hiện tại 110.356 byte nằm dưới ranh giới này.

### 3. Vừa — nhật ký MQTT trên web đang gọi API không tồn tại

Web gọi `/devices/{device_id}/mqtt-messages` tại `services/api.ts:292`, nhưng router hiện tại không có endpoint này. Kiểm tra GET có xác thực trên VPS trả **404**. Bài kiểm tra `test_mqtt_message_logs.py` cũng không import được `MqttMessageLog` từ `db.py` trong workspace.

VPS vẫn có bảng `mqtt_message_logs` cũ, nhưng có bảng không đồng nghĩa còn đường ghi/đọc hoạt động. `db.py` VPS khác SHA với local; `api.py`, `mqtt.py`, `main.py`, `auth.py` và `firmware_ota.py` được đối chiếu SHA trùng local. Cần khôi phục đồng bộ model, nhận log, API và bài kiểm tra trước lần triển khai toàn bộ tiếp theo.

### 4. Vừa — backend nhận cấu hình mà STM32 sẽ từ chối

`ConfigPublishRequest` tại `backend/api.py:129` chỉ kiểm tra lịch hàng A. Ví dụ `autoSliceSeconds=1`, `targetL=[-1,2,2]` vẫn được model backend chấp nhận; bộ phân tích STM32 từ chối cả hai. API lưu cấu hình và phát retained MQTT mà chưa có xác nhận áp dụng từ MCU.

Giao diện nhập nhanh vòi tại `Modals.tsx:600` cho tối đa **50 L/h**, nút Lưu tại dòng 611 chỉ kiểm tra lớn hơn 0. Firmware chỉ nhận **0,1–20 L/h**, trong khi bảng cấu hình khác trên web lại đặt đúng giới hạn 20.

Cần thống nhất kiểm tra tất cả trường; tách cấu hình đã gửi khỏi cấu hình MCU đã chấp nhận. Nếu cấu hình sai đã trở thành retained message, thiết bị có thể tiếp tục từ chối nó sau mỗi lần kết nối lại.

### 5. Vừa — web chưa hiểu đầy đủ bộ chia lượt mới

STM32 phát `slice_sec`, `slice_rem_s`, `active_row`, `cfg_ver`, `cfg_saved`, `calib_ok`, `drip_lph`; mỗi hàng có `pending`, `cycle_l`, `active_s` (`irrigation_ctrl.c:2613`). Backend lưu nguyên các trường hàng trong `rows_json`, nhưng bỏ các trường cấp hệ thống khi xây bản ghi/payload. `normalizeTelemetry()` trên web dòng 51 chỉ giữ `id/valve/daily_l/flow_lpm/mode`, bỏ tiến độ đợt và hàng chờ.

`SystemConfig` cũng chưa có ô chỉnh `autoSliceSeconds`; cấu hình VPS hiện không chứa trường này, nên nếu firmware mới được áp dụng sẽ dùng mặc định 300 giây, trừ khi đã lưu giá trị khác trong Flash.

Cần bổ sung lưu/truyền/hiển thị hàng chờ, tiến độ tích lũy, lượt còn lại, phiên bản cấu hình và trạng thái lưu Flash. Đóng van để nhường lượt không có nghĩa đợt tưới đã xong.

### 6. Vừa — gửi lại AUTO có thể hủy toàn bộ đợt đang chạy/chờ

`irrigation_set_control_mode("auto")` tại dòng 749 luôn tắt đầu ra và `reset_scheduler_internal(true, ...)`, kể cả khi đã ở AUTO. Mô phỏng sau A → B → C → A cho thấy cả ba đang pending; gọi AUTO lần nữa làm `pending=0,0,0`, bơm tắt. Lịch A đã đánh dấu trong phút đó nên có thể không được tạo lại ngay.

Cần làm lệnh đặt chế độ hiện tại không gây tác dụng phụ, hoặc đưa thao tác hủy/chạy lại thành lệnh riêng. Điều này cũng cần cho trường hợp MQTT QoS 1 giao lặp.

### 7. Chưa nghiệm thu — chưa xác nhận hai bản firmware mới đang chạy ngoài vườn

Snapshot VPS: backend healthy, DB connected, MQTT connected; telemetry mới nhất nhận lúc **12:53:47**, bơm tắt, các van đóng, chế độ manual. Đây là dữ liệu trạng thái phần mềm nhận được, không phải đo tiếp điểm relay.

OTA vẫn `state=unknown`, `probe_ready=false`, liên kết SWD `unknown`. Lần cuối backend nhận trạng thái bộ nạp là khoảng **11:47:17**. Trong log hiện có chưa thấy marker `fw=ota-reliability-v1`; việc không thấy marker không chứng minh tuyệt đối bản vá chưa được nạp.

Ảnh STM32 của phiên nạp trước trên VPS có SHA `ee3f2390c999e81c2e1616c56fe46e63bb2c26e54639287664393745edff8722`; ảnh đi kèm commit người dùng cung cấp là 110.356 byte, SHA `0f1312f61222c855240635f98cdc7da2062fe7df0c6b78bee4cd4975578b595a`. Chúng khác nhau, nên chưa được gắn kết luận “firm mới đã chạy” với phiên nạp trước.

## Những điểm đã kiểm tra đạt

- Mô phỏng 200 giây, ba hàng cùng có nhu cầu, lượt 60 giây: **A → B → C → A**, không có thời điểm mở nhiều hơn một van; bơm chỉ chạy khi đúng một van mở. Thời gian tích lũy A/B/C: 77,5 / 60 / 60 giây, cả ba nhu cầu được giữ qua nhường lượt.
- Bốn vòi 2 L/h chạy 60 giây: `cycle_l=0.1333 L`, đúng phép tích phân thời gian. Đây là lượng ước tính theo định mức, không chứng minh đã có nước chảy thực tế.
- Telemetry mẫu mặc định dài 775 byte, nằm trong buffer 1.024 byte. Cấu hình VPS hiện dài 574 byte, nhỏ hơn buffer cấu hình mới 1.536 byte; không còn dùng giả định buffer 512 byte của nguồn cũ để kết luận firmware này lỗi.
- ESP32 PlatformIO build thành công, ESP32 RAM 59.512 byte, chương trình 1.022.237 byte; **9 tình huống fault injection OTA đạt**.
- STM32 được biên dịch và liên kết trên ARM GCC 12.3.1 với **55 đơn vị nguồn**, dùng linker đang dành riêng vùng cấu hình: RAM 30.144 byte, FLASH chương trình 101.480 byte. Đây là smoke build từ compile database đã chuyển đường dẫn sang worktree mới, không phải xác nhận tái tạo byte-for-byte ảnh phát hành. Linker có cảnh báo LOAD segment RWX.
- Web typecheck, production build và kiểm tra lịch 1–24 đạt. Build cảnh báo JS chính trên 500 kB, thuộc tối ưu tải trang.
- Backend: phát hiện/chạy 29 mục; **27 đạt, 1 thất bại, 1 lỗi import**. 12 mục OTA đều đạt. Test xuất CSV đang thiếu ngữ cảnh xác thực sau thay đổi bảo vệ API, nhận 401; không được suy từ lỗi test này thành kết luận CSV production hỏng.
- Google Apps Script: 7 nhóm kiểm tra đầu đạt rồi dừng ở kỳ vọng tên thư mục cũ `Trạm tưới 01`; mã đang dùng `Hệ thống tưới tự động ( Vườn )`. Các nhóm sau điểm dừng chưa được xác minh trong lượt này.
- CSV ID khoảng **172 nghìn** không phải nguy cơ tràn hiện tại: VPS dùng SQLite `INTEGER PRIMARY KEY`. Không cần reset ID. `last_seq` hiện giữ số lớn nhất từng thấy (136.161), trong khi gói mới có số nhỏ hơn sau khởi động lại; không dùng riêng `last_seq` để kết luận dữ liệu mới/cũ.

## Các giới hạn thiết kế cần giữ rõ

- **Phần cứng không có phao, theo xác nhận của người dùng.** `tank_ok=true` trong firmware là trạng thái cho phép vận hành, không phải kết quả đo mức nước. Web nên ẩn thông tin phao hoặc ghi rõ không trang bị cảm biến mức nước; không biểu diễn giá trị này thành xác nhận bồn thực tế còn nước. Rút lại đánh giá trước đó về lỗi thiếu đọc phao và yêu cầu bổ sung chân phao/debounce/thử cạn bồn.
- Các topic OTA mặc định đang dùng chung và lệnh chỉ chứa URL, chưa có `programmer_id/job_id`. Không thêm ESP32 thứ hai dùng nguyên bộ topic này: cả hai có thể nhận cùng lệnh. Đổi Device ID hoặc MQTT client ID riêng chưa đủ phân tuyến bộ nạp.
- Outbox ESP32 nằm trong RAM và publish QoS 0; publish thành công chưa phải backend đã nhận. Mất điện/mất kết nối vẫn có thể dẫn tới `unknown`. Cần job ID, trạng thái bền và phản hồi xác nhận để tự khôi phục có căn cứ.
- `dripCalibrated=true` mặc định cùng 12 vòi 2 L/h chưa chứng minh đã đo hiệu chuẩn. `noFlowDelaySec` và `flowCalPulsesPerL` vẫn có trong cấu hình nhưng chưa thấy đường đếm xung lưu lượng dùng chúng để bảo vệ trong firmware này. Cần đo hứng nước và kiểm tra khả năng phát hiện thiếu nước thực tế.

## Thứ tự xử lý

1. Sửa kết thúc đợt/chờ thủy lực và làm lệnh AUTO không hủy khi giao lặp.
2. Chặn nạp vào vùng cấu hình ở cả server và ESP32.
3. Đồng bộ schema cấu hình/telemetry, khôi phục nhật ký MQTT và cập nhật các bài kiểm tra cũ.
4. Điều chỉnh thông tin bồn/phao trên web cho đúng phần cứng không có cảm biến mức nước.
5. Tạo bản phát hành có manifest SHA/phiên bản, nạp đúng ESP32 và STM32, rồi nghiệm thu bơm/van/SWD và các tình huống mất mạng trên phần cứng thật.

Mã tái hiện nằm trong `scripts/audit_20261118/`. Lượt này chỉ bổ sung công cụ kiểm tra, snapshot đã lọc và báo cáo; các lỗi sản phẩm nêu trên vẫn còn để xử lý.
