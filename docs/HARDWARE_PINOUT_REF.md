# Firmware tham khảo ESP32-S3-DevKitC-1

> Kế hoạch phần cứng hiện tại dùng STM32 + A7670C-LANS. Firmware ESP32-S3 trong thư mục `firmware/` chỉ là bản tham khảo trước đó, không dùng để đấu chân STM32. Backend hiện hành nằm tại [`backend/`](../backend/README.md). Giao thức tích hợp hiện tại được mô tả trong [README firmware MQTT](README_FIRMWARE_MQTT.md).

## Pinout tham khảo ESP32-S3

| Thiết bị | GPIO | Vị trí trên ảnh |
|---|---:|---|
| UART2 A7670C RX/TX | 16/17 | cạnh trái, giữa |
| I²C SDA/SCL | 1/2 | cạnh phải, phía trên |
| Đất hàng 2 chậu 1/3 | 4/5 | cạnh trái, phía trên |
| Đất hàng 3 chậu 1/3 | 6/7 | cạnh trái, phía trên |
| Lưu lượng hàng 1/2/3 | 8/9/10 | cạnh trái, dưới |
| Phao nước | 21 | cạnh phải, dưới |
| Relay van 1/2/3, bơm | 11/12/13/14 | cạnh trái, dưới |

GPIO19/20 giữ cho USB native; GPIO0/3/45/46 và các chân liên quan flash không được dùng. Đối chiếu ký hiệu chân trên bo thực trước khi cấp nguồn. Relay active low cần mạch kéo HIGH lúc reset để bảo đảm mặc định tắt; mức chân lúc khởi động của ESP32-S3 không được firmware bảo đảm. Phao dùng INPUT_PULLUP và mặc định LOW = cạn, cần kiểm tra thực tế.

YF-S201 thường cho xung 5 V: phải hạ mức xuống 3,3 V. ADC đất tối đa 3,3 V. Modem A7670C cần nguồn đúng theo module và dòng đỉnh đủ lớn, không cấp từ chân 3V3 của bo.

### Đấu module A7670C rời

- ESP32-S3 GPIO17 (UART2 TX) → RXD của module; TXD của module → ESP32-S3 GPIO16 (UART2 RX); nối GND chung.
- Nếu dùng **module lõi** A7670C, UART RXD/TXD của nó là mức **1,8 V**, cần mạch chuyển mức hai chiều 3,3↔1,8 V. Nếu dùng board chuyển tiếp có chân TX/RX đã chuyển mức, kiểm tra sơ đồ của đúng board trước khi nối; không suy ra từ tên A7670C.
- Module lõi cần VBAT 3,4–4,2 V (khuyến nghị 3,8 V), nguồn chịu dòng phát đỉnh khoảng 2 A. Board chuyển tiếp có chân cấp nguồn 5 V chỉ được dùng theo đúng tài liệu của board đó.
- PWRKEY của module có thể cần xung kéo xuống. Mặc định `MODEM_PWRKEY_GPIO = -1`: bật bằng nút hoặc mạch trên board chuyển tiếp. Nếu lắp transistor điều khiển PWRKEY từ GPIO15, đổi macro thành `15`; firmware sẽ phát một xung khi modem không trả lời AT. **Không nối GPIO15 trực tiếp tới PWRKEY** vì chân này được kéo lên VBAT.

## Thiết lập

1. Trong thư mục `firmware`, sao chép `include/secrets.example.h` thành `include/secrets.h`, điền APN, MQTT và thông tin kênh HTTP tùy chọn theo cấu hình thực tế.
2. Hiệu chuẩn bốn cặp `soilDry`/`soilWet` bằng bản tin MQTT `iot/devices/{device_id}/config`. Giá trị mặc định chỉ là ví dụ.
3. Chỉnh giờ DS3231 bằng công cụ riêng trước khi chạy. Firmware không tự ghi giờ khi RTC mất nguồn; lịch hàng 1 sẽ dừng nếu thời gian không hợp lệ.
4. Build: `python -m platformio run -e esp32s3`. Nạp qua cổng USB phù hợp với bo: `python -m platformio run -e esp32s3 -t upload`.

Lệnh MQTT JSON trên `iot/devices/{device_id}/command`: `{"action":"start","row":2}`, `{"action":"stop","row":2}`, `{"action":"clear_fault","row":2}`. Cấu hình trên `iot/devices/{device_id}/config` cho phép gửi từng trường theo mã tham khảo, ví dụ `{"low":[35,38],"high":[55,58],"targetL":[2,2,2]}`. Các mảng cần đủ phần tử; các khóa khác gồm `scheduleHour`, `scheduleMinute`, `maxSeconds`, `soakSeconds`, `vpdHot`, `vpdThresholdBoost`, `vpdVolumeBoost`, `soilDry`, `soilWet`, `floatLowLevel`. Firmware tham khảo chưa xử lý đầy đủ mọi lệnh/cấu hình của web hiện tại; đối chiếu README firmware MQTT trước khi tích hợp.

## Giới hạn cần kiểm tra trên phần cứng

- `TINY_GSM_MODEM_A7672X` sử dụng driver họ A76xx của TinyGSM. Cần xác nhận firmware A7670C cụ thể hỗ trợ các lệnh TLS/socket tương thích và có xác thực CA/hostname phù hợp trước khi dùng tài khoản thật. Build thành công không chứng minh kết nối TLS chạy được.
- Hệ số 450 xung/lít và thời gian chống tắc/rò là giá trị khởi đầu; đo bằng nước thực. Phát hiện rò chỉ có ý nghĩa khi bơm đang chạy và van tương ứng đã đóng.
- Sự kiện được lưu ở LittleFS khi MQTT/HTTP lỗi. Kênh HTTP tùy chọn của firmware cần được kiểm tra riêng; Google Apps Script trong repo hiện dùng cho sao lưu Drive từ VPS. Flash có chu kỳ ghi hữu hạn; không để mất mạng kéo dài vô hạn.
- Chưa có xác nhận vận hành van, bơm, phao và nguồn 4G trên bo thực.
