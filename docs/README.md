# Tài liệu dự án

Repo nội bộ cho nhóm cộng tác. Thông số kết nối và danh mục API được giữ trong các tài liệu dưới đây.

| Tài liệu | Dùng khi |
|---|---|
| [Yêu cầu sửa STM32: tưới luân phiên và căn chỉnh lưu lượng](YEU_CAU_SUA_STM32_TUOI_LUAN_PHIEN_VA_CAN_CHINH_LUU_LUONG.md) | AUTO một van, thời gian lượt chỉnh được, căn chỉnh 12 vòi, lưu cấu hình và các ca nghiệm thu |
| [README firmware MQTT](README_FIRMWARE_MQTT.md) | Gửi cho người viết firmware; cấu hình broker, 5 topic, payload và kiểm tra tích hợp |
| [Hướng dẫn sửa firmware: lịch tưới Hàng A](HUONG_DAN_SUA_FIRMWARE_STM32_LICH_TUOI_HANG_A.md) | Bàn giao sửa 1–24 lịch/ngày, bộ đệm MQTT, thuật toán và các ca kiểm tra |
| [STM32 nhận hiệu chuẩn 12 vòi và tính số lít](HUONG_DAN_FIRMWARE_LUU_LUONG_12_VOI.md) | Lưu L/h từng vòi trên thiết bị, tích lũy theo thời gian, xử lý bộ đếm và đối chiếu thực tế |
| [Lịch tưới Hàng A: 1–24 lần/ngày](LICH_TUOI_HANG_A.md) | Hướng dẫn cấu hình nhiều mốc tưới hằng ngày cho Hàng A trên Web HMI |
| [Cập nhật firmware STM32 qua ESP32 trên web](CAP_NHAT_FIRMWARE_STM32_QUA_ESP32.md) | Vận hành tab cập nhật firmware OTA, reset và quy tắc tương thích ESP32–STM32 |
| [HTTP/MQTT, Device ID và quyền truy cập cho ESP32 nạp STM32](MQTT_ESP32_OTA_STM32.md) | Cấu hình định danh, ACL MQTT và tải firmware cho ESP32 nạp STM32 |
| [Rà soát toàn luồng 18/11/2026](RA_SOAT_TOAN_LUONG_2026-11-18.md) | Báo cáo kiểm tra liên thông ESP32 – STM32 – MQTT – backend – web và các vấn đề tồn đọng |
| [Sửa nhãn dừng AUTO và người thực hiện 19/11/2026](SUA_NHAN_DUNG_AUTO_2026-11-19.md) | Quy tắc hiển thị `auto_stop` / `cycle_cancelled` và đối chiếu người thao tác |
| [Thông tin hệ thống nội bộ](THONG_TIN_HE_THONG.md) | Tra thông số VPS, MQTT, tài khoản, API và các kênh kết nối; giữ nội dung bản gốc |
| [Hướng dẫn vận hành VPS](HUONG_DAN_VAN_HANH_VPS.md) | Dùng web, CSV, bảo trì và xử lý lỗi |
| [Cài lại VPS từ đầu](CAI_LAI_VPS_TU_DAU.md) | Quy trình khôi phục ứng dụng trên Windows x64 khi dựng lại VPS |
| [Google Drive Apps Script](GOOGLE_DRIVE_APPS_SCRIPT.md) | Cài/cập nhật sao lưu telemetry mỗi 15 phút |
| [REST API và WebSocket](../web-hmi/API_CONTRACT.md) | Làm frontend hoặc tích hợp HTTP/WebSocket |
| [Hướng dẫn sử dụng Web HMI](HUONG_DAN_SU_DUNG_WEB_HMI.md) | Cẩm nang thao tác giao diện (bản Word: `HUONG_DAN_SU_DUNG_WEB_HMI.docx`) |
| [Báo cáo kỹ thuật Web HMI & Backend](BAO_CAO_KY_THUAT_WEB.md) | Báo cáo kỹ thuật phân hệ Web/VPS (bản Word: `BAO_CAO_KY_THUAT_WEB.docx`) |
| [Báo cáo kỹ thuật KHKT](BAO_CAO_KY_THUAT_KHKT.md) | Báo cáo đề tài tổng hợp (bản Word: `BAO_CAO_KY_THUAT_KHKT.docx`) |
| [Thiết kế hệ thống gốc](He-thong-tuoi-tu-dong-3-hang-ca-chua.docx) | Tài liệu yêu cầu/tham khảo của dự án |
| [Workbook thiết kế HMI](HMI-Design-Workbook-EN.pdf) | Tài liệu thiết kế giao diện tham khảo |

Khi có mô tả khác nhau, đối chiếu mã đang chạy và tài liệu MQTT/API hiện tại. Các thông số lịch sử trong tài liệu nội bộ không tự xác nhận một dịch vụ phụ hoặc cấu hình cũ đang hoạt động.
