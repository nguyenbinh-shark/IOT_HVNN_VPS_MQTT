# Rà soát Web HMI — 13/11/2026

Phạm vi: đọc frontend React và backend FastAPI trong checkout hiện tại; kiểm tra TypeScript, build VPS và tệp công khai sau triển khai. Công cụ trình duyệt không kết nối được nên chưa kiểm tra trực quan trên desktop/điện thoại hoặc thử điều khiển thiết bị thật. Các nhận xét backend dưới đây là kết quả đọc mã local, chưa đối chiếu toàn bộ mã đang chạy trên VPS.

## Đã chỉnh

- Thống nhất bảng màu sáng/tối cho thẻ, biểu mẫu, hộp thoại, chữ, viền, trạng thái và lưới biểu đồ trong `web-hmi/src/globals.css`. Màu tối dùng nền xanh xám và chữ sáng dịu; màu trạng thái có nền và chữ tương ứng.
- Áp dụng lựa chọn theme trước khi React chạy để giảm nháy nền sáng khi mở trang tối (`web-hmi/index.html`).
- Biểu đồ nhỏ “Tổng nước tưới” hiển thị ba chuỗi tích lũy A/B/C trên cùng thang đo bắt đầu từ 0, giữ tổng số lít và chú giải màu (`HydraulicSchematic.tsx`).
- Sửa `getHealth()` luôn trả `ok: true` do biểu thức `|| true` (`services/api.ts`).
- Bổ sung focus bàn phím và giảm chuyển động theo lựa chọn của hệ điều hành.

## Nên ưu tiên tiếp

1. **Trạng thái lệnh phải theo xác nhận thiết bị.** `backend/api.py:create_command` đánh dấu `executed_at` ngay sau phát MQTT; đây chưa phải xác nhận thực thi từ STM32. Cần command ID xuyên suốt, ACK, timeout và trạng thái gửi/thực thi/thất bại. Frontend cũng đang hiện thông báo “đã gửi” mà chưa dùng kết quả `mqtt_published` để phân biệt thất bại phát MQTT. Không nên để `queued_offline` khiến người dùng hiểu rằng lệnh chắc chắn sẽ chạy về sau nếu chưa có cơ chế hàng đợi thật.

2. **Chỉ xóa cảnh báo sau khi thiết bị xác nhận.** `App.tsx:executeCommand` đang ẩn cảnh báo local ngay sau REST thành công với `clear_fault`. Nên giữ cảnh báo ở trạng thái “đang yêu cầu xóa” cho đến khi có `fault_cleared` hoặc telemetry xác nhận.

3. **Kiểm tra tuổi dữ liệu trước lệnh bật bơm/mở van.** Backend đọc telemetry cuối để kiểm tra phao/van nhưng không kiểm tra độ mới trong `create_command`. Nên có giới hạn tuổi dữ liệu phù hợp chu kỳ gửi thực tế; UI hiển thị “cập nhật lần cuối” và trạng thái dữ liệu cũ. Chính sách chặn chỉ nên áp dụng cho thao tác khởi động sau khi thống nhất yêu cầu thiết bị, bảo đảm lệnh dừng vẫn truy cập được.

4. **Quyết định rõ quyền xem dữ liệu.** `/ws/sensor_data`, danh sách thiết bị, telemetry và lịch sử trong mã backend đang cho đọc không cần đăng nhập. Nếu dữ liệu vườn cần riêng tư, thêm kiểm tra quyền cho REST/WebSocket. Nếu chủ ý công khai, giữ chính sách đó nhưng ghi rõ. CORS hiện cho mọi origin; nên giới hạn theo các client thực sự sử dụng.

5. **Lịch sử có khoảng thời gian và so sánh theo ngày.** Biểu đồ lớn hiện chỉ lấy 48 mẫu cuối; chưa có chọn ngày/7 ngày/30 ngày. Nên thêm bộ lọc thời gian, tổng nước từng ngày cho A/B/C, chỉ số dữ liệu thiếu và xuất CSV cùng khoảng lọc. Lượng `daily_l` là tích lũy theo ngày, cần chia chuỗi khi qua ngày để tránh đường tụt về 0 bị hiểu là giảm tiêu thụ.

6. **Cải thiện xử lý mất mạng.** `services/api.ts` chưa có timeout cho fetch và giả định mọi phản hồi là JSON; lỗi proxy HTML có thể hiện lỗi parse khó hiểu. WebSocket nối lại cố định 4 giây, nên có backoff, heartbeat và nút thử lại. Phân biệt API hoạt động, MQTT kết nối và STM32 có dữ liệu mới.

7. **Hoàn thiện tiếng Anh và thao tác cảm ứng.** Nhiều nhãn trong Overview/Config/Logs vẫn viết trực tiếp bằng tiếng Việt. Tooltip biểu đồ lớn chỉ dựa trên chuột; nên hỗ trợ pointer/touch và hiển thị giá trị gần nhất khi chưa chọn điểm.

## Kiểm tra cần thực hiện ở phiên có trình duyệt/thiết bị

- Soi cả hai theme ở chiều rộng 360, 768 và 1440 px; kiểm tra menu, đăng nhập/đăng ký, cấu hình, nhật ký, hộp thoại xác nhận và CSV.
- Dùng tài khoản từng vai trò để kiểm tra quyền phía API, không chỉ nút ẩn/hiện.
- Thử hết phiên đăng nhập, mất WebSocket, mất MQTT, dữ liệu cũ và lệnh không nhận ACK trên môi trường thử nghiệm.
- Thử bơm/van thật chỉ khi có người giám sát và xác nhận điều kiện phần cứng.
