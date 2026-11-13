HƯỚNG DẪN TÍCH HỢP QUECTEL EC600N VỚI STM32F4 QUA UART

1. THÔNG TIN HỆ THỐNG
Module: Quectel EC600N
Firmware: EC600NCNLAR03A16M08
MCU: STM32F4
SIM: MobiFone
APN: m-wap
MQTT Broker: m12dfadd.ala.asia-southeast1.emqxsl.com
Port: 8883
MQTT: 3.1.1
TLS: 1.2
Client Index: 1
SSL Context: 1
Client ID: EC600N_TEST_1
Username: STM32F4
Password: 1
Keep Alive: 60 giây
Publish Topic: device/test
Subscribe Topic: device/command

2. GIAO TIẾP UART
Cấu hình đề xuất: 115200 baud, 8 data bits, no parity, 1 stop bit.
Kiểm tra:
AT
ATE0
AT+CMEE=2
ATI

3. KIỂM TRA SIM VÀ MẠNG
AT+CPIN?
Kết quả mong muốn: +CPIN: READY

AT+CSQ
CSQ 21 tương ứng khoảng -71 dBm.

AT+CEREG?
Trạng thái 1 hoặc 5 là đã đăng ký mạng.

AT+CGATT?
Kết quả mong muốn: +CGATT: 1

4. CẤU HÌNH APN MOBIFONE
AT+QICSGP=1,1,"m-wap","","",0
AT+QIACT=1
AT+QIACT?
AT+CGPADDR=1
Kiểm tra PDP đã active và có IP.

5. CẤU HÌNH TLS
AT+QSSLCFG="sslversion",1,4
AT+QSSLCFG="sni",1,1
AT+QSSLCFG="seclevel",1,0

Lưu ý: seclevel=0 chỉ dành cho thử nghiệm. Khi triển khai thực tế cần cài CA certificate và dùng xác thực chứng chỉ máy chủ phù hợp.

6. CẤU HÌNH MQTT
AT+QMTCFG="ssl",1,1,1
AT+QMTCFG="version",1,4
AT+QMTCFG="pdpcid",1,1
AT+QMTCFG="keepalive",1,60

7. MỞ KẾT NỐI BROKER
AT+QMTOPEN=1,"m12dfadd.ala.asia-southeast1.emqxsl.com",8883

Chờ:
+QMTOPEN: 1,0

8. ĐĂNG NHẬP MQTT
AT+QMTCONN=1,"EC600N_TEST_1","STM32F4","1"

Chờ:
+QMTCONN: 1,0,0

9. PUBLISH MQTT
Gửi:
AT+QMTPUBEX=1,0,0,0,"device/test",18

Chờ dấu nhắc > rồi gửi đúng 18 byte:
Hello from EC600N

Kết quả mong muốn:
+QMTPUBEX: 1,0,0

10. SUBSCRIBE MQTT
AT+QMTSUB=1,1,"device/command",0

Chờ kết quả Subscribe thành công, ví dụ:
+QMTSUB: 1,1,0,0

11. QUY TRÌNH KHỞI ĐỘNG FIRMWARE
Bước 1: Chờ EC600N khởi động.
Bước 2: Gửi AT và chờ OK.
Bước 3: Kiểm tra SIM bằng AT+CPIN?.
Bước 4: Kiểm tra sóng bằng AT+CSQ.
Bước 5: Chờ đăng ký mạng bằng AT+CEREG?.
Bước 6: Kiểm tra attach bằng AT+CGATT?.
Bước 7: Cấu hình APN bằng AT+QICSGP.
Bước 8: Kích hoạt PDP bằng AT+QIACT=1.
Bước 9: Kiểm tra IP bằng AT+QIACT? hoặc AT+CGPADDR=1.
Bước 10: Cấu hình TLS.
Bước 11: Cấu hình MQTT.
Bước 12: Mở kết nối bằng AT+QMTOPEN.
Bước 13: Đăng nhập bằng AT+QMTCONN.
Bước 14: Subscribe các topic cần nhận.
Bước 15: Chuyển sang trạng thái MQTT READY.
Bước 16: Cho phép Publish và nhận dữ liệu.

12. THIẾT KẾ FIRMWARE STM32F4
Các file đề xuất:
ec600n.h: khai báo API và trạng thái.
ec600n.c: quản lý khởi động và state machine.
ec600n_uart.c: giao tiếp UART.
ec600n_parser.c: phân tích AT response và URC.
ec600n_mqtt.c: xử lý MQTT.

Các API đề xuất:
void EC600N_Init(void);
void EC600N_Process(void);
bool EC600N_IsReady(void);
bool EC600N_IsMQTTConnected(void);
bool EC600N_Publish(const char *topic, const uint8_t *payload, uint16_t length);
bool EC600N_Subscribe(const char *topic, uint8_t qos);
void EC600N_Reconnect(void);

13. UART RX
Khuyến nghị sử dụng DMA Circular kết hợp IDLE Line Detection và Ring Buffer.
Không xử lý toàn bộ dữ liệu UART ngay trong callback.
Không dùng một buffer nhỏ cố định để chứa mọi phản hồi.
Phải phân biệt AT response, URC, dấu nhắc > và payload MQTT.

14. PUBLISH TRONG FIRMWARE
Tính độ dài payload bằng strlen() đối với chuỗi C không chứa byte 0.
Tạo lệnh QMTPUBEX với độ dài byte chính xác.
Gửi lệnh và chờ dấu nhắc >.
Gửi đúng số byte payload.
Chờ URC +QMTPUBEX: 1,0,0.
Chỉ đánh dấu Publish thành công khi nhận được URC hoàn tất.

15. RECONNECT
Nếu MQTT mất kết nối:
Kiểm tra trạng thái MQTT.
Nếu PDP còn active thì thử mở lại MQTT.
Nếu PDP mất thì kích hoạt lại PDP.
Nếu mạng chưa đăng ký thì chờ đăng ký lại.
Sau khi MQTT kết nối thành công phải Subscribe lại topic nếu cần.
Sử dụng retry tăng dần: 2 giây, 5 giây, 10 giây, 30 giây, 60 giây.
Không reset module ngay khi MQTT bị ngắt.

16. SAU KHI MẤT NGUỒN VÀ BẬT LẠI
Mỗi lần khởi động nên thực hiện lại AT handshake, kiểm tra SIM, mạng, APN, PDP, TLS, MQTT, QMTOPEN và QMTCONN.
PDP IP và kết nối MQTT cũ không được coi là còn hiệu lực.
Các cấu hình có thể được lưu trong bộ nhớ module tùy loại cấu hình và firmware, nhưng firmware STM32F4 nên chủ động thiết lập lại các cấu hình cần thiết.
Sau khi kết nối MQTT phải Subscribe lại topic.

17. KEEP ALIVE
AT+QMTCFG="keepalive",1,60
Không có nghĩa là sau 60 giây không Publish thì MQTT tự ngắt.
EC600N xử lý MQTT PINGREQ và PINGRESP để duy trì kết nối khi không có dữ liệu ứng dụng.
Nhà mạng vẫn có thể ngắt PDP hoặc kết nối do các nguyên nhân khác.

18. LƯU Ý BẢO MẬT VÀ PHẦN CỨNG
Không dùng seclevel=0 trong sản phẩm thực tế.
Không để lộ username/password MQTT.
Cài CA certificate phù hợp.
Kiểm tra nguồn cấp EC600N theo datasheet.
Không cấp nguồn module trực tiếp từ GPIO STM32F4.
Đảm bảo GND chung và UART tương thích mức điện áp.

19. KẾT QUẢ THỬ NGHIỆM ĐÃ XÁC NHẬN
SIM READY.
CSQ = 21.
CEREG = 0,1.
CGATT = 1.
APN m-wap cấu hình thành công.
QIACT thành công.
QMTOPEN trả +QMTOPEN: 1,0.
QMTCONN trả +QMTCONN: 1,0,0.
QMTPUBEX gửi Hello from EC600N thành công, trả +QMTPUBEX: 1,0,0.

20. TÀI LIỆU THAM KHẢO
Quectel EC600N Series AT Commands Manual đúng revision firmware.
Quectel EC600N Hardware Design.
Quectel SSL AT Commands Manual.
Quectel MQTT Application Note.
EMQX Cloud MQTT Connection Documentation.

KẾT THÚC TÀI LIỆU