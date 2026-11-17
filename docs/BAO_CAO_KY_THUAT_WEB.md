# BÁO CÁO KỸ THUẬT PHÂN HỆ WEB HMI VÀ BACKEND VPS

Web HMI (*Human–Machine Interface*, giao diện người–máy trên trình duyệt) là phân hệ người dùng trực tiếp quan sát và thao tác. Backend là hệ thống phần mềm máy chủ xử lý dữ liệu và yêu cầu điều khiển, chạy trên máy chủ VPS (*Virtual Private Server*).

**Đề tài:** Hệ thống IoT (*Internet of Things*) giám sát và điều khiển tưới nhỏ giọt đối chứng ba hàng cây cà chua, sử dụng vi điều khiển STM32, kết nối mạng di động 4G, giao thức bản tin MQTT và chỉ số độ thiếu hụt áp suất hơi nước VPD (*Vapor Pressure Deficit*).
**Phạm vi tài liệu:** Kiến trúc phân hệ web, thiết kế giao diện HMI, đặc tả chi tiết các luồng hoạt động dữ liệu và điều khiển, giao thức truyền thông, thuật toán tính toán, an toàn bảo mật, sao lưu và kiểm chứng kỹ thuật.
**Ngày đối chiếu mã nguồn và kiểm tra:** 16/11/2026.
**Địa chỉ web phân hệ HMI:** [plantwatering.dpdns.org](https://plantwatering.dpdns.org).
**Tài liệu liên quan:** [Báo cáo kỹ thuật tổng thể](./BAO_CAO_KY_THUAT_KHKT.md).

> [!NOTE]
> **Quy ước đọc báo cáo:**
>
> - Cụm từ *“Đã triển khai trong mã nguồn”* xác nhận có luồng xử lý tương ứng trong bản mã tại thời điểm đối chiếu.
> - Cụm từ *“Đã kiểm thử”* chỉ áp dụng cho các ca kiểm thử đối chiếu mã nguồn và mô phỏng thực hiện trong dự án.
> - Phân hệ web và backend luôn phân biệt ba mức thông tin: (1) **Yêu cầu đã gửi từ web**, (2) **Phản hồi tiếp nhận từ thiết bị** và (3) **Kết quả vật lý được kiểm chứng ngoài vườn**. Sự tồn tại của phản hồi HTTP hoặc cờ gửi MQTT thành công không đồng nghĩa với việc van, bơm hay cảm biến phần cứng ngoài hiện trường đã thực thi vật lý.
> - Báo cáo này cập nhật tài liệu kỹ thuật, không triển khai trực tiếp gói mã mới lên VPS và không gửi lệnh điều khiển phần cứng ngoài vườn.

---

## Mục lục

- [0. Tóm tắt điều hành (Executive Summary)](#0-tóm-tắt-điều-hành-executive-summary)
- [1. Bài toán và yêu cầu thiết kế](#1-bài-toán-và-yêu-cầu-thiết-kế)
- [2. Lựa chọn công nghệ và lý do](#2-lựa-chọn-công-nghệ-và-lý-do)
- [3. Cách tổ chức hệ thống và giao diện web](#3-cách-tổ-chức-hệ-thống-và-giao-diện-web)
  - [3.1. Các phần chính kết nối với nhau như thế nào?](#31-các-phần-chính-kết-nối-với-nhau-như-thế-nào)
  - [3.2. Mỗi phần đảm nhiệm việc gì?](#32-mỗi-phần-đảm-nhiệm-việc-gì)
  - [3.3. Giao diện web được chia thành những khu vực nào?](#33-giao-diện-web-được-chia-thành-những-khu-vực-nào)
  - [3.4. Mã nguồn được chia theo công việc](#34-mã-nguồn-được-chia-theo-công-việc)
- [4. Các luồng hoạt động chính](#4-các-luồng-hoạt-động-chính)
  - [4.1. Nhìn nhanh toàn bộ hoạt động](#41-nhìn-nhanh-toàn-bộ-hoạt-động)
  - [4.2. Luồng 1: Từ số đo ngoài vườn đến màn hình theo dõi](#42-luồng-1-từ-số-đo-ngoài-vườn-đến-màn-hình-theo-dõi)
  - [4.3. Luồng 2: Khi người dùng mở trang web](#43-luồng-2-khi-người-dùng-mở-trang-web)
  - [4.4. Luồng 3: Từ thao tác trên web đến yêu cầu điều khiển ngoài vườn](#44-luồng-3-từ-thao-tác-trên-web-đến-yêu-cầu-điều-khiển-ngoài-vườn)
  - [4.5. Luồng 4: Đặt lại số lít nước hiển thị về 0](#45-luồng-4-đặt-lại-số-lít-nước-hiển-thị-về-0)
  - [4.6. Luồng 5: Thay đổi cài đặt tưới](#46-luồng-5-thay-đổi-cài-đặt-tưới)
  - [4.7. Luồng 6: Đăng nhập để được thao tác](#47-luồng-6-đăng-nhập-để-được-thao-tác)
  - [4.8. Luồng 7: Giữ lại dữ liệu để xem và đối chiếu](#48-luồng-7-giữ-lại-dữ-liệu-để-xem-và-đối-chiếu)

- [5. Thiết kế giao diện Web HMI](#5-thiết-kế-giao-diện-web-hmi)
  - [5.1. Bố cục chung và cách tìm chức năng](#51-bố-cục-chung-và-cách-tìm-chức-năng)
  - [5.2. Chọn trạm và đọc thanh trạng thái](#52-chọn-trạm-và-đọc-thanh-trạng-thái)
  - [5.3. Đăng nhập, đăng ký và quyền sử dụng](#53-đăng-nhập-đăng-ký-và-quyền-sử-dụng)
  - [5.4. Bảng tóm tắt tình hình trạm](#54-bảng-tóm-tắt-tình-hình-trạm)
  - [5.5. Sơ đồ vườn và các vị trí có thể tương tác](#55-sơ-đồ-vườn-và-các-vị-trí-có-thể-tương-tác)
  - [5.6. Xem chi tiết cảm biến và đầu nhỏ giọt](#56-xem-chi-tiết-cảm-biến-và-đầu-nhỏ-giọt)
  - [5.7. Điều khiển tưới thủ công theo từng hàng](#57-điều-khiển-tưới-thủ-công-theo-từng-hàng)
  - [5.8. Xác nhận thao tác và dừng toàn bộ](#58-xác-nhận-thao-tác-và-dừng-toàn-bộ)
  - [5.9. Chuyển chế độ tự động và theo dõi ba cách tưới](#59-chuyển-chế-độ-tự-động-và-theo-dõi-ba-cách-tưới)
  - [5.10. Theo dõi lượng nước, so sánh A/B/C và đặt lại bộ đếm](#510-theo-dõi-lượng-nước-so-sánh-abc-và-đặt-lại-bộ-đếm)
  - [5.11. Biểu đồ nhanh và cửa sổ phân tích chi tiết](#511-biểu-đồ-nhanh-và-cửa-sổ-phân-tích-chi-tiết)
  - [5.12. Nhật ký tưới, lịch sử lệnh và hoạt động tài khoản](#512-nhật-ký-tưới-lịch-sử-lệnh-và-hoạt-động-tài-khoản)
  - [5.13. Cảnh báo và xử lý cờ lỗi](#513-cảnh-báo-và-xử-lý-cờ-lỗi)
  - [5.14. Cài đặt thông số tưới cho từng hàng](#514-cài-đặt-thông-số-tưới-cho-từng-hàng)
  - [5.15. Hiệu chuẩn cảm biến đất, cài đặt phao và định mức nước](#515-hiệu-chuẩn-cảm-biến-đất-cài-đặt-phao-và-định-mức-nước)
  - [5.16. Quản lý tên trạm và tài khoản](#516-quản-lý-tên-trạm-và-tài-khoản)
  - [5.17. Xuất dữ liệu CSV theo trạm và khoảng thời gian](#517-xuất-dữ-liệu-csv-theo-trạm-và-khoảng-thời-gian)
  - [5.18. Tạo bản sao và tải các tệp đã lưu](#518-tạo-bản-sao-và-tải-các-tệp-đã-lưu)
  - [5.19. Thời tiết khu vực, đồng hồ và đồng bộ giờ thiết bị](#519-thời-tiết-khu-vực-đồng-hồ-và-đồng-bộ-giờ-thiết-bị)
  - [5.20. Chế độ Demo để làm quen và thử tình huống](#520-chế-độ-demo-để-làm-quen-và-thử-tình-huống)
  - [5.21. Hướng dẫn tích hợp và tra cứu tại chỗ](#521-hướng-dẫn-tích-hợp-và-tra-cứu-tại-chỗ)
  - [5.22. Tùy chọn hiển thị và cách nhận biết dữ liệu chưa sẵn sàng](#522-tùy-chọn-hiển-thị-và-cách-nhận-biết-dữ-liệu-chưa-sẵn-sàng)
- [6. Giao thức MQTT và hợp đồng dữ liệu](#6-giao-thức-mqtt-và-hợp-đồng-dữ-liệu)
  - [6.1. Thông tin đi qua những đâu?](#61-thông-tin-đi-qua-những-đâu)
  - [6.2. Cách đọc địa chỉ của một bản tin](#62-cách-đọc-địa-chỉ-của-một-bản-tin)
  - [6.3. Năm nhóm bản tin và việc mỗi nhóm dùng để làm](#63-năm-nhóm-bản-tin-và-việc-mỗi-nhóm-dùng-để-làm)
  - [6.4. Đọc bản tin số liệu như đọc một phiếu theo dõi](#64-đọc-bản-tin-số-liệu-như-đọc-một-phiếu-theo-dõi)
  - [6.5. Một thao tác trên web được viết thành lệnh như thế nào?](#65-một-thao-tác-trên-web-được-viết-thành-lệnh-như-thế-nào)
  - [6.6. Tin cài đặt khác tin điều khiển ở điểm nào?](#66-tin-cài-đặt-khác-tin-điều-khiển-ở-điểm-nào)
  - [6.7. Sự kiện và trạng thái kết nối được báo ra sao?](#67-sự-kiện-và-trạng-thái-kết-nối-được-báo-ra-sao)
  - [6.8. Hai cơ chế giúp chuyển tin và giữ cài đặt](#68-hai-cơ-chế-giúp-chuyển-tin-và-giữ-cài-đặt)
- [7. Cơ sở dữ liệu và ý nghĩa thời gian](#7-cơ-sở-dữ-liệu-và-ý-nghĩa-thời-gian)
  - [7.1. Số liệu mới nhất khác lịch sử ở điểm nào?](#71-số-liệu-mới-nhất-khác-lịch-sử-ở-điểm-nào)
  - [7.2. Những nhóm thông tin được lưu](#72-những-nhóm-thông-tin-được-lưu)
  - [7.3. Dữ liệu của một trạm được nối với nhau ra sao?](#73-dữ-liệu-của-một-trạm-được-nối-với-nhau-ra-sao)
  - [7.4. Phân biệt giờ ghi mẫu, giờ nhận và giờ đang xem](#74-phân-biệt-giờ-ghi-mẫu-giờ-nhận-và-giờ-đang-xem)
  - [7.5. Vì sao giờ lưu lệnh chưa phải giờ bơm thực sự chạy?](#75-vì-sao-giờ-lưu-lệnh-chưa-phải-giờ-bơm-thực-sự-chạy)
  - [7.6. Đọc lại lịch sử và bản sao dữ liệu](#76-đọc-lại-lịch-sử-và-bản-sao-dữ-liệu)
- [8. Đặc tả API REST và kênh WebSocket](#8-đặc-tả-api-rest-và-kênh-websocket)
  - [8.1. Một yêu cầu từ web gồm những gì?](#81-một-yêu-cầu-từ-web-gồm-những-gì)
  - [8.2. Lấy thông tin khác gửi thay đổi như thế nào?](#82-lấy-thông-tin-khác-gửi-thay-đổi-như-thế-nào)
  - [8.3. Các nhóm chức năng web gọi đến máy chủ](#83-các-nhóm-chức-năng-web-gọi-đến-máy-chủ)
  - [8.4. Máy chủ biết người gửi yêu cầu có quyền gì bằng cách nào?](#84-máy-chủ-biết-người-gửi-yêu-cầu-có-quyền-gì-bằng-cách-nào)
  - [8.5. Ví dụ: từ nút Mở van B đến câu trả lời của máy chủ](#85-ví-dụ-từ-nút-mở-van-b-đến-câu-trả-lời-của-máy-chủ)
  - [8.6. Vì sao web tự thay đổi số liệu mà không cần bấm Làm mới?](#86-vì-sao-web-tự-thay-đổi-số-liệu-mà-không-cần-bấm-làm-mới)
  - [8.7. Đọc thông báo lỗi theo việc cần kiểm tra](#87-đọc-thông-báo-lỗi-theo-việc-cần-kiểm-tra)
- [9. Ba phương án tưới đối chứng (A, B, C)](#9-ba-phương-án-tưới-đối-chứng-a-b-c)
  - [9.1. Nhìn nhanh sự khác nhau giữa ba hàng](#91-nhìn-nhanh-sự-khác-nhau-giữa-ba-hàng)
  - [9.2. Hàng A: đến giờ thì tưới](#92-hàng-a-đến-giờ-thì-tưới)
  - [9.3. Hàng B: đất khô thì tưới, đủ ẩm thì nghỉ](#93-hàng-b-đất-khô-thì-tưới-đủ-ẩm-thì-nghỉ)
  - [9.4. Hàng C: xét thêm tình trạng không khí](#94-hàng-c-xét-thêm-tình-trạng-không-khí)
  - [9.5. Đọc trạng thái của các hàng trên web](#95-đọc-trạng-thái-của-các-hàng-trên-web)
  - [9.6. So sánh A/B/C sao cho có ý nghĩa](#96-so-sánh-abc-sao-cho-có-ý-nghĩa)
- [10. Cấu hình thiết bị và công thức tính toán](#10-cấu-hình-thiết-bị-và-công-thức-tính-toán)
  - [10.1. Chọn nhóm cài đặt theo việc cần thay đổi](#101-chọn-nhóm-cài-đặt-theo-việc-cần-thay-đổi)
  - [10.2. Đọc bộ mặc định và đơn vị](#102-đọc-bộ-mặc-định-và-đơn-vị)
  - [10.3. Từ số đọc cảm biến đến độ ẩm đất](#103-từ-số-đọc-cảm-biến-đến-độ-ẩm-đất)
  - [10.4. Tính VPD từ nhiệt độ và độ ẩm không khí](#104-tính-vpd-từ-nhiệt-độ-và-độ-ẩm-không-khí)
  - [10.5. Ước tính lượng nước từ đầu nhỏ giọt và thời gian](#105-ước-tính-lượng-nước-từ-đầu-nhỏ-giọt-và-thời-gian)
  - [10.6. Tính mức chênh lệch nước so với hàng A](#106-tính-mức-chênh-lệch-nước-so-với-hàng-a)
  - [10.7. Kiểm tra lại sau khi thay đổi cài đặt](#107-kiểm-tra-lại-sau-khi-thay-đổi-cài-đặt)
- [11. Bảo mật, xác thực và kiểm soát truy cập](#11-bảo-mật-xác-thực-và-kiểm-soát-truy-cập)
  - [11.1. Ba mức tài khoản dùng để làm gì?](#111-ba-mức-tài-khoản-dùng-để-làm-gì)
  - [11.2. Từ lúc đăng nhập đến lúc được phép thao tác](#112-từ-lúc-đăng-nhập-đến-lúc-được-phép-thao-tác)
  - [11.3. Mật khẩu và mã phiên được giữ ra sao?](#113-mật-khẩu-và-mã-phiên-được-giữ-ra-sao)
  - [11.4. Quyền tài khoản khác điều kiện cho phép tưới](#114-quyền-tài-khoản-khác-điều-kiện-cho-phép-tưới)
  - [11.5. Những điểm đã có và những điểm cần hoàn thiện](#115-những-điểm-đã-có-và-những-điểm-cần-hoàn-thiện)
  - [11.6. Những thông tin cần tách khỏi bản báo cáo và gói chia sẻ](#116-những-thông-tin-cần-tách-khỏi-bản-báo-cáo-và-gói-chia-sẻ)
- [12. Giải thích thuật ngữ](#12-giải-thích-thuật-ngữ)
- [Phụ lục A. Hướng dẫn thao tác và kịch bản vận hành](#phụ-lục-a-hướng-dẫn-thao-tác-và-kịch-bản-vận-hành)

---

## 0. Tóm tắt điều hành (Executive Summary)

Phân hệ Web HMI và Backend VPS đóng vai trò trung tâm điều phối thông tin, trực quan hóa và giám sát nghiên cứu khoa học kỹ thuật cho mô hình tưới nhỏ giọt thông minh đối chứng 3 hàng cây cà chua.

![Sơ đồ 0.1. Kiến trúc tổng thể luồng dữ liệu, điều khiển và sao lưu](./report_images/diagrams/d00_overview.png)

*Sơ đồ 0.1. Đọc từ trái sang phải: thiết bị ngoài vườn gửi số đo qua trạm chuyển tin đến máy chủ, rồi hiện lên web. Yêu cầu điều khiển đi theo chiều ngược lại; hai nhánh bên dưới thể hiện việc lưu bản dữ liệu.*

### 5 Điểm nổi bật về thiết kế web và luồng xử lý

1. **Kiến trúc đồng bộ kép (REST + WebSocket):** Kết hợp khả năng tải nhanh ảnh chụp trạng thái ban đầu qua REST (`/latest`, `/history`) và cơ chế đẩy dữ liệu tức thời qua kênh WebSocket `/ws/sensor_data`, kèm thuật toán tự động kết nối lại sau 4 giây.
2. **Sơ đồ thủy lực SVG tương tác động:** Trực quan hóa toàn bộ đường ống, bơm cấp, van điện từ và 12 chậu cây trên nền đồ họa vector co giãn; tự động đổi màu và hoạt ảnh theo dữ liệu vi thời gian thực.
3. **Phân cấp bảo vệ thao tác hai tầng:** Kiểm tra điều kiện tiên quyết (guard) tại giao diện (khóa nút, cảnh báo mức bồn cạn, cảnh báo không có van mở) kết hợp với bộ lọc thẩm định nghiêm ngặt tại Backend trước khi phát lệnh MQTT.
4. **Hệ thống sao lưu và đối soát dữ liệu độc lập:** Dữ liệu chuỗi thời gian được lưu trữ đồng thời trên SQLite máy chủ, xuất CSV 27 cột theo chuẩn Unicode UTF-8 BOM, và đồng bộ tự động lên Google Drive qua Google Apps Script theo cơ chế con trỏ (cursor) và băm SHA-256 chống trùng lặp.
5. **Chế độ Demo trực quan an toàn:** Tích hợp bộ sinh dữ liệu mô phỏng toán học ngay trong trình duyệt phục vụ nghiên cứu, trưng bày và kiểm thử giao diện mà hoàn toàn không cần kết nối mạng hay gây xáo trộn thiết bị thật ngoài vườn.

---

## 1. Bài toán và yêu cầu thiết kế

### 1.1. Bối cảnh sử dụng

Hệ thống thí nghiệm gồm một nguồn nước cấp (bồn chứa) phục vụ ba nhánh tưới độc lập A, B và C (mỗi nhánh 4 chậu cà chua). Bộ điều khiển biên STM32 kết nối mạng di động 4G qua modem chuyên dụng, liên tục gửi số liệu cảm biến về VPS và chờ lệnh vận hành.

Người vận hành và nhóm nghiên cứu cần theo dõi tình trạng sinh trưởng, độ ẩm đất, thông số vi khí hậu (nhiệt độ, RH, VPD) và lưu lượng tưới mọi lúc, mọi nơi qua máy tính hoặc điện thoại; đồng thời trích xuất được toàn bộ dữ liệu lịch sử để đánh giá hiệu quả tiết kiệm nước giữa ba phương án.

### 1.2. Ma trận yêu cầu chức năng (F01 – F08)

| Mã           | Tên yêu cầu             | Mô tả chức năng                                                                                                 | Tiêu chí nghiệm thu                                           |
| :------------ | :------------------------- | :------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------- |
| **F01** | Giám sát toàn cảnh     | Hiển thị sơ đồ thủy lực, trạng thái bơm, 3 van điện từ, bồn chứa và 12 vị trí chậu cây          | Dữ liệu đồ họa khớp chính xác telemetry nhận gần nhất |
| **F02** | Giám sát môi trường   | Hiển thị độ ẩm đất (4 điểm đo), nhiệt độ lá/không khí, RH, chỉ số VPD, sóng 4G RSSI và giờ RTC | Đầy đủ đơn vị vật lý, cờ báo thiếu dữ liệu         |
| **F03** | Phân quyền điều khiển | Xác thực tài khoản (Guest, User, Admin); hộp thoại xác nhận an toàn trước khi kích hoạt bơm/van       | Khách chỉ được xem; User/Admin mới gửi được lệnh      |
| **F04** | Cấu hình 3 chiến lược | Hàng A theo lịch RTC; Hàng B theo ngưỡng đất; Hàng C bù ngưỡng đất và thể tích theo VPD             | Cấu hình lưu bền vững trên VPS và publish tới broker     |
| **F05** | Truy vết sự kiện        | Nhật ký biến cố tưới, cảnh báo kỹ thuật, lịch sử phát lệnh điều khiển và thao tác tài khoản    | Ghi nhận chính xác mốc thời gian ISO 8601                   |
| **F06** | Phân tích thực nghiệm  | Biểu đồ chuỗi thời gian, thanh so sánh thể tích tiêu thụ A/B/C, xuất dữ liệu CSV chuẩn                | Đầy đủ 27 cột dữ liệu, dấu phân cách chuẩn hóa       |
| **F07** | Trợ giúp tại chỗ       | Tab Hướng dẫn tích hợp 11 chương, hình ảnh chụp giao diện có lớp đánh số tương tác               | Tìm kiếm nhanh thuật ngữ không dấu và tiếng Anh          |
| **F08** | Sao lưu phục hồi        | Worker nền tạo CSV hàng ngày; API chuyên biệt cho Google Apps Script đồng bộ lên Drive                    | Tính lặp an toàn (idempotent), kiểm tra mã băm SHA-256     |

### 1.3. Yêu cầu phi chức năng

- **Tính quan sát minh bạch:** Giao diện phân biệt rõ ràng nguồn dữ liệu đang hiển thị là **Live** (hệ thống thật) hay **Demo** (mô phỏng).
- **Tính tự phục hồi:** Kênh WebSocket tự động dò và nối lại khi mất mạng; REST API định kỳ làm mới để bù đắp các gói tin bị lỡ.
- **Tính toàn vẹn:** Khóa kỹ thuật `device_id` gắn chặt xuyên suốt topic MQTT, bản ghi cơ sở dữ liệu và phiên làm việc trình duyệt.

---

## 2. Lựa chọn công nghệ và lý do

| Thành phần                   | Công nghệ lựa chọn                  | Lý do phù hợp với đề tài                                                                               | Thách thức cần kiểm soát                                             |
| :----------------------------- | :-------------------------------------- | :------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------ |
| **Giao diện HMI**       | React 18, TypeScript, Vite, TailwindCSS | Phân tách component rõ ràng, kiểm soát chặt kiểu dữ liệu, đóng gói static nhẹ tối ưu cho VPS  | Quản lý state bất đồng bộ phức tạp giữa REST và WebSocket       |
| **Đồ họa trực quan** | Lucide Icons, SVG tương tác thuần   | Đồ họa vector sắc nét ở mọi độ phân giải, co giãn tự nhiên, không phụ thuộc thư viện nặng | Phải xử lý thủ công các thuộc tính trợ năng và sự kiện click |
| **Backend API**          | Python 3.10+, FastAPI, Pydantic         | Xử lý bất đồng bộ (asyncio), hiệu năng cao, tự động sinh tài liệu Swagger UI OpenAPI chuẩn      | Phải áp bộ lọc bảo mật chặt trên từng endpoint                   |
| **Truy cập CSDL**       | SQLAlchemy ORM                          | Tương thích đa hệ quản trị, trừu tượng hóa truy vấn, quản lý phiên an toàn                    | Tránh xung đột khóa luồng khi ghi đồng thời                       |
| **Cơ sở dữ liệu**    | SQLite 3                                | Gọn nhẹ, không tốn tài nguyên quản trị, hoàn toàn khép kín trong tệp đơn trên VPS             | Dung lượng tệp tăng dần theo thời gian đo                          |
| **Giao thức IoT**       | Paho MQTT Client, TLS                   | Băng thông cực thấp, phù hợp đường truyền 4G chập chờn, hỗ trợ cờ Retained cho cấu hình      | Cần xử lý QoS 1, kiểm tra trùng lặp gói tin ứng dụng             |
| **Sao lưu đám mây**  | Google Apps Script, Google Drive        | Tách biệt hoàn toàn bản lưu khỏi máy chủ VPS, chi phí 0 đồng, không cần mở cổng nguy hiểm    | Quới hạn thời gian chạy trigger (6 phút) và quota dịch vụ         |

---

## 3. Cách tổ chức hệ thống và giao diện web

Hệ thống được chia thành các phần có nhiệm vụ rõ ràng: **ngoài vườn là nơi đo và tưới, máy chủ là nơi tiếp nhận và lưu thông tin, còn trang web là nơi người dùng theo dõi và thao tác**. Cách tổ chức này giúp dễ hình dung từng phần làm gì và chúng phối hợp với nhau như thế nào.

### 3.1. Các phần chính kết nối với nhau như thế nào?

Thiết bị ngoài vườn liên lạc qua mạng 4G. Thông tin được chuyển đến máy chủ rồi hiển thị trên web; yêu cầu của người dùng được chuyển theo chiều ngược lại. Phần lưu trữ giúp giữ số liệu để xem lại sau này.

![Sơ đồ 3.1. Các phần chính trong hệ thống kết nối với nhau](./report_images/diagrams/d03_1_connections.png)

*Sơ đồ 3.1. Sơ đồ kết nối giữa khu vườn, nơi chuyển tin, máy chủ, trang web và kho sao lưu.*

**Cách đọc sơ đồ:** mũi tên hai chiều thể hiện hai bên có trao đổi thông tin. Trang web làm việc qua máy chủ; bộ điều khiển ngoài vườn là phần trực tiếp tác động đến bơm và van. Việc sao lưu lên Google Drive cần được cài đặt lịch chạy và quyền truy cập.

### 3.2. Mỗi phần đảm nhiệm việc gì?

Việc chia nhiệm vụ giúp tránh nhầm lẫn giữa nơi hiển thị yêu cầu và nơi thực sự điều khiển tưới. Có thể hình dung mỗi phần phụ trách một công việc chính như sau:

![Sơ đồ 3.2. Phân chia nhiệm vụ giữa các thành phần trong hệ thống](./report_images/diagrams/d03_2_roles.png)

*Sơ đồ 3.2. Phân định trách nhiệm giữa 4 thành phần chính trong hệ thống.*

Các khối trong sơ đồ này biểu thị việc chia nhiệm vụ, không phải thứ tự hoạt động. Chẳng hạn, khi bồn cạn, việc ngắt bơm cần được bộ điều khiển xử lý ngay tại vườn; trang web tiếp nhận thông tin để người dùng biết tình trạng. Máy chủ cũng kiểm tra điều kiện từ số liệu gần nhất trước khi chuyển các yêu cầu bật bơm.

### 3.3. Giao diện web được chia thành những khu vực nào?

Trang web được chia thành bốn khu vực chính để người dùng dễ tìm đúng việc cần làm. Phần chọn trạm, chế độ xem và tài khoản được dùng chung; khi đổi khu vực, thông tin vẫn gắn với trạm đang chọn.

![Sơ đồ 3.3. Cấu trúc các khu vực chức năng trên giao diện Web HMI](./report_images/diagrams/d03_3_ui_areas.png)

*Sơ đồ 3.3. Bốn khu vực chính của trang web gắn với thanh điều khiển dùng chung ở đầu trang.*

**Ví dụ:** để kiểm tra hàng B đang dùng bao nhiêu nước, người dùng xem ở **Tổng quan**. Muốn biết trước đó có lần tưới hoặc cảnh báo nào thì mở **Nhật ký**. Việc thay đổi thông số nằm ở **Cài đặt** và phụ thuộc quyền của tài khoản.

Giao diện có hai chế độ: **xem dữ liệu thực** nhận thông tin từ máy chủ và **xem thử** sử dụng số liệu mô phỏng để làm quen. Số liệu trong chế độ xem thử không phản ánh tình trạng ngoài vườn. Ở chế độ thực, khách chưa đăng nhập không được truy cập phần Nhật ký và Cài đặt.

### 3.4. Mã nguồn được chia theo công việc

Các tệp được gom thành ba nhóm để dễ tìm khi cần sửa: nhóm tạo trang web, nhóm xử lý trên máy chủ và nhóm sao lưu lên Google Drive. Trong sơ đồ dưới đây, tên thư mục chỉ dùng để xác định chỗ chứa từng nhóm công việc.

![Sơ đồ 3.4. Tổ chức cây thư mục mã nguồn theo nhóm công việc](./report_images/diagrams/d03_4_code_structure.png)

*Sơ đồ 3.4. Ba nhóm thư mục chính phân chia theo công việc giao diện, máy chủ và sao lưu đám mây.*

Khi sửa cách bố trí hoặc hiển thị, vị trí cần xem là [phần giao diện web](../web-hmi/src). Khi sửa cách nhận số liệu, lưu lịch sử hoặc xử lý yêu cầu điều khiển, vị trí cần xem là [phần máy chủ](../backend). Việc tự động lưu tệp lên Drive nằm trong [phần sao lưu Google Drive](../google-apps-script).

---


## 4. Các luồng hoạt động chính

Trang web phục vụ ba nhu cầu chính: **xem tình hình vườn, gửi yêu cầu tưới và xem lại những gì đã xảy ra**. Các hoạt động được chia thành những luồng nhỏ dưới đây để dễ theo dõi. Mỗi sơ đồ đi theo thứ tự: bắt đầu từ đâu, thông tin đi qua đâu và người dùng nhận được kết quả gì.

Trong phần này, **bộ điều khiển** là mạch STM32 đặt ngoài vườn; **máy chủ** là nơi nhận, lưu số liệu và chuyển yêu cầu giữa vườn với trang web. Các ô xanh lá thể hiện điểm bắt đầu hoặc kết quả, ô xanh dương là bước xử lý, còn ô vàng/đỏ là chỗ kiểm tra điều kiện.

### 4.1. Nhìn nhanh toàn bộ hoạt động

Trang web đóng vai trò như một bảng theo dõi khu vườn từ xa. Số liệu đi từ vườn lên để người dùng quan sát; khi người dùng thao tác, yêu cầu đi theo chiều ngược lại. Máy chủ đứng giữa để chuyển thông tin và lưu lại lịch sử.

![Sơ đồ 4.1. Nhìn nhanh toàn bộ vòng tuần hoàn hoạt động của hệ thống](./report_images/diagrams/d04_1_activity_overview.png)

*Sơ đồ 4.1. Chu trình khép kín giữa giám sát số liệu, điều khiển từ xa và lưu trữ đối chiếu.*

Bảy luồng cụ thể là: **nhận số liệu từ vườn → mở web để xem → gửi yêu cầu điều khiển → đặt lại số lít hiển thị → đổi cài đặt → đăng nhập để thao tác → sao lưu để xem lại**. Đây là những việc liên quan với nhau, không phải bảy bước bắt buộc phải thực hiện lần lượt.

---

### 4.2. Luồng 1: Từ số đo ngoài vườn đến màn hình theo dõi

Khi có số đo mới, bộ điều khiển gửi thông tin từ vườn về máy chủ qua mạng 4G. Máy chủ lưu lại rồi chuyển cho trang web, để người dùng xem được độ ẩm đất, nhiệt độ, lượng nước và trạng thái bơm, van.

![Sơ đồ 4.2. Luồng 1: Từ số đo ngoài vườn đến màn hình theo dõi](./report_images/diagrams/d04_2_flow1_telemetry.png)

*Sơ đồ 4.2. Hành trình số đo định kỳ và nhánh cảnh báo sự cố tức thời từ vườn lên màn hình Web.*

**Ví dụ dễ hình dung:** khi đất ở hàng B khô hơn, số đo mới được gửi lên và biểu đồ trên web thay đổi theo. Nếu lâu không có số liệu mới, người dùng cần xem thời gian cập nhật gần nhất; các con số còn trên màn hình có thể là số liệu cũ.

---

### 4.3. Luồng 2: Khi người dùng mở trang web

Khi người dùng mở trang, web lấy số liệu đã lưu để có thông tin hiển thị ngay, đồng thời mở kết nối để nhận các thay đổi tiếp theo. Trong lúc sử dụng, web cũng hỏi lại máy chủ mỗi 30 giây để bổ sung thông tin có thể bị bỏ lỡ.

![Sơ đồ 4.3. Luồng 2: Khi người dùng mở trang web hoặc chuyển trạm theo dõi](./report_images/diagrams/d04_3_flow2_open_web.png)

*Sơ đồ 4.3. Cơ chế tải dữ liệu nền, duy trì kết nối trực tuyến và tự động nối lại khi gián đoạn.*

**Điểm cần phân biệt:** web còn liên lạc được với máy chủ chưa có nghĩa là thiết bị ngoài vườn vẫn đang gửi số liệu. Vì vậy, cần xem cả tình trạng kết nối của trang web và thời điểm máy chủ nhận tin gần nhất từ vườn.

---

### 4.4. Luồng 3: Từ thao tác trên web đến yêu cầu điều khiển ngoài vườn

Ví dụ, người dùng muốn bật bơm. Yêu cầu này cần được kiểm tra quyền thao tác và các điều kiện như bồn còn nước, đã có van mở hay chưa, trước khi được chuyển xuống vườn. Sau khi gửi, người dùng theo dõi trạng thái mới do thiết bị báo về.

![Sơ đồ 4.4. Luồng 3: Từ thao tác trên web đến yêu cầu điều khiển ngoài vườn](./report_images/diagrams/d04_4_flow3_command.png)

*Sơ đồ 4.4. Các chốt kiểm tra phân quyền và an toàn vận hành trước khi phát lệnh điều khiển xuống vườn.*

**Cách đọc kết quả:** “đã gửi yêu cầu” mới cho biết yêu cầu đã được đưa lên đường truyền. Muốn biết thiết bị đang báo trạng thái gì thì phải xem số liệu mới gửi về; muốn khẳng định bơm chạy và nước thực sự đến cây thì cần kiểm tra ngoài vườn. Hiện phần mềm chưa theo dõi đầy đủ phản hồi cho từng lệnh riêng lẻ.

---

### 4.5. Luồng 4: Đặt lại số lít nước hiển thị về 0

Khi muốn bắt đầu theo dõi một đợt mới, người dùng có thể đặt lại số lít của một hàng hoặc cả ba hàng. Máy chủ ghi nhớ số đang có làm mốc để web hiển thị về 0 ngay, đồng thời gửi yêu cầu đặt lại bộ đếm xuống vườn. Hai việc này cần được phân biệt vì thiết bị có thể chưa nhận được yêu cầu.

![Sơ đồ 4.5. Luồng 4: Đặt lại số lít nước hiển thị về 0](./report_images/diagrams/d04_5_flow4_reset_water.png)

*Sơ đồ 4.5. Cơ chế lưu mốc bù phần mềm kết hợp gửi lệnh đặt lại bộ đếm xuống vi điều khiển.*

**Ví dụ:** lúc đặt lại, số đo đang là **12 lít**. Nếu bộ điều khiển chưa đặt lại và tiếp tục đếm đến **15 lít**, web lấy 15 − 12 để hiển thị **3 lít**. Khi số đếm từ vườn được đặt về 0 và gửi lên thấp hơn mốc cũ, máy chủ bỏ mốc đó để tính tiếp theo số mới.

**Lưu ý khi xem lại:** tệp sao lưu đã tạo trước thao tác này có thể vẫn giữ số cũ, vì bản sao lưu bổ sung chủ yếu lấy các số đo mới.

---

### 4.6. Luồng 5: Thay đổi cài đặt tưới

Người quản trị có thể sửa các thông số như ngưỡng độ ẩm và thời gian tưới, rồi bấm lưu. Máy chủ lưu bản cài đặt và gửi xuống thiết bị. Nếu bản gửi đã được nơi chuyển tin giữ lại thành công, thiết bị sẽ nhận được khi kết nối lại.

![Sơ đồ 4.6. Luồng 5: Thay đổi và đồng bộ bộ thông số cài đặt tưới](./report_images/diagrams/d04_6_flow5_config.png)

*Sơ đồ 4.6. Lưu trữ cấu hình tại máy chủ và đồng bộ xuống thiết bị qua cơ chế giữ bản tin mới nhất (Retain).*

**Ba mốc dễ nhớ:** đang sửa trên màn hình → đã lưu trên máy chủ → thiết bị đã nhận và áp dụng. Phần web hiện chưa nhận được xác nhận riêng để đối chiếu chính xác bản cài đặt nào đang được thiết bị sử dụng, nên thông báo lưu thành công chưa đủ để khẳng định thông số ngoài vườn đã thay đổi.

---

### 4.7. Luồng 6: Đăng nhập để được thao tác

Việc xem thông tin và điều khiển được phân theo quyền của tài khoản. Khách có thể xem phần thông tin được mở; người có tài khoản vận hành được gửi yêu cầu điều khiển; quản trị viên được thay đổi cài đặt hệ thống.

![Sơ đồ 4.7. Luồng 6: Đăng nhập và kiểm tra phân quyền khi thao tác](./report_images/diagrams/d04_7_flow6_auth.png)

*Sơ đồ 4.7. Quy trình xác thực đăng nhập và kiểm tra quyền hạn trên từng yêu cầu gửi lên máy chủ.*

Việc kiểm tra quyền được thực hiện ở máy chủ mỗi khi nhận yêu cầu cần bảo vệ. Nhờ vậy, chỉ nhìn thấy hoặc mở được một nút trên màn hình chưa đủ để thực hiện thao tác nếu tài khoản không có quyền.

---

### 4.8. Luồng 7: Giữ lại dữ liệu để xem và đối chiếu

Số liệu được giữ lại để so sánh lượng nước giữa ba hàng cây và xem lại quá trình tưới. Từ số liệu đã lưu trên máy chủ, phần mềm có hai hướng tạo bản sao: xuất tệp ngay tại máy chủ và lấy thêm số liệu mới để lưu lên Google Drive.

![Sơ đồ 4.8. Luồng 7: Giữ lại dữ liệu theo hai hướng độc lập để xem và đối chiếu](./report_images/diagrams/d04_8_flow7_backup.png)

*Sơ đồ 4.8. Hai nhánh sao lưu dữ liệu độc lập: xuất CSV định kỳ trên VPS và đồng bộ tăng dần lên Google Drive.*

Nhánh Google Drive chạy tự động khi đã cài đặt lịch chạy và quyền truy cập. Có mã sao lưu chưa đủ để biết bản sao đang được cập nhật; cần xem tệp thực tế và thời điểm sao lưu gần nhất. Bản sao số liệu đo cũng chưa thay thế được bản sao đầy đủ để khôi phục toàn bộ hệ thống.

---


## 5. Thiết kế giao diện Web HMI

Trang web là nơi tập trung các công việc thường ngày của người sử dụng: **xem tình hình vườn, điều khiển tưới, điều chỉnh thông số, xem lại lịch sử và lấy số liệu phục vụ so sánh**. Các chức năng được bố trí theo từng khu vực để có thể bắt đầu từ việc quan sát nhanh, sau đó mở phần chi tiết khi cần.

Phần này mô tả các chức năng có trong mã giao diện được đối chiếu ngày 16/11/2026. Các ảnh là ảnh minh họa đã lưu của dự án; tên trạm, số đo, thời gian và trạng thái trong ảnh phản ánh thời điểm chụp, không phải tình trạng hiện tại ngoài vườn.

**Cách đọc nhanh:** xem hình có đánh số trước để tìm vị trí nút và ý nghĩa từng vùng; phần chữ bên dưới giải thích thêm khi cần. Có thể mở [bộ 25 hình chỉ dẫn](./report_images/section5/index.html) để xem riêng từng hình ở kích thước lớn.

### 5.1. Bố cục chung và cách tìm chức năng

Giao diện gồm thanh điều hướng, thanh công cụ dùng chung và vùng nội dung chính. Trên máy tính, thanh điều hướng đặt bên cạnh để chuyển nhanh giữa các khu vực. Trên màn hình nhỏ, các khối được sắp xếp lại để ưu tiên nội dung đang xem.

![Tìm đúng khu vực trên trang web](./report_images/section5/s5_01.png)

*Hình 5.1. Tìm đúng khu vực trên trang web. [Mở ảnh lớn](./report_images/section5/s5_01.png).*

| Khu vực | Công việc chính | Khi nào cần mở? |
| :--- | :--- | :--- |
| **Giám sát và điều khiển / Tổng quan** | Xem sơ đồ vườn, số đo, trạng thái bơm và van; thao tác tưới; xem biểu đồ và so sánh nước | Khi bắt đầu theo dõi hoặc vận hành trạm |
| **Nhật ký** | Xem sự kiện tưới, cảnh báo, các yêu cầu đã gửi và hoạt động tài khoản | Khi cần biết việc gì đã xảy ra hoặc đối chiếu một thao tác |
| **Cài đặt** | Xem hoặc sửa thông số theo quyền; quản lý thiết bị, tài khoản và tệp sao lưu | Khi cần thay đổi cách vận hành hoặc chuẩn bị một đợt theo dõi |
| **Hướng dẫn sử dụng** | Tra cứu từng thao tác, xem ảnh chú thích và giải thích từ ngữ | Khi chưa rõ một nút, một chỉ số hoặc cách xử lý tình huống |

Nhật ký và Cài đặt được mở theo quyền của tài khoản. Khi chưa đăng nhập hoặc chỉ có quyền khách, người dùng vẫn có thể xem phần giám sát và hướng dẫn nhưng không được gửi yêu cầu điều khiển.

### 5.2. Chọn trạm và đọc thanh trạng thái

Danh sách trạm ở đầu trang xác định thiết bị mà người dùng đang xem. Khi đổi trạm, phần mềm lấy lại số liệu và lịch sử tương ứng; các thao tác tiếp theo cũng hướng đến trạm đã chọn. Tên hiển thị giúp dễ nhận biết, còn mã thiết bị dùng để phân biệt các trạm, kể cả khi chúng có tên giống nhau.

![Đọc thanh trạng thái trước khi thao tác](./report_images/section5/s5_02.png)

*Hình 5.2. Đọc thanh trạng thái trước khi thao tác. [Mở ảnh lớn](./report_images/section5/s5_02.png).*

Các thông tin và nút dùng chung gồm:

- **Trạng thái thiết bị:** cho biết trạm đang được hệ thống ghi nhận là có kết nối, mất kết nối hoặc đang chờ thông tin. Cần đọc cùng thời điểm nhận số liệu gần nhất.
- **Chất lượng sóng 4G:** thể hiện mức sóng từ thông tin thiết bị gửi lên khi có. Một nhãn trạng thái chung không thay thế được trị số sóng nếu thiết bị chưa gửi trị số đó.
- **Làm mới:** yêu cầu máy chủ trả lại số liệu hiện có. Nút này không phải lệnh bắt cảm biến ngoài vườn đo ngay một mẫu mới.
- **Tóm tắt:** mở bảng báo cáo ngắn về tình hình trạm.
- **Tài khoản:** mở cửa sổ đăng nhập hoặc thông tin phiên đang sử dụng; có nút đăng xuất bên cạnh khi đã đăng nhập.
- **Sáng/Tối và VI/EN:** thay đổi cách hiển thị và ngôn ngữ của các nhãn đã có bản dịch.
- **Dừng khẩn cấp:** mở xác nhận để gửi yêu cầu dừng toàn bộ khi tài khoản có quyền vận hành.

Trước khi gửi một yêu cầu xuống vườn, cần xác định đúng ba thông tin trên giao diện: **đang ở Live, đã chọn đúng trạm và đang dùng đúng quyền tài khoản**.

### 5.3. Đăng nhập, đăng ký và quyền sử dụng

Cửa sổ tài khoản có hai phần **Đăng nhập** và **Đăng ký (Guest)**. Người đã có tài khoản nhập tên đăng nhập và mật khẩu. Người mới có thể nhập thêm tên hiển thị để tạo tài khoản khách; việc đăng ký chưa tự cấp quyền điều khiển.

![Đăng nhập để sử dụng đúng quyền](./report_images/section5/s5_03.png)

*Hình 5.3a. Đăng nhập để sử dụng đúng quyền. [Mở ảnh lớn](./report_images/section5/s5_03.png).*

Sau khi đăng nhập thành công, giao diện chuyển sang Live và hiển thị tên cùng bậc quyền. Những chức năng bị khóa trước đó được mở theo quyền thực tế của tài khoản.

![Đăng ký mới chỉ tạo tài khoản khách](./report_images/section5/s5_03b.png)

*Hình 5.3b. Đăng ký mới chỉ tạo tài khoản khách. [Mở ảnh lớn](./report_images/section5/s5_03b.png).*

| Bậc quyền | Có thể sử dụng | Phần bị giới hạn |
| :--- | :--- | :--- |
| **Khách — Guest** | Xem giám sát và hướng dẫn | Không gửi lệnh; không mở Nhật ký và Cài đặt trong chế độ thực |
| **Vận hành — User** | Điều khiển bơm, van và chế độ tưới; dừng toàn bộ; xóa cờ lỗi; đồng bộ giờ; xem nhật ký và thông số | Không chỉnh và gửi bộ thông số điều khiển của thiết bị; không quản trị tài khoản |
| **Quản trị — Admin** | Có quyền vận hành, chỉnh thông số, quản lý tài khoản và các chức năng quản trị thiết bị | Các yêu cầu vẫn phải qua kiểm tra của máy chủ và điều kiện vận hành tương ứng |

Khi nhập sai thông tin, cửa sổ hiển thị lỗi để người dùng sửa lại. Khi phiên đăng nhập không còn hợp lệ, yêu cầu cần quyền có thể bị từ chối và người dùng cần đăng nhập lại. Đăng xuất đưa giao diện về quyền khách.

### 5.4. Bảng tóm tắt tình hình trạm

Nút **Tóm tắt** giúp đọc nhanh tình hình mà không cần lần lượt mở từng biểu đồ. Cửa sổ tổng hợp thông tin của trạm đang chọn, gồm lượng nước các hàng, độ ẩm đất, không khí, trạng thái bơm và bồn, số lần tưới được ghi nhận cùng các cảnh báo đang có.

![Đọc nhanh bảng tóm tắt](./report_images/section5/s5_04.png)

*Hình 5.4. Đọc nhanh bảng tóm tắt. [Mở ảnh lớn](./report_images/section5/s5_04.png).*

Người vừa quay lại trang có thể đọc phần báo cáo trước, kiểm tra các ô trạng thái rồi bấm nút vào sơ đồ giám sát. Nội dung tóm tắt phụ thuộc số liệu và lịch sử mà phần mềm đang có; nếu trạm lâu chưa gửi tin thì bảng này cũng có thể đang mô tả tình trạng cũ.

### 5.5. Sơ đồ vườn và các vị trí có thể tương tác

Sơ đồ đặt bồn nước và bơm chung ở phía cấp nước, sau đó chia thành ba nhánh A, B và C. Mỗi nhánh có một van và bốn chậu, tổng cộng 12 chậu. Ký hiệu **B-3** có nghĩa là chậu số 3 của hàng B, giúp đối chiếu vị trí trên web với ngoài vườn.

![Nhận diện các điểm trên sơ đồ vườn](./report_images/section5/s5_05.png)

*Hình 5.5. Nhận diện các điểm trên sơ đồ vườn. [Mở ảnh lớn](./report_images/section5/s5_05.png).*

Sơ đồ có các điểm tương tác chính:

- **Bơm:** bấm để yêu cầu bật hoặc tắt trong chế độ thủ công, khi đủ quyền và điều kiện.
- **Van của từng hàng:** bấm để yêu cầu mở hoặc đóng nhánh tương ứng.
- **Cảm biến đất:** mở cửa sổ xem số đo, vị trí, ngưỡng và mốc hiệu chuẩn.
- **Cảm biến không khí:** xem nhiệt độ, độ ẩm không khí và chỉ số VPD của trạm.
- **Đầu nhỏ giọt:** xem định mức nước của đúng chậu và chỉnh giá trị khi được phép.
- **Vị trí thông tin nước của hàng:** xem tổng định mức của bốn chậu, nước tích lũy và giới hạn tưới.

Màu sắc và chuyển động giúp nhận biết trạng thái nhanh:

| Biểu hiện trên sơ đồ | Cách hiểu |
| :--- | :--- |
| Bơm đứng yên, van đóng | Phần mềm đang ghi nhận hệ thống không tưới qua các nhánh đó |
| Van mở nhưng bơm dừng | Nhánh đã mở và đang chờ bơm; mở van chưa có nghĩa là đang cấp nước |
| Bơm chuyển động, nhánh mở có hiệu ứng dòng nước | Giao diện minh họa trạng thái tưới từ thông tin đang nhận được |
| Bồn đổi sang trạng thái cạn | Trạm báo tín hiệu bồn thiếu nước; cần đối chiếu với phao và nước thực tế |
| Hàng tưới có nhãn khóa lỗi | Phần mềm đang ghi nhận hàng đó bị khóa và cần kiểm tra nguyên nhân |

Hình động mô tả trạng thái phần mềm, không phải hình ảnh trực tiếp hay phép đo độc lập chứng minh nước đã đến từng chậu.

### 5.6. Xem chi tiết cảm biến và đầu nhỏ giọt

Thay vì đưa toàn bộ thông tin lên sơ đồ, giao diện mở một cửa sổ riêng khi người dùng chọn điểm cần xem. Cách này giữ màn hình chính gọn nhưng vẫn cho phép tìm hiểu sâu từng vị trí.

![Xem rõ một cảm biến đất](./report_images/section5/s5_06.png)

*Hình 5.6. Xem rõ một cảm biến đất. [Mở ảnh lớn](./report_images/section5/s5_06.png).*

**Cảm biến đất:** cửa sổ cho biết mã cảm biến, hàng và chậu lắp đặt, độ ẩm hiện tại, độ ẩm trung bình của hàng, ngưỡng bật/ngắt và hai mốc quy đổi Khô/Ướt. Bốn vị trí được mô tả là **B-1, B-3, C-1 và C-3**; không có số đo độ ẩm đất riêng cho cả 12 chậu.

**Không khí tại vườn:** hiển thị nhiệt độ, độ ẩm không khí và VPD. VPD là chỉ số tính từ nhiệt độ và độ ẩm để mô tả mức thiếu hụt hơi nước của không khí, được dùng trong cách tưới của hàng C.

**Đầu nhỏ giọt:** hiển thị mã chậu và định mức theo lít/giờ. Giá trị được nhập riêng cho từng đầu, chẳng hạn A-1 và A-2 có thể có định mức khác nhau. Người có quyền chỉnh cấu hình có thể cập nhật; cần theo dõi kết quả lưu và gửi thông số.

**Thông tin nước của cả hàng:** cộng định mức bốn chậu, quy đổi sang lít/phút, đồng thời cho biết số lít tích lũy, trạng thái van và mục tiêu hoặc giới hạn đang đặt. Cửa sổ cũng có đường dẫn sang cài đặt hoặc mở biểu đồ chi tiết khi phù hợp với nội dung đang xem.

### 5.7. Điều khiển tưới thủ công theo từng hàng

Ba thẻ A/B/C nằm dưới sơ đồ giúp xem và thao tác riêng từng hàng. Mỗi thẻ có tên phương pháp tưới, thông số liên quan, lượng nước, trạng thái nhánh cùng nút **Mở van** và **Đóng van**. Hàng B/C còn có số đo từng cảm biến và giá trị trung bình tương ứng.

![Tưới thủ công: mở van trước, bật bơm sau](./report_images/section5/s5_07.png)

*Hình 5.7. Tưới thủ công: mở van trước, bật bơm sau. [Mở ảnh lớn](./report_images/section5/s5_07.png).*

Ví dụ thao tác chỉ tưới hàng B:

1. Đăng nhập bằng User hoặc Admin, chọn đúng trạm và chuyển sang **THỦ CÔNG**.
2. Kiểm tra số liệu còn mới và bồn có nước; bấm **Mở van** ở hàng B hoặc chọn van B trên sơ đồ.
3. Đọc và xác nhận yêu cầu nếu cửa sổ xác nhận đang được bật.
4. Khi dữ liệu mới cho thấy đã có van mở, bấm biểu tượng bơm để yêu cầu chạy.
5. Theo dõi trạng thái mới và kiểm tra nước cấp ngoài vườn khi đánh giá vận hành thực tế.
6. Khi kết thúc, yêu cầu **tắt bơm**, sau đó **đóng van B** và kiểm tra lại cả hai trạng thái.

Tắt bơm riêng không có nghĩa là các van đã đóng. Ngược lại, thao tác mở van cũng chưa tự chứng minh bơm đang chạy. Giao diện khóa thao tác tay khi đang AUTO, khóa yêu cầu mở khi bồn cạn hoặc chưa rõ trạng thái bồn trong Live, và tránh gửi lại thao tác trùng với trạng thái hiện có.

### 5.8. Xác nhận thao tác và dừng toàn bộ

Tùy chọn **Hỏi xác nhận trước khi bật/tắt Van & Bơm** nằm trong Cài đặt. Khi bật, cửa sổ nhắc lại hành động và hàng tưới để người dùng kiểm tra trước khi gửi. Khi tắt, các thao tác tương ứng được gửi ngay; tùy chọn này được ghi nhớ trên trình duyệt.

![Đọc lại yêu cầu trước khi xác nhận](./report_images/section5/s5_08.png)

*Hình 5.8. Đọc lại yêu cầu trước khi xác nhận. [Mở ảnh lớn](./report_images/section5/s5_08.png).*

Nút **Dừng khẩn cấp / E-STOP** dùng để gửi yêu cầu ngắt bơm và đóng cả ba van. Nút này vẫn yêu cầu xác nhận riêng, kể cả khi đã tắt hỏi xác nhận cho bơm và van. Tài khoản khách hoặc lúc giao diện đang xử lý một yêu cầu không được gửi thao tác này.

Đây là yêu cầu dừng qua mạng nên kết quả còn phụ thuộc đường truyền và thiết bị. Khi có sự cố thực tế cần ngắt ngay tại vườn, việc ngắt vật lý tại chỗ vẫn phải thực hiện theo quy trình vận hành.

### 5.9. Chuyển chế độ tự động và theo dõi ba cách tưới

Nút chọn **AUTO / THỦ CÔNG** đặt ở vùng giám sát để người vận hành biết hệ thống đang nhận thao tác tay hay chạy theo bộ thông số tự động. Khi gửi yêu cầu đổi chế độ, cần đợi dữ liệu mới từ trạm để đối chiếu trạng thái.

![Đọc riêng trạng thái của A, B và C](./report_images/section5/s5_09.png)

*Hình 5.9. Đọc riêng trạng thái của A, B và C. [Mở ảnh lớn](./report_images/section5/s5_09.png).*

| Hàng cây | Cách tưới được trình bày trên web | Thông tin cần chú ý khi theo dõi |
| :--- | :--- | :--- |
| **A — Hẹn giờ** | Chọn 1–24 lần/ngày, đặt giờ riêng từng lần; mục tiêu theo thể tích hoặc thời lượng đã chọn | Giờ thiết bị, số lần/ngày, các mốc tưới, số lít hoặc số giây mỗi đợt, giới hạn thời gian |
| **B — Độ ẩm đất** | Dùng độ ẩm trung bình của B-1/B-3 để xét bắt đầu và kết thúc tưới, kết hợp giới hạn của từng đợt | Hai số đo đất, ngưỡng thấp/cao, thể tích mục tiêu và thời gian nghỉ thấm |
| **C — Đất và không khí** | Kết hợp độ ẩm C-1/C-3 với VPD để điều chỉnh ngưỡng và lượng nước khi không khí nóng khô | Số đo đất, nhiệt độ/độ ẩm không khí, ngưỡng VPD và mức bù đã đặt |

Thẻ trạng thái có thể cho biết van đang đóng, van mở chờ bật bơm, đang tưới, đang nghỉ thấm hoặc bị khóa lỗi. **Nghỉ thấm** là khoảng chờ để nước ngấm vào đất trước khi đánh giá lượt tiếp theo, nên van đang đóng trong giai đoạn này chưa có nghĩa là hệ thống ngừng làm việc.

Phần web cung cấp cách chỉnh và theo dõi; quyết định tưới ngoài vườn còn phụ thuộc chương trình đang nạp trong bộ điều khiển. Cách tính và điều kiện của ba phương án được trình bày riêng ở Mục 9.

### 5.10. Theo dõi lượng nước, so sánh A/B/C và đặt lại bộ đếm

Mỗi hàng có số lít tích lũy riêng. Khối so sánh đặt ba hàng cạnh nhau, dùng màu phân biệt và lấy hàng A làm mốc để tính mức dùng ít hơn hoặc nhiều hơn của B/C.

![So sánh lượng nước trên cùng mốc theo dõi](./report_images/section5/s5_10.png)

*Hình 5.10. So sánh lượng nước trên cùng mốc theo dõi. [Mở ảnh lớn](./report_images/section5/s5_10.png).*

Các chức năng gồm:

- **Xem số lít của từng hàng:** dùng để biết lượng nước phần mềm đang ghi nhận cho A, B và C.
- **Xem chênh lệch tương đối:** nhãn tiết kiệm hoặc dùng nhiều hơn giúp so sánh với A khi có mốc tính phù hợp.
- **Xem xu hướng tích lũy:** mở biểu đồ nước để đặt ba đường A/B/C trên cùng một thang đo và so sánh theo thời gian.
- **Đặt lại từng hàng:** biểu tượng cạnh số lít đặt lại bộ đếm của hàng được chọn.
- **Đặt lại tổng:** vị trí Tổng nước trên sơ đồ có thể yêu cầu đặt lại cho cả ba hàng.

**Ví dụ cách đọc:** nếu A đang là 10 lít và B là 8 lít trong cùng một đợt theo dõi, B dùng ít hơn A 20%. Con số này chỉ mô tả lượng nước được ghi nhận, chưa chứng minh hiệu quả sinh trưởng hoặc năng suất của cách tưới đó.

Khi so sánh, các hàng cần được theo dõi trên cùng khoảng thời gian và mốc bộ đếm tương ứng. Nếu vừa đặt lại riêng một hàng thì số tích lũy của hàng đó không còn cùng mốc với hai hàng còn lại. Cơ chế đặt lại được giải thích ở Mục 4.5.

Hệ thống hiện tại **không dùng cảm biến lưu lượng**. Lưu lượng hiển thị được tính từ định mức các đầu nhỏ giọt; số lít nước được **ước tính từ định mức và thời gian tưới**, không phải số đo trực tiếp từ dòng nước. Khi đánh giá sai số hoặc kiểm tra nước có đến cây hay không, cần đong và quan sát thực tế ngoài vườn.

### 5.11. Biểu đồ nhanh và cửa sổ phân tích chi tiết

Biểu đồ gọn trên màn hình Tổng quan cho phép chuyển giữa ba nhóm: **Độ ẩm đất**, **Không khí và bốc hơi**, **Nước theo hàng**. Người dùng xem xu hướng gần đây rồi bấm **Phóng to chi tiết** khi cần đọc từng thời điểm.

![Dùng biểu đồ chi tiết để đọc từng thời điểm](./report_images/section5/s5_11.png)

*Hình 5.11. Dùng biểu đồ chi tiết để đọc từng thời điểm. [Mở ảnh lớn](./report_images/section5/s5_11.png).*

Cửa sổ chi tiết có bốn nhóm thông tin:

| Nhóm biểu đồ | Các thông tin có thể đối chiếu |
| :--- | :--- |
| **Độ ẩm đất** | Bốn cảm biến, trung bình hàng B/C và các đường ngưỡng tưới |
| **Không khí và VPD** | Nhiệt độ, độ ẩm không khí, VPD, ngưỡng VPD; có lựa chọn xem điểm sương ước tính |
| **Nước theo hàng** | Ba đường nước tích lũy A/B/C và tổng lượng nước |
| **Bơm và thiết bị** | Trạng thái bơm, các van và thông tin thiết bị theo thời gian |

Người dùng có thể:

1. Chọn khung **1 giờ, 3 giờ, 6 giờ, 12 giờ, 24 giờ hoặc Toàn bộ**.
2. Bật/tắt các đường để tập trung vào nhóm cần xem, chẳng hạn chỉ giữ trung bình B và C.
3. Di chuột hoặc chạm lên biểu đồ để đọc giá trị tại một mốc thời gian.
4. Xem các ô **nhỏ nhất, lớn nhất, trung bình và gần nhất** trong nhóm số liệu đang phân tích.
5. Mở **bảng số liệu chi tiết** để xem các giá trị theo dòng thay cho đường vẽ.
6. Bấm **Xuất CSV** để lấy các mẫu trong tập dữ liệu đang xem, hoặc đóng bằng nút đóng và phím Escape.

Bộ lọc thời gian hoạt động trên số liệu đã được tải vào giao diện và lấy mốc từ mẫu mới nhất đang có. Chọn 24 giờ không tự bảo đảm đã lấy đủ 24 giờ lịch sử từ máy chủ. Khi quá ít điểm trong khoảng chọn, phần mềm có thể hiển thị thêm các mẫu gần nhất; cần đọc trục thời gian và số điểm thực tế. Muốn lấy một khoảng lịch sử xác định từ máy chủ, dùng chức năng ở Mục 5.17.

### 5.12. Nhật ký tưới, lịch sử lệnh và hoạt động tài khoản

Nhật ký giúp trả lời ba câu hỏi khác nhau: **thiết bị đã báo việc gì, người dùng đã yêu cầu gì và tài khoản đã làm gì**. Các thông tin được chia thành các khối riêng để tránh xem một yêu cầu đã gửi như một lần tưới đã hoàn tất.

![Tìm sự kiện tưới và yêu cầu đã gửi](./report_images/section5/s5_12.png)

*Hình 5.12. Tìm sự kiện tưới và yêu cầu đã gửi. [Mở ảnh lớn](./report_images/section5/s5_12.png).*

- **Sự kiện tưới:** xem thời gian, hàng liên quan, loại sự kiện, lượng nước khi có và lý do được ghi nhận. Bộ lọc cho phép xem tất cả hoặc chỉ A, B, C.
- **Lịch sử lệnh điều khiển:** xem hành động đã yêu cầu, hàng đích, người thực hiện khi có thông tin, thời gian và trạng thái gửi. Mục này hữu ích khi đã bấm nút nhưng chưa thấy thay đổi ở trạm.
- **Hoạt động tài khoản:** hiển thị các bản ghi như đăng nhập, tạo tài khoản và những thao tác mà máy chủ có lưu. Khối này xuất hiện khi có dữ liệu, không phải danh sách bảo đảm ghi lại mọi hành động trên trình duyệt.
- **Bản tin gốc từ thiết bị:** chỉ hiển thị cho Admin trong Live. Có thể lọc nhóm số liệu, sự kiện, trạng thái hoặc tất cả; mở từng bản tin để xem nội dung và thời điểm nhận.

Một vùng nhật ký trống chỉ có nghĩa là chưa có bản ghi trong tập đang được trả về hoặc phù hợp với bộ lọc. Không nên từ đó kết luận thiết bị chưa từng hoạt động.

### 5.13. Cảnh báo và xử lý cờ lỗi

Cảnh báo được đưa lên vùng thông báo để người dùng nhận biết khi đang ở màn hình khác. Màn hình Nhật ký giữ phần thông tin liên quan để xem lại sự việc và thời gian xảy ra. Với cấu hình hiện tại (hệ thống không lắp công tắc phao và cảm biến lưu lượng), các tình huống cần theo dõi gồm tưới chạm giới hạn thời gian tối đa, cờ báo trạng thái và thiết bị ngừng gửi số liệu.

Các thao tác cần phân biệt:

- **Đọc cảnh báo:** xem loại lỗi, hàng bị ảnh hưởng và nội dung mô tả trước khi chọn hành động.
- **Xem Nhật ký:** tìm các sự kiện cùng thời điểm để biết trước đó có yêu cầu mở van, bật bơm hoặc đổi chế độ hay không.
- **Ẩn tạm thông báo:** thu gọn phần nhắc trên màn hình; thông tin vẫn có thể xem trong Nhật ký. Việc ẩn không xử lý nguyên nhân.
- **Xóa lỗi trên STM32:** gửi yêu cầu xóa cờ lỗi để thiết bị có thể được đánh giá lại sau khi nguyên nhân đã được xử lý. Cần đợi phản hồi mới để biết trạng thái tiếp theo.

Do không có cảm biến lưu lượng, hệ thống không có phép đo dòng nước để tự xác nhận tắc ống hoặc không có nước chảy. Số lít ước tính vẫn có thể tăng theo thời gian tưới ngay cả khi đường ống gặp sự cố. Vì vậy, kiểm tra cấp nước cần đối chiếu bồn, bơm, van và nước ra tại đầu nhỏ giọt ngoài vườn.

### 5.14. Cài đặt thông số tưới cho từng hàng

Khu vực Cài đặt gom các thông số theo A/B/C để tránh sửa nhầm phương án. User được xem bộ thông số; Admin mới được chỉnh và gửi thông số điều khiển. Đơn vị được ghi cạnh từng ô để phân biệt phần trăm, lít, giây và kPa.

![Chỉnh đúng cột của từng phương án tưới](./report_images/section5/s5_14.png)

*Hình 5.14. Chỉnh đúng cột của từng phương án tưới. [Mở ảnh lớn](./report_images/section5/s5_14.png).*

**Hàng A — tưới theo giờ:** chọn số lần tưới trong ngày (1–24), sau đó đặt giờ riêng từng lần; chọn dừng theo thể tích hoặc theo thời lượng; nhập số lít hay số giây tương ứng và giới hạn thời gian tối đa. Khi đổi cách dừng, ô nhập chính đổi theo lựa chọn để người dùng không nhầm lít với giây. Web và backend từ chối giờ trùng hoặc sai định dạng. Lịch chạy theo RTC của thiết bị khi ở AUTO; cần cập nhật firmware để thực hiện nhiều hơn 2 mốc. Các ảnh chụp trước thay đổi vẫn thể hiện giao diện 2 lịch cũ.

**Hàng B — tưới theo đất:** đặt ngưỡng thấp để xét bắt đầu, ngưỡng cao để xét dừng, thể tích tối đa mỗi đợt, thời gian nghỉ thấm và thời gian chạy tối đa. Hai ngưỡng cần có khoảng cách phù hợp để hệ thống không liên tục bật/tắt quanh cùng một mức.

**Hàng C — kết hợp đất và không khí:** có các thông số nền tương tự B, đồng thời bổ sung ngưỡng VPD, mức cộng vào ngưỡng độ ẩm và hệ số tăng lượng nước khi đạt điều kiện nóng khô.

| Nhóm thông số | Ý nghĩa khi sử dụng |
| :--- | :--- |
| Ngưỡng thấp/cao (%) | Hai mức xét bắt đầu và kết thúc theo độ ẩm; cần giữ ngưỡng thấp nhỏ hơn ngưỡng cao |
| Thể tích mỗi đợt (L) | Mục tiêu hoặc giới hạn lượng nước của một lượt, khác tổng nước tích lũy trong ngày |
| Thời lượng và thời gian tối đa (giây) | Thời gian tưới theo lựa chọn hoặc giới hạn kết thúc một lượt |
| Nghỉ thấm (giây) | Khoảng chờ sau một đợt trước khi xét tưới tiếp |
| Ngưỡng VPD (kPa) | Mốc để xét áp dụng phần bù cho hàng C |
| Mức cộng ngưỡng (%) | Số điểm phần trăm cộng vào ngưỡng; ví dụ 38% cộng 8 điểm thành 46% |
| Hệ số tăng nước | Tỷ lệ tăng so với mức nền; ví dụ 0,35 tương ứng tăng 35% |

Nút **Mặc định** chỉ đưa các ô về bộ giá trị mặc định trên giao diện. Sau khi kiểm tra, bấm **Lưu & Gửi thông số** để lưu trên máy chủ và yêu cầu gửi xuống thiết bị. Thông báo gửi thành công chưa xác nhận thiết bị đã nhận, áp dụng và lưu bền vững; ba mốc này được phân biệt ở Mục 4.6. Các giá trị ví dụ trong hướng dẫn không phải thông số phù hợp cho mọi loại đất và cây.

### 5.15. Hiệu chuẩn cảm biến đất, cài đặt phao và định mức nước

Những thông số gắn với việc lắp đặt được gom trong các khối có thể mở rộng, giúp phần cài đặt tưới chính dễ nhìn hơn.

![Hiệu chuẩn đúng cảm biến, đúng hai mốc](./report_images/section5/s5_15.png)

*Hình 5.15a. Hiệu chuẩn đúng cảm biến, đúng hai mốc. [Mở ảnh lớn](./report_images/section5/s5_15.png).*

**Hiệu chuẩn bốn cảm biến đất:** mỗi cảm biến có hai ô **Khô** và **Ướt**, dùng số đọc gốc để quy đổi sang độ ẩm phần trăm. Giao diện ghi rõ S1 tại B-1, S2 tại B-3, S3 tại C-1 và S4 tại C-3, đồng thời hiển thị số đo hiện có khi nhận được. Có nút **Lưu mốc ADC** và hỗ trợ Enter tại ô nhập để gửi bộ giá trị khi đủ quyền.

Hai mốc cần được xác định từ cảm biến đang dùng. Phần trăm hiển thị phụ thuộc mốc hiệu chuẩn và vị trí cắm; không nên xem đó là độ ẩm tuyệt đối của mọi loại đất. Giao diện có nhắc khi thứ tự hai mốc không phù hợp với cách quy đổi hiện tại.

**Công tắc phao bồn:** chọn mức tín hiệu khi bồn cạn là LOW hoặc HIGH theo cách đấu thực tế. Đây là cài đặt cách đọc phao, không phải cách tùy ý đổi trạng thái bồn để bỏ qua cảnh báo.

![Nhập định mức cho đủ 12 đầu nhỏ giọt](./report_images/section5/s5_15b.png)

*Hình 5.15b. Nhập định mức cho đủ 12 đầu nhỏ giọt. [Mở ảnh lớn](./report_images/section5/s5_15b.png).*

**Định mức 12 đầu nhỏ giọt:** nhập lít/giờ riêng cho A-1 đến C-4. Giao diện cộng tổng bốn chậu của mỗi hàng, giúp phát hiện nhập nhầm đơn vị hoặc một giá trị quá khác các đầu còn lại.

**Ví dụ quy đổi:** đong được 100 mL trong 180 giây thì định mức là 0,1 × 3.600 / 180 = **2 L/giờ**. Nếu bốn đầu cùng mức này thì tổng hàng là 8 L/giờ. Sau khi nhập cần lưu và gửi thông số; độ chính xác của nước ước tính còn phụ thuộc mức ổn định của cấp nước thực tế.

### 5.16. Quản lý tên trạm và tài khoản

**Quản lý thiết bị:** cho phép xem mã, tên và trạng thái của các trạm. User/Admin có thể đổi tên hiển thị theo chức năng được cấp; tên mới giúp dễ chọn nhưng không thay đổi mã nhận diện hay khóa lịch sử. Danh sách quản trị còn có thao tác chọn trạm, sửa tên từng thiết bị và xóa thiết bị theo quyền.

![Đổi tên để nhận diện đúng trạm](./report_images/section5/s5_16.png)

*Hình 5.16a. Đổi tên để nhận diện đúng trạm. [Mở ảnh lớn](./report_images/section5/s5_16.png).*

Xóa thiết bị là thao tác quản lý dữ liệu, không phải lệnh tắt bơm. Cửa sổ hỏi lại giúp kiểm tra trạm sắp xóa; việc xác nhận cần dựa trên đúng mã thiết bị, đặc biệt khi nhiều trạm có tên giống nhau.

![Tạo tài khoản và chọn bậc quyền](./report_images/section5/s5_16b.png)

*Hình 5.16b. Tạo tài khoản và chọn bậc quyền. [Mở ảnh lớn](./report_images/section5/s5_16b.png).*

**Quản lý tài khoản:** Admin trong Live có thể tải lại danh sách, tạo tài khoản với tên đăng nhập, tên hiển thị, mật khẩu và bậc quyền; thay đổi bậc của tài khoản có sẵn; đặt lại mật khẩu hoặc xóa tài khoản. Giao diện khóa thao tác tự xóa tài khoản Admin đang đăng nhập.

Ví dụ, một người chỉ cần quan sát được cấp Guest; người chăm sóc trực tiếp cần thao tác tưới được cấp User; người chịu trách nhiệm chỉnh bộ thông số và quản lý tài khoản dùng Admin. Chọn vai trò trong Demo chỉ thay đổi giao diện mô phỏng, không cấp quyền cho tài khoản thật.

### 5.17. Xuất dữ liệu CSV theo trạm và khoảng thời gian

Nút **Xuất dữ liệu CSV** ở khối so sánh nước và nút tương ứng trong Cài đặt mở cửa sổ lấy số liệu từ máy chủ. Đây là tệp dạng bảng có thể mở bằng Excel hoặc công cụ xử lý số liệu để so sánh các hàng theo cùng một khoảng thời gian.

![Xuất CSV: chọn → kiểm tra → tải](./report_images/section5/s5_17.png)

*Hình 5.17. Xuất CSV: chọn → kiểm tra → tải. [Mở ảnh lớn](./report_images/section5/s5_17.png).*

Trình tự sử dụng:

1. **Chọn thiết bị/trạm** ngay trong cửa sổ xuất; kiểm tra lại dù đã chọn trạm ở thanh đầu trang.
2. **Chọn khoảng thời gian:** Hôm nay, 24 giờ qua, 3 ngày qua, 7 ngày qua, Toàn bộ; hoặc nhập trực tiếp ngày và giờ bắt đầu/kết thúc.
3. Bấm **Bước 1: Xác thực kiểm tra dữ liệu** để biết có số liệu hay không, số dòng và thời điểm sớm nhất/muộn nhất trong kết quả.
4. Nếu kết quả rỗng hoặc báo lỗi, kiểm tra lại trạm, khoảng thời gian và kết nối trước khi tải.
5. Bấm **Bước 2: Tải file CSV về máy**, sau đó mở tệp và kiểm tra cột thời gian cùng các giá trị cần dùng.

Tệp có các nhóm cột: thời gian; nhiệt độ, độ ẩm không khí và VPD; bốn cảm biến đất cùng trung bình B/C; bơm, bồn và chế độ điều khiển; van và số lít A/B/C; tổng nước và thông tin sóng khi có.

Trong mã hiện tại, lựa chọn **Toàn bộ** đặt ngày bắt đầu là **01/01/2026**. Nếu cần số liệu trước mốc này, phải sửa lại ngày bắt đầu. Nút xuất ở **cửa sổ biểu đồ chi tiết** có ý nghĩa khác: nó lấy những mẫu đang có trong cửa sổ đó, không thay thế truy vấn lịch sử theo khoảng thời gian từ máy chủ.

### 5.18. Tạo bản sao và tải các tệp đã lưu

Khối sao lưu trong Cài đặt giúp thao tác với tệp mà không cần truy cập trực tiếp thư mục máy chủ. Người dùng có thể:

![Tìm nút tạo bản sao và tải tệp](./report_images/section5/s5_18.png)

*Hình 5.18. Tìm nút tạo bản sao và tải tệp. [Mở ảnh lớn](./report_images/section5/s5_18.png).*

- Bấm **Sao lưu dữ liệu hôm nay ngay** để yêu cầu máy chủ tạo tệp cho dữ liệu ngày hiện tại.
- **Làm mới danh sách** để xem những tệp máy chủ đang cung cấp.
- Xem tên ngày và trạm trên từng mục, rồi **tải tệp** cần dùng về máy.
- Bấm **Mở Google Drive** hoặc **Mở thư mục Drive** để chuyển sang nơi lưu bản sao; có nút sao chép liên kết thư mục.
- Mở lại chức năng **Xuất CSV theo khoảng thời gian** khi cần một tập số liệu khác với tệp có sẵn.

Tạo được tệp trên máy chủ và có bản sao mới trên Google Drive là hai kết quả cần kiểm tra riêng. Nhãn giới thiệu sao lưu hoặc liên kết Drive không đủ xác nhận lần đồng bộ gần nhất đã thành công; cần kiểm tra tên tệp, nội dung và thời điểm cập nhật thực tế. Cách hai hướng sao lưu hoạt động được trình bày ở Mục 4.8.

### 5.19. Thời tiết khu vực, đồng hồ và đồng bộ giờ thiết bị

Thẻ thời tiết đặt trong màn hình Tổng quan để hỗ trợ đọc bối cảnh môi trường. Người dùng có thể **tìm địa danh**, chọn khu vực khác, dùng **GPS của trình duyệt** nếu cấp quyền hoặc bấm **Làm mới** để tải lại dự báo.

![Phân biệt dự báo khu vực với số đo tại vườn](./report_images/section5/s5_19.png)

*Hình 5.19. Phân biệt dự báo khu vực với số đo tại vườn. [Mở ảnh lớn](./report_images/section5/s5_19.png).*

Thẻ hiển thị thời tiết hiện tại theo khu vực, nhiệt độ cảm nhận, thời điểm tải dự báo và dự báo bốn ngày. Phần lịch tưới cho biết mốc hẹn tiếp theo của hàng A theo thông tin phần mềm đang tính.

Cần phân biệt ba loại thông tin:

- **Giờ trên web:** lấy từ đồng hồ máy đang mở trình duyệt.
- **Giờ thiết bị:** giờ từ bộ đồng hồ DS3231 của trạm, liên quan tới lịch tưới. Nút **Đồng bộ** gửi thời gian xuống thiết bị khi có quyền vận hành; cần đối chiếu lại giờ nhận về.
- **Số đo không khí tại vườn:** do trạm gửi lên, khác nguồn dự báo thời tiết theo địa danh. Đổi địa danh dự báo không đổi số đo cảm biến hay tự đổi thông số tưới của hàng C.

Nếu dịch vụ thời tiết lỗi, phần dự báo có thể không tải được trong khi trạm vẫn gửi số liệu bình thường. Ngược lại, dự báo còn hiển thị không chứng minh thiết bị ngoài vườn đang kết nối.

### 5.20. Chế độ Demo để làm quen và thử tình huống

Chế độ **Demo** dùng số liệu mô phỏng trong trình duyệt để thử cách sử dụng mà không gửi các lệnh bơm, van và bộ thông số mô phỏng xuống trạm thật. Dải thông báo màu vàng nhắc đang ở Demo và có nút quay lại Live. Người dùng cũng có thể chọn vai trò Demo để xem cách giao diện thay đổi theo quyền.

![Ba tình huống Demo dùng để làm quen](./report_images/section5/s5_20.png)

*Hình 5.20. Ba tình huống Demo dùng để làm quen. [Mở ảnh lớn](./report_images/section5/s5_20.png).*

Các công cụ thử phù hợp với cấu hình hiện tại gồm:

| Công cụ | Mục đích quan sát |
| :--- | :--- |
| **Giả lập bồn cạn / Đổ đầy bồn** | Xem thay đổi trạng thái bồn và cách giao diện chặn thao tác khi thiếu nước |
| **Làm khô đất (test AUTO)** | Hạ số đo mô phỏng để quan sát các điều kiện tưới tự động |
| **Trời nóng khô (VPD cao)** | Tạo điều kiện không khí mô phỏng để xem phần bù của hàng C |

Demo phù hợp để học thứ tự mở van/bật bơm, thử xem biểu đồ và nhận biết cảnh báo. Kết quả ở đây chỉ cho thấy hành vi mô phỏng của giao diện, chưa xác nhận phần cứng thật vận hành như vậy. Chương trình giả lập thiết bị gửi tin lên máy chủ là một công cụ riêng, khác với Demo trong trình duyệt.

### 5.21. Hướng dẫn tích hợp và tra cứu tại chỗ

Màn hình Hướng dẫn giúp người dùng tìm câu trả lời ngay trong web. Nội dung được chia thành 11 chủ đề, từ bắt đầu sử dụng, quyền tài khoản, đọc sơ đồ, tưới thủ công và AUTO đến cài đặt, hiệu chuẩn, nhật ký, xuất số liệu, thời tiết và xử lý tình huống.

![Tìm câu trả lời ngay trong phần Hướng dẫn](./report_images/section5/s5_21.png)

*Hình 5.21. Tìm câu trả lời ngay trong phần Hướng dẫn. [Mở ảnh lớn](./report_images/section5/s5_21.png).*

Các chức năng tra cứu gồm:

- **Ô tìm kiếm:** nhập tên chức năng hoặc từ khóa như mở van, VPD, nghỉ thấm để lọc nội dung liên quan.
- **Mục lục:** chọn chủ đề để chuyển đến phần cần đọc.
- **Mở tất cả / Thu gọn:** điều chỉnh lượng nội dung hiển thị; khi tìm kiếm, phần phù hợp được mở để đọc kết quả.
- **Ảnh có chú thích:** chọn các điểm đánh dấu trên hình để đọc nút đó ở đâu và dùng thế nào.
- **Ví dụ và ghi chú:** minh họa thao tác bằng một tình huống cụ thể, đồng thời phân biệt ví dụ với thông số đang áp dụng.
- **Bảng giải thích từ ngữ:** tra nhanh các từ viết tắt và tên trạng thái mà không cần rời trang.

Ví dụ, người dùng chưa hiểu tại sao nút Mở van bị khóa có thể tìm “AUTO” hoặc “quyền”, đọc nguyên nhân rồi quay lại màn hình giám sát để đối chiếu trạng thái hiện tại.

### 5.22. Tùy chọn hiển thị và cách nhận biết dữ liệu chưa sẵn sàng

**Chế độ sáng/tối:** đổi nền và màu giao diện để phù hợp môi trường sử dụng. **VI/EN** đổi các nhãn có bản dịch; những nội dung kỹ thuật hoặc ghi chú riêng có thể vẫn giữ nguyên cách viết trong mã. Các lựa chọn hiển thị không thay đổi thông số tưới ngoài vườn.

![Nhận biết lúc chưa có dữ liệu từ trạm](./report_images/section5/s5_22.png)

*Hình 5.22. Nhận biết lúc chưa có dữ liệu từ trạm. [Mở ảnh lớn](./report_images/section5/s5_22.png).*

**Máy tính và điện thoại:** các thẻ được chia nhiều cột khi đủ chỗ và xếp lại khi màn hình hẹp. Sơ đồ và biểu đồ co theo vùng hiển thị; các bảng và cửa sổ dài có vùng cuộn để tiếp tục đọc. Biểu đồ chi tiết có nút đóng và hỗ trợ Escape.

**Đang xử lý:** một số nút bị khóa hoặc đổi sang nhãn đang gửi, đang tải, đang kiểm tra để hạn chế gửi trùng yêu cầu. Việc một khối đang tải không tự có nghĩa là thiết bị ngoài vườn dừng hoạt động.

**Chưa có dữ liệu:** dấu `—`, nhãn chờ hoặc thông báo chưa có số liệu cần được hiểu là chưa có thông tin phù hợp để hiển thị, khác với một giá trị đo bằng 0. Với các chỉ số tổng hợp có giá trị khởi tạo, cần đọc cùng số mẫu và trạng thái kết nối thay vì chỉ nhìn con số.

**Mất kết nối:** cần phân biệt web mất đường nhận cập nhật từ máy chủ với trạm ngoài vườn ngừng gửi tin. Web có thể thử kết nối lại và lấy lại số liệu định kỳ, nhưng thông tin cũ vẫn có thể còn trên màn hình trong thời gian gián đoạn.

**Thông báo lỗi hoặc thành công:** cho biết kết quả của bước phần mềm vừa thực hiện. Sau một lệnh điều khiển, bước cần xem tiếp là dữ liệu mới và nhật ký; sau khi xuất số liệu hoặc sao lưu, bước cần kiểm tra là tệp đã tải hoặc đã tạo. Cách đọc này giúp sử dụng web mà không nhầm giữa thao tác đã gửi và kết quả thực tế.

---


## 6. Giao thức MQTT và hợp đồng dữ liệu

MQTT là cách bộ điều khiển ngoài vườn và máy chủ trao đổi những bản tin ngắn qua mạng. Có thể hình dung mỗi bản tin giống một lá thư: **địa chỉ cho biết gửi đến đâu, còn nội dung cho biết số đo hoặc việc cần làm**.

“Hợp đồng dữ liệu” trong phần này có nghĩa là **quy ước chung về cách viết và cách hiểu bản tin**. Chẳng hạn, hai bên cùng hiểu hàng số 2 là hàng B, độ ẩm tính bằng phần trăm và lượng nước tính bằng lít. Nhờ thống nhất như vậy, số liệu từ vườn mới được đưa lên đúng vị trí trên web.

### 6.1. Thông tin đi qua những đâu?

Bộ điều khiển gửi số liệu qua 4G đến **nơi chuyển tin MQTT**, thường gọi là *broker*. Máy chủ nhận các tin thuộc trạm cần theo dõi, lưu lại và cập nhật cho web. Khi người dùng thao tác, yêu cầu đi theo chiều ngược lại.

![Sơ đồ 6.1. Thông tin đi qua những đâu trong mô hình truyền tin MQTT](./report_images/diagrams/d06_1_mqtt_path.png)

*Sơ đồ 6.1. Đường đi của bản tin qua trạm trung chuyển MQTT Broker giữa vườn, máy chủ và trang web.*

Trang web làm việc với máy chủ, không trực tiếp gửi tin MQTT đến bộ điều khiển. Người sử dụng chỉ cần chọn đúng trạm và chức năng; phần mềm đảm nhiệm việc chuyển thao tác thành bản tin.

### 6.2. Cách đọc địa chỉ của một bản tin

Địa chỉ nhận tin trong MQTT được gọi là **topic**, có thể hiểu là tên kênh. Trong dự án, tên kênh gồm phần chung, mã trạm và loại thông tin:

![Sơ đồ 6.2. Cách đọc cấu trúc địa chỉ của một kênh bản tin (MQTT Topic)](./report_images/diagrams/d06_2_topic_anatomy.png)

*Sơ đồ 6.2. Giải phẫu cấu trúc 3 phần của một địa chỉ kênh bản tin MQTT (`iot/devices/tram_01/data`).*

Trong ví dụ này, `tram_01` là mã trạm minh họa. Nếu đổi phần cuối từ `data` thành `command`, kênh đó dùng cho yêu cầu điều khiển của cùng trạm. Nếu đổi mã trạm, bản tin thuộc thiết bị khác.

Khi tài liệu viết `iot/devices/{device_id}/data`, phần `{device_id}` là chỗ cần thay bằng mã thật, không gửi nguyên dấu ngoặc nhọn. Backend hiện nhận diện trạm theo **mã trong tên kênh**, nên tên kênh và mã ghi trong nội dung cần thống nhất.

### 6.3. Năm nhóm bản tin và việc mỗi nhóm dùng để làm

Không cần nhớ toàn bộ tên trường ngay từ đầu. Trước hết, có thể chia các tin thành năm nhóm theo câu hỏi chúng trả lời:

| Đuôi tên kênh | Chiều gửi | Câu hỏi được trả lời | Ví dụ dễ hình dung |
| :--- | :--- | :--- | :--- |
| **`/data` — Số liệu** | Vườn → Máy chủ | Vườn đang có số đo và trạng thái gì? | Đất 42%, bồn còn nước, bơm đang dừng |
| **`/events` — Sự kiện** | Vườn → Máy chủ | Vừa có việc gì xảy ra? | Phao vừa báo bồn cạn hoặc một lượt tưới kết thúc |
| **`/status` — Kết nối** | Vườn → Máy chủ | Trạm đang báo có kết nối hay không? | `online` hoặc `offline` |
| **`/command` — Yêu cầu điều khiển** | Máy chủ → Vườn | Cần thiết bị làm việc gì? | Mở van B, tắt bơm, chuyển AUTO |
| **`/config` — Cài đặt** | Máy chủ → Vườn | Thiết bị cần dùng bộ thông số nào? | Lịch tưới, ngưỡng độ ẩm và định mức nhỏ giọt |

Điểm dễ nhầm nhất là **yêu cầu** và **kết quả báo về**: tin mở van thuộc `/command`; trạng thái van do thiết bị gửi sau đó nằm trong `/data`, còn sự kiện liên quan có thể được ghi trong `/events`.

### 6.4. Đọc bản tin số liệu như đọc một phiếu theo dõi

Nội dung bản tin, thường gọi là **payload**, là phần thông tin đi kèm tên kênh. Với số liệu, dự án dùng dạng JSON: mỗi mục có một tên và một giá trị, ví dụ `"temp_c": 29.4` nghĩa là nhiệt độ 29,4°C.

Dưới đây là một phiếu theo dõi minh họa gửi trên kênh `iot/devices/tram_01/data`:

```json
{
  "device_id": "tram_01",
  "seq": 2841,
  "recorded_at": "2026-11-16T13:30:00+07:00",
  "soil_pct": [42.5, 43.1, 39.8, 41.2],
  "temp_c": 29.4,
  "rh_pct": 62.0,
  "vpd_kpa": 1.56,
  "tank_ok": true,
  "pump_on": false,
  "control_mode": "auto",
  "rows": [
    {"id": 1, "valve": false, "daily_l": 2.10, "flow_lpm": 0.0},
    {"id": 2, "valve": false, "daily_l": 1.45, "flow_lpm": 0.0},
    {"id": 3, "valve": false, "daily_l": 1.62, "flow_lpm": 0.0}
  ],
  "rssi_dbm": -68,
  "rtc_time": "13:30:00"
}
```

Có thể đọc mẫu này bằng lời: **lúc 13 giờ 30, trạm đang ở AUTO, bồn còn nước, bơm dừng và ba van đều đóng; số lít tích lũy của A/B/C lần lượt là 2,10 / 1,45 / 1,62 lít**. Các con số chỉ dùng để giải thích cách đọc, không phải số liệu hiện tại của trạm.

| Tên trong bản tin | Cách hiểu khi xem trên web |
| :--- | :--- |
| `device_id`, `seq` | Mã trạm và số thứ tự của bản tin |
| `recorded_at` | Thời điểm được ghi cho mẫu; `+07:00` chỉ múi giờ Việt Nam |
| `soil_pct` | Bốn số độ ẩm đất, theo đúng thứ tự **B-1, B-3, C-1, C-3** |
| `temp_c`, `rh_pct`, `vpd_kpa` | Nhiệt độ, độ ẩm không khí và VPD tại vườn |
| `tank_ok`, `pump_on` | `true` là đúng/có, `false` là không; ở đây bồn còn nước và bơm không chạy |
| `control_mode` | `auto` là tự động, `manual` là thủ công |
| `rows` | Thông tin từng hàng: **1=A, 2=B, 3=C**; `valve` cho biết trạng thái van |
| `daily_l`, `flow_lpm` | Số lít tích lũy và lưu lượng theo lít/phút của hàng |
| `rssi_dbm`, `rtc_time` | Thông tin sóng và giờ đồng hồ của bộ điều khiển |

**Phù hợp với cấu hình hiện tại:** hệ thống không dùng cảm biến lưu lượng. `flow_lpm` là giá trị tính từ định mức; `daily_l` là lượng nước ước tính theo thời gian tưới. Việc hai giá trị này xuất hiện trong bản tin không có nghĩa là có cảm biến đo dòng nước. `daily_l` cũng là **số tích lũy**, không phải số lít tăng thêm ở mỗi lần gửi.

Các mục không đọc được cần biểu thị đúng tình trạng thiếu dữ liệu, chẳng hạn độ ẩm là `null` khi không có số đo hợp lệ. Không tự đổi một số đo bị thiếu thành 0%, vì 0% lại mang ý nghĩa đất rất khô và có thể ảnh hưởng quyết định tưới.

### 6.5. Một thao tác trên web được viết thành lệnh như thế nào?

Khi người dùng chọn một thao tác, máy chủ chuyển ý định đó thành một bản tin ngắn. Trên kênh `iot/devices/tram_01/command`, một số ví dụ là:

| Người dùng muốn làm gì? | Nội dung lệnh tương ứng |
| :--- | :--- |
| Mở van hàng B | `{"action":"start","row":2}` |
| Đóng van hàng B | `{"action":"stop","row":2}` |
| Bật bơm | `{"action":"pump_on"}` |
| Tắt bơm | `{"action":"pump_off"}` |
| Chuyển sang tự động | `{"action":"set_mode","mode":"auto"}` |
| Dừng bơm và đóng các van | `{"action":"estop"}` |

`action` có thể hiểu là **việc cần làm**, còn `row` là **hàng cần tác động**. Mỗi dòng trong bảng là một bản tin riêng. Đặc biệt, lệnh mở van B và lệnh bật bơm là hai việc khác nhau.

![Sơ đồ 6.5. Một thao tác trên Web được chuyển thành lệnh và đối chiếu kết quả](./report_images/diagrams/d06_5_command_lifecycle.png)

*Sơ đồ 6.5. Vòng đời 5 bước từ thao tác bấm nút trên Web đến phản hồi trạng thái từ thiết bị ngoài vườn.*

**Cách đọc kết quả:** máy chủ báo đã gửi mới xác nhận bước gửi của phần mềm. Hiện chưa có phản hồi riêng gắn với mã của từng lệnh để theo dõi đầy đủ từ lúc gửi đến lúc áp dụng. Vì vậy, cần xem số liệu mới và nhật ký; khi xác nhận nước thực sự đến cây vẫn phải kiểm tra ngoài vườn.

### 6.6. Tin cài đặt khác tin điều khiển ở điểm nào?

**Tin điều khiển** yêu cầu một hành động, chẳng hạn “mở van B”. **Tin cài đặt** cung cấp bộ thông số để thiết bị dùng khi vận hành, chẳng hạn “hàng B xét tưới dưới 35% và xét dừng trên 55%”.

Ví dụ dưới đây chỉ trích một phần bộ cài đặt trên kênh `iot/devices/tram_01/config` để giải thích cách đọc:

```json
{
  "low": [35, 38],
  "high": [55, 58],
  "targetL": [2.0, 2.0, 2.0]
}
```

- `low` và `high` có hai vị trí theo thứ tự **B, C**: B dùng ngưỡng 35–55%, C dùng ngưỡng nền 38–58%.
- `targetL` có ba vị trí theo thứ tự **A, B, C**: mẫu trên đặt 2 lít cho mỗi hàng theo mục tiêu/giới hạn của từng phương án.
- Bộ cài đặt đầy đủ còn có lịch tưới, thời gian tối đa, nghỉ thấm, mức bù VPD, mốc hiệu chuẩn và định mức nhỏ giọt. Khi vận hành cần dùng bộ đầy đủ đã kiểm tra trong Cài đặt; không lấy riêng đoạn minh họa này làm bộ cấu hình hoàn chỉnh.

Bấm lưu trên web, lưu được ở máy chủ và thiết bị đã áp dụng là ba mốc khác nhau. Phần web hiện chưa có xác nhận riêng để đối chiếu chính xác phiên bản cài đặt đang được thiết bị sử dụng.

### 6.7. Sự kiện và trạng thái kết nối được báo ra sao?

**Sự kiện** là tin về một việc vừa xảy ra, thay vì lặp lại toàn bộ phiếu số liệu. Chẳng hạn, bộ điều khiển có thể gửi tin trên `/events` khi phao báo bồn cạn:

```json
{
  "type": "tank_empty",
  "recorded_at": "2026-11-16T13:35:00+07:00",
  "detail": {"reason": "Phao báo bồn cạn"}
}
```

Máy chủ dùng loại sự kiện, thời gian và lời mô tả để lưu nhật ký hoặc tạo cảnh báo. Ví dụ này dùng tín hiệu phao, phù hợp với hệ thống hiện tại không có cảm biến lưu lượng.

**Trạng thái kết nối** dùng kênh `/status`. Cách viết đơn giản là `online` khi báo có kết nối và `offline` khi báo ngắt. Đây có thể là nội dung văn bản ngắn, không cần một phiếu JSON đầy đủ như tin số liệu.

Trạng thái kết nối không thay thế số đo mới. Nếu web còn giữ nhãn kết nối hoặc thông tin cũ nhưng đã lâu không nhận mẫu, cần kiểm tra thời điểm cập nhật gần nhất trước khi kết luận trạm đang hoạt động bình thường.

### 6.8. Hai cơ chế giúp chuyển tin và giữ cài đặt

**QoS 1 — mức chuyển tin có xác nhận:** tin được chuyển ít nhất một lần và có thể bị nhận lặp. **Retain — giữ bản gần nhất:** nơi chuyển tin lưu bản được giữ để đưa cho bên đăng ký nhận sau đó. Hai khái niệm này được quy định trong [tiêu chuẩn MQTT của OASIS](https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/os/mqtt-v3.1.1-os.html).

Trong mã máy chủ của dự án, việc đăng ký nhận tin và gửi lệnh/cài đặt dùng QoS 1. Cách áp dụng việc giữ bản tin được phân biệt như sau:

| Loại tin | Cách dùng trong hệ thống |
| :--- | :--- |
| **Cài đặt** | Máy chủ bật giữ bản mới nhất, giúp thiết bị đăng ký nhận lại được bộ thông số đã gửi khi kết nối lại |
| **Lệnh điều khiển** | Máy chủ không bật giữ bản cuối để phát lại như một yêu cầu mới khi thiết bị đăng ký nhận |
| **Số liệu và sự kiện** | Theo quy ước, không giữ bản cuối theo cách trên; lịch sử được lưu ở máy chủ |
| **Trạng thái kết nối** | Theo quy ước có thể giữ bản trạng thái gần nhất; vẫn phải đối chiếu thời điểm nhận tin |

Giữ một bản cài đặt không có nghĩa là lưu toàn bộ lịch sử. Tương tự, mức chuyển tin có xác nhận không chứng minh bơm hay van đã thực hiện đúng ngoài vườn. Backend hiện cũng chưa loại trùng số liệu theo cặp mã trạm và số thứ tự bản tin, nên không xem số thứ tự là bảo đảm mỗi mẫu chỉ được lưu một lần.

Backend còn nhận các tin số liệu, sự kiện và trạng thái theo cách đặt tên cũ `tomato_sys/{device_id}/*` để tương thích. Khi đọc hoặc cấu hình kết nối mới, nên dùng nhất quán dạng `iot/devices/{device_id}/...` đã trình bày ở trên.

---


## 7. Cơ sở dữ liệu và ý nghĩa thời gian

Cơ sở dữ liệu là nơi máy chủ giữ thông tin của hệ thống để có thể mở lại sau này. Có thể hình dung đây là một tập **sổ theo dõi điện tử**: sổ thiết bị, sổ số đo, sổ tưới, sổ yêu cầu điều khiển và sổ tài khoản.

Nhờ có phần lưu trữ này, web không chỉ hiển thị tình hình đang có mà còn cho phép xem lại diễn biến, tìm nguyên nhân một lần dừng tưới và xuất số liệu để so sánh.

### 7.1. Số liệu mới nhất khác lịch sử ở điểm nào?

**Số liệu mới nhất** giúp trả lời “trạm vừa báo gì?”. **Lịch sử** giúp trả lời “trước đó đã thay đổi như thế nào?”. Hai việc này cần những cách lưu và đọc khác nhau.

Ví dụ, một cảm biến lần lượt báo 42%, 43% rồi 45%. Vùng chỉ số hiện tại chủ yếu cần giá trị gần nhất là 45%, còn biểu đồ cần cả ba mốc cùng thời gian tương ứng. Nếu chỉ giữ số cuối thì không thể xem lại quá trình đất thay đổi độ ẩm.

Trong mã hiện tại, bảng `sensor_data` phục vụ việc giữ giá trị gần nhất theo loại cảm biến. Bảng `telemetry_logs` lưu từng mẫu tổng hợp, gồm số đo, bơm, van, bồn và lượng nước của các hàng. Chức năng lấy mẫu mới nhất trên web cũng đọc từ lịch sử tổng hợp này.

### 7.2. Những nhóm thông tin được lưu

Mã nguồn khai báo chín bảng chính. Không cần nhớ tên bảng để sử dụng web; cột tên kỹ thuật dưới đây chủ yếu giúp tìm đúng nơi khi kiểm tra hoặc sửa phần mềm.

| Có thể hình dung là sổ gì? | Thông tin được giữ | Tên trong mã nguồn |
| :--- | :--- | :--- |
| **Sổ tài khoản** | Tên, vai trò và thông tin xác thực; mật khẩu được lưu ở dạng băm | `users` |
| **Sổ thiết bị** | Mã trạm, tên, trạng thái, lần nhận tin gần nhất và bộ cài đặt đã lưu | `devices` |
| **Bảng số đo hiện tại** | Giá trị gần nhất của từng loại cảm biến theo trạm | `sensor_data` |
| **Sổ số liệu theo thời gian** | Các mẫu nhận về: đất, không khí, bồn, bơm, van và nước tích lũy | `telemetry_logs` |
| **Sổ sự kiện tưới** | Những việc thiết bị báo xảy ra, thời gian, hàng và lời mô tả | `event_logs` |
| **Sổ yêu cầu điều khiển** | Người yêu cầu, trạm, hành động và trạng thái gửi | `commands` |
| **Sổ hoạt động hệ thống** | Những thao tác được phần mềm ghi nhận như đăng nhập, đổi cài đặt hoặc quản lý tài khoản | `history` |
| **Sổ cảnh báo** | Loại cảnh báo, nội dung, trạm liên quan và thời gian | `alerts` |
| **Bảng thông tin lịch** | Các bản ghi lịch có trong thiết kế lưu trữ | `schedules` |

Riêng bảng `schedules` không nên được hiểu là bằng chứng máy chủ đang tự chạy một bộ hẹn giờ tưới. Trong cách vận hành được mô tả ở báo cáo, lịch hàng A được gửi trong bộ cài đặt và do bộ điều khiển ngoài vườn thực hiện theo giờ thiết bị.

### 7.3. Dữ liệu của một trạm được nối với nhau ra sao?

**Mã trạm** là dấu hiệu chung để tìm các thông tin thuộc cùng một thiết bị. Khi xem hàng B của một trạm, cần đọc số đo, sự kiện và yêu cầu điều khiển của đúng trạm đó, thay vì chỉ dựa vào tên hiển thị.

![Sơ đồ 7.3. Dữ liệu của một trạm và tài khoản được nối với nhau](./report_images/diagrams/d07_3_data_relations.png)

*Sơ đồ 7.3. Liên kết các sổ dữ liệu quanh mã định danh trạm (`device_id`) và tài khoản (`users`).*

Sơ đồ chỉ cách tra cứu thông tin, không phải thứ tự các bước tưới. Ví dụ, để tìm hiểu một lần bơm dừng, có thể đối chiếu yêu cầu tắt bơm, sự kiện thiết bị báo và mẫu số liệu sau đó. Việc lưu một yêu cầu chưa tự chứng minh thiết bị đã làm theo yêu cầu ấy.

### 7.4. Phân biệt giờ ghi mẫu, giờ nhận và giờ đang xem

Một mẫu số liệu có thể được ghi ở vườn trước khi máy chủ nhận được. Sau đó người dùng mới mở trang để xem. Ba thời điểm này cần được đọc riêng:

![Sơ đồ 7.4. Phân biệt ba mốc thời gian: Giờ ghi mẫu, Giờ máy chủ nhận và Giờ đang xem](./report_images/diagrams/d07_4_time_meaning.png)

*Sơ đồ 7.4. Ba mốc thời gian của một mẫu số liệu trên hành trình từ vườn đến người xem.*

| Mốc thời gian | Ai ghi? | Dùng để hiểu điều gì? |
| :--- | :--- | :--- |
| **Giờ của mẫu — `recorded_at`** | Theo nội dung thiết bị gửi; nếu thiếu, mã hiện tại lấy giờ máy chủ nhận làm giá trị thay thế | Mẫu thuộc thời điểm nào để vẽ biểu đồ hoặc phân tích |
| **Giờ nhận — `received_at`** | Máy chủ ghi khi nhận bản tin | Khi nào thông tin đến máy chủ, có bị đến muộn hay không |
| **Giờ trên trình duyệt** | Máy đang mở web | Thời gian người dùng đang xem và cách hiển thị “cách đây…” |

Trong ví dụ, lúc xem thì mẫu đã cách giờ ghi **60 giây**, nhưng mới cách giờ nhận **52 giây**. Vì vậy, câu “cập nhật cách đây bao lâu” cần được hiểu theo mốc mà chỉ báo đang sử dụng.

Chênh lệch 8 giây giữa giờ mẫu và giờ nhận chưa chắc chỉ là độ trễ 4G: còn có thể có sai lệch đồng hồ hoặc thời gian giữ tin trước khi gửi. Giờ của mẫu chỉ đáng tin cho phân tích khi đồng hồ thiết bị và cách ghi thời gian đã đúng.

Các thời điểm cũng cần thống nhất múi giờ. Chẳng hạn, **13:30 có đuôi `+07:00`** và **06:30 có đuôi `Z`** là cùng một thời điểm. Không nên so hai chuỗi giờ mà bỏ qua phần múi giờ.

### 7.5. Vì sao giờ lưu lệnh chưa phải giờ bơm thực sự chạy?

Trong sổ yêu cầu điều khiển, `created_at` là thời điểm tạo bản ghi lệnh. Trường có tên `executed_at` dễ gây nhầm: mã hiện tại điền trường này khi phần gửi MQTT báo đã nhận yêu cầu gửi, chưa phải lúc có xác nhận từ bộ điều khiển rằng lệnh đã được áp dụng.

Ví dụ, người dùng yêu cầu bật bơm lúc 13:40. Nhật ký lệnh có thể đã ghi thời gian và trạng thái gửi, trong khi chưa có mẫu mới từ vườn. Cách đối chiếu tiếp theo là chờ trạng thái bơm do trạm báo và kiểm tra thực tế khi cần xác nhận nước cấp.

Tương tự, `last_seen_at` của trạm cho biết lần máy chủ nhận thông tin được cập nhật gần nhất; đây không phải thời điểm cây được tưới gần nhất. Muốn biết lần tưới phải xem thêm sự kiện và chuỗi trạng thái bơm, van.

### 7.6. Đọc lại lịch sử và bản sao dữ liệu

Khi dùng lịch sử để so sánh hoặc tìm nguyên nhân, cần chú ý:

- **Đúng trạm:** tên có thể đổi, nhưng các mẫu và nhật ký gắn với mã thiết bị.
- **Đúng thời điểm:** mẫu nhận sau có thể mang giờ ghi trước nếu thiết bị gửi bù. Chức năng lấy mẫu mới nhất hiện đọc dòng được lưu sau cùng, không tự tìm mẫu có giờ đo lớn nhất.
- **Đủ khoảng cần xem:** biểu đồ chỉ có các mẫu đã tải vào giao diện. Cần xuất theo khoảng thời gian nếu muốn phân tích một đợt cụ thể.
- **Đúng ý nghĩa số nước:** lượng nước được lưu vẫn là giá trị ước tính từ định mức và thời gian tưới, không trở thành phép đo trực tiếp chỉ vì đã ghi vào cơ sở dữ liệu.
- **Đúng mốc bộ đếm:** khi đặt lại lượng nước, mẫu hiển thị và bản sao đã tạo trước đó có thể khác mốc tính. Cần ghi nhận thao tác đặt lại khi so sánh các hàng.

Thông tin đã lưu trong cơ sở dữ liệu và tệp sao lưu là hai dạng khác nhau. Cơ sở dữ liệu phục vụ web đọc hằng ngày; tệp CSV giúp tải xuống, kiểm tra và giữ thêm một bản. Có dữ liệu trên web chưa đủ xác nhận bản sao Google Drive đã được cập nhật.

---

## 8. Đặc tả API REST và kênh WebSocket

Phần này mô tả **cách trang web làm việc với máy chủ**. Có thể hiểu API là các cửa tiếp nhận yêu cầu: web hỏi số liệu, gửi thao tác hoặc xin tải một tệp; máy chủ kiểm tra rồi trả lời. Người sử dụng không cần tự nhập các địa chỉ này, vì các nút trên giao diện đã gọi chúng.

### 8.1. Một yêu cầu từ web gồm những gì?

Ví dụ, khi chọn trạm `tram_01` và mở Tổng quan, web cần hỏi: “Hãy cho biết số liệu mới nhất của trạm này”. Trong mã, yêu cầu đó được viết ngắn gọn là:

```text
GET /devices/tram_01/latest
```

Có thể đọc theo ba phần:

- **`GET`:** xin lấy thông tin.
- **`/devices/tram_01/latest`:** nơi tiếp nhận việc lấy mẫu mới nhất của trạm `tram_01`.
- **Câu trả lời:** số liệu và trạng thái mà máy chủ đang có; nếu trạm chưa có mẫu thì phần số liệu có thể trống.

Tên đầy đủ *REST API* trong báo cáo dùng cho nhóm yêu cầu kiểu hỏi–đáp này. “Endpoint” chỉ là tên kỹ thuật của từng địa chỉ tiếp nhận, không phải một màn hình mới mà người dùng phải mở.

### 8.2. Lấy thông tin khác gửi thay đổi như thế nào?

Những từ đứng trước địa chỉ giúp phân biệt mục đích của yêu cầu:

| Cách viết | Cách hiểu đơn giản | Ví dụ trong web |
| :--- | :--- | :--- |
| **GET** | Lấy thông tin đang có | Danh sách trạm, mẫu mới nhất, lịch sử, tệp CSV |
| **POST** | Gửi một yêu cầu mới | Đăng nhập, gửi lệnh tưới, gửi bộ cài đặt |
| **PATCH** | Sửa một số thông tin | Đổi tên trạm hoặc cập nhật tài khoản |
| **DELETE** | Yêu cầu xóa một mục | Xóa thiết bị hoặc tài khoản theo quyền |

Ví dụ, nút Làm mới chủ yếu lấy lại thông tin; nút Mở van gửi một yêu cầu làm thay đổi vận hành. Vì tác động khác nhau, máy chủ cũng kiểm tra quyền và điều kiện theo chức năng tương ứng.

### 8.3. Các nhóm chức năng web gọi đến máy chủ

Các bảng dưới giữ lại địa chỉ để tiện tra cứu. **Công khai** nghĩa là API hiện chưa yêu cầu đăng nhập cho địa chỉ đó; **User/Admin** và **Admin** là các mức quyền được máy chủ kiểm tra.

**Khi xem hoặc lấy dữ liệu:**

| Người dùng cần gì? | Địa chỉ tương ứng | Quyền theo mã hiện tại |
| :--- | :--- | :--- |
| Xem danh sách trạm | `GET /devices` | Công khai |
| Xem mẫu mới nhất | `GET /devices/{id}/latest` | Công khai |
| Xem lịch sử số đo | `GET /devices/{id}/history` | Công khai |
| Xem số đo theo loại cảm biến | `GET /sensor_data` | Công khai |
| Xem sự kiện của trạm | `GET /devices/{id}/events` | Công khai |
| Xem cảnh báo, lịch sử lệnh và hoạt động hệ thống | `GET /alerts`, `GET /commands`, `GET /history` | Công khai |
| Đọc bộ cài đặt đã lưu | `GET /config` | User/Admin |
| Kiểm tra khoảng dữ liệu và tải CSV | `GET /devices/{id}/export_check`, `GET /devices/{id}/export_csv` | Công khai |
| Xem danh sách hoặc tải tệp sao lưu | `GET /backups`, `GET /backups/{file}` | User/Admin |
| Đọc thông tin tài khoản đang đăng nhập | `GET /users/me` | Có phiên đăng nhập hợp lệ |

**Khi gửi thao tác hoặc thay đổi:**

| Người dùng cần làm gì? | Địa chỉ tương ứng | Quyền theo mã hiện tại |
| :--- | :--- | :--- |
| Đăng ký hoặc đăng nhập | `POST /register`, `POST /login` | Chưa cần phiên đăng nhập trước đó |
| Điều khiển bơm, van, chế độ, đặt lại nước hoặc đồng bộ giờ | `POST /commands` | User/Admin |
| Lưu và gửi bộ cài đặt | `POST /config` | Admin |
| Đổi tên hoặc xóa thiết bị | `PATCH /devices/{id}`, `DELETE /devices/{id}` | User/Admin |
| Tạo thiết bị mới | `POST /devices` | Admin |
| Tạo lại tệp số liệu hôm nay | `POST /backups/generate_today` | User/Admin |
| Xem, thêm, sửa hoặc xóa tài khoản | `GET/POST /users`, `PATCH/DELETE /users/{id}` | Admin |

Trong các địa chỉ, `{id}` hoặc `{file}` là vị trí thay bằng mã thiết bị, mã tài khoản hoặc tên tệp phù hợp. Một số yêu cầu còn cần tham số như mã trạm, số mẫu hoặc thời gian bắt đầu/kết thúc.

Ví dụ, lịch sử số đo mặc định trả **120 mẫu**, tối đa **500 mẫu** trong một lần lấy theo mã hiện tại. Đây là số mẫu, không phải số phút hay số giờ; khoảng thời gian bao phủ phụ thuộc nhịp gửi của trạm.

Hai nhóm dùng riêng gồm **`/ws/sensor_data`** để nhận cập nhật liên tục và **`/drive-backup/...`** để chương trình sao lưu Google Drive lấy dữ liệu bằng khóa truy cập riêng. Khóa sao lưu không phải mật khẩu người vận hành và không cần nhập vào các ví dụ hướng dẫn.

Việc một tab bị ẩn trên giao diện và việc một API yêu cầu đăng nhập là hai cơ chế khác nhau. Bảng trên mô tả kiểm tra ở máy chủ, vì vậy một số API đọc dữ liệu vẫn công khai dù tab Nhật ký chỉ được mở cho User/Admin trên web.

### 8.4. Máy chủ biết người gửi yêu cầu có quyền gì bằng cách nào?

Sau khi đăng nhập đúng, máy chủ cấp một **mã phiên truy cập**, thường gọi là *token*. Web gửi kèm mã này khi gọi chức năng cần quyền. Người dùng không cần tự sao chép hay điền mã vào từng thao tác.

Máy chủ kiểm tra mã phiên, tìm tài khoản và đọc quyền hiện tại trước khi xử lý. Có tài khoản Guest chưa đủ để điều khiển; User được vận hành nhưng không được gửi bộ thông số vốn dành cho Admin.

Nếu phiên hết hạn hoặc không hợp lệ, người dùng cần đăng nhập lại. Nếu tài khoản đang hợp lệ nhưng thiếu quyền, đăng nhập lại cùng tài khoản chưa tự mở được chức năng đó; cần dùng tài khoản được cấp đúng quyền.

### 8.5. Ví dụ: từ nút Mở van B đến câu trả lời của máy chủ

Khi người vận hành bấm Mở van B và xác nhận, web gửi yêu cầu đến **`POST /commands`**. Nội dung minh họa là:

```json
{
  "device_id": "tram_01",
  "action": "start",
  "row": 2
}
```

Máy chủ đọc: **trạm `tram_01`, yêu cầu mở van, hàng B**. Sau đó kiểm tra quyền và điều kiện áp dụng, chuyển lệnh sang đường MQTT và ghi vào lịch sử.

Một phần câu trả lời khi bước gửi được phần mềm ghi nhận thành công có dạng:

```json
{
  "mqtt_published": true,
  "status": "published_mqtt"
}
```

Đây là ví dụ về **kết quả gửi**, chưa phải xác nhận van vật lý đã mở hoặc nước đã chảy. Nếu việc gửi MQTT không thực hiện được, mã hiện tại có thể ghi trạng thái `queued_offline`; tên này không có nghĩa đã có tiến trình tự gửi lại lệnh sau đó.

Tương tự, phản hồi “đã lưu cài đặt” cho biết kết quả ở bước lưu/gửi của máy chủ; cần xem thêm phản hồi mới từ trạm để đánh giá phần thiết bị. Với tệp CSV, kết quả cần kiểm tra là tệp tải được, đúng trạm và đúng khoảng thời gian.

### 8.6. Vì sao web tự thay đổi số liệu mà không cần bấm Làm mới?

Ngoài cách hỏi–đáp từng lần, web mở một **kết nối nhận tin liên tục**, gọi là *WebSocket*. Nhờ vậy, khi máy chủ nhận mẫu mới hoặc sự kiện mới, thông tin có thể được đẩy lên màn hình đang mở.

![Sơ đồ 8.6. Cơ chế phối hợp giữa tải dữ liệu nền (REST API) và đẩy dữ liệu tức thời (WebSocket)](./report_images/diagrams/d08_6_rest_websocket.png)

*Sơ đồ 8.6. Sự phối hợp giữa REST API khi mới mở trang và WebSocket để đẩy bản tin mới tức thời.*

Hai cách nhận thông tin bổ sung cho nhau:

| Cách nhận | Khi nào dùng? | Có thể hình dung là gì? |
| :--- | :--- | :--- |
| **API hỏi–đáp** | Mở trang, đổi trạm, làm mới, xem lịch sử, tải tệp hoặc gửi thao tác | Hỏi một việc và nhận câu trả lời cho việc đó |
| **WebSocket** | Nhận mẫu, sự kiện và trạng thái mới trong khi đang xem | Giữ một đường liên lạc để nhận các thông báo tiếp theo |

Kênh WebSocket hiện chưa yêu cầu đăng nhập và máy chủ phát các tin lên kênh chung; trình duyệt dựa vào mã trạm trong tin để chọn thông tin cần hiển thị. Đây không phải kết nối MQTT trực tiếp của trình duyệt với thiết bị.

Nếu đường WebSocket bị đóng, web thử kết nối lại sau khoảng **4 giây**. Trong chế độ Live, giao diện cũng hỏi lại dữ liệu khoảng **30 giây/lần** để bổ sung thông tin có thể bị bỏ lỡ. Kết nối web–máy chủ đang mở chưa chứng minh trạm ngoài vườn vẫn đang gửi mẫu; cần xem thêm thời điểm nhận tin từ thiết bị.

### 8.7. Đọc thông báo lỗi theo việc cần kiểm tra

Các số như 400, 401 hoặc 403 là mã trả lời của máy chủ, không phải mã lỗi cảm biến. Người dùng nên đọc cùng lời giải thích để biết bước tiếp theo.

| Thông báo hoặc mã thường gặp | Cách hiểu | Việc cần kiểm tra |
| :--- | :--- | :--- |
| **401 — Không xác thực được** | Thiếu phiên đăng nhập hoặc phiên không còn hợp lệ | Đăng nhập lại, kiểm tra đúng máy chủ đang sử dụng |
| **403 — Không đủ quyền** | Tài khoản được nhận diện nhưng không được làm việc này | Bậc quyền User/Admin và chức năng đang chọn |
| **400 — Yêu cầu bị từ chối** | Thông tin hoặc điều kiện xử lý không phù hợp; chẳng hạn yêu cầu bật bơm khi bồn báo cạn | Đọc lý do trả về, kiểm tra dữ liệu và điều kiện vận hành |
| **404 — Không tìm thấy** | Địa chỉ hoặc mục cần truy cập không tồn tại ở nơi đang gọi | Mã trạm, tên tệp và địa chỉ máy chủ |
| **422 — Dữ liệu yêu cầu chưa đúng** | Thiếu mục bắt buộc hoặc giá trị không đúng dạng mà API nhận | Ô nhập và nội dung yêu cầu trước khi gửi lại |
| **Lỗi mạng hoặc lỗi xử lý ở máy chủ** | Chưa lấy được câu trả lời hợp lệ | Kết nối web–máy chủ, dịch vụ máy chủ và thông tin lỗi đi kèm |

Khi một khối không tải được, không nên tự hiểu số liệu trống là bằng 0 hoặc thiết bị đã dừng. Sau một thao tác điều khiển, cần phân biệt ba việc: **máy chủ nhận yêu cầu, lệnh được gửi đi và thiết bị báo trạng thái mới**. Đây cũng là cách đọc nhất quán với nhật ký ở phần 7 và luồng hoạt động ở phần 4.

---


## 9. Ba phương án tưới đối chứng (A, B, C)

Ba hàng cây được bố trí để theo dõi **ba cách quyết định khi nào cần tưới**. Hàng A dựa vào giờ đã đặt, hàng B dựa vào độ ẩm đất, còn hàng C xét thêm nhiệt độ và độ ẩm không khí thông qua chỉ số VPD.

Web đặt ba hàng cạnh nhau để người xem dễ đọc trạng thái, lượng nước ước tính và diễn biến độ ẩm. Việc có ba cách tưới tạo cơ sở để làm thí nghiệm so sánh; bản thân giao diện chưa chứng minh cách nào cho cây phát triển tốt hơn hoặc tiết kiệm nước hơn.

### 9.1. Nhìn nhanh sự khác nhau giữa ba hàng

![Sơ đồ 9.1. Nhìn nhanh sự khác nhau giữa ba phương án tưới đối chứng (A, B, C)](./report_images/diagrams/d09_1_three_strategies.png)

*Sơ đồ 9.1. Ba hàng khác nhau ở cách quyết định tưới; các kết quả được đưa về cùng một màn hình để theo dõi.*

| Nội dung | Hàng A | Hàng B | Hàng C |
| :--- | :--- | :--- | :--- |
| Căn cứ bắt đầu | Giờ cài sẵn trên thiết bị | Trung bình hai cảm biến đất B-1, B-3 | Trung bình hai cảm biến đất C-1, C-3 và mức VPD |
| Ví dụ mặc định | 06:00 và 17:00 | Bắt đầu khi đất dưới 35% | Bắt đầu khi đất dưới 38%; ngưỡng được tăng khi VPD cao |
| Căn cứ kết thúc | Đủ thời gian hoặc lượng nước ước tính theo chế độ đã chọn; có giới hạn thời gian tối đa | Đạt ngưỡng ẩm cao, lượng nước giới hạn hoặc thời gian tối đa | Tương tự hàng B, có điều chỉnh ngưỡng và lượng nước theo VPD |
| Nghỉ chờ thấm | Không dùng khoảng nghỉ B/C | Mặc định 30 phút sau một lần tưới | Mặc định 30 phút sau một lần tưới |

Các quy tắc này mô tả hoạt động tự động trong mã nguồn được đối chiếu. Để áp dụng, trạm phải ở chế độ **AUTO**, bồn còn nước và hàng không bị khóa lỗi. Khi vận hành thủ công, người dùng gửi thao tác mở/dừng riêng như phần 5 đã hướng dẫn.

### 9.2. Hàng A: đến giờ thì tưới

Hàng A là cách tưới dễ hình dung nhất: đặt trước hai giờ trong ngày và để thiết bị kiểm tra đồng hồ của mình. Ví dụ, đến **06:00**, hàng A bắt đầu một lần tưới nếu các điều kiện cho phép đã thỏa mãn. Khi chưa đến giờ, đất khô hơn cũng không tự làm hàng A bắt đầu tưới.

Người dùng chọn một trong hai cách kết thúc lần tưới:

| Cách kết thúc | Ví dụ cài đặt | Cách đọc |
| :--- | :--- | :--- |
| Theo lượng nước ước tính | 2 lít/lần | Dừng khi bộ đếm của lần tưới đạt mục tiêu, hoặc chạm giới hạn thời gian trước đó |
| Theo thời gian | 45 giây/lần | Dừng khi đủ 45 giây, hoặc chạm giới hạn thời gian ngắn hơn nếu có |

**45 giây và 2 lít là hai lựa chọn khác nhau**, không phải hai giá trị tương đương. Mặc định trong mã là dừng theo lượng nước; giá trị 45 giây chỉ được dùng khi chọn dừng theo thời gian.

Lịch tưới phụ thuộc đồng hồ trên thiết bị. Vì vậy, khi đọc nhật ký hàng A, cần đối chiếu giờ của trạm với giờ trên web; sửa giờ máy tính không tự sửa giờ thiết bị.

### 9.3. Hàng B: đất khô thì tưới, đủ ẩm thì nghỉ

Hàng B lấy trung bình số đo của hai cảm biến B-1 và B-3. Ví dụ, hai điểm báo **30% và 34%** thì giá trị dùng để so sánh là **32%**. Với ngưỡng bắt đầu mặc định 35%, giá trị này đủ điều kiện khởi động một lần tưới khi hàng đang sẵn sàng.

![Sơ đồ 9.2. Lưu đồ một chu kỳ tưới tự động của Hàng B theo độ ẩm đất](./report_images/diagrams/d09_2_row_b_logic.png)

*Sơ đồ 9.2. Một lượt tưới hàng B. Sơ đồ lược bỏ nhánh dừng bảo vệ để tập trung vào cách xét độ ẩm.*

Hai ngưỡng 35% và 55% tạo một khoảng cách giữa lúc bật và lúc tắt, giúp tránh bật/tắt liên tục khi số đo chỉ dao động nhẹ. Trong khoảng giữa hai ngưỡng, quyết định còn phụ thuộc hàng đang chờ hay đang tưới.

Khoảng nghỉ 30 phút dành thời gian cho nước thấm và số đo thay đổi. Trong thời gian này, hàng B chưa khởi động lại chỉ vì số đo vẫn thấp. Giới hạn lượng nước và thời gian có thể kết thúc lần tưới trước khi đất đạt 55%.

### 9.4. Hàng C: xét thêm tình trạng không khí

Hàng C cũng theo dõi hai cảm biến đất, nhưng bổ sung VPD được tính từ nhiệt độ và độ ẩm không khí. Trong cách điều khiển của dự án, VPD cao là tín hiệu để điều chỉnh các mức cài đặt tưới. Chỉ số này không phải số đo trực tiếp lượng nước cây đang hút.

Ví dụ với bộ mặc định, khi **VPD từ 1,50 kPa trở lên**, mã điều khiển cộng 8 điểm phần trăm vào cả ngưỡng bắt đầu và ngưỡng dừng theo độ ẩm. Đồng thời, mức nước mục tiêu được nhân với 1,35.

![Sơ đồ 9.3. Cách Hàng C tự động điều chỉnh ngưỡng tưới và lượng nước theo chỉ số VPD](./report_images/diagrams/d09_3_row_c_vpd.png)

*Sơ đồ 9.3. Ví dụ điều chỉnh hàng C theo bộ thông số mặc định; lượng nước mục tiêu vẫn là giá trị ước tính.*

Nếu đất hàng C đang ở 42%, mức này chưa thấp hơn ngưỡng cơ sở 38%, nhưng đã thấp hơn ngưỡng điều chỉnh 46%. Vì vậy, khi VPD đủ cao và hàng sẵn sàng, hàng C có thể bắt đầu tưới sớm hơn so với lúc chưa điều chỉnh.

Mức tăng từ 38% lên 46% là **8 điểm phần trăm**. Mức tăng nước từ 2 lên 2,7 lít là **35%**. Hai cách diễn đạt này có ý nghĩa khác nhau. Các giá trị là lựa chọn điều khiển của dự án, cần được đánh giá bằng thí nghiệm trước khi kết luận về lợi ích đối với cây.

### 9.5. Đọc trạng thái của các hàng trên web

![Hình 9. Ba khối cấu hình và trạng thái tự động](../web-hmi/src/assets/guide/auto.webp)

*Hình 9. Đọc tên hàng trước, sau đó xem chế độ, trạng thái van và các ngưỡng được hiển thị trong từng khối.*

| Trạng thái thường gặp | Ý nghĩa dễ hiểu | Điều cần đối chiếu |
| :--- | :--- | :--- |
| Chờ | Chưa bắt đầu một lần tưới | Giờ đặt, độ ẩm và chế độ đang chọn |
| Đang tưới tự động | Thiết bị báo hàng đang chạy theo quy tắc tự động | Van, bơm, thời điểm mẫu và sự kiện bắt đầu |
| Chờ thấm | Hàng B/C đang nghỉ sau lần tưới | Khoảng nghỉ đã cài; chưa coi đây là lỗi |
| Khóa lỗi | Hàng đang bị chặn hoạt động | Nguyên nhân trong nhật ký và tình trạng ngoài vườn |
| Thủ công | Hoạt động theo thao tác điều khiển | Người gửi lệnh và trạng thái trạm báo lại |

Khi bồn báo cạn, phần điều khiển có cơ chế ngắt bảo vệ; khi không còn van nào mở, bơm cũng cần được tắt theo điều kiện liên động. Vì hệ thống hiện **không dùng cảm biến lưu lượng**, báo cáo không xem việc tắc ống hoặc không có nước chảy là lỗi được phát hiện bằng cảm biến dòng nước.

Trạng thái van/bơm trên màn hình là thông tin thiết bị gửi về. Muốn xác nhận nước tới từng chậu vẫn cần quan sát hoặc đo kiểm thực tế.

### 9.6. So sánh A/B/C sao cho có ý nghĩa

Biểu đồ ba hàng nên được đọc trên **cùng khoảng thời gian**, cùng cách tính lượng nước và cùng mốc bắt đầu bộ đếm. Nếu vừa đặt lại nước hàng B nhưng chưa đặt lại A/C, ba số tổng hiện tại chưa phù hợp để kết luận hàng nào dùng ít nước hơn.

Một lần đối chiếu nên ghi rõ thời gian theo dõi, các mức cài đặt, định mức đầu nhỏ giọt và những lần can thiệp thủ công. Các yếu tố như số cây, đất và điều kiện chăm sóc cũng cần được giữ tương đồng hoặc ghi lại để giải thích chênh lệch.

Lượng nước trên web là số ước tính hoặc số bộ đếm do trạm gửi lên, không phải phép đo bằng cảm biến lưu lượng. Để báo cáo kết quả thí nghiệm, cần kiểm tra cách tính bộ đếm của đúng bản chương trình đang chạy và bổ sung phép đo thực tế khi cần. Phần 10 trình bày cách tính cùng giới hạn này.

---

## 10. Cấu hình thiết bị và công thức tính toán

Cấu hình là những con số người dùng đặt để thiết bị biết **khi nào tưới, khi nào dừng và cách hiểu số đo**. Các công thức bên dưới giải thích cách đổi số đọc cảm biến thành giá trị dễ theo dõi, đồng thời làm rõ nguồn gốc số lít nước trên web.

### 10.1. Chọn nhóm cài đặt theo việc cần thay đổi

![Hình 10. Màn hình cấu hình theo từng hàng](../web-hmi/src/assets/guide/settings.webp)

*Hình 10. Chọn đúng hàng cần chỉnh, đọc đơn vị của ô nhập rồi kiểm tra lại bộ thông số trước khi gửi.*

| Muốn thay đổi điều gì? | Nhóm cài đặt cần tìm | Tác dụng |
| :--- | :--- | :--- |
| Hàng A tưới lúc nào? | Hai mốc giờ trong ngày | Đặt thời điểm thiết bị bắt đầu xét tưới |
| Hàng A tưới trong bao lâu? | Cách dừng theo giây hoặc theo lít | Chọn căn cứ kết thúc một lần tưới |
| Đất khô tới mức nào thì tưới? | Ngưỡng thấp của B/C | Đặt điều kiện bắt đầu |
| Đất ẩm tới mức nào thì dừng? | Ngưỡng cao của B/C | Đặt một điều kiện kết thúc |
| Chờ bao lâu mới xét tưới lại? | Khoảng nghỉ chờ thấm | Áp dụng cho B/C sau một lần tưới |
| Không khí khô hơn thì điều chỉnh ra sao? | Nhóm VPD của hàng C | Chỉnh ngưỡng đất và lượng nước mục tiêu |
| Số đo đất đang bị lệch? | Mốc khô/ướt của từng cảm biến | Đổi cách quy đổi số đọc thành phần trăm |
| Mỗi đầu nhỏ giọt cấp bao nhiêu nước? | Định mức 12 chậu, đơn vị lít/giờ | Làm cơ sở ước tính lượng nước |

Trong chế độ Live, máy chủ yêu cầu quyền Admin khi gửi bộ cài đặt. Sau khi gửi, bản lưu trên máy chủ và thông báo gửi thành công giúp kiểm tra quá trình truyền; chưa thay thế việc xác nhận thiết bị đã áp dụng đúng bộ mới.

### 10.2. Đọc bộ mặc định và đơn vị

Các giá trị dưới đây là **mặc định trong mã nguồn**, không khẳng định trạm ngoài vườn đang dùng đúng bộ này. Bộ đã lưu hoặc đã gửi trước đó có thể khác.

| Thông số | Giá trị mặc định | Cách hiểu | Tên trong mã để tra cứu |
| :--- | :--- | :--- | :--- |
| Giờ tưới A | Mặc định 06:00 và 17:00 | Chọn 1–24 mốc/ngày, mỗi mốc một giờ riêng | `scheduleHour`, `scheduleMinute` |
| Cách dừng A | Theo lượng nước | Có thể chuyển sang theo thời gian | `row1Mode` |
| Thời lượng A nếu chọn theo giây | 45 giây | Không dùng làm thời lượng khi chọn theo lít | `row1DurationSec` |
| Nước mục tiêu A/B/C | Mỗi hàng 2 lít/lần | Giá trị của một lần tưới, khác tổng bộ đếm | `targetL` |
| Thời gian tối đa A/B/C | Mỗi hàng 900 giây | Tương đương 15 phút | `maxSeconds` |
| Ngưỡng đất B | Bắt đầu dưới 35%, dừng từ 55% | Dùng trung bình hai cảm biến B | `low[0]`, `high[0]` |
| Ngưỡng cơ sở C | Bắt đầu dưới 38%, dừng từ 58% | Chưa cộng phần điều chỉnh VPD | `low[1]`, `high[1]` |
| Nghỉ chờ thấm B/C | Mỗi hàng 1.800 giây | Tương đương 30 phút | `soakSeconds` |
| Mốc VPD điều chỉnh C | 1,50 kPa | Bắt đầu điều chỉnh khi đạt hoặc vượt mốc | `vpdHot` |
| Tăng hai ngưỡng đất C | 8 điểm phần trăm | Ví dụ 38% thành 46% | `vpdThresholdBoost` |
| Tăng nước mục tiêu C | 0,35 | Tương đương tăng 35%, nhân với 1,35 | `vpdVolumeBoost` |
| Mốc cảm biến khô/ướt | 3.100 / 1.250 | Hai số đọc tham chiếu cho mỗi cảm biến | `soilDry`, `soilWet` |
| Định mức mỗi đầu nhỏ giọt | 2 lít/giờ | 12 đầu, chia thành ba hàng, mỗi hàng bốn đầu | `potDripRateLph` |

Hai giới hạn “lít/lần” và “giây/lần” cùng tồn tại để kết thúc lượt tưới theo điều kiện tới trước. Nâng mục tiêu nước không có nghĩa lượt tưới chắc chắn dài hơn nếu giới hạn thời gian vẫn giữ nguyên.

### 10.3. Từ số đọc cảm biến đến độ ẩm đất

Cảm biến gửi về một số đếm, thường gọi là **ADC**. Số này cần được so với hai mốc khô và ướt của chính cảm biến đó để đổi sang thang 0–100%.

![Sơ đồ 10.1. Quy đổi từ số đọc cảm biến thô (ADC) sang phần trăm độ ẩm đất (0–100%)](./report_images/diagrams/d10_1_adc_to_moisture.png)

*Sơ đồ 10.1. Quy đổi số đọc cảm biến sang phần trăm. Ví dụ thể hiện bước quy đổi, chưa xét bước làm mượt số đo.*

$$
\text{Độ ẩm quy đổi (\%)} = \frac{\text{Mốc khô} - \text{Số đang đọc}}{\text{Mốc khô} - \text{Mốc ướt}} \times 100
$$

Với ví dụ trên: `(3100 − 2175) / (3100 − 1250) × 100 = 50%`. Mã giới hạn kết quả trong khoảng 0–100%. Trong chương trình STM32 được đối chiếu, giá trị còn được làm mượt bằng cách kết hợp số mới với số trước, nên số gửi lên web có thể thay đổi từ từ.

Mốc 3.100 và 1.250 là giá trị khởi đầu, cần hiệu chuẩn riêng cho từng cảm biến. Phần trăm này thể hiện vị trí trên thang khô–ướt đã đặt; chưa phải kết quả đo độ ẩm thể tích của đất bằng phương pháp chuẩn. Nếu đặt sai mốc, điều kiện tự động cũng có thể bị đánh giá sai; trường hợp mốc khô không lớn hơn mốc ướt hiện được hàm quy đổi trả về 0%.

### 10.4. Tính VPD từ nhiệt độ và độ ẩm không khí

VPD giúp biểu diễn tình trạng không khí bằng một con số kết hợp **nhiệt độ** và **độ ẩm tương đối**. Trong phạm vi web, người xem chỉ cần hiểu: khi nhiệt độ giữ nguyên, độ ẩm không khí giảm thì VPD tăng. Hàng C dùng giá trị này để chọn có áp dụng mức điều chỉnh hay không.

Công thức đang dùng trong mã STM32 và phần tính Demo:

$$
e_s(T) = 0.6108 \times \exp\left(\frac{17.27T}{T + 237.3}\right)
$$

$$
\text{VPD} = e_s(T) \times \left(1 - \frac{\text{RH}}{100}\right)
$$

Trong đó, `T` là nhiệt độ không khí tính bằng °C, `RH` là độ ẩm không khí tính bằng %, còn kết quả VPD có đơn vị kPa. `exp` là phép tính hàm mũ; người vận hành không cần tính tay vì chương trình thực hiện bước này.

| Ví dụ cùng nhiệt độ 30°C | VPD tính gần đúng | So với mốc mặc định 1,50 kPa |
| :--- | :--- | :--- |
| Độ ẩm không khí 80% | 0,85 kPa | Chưa áp dụng mức điều chỉnh |
| Độ ẩm không khí 60% | 1,70 kPa | Áp dụng mức điều chỉnh |

Đây là VPD tính từ không khí, chưa dùng nhiệt độ lá. Ví dụ chỉ giải thích hoạt động của quy tắc trong chương trình, chưa đánh giá cây có cần lượng nước cụ thể nào trong thực tế.

### 10.5. Ước tính lượng nước từ đầu nhỏ giọt và thời gian

Hệ thống hiện không dùng cảm biến lưu lượng. Cách ước tính theo định mức có thể hiểu đơn giản: **biết mỗi giờ một đầu cấp khoảng bao nhiêu lít, rồi nhân với thời gian tưới**.

![Hình 11. Chi tiết đầu nhỏ giọt của một chậu](../web-hmi/src/assets/guide/dripper.webp)

*Hình 11. Đọc định mức của một chậu theo đơn vị lít/giờ; đây là thông số dùng để tính, không phải số đo từ cảm biến dòng nước.*

![Hình 12. Lưới cấu hình 12 chậu](../web-hmi/src/assets/guide/drip-grid.webp)

*Hình 12. Kiểm tra đủ bốn chậu trên mỗi hàng A/B/C trước khi cộng định mức của hàng đó.*

$$
Q_{\text{hàng}} = q_1 + q_2 + q_3 + q_4 \quad (\text{lít/giờ})
$$

$$
V_{\text{ước tính}} = Q_{\text{hàng}} \times \frac{t_{\text{giây}}}{3600} \quad (\text{lít})
$$

Ví dụ, bốn đầu cùng có định mức 2 lít/giờ thì cả hàng là **8 lít/giờ**, tương đương khoảng **0,133 lít/phút**. Nếu bơm và van của hàng hoạt động trong 15 phút, lượng nước tính theo định mức là `8 × 15 / 60 = 2 lít`.

Nếu hàng C tăng mục tiêu từ 2 lên 2,7 lít, cùng định mức này sẽ cần khoảng **20 phút 15 giây**. Giới hạn mặc định 15 phút sẽ tới trước, nên không thể chỉ nhìn mục tiêu 2,7 lít rồi kết luận hàng chắc chắn nhận đủ lượng đó.

**Điểm cần phân biệt trong mã hiện tại:** phần Demo trên web tính nước theo bảng định mức từng chậu. Hàm cập nhật lượng nước trong mã STM32 `firmware_stm32/Core/Src/irrigation_ctrl.c` được đối chiếu vẫn dùng mức cố định **1,8 lít/phút** cho hàng đang mở khi bơm bật. Backend tiếp nhận bộ đếm do trạm gửi và điều chỉnh mốc hiển thị khi đặt lại; không tự tính lại toàn bộ theo bảng 12 chậu. Vì vậy, chưa thể coi mọi số lít ở chế độ Live đều đã được tính theo định mức trên web. Cần đối chiếu đúng bản chương trình đã nạp để xác nhận cách tính ngoài vườn.

Định mức có thể được kiểm tra bằng cách hứng nước trong một khoảng thời gian rồi quy đổi về lít/giờ. Dù đã hiệu chỉnh, cách ước tính vẫn không tự phát hiện được đầu tắc, ống tuột hay bơm không cấp nước; các tình huống đó cần kiểm tra thực tế.

### 10.6. Tính mức chênh lệch nước so với hàng A

Khi đã có lượng nước của ba hàng trên cùng khoảng theo dõi, có thể lấy A làm mốc so sánh:

$$
\text{Mức giảm so với A (\%)} = \frac{V_A - V_X}{V_A} \times 100 \quad (X = B\text{ hoặc }C)
$$

Ví dụ, A là 10 lít và B là 8 lít thì B thấp hơn A **20%**. Nếu C là 11 lít, kết quả là **−10%**, nghĩa là C cao hơn A 10%. Khi A bằng 0, không tính tỷ lệ này vì phép chia không có nghĩa.

Nếu đầu vào là lượng nước ước tính, kết quả cũng chỉ là tỷ lệ chênh lệch của số ước tính. Cần có dữ liệu thí nghiệm và kiểm tra lượng nước thực tế trước khi dùng tỷ lệ đó làm kết luận về hiệu quả tiết kiệm nước.

### 10.7. Kiểm tra lại sau khi thay đổi cài đặt

Trình tự đọc và kiểm tra có thể thực hiện theo bốn bước:

1. **Chọn đúng trạm và hàng:** kiểm tra tên trạm, A/B/C và chế độ Demo hay Live.
2. **Kiểm tra số và đơn vị:** phân biệt giây với phút, lít/lần với lít/giờ, phần trăm với điểm phần trăm.
3. **Gửi bộ cài đặt bằng tài khoản đủ quyền:** đọc kết quả gửi và bản cài đặt máy chủ lưu lại.
4. **Đối chiếu trạm sau đó:** xem số liệu, sự kiện và trạng thái trạm báo lại; nếu kiểm chứng lượng nước thì bổ sung đo thực tế.

Thông báo gửi thành công chưa cho biết thiết bị đang chạy đúng toàn bộ bộ thông số mới. Khi chưa có phản hồi gắn phiên bản cài đặt từ thiết bị, báo cáo cần giữ riêng việc “đã gửi” và “đã xác nhận áp dụng”.

---

## 11. Bảo mật, xác thực và kiểm soát truy cập

Phần này trả lời ba câu hỏi gần với việc sử dụng web: **ai đang truy cập, người đó được làm gì và những thông tin nào cần giữ kín**. Hệ thống đã có tài khoản và kiểm tra quyền cho các thao tác thay đổi, nhưng một số đường đọc dữ liệu hiện vẫn mở công khai trong mã.

### 11.1. Ba mức tài khoản dùng để làm gì?

![Hình 14. Vùng tạo tài khoản và lựa chọn vai trò](../web-hmi/src/assets/guide/accounts.webp)

*Hình 14. Khu vực quản lý tài khoản: đọc vai trò của người dùng trước khi cấp quyền vận hành hoặc quản trị.*

| Vai trò | Mục đích sử dụng | Ví dụ quyền được máy chủ kiểm tra |
| :--- | :--- | :--- |
| **Guest — người xem** | Theo dõi hệ thống | Không được gửi lệnh điều khiển hoặc gửi bộ cài đặt |
| **User — người vận hành** | Thực hiện công việc vận hành | Gửi lệnh, đọc cấu hình, dùng chức năng tệp sao lưu; theo mã hiện tại còn được đổi tên và xóa thiết bị |
| **Admin — người quản trị** | Quản lý tài khoản và thông số hệ thống | Có quyền vận hành, gửi bộ cài đặt, tạo thiết bị và quản lý tài khoản |

Tài khoản tự đăng ký được máy chủ tạo ở mức **Guest**. Muốn vận hành cần được Admin cấp quyền phù hợp. Không chỉ dựa vào tên tài khoản hoặc một nút chọn trên trình duyệt để có quyền cao hơn.

Đây là phân quyền theo vai trò trong mã hiện tại. Chưa nên diễn giải rằng mỗi User chỉ truy cập được trạm của riêng mình; các thao tác đã đối chiếu chủ yếu kiểm tra vai trò, chưa áp dụng đầy đủ việc giới hạn từng trạm theo từng tài khoản.

### 11.2. Từ lúc đăng nhập đến lúc được phép thao tác

![Sơ đồ 11.1. Luồng kiểm tra từ lúc đăng nhập đến lúc được phép thực thi thao tác](./report_images/diagrams/d11_1_auth_security.png)

*Sơ đồ 11.1. Luồng kiểm tra đối với chức năng cần đăng nhập. Một số chức năng chỉ đọc hiện chưa đi qua đầy đủ luồng này.*

**Mã phiên**, thường gọi là token, giúp web chứng minh đã đăng nhập ở những yêu cầu tiếp theo. Mặc định trong backend, phiên có hạn **720 phút, tương đương 12 giờ**, và có thể được thay đổi qua cấu hình máy chủ.

Nếu mã phiên hết hạn hoặc không hợp lệ, yêu cầu bị từ chối và người dùng cần đăng nhập lại. Nếu phiên còn hợp lệ nhưng vai trò không đủ quyền, đăng nhập lại cùng tài khoản không tự mở được chức năng. Khi kiểm tra yêu cầu, backend đọc tài khoản trong cơ sở dữ liệu để xét vai trò hiện tại.

### 11.3. Mật khẩu và mã phiên được giữ ra sao?

Backend lưu **giá trị băm của mật khẩu**, tức một kết quả dùng để đối chiếu khi đăng nhập, thay vì lưu mật khẩu dạng đọc trực tiếp. Mã sử dụng PBKDF2-SHA256 kèm một phần ngẫu nhiên riêng cho mỗi mật khẩu; khi người dùng đăng nhập, chương trình tính lại để kiểm tra.

Mã phiên được ký bằng khóa phía máy chủ. Khóa này khác mật khẩu người dùng và cần được giữ trong cấu hình riêng. Nếu chưa đặt khóa ổn định, mã hiện tại tạo khóa ngẫu nhiên cho lần chạy, nên sau khi backend khởi động lại, các phiên đã cấp có thể không còn hợp lệ.

Web hiện nhớ phiên đăng nhập trong bộ nhớ cục bộ của trình duyệt để thuận tiện khi mở lại trang. Đây vẫn là thông tin cấp quyền truy cập, không nên sao chép vào báo cáo, ảnh hướng dẫn hoặc gửi chung với mã nguồn. Trên máy dùng chung, người dùng cần đăng xuất sau khi thao tác; báo cáo chưa coi việc đăng xuất trên một trình duyệt là cơ chế thu hồi mọi mã phiên đã cấp.

### 11.4. Quyền tài khoản khác điều kiện cho phép tưới

Có quyền gửi lệnh mới chỉ là bước kiểm tra **người gửi**. Hệ thống còn phải xét nội dung yêu cầu và các điều kiện vận hành.

| Lớp kiểm tra | Câu hỏi được trả lời | Ví dụ |
| :--- | :--- | :--- |
| Giao diện | Người dùng có đang thao tác đúng ngữ cảnh? | Chọn trạm, xem cảnh báo, xác nhận trước khi gửi |
| Máy chủ | Tài khoản đủ quyền và yêu cầu có phù hợp? | Guest bị chặn gửi lệnh; yêu cầu bật bơm được xét các điều kiện tương ứng |
| Thiết bị | Có thể thực hiện theo trạng thái tại chỗ? | Điều kiện bồn nước và liên động giữa bơm với van |
| Kiểm tra thực tế | Nước có tới cây đúng như mong muốn? | Quan sát van, bơm và lượng nước tại chậu |

Ẩn một nút trên web giúp tránh thao tác nhầm nhưng không thay thế kiểm tra ở máy chủ. Tương tự, máy chủ chấp nhận lệnh không tự chứng minh phần cứng đã chạy đúng. Các lớp kiểm tra cần được đọc riêng khi đánh giá một lần vận hành.

### 11.5. Những điểm đã có và những điểm cần hoàn thiện

Bảng dưới mô tả bản mã được đối chiếu, không phải kết quả kiểm tra cấu hình đang chạy trên VPS.

| Nội dung | Hiện trạng theo mã | Hướng hoàn thiện |
| :--- | :--- | :--- |
| Đăng ký và cấp quyền | Tự đăng ký nhận Guest; quản lý tài khoản yêu cầu Admin | Giữ quy trình cấp quyền rõ ràng, cấp đúng mức cần dùng |
| Đọc dữ liệu và nhận cập nhật | Nhiều API đọc và kênh WebSocket chưa yêu cầu đăng nhập | Xác định dữ liệu nào công khai, dữ liệu nào phải kiểm tra tài khoản |
| Chọn trạm nhận tin | Web nhận luồng cập nhật chung rồi lọc mã trạm | Lọc và kiểm tra quyền trạm từ phía máy chủ nếu cần tách người dùng |
| Quyền theo từng trạm | Kiểm tra vai trò chưa đồng nghĩa kiểm tra quyền sở hữu trạm | Bổ sung giới hạn theo trạm cho những chức năng cần phân tách |
| Trang web được phép gọi máy chủ | Cấu hình CORS đang dùng danh sách rộng `*` | Giới hạn về các địa chỉ web cần dùng; không coi CORS là thay thế đăng nhập |
| Trạm lạ gửi bản tin | Backend có thể tự thêm trạm khi gặp mã mới | Kiểm soát mã trạm được tiếp nhận và quyền gửi tin tại broker |
| Mật khẩu khi tạo tài khoản | Mức tối thiểu trong mã hiện là bốn ký tự | Tăng yêu cầu mật khẩu phù hợp trước khi mở rộng người sử dụng |
| Khóa truy cập sao lưu | Chương trình sao lưu đọc khóa từ Script Properties, nhưng hàm cài đặt hiện còn chứa sẵn giá trị khóa | Bỏ giá trị bí mật khỏi mã kịch bản và chỉ thiết lập trong nơi lưu cấu hình riêng |
| Xác nhận cài đặt đã áp dụng | Có bản lưu và kết quả gửi, chưa có đối soát phiên bản đầy đủ từ thiết bị | Bổ sung phản hồi phiên bản để phân biệt bản đã gửi với bản đang chạy |

Việc mở dữ liệu đọc công khai là một lựa chọn cần được ghi rõ. Không nên suy ra rằng toàn bộ số liệu và nhật ký đều được bảo vệ chỉ vì web đã có màn hình đăng nhập.

### 11.6. Những thông tin cần tách khỏi bản báo cáo và gói chia sẻ

| Thông tin | Nơi sử dụng | Cách thể hiện trong tài liệu |
| :--- | :--- | :--- |
| Mật khẩu tài khoản | Đăng nhập web | Chỉ hướng dẫn vị trí nhập, không ghi mật khẩu thật |
| Mã phiên đăng nhập | Web gửi yêu cầu cần quyền | Giải thích vai trò, không sao chép mã thật |
| Khóa ký phiên | Cấu hình backend | Chỉ nêu tên cấu hình như `JWT_SECRET` |
| Thông tin đăng nhập MQTT | Kết nối thiết bị/máy chủ với broker | Dùng ví dụ thay thế, không đưa thông tin thật vào hình |
| Khóa đọc dữ liệu sao lưu | Backend và Google Apps Script | Chỉ nêu tên trường hoặc vị trí thiết lập |

Khi tạo hình hướng dẫn hoặc chia sẻ gói dự án, cần xem lại vùng tài khoản và cấu hình kết nối trước khi xuất. Các mô tả trong phần này giải thích thiết kế và giới hạn hiện tại; chưa phải xác nhận hệ thống đã hoàn tất kiểm thử bảo mật.

---


## 12. Giải thích thuật ngữ

| Thuật ngữ          | Tên đầy đủ tiếng Anh             | Giải thích ngắn gọn theo ngữ cảnh dự án                                                                                                       |
| :------------------- | :------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ADC**        | *Analog-to-Digital Converter*        | Bộ chuyển đổi tín hiệu tương tự (điện áp cảm biến đất) sang giá trị số nguyên trong vi điều khiển.                             |
| **CORS**       | *Cross-Origin Resource Sharing*      | Cơ chế an toàn của trình duyệt kiểm soát việc trang web gọi API từ một tên miền hoặc cổng khác.                                      |
| **CRLF**       | *Carriage Return, Line Feed*         | Cặp ký tự xuống dòng tiêu chuẩn của hệ điều hành Windows (`\r\n`), dùng trong xuất tệp bảng tính CSV.                              |
| **EMQX**       | *Erlang Enterprise MQTT Broker*      | Phần mềm máy chủ trung gian định tuyến các bản tin MQTT hiệu năng cao giữa thiết bị và VPS.                                            |
| **Epoch**      | *Unix Epoch Time*                    | Số giây trôi qua kể từ mốc 00:00:00 UTC ngày 01/01/1970, dùng để đồng bộ giờ RTC cho vi điều khiển.                                  |
| **HMI**        | *Human–Machine Interface*           | Giao diện người–máy; trong dự án là ứng dụng web tương tác người dùng trên trình duyệt.                                            |
| **Idempotent** | *Idempotence (Tính lặp an toàn)*  | Đặc tính của một thao tác mà khi thực hiện lặp lại nhiều lần vẫn cho ra cùng một kết quả duy nhất.                                 |
| **JWT**        | *JSON Web Token*                     | Chuỗi mã định danh phiên làm việc có chữ ký điện tử an toàn, truyền trong HTTP Header `Authorization`.                               |
| **NVS**        | *Non-Volatile Storage*               | Phân vùng bộ nhớ không bị mất dữ liệu khi ngắt nguồn (như Flash hoặc EEPROM trên vi điều khiển).                                     |
| **Offset**     | *Software Compensation Offset*       | Giá trị bù trừ phần mềm được cộng/trừ vào số đo tích lũy thô để phục vụ tính năng đặt lại lượng nước về 0.             |
| **QoS**        | *Quality of Service (MQTT)*          | Mức độ đảm bảo giao nhận bản tin trong MQTT (QoS 0: gửi tối đa một lần; QoS 1: đảm bảo nhận ít nhất một lần).                    |
| **Retained**   | *Retained Message (MQTT)*            | Bản tin mới nhất được broker lưu giữ lại để cấp ngay cho client mới kết nối vào topic đó.                                           |
| **RSSI**       | *Received Signal Strength Indicator* | Chỉ số cường độ tín hiệu sóng di động thu được từ modem 4G, tính bằng đơn vị dBm.                                                 |
| **RTC**        | *Real-Time Clock*                    | Mạch đồng hồ thời gian thực tích hợp pin nuôi (DS3231) trên bo mạch thiết bị biên.                                                      |
| **SHA-256**    | *Secure Hash Algorithm 256-bit*      | Thuật toán băm mật mã tạo chuỗi kiểm tra 64 ký tự, dùng để xác minh tính toàn vẹn của tệp sao lưu.                                |
| **Sparkline**  | *Micro-chart / Sparkline*            | Đồ họa đường thu nhỏ đặt trong các thẻ tóm tắt, giúp nắm bắt nhanh xu hướng dữ liệu gần nhất.                                   |
| **Telemetry**  | *Remote Telemetry Data*              | Bản tin đo đạc định kỳ từ xa gồm các số đo cảm biến và cờ trạng thái của thiết bị ngoài vườn.                                 |
| **VPD**        | *Vapor Pressure Deficit*             | Độ thiếu hụt áp suất hơi nước; chỉ số khí tượng nông nghiệp biểu thị mức độ khô hạn và nhu cầu thoát hơi nước của cây. |

---

## Phụ lục A. Hướng dẫn thao tác và kịch bản vận hành

### A.1. Quy trình bắt đầu một phiên làm việc trên Web HMI

1. **Kiểm tra môi trường:** Quan sát góc trên bên trái thanh điều hướng để biết hệ thống đang ở chế độ **Live** hay **Demo**.
2. **Chọn trạm quản trị:** Tại thanh công cụ đầu trang, chọn đúng trạm (ví dụ: *STM32 + 4G Vườn Cà Chua*). Đối soát `device_id` kỹ thuật.
3. **Đăng nhập phân quyền:** Nếu cần điều khiển hoặc sửa cấu hình, bấm vào biểu tượng tài khoản, nhập Username/Password để nhận quyền User hoặc Admin.
4. **Đánh giá tính mới của số liệu:** Đọc dòng chữ *Cập nhật ... trước* và chỉ báo biểu tượng sóng 4G RSSI để đảm bảo thiết bị đang trực tuyến.

### A.2. Quy trình điều khiển tưới thủ công an toàn

1. **Chuyển chế độ:** Bấm nút chọn chế độ sang **THỦ CÔNG (MANUAL)**.
2. **Mở van nhánh:** Tại thẻ Hàng cần tưới (A, B hoặc C), bấm nút **Mở van**. Đọc kỹ hộp thoại xác nhận rồi bấm Đồng ý.
3. **Bật bơm cấp:** Sau khi thấy biểu tượng van trên sơ đồ chuyển sang màu xanh (đã mở), bấm nút **Bật Bơm** tại thẻ tổng hợp.
4. **Kiểm tra cấp nước:** Theo dõi trạng thái bơm, van và lượng nước ước tính trên web; quan sát nước ra tại đầu nhỏ giọt ngoài vườn. Chỉ số L/phút và hình dòng nước trên sơ đồ không xác nhận được nước thực sự đang chảy vì hệ thống không dùng cảm biến lưu lượng.
5. **Dừng tưới:** Bấm **Tắt Bơm** trước, sau đó bấm **Đóng van** nhánh tương ứng để tránh hiện tượng kích áp đường ống.

### A.3. Ba kịch bản thao tác mẫu đánh giá thiết kế

#### Kịch bản 1: Cán bộ nghiên cứu mới chỉ cần quan sát số liệu

- **Mục tiêu:** Nắm bắt toàn bộ tình trạng sinh trưởng và khí hậu mà không làm thay đổi trạng thái hệ thống.
- **Thao tác:** Mở trình duyệt → Ở chế độ Guest → Xem sơ đồ thủy lực SVG → Bấm vào các điểm đo đất B-1, C-1 trên sơ đồ để xem thông số chi tiết → Mở Tab Hướng dẫn để tra cứu ý nghĩa chỉ số VPD.

#### Kịch bản 2: Kỹ thuật viên tưới thử nghiệm Hàng B

- **Mục tiêu:** Cấp thử 1.5 Lít nước cho riêng luống cà chua B.
- **Thao tác:** Đăng nhập tài khoản User → Kiểm tra bồn nước hiển thị "Đủ nước" → Mở van B → Bật bơm → Theo dõi số lít tích lũy tăng dần trên thẻ Hàng B → Khi đạt 1.5 Lít, bấm Tắt bơm → Đóng van B → Mở Tab Nhật ký kiểm tra dòng sự kiện `manual_start` và `manual_stop`.

#### Kịch bản 3: Chuyên gia phân tích nguyên nhân Hàng C tiêu thụ nhiều nước

- **Mục tiêu:** Giải thích vì sao lượng nước Hàng C tăng đột biến trong đợt nắng nóng.
- **Thao tác:** Tại Tab Tổng quan, bấm vào biểu đồ tổng lượng nước để mở **DetailedChartModal** → Chọn khoảng thời gian 24 giờ → Bật đồng thời đường VPD và đường Lượng nước Hàng C → Đối chiếu thấy các đợt tưới của Hàng C trùng với các đỉnh $VPD > 1.5\text{ kPa}$ → Xuất tệp CSV từ cửa sổ modal để nạp vào phần mềm R/Python phân tích hồi quy.
