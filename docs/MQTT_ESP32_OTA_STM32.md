# Kết nối HTTP và MQTT cho ESP32 nạp STM32

Ngày đối chiếu: 18/11/2026. Trạm đích: `stm32_hvnn_test_01`. Người dùng xác nhận mục tiêu STM32F401, chưa lắp phần cứng bộ nạp. Đã kiểm tra tài khoản MQTT `ESP32` qua TLS cổng 8883 bằng Client ID kiểm tra riêng: đăng nhập thành công, broker chấp nhận Subscribe cả năm topic lệnh và Publish topic `esp32/status`. Bản tin trạng thái thử ghi rõ `ACL_TEST: software permission check only; no hardware command`, không retained. Chưa sửa ACL, chưa gửi lệnh nạp/reset/check SWD và chưa kiểm tra phần cứng. Mật khẩu không được ghi trong tài liệu này.

## 1. Định danh riêng cho ESP32

Thống nhất thông tin để cấp tài khoản mới:

| Trường | Giá trị |
|---|---|
| Device ID của ESP32 | `esp32_hvnn_test_01` |
| MQTT Client ID sau khi chỉnh cấu hình dưới đây | `esp32_hvnn_test_01` |
| MQTT Username đã kiểm tra đăng nhập | `ESP32` (viết hoa) |
| MQTT Password | Đặt riêng trong EMQX; lưu ở cấu hình bí mật của ESP32 |
| Broker | `m12dfadd.ala.asia-southeast1.emqxsl.com` |
| Cổng | `8883`, MQTT qua TLS |
| Trạm STM32 mà ESP32 nạp | `stm32_hvnn_test_01` |

`device_id` là định danh quy ước. Đăng nhập broker dùng Username/Password; ACL quyết định topic được publish/subscribe. Giữ nguyên `OTA_DEVICE_ID=stm32_hvnn_test_01` trên backend vì biến này trỏ tới trạm được nạp, không phải ID của bộ nạp ESP32. Không thêm ESP32 thành một trạm tưới giả trong danh sách thiết bị.

Trong cấu hình firmware ESP32, đặt ba macro như sau:

```c
#define ESP32_DEVICE_ID      "esp32_hvnn_test_01"
#define ESP32_MQTT_CLIENT_ID ESP32_DEVICE_ID
#define ESP32_MQTT_USERNAME  "ESP32"
```

**Chú ý tương thích:** `ESP_OTA_STM32/src/config.h` trên `origin/main` hiện ghép `"esp32_" ESP32_DEVICE_ID`, tạo Client ID `esp32_esp32_hvnn_test_01`, và còn dùng Username `esp32`. Cần đổi hai macro tương ứng sang cấu hình trên khi chuyển sang tài khoản mới. Tên macro mật khẩu mà `main.cpp` hiện sử dụng là `EC600N_MQTT_PASSWORD`; trong dự án ESP32 này, đặt nó bằng mật khẩu tài khoản ESP32 mới qua tệp bí mật ngoài Git. Không lấy mật khẩu tài khoản STM32 để dùng chung.

## 2. URL HTTPS để ESP32 tải tệp .bin

Endpoint tải trên VPS hiện có:

```text
GET https://plantwatering.dpdns.org/firmware/files/<SHA256>.bin?expires=<UNIX_SECONDS>&sig=<SIGNATURE>
```

- Phương thức HTTP `GET`; nội dung trả về là byte của firmware, `application/octet-stream`.
- `<SHA256>` là mã tệp sau khi upload. `expires` và `sig` do backend tạo; không tự điền hoặc bỏ chúng.
- Liên kết có hiệu lực 30 phút. ESP32 dùng nguyên URL, không cần JWT đăng nhập web cho lần tải này.
- Đây là mẫu endpoint, không phải một URL tệp đang tải được. Phải upload firmware đúng bo mạch rồi dùng URL đầy đủ backend gửi trong lệnh MQTT.
- Trên web, Admin upload `.bin` vào `POST /firmware/upload`. Khi yêu cầu nạp đã qua kiểm tra chip và xác nhận vận hành, `POST /firmware/flash` tạo URL và gửi MQTT. Upload đơn thuần chỉ trả metadata, chưa cấp URL tải và chưa nạp.
- Giới hạn bộ nạp hiện tại: STM32F401xB/C, tối đa 256 KiB, địa chỉ `0x08000000`; ESP32 kiểm tra chip và dung lượng thực trước khi ghi. Không dùng tệp F407.

Nếu viết phía ESP32, lấy trường `url` trong payload, thực hiện HTTPS GET, lưu toàn bộ byte tải được rồi nạp qua SWD. Cần kiểm tra mã HTTP, số byte và giới hạn dung lượng trước khi xóa/ghi flash; firmware upstream hiện đã có luồng này. URL ký cần giữ riêng như một quyền tải tạm thời.

## 3. Topic MQTT và payload

Các topic điều khiển dưới đây là phía máy chủ/công cụ điều khiển **publish**, ESP32 **subscribe**:

| Chức năng | Topic chính xác | Payload |
|---|---|---|
| Nạp firmware STM32 | `esp32/to_stm32/flash` | JSON có trường `url` |
| Kiểm tra kết nối và loại chip STM32 | `esp32/to_stm32/check` | `1` |
| Reset STM32 | `esp32/to_stm32/reset/stm32` | `1` |
| Reset modem EC600N | `esp32/to_stm32/reset/ec600n` | `1` |
| Reset ESP32 | `stm32/to_esp32/reset` | `1` |

Topic trạng thái có chiều ngược lại:

| Bên gửi | Bên nhận | Topic | Payload |
|---|---|---|---|
| ESP32 publish | Backend/công cụ điều khiển subscribe | `esp32/status` | Chuỗi trạng thái do ESP32 phát |

Mẫu payload nạp, chỉ minh họa cấu trúc:

```json
{
  "url": "https://plantwatering.dpdns.org/firmware/files/<SHA256>.bin?expires=<UNIX_SECONDS>&sig=<SIGNATURE>"
}
```

Chọn một topic nạp thống nhất là `esp32/to_stm32/flash`. Không dùng `esp32/flash_stm32` nếu chưa sửa cả nơi publish và nơi subscribe; web và firmware đang không dùng alias đó.

Lệnh điều khiển: **Retain = false**. Backend hiện gửi lệnh nạp với **QoS 0** để tránh tự phát lại một lệnh mà firmware chưa có cơ chế chống trùng. Firmware ESP32 subscribe các topic lệnh với QoS 1 vẫn nhận được bản tin QoS 0. Không bật tự gửi lặp cho lệnh nạp/reset.

Một số phản hồi từ firmware hiện tại:

```text
stm32: CONNECTED ... DEV_ID=0x423 ...
flash: downloading ...
flash: erase 100%
flash: program 50%
flash: verify 100%
flash: OK ... STM32 running
flash: FAILED ...
reset stm32: OK
```

Web hiện có luồng kiểm tra/nạp và đọc trạng thái. Firmware ESP32 đã nhận ba topic reset trên; tài liệu này không bổ sung nút reset vào web. Reset EC600N còn phụ thuộc chân reset đã được cấu hình và đấu đúng.

## 4. Cấp tài khoản và ACL trên EMQX Cloud

Trong deployment đang dùng:

1. Tài khoản **Username `ESP32`** đã đăng nhập broker thành công. Khi đối chiếu ở **Access Control → Authentication**, dùng đúng tên viết hoa này. Giữ mật khẩu trong cấu hình bí mật ngoài source/repo backup.
2. Broker đã chấp nhận năm quyền Subscribe và quyền Publish trạng thái trong lần kiểm tra ngày 18/11/2026. **Không cần thêm các dòng Allow chỉ để bắt đầu kết nối.** Bảng dưới là các quyền cần thiết để đối chiếu khi xem **Authorization / Client Authorization** hoặc khi thiết lập chính sách giới hạn riêng cho **Username** `ESP32`; đây không phải tệp import tự động.

| Username | Action | Topic | Permission |
|---|---|---|---|
| `ESP32` | Subscribe | `esp32/to_stm32/flash` | Allow |
| `ESP32` | Subscribe | `esp32/to_stm32/check` | Allow |
| `ESP32` | Subscribe | `esp32/to_stm32/reset/stm32` | Allow |
| `ESP32` | Subscribe | `esp32/to_stm32/reset/ec600n` | Allow |
| `ESP32` | Subscribe | `stm32/to_esp32/reset` | Allow |
| `ESP32` | Publish | `esp32/status` | Allow |

3. Nếu muốn giới hạn tài khoản ESP32 vào đúng danh sách trên, xem chính sách hiện có trước khi sửa: cấu hình các Allow rồi rule **Deny / Publish Subscribe / `#`** cho **Username `ESP32`**, đặt sau các Allow phù hợp theo thứ tự ưu tiên broker. Kiểm tra không có rule Client ID ưu tiên cao hơn cấp quyền rộng cho client này. Không áp dụng deny-all này vào mục All Users vì có thể ảnh hưởng các thiết bị đang chạy. Đối chiếu chế độ authorization thực tế của deployment theo tài liệu EMQX. Lần kiểm tra kết nối chỉ xác nhận các thao tác được broker chấp nhận; chưa xác nhận các topic khác bị chặn hay chính sách đang ở chế độ nào.
4. Tài khoản MQTT hiện có của backend cần **Publish** các topic điều khiển được sử dụng và **Subscribe** `esp32/status`. Luồng web hiện cần hai topic publish là flash/check. Chỉ cấp thêm quyền publish các topic reset cho tài khoản điều khiển cần sử dụng chúng.
5. Nạp cấu hình Username/Client ID mới và mật khẩu riêng vào ESP32. Khi kết nối, kiểm tra trong mục Clients đúng Username và Client ID; mỗi thiết bị cần Client ID riêng.

Nguồn chính thức: [Tạo tài khoản kết nối EMQX Cloud](https://docs.emqx.com/en/cloud/latest/quick_start/introduction.html), [Default Authorization và ACL theo Username/Client ID](https://docs.emqx.com/en/cloud/latest/deployments/default_authz.html).

## 5. Giới hạn trước khi thử phần cứng

- Các topic hiện là topic dùng chung, chưa chứa Device ID hoặc mã tác vụ. Cấu hình này phục vụ **một bộ nạp ESP32 cho một trạm STM32** trong namespace broker đó. Một Device ID mới không tự tách luồng lệnh theo trạm.
- Không cho thiết bị/công cụ khác gửi đồng thời vào các topic điều khiển này. Khi mở rộng nhiều ESP32, cần đổi topic theo ID và đồng bộ firmware/backend/ACL.
- Chưa gửi lệnh nạp/reset/check SWD trong quá trình viết hướng dẫn. Sau khi lắp phần cứng, dừng tưới và xác nhận bơm/van đã tắt trước khi kiểm tra/nạp. Probe SWD có thể tạm dừng lõi STM32.
- Broker đăng nhập được chỉ chứng minh bước xác thực; subscribe/publish thành công, tải đủ tệp, ghi flash và ứng dụng STM32 chạy lại là các bước cần kiểm tra riêng.
