# Tài liệu dự án

Repo nội bộ cho nhóm cộng tác. Thông số kết nối và danh mục API được giữ trong các tài liệu dưới đây.

| Tài liệu | Dùng khi |
|---|---|
| [Yêu cầu sửa STM32: tưới luân phiên và căn chỉnh lưu lượng](YEU_CAU_SUA_STM32_TUOI_LUAN_PHIEN_VA_CAN_CHINH_LUU_LUONG.md) | AUTO một van, thời gian lượt chỉnh được, căn chỉnh 12 vòi, lưu cấu hình và các ca nghiệm thu |
| [README firmware MQTT](README_FIRMWARE_MQTT.md) | Gửi cho người viết firmware; cấu hình broker, 5 topic, payload và kiểm tra tích hợp |
| [Hướng dẫn sửa firmware: lịch tưới Hàng A](HUONG_DAN_SUA_FIRMWARE_STM32_LICH_TUOI_HANG_A.md) | Bàn giao sửa 1–24 lịch/ngày, bộ đệm MQTT, thuật toán và các ca kiểm tra |
| [STM32 nhận hiệu chuẩn 12 vòi và tính số lít](HUONG_DAN_FIRMWARE_LUU_LUONG_12_VOI.md) | Lưu L/h từng vòi trên thiết bị, tích lũy theo thời gian, xử lý bộ đếm và đối chiếu thực tế |
| [Thông tin hệ thống nội bộ](THONG_TIN_HE_THONG.md) | Tra thông số VPS, MQTT, tài khoản, API và các kênh kết nối; giữ nội dung bản gốc |
| [Hướng dẫn vận hành VPS](HUONG_DAN_VAN_HANH_VPS.md) | Dùng web, CSV, bảo trì và xử lý lỗi |
| [Google Drive Apps Script](GOOGLE_DRIVE_APPS_SCRIPT.md) | Cài/cập nhật sao lưu telemetry mỗi 15 phút |
| [REST API và WebSocket](../web-hmi/API_CONTRACT.md) | Làm frontend hoặc tích hợp HTTP/WebSocket |
| [Pinout tham khảo ESP32-S3](HARDWARE_PINOUT_REF.md) | Đọc phần cứng tham khảo; không dùng pinout này cho STM32 |
| [Rà soát web](RA_SOAT_WEB_2026-11-13.md) | Các điểm đã phát hiện và đề xuất chưa triển khai hết |
| [Nhật ký thay đổi](THAY_DOI_2026-11-13.md) | Đợt sửa giao diện/CSV/Drive ngày 13/11/2026 |
| [Dọn repo](DON_DEP_REPO_2026-11-13.md) | Danh mục đã lọc, bản lưu ngoài repo và kết quả kiểm tra |
| [Thiết kế hệ thống gốc](He-thong-tuoi-tu-dong-3-hang-ca-chua.docx) | Tài liệu yêu cầu/tham khảo của dự án |
| [Workbook thiết kế HMI](HMI-Design-Workbook-EN.pdf) | Tài liệu thiết kế giao diện tham khảo |

Khi có mô tả khác nhau, đối chiếu mã đang chạy và tài liệu MQTT/API hiện tại. Các thông số lịch sử trong tài liệu nội bộ không tự xác nhận một dịch vụ phụ hoặc cấu hình cũ đang hoạt động.

- [Cập nhật firmware STM32 qua ESP32 trên web](CAP_NHAT_FIRMWARE_STM32_QUA_ESP32.md)

- [HTTP/MQTT, Device ID và quyền truy cập cho ESP32 nạp STM32](MQTT_ESP32_OTA_STM32.md)
