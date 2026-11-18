# Thử nạp STM32F407VET6 bằng trình duyệt và cáp USB

**Tài liệu lịch sử, không áp dụng cho đợt sửa hiện tại:** ngày 17/11/2026, chủ hệ thống xác nhận bản F407 là firmware sai. Các thông tin BIN/ELF và bước thử dưới đây được giữ để tra cứu, không dùng làm chỉ dẫn nạp cho hệ thống hiện tại. Hướng dẫn bàn giao đang dựa trên nguồn `firmware_stm32/` khai báo F401.

Trang cục bộ: `/flash.html`, nằm trong `web-hmi/public`. Không cần đăng nhập HMI hay kết nối VPS/MQTT. Firmware được chọn từ máy tính và không được gửi lên máy chủ.

## Firmware người dùng cung cấp

- Thư mục: `firm stm32f407`.
- File nạp: `MM_control.bin`, **89.324 byte**, địa chỉ **0x08000000**.
- SHA-256: `af2b629c971f1f575ddf53a66e8d3d7d189dae4cd6db6639fb5a1b885c290621`.
- MSP ban đầu: `0x20020000`; Reset vector: `0x0800E2C9`.
- Hai LOAD segment có dữ liệu Flash trong `MM_control.elf` khớp BIN. ELF là ARM 32-bit little-endian và có thông tin biên dịch `STM32F407VET6`/`STM32F407xx`.
- Đây là kiểm tra cấu trúc và tính nhất quán của hai artifact; không có mã nguồn để xác minh toàn bộ hành vi ứng dụng hoặc pinout.
- File này phủ sector 0–4. Trang xóa tổng cộng **128 KiB** tại `0x08000000`–`0x0801FFFF`; phần còn lại trong sector 4 cũng bị xóa. Sector 5–7 không bị xóa. Phải giữ bản sao lưu trước khi thử.

## Mở trang

Trong thư mục `web-hmi`, chạy:

```powershell
rtk npm run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

Mở `http://localhost:5174/flash.html` bằng Chrome/Edge trên chính máy đang nối USB. Khi build Vite, trang cùng các module trong `public` được chép sang đầu ra static. Phiên thử hiện tại không tự triển khai lên VPS.

## Quy trình trên board

1. Ngắt nguồn tải (động cơ/bơm/relay) trước khi thử/reset firmware chưa xác minh hành vi.
2. Cáp có đường dữ liệu phải nối vào USB FS của MCU, PA11/PA12; cáp vào USB-UART hay ST-Link không phải giao diện này.
3. Theo mô tả firmware của người dùng, board đang chạy sẽ hiện Virtual COM: đóng terminal, bấm **Gửi dfu qua Virtual COM**, chọn đúng cổng. Trang gửi chuỗi `dfu` (mặc định 3 byte), có lựa chọn LF/CRLF nếu terminal đang dùng có xuống dòng. Web Serial mở cổng ở 115200 baud. Sau khi gửi, phải kiểm tra board chuyển thành STM32 BOOTLOADER, USB VID:PID `0483:DF11`; ghi thành công ra COM chưa phải bằng chứng chuyển chế độ. Nếu không còn Virtual COM, dự phòng đặt BOOT0 = 1, BOOT1/PB2 = 0 rồi RESET. F407 cần HSE phù hợp cho ROM DFU.
4. Trên Windows, WebUSB cần driver WinUSB cho giao diện DFU. Nếu cần đổi driver bằng Zadig, chỉ thao tác đúng thiết bị 0483:DF11; việc này có thể ảnh hưởng phần mềm DFU khác. Trang không tự cài hay đổi driver.
5. Bấm **Kết nối USB DFU**, tự chọn thiết bị trong hộp thoại trình duyệt. Trang kiểm tra descriptor Internal Flash 512 KiB, quyền đọc/ghi/xóa và kích thước gói; không đủ thông tin để tự nhận diện chính xác mã chip.
6. Chọn `MM_control.bin`. Đối chiếu tên/kích thước/hash phía trên.
7. Bấm **Tải bản sao lưu Flash 512 KiB**, kiểm tra file đã lưu. Bản sao này chỉ chứa main Flash, không gồm option bytes/OTP/bộ nhớ ngoài.
8. Xác nhận đúng chip và file, rồi bấm **Nạp và kiểm chứng**. Giữ cáp/nguồn. Công cụ chỉ xóa các sector phủ BIN, ghi dữ liệu rồi đọc lại từng byte. Không tự mở khóa RDP hay ghi option bytes.
9. Chỉ khi báo đọc lại khớp: đặt BOOT0 = 0 và nhấn RESET. Đây là thao tác chạy ứng dụng; cần kiểm tra hành vi thật riêng. Trang không tự nhảy vào ứng dụng.
10. Có thể tải nhật ký chứa SHA-256 firmware, bản sao và dữ liệu đọc lại. Nếu lỗi/rút cáp, trang khóa thao tác nạp, cần kết nối và sao lưu lại. Không tự retry ghi/xóa.

## Kiểm tra phần mềm

```powershell
rtk node scripts/test-stm32-dfu.mjs
rtk npm run typecheck
rtk npm run build
```

Test dùng mô hình USB có trạng thái, kiểm tra chuỗi DNLOAD/GETSTATUS/ABORT/UPLOAD, sector bị xóa và sector giữ lại, toàn bộ firmware thật và gói cuối, sai dữ liệu đọc lại, lỗi trạng thái, giới hạn địa chỉ và VID/PID. Mô hình không thay thế kiểm thử phần cứng.

## Tài liệu giao thức

- [ST AN3156 — USB DFU](https://www.st.com/resource/en/application_note/an3156-usb-dfu-protocol-used-in-the-stm32-bootloader-stmicroelectronics.pdf)
- [ST AN2606 — system-memory boot mode](https://www.st.com/resource/en/application_note/an2606-introduction-to-system-memory-boot-mode-stmicroelectronics.pdf)
- [Chrome — WebUSB và WinUSB trên Windows](https://developer.chrome.com/docs/capabilities/build-for-webusb)

Trạng thái phần cứng lúc chuẩn bị: Windows chưa liệt kê STM32/DFU. Chưa thực hiện ghi Flash thật.
