# BÁO CÁO KỸ THUẬT PHÂN HỆ WEB HMI VÀ BACKEND VPS

Web HMI (Human–Machine Interface, giao diện người–máy trên trình duyệt) là phần người dùng quan sát và thao tác. Backend là phần mềm máy chủ xử lý dữ liệu và yêu cầu; trong dự án, phần này chạy trên VPS (Virtual Private Server, máy chủ riêng ảo).

**Đề tài:** Hệ thống IoT (Internet of Things, hệ thống các thiết bị kết nối mạng để trao đổi dữ liệu) giám sát và điều khiển tưới nhỏ giọt đối chứng ba hàng cây cà chua, sử dụng vi điều khiển STM32, kết nối mạng di động 4G, giao thức bản tin MQTT và chỉ số VPD (Vapor Pressure Deficit, độ thiếu hụt áp suất hơi nước của không khí).  
**Phạm vi:** Kiến trúc phần mềm, thiết kế giao diện, giao thức dữ liệu, thuật toán xử lý trên web/backend, vận hành, bảo mật, sao lưu và kiểm chứng.  
**Ngày đối chiếu mã nguồn và kiểm tra trong lần cập nhật này:** 16/11/2026.  
**Địa chỉ web của dự án:** [plantwatering.dpdns.org](https://plantwatering.dpdns.org).  
**Tài liệu liên quan:** [Báo cáo kỹ thuật tổng thể](./BAO_CAO_KY_THUAT_KHKT.md).

> **Cách đọc báo cáo:** “Đã triển khai trong mã nguồn” nghĩa là có đường xử lý tương ứng trong bản mã đang đối chiếu. “Đã kiểm thử” chỉ áp dụng cho phép kiểm tra được nêu cụ thể tại mục 19. Sự tồn tại của giao diện, kết quả typecheck (kiểm tra sự phù hợp của kiểu dữ liệu trong mã) hoặc phản hồi HTTP (giao thức trao đổi yêu cầu và phản hồi của web) không đủ để kết luận bơm, van và cảm biến ngoài vườn đã hoạt động đúng. Lần cập nhật này chỉnh sửa tài liệu, không triển khai phần mềm lên VPS và không gửi lệnh điều khiển thiết bị.

**Quy ước thuật ngữ:** Thuật ngữ được giải thích ngay tại lần xuất hiện đầu tiên trong phần nội dung, và nhắc lại ngắn gọn ở những mục chuyên sâu cần đọc độc lập. Bảng tại mục 21 dùng để tra cứu thêm.

## Mục lục

1. [Bài toán và yêu cầu thiết kế](#1-bài-toán-và-yêu-cầu-thiết-kế)
2. [Phương pháp thiết kế và lựa chọn công nghệ](#2-phương-pháp-thiết-kế-và-lựa-chọn-công-nghệ)
3. [Kiến trúc tổng thể và trách nhiệm từng lớp](#3-kiến-trúc-tổng-thể-và-trách-nhiệm-từng-lớp)
4. [Tổ chức mã nguồn](#4-tổ-chức-mã-nguồn)
5. [Giao thức MQTT và hợp đồng dữ liệu](#5-giao-thức-mqtt-và-hợp-đồng-dữ-liệu)
6. [Cơ sở dữ liệu và ý nghĩa thời gian](#6-cơ-sở-dữ-liệu-và-ý-nghĩa-thời-gian)
7. [API, WebSocket và phân quyền](#7-api-websocket-và-phân-quyền)
8. [Luồng cập nhật dữ liệu trên trình duyệt](#8-luồng-cập-nhật-dữ-liệu-trên-trình-duyệt)
9. [Thiết kế giao diện và hướng dẫn thao tác](#9-thiết-kế-giao-diện-và-hướng-dẫn-thao-tác)
10. [Luồng lệnh điều khiển và giới hạn bảo vệ](#10-luồng-lệnh-điều-khiển-và-giới-hạn-bảo-vệ)
11. [Ba phương án tưới A, B, C](#11-ba-phương-án-tưới-a-b-c)
12. [Cấu hình thiết bị và đồng bộ RTC](#12-cấu-hình-thiết-bị-và-đồng-bộ-rtc)
13. [Công thức tính và diễn giải số liệu](#13-công-thức-tính-và-diễn-giải-số-liệu)
14. [Xác thực, bảo mật và truy vết](#14-xác-thực-bảo-mật-và-truy-vết)
15. [Xuất CSV, sao lưu và đồng bộ dữ liệu](#15-xuất-csv-sao-lưu-và-đồng-bộ-dữ-liệu)
16. [Chế độ Demo và trình giả lập STM32](#16-chế-độ-demo-và-trình-giả-lập-stm32)
17. [Tab hướng dẫn và nguồn gốc hình minh họa](#17-tab-hướng-dẫn-và-nguồn-gốc-hình-minh-họa)
18. [Triển khai, giám sát và khôi phục](#18-triển-khai-giám-sát-và-khôi-phục)
19. [Kết quả kiểm tra và kế hoạch nghiệm thu](#19-kết-quả-kiểm-tra-và-kế-hoạch-nghiệm-thu)
20. [Giới hạn hiện tại và hướng hoàn thiện](#20-giới-hạn-hiện-tại-và-hướng-hoàn-thiện)
21. [Giải thích thuật ngữ](#21-giải-thích-thuật-ngữ)

## 1. Bài toán và yêu cầu thiết kế

### 1.1. Bối cảnh sử dụng

Mô hình có một bơm cấp nước chung cho ba nhánh tưới A, B và C. Mỗi nhánh phục vụ bốn chậu; hai hàng B và C có các điểm đo độ ẩm đất dùng trong thuật toán điều khiển. Thiết bị biên (bộ điều khiển đặt tại vườn, gần cảm biến và cơ cấu chấp hành) thu thập dữ liệu cảm biến, điều khiển đầu ra và gửi dữ liệu qua mạng 4G. Người vận hành cần theo dõi từ máy tính hoặc điện thoại, đồng thời lưu được dữ liệu phục vụ đánh giá ba phương án tưới.

Phân hệ web giải quyết hai nhóm công việc. Nhóm vận hành gồm quan sát trạng thái, thay đổi cấu hình, gửi yêu cầu điều khiển và nhận thông báo bất thường. Nhóm dữ liệu gồm lưu chuỗi đo, truy tìm thời điểm xảy ra sự kiện, xuất bảng số liệu và tạo bản sao lưu độc lập với trình duyệt.

Một thiết kế phù hợp phải phân biệt được trạng thái của đường truyền với trạng thái vật lý. Trình duyệt kết nối được máy chủ không đồng nghĩa STM32 đang trực tuyến; máy chủ gửi được gói MQTT (giao thức trao đổi bản tin theo cơ chế bên gửi phát bản tin và bên nhận đăng ký nhận qua máy chủ trung gian) cũng chưa chứng minh van đã mở. Vì vậy báo cáo sử dụng ba mức thông tin riêng: **yêu cầu đã gửi**, **phản hồi thiết bị đã nhận được** và **kết quả vật lý đã được kiểm tra**.

### 1.2. Ma trận yêu cầu chức năng

| Mã | Yêu cầu | Cách thể hiện trong phần mềm | Điều kiện đánh giá |
| :--- | :--- | :--- | :--- |
| F01 | Quan sát ba hàng tưới trên cùng giao diện | Sơ đồ thủy lực, trạng thái bơm/van/bồn, 12 vị trí chậu | Các giá trị trên màn hình khớp telemetry (bản tin chứa số đo và trạng thái thiết bị) tương ứng |
| F02 | Theo dõi môi trường | Độ ẩm đất, nhiệt độ, RH (độ ẩm tương đối của không khí), VPD, RSSI (chỉ thị mức tín hiệu nhận) và RTC (đồng hồ thời gian thực của thiết bị) | Có đơn vị, thời điểm và phân biệt dữ liệu thiếu |
| F03 | Điều khiển có phân quyền | Đăng nhập, nút điều khiển, hộp xác nhận, API (giao diện trao đổi yêu cầu/dữ liệu giữa các phần mềm) kiểm tra vai trò | Tài khoản không đủ quyền bị API từ chối |
| F04 | Thiết lập ba chiến lược tưới | Cấu hình hàng A theo lịch; B theo đất; C kết hợp đất và VPD | Giá trị lưu trên máy chủ và giá trị áp dụng trên thiết bị được đối chiếu riêng |
| F05 | Theo dõi diễn biến | Biểu đồ, lịch sử telemetry, sự kiện và lệnh | Không đánh đồng số mẫu với thời gian đo thực |
| F06 | Phân tích thí nghiệm | Ba chuỗi lượng nước A/B/C, xuất CSV (tệp bảng dạng văn bản, các cột thường được ngăn bằng dấu phẩy) | Biết nguồn số đo, mốc reset (đặt lại bộ đếm) và chất lượng dữ liệu |
| F07 | Hướng dẫn tại chỗ | Tab Hướng dẫn, ảnh chụp giao diện, tra cứu thuật ngữ | Thao tác mô tả khớp giao diện và quyền thực tế |
| F08 | Sao lưu và khôi phục | CSV cục bộ, luồng Google Apps Script, cơ sở dữ liệu | Kiểm tra được tệp, checksum (giá trị tính từ nội dung để phát hiện sai khác), tính liên tục và khả năng phục hồi |

### 1.3. Yêu cầu phi chức năng

- **Khả năng quan sát:** Có thể xác định dữ liệu đến từ thiết bị nào, nhận lúc nào, qua kênh nào và đang hiển thị Live (dữ liệu từ hệ thống kết nối) hay Demo (dữ liệu mô phỏng để minh họa).
- **Tính nhất quán:** ID (mã định danh) thiết bị trong topic (đường dẫn phân loại bản tin MQTT), bản ghi cơ sở dữ liệu và lựa chọn trên web phải tương ứng; tên hiển thị không thay thế ID kỹ thuật.
- **Khả năng sử dụng:** Cùng một thông tin dùng chung đơn vị và cách gọi giữa sơ đồ, cấu hình, biểu đồ, nhật ký và hướng dẫn.
- **Khả năng phục hồi:** Trình duyệt có cơ chế nối lại WebSocket (kết nối giữ mở để máy chủ đẩy dữ liệu mới tới trình duyệt); dữ liệu đã lưu trên backend có thể tải lại qua REST (cách tổ chức API thành các tài nguyên và thao tác HTTP); sao lưu có thể kiểm tra độc lập.
- **Bảo vệ thao tác:** Cần chặn yêu cầu không đủ quyền và xử lý các điều kiện nguy hiểm. Mức bảo vệ hiện có và các trường hợp còn thiếu được nêu tại mục 10.
- **Khả năng kiểm chứng:** Mỗi kết luận vận hành phải đi kèm bằng chứng phù hợp; không suy ra độ tin cậy 24/7, độ chính xác cảm biến hoặc hiệu quả cây trồng từ một lần build (biên dịch/đóng gói mã thành sản phẩm có thể chạy) thành công.

Các yêu cầu này là căn cứ phân tích thiết kế. Tài liệu không coi chúng là kết quả khảo sát người dùng, chứng nhận tiêu chuẩn hoặc chỉ tiêu hiệu năng đã đo nếu chưa có biên bản tương ứng.

## 2. Phương pháp thiết kế và lựa chọn công nghệ

### 2.1. Quy trình phát triển

```mermaid
flowchart LR
    A["Xác định tình huống vận hành"] --> B["Định nghĩa dữ liệu và quyền"]
    B --> C["Thiết kế backend và giao diện"]
    C --> D["Kiểm tra bằng dữ liệu Demo và kiểm thử ngoại tuyến"]
    D --> E["Đối chiếu với thiết bị và VPS"]
    E --> F["Nghiệm thu từng luồng dữ liệu và điều khiển"]
    F --> G["Vận hành, sao lưu, ghi nhận lỗi"]
    G --> B
```

Quy trình trên mô tả cách tổ chức công việc và các cổng kiểm tra cần có. Nó không có nghĩa mọi tình huống ở bước nghiệm thu đã được thực hiện trong lần cập nhật báo cáo. Đặc biệt, mô phỏng chỉ kiểm tra được hành vi phần mềm mà mô hình mô phỏng đã biểu diễn; nó không tái tạo đầy đủ sụt áp nguồn, nhiễu ở ADC (Analog-to-Digital Converter, bộ chuyển đổi tín hiệu tương tự như điện áp cảm biến thành giá trị số), kẹt van, rò nước hoặc mất sóng 4G ngoài vườn.

### 2.2. Công nghệ chính và lý do phù hợp

| Thành phần | Công nghệ trong dự án | Vai trò và lý do sử dụng | Đổi lại cần quản lý |
| :--- | :--- | :--- | :--- |
| Giao diện | React, TypeScript, Vite | Chia giao diện thành thành phần, kiểm tra kiểu và tạo gói static (các tệp web đã đóng gói để máy chủ phục vụ) | Trạng thái bất đồng bộ, tương thích dữ liệu API, bộ nhớ trình duyệt |
| API | Python, FastAPI | Khai báo endpoint (địa chỉ API cho một thao tác), kiểm tra request (yêu cầu gửi đến), sinh OpenAPI (đặc tả mô tả API), hỗ trợ WebSocket | Quyền truy cập phải gắn trên từng endpoint |
| Truy cập dữ liệu | SQLAlchemy | Ánh xạ bảng và quản lý phiên làm việc | Migration (quản lý thay đổi cấu trúc cơ sở dữ liệu qua các phiên bản), chỉ mục, giao dịch và tranh chấp ghi |
| Cơ sở dữ liệu | SQLite | Triển khai gọn, thuận tiện cho quy mô một hệ thống thử nghiệm | Ghi đồng thời, sao lưu nhất quán, kích thước lịch sử tăng dần |
| Kênh thiết bị | MQTT qua broker (máy chủ trung gian định tuyến bản tin), có cấu hình TLS (cơ chế bảo vệ kênh truyền bằng mã hóa và xác thực) | Tách kết nối thiết bị khỏi phiên trình duyệt, hỗ trợ publish/subscribe (phát bản tin/đăng ký nhận bản tin) | QoS (mức bảo đảm giao nhận MQTT), retained (bản tin mới nhất được broker giữ lại), ACL topic (quy tắc cho phép truy cập từng topic), trùng gói và mất kết nối |
| Cập nhật màn hình | REST kết hợp WebSocket | REST tải ảnh chụp trạng thái/lịch sử; WebSocket đẩy thay đổi | Reconnect (kết nối lại) không tự bù mọi bản tin bị lỡ |
| Sao lưu ngoài VPS | Google Apps Script và Google Drive | Tách nơi giữ dữ liệu khỏi máy chủ chạy API | Trigger (tác nhân kích hoạt chạy script), quota (hạn mức sử dụng dịch vụ), checksum, cursor (mốc đã xử lý để lần sau đọc tiếp) và quyền truy cập Drive |
| Đồng bộ phụ | Cloudflare Worker theo cấu hình | Đẩy bản ghi sang dịch vụ bổ sung; Worker ở đây là chương trình chạy trên nền tảng Cloudflare | Phải theo dõi lỗi và cơ chế gửi bù |

Lựa chọn này phản ánh kiến trúc đang có trong mã nguồn. Không có số liệu benchmark (đo kiểm hiệu năng theo điều kiện xác định) trong lần cập nhật này để kết luận nó nhanh hơn mọi phương án khác hoặc phù hợp với số lượng thiết bị không giới hạn.

## 3. Kiến trúc tổng thể và trách nhiệm từng lớp

### 3.1. Sơ đồ kiến trúc

```mermaid
flowchart TB
    subgraph FIELD["Ngoài vườn"]
        S["Cảm biến và tín hiệu bồn"] --> MCU["STM32 và logic điều khiển cục bộ"]
        MCU --> O["Bơm và ba van"]
        MCU <--> MODEM["Modem 4G"]
    end
    MODEM <-->|"MQTT / TLS theo cấu hình"| BROKER["MQTT broker"]
    subgraph VPS["Máy chủ ứng dụng"]
        MQ["MQTT handler"] --> DB[("SQLite")]
        MQ --> Q["Hàng đợi cầu nối"]
        Q --> WS["WebSocket broadcaster"]
        API["FastAPI REST"] <--> DB
        API --> MQ
        STATIC["Static React HMI"]
    end
    BROKER <--> MQ
    WEB["Trình duyệt"] <-->|"HTTPS REST"| API
    STATIC --> WEB
    WS -->|"WSS"| WEB
    DB --> CSV["CSV và bản sao lưu cục bộ"]
    GAS["Google Apps Script"] -->|"API sao lưu chỉ đọc"| API
    GAS --> DRIVE["Google Drive"]
    Q -.->|"Nếu được bật"| CF["Cloudflare Worker"]
```

### 3.2. Ranh giới trách nhiệm

**Thiết bị biên** đọc tín hiệu tại vườn, chạy thuật toán điều khiển và cập nhật trạng thái đầu ra. Các giới hạn cần phản ứng ngay khi mất mạng phải tồn tại ở thiết bị; một hộp xác nhận trên web không thay thế được bảo vệ điện, bảo vệ bơm hay logic firmware.

Trong sơ đồ, firmware là chương trình chạy trên vi điều khiển; handler là bộ phận xử lý bản tin; broadcaster là bộ phận phát dữ liệu tới các kết nối. DB viết tắt của database, tức cơ sở dữ liệu. HTTPS và WSS lần lượt là HTTP và WebSocket được bảo vệ bằng TLS.

**MQTT broker** định tuyến bản tin theo topic. Broker không tự hiểu ý nghĩa “bồn cạn”, “mở van” hoặc “đã tưới đủ”; ý nghĩa đó nằm trong payload (phần nội dung của bản tin) và logic của bên gửi/nhận.

**Backend** giải mã, chuẩn hóa và lưu dữ liệu; cung cấp API; kiểm tra quyền và một số điều kiện trước khi publish lệnh; đẩy thay đổi tới trình duyệt. Backend nhìn thấy những gì thiết bị đã báo hoặc những gì được suy ra theo quy tắc trong mã. Nó không có phép đo vật lý độc lập về trạng thái van.

**Web HMI** trình bày trạng thái, hỗ trợ thao tác và phân tích dữ liệu. Trình duyệt không giữ kết nối MQTT trực tiếp đến broker trong luồng kiến trúc này. Thông tin đăng nhập broker không cần đưa vào mã frontend (phần giao diện chạy trên trình duyệt) để vận hành giao diện.

**Hệ thống sao lưu** tạo bản sao phục vụ lưu trữ và khôi phục. Một tệp đã ghi trong thư mục đồng bộ cục bộ chưa chứng minh tệp đã lên đám mây; cần kiểm tra đích hoặc nhật ký luồng sao lưu.

## 4. Tổ chức mã nguồn

| Tệp/thư mục | Trách nhiệm chính |
| :--- | :--- |
| [web-hmi/src/App.tsx](../web-hmi/src/App.tsx) | Trạng thái ứng dụng, chọn thiết bị, phiên đăng nhập, tải REST, nhận WebSocket, phối hợp các tab |
| [web-hmi/src/services/api.ts](../web-hmi/src/services/api.ts) | Hàm gọi API, chuyển đổi dữ liệu, quản lý kết nối và nối lại WebSocket |
| [web-hmi/src/types.ts](../web-hmi/src/types.ts) | Kiểu dữ liệu giao diện và giá trị cấu hình mặc định |
| [OverviewTab.tsx](../web-hmi/src/components/OverviewTab.tsx) | Màn hình tổng quan |
| [HydraulicSchematic.tsx](../web-hmi/src/components/HydraulicSchematic.tsx) | Sơ đồ bơm, van, đường ống, chậu và phần trình bày lượng nước |
| [LogsTab.tsx](../web-hmi/src/components/LogsTab.tsx) | Nhật ký, cảnh báo và các vùng quan sát dữ liệu |
| [ConfigTab.tsx](../web-hmi/src/components/ConfigTab.tsx) | Chỉnh sửa thông số vận hành và cấu hình tưới |
| [Modals.tsx](../web-hmi/src/components/Modals.tsx) | Các hộp thoại kết nối, xác nhận và thông tin chi tiết |
| [DetailedChartModal.tsx](../web-hmi/src/components/DetailedChartModal.tsx) | Biểu đồ mở rộng, thống kê mẫu và xuất CSV từ dữ liệu đang tải |
| [GuideTab.tsx](../web-hmi/src/components/GuideTab.tsx), [userGuide.ts](../web-hmi/src/data/userGuide.ts) | Hiển thị và nội dung hướng dẫn, tìm kiếm chương/thuật ngữ |
| [GuideScreenshots.tsx](../web-hmi/src/components/GuideScreenshots.tsx) | Ảnh chụp giao diện và lớp chú thích tương tác |
| [backend/main.py](../backend/main.py) | Khởi tạo ứng dụng, tác vụ nền, CORS (quy tắc trình duyệt cho phép gọi API từ nguồn web khác), health (điểm kiểm tra tình trạng dịch vụ), static và quản lý WebSocket |
| [backend/api.py](../backend/api.py) | Endpoint nghiệp vụ, điều khiển, cấu hình, người dùng và xuất dữ liệu |
| [backend/auth.py](../backend/auth.py) | Băm mật khẩu (tạo giá trị kiểm tra một chiều), JWT (JSON Web Token, chuỗi xác thực có chữ ký) và kiểm tra vai trò |
| [backend/db.py](../backend/db.py) | Các model (lớp mã mô tả bảng) cơ sở dữ liệu, kết nối và bổ sung một số cột khi khởi tạo |
| [backend/mqtt.py](../backend/mqtt.py) | Subscribe/publish MQTT, xử lý telemetry/event/status (số đo/sự kiện/trạng thái) và offset (giá trị bù/trừ để đổi mốc hiển thị) lượng nước |
| [backend/bridge.py](../backend/bridge.py) | Chuyển dữ liệu từ luồng MQTT sang vòng lặp bất đồng bộ và luồng đồng bộ phụ |
| [backend/csv_export.py](../backend/csv_export.py) | Chuẩn hóa bảng CSV và sao lưu theo ngày |
| [backend/drive_backup.py](../backend/drive_backup.py) | API sao lưu chỉ đọc, snapshot (biên dữ liệu chốt tại thời điểm bắt đầu đọc), phân trang và checksum |
| [google-apps-script/DriveBackup.gs](../google-apps-script/DriveBackup.gs) | Lấy dữ liệu tăng dần, kiểm tra và ghi tệp trên Drive |
| [backend/simulate_stm32.py](../backend/simulate_stm32.py) | Giả lập thiết bị có ID riêng để kiểm tra luồng phần mềm |

Các liên kết trên trỏ đến mã hiện tại của checkout (bản mã nguồn đang có trong thư mục làm việc). Trạng thái mã trong checkout và gói static/backend đang chạy trên VPS cần được đối chiếu bằng phiên bản hoặc hash (giá trị băm đại diện nội dung tệp) khi nghiệm thu, nhất là khi một thành phần mới được thêm cục bộ.

## 5. Giao thức MQTT và hợp đồng dữ liệu

### 5.1. Topic và chiều truyền

Topic là đường dẫn phân loại bản tin, ví dụ `iot/devices/{device_id}/data`; `{device_id}` được thay bằng mã thiết bị. Client là chương trình kết nối tới broker để gửi hoặc nhận bản tin. JSON là dạng văn bản biểu diễn dữ liệu theo các cặp tên trường–giá trị và mảng; handler là đoạn chương trình tiếp nhận, xử lý bản tin. Trong dữ liệu, `null` biểu thị chưa có giá trị, khác với số 0; `true` và `false` là hai giá trị logic đúng và sai.

| Topic | Chiều chính | Nội dung | Đặc điểm |
| :--- | :--- | :--- | :--- |
| `iot/devices/{device_id}/data` | Thiết bị → backend | Mẫu telemetry | Backend subscribe QoS 1 |
| `iot/devices/{device_id}/events` | Thiết bị → backend | Sự kiện thuật toán/lỗi | Tách khỏi chuỗi đo định kỳ |
| `iot/devices/{device_id}/status` | Thiết bị → backend | Trạng thái kết nối | Có thể xử lý chuỗi hoặc JSON theo handler |
| `iot/devices/{device_id}/command` | Backend → thiết bị | Yêu cầu điều khiển | Publish QoS 1, không retained trong đường gọi mặc định |
| `iot/devices/{device_id}/config` | Backend → thiết bị | Cấu hình | Publish QoS 1, retained |

Backend còn subscribe các topic tương thích `tomato_sys/+/telemetry`, `tomato_sys/+/events`, `tomato_sys/+/status`. Topic tương thích phục vụ tiếp nhận định dạng cũ; khi chuẩn hóa hệ thống cần tránh một mẫu bị gửi đồng thời qua hai nhánh và được lưu hai lần.

`device_id` được lấy từ đường dẫn topic trong handler. Tên hiển thị của trạm có thể đổi qua web nhưng không đổi topic. Nếu hai nguồn dùng cùng ID, dữ liệu có thể nhập chung vào một thiết bị logic. Vì vậy giả lập phải có ID riêng, và broker cần ACL phù hợp với danh tính thiết bị.

### 5.2. Ví dụ telemetry dùng để giải thích

Payload dưới đây là **ví dụ minh họa cấu trúc**, không phải bản ghi hiện tại của vườn. Các giá trị phải được đối chiếu với phiên bản firmware đang sử dụng.

```json
{
  "device_id": "sim_stm32_local_01",
  "seq": 125,
  "recorded_at": "2026-11-16T08:30:00+07:00",
  "soil_pct": [41.0, 43.0, 44.0, 42.0],
  "temp_c": 30.0,
  "rh_pct": 60.0,
  "vpd_kpa": 1.70,
  "tank_ok": true,
  "pump_on": false,
  "control_mode": "auto",
  "rows": [
    {"id": 1, "valve": false, "daily_l": 2.00, "flow_lpm": 0.0},
    {"id": 2, "valve": false, "daily_l": 1.50, "flow_lpm": 0.0},
    {"id": 3, "valve": false, "daily_l": 1.70, "flow_lpm": 0.0}
  ],
  "rssi_dbm": -75,
  "rtc_time": "2026-11-16T08:30:00+07:00"
}
```

| Trường | Ý nghĩa | Đơn vị/cách đọc | Điểm cần lưu ý |
| :--- | :--- | :--- | :--- |
| `seq` | Số thứ tự do nguồn gửi cung cấp | Số nguyên | Không thay thế khóa duy nhất của bản ghi |
| `recorded_at` | Thời điểm nguồn ghi nhận | Chuỗi thời gian | Có thể sai nếu RTC sai hoặc thiếu múi giờ |
| `soil_pct` | Bốn điểm độ ẩm đất | % theo hiệu chuẩn | Hai điểm cho B, hai điểm cho C; không phải phép đo độ ẩm tuyệt đối đã chứng nhận |
| `temp_c`, `rh_pct` | Nhiệt độ và độ ẩm tương đối trong payload | °C, %RH | Backend lưu nhiệt độ vào cột `temperature_c`; không nhầm tên cột với khóa MQTT |
| `vpd_kpa` | Độ thiếu hụt áp suất hơi nước | kPa | Là chỉ số suy ra từ khí hậu, không đo trực tiếp nhu cầu nước rễ |
| `tank_ok` | Tín hiệu bồn đủ nước | Boolean | Chưa chứng minh mức nước thực nếu dây/cảm biến lỗi |
| `pump_on`, `rows[].valve` | Trạng thái do thiết bị báo | Boolean | Không tự chứng minh có dòng nước hoặc hành trình cơ khí |
| `daily_l` | Lượng nước tích lũy theo hàng | L | Phải xác định là đo xung, tích phân hay ước lượng |
| `flow_lpm` | Lưu lượng tức thời | L/phút | Không nhầm với L/giờ trên đầu nhỏ giọt |
| `rssi_dbm` | Mức tín hiệu nhận do modem báo | dBm | Không đủ để suy ra độ ổn định toàn bộ phiên dữ liệu |

### 5.3. Trình tự tiếp nhận

1. Handler nhận topic và payload, giải mã UTF-8 rồi xử lý theo nhóm `status`, `data/telemetry` hoặc `events`.
2. Với telemetry/event, handler giải mã JSON, lấy ID từ topic và tìm hoặc tạo thiết bị trong cơ sở dữ liệu.
3. Telemetry được chuẩn hóa thành các trường số, trạng thái và mảng hàng tưới; lưu mẫu lịch sử và cập nhật trạng thái mới nhất.
4. Giao dịch cơ sở dữ liệu hoàn tất trước khi dữ liệu được đưa vào hàng đợi cập nhật web.
5. Cầu nối chuyển bản tin sang WebSocket; nếu bật đồng bộ Cloudflare thì tạo tác vụ gửi bổ sung.

Định dạng JSON sai được ghi lỗi xử lý; hiện không có bằng chứng trong model/route đang đối chiếu rằng toàn bộ payload MQTT thô được lưu bền vững để xem lại. Phần “MQTT thô” trên giao diện và khoảng trống tích hợp liên quan được phân tích tại mục 9.5 và 20.

Chuẩn hóa hiện có các giá trị dự phòng: thiếu `tank_ok` được hiểu là bồn OK, thiếu `pump_on` được hiểu là bơm dừng, chế độ không nhận biết được đưa về thủ công; thiếu mảng đất tạo các điểm `null`. Đây là hành vi mã nguồn cần biết khi chẩn đoán, không phải bằng chứng các trạng thái dự phòng là đúng ngoài vườn. Cần bổ sung đánh dấu chất lượng và phân biệt “không biết trạng thái” với “trạng thái bình thường”, đặc biệt đối với tín hiệu an toàn.

### 5.4. Ý nghĩa và giới hạn của QoS, retained

QoS 1 cho phép giao thức cung cấp cơ chế giao nhận ít nhất một lần giữa các bên MQTT tham gia. Nó không bảo đảm chỉ lưu đúng một bản ghi và không đồng nghĩa thiết bị đã thực thi lệnh. Cần xử lý trùng gói ở tầng ứng dụng nếu muốn dùng `seq` để khử trùng; model hiện chưa có ràng buộc duy nhất theo cặp thiết bị/số thứ tự.

Cấu hình retained giúp broker giữ bản cấu hình mới nhất để cung cấp lại khi client subscribe. Retained không chứng minh cấu hình đã hợp lệ, đã được firmware chấp nhận hoặc đã áp dụng thành công. Hiện còn thiếu cơ chế phản hồi phiên bản/hash cấu hình để đối chiếu hai đầu.

## 6. Cơ sở dữ liệu và ý nghĩa thời gian

### 6.1. Chín bảng hiện có

| Bảng | Dữ liệu quan trọng | Vai trò |
| :--- | :--- | :--- |
| `users` | ID, email, tên, vai trò, hash mật khẩu, thời điểm tạo/sửa | Quản lý danh tính và quyền |
| `devices` | ID, tên, chủ sở hữu, trạng thái, `last_seq`, `last_seen_at`, `config_json` | Thông tin thiết bị và cấu hình phía máy chủ |
| `sensor_data` | Thiết bị, loại cảm biến, giá trị số/chuỗi, đơn vị, timestamp | Dữ liệu hiện hành theo loại cảm biến |
| `telemetry_logs` | ID tăng dần, seq, hai mốc thời gian, đất, khí hậu, hàng tưới, bơm/bồn, RSSI, RTC | Chuỗi đo lịch sử chính |
| `event_logs` | Thiết bị, hàng, loại sự kiện, lượng nước, JSON chi tiết, thời gian | Sự kiện vận hành và bất thường |
| `commands` | ID lệnh, người gửi, hành động, tham số, trạng thái, thời gian | Nhật ký yêu cầu và kết quả publish phía backend |
| `schedules` | Thiết bị, người tạo, hành động, tham số, cron (biểu thức mô tả lịch lặp), trạng thái bật | Model lưu lịch; chưa xác định có worker (tác vụ chạy nền) thực thi lịch này |
| `history` | Thiết bị/người thao tác, loại hành động, mô tả, ID liên quan | Lịch sử thao tác ứng dụng |
| `alerts` | Thiết bị, loại cảnh báo, thông điệp và thời gian | Danh sách cảnh báo |

Trong model hiện tại, `history.device_id` và `history.performer_id` là trường chuỗi, không được khai báo khóa ngoại như một số bảng khác. Không nên vẽ mọi quan hệ nghiệp vụ thành ràng buộc cơ sở dữ liệu đã được thực thi.

Không có model `MqttMessageLog` trong `backend/db.py` đang đối chiếu. Vì vậy không bổ sung một “bảng thứ mười lưu MQTT thô” vào mô tả hiện trạng.

### 6.2. Sơ đồ quan hệ rút gọn

```mermaid
erDiagram
    USERS ||--o{ DEVICES : owns
    USERS ||--o{ COMMANDS : requests
    USERS ||--o{ SCHEDULES : defines
    DEVICES ||--o{ SENSOR_DATA : has
    DEVICES ||--o{ TELEMETRY_LOGS : records
    DEVICES ||--o{ EVENT_LOGS : records
    DEVICES ||--o{ COMMANDS : targets
    DEVICES ||--o{ SCHEDULES : targets
    DEVICES ||--o{ ALERTS : raises
```

Sơ đồ thể hiện các khóa ngoại được khai báo trong model (lớp mã mô tả bảng dữ liệu) ở mức khái quát. Khóa ngoại là trường tham chiếu tới bản ghi ở bảng khác. Quan hệ sở hữu không có nghĩa mọi API đều đang giới hạn theo chủ thiết bị; phạm vi quyền phải đọc từ dependency (hàm được framework gọi để kiểm tra điều kiện, chẳng hạn quyền đăng nhập) và truy vấn từng endpoint.

### 6.3. Phân biệt ba loại thời gian

| Mốc | Nguồn | Dùng để làm gì | Sai lệch có thể gặp |
| :--- | :--- | :--- | :--- |
| `recorded_at` | Thiết bị/payload | Sắp xếp và phân tích theo thời điểm đo | RTC sai, gửi muộn, chuỗi không thống nhất múi giờ |
| `received_at` | Backend khi nhận | Xác định lúc máy chủ có bản ghi | Không thay thế lúc đo; CSV hiện xuất chuỗi không kèm offset |
| Giờ trình duyệt | Máy người dùng | Đồng hồ giao diện và nhãn tuổi dữ liệu | Máy người dùng sai giờ hoặc khác múi giờ |

`telemetry_logs.recorded_at` hiện lưu chuỗi. Một số endpoint xuất dữ liệu lọc theo so sánh chuỗi thời gian dạng ISO 8601, chẳng hạn `2026-11-16T08:30:00+07:00`. API sao lưu Drive dùng `julianday` (hàm SQLite chuyển thời gian thành số ngày để so sánh) để xử lý thời gian có `Z` (ký hiệu UTC), offset múi giờ như `+07:00` hoặc dạng UTC không ghi offset. UTC là mốc thời gian phối hợp quốc tế; giờ Việt Nam là UTC+7. Offset múi giờ ở đây khác với offset lượng nước. Hai cách lọc có thể cho kết quả khác nhau tại biên ngày nếu đầu vào không đồng nhất. Cần thống nhất UTC khi lưu và chuyển sang UTC+7 khi trình bày ngày vận hành.

### 6.4. Tính toàn vẹn và tăng trưởng dữ liệu

`last_seq` giúp biết số thứ tự lớn nhất đã thấy, nhưng không tự ngăn bản ghi trùng. `sensor_data` được cập nhật theo logic ứng dụng, chưa có ràng buộc duy nhất bảo đảm mỗi thiết bị/loại cảm biến chỉ có một dòng trong mọi tình huống cạnh tranh.

SQLite đáp ứng cách tổ chức hiện tại nhưng dữ liệu lịch sử sẽ tăng theo tần suất gửi. Nếu chu kỳ là `Δt` giây thì số mẫu dự kiến mỗi thiết bị/ngày là `86.400 / Δt`. Ví dụ 10 giây/mẫu tương ứng 8.640 mẫu/ngày; đây là phép tính dung lượng kế hoạch, không phải tần suất thực tế đã đo. Cần theo dõi kích thước DB, thời gian truy vấn và chính sách lưu giữ trước khi mở rộng số thiết bị.

Hàm tạo bảng có bổ sung một số cột cho phiên bản cũ, nhưng không thay thế một hệ thống migration đầy đủ. Trước nâng cấp schema (cấu trúc các bảng, cột và ràng buộc dữ liệu) cần có bản sao nhất quán và thử khôi phục.

## 7. API, WebSocket và phân quyền

### 7.1. Ba mức quyền trong ứng dụng

| Vai trò | Tab giao diện | Thao tác chính theo giao diện |
| :--- | :--- | :--- |
| Guest/khách | Tổng quan, Hướng dẫn | Quan sát và tra cứu; không điều khiển Live |
| User/người vận hành | Tổng quan, Nhật ký, Cấu hình, Hướng dẫn | Điều khiển, đổi tên thiết bị, đọc cấu hình và dùng chức năng dữ liệu được cấp |
| Admin/quản trị | Bốn tab | Thêm quản lý tài khoản và thay đổi cấu hình STM32 |

Ẩn tab/nút là biện pháp tổ chức giao diện. Quyền thực tế phải được chặn tại backend. Hiện nhiều endpoint đọc dữ liệu là công khai dù tab tương ứng bị ẩn với khách.

### 7.2. Ma trận endpoint theo mã nguồn hiện tại

| Endpoint | Quyền phía backend | Mục đích/ghi chú |
| :--- | :--- | :--- |
| `POST /register`, `POST /login` | Công khai | Đăng ký mặc định Guest; đăng nhập nhận token |
| `GET /users/me` | Đã xác thực | Đọc người dùng hiện tại |
| `GET/POST /users`, `PATCH/DELETE /users/{user_id}` | Admin | Quản lý người dùng |
| `GET /devices` | Công khai | Danh sách thiết bị |
| `POST /devices` | Admin | Tạo thiết bị |
| `PATCH /devices/{device_id}` | User/Admin | Đổi thông tin hiển thị; không đổi ID topic |
| `DELETE /devices/{device_id}` | User/Admin | Xóa thiết bị và dữ liệu liên quan theo xử lý endpoint |
| `GET /devices/{device_id}/latest` | Công khai | Trạng thái/mẫu gần nhất |
| `GET /devices/{device_id}/history` | Công khai | Lịch sử telemetry; mặc định 120, tối đa 500 |
| `GET /devices/{device_id}/events` | Công khai | Sự kiện; mặc định 50, tối đa 200 |
| `GET /sensor_data`, `GET /commands`, `GET /alerts`, `GET /history` | Công khai | Các danh sách dữ liệu và lịch sử |
| `POST /commands` | User/Admin | Yêu cầu điều khiển |
| `GET /config` | User/Admin | Đọc cấu hình phía máy chủ |
| `POST /config` | **Admin** | Lưu cấu hình và thử publish MQTT |
| `GET /schedules` | Công khai | Đọc các bản ghi lịch |
| `GET /devices/{device_id}/export_check` | Công khai | Kiểm tra dữ liệu trong khoảng xuất |
| `GET /devices/{device_id}/export_csv` | Công khai | Xuất CSV lịch sử |
| `GET /backups`, `GET /backups/{filename}` | User/Admin | Liệt kê và tải CSV sao lưu cục bộ |
| `POST /backups/generate_today` | User/Admin | Yêu cầu tạo lại bản sao lưu ngày hiện tại |
| `WS /ws/sensor_data` | Chưa có dependency JWT tại endpoint | Luồng cập nhật WebSocket |
| `GET /drive-backup/manifest`, `/csv`, `/changes` | Khóa đọc sao lưu riêng | Không dùng phiên đăng nhập HMI; ẩn khỏi OpenAPI |

Các đường dẫn là tương đối so với gốc API được chọn. Tham số `device_id` có thể nằm trong path, query hoặc body tùy endpoint; khi tích hợp cần dùng đúng schema thay vì suy từ bảng mô tả này.

### 7.3. Hệ quả của mô hình quyền hiện tại

Việc gắn thiết bị với `user_id` trong DB không đủ để kết luận hệ thống đã cách ly dữ liệu giữa nhiều khách hàng. Endpoint đọc công khai và WebSocket phát tới các kết nối hiện có khiến kiến trúc hiện tại gần với hệ thống giám sát dùng chung hơn là nền tảng đa khách hàng có cách ly dữ liệu nghiêm ngặt.

WebSocket được backend phát tới các client; frontend lọc `device_id` để chỉ hiển thị thiết bị đang chọn. Lọc ở frontend phục vụ trình bày, không phải cơ chế bảo mật dữ liệu. Nếu cần giám sát riêng tư, phải thêm xác thực, phân quyền và lọc thiết bị ở phía server.

## 8. Luồng cập nhật dữ liệu trên trình duyệt

### 8.1. REST và WebSocket bổ sung cho nhau

```mermaid
sequenceDiagram
    participant UI as React HMI
    participant API as FastAPI
    participant DB as SQLite
    participant MQ as MQTT handler
    UI->>API: GET latest, history, events và các danh sách
    API->>DB: Truy vấn theo thiết bị
    DB-->>UI: Ảnh chụp trạng thái và lịch sử qua API
    UI->>API: Mở WebSocket /ws/sensor_data
    MQ->>DB: Lưu telemetry mới
    MQ->>API: Đưa dữ liệu qua bridge
    API-->>UI: Đẩy telemetry/event/status
    UI->>UI: Lọc device_id và cập nhật màn hình
    Note over UI,API: REST được làm mới định kỳ; WebSocket có cơ chế nối lại
```

Khi tải trang hoặc đổi thiết bị, ứng dụng gọi các API độc lập để lấy trạng thái, lịch sử và nhật ký. WebSocket bổ sung các thay đổi đến sau lần tải ban đầu. Khi mất WebSocket, trình duyệt thử nối lại; lần tải REST kế tiếp giúp cập nhật lại phần trạng thái trong phạm vi endpoint trả về.

### 8.2. Các nhịp cập nhật trong mã hiện tại

| Cơ chế | Chu kỳ/điều kiện | Ý nghĩa |
| :--- | :--- | :--- |
| Làm mới dữ liệu REST | Khoảng 30 giây | Bổ sung dữ liệu cho thiết bị đang chọn |
| Thử nối lại WebSocket | Khoảng 4 giây sau khi đóng | Phục hồi kênh đẩy, không phải thử kết nối STM32 |
| Đồng hồ giao diện | Khoảng 1 giây | Hiển thị giờ và tuổi dữ liệu |
| Làm mới thời tiết | Khoảng 15 phút | Thông tin khí tượng tham khảo |

Đây là giá trị định thời trong mã, không phải cam kết độ trễ đầu cuối. Độ trễ thực còn gồm chu kỳ đo thiết bị, 4G, broker, hàng đợi, DB và tải trình duyệt.

### 8.3. Phân biệt bốn trạng thái thường bị nhầm

| Hiển thị/bằng chứng | Có thể kết luận | Chưa thể kết luận |
| :--- | :--- | :--- |
| `/health` trả lời | Backend HTTP đang trả phản hồi | Cảm biến/bơm đang hoạt động |
| MQTT backend connected | Client backend đã kết nối broker | Thiết bị cụ thể còn phát dữ liệu |
| WebSocket connected | Trình duyệt nối được kênh cập nhật backend | STM32 trực tuyến hoặc telemetry còn mới |
| Có telemetry mới và đúng ID | Backend nhận dữ liệu từ nguồn mang ID đó | Giá trị đã chính xác vật lý hoặc không bị giả mạo |

Ứng dụng hiển thị tuổi dữ liệu dựa trên thời gian nhận/ghi. Trong mã được đối chiếu chưa thấy ngưỡng tuổi telemetry tự động chuyển trạng thái thiết bị sang offline. Vì vậy một nhãn online không nên được diễn giải riêng lẻ; cần đọc cùng tuổi dữ liệu và bản ghi trạng thái.

Các request REST đang có nhánh bắt lỗi riêng và trả `null`. Cách này giúp một endpoint lỗi không làm sập toàn trang, nhưng cũng có thể tạo màn hình chỉ tải được một phần mà không có thông báo tổng đủ rõ. Một vùng nhật ký trống vì lỗi API khác với vùng trống do chưa có dữ liệu.

## 9. Thiết kế giao diện và hướng dẫn thao tác

Mục này phân tích giao diện theo ba câu hỏi: **người dùng cần biết điều gì**, **thành phần nào cung cấp thông tin đó** và **sau thao tác phải kiểm tra phản hồi nào**. Cách tiếp cận này kết nối bố cục, nguồn dữ liệu, quyền truy cập và hành vi điều khiển, thay vì chỉ liệt kê các nút trên màn hình.

Các nhận xét về hành vi được đối chiếu với mã frontend hiện tại, chủ yếu ở `App.tsx`, `OverviewTab.tsx`, `HydraulicSchematic.tsx`, `LogsTab.tsx`, `ConfigTab.tsx` và các hộp thoại. Nhận xét về bố cục dựa trên bộ ảnh web đã có và cấu trúc thành phần; chưa có phiên kiểm tra trình duyệt trực quan mới trong lần biên tập mục này. Các đề xuất cải tiến được ghi rõ là đề xuất, không coi là tính năng đã hoàn thành.

### 9.1. Bốn tab và nguyên tắc trình bày

Giao diện được chia thành **Tổng quan**, **Nhật ký**, **Cấu hình** và **Hướng dẫn**. Với khách, hai tab được hiển thị là Tổng quan và Hướng dẫn; quyền cao hơn mở thêm các vùng nghiệp vụ. Có lựa chọn giao diện sáng/tối, ngôn ngữ và cơ chế nhớ một số thiết lập trình duyệt.

Nền, chữ, đường viền và màu trạng thái giúp phân biệt vùng thông tin; sơ đồ thủy lực đặt bơm/van/cây trong quan hệ dễ quan sát. Đây là mô tả thiết kế giao diện, không phải tuyên bố đã được đánh giá hoặc chứng nhận tuân thủ ISA-101 (tiêu chuẩn về giao diện người–máy trong hệ thống tự động hóa công nghiệp).

**Quy ước hình:** Các hình dưới đây là ảnh chụp giao diện của dự án đã có trong bộ ảnh tài liệu, được cắt để tập trung vào thao tác. Tên trạm, ngày giờ, số liệu và trạng thái trong hình chỉ minh họa thời điểm chụp, có cả dữ liệu Demo. Hình không chứng minh trạng thái hiện tại của vườn và có thể chưa phản ánh các thay đổi mã mới nhất.

![Hình 1. Tổng quan web với thanh trạng thái và sơ đồ hệ thống](../web-hmi/src/assets/guide/overview.webp)

*Hình 1. Màn hình tổng quan: chọn đúng thiết bị và nguồn dữ liệu trước khi đọc các trạng thái vận hành.*

#### 9.1.1. Phân chia theo công việc của người dùng

| Vùng/tab | Câu hỏi chính | Nội dung chủ đạo | Lý do bố trí |
| :--- | :--- | :--- | :--- |
| Thanh điều hướng | Tôi đang làm công việc nào, ở Live hay Demo? | Chọn tab và nguồn dữ liệu | Giữ bối cảnh sử dụng khi chuyển màn hình |
| Thanh công cụ đầu trang | Tôi đang xem trạm nào và dùng tài khoản nào? | Chọn thiết bị, trạng thái, tóm tắt, làm mới, giao diện, ngôn ngữ, tài khoản, dừng từ xa | Các thông tin quyết định phạm vi thao tác cần được tìm thấy nhanh |
| Tổng quan | Hệ thống đang ở trạng thái gì, tôi có thể tác động vào đâu? | Thẻ chỉ số, sơ đồ thủy lực, ba thẻ hàng, thời tiết, so sánh và biểu đồ | Kết nối trạng thái tổng thể với từng nhánh tưới |
| Nhật ký | Vì sao trạng thái thay đổi, đã có yêu cầu hoặc lỗi nào? | Cảnh báo, sự kiện, lệnh, lịch sử tài khoản; vùng MQTT thô theo điều kiện hiển thị | Hỗ trợ truy tìm diễn biến thay vì suy từ một ảnh trạng thái |
| Cấu hình | Những tham số và thiết lập nào đang chi phối vận hành? | Thiết bị, xác nhận thao tác, hạ tầng, thông số tưới, tài khoản và sao lưu theo quyền | Tách thay đổi thông số khỏi thao tác đóng/mở hằng ngày |
| Hướng dẫn | Tôi cần hiểu hoặc thực hiện chức năng này thế nào? | Chương hướng dẫn, ảnh chú thích, tìm kiếm và thuật ngữ | Đặt trợ giúp trong cùng ứng dụng để dễ đối chiếu |

Sự phân chia này tạo chu trình sử dụng: quan sát ở Tổng quan → tìm nguyên nhân ở Nhật ký → điều chỉnh có chủ đích ở Cấu hình → tra cứu ở Hướng dẫn khi chưa rõ. Không nên buộc người dùng chỉnh tham số chỉ để xem trạng thái, hoặc phải mở nhật ký mới biết đang chọn nhầm thiết bị.

Trong mã, khách được chuyển về Tổng quan nếu tab đang nhớ là Nhật ký hoặc Cấu hình. Đây là cách tránh giữ người dùng ở màn hình không phù hợp sau khi quyền thay đổi; quyền API vẫn phải kiểm tra độc lập như mục 7.

#### 9.1.2. Thứ tự ưu tiên thông tin trên Tổng quan

`OverviewTab` bố trí sơ đồ và các thẻ tổng hợp trước, tiếp đến ba thẻ hàng, công cụ thử Demo nếu có, thời tiết, so sánh lượng nước và biểu đồ lịch sử. Cách xếp này ưu tiên trả lời “đang xảy ra điều gì” trước “đã biến đổi thế nào theo thời gian”.

Thẻ tổng hợp nhỏ phía trên sơ đồ gồm bơm/bồn, không khí, đất và tổng nước. Mỗi thẻ kết hợp giá trị hiện tại với sparkline, tức đường hoặc cột thu nhỏ cho biết xu hướng của một nhóm mẫu gần nhất. Trong mã hiện tại, nhóm này dùng tối đa 24 mẫu cuối; 24 mẫu không có nghĩa cố định là 24 phút.

Thiết kế có hai mức đọc: nhìn nhanh để xác định vùng bất thường, sau đó mở hộp chi tiết hoặc biểu đồ để kiểm tra. Sự lặp lại có chủ đích giữa sơ đồ và thẻ hàng giúp người dùng vừa nhận ra vị trí vật lý vừa đọc được thông số. Đổi lại, hai vùng phải có cùng nguồn trạng thái; nếu một vùng đổi ngay theo ý định thao tác còn vùng kia đợi phản hồi, màn hình sẽ gây mâu thuẫn.

#### 9.1.3. Màu sắc phải được đọc cùng nhãn

| Cách biểu diễn trong giao diện hiện tại | Ý nghĩa trong vùng tương ứng | Cách diễn giải cần tránh |
| :--- | :--- | :--- |
| Xanh lá ở bơm/trạng thái hoạt động | Bơm được báo đang chạy hoặc nhánh đang cấp nước theo tổ hợp trạng thái | Mọi phần tử xanh đều là kết quả kiểm tra an toàn |
| Xanh dương ở nhánh mở | Van mở, có thể đang chờ bơm | Van mở luôn có nước chảy |
| Vàng/cam | Chế độ Demo, nghỉ thấm hoặc mức cần chú ý tùy vị trí | Mọi phần tử vàng đều là lỗi |
| Đỏ/hồng | Mất kết nối, bồn cạn hoặc khóa lỗi tùy vùng | Màu đỏ tự cho biết chính xác nguyên nhân vật lý |
| Xám hoặc dấu `—` | Dừng, chưa có giá trị hoặc không hoạt động tùy nhãn | Thiếu số liệu tương đương phép đo bằng 0 |

Màu nhận diện hàng A/B/C trên biểu đồ còn là màu phân biệt chuỗi, không phải mức nghiêm trọng. Ví dụ màu cam của A chỉ nhận diện hàng đối chứng. Nhãn chữ, đơn vị, biểu tượng và chú giải phải được dùng cùng màu để người đọc không phải ghi nhớ một quy tắc màu duy nhất cho mọi vị trí.

### 9.2. Kết nối, chọn trạm và đổi tên

Trình tự sử dụng Live gồm: chọn địa chỉ API, chọn chế độ Live, đăng nhập nếu cần điều khiển, chọn thiết bị và kiểm tra dữ liệu mới nhất. Địa chỉ API và phiên đăng nhập được lưu trong trình duyệt theo thiết kế hiện tại; khi đổi máy hoặc xóa dữ liệu trình duyệt cần thiết lập lại.

Tên trạm là nhãn dễ đọc; `device_id` là khóa kỹ thuật gắn với topic và dữ liệu. Đổi tên qua API không được hiểu thành đổi danh tính MQTT. Khi kiểm tra lỗi “đúng tên nhưng sai dữ liệu”, phải so sánh ID chứ không chỉ nhìn tên.

Ảnh tóm tắt thiết bị có thể dùng để rà soát trạng thái chung, nhưng người vận hành vẫn phải kiểm tra tuổi dữ liệu. Không sử dụng ảnh chụp màn hình cũ làm bằng chứng thiết bị hiện đang an toàn.

![Hình 2. Hộp thông tin tổng hợp thiết bị](../web-hmi/src/assets/guide/summary.webp)

*Hình 2. Bảng thông tin trạm tại thời điểm chụp; các chỉ số trong hình là dữ liệu minh họa.*

#### 9.2.1. Luồng bắt đầu một phiên sử dụng

| Bước | Thao tác | Phản hồi cần quan sát | Ý nghĩa |
| :--- | :--- | :--- | :--- |
| 1 | Xác định Live hoặc Demo trên thanh điều hướng | Nhãn nguồn dữ liệu tương ứng | Tránh lấy dữ liệu mô phỏng làm trạng thái vườn |
| 2 | Nếu cần điều khiển Live, đăng nhập tại hộp kết nối | Tài khoản/vai trò và thông báo đăng nhập | Có phiên truy cập không đồng nghĩa có quyền Admin |
| 3 | Chọn trạm ở đầu trang | Tên trạm, ID trong vùng thông tin kỹ thuật, dữ liệu của trạm được tải lại | Mọi thao tác tiếp theo phải nhắm đúng thiết bị |
| 4 | Kiểm tra dữ liệu gần nhất và trạng thái đường truyền | Thời điểm gói tin, trạng thái thiết bị, trạng thái WebSocket trong Cấu hình | Xác định tính mới của dữ liệu trước quyết định |
| 5 | Mở tóm tắt hoặc xem sơ đồ | Bồn, bơm, van, chế độ và lỗi đang hiển thị | Thiết lập bối cảnh trước khi điều khiển |

Hộp kết nối có luồng đăng nhập và đăng ký. Đăng ký tạo tài khoản Guest theo backend, không tự mở quyền điều khiển. Sau đăng nhập thành công, ứng dụng lưu địa chỉ API và phiên rồi chuyển sang Live; khi đăng nhập thất bại, lỗi được giữ trong luồng xác thực để người dùng sửa thông tin.

Địa chỉ API (địa chỉ dịch vụ trao đổi dữ liệu) quyết định hệ thống mà trình duyệt đang gọi. Mở frontend ở máy local không tự chuyển API sang local; do đó khi thử nghiệm phải kiểm tra cả hai địa chỉ. Không nên chỉ dựa vào URL của thanh trình duyệt để kết luận thao tác đã cách ly khỏi hệ thống thật.

#### 9.2.2. Ba chỉ báo kết nối có nhiệm vụ khác nhau

Thanh đầu trang trình bày trạng thái thiết bị và nhãn sóng; vùng kỹ thuật trong Cấu hình trình bày riêng “Trình duyệt ↔ Backend (WebSocket)”, trạng thái thiết bị, RSSI và gói tin gần nhất. Cách tách này hỗ trợ chẩn đoán: WebSocket lỗi thuộc đường trình duyệt–máy chủ, còn thiếu telemetry có thể nằm ở thiết bị, 4G, broker hoặc khâu tiếp nhận.

RSSI (Received Signal Strength Indicator, chỉ thị mức tín hiệu nhận) được giao diện phân nhóm bằng các mốc `−70 dBm` và `−85 dBm`. Đây là quy tắc hiển thị trong mã, không phải kết quả đo kiểm chất lượng 4G của mọi loại modem. dBm là đơn vị công suất theo thang logarit lấy 1 mW làm mốc; trong các giá trị đang xét, −65 dBm biểu thị mức nhận lớn hơn −90 dBm.

Một điểm cần lưu ý: khi thiết bị được đánh dấu online nhưng thiếu RSSI, nhãn dự phòng ở đầu trang vẫn có thể dùng nội dung mang nghĩa “sóng tốt”; vùng Cấu hình lại ghi “Chưa có dữ liệu”. Hai cách biểu diễn chưa đồng nhất. Hướng hoàn thiện là dùng cùng nhãn “Chưa có RSSI” để tránh biến thiếu phép đo thành kết luận thuận lợi.

#### 9.2.3. Tên hiển thị, ID và dữ liệu được nhớ

Đổi tên làm danh sách trạm dễ đọc nhưng không chuyển lịch sử sang một ID khác. Quy trình kiểm tra sau đổi tên gồm: kiểm tra nhãn mới, xác nhận ID giữ nguyên, tải lại danh sách và xác nhận telemetry vẫn thuộc ID đó. Xóa thiết bị là thao tác khác với đổi tên và có thể xóa dữ liệu; không gộp hai thao tác trong hướng dẫn.

localStorage là vùng lưu trữ của trình duyệt có thể tồn tại sau khi đóng tab; sessionStorage gắn với phiên tab. Ứng dụng nhớ nguồn Live/Demo, trạm, API, phiên đăng nhập, tùy chọn xác nhận và vị trí thời tiết; tab/vị trí cuộn cũng có cơ chế nhớ theo phiên. Điều này giảm thao tác lặp lại nhưng có thể khôi phục bối cảnh cũ: người dùng quay lại vẫn phải kiểm tra trạm, quyền và nguồn dữ liệu trước khi bấm điều khiển.

Các bộ đếm trong hộp tóm tắt, chẳng hạn số lượt tưới hôm nay hoặc trong thời gian vắng mặt, được suy từ danh sách event đang tải. Nếu danh sách đã bị giới hạn số phần tử thì số đếm có thể chưa bao phủ toàn bộ khoảng cần thống kê. Không mặc nhiên xem đây là truy vấn đếm toàn bộ cơ sở dữ liệu.

### 9.3. Đọc sơ đồ thủy lực

![Hình 3. Sơ đồ bơm chung và ba hàng tưới](../web-hmi/src/assets/guide/monitor.webp)

*Hình 3. Quan hệ giữa nguồn nước, bơm, ba nhánh A/B/C và các chậu. Trạng thái đồ họa được cập nhật từ dữ liệu ứng dụng.*

Người dùng đọc sơ đồ theo chiều cấp nước: bồn → bơm → đường ống chung → van từng hàng → đầu nhỏ giọt. Bơm đang chạy nhưng van đều đóng là tình huống cần kiểm tra; van mở nhưng lưu lượng bằng không có thể do bơm dừng, chưa có áp, lỗi đo hoặc tắc đường nước. Giao diện giúp phát hiện tổ hợp trạng thái, còn nguyên nhân cần đối chiếu tín hiệu và hiện trường.

Bốn điểm đo đất đại diện cho các vị trí bố trí cảm biến, không phải bản đồ độ ẩm của cả 12 chậu. Chỉ số trung bình hàng cần được diễn giải theo số cảm biến còn hợp lệ và vị trí lắp đặt.

#### 9.3.1. Ánh xạ đối tượng trên sơ đồ với thông tin phần mềm

Sơ đồ dùng SVG (Scalable Vector Graphics, đồ họa vector có thể co giãn) để giữ quan hệ không gian giữa các thành phần khi thay đổi kích thước màn hình. Mỗi đối tượng có chức năng riêng, thay vì mọi lần bấm đều là yêu cầu điều khiển.

| Đối tượng | Thông tin/chức năng | Sau khi bấm cần hiểu thế nào? |
| :--- | :--- | :--- |
| Bồn và nhãn mức nước | Tín hiệu `tank_ok`; thao tác đổi bồn chỉ có đường mô phỏng Demo khi được cấp callback | Không có chức năng đổ nước vào bồn thật từ hình vẽ |
| Bơm và nút trạng thái bơm | Hiển thị `pump_on`, gửi yêu cầu bật/tắt qua handler điều khiển | Phân biệt nút tác động với thẻ mở biểu đồ |
| Van A/B/C | Trạng thái từng nhánh và yêu cầu mở/đóng | Phải đọc đúng hàng, quyền, chế độ và điều kiện chặn |
| Cảm biến đất tại B-1/B-3/C-1/C-3 | Mở chi tiết từng điểm, giá trị, ngưỡng và mốc hiệu chuẩn | Không có cảm biến đất được vẽ không có nghĩa chậu đó khô hoặc ướt |
| Cảm biến không khí | Mở nhiệt độ, RH và thông tin liên quan | Giá trị tại điểm đo không đại diện mọi vị trí trong vườn |
| Vùng định mức hàng/đầu nhỏ giọt | Xem cấu hình L/giờ; từng chậu có thể có đường cập nhật thông số theo quyền | Giá trị danh định không tự là phép đo dòng nước hiện tại |
| Thẻ chỉ số và biểu tượng mở rộng | Mở biểu đồ chi tiết của nhóm tương ứng | Là thao tác xem dữ liệu, không đổi trạng thái thiết bị |

Trên thẻ bơm và thẻ tổng nước, nút con có xử lý chặn lan truyền sự kiện bấm lên thẻ cha. Mục đích là bấm bật bơm hoặc reset không đồng thời mở biểu đồ. Đây là một chi tiết tương tác cần kiểm tra khi thay bố cục, vì cùng vùng màn hình chứa cả thao tác xem và thao tác ghi.

#### 9.3.2. Ma trận đọc trạng thái phối hợp

| Bơm | Van của hàng | Trạng thái khác | Cách đọc phù hợp |
| :--- | :--- | :--- | :--- |
| Dừng | Đóng | Không lỗi đang hiển thị | Chưa có yêu cầu cấp nước thể hiện trên tổ hợp trạng thái |
| Dừng | Mở | Chế độ thủ công | Nhánh sẵn sàng mở nhưng đang chờ bật bơm; chưa kết luận có nước |
| Chạy | Mở | Có lưu lượng hợp lý | Trạng thái được báo phù hợp với đang tưới; vẫn phụ thuộc độ tin cậy phép đo |
| Chạy | Đóng cả ba | Bất kỳ | Tổ hợp cần kiểm tra ngay, không diễn giải là một chu kỳ tưới bình thường |
| Chạy | Mở | Lưu lượng bằng 0 | Đối chiếu thời gian mồi, cấu hình đo, cảm biến và đường nước |
| Dừng hoặc chạy | Bất kỳ | Bồn báo cạn | Ưu tiên kiểm tra điều kiện bồn và phản ứng bảo vệ |
| Bất kỳ | Bất kỳ | `fault_locked` | Hàng đang được báo khóa lỗi; cần tìm nguyên nhân trước khi xóa lỗi |
| Dừng | Đóng | `soaking` | Đang trong khoảng nghỉ thấm, không tự suy ra thiết bị mất kết nối |

Hoạt ảnh cánh bơm, chuyển động đường ống và màu nước giúp nhìn nhanh đường đang hoạt động theo dữ liệu. Chúng được tạo từ trạng thái phần mềm, không phải ảnh camera hoặc thiết bị đo lưu lượng độc lập. Nếu telemetry đã cũ, hoạt ảnh vẫn có thể phản ánh trạng thái đã nhận trước đó.

#### 9.3.3. Chi tiết cảm biến và giải thích tại chỗ

Khi mở điểm đo đất, hộp thông tin hiển thị phần trăm hiện tại, trung bình hàng, ngưỡng bật/ngắt và cặp mốc khô/ướt. ADC (Analog-to-Digital Converter, bộ chuyển đổi tín hiệu tương tự sang số) biến điện áp cảm biến thành số đếm. Các số như 3100/1250 ở vùng hiệu chuẩn là mốc ADC, không phải phần trăm độ ẩm và cũng không phải số đo ADC thô hiện tại của cảm biến.

Vì vậy hộp thông tin có ích để hiểu cấu hình, nhưng muốn chẩn đoán nhiễu hoặc sụt tín hiệu phải có chuỗi ADC thô được thiết bị ghi/gửi. Không thể suy ra ADC hiện tại chỉ từ việc nhìn hai mốc hiệu chuẩn.

Nếu một trong hai cảm biến của hàng thiếu, phần mềm có thể lấy điểm còn lại làm giá trị đại diện. Cách này duy trì khả năng quan sát, nhưng nhãn trung bình chưa nói hết mức suy giảm dữ liệu. Nên bổ sung chỉ báo “1/2 điểm hợp lệ” bên cạnh số thay vì để người dùng hiểu nhầm vẫn có đủ hai phép đo.

### 9.4. Điều khiển thủ công và hộp xác nhận

![Hình 4. Vùng điều khiển và trạng thái tưới minh họa](../web-hmi/src/assets/guide/manual.webp)

*Hình 4. Ví dụ trạng thái một nhánh tưới đang hoạt động trong ảnh giao diện; không phải phép thử phần cứng của lần cập nhật báo cáo.*

Quy trình đề nghị khi vận hành thủ công:

1. Xác nhận đang ở Live, đúng trạm và có telemetry đủ mới để ra quyết định.
2. Đọc mức bồn, lỗi hiện hữu và chế độ điều khiển. Nếu cần thao tác thủ công, chuyển chế độ theo quy trình vận hành của thiết bị.
3. Mở nhánh cần tưới trước khi yêu cầu chạy bơm, theo dõi telemetry phản hồi rồi mới đánh giá kết quả.
4. Quan sát lưu lượng và lượng nước tích lũy; nếu có bất thường, dùng quy trình dừng tại chỗ phù hợp thay vì chỉ dựa vào mạng.
5. Dừng bơm, đóng van theo trình tự quy định và kiểm tra trạng thái cuối.

![Hình 5. Hộp xác nhận trước thao tác](../web-hmi/src/assets/guide/confirm.webp)

*Hình 5. Xác nhận giúp người dùng đọc lại mục tiêu thao tác. Việc bấm xác nhận mới chỉ cho phép gửi yêu cầu.*

Hộp xác nhận làm giảm nhầm lẫn, nhưng không kiểm tra độc lập vị trí van hoặc mức nước. Sau khi gửi phải quan sát phản hồi mới và nhật ký; không xem việc hộp thoại đóng là bằng chứng thực thi.

#### 9.4.1. Tách điều khiển van và điều khiển bơm

Trong luồng thủ công được giao diện mô tả, “Mở van” gửi `start` cho một hàng; người dùng tiếp tục bấm bơm để yêu cầu cấp nước. “Tắt bơm” gửi `pump_off` và không được hiểu là đã yêu cầu đóng mọi van. Sự tách này cho phép chuẩn bị một hoặc nhiều nhánh trước khi chạy bơm, đồng thời đòi hỏi nhãn phải nói rõ phạm vi tác động.

Các thẻ hàng trình bày A/B/C theo cùng cấu trúc: chiến lược, thông số chính, dữ liệu hiện tại, lượng/lưu lượng, trạng thái và nút thao tác. Bố cục nhất quán giúp giảm việc tìm nút khi chuyển hàng; tên và mã hàng vẫn phải xuất hiện trong hộp xác nhận để tránh tác động nhầm nhánh.

#### 9.4.2. Điều kiện khóa và chặn thao tác

`busy` là cờ ứng dụng đang xử lý một yêu cầu; `disabled` là trạng thái không cho nút nhận thao tác. Cờ này phản ánh thời gian chờ API, chưa đại diện toàn bộ thời gian chờ thiết bị thực thi.

| Thao tác | Điều kiện thể hiện trong mã giao diện | Phản hồi/cách hiểu |
| :--- | :--- | :--- |
| Mở van từ thẻ hàng | Bị khóa khi AUTO, thiếu quyền, đang bận, van đã mở, bồn cạn hoặc đang Live và thẻ chưa biết trạng thái bồn | Không nên bấm lặp một thao tác đã có cùng trạng thái |
| Đóng van từ thẻ hàng | Bị khóa khi AUTO, thiếu quyền, đang bận hoặc van đã đóng | Muốn thao tác riêng trong AUTO cần chuyển chế độ theo luồng cho phép |
| Bật bơm | Handler chặn khi AUTO, bồn cạn hoặc không có van nào mở; có đường thông báo chờ dữ liệu | Không dùng điều kiện màu nút để suy rằng mọi kiểm tra đều đã đạt |
| Đổi AUTO/THỦ CÔNG | Kiểm tra quyền; các nút chọn chế độ bị khóa theo quyền và `busy` | Chọn chế độ gửi yêu cầu, không tự chứng minh thiết bị đã đổi |
| Reset lượng nước | Có kiểm tra quyền, phạm vi hàng/toàn bộ và tùy chọn xác nhận | Đây là đổi mốc số liệu, không làm nước vật lý quay về 0 |
| Dừng từ xa | Có hộp xác nhận riêng; thực thi vẫn qua đường lệnh và kiểm tra quyền | Phụ thuộc mạng, không thay thế ngắt tại chỗ |

Không phải mọi vị trí điều khiển đều khóa nút theo cùng biểu thức. Ví dụ nút bơm trong thẻ tổng hợp chủ yếu khóa theo `busy`, còn quyền và điều kiện được kiểm tra trong handler khi bấm. Vì vậy cần kiểm tra cả trạng thái nút và phản hồi sau bấm; một nút trông có thể bấm không đồng nghĩa người dùng được phép thực hiện lệnh.

Các guard (điều kiện kiểm tra trước thao tác) phía giao diện giúp giảm thao tác sai, nhưng có thể bị bỏ qua nếu gọi API trực tiếp. Backend phải kiểm tra quyền và điều kiện nghiệp vụ riêng. Sự khác biệt giữa guard giao diện và backend được phân tích tại mục 10; mục này không coi giao diện là lớp bảo vệ cuối cùng.

#### 9.4.3. Hộp xác nhận áp dụng theo loại hành động

Tùy chọn “Hỏi xác nhận trước khi bật/tắt Van & Bơm” được nhớ trên trình duyệt. Với Live, mở/đóng van và bật/tắt bơm có thể đi qua hộp xác nhận hoặc gửi ngay theo tùy chọn; Demo có nhánh thực hiện mô phỏng trực tiếp. Reset lượng nước cũng có đường dùng tùy chọn này. Nút dừng từ xa luôn mở hộp xác nhận riêng trong handler hiện tại.

Không khái quát thành “mọi thao tác đều hỏi lại”: đổi chế độ và một số lệnh khác đi theo đường xử lý riêng. Hướng dẫn nên ghi rõ từng loại thay vì làm người dùng chờ một hộp xác nhận sẽ không xuất hiện.

Một hộp xác nhận có ích cần trả lời: thao tác nào, hàng nào/toàn hệ thống, trạng thái nào sẽ bị tác động và điều gì vẫn cần kiểm tra sau gửi. Chữ “Mở van” rõ hơn “Bắt đầu” nếu hành động chưa tự bật bơm. Thông điệp về thiết bị tự dừng bơm khi van cuối đóng cũng phải được đối chiếu với firmware thật, không chỉ dựa vào câu mô tả trong hộp thoại.

#### 9.4.4. Phản hồi sau gửi và nguy cơ bấm lặp

Ở Live, sau khi API trả thành công, ứng dụng hiển thị thông báo đã gửi và lên lịch tải lại khoảng 450 ms, rồi 1.500 ms. Hai lần tải bổ sung tăng cơ hội nhìn thấy phản hồi mới nhưng không tạo ACK (acknowledgement, phản hồi xác nhận) thực thi từ thiết bị. `busy` được giải phóng khi request kết thúc, không đợi một ACK có mã lệnh.

Trạng thái điều khiển nên được đọc theo chuỗi: đã bấm → API đang xử lý → API trả kết quả → nhận telemetry/event mới → kiểm tra kết quả vật lý nếu cần. Nếu sau phản hồi API trạng thái chưa đổi, cần đối chiếu lệnh và tuổi dữ liệu; gửi liên tiếp có thể tạo thêm nhiều yêu cầu thay vì giải quyết nguyên nhân trễ.

Đề xuất hoàn thiện là hiển thị riêng “Đã gửi”, “Chờ thiết bị phản hồi”, “Đã xác nhận” hoặc “Hết thời gian chờ”, gắn với `command_id` (mã định danh lệnh). Đây là hướng phát triển, chưa phải chuỗi trạng thái đã có đầy đủ trong giao diện hiện tại.

### 9.5. Nhật ký, sự kiện, lệnh và MQTT thô

![Hình 6. Các vùng nhật ký trong giao diện](../web-hmi/src/assets/guide/logs.webp)

*Hình 6. Giao diện phân biệt các vùng dữ liệu vận hành; một vùng trống cần được kiểm tra cả quyền và kết quả API.*

| Loại thông tin | Câu hỏi được trả lời | Giới hạn |
| :--- | :--- | :--- |
| Telemetry | Thiết bị đã báo các giá trị nào? | Phụ thuộc cảm biến và chuẩn hóa |
| Event | Nguồn đã báo sự kiện/lỗi gì? | Sự kiện có thể thiếu nếu mất truyền hoặc firmware không phát |
| Command | Ai yêu cầu hành động nào và backend publish ra sao? | Chưa phải xác nhận thiết bị thực thi |
| History | Thao tác ứng dụng nào đã được ghi? | Không phải bản sao đầy đủ mọi hành vi vật lý |
| Alert | Điều kiện cảnh báo nào đã được tạo? | Không nhất thiết tạo lặp ở mọi mẫu; ví dụ bồn cạn được phát theo chuyển trạng thái |

Frontend hiện còn gọi `/devices/{device_id}/mqtt-messages`. Tuy nhiên backend cục bộ không có route/model tương ứng, và OpenAPI công khai được đọc ngày 16/11/2026 cũng không liệt kê đường dẫn này. Vì vậy chưa thể mô tả vùng MQTT thô là chức năng lưu/tra cứu đầu cuối đã hoạt động. Nhánh bắt lỗi của frontend còn có thể làm lỗi tải trông giống không có bản tin.

#### 9.5.1. Cách tổ chức màn hình Nhật ký

`LogsTab` đặt vùng MQTT thô trước nếu đủ điều kiện hiển thị, tiếp đến cảnh báo, vùng sự kiện và lịch sử lệnh đặt cạnh nhau trên màn hình rộng, rồi lịch sử tài khoản nếu có. Sự kiện trả lời phía thiết bị báo gì; lệnh trả lời phía người dùng đã yêu cầu gì. Hai vùng cạnh nhau giúp đối chiếu thời điểm nhưng không tự thiết lập quan hệ một–một.

| Vùng | Trường cần đọc trước | Hành động của người dùng | Phạm vi lọc |
| :--- | :--- | :--- | :--- |
| Cảnh báo | Loại lỗi, thời điểm, thông điệp, gợi ý | Kiểm tra nguyên nhân; dùng `clear_fault` theo quy trình | Danh sách cảnh báo đang được ứng dụng cho hiển thị |
| Sự kiện tưới | Hàng, loại, thời gian, lý do, lượng nước nếu có | Lọc A/B/C hoặc toàn bộ, đối chiếu chuỗi trước/sau | Lọc trong danh sách event đã tải, không tự truy vấn mọi bản ghi cũ |
| Lịch sử lệnh | Action, hàng, người yêu cầu, thời điểm, trạng thái | So sánh yêu cầu với event/telemetry | Danh sách lệnh gần đây từ API |
| Lịch sử tài khoản | Tài khoản, loại thao tác, mô tả, thời gian | Kiểm tra đăng nhập và thay đổi tài khoản | Mã giao diện giới hạn phần hiển thị tối đa 30 mục |
| MQTT thô | Topic, thời điểm nhận, payload và metadata nếu API có | Lọc nhóm data/events/status, mở từng bản tin | Chỉ hiện ở Live với Admin; hiện còn khoảng trống backend |

Số phần tử đã tải giới hạn khả năng điều tra. Việc chọn “Chỉ Hàng B” lọc tập đang có; nếu không còn event B trong tập đó thì không thể kết luận hàng B chưa từng tưới. Cần chức năng truy vấn theo khoảng hoặc tệp xuất khi phân tích lịch sử dài.

#### 9.5.2. Xóa lỗi trên giao diện và xóa nguyên nhân vật lý

Sau khi request `clear_fault` trả thành công, mã frontend ghi mốc xóa cục bộ và đánh dấu các cảnh báo đang có để ngừng hiển thị. Nó cũng có thể dùng event `fault_cleared` nhận được để xác định mốc lọc. Như vậy danh sách có thể chuyển sang thông báo “không ghi nhận cảnh báo gần đây” trước khi có bằng chứng độc lập rằng nguyên nhân phần cứng đã hết.

Vì thế “không có cảnh báo đang hiển thị” khác với “không tồn tại lỗi vật lý”. Quy trình phù hợp là xác định nguyên nhân → khắc phục/kiểm tra tại chỗ → gửi yêu cầu xóa khóa nếu cần → đọc phản hồi thiết bị và theo dõi lỗi có tái xuất hiện. Nút xóa lỗi không sửa dây cảm biến, giải tắc đường ống hoặc bổ sung nước vào bồn.

Đề xuất giao diện là giữ phân biệt cảnh báo đã xác nhận/đã ẩn với lỗi đã được thiết bị xác nhận phục hồi, thay vì dùng cùng một màu bình thường cho tất cả trường hợp.

#### 9.5.3. Tên người thực hiện không luôn là quan hệ đã được xác nhận

Nếu event đã có `performer_name`, giao diện dùng tên đó. Nếu thiếu, `LogsTab` có thể tìm lệnh gần nhất phù hợp hành động/hàng trong cửa sổ khoảng 30 phút. Đây là một lớp suy đoán phía trình duyệt, bên cạnh cách ghép theo thời gian của backend đã nêu ở mục 14.4.

Trong tình huống nhiều người gửi lệnh gần nhau hoặc AUTO tự chạy, phép ghép có thể gán nhầm người. Cách đọc thận trọng là “tài khoản được liên hệ với sự kiện theo dữ liệu hiện có”; muốn chứng minh người nào gây ra chuyển trạng thái cần có `command_id` xuyên suốt và phản hồi thiết bị.

#### 9.5.4. Thiếu dữ liệu phải khác lỗi tải dữ liệu

Vùng MQTT thô ghi mô tả dự kiến là 50 tin gần nhất, có payload lỗi JSON và giới hạn nội dung. Những dòng mô tả trong component chỉ thể hiện hợp đồng mà giao diện mong đợi, không chứng minh backend đã lưu được dữ liệu như vậy. Khi endpoint đang thiếu, câu “Chưa có tin nhắn MQTT nào” có thể dẫn người dùng đi kiểm tra thiết bị trong khi vấn đề là tích hợp phần mềm.

Đề xuất tách ít nhất ba trạng thái: đang tải, tải thành công nhưng rỗng, và tải thất bại. Với danh sách có bộ lọc, thêm trạng thái “không có mục khớp bộ lọc” để phân biệt với không có dữ liệu nguồn.

### 9.6. Biểu đồ và cửa sổ phân tích chi tiết

Biểu đồ tổng nước trình bày riêng ba chuỗi A/B/C trên cùng hệ đơn vị, giúp so sánh các hàng thay vì chỉ nhìn một tổng duy nhất. Các biểu đồ đất, khí hậu và bơm hỗ trợ quan sát diễn biến trong tập mẫu đang có.

Mã hiện tại có `DetailedChartModal` cho đất, khí hậu, nước và bơm; cung cấp khoảng 1/3/6/12/24 giờ hoặc toàn bộ, thống kê min/max/trung bình/giá trị cuối và xuất CSV phía trình duyệt. Thành phần này dùng lịch sử đã tải vào ứng dụng, **không tự truy vấn toàn bộ lịch sử cũ** khi chọn 24 giờ.

Các giới hạn cần hiểu khi đọc biểu đồ:

- Khoảng thời gian được tính lùi từ mẫu cuối trong tập dữ liệu, không nhất thiết từ giờ hiện tại.
- Khi lọc được quá ít điểm, mã có nhánh dùng lại một nhóm mẫu cuối; các điểm có thể vượt khoảng thời gian người dùng vừa chọn.
- Vị trí điểm trên trục ngang đang chia theo chỉ số mẫu. Hai mẫu cách nhau 10 giây và hai mẫu cách nhau 10 phút có thể có khoảng cách đồ họa tương tự.
- Giá trị trung bình là trung bình số học các mẫu hợp lệ, chưa phải trung bình có trọng số theo thời gian.
- Thống kê không có mẫu hợp lệ có thể trả giá trị mặc định bằng 0 kèm số lượng mẫu bằng 0; không diễn giải thành phép đo vật lý bằng 0.
- Số lần chuyển bơm 0→1 đếm trên chuỗi lấy mẫu có thể bỏ qua chu kỳ xảy ra giữa hai mẫu.

Kết quả typecheck được ghi ở mục 19. Điều đó chưa xác nhận hình thức hiển thị của cửa sổ mới trên mọi màn hình hoặc chứng minh bản hiện tại đã được triển khai lên VPS.

#### 9.6.1. Ba mức quan sát dữ liệu

| Mức | Nguồn/tập điểm trong mã hiện tại | Dùng phù hợp | Không nên dùng để kết luận |
| :--- | :--- | :--- | :--- |
| Sparkline trên thẻ tổng hợp | Tối đa 24 mẫu cuối; có thể chỉ còn một mẫu nếu thiếu lịch sử | Xu hướng gần nhất và dấu hiệu thay đổi nhanh | Thời gian chính xác của mọi chu kỳ |
| Biểu đồ gọn trong Tổng quan | Sắp xếp rồi lấy tối đa 48 mẫu cuối | So sánh đất, khí hậu hoặc lượng nước trong cửa sổ ngắn | Toàn bộ dữ liệu của một ngày bất kỳ |
| Cửa sổ chi tiết | Các mẫu lịch sử đang có, lọc theo khoảng chọn | Bật/tắt chuỗi, xem min/max/trung bình, bảng mẫu và CSV | Truy vấn tự động mọi bản ghi trong 24 giờ trên DB |

Trong các phép thống kê, min là nhỏ nhất, max là lớn nhất, avg là trung bình và latest là giá trị hợp lệ cuối trong tập được xét. Nếu mẫu cuối bị thiếu ở một chuỗi, latest của chuỗi đó có thể thuộc thời điểm sớm hơn mẫu cuối của tập. Vì vậy nhãn “mới nhất” nên đi kèm thời gian của chính giá trị đó.

#### 9.6.2. Đọc từng nhóm biểu đồ

| Nhóm | Câu hỏi có thể khảo sát | Điểm cần phân biệt |
| :--- | :--- | :--- |
| Đất | B và C biến đổi thế nào; hai điểm cùng hàng có lệch nhau không? | Giá trị trung bình có thể che chênh lệch lớn; một cảm biến thiếu làm giảm độ đại diện |
| Khí hậu | Nhiệt độ, RH (độ ẩm tương đối không khí) và VPD (độ thiếu hụt áp suất hơi nước) có thay đổi cùng thời điểm không? | °C, %RH và kPa khác đơn vị; đường cao hơn không có nghĩa đại lượng lớn hơn theo cùng ý nghĩa vật lý |
| Lượng nước | A/B/C tích lũy bao nhiêu, bắt đầu tăng lúc nào? | Đường tích lũy không phải lưu lượng; bước giảm có thể do reset hoặc đổi ngày |
| Bơm/van/bồn | Những trạng thái được lấy mẫu có diễn ra đồng thời không? | Mẫu nhị phân không lưu mọi cạnh chuyển trạng thái giữa hai lần gửi |

Cửa sổ khí hậu chi tiết có thang phụ cho VPD ở phía phải. Khi so độ dốc hoặc độ cao phải đọc đúng trục và đơn vị. Trong mã hiện tại, thang dọc của biểu đồ nước còn xét tổng A+B+C, nên biên thang có thể lớn hơn giá trị mỗi hàng ngay cả khi đường tổng được ẩn. Đường hàng nằm thấp trong khung không tự có nghĩa lượng nước giảm; cần đọc giá trị và trục.

Với lượng tích lũy, avg của các điểm là trung bình các mức bộ đếm theo mẫu. Nó không phải “lượng trung bình mỗi lần tưới”; muốn tính chỉ tiêu mỗi lần phải phân đoạn chu kỳ và xác định chênh lệch bộ đếm tương ứng.

Bộ đếm chu kỳ bơm trong cửa sổ chi tiết còn tính một lần nếu điểm đầu cửa sổ đã ở trạng thái chạy, dù chưa nhìn thấy cạnh bật trong cửa sổ đó. Cùng với khả năng bỏ lỡ chu kỳ giữa hai mẫu, số này nên được gọi là số đợt chạy nhận diện trong tập mẫu, chưa phải tổng số lần khởi động vật lý đã đo đủ.

#### 9.6.3. Ví dụ phân tích có kiểm soát

Giả sử trên cùng cửa sổ có ba dấu hiệu: đất B giảm, van B được báo mở và sau đó lượng B tăng. Chuỗi này phù hợp với một lần tưới đáp ứng đất khô, nhưng để xác nhận nguyên nhân còn phải kiểm tra event, chế độ đang chạy, thời gian ghi và nguồn lượng nước. Nếu trong khoảng đó người dùng vừa reset thì cần đổi cách tính chênh lệch.

Ngược lại, đường nước phẳng trong một khoảng không tự chứng minh van không mở. Có thể thiếu mẫu, lượng được làm tròn, cảm biến không cập nhật hoặc chỉ có trạng thái mở van chờ bơm. Biểu đồ giúp đặt giả thuyết và chọn dữ liệu cần xem tiếp, không thay thế toàn bộ nhật ký và phép đo hiện trường.

#### 9.6.4. Thanh so sánh tức thời và đường lịch sử

Khối so sánh A/B/C dưới thời tiết hiển thị số lít, tỷ lệ so với A và thanh ngang. Chiều dài thanh được chuẩn hóa theo giá trị lớn nhất trong ba hàng, với mốc tối thiểu trong mã để tránh chia cho 0. Vì vậy thanh đầy không có nghĩa hàng đó đã đạt lượng mục tiêu hoặc sử dụng 100% dung tích bồn.

Tỷ lệ giảm nước dùng số tích lũy hiện tại của A làm mẫu số. Nếu A bằng 0, giao diện không có tỷ lệ hợp lệ; reset một hàng riêng có thể làm so sánh không còn cùng mốc. Cần giữ đồng nhất đơn vị và khoảng tích lũy trước khi diễn giải; phương pháp tính và giới hạn nông học được nêu ở mục 13.5.

#### 9.6.5. Xuất dữ liệu từ biểu đồ

Người dùng cần phân biệt “CSV của tập đang xem” trong cửa sổ biểu đồ với “CSV lịch sử theo khoảng” từ backend. CSV thứ nhất hữu ích để kiểm tra nhanh chính đường đang thấy, nhưng không tự chứa các mẫu chưa tải. Trước khi đưa vào báo cáo thí nghiệm cần ghi thiết bị, thời gian đầu/cuối thực của tập, số mẫu và các lần reset; không chỉ ghi nhãn bộ lọc “24 giờ”.

### 9.7. Thời tiết và đồng hồ

![Hình 7. Thời tiết tham khảo và vùng đồng hồ](../web-hmi/src/assets/guide/weather.webp)

*Hình 7. Thông tin thời tiết khu vực và thời gian trên giao diện; không thay thế cảm biến tại vườn.*

Thời tiết lấy theo địa điểm cấu hình phục vụ tham khảo điều kiện môi trường. Nó không nhất thiết giống nhiệt độ/RH dưới mái che, gần lá hoặc trong vùng đặt cảm biến. Không trộn dữ liệu thời tiết khu vực với dữ liệu vi khí hậu của thiết bị trong tính toán đối chứng nếu chưa xác định rõ nguồn.

Đồng hồ máy người dùng, giờ máy chủ và RTC thiết bị có thể lệch nhau. Khi lịch A hoạt động sai giờ cần kiểm tra cả ba, múi giờ và cấu hình lịch đang thực sự được firmware áp dụng.

#### 9.7.1. Nguồn và nhiệm vụ của từng vùng thời gian

| Vùng thông tin | Nguồn chính | Vai trò |
| :--- | :--- | :--- |
| Đồng hồ giao diện | Đồng hồ máy đang mở trình duyệt | Định hướng thời gian cho người dùng |
| RTC thiết bị | Trường thời gian trong telemetry | Kiểm tra thời gian mà thiết bị đang báo |
| Hai mốc lịch A | Đối tượng cấu hình đang hiển thị | Cho biết lịch mong muốn trên giao diện; cần đối chiếu bản áp dụng |
| Gói tin gần nhất | Thời gian nhận/ghi của dữ liệu | Đánh giá tuổi số liệu |
| Thời tiết khu vực | Dịch vụ thời tiết theo địa điểm chọn | Tham khảo môi trường ngoài vùng đo trực tiếp |

RTC (Real-Time Clock, đồng hồ thời gian thực) tiếp tục là đối tượng riêng với đồng hồ web. Nút “Đồng bộ giờ DS3231” gửi yêu cầu xuống thiết bị; phải chờ RTC trong bản tin mới để đánh giá kết quả. DS3231 là loại mạch đồng hồ được giao diện nhắc tới, không phải tên của thời gian máy chủ.

#### 9.7.2. Vị trí thời tiết và trạng thái lỗi

Người dùng có thể tìm địa điểm, chọn địa điểm hoặc dùng vị trí GPS của trình duyệt khi cho phép. GPS ở đây là cơ chế xác định vị trí của thiết bị truy cập theo dịch vụ trình duyệt; nó không chứng minh đó là tọa độ của trạm tưới. Khi thao tác từ xa phải kiểm tra địa điểm đã chọn, không mặc nhiên dùng nơi người vận hành đang đứng làm vị trí vườn.

Thời tiết có trạng thái đang tải, dữ liệu và lỗi riêng. Lỗi dịch vụ thời tiết không tự là lỗi cảm biến khí hậu STM32; ngược lại thời tiết tải thành công cũng không xác nhận cảm biến tại vườn hoạt động. Dự báo bốn ngày phục vụ tham khảo, không được xem là đầu vào điều khiển AUTO nếu chưa có đường thuật toán được xác định.

Trên màn hình rộng có ô thời tiết/đồng hồ ở thanh bên; màn hình nhỏ có đường truy cập qua thanh công cụ. Bấm vùng này đưa người dùng tới thẻ thời tiết trên Tổng quan, hỗ trợ tìm nhanh mà không cần cuộn qua toàn trang.

### 9.8. Phân tích tab Cấu hình từ góc nhìn người vận hành

#### 9.8.1. Phân biệt thiết lập trình duyệt với cấu hình thiết bị

Tab Cấu hình chứa nhiều nhóm có tác động khác nhau. Nếu đều được gọi chung là “cài đặt”, người dùng có thể tưởng rằng đổi giao diện cũng gửi xuống STM32 hoặc bấm “Mặc định” đã lập tức nạp lại thiết bị.

| Nhóm | Phạm vi tác động | Quyền/điều kiện chính | Bằng chứng sau thay đổi |
| :--- | :--- | :--- | :--- |
| Hỏi xác nhận | Cách giao diện hỏi lại trước một số lệnh | Thiết lập tại trình duyệt | Công tắc và hành vi hộp xác nhận |
| Tên thiết bị | Metadata, tức thông tin mô tả trạm | User/Admin theo API hiện tại | Tên mới trong danh sách, ID không đổi |
| Thông số A/B/C | Dự thảo trên web, bản lưu server và bản gửi thiết bị | Admin mới có quyền chỉnh/gửi cấu hình STM32 | Giá trị lưu, trạng thái publish, phản hồi áp dụng riêng |
| Đồng bộ RTC | Yêu cầu đổi thời gian thiết bị | User/Admin theo quyền điều khiển | RTC được báo lại ở telemetry mới |
| Quản lý tài khoản | Danh tính và vai trò trong hệ thống | Admin | Kết quả API và tài khoản/vai trò đọc lại |
| Sao lưu CSV | Tạo/tải tệp dữ liệu | User/Admin theo endpoint | Tệp tải được, khoảng thời gian và số dòng |
| Sáng/tối, ngôn ngữ | Cách trình bày trên trình duyệt | Thiết lập giao diện | Nhãn/màu thay đổi, không phải trạng thái thiết bị |

Ảnh cấu hình tại Hình 10 và các hộp đầu nhỏ giọt ở Hình 11–12 minh họa những nhóm này; bảng giá trị cụ thể được trình bày tại mục 12. Tên trường trong mã và đơn vị phải được dùng nhất quán giữa hình, ô nhập và phần giải thích.

#### 9.8.2. Trạng thái dự thảo, lưu và áp dụng

Khi sửa ô nhập, người dùng đang thay đổi đối tượng cấu hình trên giao diện. Nút “Mặc định” gọi thay đối tượng này bằng giá trị mặc định; riêng thao tác đó không đi qua hàm publish cấu hình. Nút lưu/gửi mới gọi API trong chế độ Live. Vì vậy hướng dẫn cần tách rõ sửa dự thảo, khôi phục dự thảo và gửi cấu hình.

Hàm gọi API có thể trả `mqtt_published`, nhưng handler lưu ở `App.tsx` hiện hiển thị thông báo gửi xuống/lưu Flash hoặc NVS sau request thành công mà chưa dùng cờ đó để phân nhánh thông báo. Flash/NVS là vùng bộ nhớ không mất dữ liệu khi ngắt nguồn theo cách firmware tổ chức; câu thông báo trên web không phải bằng chứng thao tác ghi bộ nhớ của thiết bị đã hoàn tất.

Đề xuất là hiển thị ba trạng thái tách biệt: “Đã lưu trên máy chủ”, “Đã publish/Chưa publish” và “Thiết bị đã áp dụng/Chưa xác nhận”. Cần có phản hồi cấu hình từ firmware để hoàn thành trạng thái thứ ba, như mục 12.2.

#### 9.8.3. Ngăn hiểu sai đơn vị khi nhập

Ngưỡng đất là %, độ tăng ngưỡng là điểm phần trăm, thể tích là L, đầu nhỏ giọt là L/giờ, lưu lượng telemetry là L/phút và thời gian cấu hình là giây. Đặt đơn vị sát ô nhập giúp giảm nhầm 1.800 giây thành 1.800 phút hoặc 2 L/giờ thành 2 L/phút.

Các ràng buộc HTML như `min`, `max` và `step` hỗ trợ nhập liệu nhưng chưa thay thế kiểm tra nghiệp vụ backend. Nên hiển thị lỗi sát ô, giữ giá trị người dùng vừa nhập và giải thích quan hệ như ngưỡng thấp phải nhỏ hơn ngưỡng cao; đây là tiêu chí cải tiến, không tuyên bố mọi trường hiện đã được kiểm tra đầy đủ.

### 9.9. Phân tích tab Hướng dẫn và trợ giúp theo ngữ cảnh

Tab này giải quyết khoảng trống kiến thức khi người dùng gặp một chức năng hoặc thuật ngữ mới. Luồng sử dụng gồm tìm từ khóa → mở chương phù hợp → đối chiếu số đánh dấu trên ảnh → đọc bước thao tác → quay lại màn hình chức năng. Ảnh hướng dẫn là nội dung tĩnh, không phải một bảng điều khiển thứ hai.

| Thành phần | Hành vi trong mã | Giá trị sử dụng |
| :--- | :--- | :--- |
| Tìm kiếm | Bỏ dấu, không phân biệt hoa/thường; xét cả nội dung Việt/Anh và chú thích ảnh | Có thể tìm `do am`, `VPD` hoặc tên thao tác |
| Mục lục | Mở chương, cuộn tới tiêu đề và chuyển focus | Giảm tìm kiếm bằng cuộn trang dài |
| Chương thu gọn | Mở/đóng theo chương; khi có từ khóa thì hiện nội dung khớp | Giữ lượng thông tin vừa đủ theo công việc |
| Ảnh đánh số | Chọn số để đọc chú thích, có phóng to | Chỉ ra đúng nút/vùng thay vì giải thích trừu tượng |
| Thuật ngữ | Định nghĩa ngắn theo ngữ cảnh hệ thống | Giúp hiểu ý nghĩa chỉ số trước khi thao tác |
| Không tìm thấy | Gợi ý dùng từ ngắn hơn hoặc không dấu, cho xóa tìm kiếm | Có đường quay lại nội dung thay vì màn hình rỗng |

Focus là vị trí tương tác hiện tại mà bàn phím hoặc trình đọc màn hình theo dõi. Việc chuyển focus tới tiêu đề sau khi bấm mục lục giúp người dùng biết đã tới đâu. Mã hướng dẫn còn kiểm tra tùy chọn giảm chuyển động để chọn cuộn tức thời hoặc cuộn mượt.

Lời hướng dẫn nên giải thích thuật ngữ ngay tại vị trí cần hiểu, cùng quy tắc với báo cáo: ADC là bộ chuyển đổi tín hiệu tương tự sang số; VPD là độ thiếu hụt áp suất hơi nước; `clear_fault` là yêu cầu xóa khóa lỗi, không phải sửa nguyên nhân phần cứng. Bảng thuật ngữ hỗ trợ tra cứu nhưng không thay thế giải thích tại nút hoặc trường thông tin có thể gây nhầm lẫn. Đây là tiêu chí biên tập nội dung, chưa có nghĩa toàn bộ lời hướng dẫn hiện tại trên web đều đã đáp ứng.

### 9.10. Giao diện trên màn hình nhỏ và khả năng tiếp cận

#### 9.10.1. Co giãn bố cục và giới hạn của sơ đồ

Responsive là cách bố cục tự điều chỉnh theo kích thước màn hình. Mã hiện dùng lưới một cột ở màn hình nhỏ, mở thành nhiều cột ở màn hình rộng; thanh công cụ có thể xuống dòng, ba thẻ hàng chuyển từ xếp dọc sang ngang và sơ đồ SVG co theo chiều rộng.

Co sơ đồ giữ được hình học nhưng cũng làm chữ, van và đầu nhỏ giọt nhỏ đi. Vì vậy “không tràn ngang” chưa đủ để kết luận sử dụng tốt trên điện thoại. Cần đo khả năng đọc nhãn, kích thước vùng chạm và khoảng cách giữa các mục; các thẻ điều khiển ngoài sơ đồ là đường thao tác bổ sung quan trọng.

| Tình huống hiển thị | Điều cần kiểm tra trực quan |
| :--- | :--- |
| Điện thoại dọc khoảng 360–390 px | Chọn trạm không che nút khác, chữ còn đọc được, không bấm nhầm van/chậu cạnh nhau |
| Máy tính bảng hoặc cửa sổ trung bình | Vùng điều hướng không lấn nội dung, thẻ xuống dòng đúng thứ tự |
| Desktop rộng | Sơ đồ và thẻ hàng không tạo khoảng trống khó theo dõi; Nhật ký vẫn đối chiếu được sự kiện/lệnh |
| Phóng to trình duyệt 200% | Không mất nút đóng/lưu và vẫn tiếp cận được nội dung dài |
| Tiếng Việt và tiếng Anh | Nhãn dài không đè lên đơn vị, không cắt mất điều kiện thao tác |
| Sáng và tối | Nhãn, đường biểu đồ, vùng chọn và cảnh báo còn phân biệt được |

Các kích thước trên là điều kiện đề nghị để nghiệm thu, không phải các phép kiểm tra đã chạy trong lần sửa tài liệu.

#### 9.10.2. Bàn phím, nhãn và hộp thoại

Một số đối tượng SVG có `role="button"`, `tabIndex` và xử lý Enter/Space; hộp thoại có các nhãn ARIA (thuộc tính mô tả vai trò/trạng thái cho công nghệ hỗ trợ). Công tắc xác nhận có vai trò switch và báo trạng thái bật/tắt. Đây là các thành phần hỗ trợ tiếp cận đã thấy trong mã.

Tuy nhiên một số thẻ mở biểu đồ dùng `div` với `onClick`, chưa có cùng đường bàn phím như nút HTML. CSS hiện còn bỏ outline focus ở các phần tử SVG có vai trò button; nếu không có dấu focus thay thế thì người dùng bàn phím khó biết đang chọn đối tượng nào. Vì vậy chưa đủ căn cứ kết luận toàn giao diện đã được đánh giá khả năng tiếp cận.

Nghiệm thu cần đi bằng phím Tab qua thanh công cụ, sơ đồ, các thẻ và hộp thoại; kiểm tra vị trí focus nhìn thấy, Enter/Space, nút đóng, phím Escape và việc focus quay lại nơi mở hộp. Tooltip (chú thích hiện khi rê chuột) không nên là nơi duy nhất giải thích nút bị khóa, vì điện thoại và bàn phím không có cùng thao tác rê chuột.

### 9.11. Trạng thái tải, dữ liệu thiếu và phản hồi lỗi

Một giao diện giám sát cần biểu diễn cả trạng thái của dữ liệu, ngoài giá trị dữ liệu. Bảng dưới phân biệt hành vi đã thấy và cách nên cải thiện để giảm hiểu nhầm.

| Tình huống | Hành vi/giới hạn hiện tại | Cách diễn giải hoặc cải thiện |
| :--- | :--- | :--- |
| Chưa có telemetry | Nhiều giá trị đất/khí hậu dùng `—`; một số giá trị bơm/van/nước có dự phòng dừng/đóng/0 | Cần nhãn “Chưa có dữ liệu”, không gọi trạng thái dự phòng là đã xác minh |
| API tải được một phần | Nhánh bắt lỗi riêng có thể đưa một số danh sách về `null`/rỗng | Hiện lỗi tại đúng vùng; cho tải lại riêng thay vì tạo cảm giác toàn trang đã đủ dữ liệu |
| Thiết bị online nhưng số liệu cũ | Nhãn trạng thái và tuổi dữ liệu chưa tạo cơ chế hết hạn đồng nhất | Đọc tuổi số liệu; đề xuất nhãn dữ liệu cũ theo chính sách được định nghĩa |
| Người dùng không có quyền | Có nút bị khóa, có đường mở đăng nhập hoặc báo lỗi Guest | Giải thích quyền còn thiếu, không báo chung là mất kết nối |
| API trả thành công sau gửi lệnh | Thông báo “Đã gửi”, tải lại và giải phóng `busy` | Giữ phân biệt đang chờ thiết bị với đã hoàn thành |
| `clear_fault` trả thành công | Có thể ẩn cảnh báo cũ cục bộ | Không coi danh sách rỗng là bằng chứng nguyên nhân lỗi đã hết |
| Reset nước | Frontend có nhánh đặt số hiển thị về 0 sau request | Đây là cập nhật giao diện/mốc dữ liệu, không phải telemetry vật lý mới |
| Mất thời tiết | Vùng thời tiết có lỗi riêng | Không đánh dấu nhầm cảm biến tại vườn hỏng |
| Bộ lọc không có mục khớp | Danh sách trống | Giữ tên bộ lọc và cho xóa lọc; không kết luận nguồn chưa từng có dữ liệu |

Đặc biệt, các ngoại lệ như reset và ẩn cảnh báo cho thấy không thể dùng quy tắc tuyệt đối “mọi thay đổi trên web đều chỉ đến sau telemetry”. Khi đánh giá độ tin cậy giao diện, cần truy về nguồn thay đổi của từng trường: dữ liệu thiết bị, kết quả API, phép tính hay thao tác cục bộ.

### 9.12. Ba kịch bản thao tác để đánh giá thiết kế

#### 9.12.1. Người mới chỉ cần quan sát

Người dùng mở Tổng quan → kiểm tra Live/Demo và trạm → đọc sơ đồ, tuổi dữ liệu → bấm cảm biến để xem giải thích → mở Hướng dẫn nếu chưa hiểu. Kịch bản đạt yêu cầu khi khách đọc được thông tin mà không phải đăng nhập Admin hoặc gặp nút điều khiển khiến họ tưởng có quyền tác động.

Điểm cần đánh giá là khả năng phân biệt dữ liệu thật, dữ liệu thiếu và ảnh minh họa. Không dùng việc khách truy cập được trang làm bằng chứng mọi dữ liệu được chủ hệ thống cho phép công khai; phạm vi API đọc vẫn thuộc quyết định quyền ở mục 7 và 14.

#### 9.12.2. Người vận hành tưới thử một hàng

Người vận hành đăng nhập → kiểm tra đúng ID và dữ liệu mới → chuyển THỦ CÔNG theo quy trình → yêu cầu mở hàng B → đọc phản hồi van mới → yêu cầu bật bơm → theo dõi lưu lượng/lượng B → dừng và kiểm tra trạng thái cuối. Nếu cần có thể đối chiếu lệnh với event ở Nhật ký.

Kịch bản này kiểm tra được tên nút có đúng phạm vi, hộp xác nhận có nêu hàng, bấm nút con có mở nhầm biểu đồ hay không và thông báo sau gửi có phân biệt thực thi. Đây là kịch bản thiết kế để nghiệm thu; báo cáo không ghi rằng lần biên tập đã thực hiện tưới thật.

#### 9.12.3. Người phân tích tìm nguyên nhân lượng C tăng

Người phân tích mở biểu đồ nước → xác định thời điểm tăng → xem đất và VPD cùng cửa sổ → đọc event C và cấu hình liên quan → kiểm tra reset/đổi ngày → xuất dữ liệu đủ khoảng từ backend. Cách bố trí biểu đồ, thẻ hàng và Nhật ký hỗ trợ quá trình này nếu giữ nhất quán hàng, thời gian và đơn vị.

Đầu ra hợp lý là một nhận xét có điều kiện, chẳng hạn “lượng C báo về tăng trong khoảng xuất hiện event tưới và VPD cao”. Không chỉ từ đường biểu đồ mà kết luận bù VPD là nguyên nhân duy nhất hoặc phương án C cải thiện sinh trưởng.

### 9.13. Tiêu chí nghiệm thu riêng cho giao diện

| Mã | Nội dung đánh giá | Tiêu chí/bằng chứng cần có |
| :--- | :--- | :--- |
| UI01 | Nhận diện bối cảnh | Người dùng chỉ đúng nguồn Live/Demo, ID trạm, tài khoản và chế độ trước thao tác |
| UI02 | Hiểu trạng thái | Phân biệt van mở chờ bơm, đang tưới, nghỉ thấm, khóa lỗi và thiếu dữ liệu qua nhãn cùng màu |
| UI03 | Tương tác đúng đối tượng | Bấm cảm biến mở thông tin; bấm nút bơm/reset không mở nhầm biểu đồ; đúng hàng trong request |
| UI04 | Quyền và khóa nút | Guest/User/Admin nhận đúng nút, thông báo và kết quả API theo ma trận quyền |
| UI05 | Xác nhận thao tác | Thử tùy chọn bật/tắt xác nhận, hành động riêng và nút dừng từ xa theo đúng đường mã |
| UI06 | Phản hồi bất đồng bộ | Phân biệt đang xử lý, gửi được, gửi lỗi và thiếu phản hồi; không kết luận ACK từ thông báo chung |
| UI07 | Dữ liệu thiếu/lỗi | Tải rỗng khác lỗi tải; giá trị thiếu khác 0; RSSI thiếu không hiển thị như có phép đo tốt |
| UI08 | Biểu đồ | Biết số mẫu, biên thời gian thật, đơn vị/trục, reset và khác biệt giữa lọc mẫu với truy vấn DB |
| UI09 | Cấu hình | Phân biệt dự thảo, Mặc định, lưu server, publish và thiết bị áp dụng; đơn vị sát ô nhập |
| UI10 | Thiết bị truy cập | Ảnh kiểm tra các kích thước màn hình, sáng/tối, hai ngôn ngữ, phóng to và điều khiển bàn phím |
| UI11 | Hướng dẫn | Tìm bằng từ có/không dấu, đối chiếu số trên ảnh, phóng to và hiểu thuật ngữ tại vị trí sử dụng |
| UI12 | Tính khớp phiên bản | Ảnh/chú thích và chức năng mô tả khớp bản frontend/backend được nghiệm thu |

Chưa có số đo thời gian hoàn thành tác vụ, tỷ lệ bấm nhầm hoặc đánh giá người dùng trong lần biên tập này. Vì vậy các nhận xét về ưu điểm bố cục là phân tích thiết kế; muốn kết luận tính dễ dùng đã được chứng minh cần thực hiện các kịch bản, thu bằng chứng và ghi cả những lỗi gặp phải.

**Nguồn đối chiếu chính của mục 9:** [App.tsx](../web-hmi/src/App.tsx) cho điều hướng, quyền và phản hồi; [HydraulicSchematic.tsx](../web-hmi/src/components/HydraulicSchematic.tsx) cùng [OverviewTab.tsx](../web-hmi/src/components/OverviewTab.tsx) cho sơ đồ/thẻ hàng; [LogsTab.tsx](../web-hmi/src/components/LogsTab.tsx) cho nhật ký; [ConfigTab.tsx](../web-hmi/src/components/ConfigTab.tsx) cho cấu hình; [DetailedChartModal.tsx](../web-hmi/src/components/DetailedChartModal.tsx) cho biểu đồ; [GuideTab.tsx](../web-hmi/src/components/GuideTab.tsx) và [GuideScreenshots.tsx](../web-hmi/src/components/GuideScreenshots.tsx) cho trợ giúp; [globals.css](../web-hmi/src/globals.css) cho trình bày và focus.

## 10. Luồng lệnh điều khiển và giới hạn bảo vệ

### 10.1. Trình tự gửi lệnh

ACK (acknowledgement) là phản hồi xác nhận. Trong hệ thống này phải phân biệt xác nhận ở tầng giao thức với xác nhận STM32 đã thực thi: việc thư viện chấp nhận gửi bản tin không tự chứng minh van đã mở. `command_id` là mã định danh một yêu cầu điều khiển, dùng để ghép yêu cầu với phản hồi tương ứng.

```mermaid
sequenceDiagram
    participant U as Người vận hành
    participant UI as Web HMI
    participant API as POST /commands
    participant DB as SQLite
    participant B as MQTT broker
    participant D as STM32
    U->>UI: Chọn thao tác và xác nhận
    UI->>API: JWT, device_id, action, tham số
    API->>API: Kiểm tra User/Admin
    API->>DB: Đọc telemetry gần nhất nếu có
    API->>API: Kiểm tra một số điều kiện theo action
    API->>B: Publish yêu cầu
    API->>DB: Lưu Command và History
    API-->>UI: Trạng thái publish phía backend
    B-->>D: Chuyển bản tin nếu kết nối/quyền hợp lệ
    D-->>B: Telemetry/event phản hồi nếu được phát
    Note over UI,D: Chưa có tương quan ACK theo command_id đầy đủ trong luồng đang đối chiếu
```

### 10.2. Các kiểm tra hiện có trên backend

Guard là điều kiện kiểm tra trước khi cho phép thao tác; schema là cấu trúc quy định các trường và kiểu dữ liệu của yêu cầu. Validator là hàm kiểm tra giá trị có hợp lệ hay không, chẳng hạn số hàng chỉ nằm trong khoảng 1–3. Timeout là giới hạn thời gian chờ hoặc thời gian thực hiện trước khi xử lý lỗi.

| Trường hợp | Xử lý hiện tại | Điều kiện/giới hạn |
| :--- | :--- | :--- |
| Người gửi không có quyền | Từ chối trước xử lý lệnh | Kiểm tra vai trò User/Admin |
| `start` hoặc `pump_on`, bản ghi gần nhất báo bồn cạn | Trả lỗi 400 | Chỉ kiểm tra khi **có** telemetry gần nhất |
| `pump_on`, bản ghi gần nhất không có van nào mở | Trả lỗi 400 | Dựa trên `rows_json` của mẫu hiện có |
| Không có telemetry | Không kích hoạt hai guard dựa trên mẫu nêu trên | Chưa có chính sách bắt buộc từ chối khi thiếu dữ liệu |
| Telemetry đã cũ | Chưa thấy ngưỡng hết hạn ở guard này | Có nguy cơ quyết định từ trạng thái không còn đúng |
| `action`, `row`, `params` không hợp lệ về nghiệp vụ | Schema hiện dùng chuỗi/số và dictionary (tập các cặp khóa–giá trị) tương đối rộng | Cần bổ sung danh sách lệnh, phạm vi hàng và validator tham số |

`params` được ghép vào payload sau các trường ban đầu nên có thể ghi đè khóa trùng. Thiết kế hợp đồng lệnh cần quy định các khóa được phép thay vì cho phép ghi đè tùy ý.

Các kiểm tra trên là biện pháp bổ sung ở máy chủ. Không đủ cơ sở kết luận “mọi lệnh luôn an toàn” hoặc có hai tầng bảo vệ độc lập đã được nghiệm thu đầy đủ. Firmware và phần cứng vẫn cần kiểm tra mức nước, trạng thái đầu ra, timeout và dừng khi lỗi theo phiên bản thực tế được nạp.

### 10.3. Trạng thái publish khác trạng thái thực thi

| Giá trị trong `commands` | Ý nghĩa theo mã hiện tại |
| :--- | :--- |
| `published_mqtt` | Hàm publish trả mã chấp nhận của Paho MQTT |
| `queued_offline` | Publish không thành công và yêu cầu đã được ghi với trạng thái này |
| `executed_at` có giá trị | Được gán khi publish thành công trong đoạn xử lý hiện tại |

Tên `executed_at` dễ gây hiểu nhầm: mốc này chưa được đặt từ một ACK xác nhận thiết bị đã thực thi. Luồng publish cũng chưa chờ phản hồi vật lý. Với `queued_offline`, chưa tìm thấy worker gửi lại tự động, nên không mô tả đó là hàng đợi giao lệnh bảo đảm giao sau khi nối mạng.

Để kết luận điều khiển thành công, cần tối thiểu: phản hồi API hợp lệ, bản tin được chuyển tới thiết bị, ACK hoặc event có mã lệnh tương ứng và telemetry sau thao tác. Với nghiệm thu bơm/van cần thêm quan sát hoặc đo độc lập theo yêu cầu thử nghiệm.

### 10.4. Dừng khẩn cấp qua web

Nút dừng trên web gửi một yêu cầu qua trình duyệt, API, broker và mạng thiết bị. Nếu một mắt xích hỏng thì yêu cầu có thể không đến nơi. Vì vậy đây là kênh dừng từ xa, không thể coi là mạch dừng khẩn cấp có khả năng tác động độc lập với mạng.

Khi thử lỗi mất nước hoặc mất truyền, cần có cách ngắt bơm tại chỗ và giới hạn do firmware thực hiện. Chỉ ghi “đã thử” khi có biên bản nêu rõ firmware, điều kiện ban đầu, tín hiệu đầu vào, thời gian phản ứng và trạng thái cuối.

![Hình 8. Ví dụ hộp thông báo không có dòng nước](../web-hmi/src/assets/guide/fault.webp)

*Hình 8. Cảnh báo `ERROR_NO_FLOW` trong ảnh minh họa giao diện. Ảnh không thay thế phép thử gây lỗi có kiểm soát.*

## 11. Ba phương án tưới A, B, C

### 11.1. Mục đích đối chứng

Ba hàng thể hiện ba chiến lược điều khiển để so sánh cách đáp ứng điều kiện đất và khí hậu. Web hiển thị thông số, trạng thái và kết quả báo về; chu trình điều khiển theo thời gian thực thuộc thiết bị biên. Các ngưỡng dưới đây mô tả cấu hình phần mềm, không phải khuyến cáo nông học áp dụng chung cho mọi đất, giống và giai đoạn sinh trưởng.

![Hình 9. Ba khối cấu hình và trạng thái tự động](../web-hmi/src/assets/guide/auto.webp)

*Hình 9. Ba phương án A/B/C trên cùng giao diện; các con số trong ảnh là thông số tại thời điểm chụp.*

| Hàng | Tín hiệu quyết định chính | Tiêu chí bắt đầu/dừng về mặt thiết kế | Dữ liệu cần quan sát |
| :--- | :--- | :--- | :--- |
| A | Lịch RTC và chế độ thời gian/thể tích | Bắt đầu tại mốc lịch; kết thúc theo lượng hoặc thời gian và giới hạn bảo vệ | RTC, lịch đang áp dụng, lượng nước, thời gian chạy |
| B | Độ ẩm đất | Bắt đầu dưới ngưỡng thấp; dừng theo ngưỡng cao/đích lượng/giới hạn của firmware | Hai cảm biến đất, trung bình, van, bơm, lượng tích lũy |
| C | Độ ẩm đất kết hợp VPD | Điều chỉnh ngưỡng hoặc lượng khi VPD cao | Đất, nhiệt độ, RH, VPD và thông số bù |

### 11.2. Hàng A: tưới theo lịch

Cấu hình có hai mốc giờ/phút trong ngày và lựa chọn tưới theo thể tích hoặc thời gian. Giá trị mặc định phía frontend gồm 06:00 và 17:00; chế độ hàng A mặc định theo thể tích, thời gian cấu hình 45 giây và lượng mục tiêu 2 L. Các giá trị cùng tồn tại trong đối tượng cấu hình, nhưng chỉ trường phù hợp với chế độ đang chọn mới có ý nghĩa điều khiển chính.

Lịch A được hiểu là cấu hình gửi cho thiết bị chạy theo RTC. Bảng `schedules` trong DB là thành phần khác; chưa tìm thấy worker backend biến các bản ghi cron ở bảng đó thành lệnh thực thi. Không gộp hai cơ chế thành một bộ lập lịch đã hoạt động đầu cuối.

### 11.3. Hàng B: ngưỡng thấp, ngưỡng cao và thời gian chờ

Hai ngưỡng tạo vùng trễ: độ ẩm xuống dưới ngưỡng thấp có thể yêu cầu tưới; sau khi tưới đạt điều kiện dừng, hệ thống không khởi động lại chỉ vì dao động nhỏ quanh cùng một ngưỡng. Cấu hình có thêm thời gian thấm/chờ và thời gian chạy tối đa để hạn chế đóng cắt liên tục hoặc chạy quá lâu.

Nếu hai cảm biến đất cho giá trị khác xa nhau, trung bình vẫn có thể trông hợp lý. Cần kiểm tra từng điểm, vị trí đặt đầu dò và ADC thô trước khi kết luận cả hàng đủ hoặc thiếu nước. Giá trị 0% do điện áp/hiệu chuẩn sai có thể bị thuật toán hiểu thành đất rất khô.

### 11.4. Hàng C: bù theo VPD

Cấu hình mặc định phía frontend sử dụng ngưỡng VPD 1,5 kPa, mức tăng ngưỡng đất 8 điểm phần trăm và hệ số tăng lượng 0,35. Ví dụ mục tiêu cơ sở 2 L sẽ trở thành `2 × (1 + 0,35) = 2,70 L` nếu điều kiện bù tương ứng được thuật toán kích hoạt.

Tăng 8 điểm phần trăm nghĩa là từ 38% lên 46%, không phải tăng tương đối 8% thành 41,04%. Hiệu ứng thực tế cần kiểm tra trong firmware đang nạp: thời điểm tính VPD, cách giữ trạng thái, điều kiện kết thúc và các giới hạn có thể làm lượng cuối khác mục tiêu lý thuyết.

### 11.5. Mô hình trạng thái để phân tích vận hành

```mermaid
stateDiagram-v2
    [*] --> Cho
    Cho --> DanhGia: Đến lịch hoặc nhận mẫu cảm biến
    DanhGia --> Cho: Chưa cần tưới
    DanhGia --> Tuoi: Có nhu cầu và đủ điều kiện
    Tuoi --> Tham: Đạt tiêu chí dừng
    Tham --> Cho: Hết thời gian chờ
    Tuoi --> Loi: Cạn bồn, quá thời gian hoặc bất thường
    Loi --> Cho: Điều kiện phục hồi được xác nhận
```

Đây là mô hình khái niệm để giải thích chu trình, không khẳng định firmware dùng chính các tên trạng thái hoặc mọi chuyển trạng thái trong hình. Khi kiểm tra thực tế phải đối chiếu event và phiên bản thuật toán của thiết bị.

## 12. Cấu hình thiết bị và đồng bộ RTC

### 12.1. Nhóm tham số

![Hình 10. Màn hình cấu hình theo từng hàng](../web-hmi/src/assets/guide/settings.webp)

*Hình 10. Cấu hình A/B/C và các thao tác lưu, đồng bộ thời gian, khôi phục giá trị mặc định.*

| Nhóm | Trường/giá trị mặc định trong kiểu frontend | Ý nghĩa |
| :--- | :--- | :--- |
| Lịch A | `scheduleHour=[6,17]`, `scheduleMinute=[0,0]` | Hai mốc thời gian trong ngày |
| Chế độ A | `row1Mode=volume`, `row1DurationSec=45` | Chọn lượng hoặc thời gian |
| Lượng mục tiêu | `targetL=[2,2,2]` | Lít theo từng hàng |
| Giới hạn thời gian | `maxSeconds=[900,900,900]` | Giới hạn cấu hình cho mỗi hàng |
| Ngưỡng B/C | `low=[35,38]`, `high=[55,58]` | % độ ẩm đất |
| Thời gian thấm/chờ | `soakSeconds=[1800,1800]` | Giây, cho B và C |
| Bù VPD | `vpdHot=1.5`, `vpdThresholdBoost=8`, `vpdVolumeBoost=0.35` | Ngưỡng và mức bù |
| Hiệu chuẩn đất | `soilDry=3100`, `soilWet=1250` cho bốn điểm | Mốc ADC khô/ướt |
| Hiệu chuẩn dòng | `flowCalPulsesPerL=[450,450,450]` | Số xung/L theo kiểu cấu hình; cần kiểm tra phần cứng thực tế |
| Đầu nhỏ giọt | `potDripRateLph` ánh xạ 12 chậu, mặc định mỗi chậu bằng 2 | L/giờ mỗi đầu theo cấu hình |
| Tín hiệu bồn | `floatLowLevel=true` | Quy ước logic mức nước |
| Phát hiện không dòng | `noFlowDelaySec=5` | Thời gian cấu hình theo giây |

Đây là **giá trị mặc định trong phần mềm**, không chứng minh thiết bị đang chạy những giá trị đó. Một số trường có trong schema nhưng chưa có ô chỉnh sửa trực tiếp trong `ConfigTab`, ví dụ hiệu chuẩn ADC và `flowCalPulsesPerL`; không mô tả tất cả trường như các nút người dùng đã thao tác được trên tab.

### 12.2. Luồng lưu cấu hình hiện tại

1. Admin sửa thông số trên giao diện và gửi `POST /config`.
2. Backend kiểm tra quyền Admin, nhận dictionary cấu hình và lưu `devices.config_json`.
3. Backend thử publish cấu hình lên topic retained.
4. Phản hồi trả trạng thái `mqtt_published`; cấu hình trên DB vẫn có thể đã được lưu khi publish thất bại.

Do đó cần phân biệt **cấu hình đã lưu trên máy chủ**, **cấu hình đã publish** và **cấu hình thiết bị đã áp dụng**. Hiện schema cấu hình còn rộng, chưa có bộ validator đầy đủ cho mọi quan hệ như ngưỡng thấp < ngưỡng cao, thời gian dương, lượng không âm hoặc giới hạn hợp lệ của cảm biến.

Thiết kế nên bổ sung `config_version`, hash, thời điểm áp dụng, ACK và thông tin từ chối của firmware. Khi chưa có, không khẳng định web và STM32 “không bao giờ lệch cấu hình”.

### 12.3. Đồng bộ thời gian

Lệnh `sync_rtc` tạo epoch theo UTC kèm chuỗi giờ địa phương của máy chủ trong payload. Epoch trong lệnh này là số giây kể từ 00:00:00 ngày 01/01/1970 UTC; chuỗi giờ phụ thuộc múi giờ cấu hình của hệ điều hành VPS. Thiết bị cần giải mã nhất quán, tránh cộng UTC+7 hai lần. RTC (Real-Time Clock) là đồng hồ thời gian thực trên thiết bị, dùng làm căn cứ cho lịch tưới.

Sau đồng bộ phải đọc RTC được thiết bị báo ở telemetry mới, so sánh với mốc chuẩn và kiểm tra lịch A. Phản hồi publish thành công không đủ để xác nhận RTC đã được chỉnh đúng.

### 12.4. Cấu hình đầu nhỏ giọt

![Hình 11. Chi tiết đầu nhỏ giọt của một chậu](../web-hmi/src/assets/guide/dripper.webp)

*Hình 11. Tham số L/giờ của một đầu nhỏ giọt; đây là thông số cấu hình, không tự trở thành kết quả đo lưu lượng.*

![Hình 12. Lưới cấu hình 12 chậu](../web-hmi/src/assets/guide/drip-grid.webp)

*Hình 12. Mỗi hàng bốn chậu giúp theo dõi tổng thông số nhánh và nhận diện chậu khi chỉnh sửa.*

Nếu một hàng có bốn đầu 2 L/giờ thì tổng danh định là 8 L/giờ, tương đương khoảng 0,133 L/phút. Cần phân biệt tổng danh định này với lưu lượng firmware báo hoặc phép đo bằng đồng hồ/xung. Áp suất, tắc nghẽn và sai số đầu nhỏ giọt có thể làm lượng thực khác giá trị danh định.

## 13. Công thức tính và diễn giải số liệu

### 13.1. Độ ẩm đất từ ADC

ADC (Analog-to-Digital Converter, bộ chuyển đổi tín hiệu tương tự sang số) trong vi điều khiển chuyển điện áp từ cảm biến thành số đếm. Ví dụ, giá trị ADC 3100 là một số đo đã số hóa, **không phải độ ẩm 3100%**. Muốn biểu diễn thành phần trăm phải dùng các mốc hiệu chuẩn khô/ướt của đúng cảm biến và điều kiện lắp đặt.

Một ánh xạ tuyến tính thường được dùng trong hệ thống là:

```text
soil_pct = clamp(100 × (ADC_khô − ADC_đo) / (ADC_khô − ADC_ướt), 0, 100)
```

Trong công thức, `ADC_đo` là số đếm hiện tại; `ADC_khô` và `ADC_ướt` là hai mốc đo khi hiệu chuẩn. Hàm `clamp(x, 0, 100)` giới hạn kết quả trong khoảng 0–100: nhỏ hơn 0 thì lấy 0, lớn hơn 100 thì lấy 100. Hiệu chuẩn là xác định quan hệ giữa tín hiệu cảm biến và các điều kiện tham chiếu; không chỉ là đổi đơn vị hiển thị.

Với mốc khô 3100 và ướt 1250, ADC bằng hoặc vượt 3100 có thể bị chặn thành 0%. Điều này chỉ nói về phép ánh xạ tín hiệu; không chứng minh đất thực sự khô hoàn toàn. Cần hiệu chuẩn với đúng cảm biến, nguồn, đất và độ sâu lắp đặt. Nếu hai mốc bằng nhau thì công thức không xác định và phải được kiểm tra đầu vào.

Trung bình hàng B lấy hai điểm B; hàng C lấy hai điểm C. Khi một điểm thiếu, mã xuất dữ liệu có thể sử dụng điểm còn lại thay cho trung bình. Vì thế cùng một ô “trung bình” có thể đại diện hai cảm biến hoặc một cảm biến, và báo cáo thí nghiệm nên ghi số mẫu/điểm hợp lệ.

### 13.2. VPD

VPD (Vapor Pressure Deficit, độ thiếu hụt áp suất hơi nước) biểu thị chênh lệch giữa áp suất hơi nước bão hòa và áp suất hơi nước hiện có trong không khí ở điều kiện tính toán. Đơn vị kPa là kilopascal, đơn vị áp suất. RH (Relative Humidity) là độ ẩm tương đối của không khí, khác với phần trăm độ ẩm đất.

Với nhiệt độ `T` tính bằng °C và độ ẩm tương đối `RH` tính bằng %, công thức trong phần mềm sử dụng dạng:

```text
e_s(T) = 0,6108 × exp(17,27 × T / (T + 237,3))     [kPa]
VPD    = e_s(T) × (1 − RH/100)                    [kPa]
```

`e_s(T)` là áp suất hơi nước bão hòa ở nhiệt độ `T`; `exp(x)` là hàm mũ cơ số tự nhiên, tức `e` lũy thừa `x`. RH được chia cho 100 để chuyển từ phần trăm sang tỷ lệ 0–1.

Ví dụ `T=30°C`, `RH=60%` cho VPD xấp xỉ 1,70 kPa. Khi RH tăng, VPD giảm nếu nhiệt độ không đổi. Chỉ số này mô tả độ thiếu hụt áp suất hơi của không khí theo giả định tính toán, không trực tiếp đo tốc độ thoát hơi của từng cây.

Cần ghi rõ VPD đang dùng là giá trị thiết bị gửi hay giá trị được tính lại trên giao diện. Không tự thay thế mẫu thiếu T/RH bằng số 0 để tính VPD. Dữ liệu cảm biến sai có thể tạo chỉ số trông hợp lệ về mặt số học nhưng sai về vật lý.

### 13.3. Lưu lượng, thời gian và thể tích

```text
Q_hàng [L/giờ] = tổng lưu lượng danh định của các đầu trong hàng
Q_hàng [L/phút] = Q_hàng [L/giờ] / 60
V [L] = Q [L/phút] × thời gian [phút]                (nếu Q được coi không đổi)
t [giây] = 60 × V_mục_tiêu [L] / Q [L/phút]
```

Với 8 L/giờ, cấp 2 L cần 15 phút, tương đương 900 giây. Nếu một đường tính khác trong firmware sử dụng hằng số lưu lượng thì kết quả có thể khác hoàn toàn; không suy ra mọi thông số L trên web đều đến từ một cảm biến đã hiệu chuẩn.

Đối với dữ liệu thay đổi theo thời gian, thể tích phải được tích phân, tức cộng dồn lượng nước của từng khoảng thời gian nhỏ theo lưu lượng tương ứng. `Δt` là khoảng thời gian thực giữa hai mẫu. Cộng các giá trị lưu lượng mà không nhân khoảng thời gian không cho ra thể tích. Tính tích phân cũng cần xử lý khoảng mất mẫu, thời gian âm và reset bộ đếm.

### 13.4. Offset và thao tác đặt lại lượng nước

Backend giữ lượng thô (`raw_daily_l`, giá trị trước khi trừ mốc hiển thị) và offset (lượng bù/trừ để đặt mốc mới) để hiển thị lượng tương đối:

```text
daily_l_hiển_thị = max(0, raw_daily_l − offset)
```

Offset được lưu riêng trong `water_offsets.json`. Nếu lượng thô nhỏ hơn offset, handler có nhánh nhận biết khả năng bộ đếm đã reset và đưa offset về 0. Mất tệp offset khi khôi phục có thể làm đường biểu diễn lượng nước đổi mốc dù dữ liệu thiết bị không đổi.

Khi nhận `reset_water`, backend hiện đặt offset theo hàng hoặc toàn bộ, sửa `daily_l` trong bản ghi telemetry gần nhất, phát một cập nhật từng phần và ghi event reset; sau đó vẫn đi qua luồng publish lệnh tới thiết bị. Đây là tác động vừa lên cách trình bày dữ liệu phía server vừa lên thiết bị, không phải phép đo vật lý mới.

Hai hệ quả cần kiểm tra: thiết bị có reset bộ đếm tương thích với offset hay không; và bản sao lưu tăng dần theo ID sẽ không tự thấy sửa đổi của một dòng có ID đã sao lưu. Dữ liệu nghiên cứu cần giữ sự kiện reset và mốc thô để tránh hiểu nhầm một bước giảm là lượng nước âm.

### 13.5. Tỷ lệ giảm nước so với A

```text
S_B = 100 × (V_A − V_B) / V_A
S_C = 100 × (V_A − V_C) / V_A
```

![Hình 13. So sánh lượng nước giữa ba hàng](../web-hmi/src/assets/guide/comparison.webp)

*Hình 13. Ví dụ hiển thị so sánh A/B/C trong bộ ảnh. Các tỷ lệ chỉ có nghĩa trong cùng khoảng tích lũy và cùng quy ước đo.*

Nếu `V_A=0` thì tỷ lệ không xác định. Tỷ lệ âm nghĩa là hàng so sánh dùng nhiều nước hơn A trong khoảng đó. Các hàng phải có cùng mốc bắt đầu/kết thúc, cùng quy tắc reset và nguồn đo có thể so sánh.

Ít nước tưới hơn chưa đủ chứng minh hiệu quả sử dụng nước của cây hoặc phương án tốt hơn về nông học. Đánh giá đó cần thêm sinh trưởng, năng suất, chất lượng, điều kiện đất và thiết kế thí nghiệm phù hợp. Báo cáo này chỉ mô tả cách phần mềm tính và hiển thị lượng nước.

## 14. Xác thực, bảo mật và truy vết

### 14.1. Mật khẩu và token

Token là chuỗi thông tin được dùng để chứng minh quyền truy cập trong các yêu cầu. JWT (JSON Web Token) là một định dạng token có các thông tin và chữ ký để bên nhận kiểm tra tính toàn vẹn; chữ ký không có nghĩa nội dung token đã được mã hóa để giữ bí mật.

Mật khẩu được băm bằng PBKDF2-HMAC-SHA256 với salt ngẫu nhiên 16 byte và 100.000 vòng trong mã hiện tại. PBKDF2 là hàm dẫn xuất khóa từ mật khẩu bằng nhiều vòng tính toán; HMAC-SHA256 là cơ chế tính giá trị xác thực có khóa dựa trên hàm băm SHA-256. Salt là dữ liệu ngẫu nhiên riêng được ghép vào quá trình tính, giúp các mật khẩu giống nhau không mặc nhiên có cùng giá trị băm. Hash là giá trị băm dùng để kiểm tra mật khẩu, không phải bản mật khẩu được mã hóa để giải mã lại.

Phép so sánh hash dùng hàm so sánh thời gian hằng, nhằm hạn chế rò rỉ thông tin qua thời gian xử lý khác nhau theo vị trí ký tự sai. Đây là mô tả cấu hình đang dùng, không phải kết quả đánh giá khả năng chống tấn công của toàn hệ thống.

JWT dùng HS256 (thuật toán ký HMAC-SHA256) và thời hạn mặc định 720 phút theo cấu hình. Backend lấy người dùng hiện tại từ DB dựa trên `sub` (trường định danh chủ thể của token) để xác định vai trò, không chỉ tin vào chuỗi vai trò trong token. Nếu không có khóa JWT cấu hình hợp lệ, ứng dụng có thể sinh khóa tạm theo tiến trình; khởi động lại khi đó làm token cũ mất hiệu lực.

Phiên và token được frontend lưu trong localStorage (vùng lưu trữ của trình duyệt, có thể còn dữ liệu sau khi đóng tab). Cách này thuận tiện nhưng cần bảo vệ khỏi chèn mã vào trang và máy dùng chung. Việc đăng xuất/xóa phiên phải là một phần hướng dẫn vận hành; không để tài khoản Admin đăng nhập kéo dài trên máy trưng bày.

### 14.2. Quản trị tài khoản

![Hình 14. Vùng tạo tài khoản và lựa chọn vai trò](../web-hmi/src/assets/guide/accounts.webp)

*Hình 14. Ảnh đã giới hạn vào biểu mẫu và vai trò, không dùng danh sách tài khoản thực làm dữ liệu minh họa.*

Đăng ký công khai tạo Guest; quyền vận hành và quản trị cần được cấp đúng mục đích. Vai trò `operator` được chuẩn hóa thành `user`; giá trị vai trò không nhận biết được đưa về Guest trong logic chuẩn hóa.

Mã khởi tạo có cơ chế tài khoản mặc định với giá trị dự phòng. Khi vận hành phải quản lý thông tin đăng nhập qua cấu hình riêng và kiểm tra tài khoản thực trong DB, thay vì mặc định rằng có hàm băm mật khẩu thì tài khoản khởi tạo đã an toàn. Báo cáo không liệt kê mật khẩu hoặc giá trị khóa.

### 14.3. Các điểm bảo mật cần hoàn thiện

CORS (Cross-Origin Resource Sharing) là cơ chế trình duyệt kiểm soát việc trang ở một nguồn gọi tài nguyên ở nguồn khác. Origin là tổ hợp giao thức, tên miền và cổng; allowlist là danh sách nguồn được phép; credentials là thông tin xác thực được gửi kèm theo cơ chế của trình duyệt. ACL (Access Control List) là tập quy tắc cho phép hoặc từ chối quyền truy cập tài nguyên, chẳng hạn quyền publish/subscribe một topic MQTT. CORS không thay thế xác thực và phân quyền của API.

| Điểm quan sát được | Hệ quả | Hướng xử lý |
| :--- | :--- | :--- |
| Nhiều API đọc và WebSocket chưa yêu cầu JWT | Dữ liệu vận hành có thể truy cập ngoài giao diện đã ẩn tab | Xác định rõ dữ liệu công khai và dữ liệu cần bảo vệ; áp ACL server |
| CORS đang cho phép `*` kèm cấu hình credentials | Chưa phải allowlist nguồn truy cập nghiêm ngặt | Cấu hình origin cụ thể theo môi trường |
| Tự tạo thiết bị khi nhận ID mới từ MQTT | Broker ACL yếu có thể dẫn tới dữ liệu thiết bị ngoài dự kiến | Ràng buộc danh tính, topic và danh sách thiết bị được phép |
| Request lệnh/cấu hình có dictionary rộng | Khó bảo đảm phạm vi và quan hệ tham số | Dùng schema rõ, giới hạn giá trị và khóa được phép |
| Có giá trị khóa sao lưu nhúng trong phần khởi tạo Apps Script hiện tại | Chưa đáp ứng mục tiêu tách bí mật khỏi mã nguồn | Chuyển sang cấu hình bí mật do chủ hệ thống quản lý và thay khóa theo quy trình |
| Token lưu trong trình duyệt | Rủi ro nếu trang bị chèn mã hoặc dùng máy chung | Kiểm soát nội dung, phiên đăng nhập và thiết bị truy cập |

Khóa đọc sao lưu phải được cấu hình và đủ độ dài; không đưa giá trị thật vào URL, ảnh, ví dụ JSON, mã frontend hoặc báo cáo. API sao lưu chỉ đọc không có nghĩa dữ liệu sao lưu được phép công khai.

### 14.4. Giới hạn truy vết người thực hiện

Lệnh do web gửi có người gửi theo phiên đăng nhập. Một số event được gắn tên người thực hiện từ chi tiết nguồn gửi hoặc suy đoán bằng cách tìm lệnh gần thời điểm, cùng hành động/hàng, với khoảng tìm kiếm có thể tới hai giờ.

Cách ghép theo thời gian có thể nhầm khi nhiều người thao tác hoặc thiết bị tự chạy. Chỉ nên xem là thông tin hỗ trợ điều tra, không phải bằng chứng nhân quả chắc chắn. Thiết kế hoàn chỉnh cần mang cùng `command_id` xuyên suốt request, MQTT, ACK, event và telemetry liên quan.

## 15. Xuất CSV, sao lưu và đồng bộ dữ liệu

### 15.1. Xuất CSV lịch sử từ backend

![Hình 15. Hộp chọn khoảng thời gian xuất CSV](../web-hmi/src/assets/guide/csv.webp)

*Hình 15. Kiểm tra khoảng thời gian và số bản ghi trước khi tải. Ngày giờ và số bản ghi trong ảnh chỉ là ví dụ.*

Luồng sử dụng: chọn thiết bị → chọn khoảng thời gian → gọi kiểm tra dữ liệu → tải CSV → mở bằng phần mềm bảng tính → kiểm tra cột thời gian, đơn vị và số dòng. CSV dùng UTF-8 (cách mã hóa văn bản Unicode) có BOM (dấu nhận diện mã hóa ở đầu tệp), dòng kết thúc CRLF (cặp ký tự xuống dòng thường dùng trên Windows) và thư viện CSV để escape dấu phẩy/dấu nháy, tức ghi ký tự đặc biệt theo quy tắc để không làm tách sai cột. Cách này hỗ trợ tiếng Việt và dữ liệu có ký tự đặc biệt.

Bộ xuất chuẩn có **27 cột**:

| Vị trí | Nội dung | Đơn vị/ghi chú |
| :--- | :--- | :--- |
| 1–4 | ID bản ghi, ID thiết bị, thời điểm ghi, thời điểm nhận | Hai mốc thời gian có ý nghĩa khác nhau |
| 5–7 | Nhiệt độ, RH, VPD | °C, %, kPa |
| 8–10 | Hai điểm đất hàng B và trung bình | % |
| 11–13 | Hai điểm đất hàng C và trung bình | % |
| 14–16 | Bơm, bồn, chế độ | Nhãn trạng thái |
| 17–19 | Van A, lượng A, lưu lượng A | Trạng thái, L, L/phút |
| 20–22 | Van B, lượng B, lưu lượng B | Trạng thái, L, L/phút |
| 23–25 | Van C, lượng C, lưu lượng C | Trạng thái, L, L/phút |
| 26–27 | Tổng lượng nước, RSSI | L, dBm |

Giá trị thiếu ở các trường cảm biến có thể xuất ô rỗng; một số trường lượng/lưu lượng có nhánh mặc định 0. Khi xử lý thống kê phải đọc ý nghĩa trường và nguồn dữ liệu, tránh tự thay mọi ô rỗng bằng 0.

`export_check` có xử lý đổi thứ tự mốc đầu/cuối trong một số trường hợp, còn luồng xuất CSV không có toàn bộ kiểm tra tương tự. Cần đồng bộ validator để tránh hộp kiểm tra báo một khoảng nhưng truy vấn tải lại xử lý khác. Bộ lọc chuỗi thời gian còn cần thống nhất múi giờ như mục 6.3.

### 15.2. CSV biểu đồ khác CSV lịch sử

CSV trong cửa sổ biểu đồ được tạo tại trình duyệt từ các mẫu đã tải và bộ lọc hiện hành, có thể kèm giá trị tính toán. Nó thuận tiện cho phân tích nhanh, nhưng không thay thế bản xuất toàn bộ dữ liệu theo khoảng từ backend. Khi lưu kết quả thí nghiệm cần ghi rõ loại tệp, thiết bị, thời gian, số mẫu và thao tác reset liên quan.

### 15.3. Sao lưu CSV cục bộ

Worker backend chạy theo chu kỳ khoảng 1.800 giây, tạo lại CSV cho ngày hiện tại theo đồng hồ máy chủ. Tệp có dạng `tuoi_cay_{device_id}_{YYYY-MM-DD}.csv` trong thư mục xuất CSV. Vì tệp ngày hiện tại được ghi lại nhiều lần, đây không phải một bản snapshot bất biến sau lần tạo đầu tiên.

Nếu thư mục Google Drive đồng bộ cục bộ được cấu hình và tồn tại, backend có thể sao chép tệp tới đó. Thành công của thao tác copy mới xác nhận tệp ở thư mục đích trên máy, chưa xác nhận ứng dụng Drive đã tải lên tài khoản đám mây.

### 15.4. API sao lưu chỉ đọc dành cho Google Apps Script

Nhóm API dùng tiền tố **`/drive-backup`**, không phải `/backup`. Chúng được ẩn khỏi OpenAPI bằng cấu hình router (bộ phận nhóm và định tuyến các endpoint); không có trong schema không đồng nghĩa không tồn tại. Request dùng header (trường thông tin đi kèm yêu cầu HTTP) `X-Backup-Token`; khi khóa cấu hình không đạt độ dài tối thiểu, API từ chối phục vụ thay vì mở truy cập.

| Endpoint | Cơ chế chính | Điều kiện cần hiểu |
| :--- | :--- | :--- |
| `/drive-backup/manifest` | Thống kê theo ngày Việt Nam và chốt ID snapshot | Dành cho ngày đã kết thúc theo UTC+7 |
| `/drive-backup/csv` | Trang CSV theo ngày, thiết bị, `after`, `snapshot`, `limit` | Tối đa 2.000 bản ghi/trang, không vượt snapshot |
| `/drive-backup/changes` | Luồng tăng dần theo ID, nhóm lại theo thiết bị/ngày ghi | Mặc định 500, tối đa 1.000 bản ghi/trang; có thể gồm ngày hiện tại và dữ liệu đến muộn |

`manifest/csv` và `changes` phục vụ hai cách lấy dữ liệu liên quan nhưng không đồng nhất. Không áp giới hạn “chỉ ngày đã kết thúc” của manifest cho luồng changes vốn hỗ trợ cập nhật tăng dần.

CSV phân trang có các header kiểm tra như số bản ghi, ID kế tiếp và SHA-256 (hàm băm tạo giá trị kiểm tra 256 bit từ nội dung). Luồng changes trả snapshot (biên dữ liệu đã chốt), cursor kế tiếp (mốc để đọc tiếp), cờ còn trang, nhóm dữ liệu biểu diễn bằng base64 và checksum. Base64 là cách đổi dữ liệu byte thành chuỗi ký tự để truyền thuận tiện, không phải mã hóa bảo mật. ID tăng dần giúp chốt biên đọc trong lúc thiết bị vẫn đang gửi dữ liệu.

### 15.5. Luồng ghi Drive và tính lặp an toàn

```mermaid
flowchart LR
    T["Trigger Apps Script"] --> L["Giữ khóa một tiến trình ghi"]
    L --> R["Đọc trang changes theo cursor và snapshot"]
    R --> V["Giải mã, kiểm tra SHA-256 và ID"]
    V --> W["Gộp tệp theo thiết bị và ngày"]
    W --> D["Loại bản ghi trùng ID"]
    D --> C["Ghi tệp thành công rồi cập nhật cursor"]
    C --> N{"Còn trang?"}
    N -->|"Có"| R
    N -->|"Không"| E["Giải phóng khóa"]
```

Mục tiêu là nếu lỗi xảy ra sau khi ghi tệp nhưng trước khi cập nhật cursor, lần chạy sau đọc lại vẫn không nhân đôi dữ liệu. Đây là tính idempotent, tức lặp lại thao tác mà không tạo thêm kết quả trùng ngoài ý muốn. Script có cơ chế khóa (ngăn hai lượt chạy cùng ghi), đối chiếu ID và kiểm tra checksum cho mục tiêu này; các tình huống mock (kiểm thử bằng đối tượng/dịch vụ giả thay cho dịch vụ thật) đã chạy và giới hạn của bộ test được nêu tại mục 19.

Hàm cài trigger hiện tạo nhịp **15 phút**, không phải chỉ một lần mỗi ngày. `backupNow` và `backupDaily` đều đi vào luồng tăng dần trong mã hiện tại. Nhịp này độc lập với worker CSV khoảng 30 phút trên backend.

Cursor theo ID hỗ trợ bản ghi mới đến muộn nhưng không tự đồng bộ sửa/xóa dòng cũ. Ví dụ chỉnh `rows_json` của telemetry cũ khi reset lượng nước có thể không được phản ánh vào tệp đã sao lưu qua luồng tăng dần. Cần chính sách đối soát lại hoặc giữ lịch sử bất biến nếu dùng dữ liệu cho nghiên cứu.

### 15.6. Đồng bộ Cloudflare

Bridge có thể gửi telemetry/event qua HTTP tới Worker khi được bật. Bản ghi SQL được lưu trước; gửi thành công mới đánh dấu `cf_synced`. Nếu HTTP lỗi, dữ liệu gốc trên SQLite không vì thế bị mất.

Tuy nhiên chưa tìm thấy worker bền vững tự quét toàn bộ bản ghi `cf_synced=false` để gửi bù. Do đó không coi cờ này là cơ chế bảo đảm đồng bộ cuối cùng. Cần theo dõi số bản ghi chưa đồng bộ và có quy trình retry (thử gửi lại sau lỗi)/đối soát rõ ràng.

## 16. Chế độ Demo và trình giả lập STM32

### 16.1. Phân biệt ba môi trường

| Môi trường | Nguồn dữ liệu | Có tác động tới thiết bị thật không? | Dùng để kiểm tra |
| :--- | :--- | :--- | :--- |
| Demo trên web | Dữ liệu giả lập trong giao diện | Theo thiết kế là mô phỏng giao diện | Bố cục, đồ họa, hướng dẫn và tình huống minh họa |
| Giả lập Python qua MQTT | `simulate_stm32.py`, thiết bị có ID riêng | Có lưu lượng thật tới broker/backend nếu được chạy | Topic, ingest (tiếp nhận và đưa dữ liệu vào hệ thống), lưu DB, WebSocket và API |
| Live thiết bị | STM32/4G tại vườn | Có thể gửi lệnh tới thiết bị thật | Hành vi tích hợp và phép thử hiện trường |

Chạy web tại `localhost` chỉ xác định nơi phục vụ frontend. Nếu frontend local chọn API production thì vẫn có thể đọc và gửi yêu cầu tới hệ thống thật. Vì vậy “chạy local” không đồng nghĩa mọi thành phần đã được cách ly.

### 16.2. Tách ID của giả lập

Trình giả lập hiện mặc định dùng `SIMULATOR_DEVICE_ID=sim_stm32_local_01`, không lấy `DEFAULT_DEVICE_ID` của thiết bị thật. CLI (Command-Line Interface, cách truyền tùy chọn khi chạy chương trình bằng dòng lệnh) và biến môi trường (giá trị cấu hình được cung cấp cho tiến trình từ môi trường chạy) đều được kiểm tra. ID phải có tiền tố `sim_`, chỉ dùng ký tự được cho phép, không chứa dấu `/`, wildcard MQTT (ký tự đại diện như `+` hoặc `#`) hoặc ID vật lý không đúng mẫu.

Topic telemetry/event/status và MQTT client ID đều sử dụng danh tính giả lập này. Client ID có hậu tố riêng giúp giảm xung đột kết nối. Năm test ngoại tuyến xác nhận quy tắc chọn ID và từ chối đầu vào không hợp lệ trước khi tạo client.

Đổi ID giúp tránh nhập chung dữ liệu với trạm thật. Nó không ngăn giả lập tạo dữ liệu trong DB production nếu vẫn kết nối broker/backend production. Khi cần thử hoàn toàn độc lập, phải tách cả broker/topic ACL, DB và địa chỉ API. Lần cập nhật báo cáo không chạy giả lập và không publish MQTT.

## 17. Tab hướng dẫn và nguồn gốc hình minh họa

### 17.1. Nội dung và cách sử dụng

Tab Hướng dẫn trong mã hiện tại gồm 11 chương, 28 mục thuật ngữ và 15 ảnh giao diện có chú thích. Khách có thể truy cập mà không cần quyền điều khiển. Nội dung được tải theo thành phần khi cần, giúp tách phần hướng dẫn khỏi luồng điều khiển chính.

Người dùng có thể tìm bằng tiếng Việt không dấu hoặc từ khóa tiếng Anh, mở chương liên quan và phóng to ảnh. Nội dung chú thích có lựa chọn ngôn ngữ, nhưng chữ nằm sẵn trong ảnh chụp vẫn theo ngôn ngữ của ảnh gốc, hiện chủ yếu là tiếng Việt.

Hướng dẫn được tổ chức theo công việc: nhận diện nguồn dữ liệu, quan sát sơ đồ, thao tác thủ công, hiểu AUTO, chỉnh thông số, đọc nhật ký, xuất dữ liệu và xử lý tình huống. Các điểm đánh dấu trên ảnh chỉ phục vụ giải thích, không gửi lệnh thiết bị.

### 17.2. Nguồn ảnh và khả năng đối chiếu

Ảnh WebP dùng trong báo cáo và tab hướng dẫn được cắt từ bộ PNG chụp web của dự án tại [docs/report_images](./report_images). Tệp [provenance.json](../web-hmi/src/assets/guide/provenance.json) ghi tên ảnh nguồn, SHA-256 và tọa độ cắt của từng ảnh. Đây là căn cứ truy về ảnh gốc khi cần cập nhật hoặc kiểm tra.

Chú thích số trong tab là lớp HTML đặt trên ảnh; bản Markdown này dùng chú thích dưới hình để giải thích. Cần cập nhật cả ảnh lẫn vị trí chú thích nếu bố cục web thay đổi, tránh giữ mũi chỉ hoặc lời hướng dẫn không còn đúng vị trí.

Ảnh được chọn/cắt để tập trung vào chức năng; không đưa danh sách tài khoản hay giá trị khóa vào minh họa. Các số trong ảnh không được dùng làm kết quả thực nghiệm nếu thiếu dữ liệu gốc, thời gian và điều kiện đo.

## 18. Triển khai, giám sát và khôi phục

### 18.1. Build và phục vụ web

Frontend được typecheck bằng TypeScript rồi build thành tài nguyên static. Các asset là tệp tài nguyên như JavaScript, CSS và hình ảnh. Trong cấu trúc dự án, lệnh `build:vps` chuẩn bị gói phục vụ cùng backend; FastAPI mount (gắn đường dẫn phục vụ) thư mục `/assets` và trả `index.html` ở gốc khi tài nguyên đã được đặt đúng chỗ.

Trong mô hình triển khai Windows VPS của dự án, ứng dụng dùng thư mục static dưới `C:\backend\static`; backend được quản lý bằng Scheduled Task (tác vụ do bộ lập lịch Windows quản lý) có tên `TomatoBackend`. Đây là cấu trúc vận hành cần đối chiếu lại trên máy chủ trước mỗi lần bảo trì, không phải kết quả kiểm tra tiến trình VPS mới trong lần sửa tài liệu này.

Đối với thay đổi chỉ có static, cần đưa asset mới lên trước rồi thay `index.html`, giữ khả năng quay lại bản trước. Thay backend, dependency hoặc schema có thể cần khởi động lại dịch vụ và quy trình phục hồi khác. Không dùng kết luận “không cần restart cho static” để áp dụng cho mọi loại thay đổi.

### 18.2. Các lớp cần kiểm tra sau triển khai

| Lớp | Bằng chứng nên kiểm tra | Điều không được suy diễn |
| :--- | :--- | :--- |
| Gói frontend | Typecheck/build, hash tệp, HTML trỏ đúng asset | Build thành công chưa chứng minh giao diện trực quan đúng |
| HTTP | Trang chính và asset trả đúng mã, không lỗi tải | HTTP 200 chưa chứng minh dữ liệu đúng |
| Backend | Health, API cần thiết, log tiến trình | Health chưa chứng minh mọi dependency khỏe |
| MQTT | Kết nối broker, subscription và nhận gói đúng ID | Broker connected chưa chứng minh STM32 online |
| Dữ liệu | Telemetry mới vào DB và lên màn hình | Giá trị số hợp lệ chưa chứng minh phép đo chính xác |
| Điều khiển | ACK/event/telemetry và quan sát đầu ra | Publish thành công chưa chứng minh thực thi |
| Sao lưu | Tệp có thể đọc, checksum/ID, thử khôi phục | Có tên tệp chưa chứng minh bản sao đầy đủ |

`/health` hiện trả nhãn `database=connected` từ logic endpoint, không thực hiện một phép truy vấn kiểm tra DB mới đầy đủ cho mỗi request. Các trường MQTT, số client WebSocket và cờ cấu hình hữu ích để chẩn đoán, nhưng cần đọc đúng phạm vi.

### 18.3. Bộ dữ liệu tối thiểu để khôi phục

Cần giữ bản sao SQLite nhất quán, `water_offsets.json`, cấu hình triển khai, phiên bản mã/gói static, các tệp CSV quan trọng và thông tin quản lý tiến trình. Bí mật truy cập phải nằm trong nơi riêng do chủ hệ thống kiểm soát, không gộp vào repository hoặc tài liệu công khai.

Với SQLite đang mở, nên sử dụng cơ chế backup phù hợp thay vì sao chép mù tệp đang ghi. Sau khôi phục cần kiểm tra số dòng, ID cuối, mốc thời gian, offset và cấu hình. Nếu chỉ thử phục hồi ngoại tuyến thì chỉ được kết luận gói dữ liệu có thể mở và API hoạt động trong môi trường đó; kết nối broker, tunnel (đường hầm mạng chuyển tiếp kết nối tới dịch vụ), thiết bị và khởi động lại VPS vẫn là các phép thử riêng.

### 18.4. Chẩn đoán theo triệu chứng

| Triệu chứng | Thứ tự kiểm tra đề nghị |
| :--- | :--- |
| Trang trắng | HTML, asset, lỗi console (bảng thông báo/lỗi của trình duyệt), phiên bản cache (bản tài nguyên được lưu đệm), cấu hình đường dẫn build |
| WebSocket online nhưng số liệu cũ | ID đang chọn, tuổi telemetry, MQTT backend, gói thiết bị và DB |
| Có số liệu nhưng điều khiển bị 401/403 | Token, người dùng hiện tại, vai trò trong DB, quyền endpoint |
| Gửi lệnh thành công nhưng van không đổi | Phân biệt publish/ACK, topic `command`, kết nối thiết bị, firmware và nguồn đầu ra |
| Lượng nước giảm đột ngột | Event reset, `raw_daily_l`, offset, reset firmware, mốc đổi ngày |
| CSV thiếu một phần ngày | Múi giờ, mốc đầu/cuối, dữ liệu đến muộn, snapshot và bộ lọc |
| Vùng MQTT thô rỗng | Kiểm tra endpoint có tồn tại; không chỉ kiểm tra thiết bị có phát gói |
| Drive chậm cập nhật | Trigger, lock, HTTP, cursor, checksum, quota và tệp đích |

## 19. Kết quả kiểm tra và kế hoạch nghiệm thu

### 19.1. Phạm vi kiểm tra ngày 16/11/2026

Các phép kiểm tra dưới đây được thực hiện khi đối chiếu báo cáo. Kiểm thử Python dùng môi trường kiểm thử và dữ liệu tạm/mock theo bộ test; không gửi lệnh điều khiển ngoài vườn. Kiểm tra public OpenAPI là đọc schema, không đăng nhập hoặc thay đổi hệ thống.

| Phép kiểm tra | Kết quả quan sát | Kết luận được phép |
| :--- | :--- | :--- |
| `npm run typecheck` tại `web-hmi` | Thành công | Mã TypeScript hiện tại vượt kiểm tra kiểu |
| `python -X utf8 -m unittest test_drive_backup test_backup_freshness test_simulate_stm32 test_mqtt_message_logs -v` tại `backend` bằng Python của venv | 14 mục: 12 đạt, 1 failure, 1 lỗi nạp module | Bộ kiểm thử kết hợp **chưa đạt toàn bộ** |
| Nhóm `test_drive_backup` | 7 test đạt | Các tình huống mock về xác thực, ngày VN, snapshot, phân trang, checksum, cursor và CSV đã kiểm tra đạt |
| Nhóm `test_simulate_stm32` | 5 test đạt | Quy tắc ID riêng của giả lập được kiểm tra ngoại tuyến |
| `node google-apps-script/test-incremental.mjs` | 7 nhóm đầu báo đạt, sau đó dừng ở assertion (điều kiện kiểm tra kết quả) tên thư mục | Bộ mock Apps Script **chưa đạt toàn bộ** |
| Đọc `/openapi.json` của web công khai | Nhận schema có 25 path; không có route MQTT thô nêu trên | Xác nhận bề mặt schema công khai tại lúc đọc, không xác nhận hành vi tất cả API |

Không có kết quả kiểm tra trình duyệt trực quan mới, phép thử phần cứng, kiểm tra mất mạng thực, đo độ trễ đầu cuối hoặc xác nhận đồng bộ lên tài khoản Drive trong lần cập nhật tài liệu này.

### 19.2. Ba vấn đề được bộ kiểm tra chỉ ra

Trong phần kết quả dưới đây, fixture là tập dữ liệu, đối tượng và điều kiện chuẩn bị cho một phép kiểm thử; assertion là điều kiện mà test dùng để xác nhận kết quả có đúng kỳ vọng hay không. Import là bước nạp một module hoặc thành phần mã để chương trình sử dụng.

**Test tạo sao lưu ngày hiện tại:** `test_backup_freshness` kỳ vọng HTTP 200 (yêu cầu được xử lý thành công) nhưng nhận 401 (chưa có xác thực hợp lệ) khi gọi `POST /backups/generate_today` mà không cấp phiên xác thực phù hợp. Endpoint hiện yêu cầu User/Admin. Kết quả này cho thấy fixture kiểm thử chưa theo hợp đồng quyền hiện tại; chưa đủ để kết luận nghiệp vụ tạo CSV hỏng khi người dùng được cấp quyền.

**Test MQTT thô:** `test_mqtt_message_logs` không import được `MqttMessageLog` từ `db`, nên dừng ở bước nạp module và chưa chạy các assertion nghiệp vụ. Cùng với việc thiếu route trong backend và public OpenAPI, đây là bằng chứng có khoảng trống tích hợp cần xử lý.

**Test Apps Script:** bảy nhóm đầu kiểm tra tăng dần/không có thay đổi, đổi ngày và dữ liệu muộn, chạy lại sau lỗi, tiếp tục trang, checksum/BOM, retry/khóa/cursor và gộp dữ liệu cũ đã in kết quả đạt. Sau đó assertion về tên thư mục thiết bị thất bại vì kỳ vọng `Trạm tưới 01` khác tên ánh xạ hiện tại `Hệ thống tưới tự động ( Vườn )`. Cần xác định tên chuẩn và cập nhật fixture hoặc logic tương ứng; chưa thể tuyên bố cả bộ test hoặc luồng Drive thật đã thành công.

### 19.3. Ma trận nghiệm thu đầu cuối cần thực hiện

| Mã | Tình huống | Dữ liệu/bằng chứng cần thu | Trạng thái trong báo cáo |
| :--- | :--- | :--- | :--- |
| AT01 | Khách mở Tổng quan và Hướng dẫn | Ảnh giao diện, kết quả API, xác nhận không có thao tác điều khiển | Cần nghiệm thu trực quan |
| AT02 | User gửi lệnh, Guest bị từ chối | Request/response, vai trò DB, log lệnh | Chưa thử đầu cuối trong lần này |
| AT03 | User sửa cấu hình bị chặn, Admin được phép | Mã phản hồi, DB config, publish và ACK áp dụng | Chưa thử đầu cuối trong lần này |
| AT04 | Telemetry từ một ID đi tới đúng màn hình | Payload gốc, ID DB, timestamp và ảnh UI | Chưa thử chuỗi thật trong lần này |
| AT05 | Đóng WebSocket rồi khôi phục | Thời điểm ngắt/nối, REST phục hồi, phần dữ liệu bị lỡ | Chưa đo |
| AT06 | Yêu cầu bơm khi bồn cạn/van đóng | HTTP 400 trong trường hợp guard có dữ liệu, trạng thái đầu ra | Mới xác định đường xử lý từ mã |
| AT07 | Không có hoặc có telemetry quá cũ | Quyết định backend, trạng thái thiết bị và yêu cầu chính sách | Đã nhận diện thiếu guard; cần hoàn thiện |
| AT08 | Mất MQTT khi gửi lệnh | `queued_offline`, có/không gửi lại và thông báo UI | Chưa chứng minh có cơ chế retry |
| AT09 | Lưu cấu hình rồi thiết bị nối lại | Version/hash hai đầu, retained và ACK | Cần bổ sung phản hồi áp dụng |
| AT10 | RTC và lịch A qua biên ngày | Epoch, giờ UTC+7, event và đầu ra | Chưa thử phần cứng trong lần này |
| AT11 | Reset nước theo hàng và toàn bộ | Lượng thô, offset, event, bản xuất trước/sau, phản hồi firmware | Cần kiểm tra tương tác hai đầu |
| AT12 | Xuất CSV có dữ liệu thiếu và dấu nháy | 27 cột, BOM, CRLF, số dòng, mở bảng tính | Một số tình huống đã đạt ở test ngoại tuyến |
| AT13 | Sao lưu Drive bị lỗi giữa trang rồi chạy lại | Cursor, ID duy nhất, checksum và tệp Drive thật | Có mock một phần; chưa kiểm tra Drive thật |
| AT14 | Khôi phục DB và offset | Số dòng, latest, cấu hình, lượng hiển thị trước/sau | Chưa thực hiện trong lần này |
| AT15 | Cảm biến đất về 0 khi đóng cắt tải | ADC thô, nguồn, thời điểm bơm/van, log firmware | Cần phép thử điện/phần cứng riêng |

### 19.4. Cách ghi nhận một phép thử có giá trị

Mỗi phép thử nên ghi phiên bản frontend/backend/firmware, thiết bị và cổng sử dụng, điều kiện đầu, dữ liệu đầu vào, mốc thời gian, kết quả mong đợi, kết quả quan sát và tệp bằng chứng. Với thử nghiệm điều khiển, cần ghi rõ người phụ trách, giới hạn thời gian chạy và cách dừng tại chỗ theo quy trình đã thống nhất.

Không dùng ảnh Demo để thay cho log thử Live; không dùng mock HTTP để thay cho kiểm tra tài khoản Drive; không dùng lượng nước báo về để kết luận cảm biến lưu lượng đã được hiệu chuẩn. Các lớp bằng chứng có thể bổ trợ nhau nhưng phải được gọi đúng tên.

## 20. Giới hạn hiện tại và hướng hoàn thiện

### 20.1. Các hạng mục ưu tiên

| Ưu tiên | Vấn đề hiện có | Hướng hoàn thiện và tiêu chí kiểm tra |
| :--- | :--- | :--- |
| P1 | Guard lệnh phụ thuộc telemetry có sẵn và chưa kiểm tra độ mới | Định nghĩa dữ liệu tối thiểu/tuổi tối đa, từ chối an toàn theo chính sách và kiểm tra lỗi cảm biến |
| P1 | Chưa có ACK gắn `command_id`; `executed_at` đang phản ánh publish | Tách requested/published/acknowledged/applied/failed, chống lệnh lặp và đặt timeout |
| P1 | `queued_offline` chưa có worker gửi lại đã xác định | Chọn chính sách hết hạn/hủy/gửi lại theo từng action; tránh phát lại lệnh nguy hiểm sau thời gian dài |
| P1 | Cấu hình lưu trước publish và chưa có phản hồi phiên bản | Dùng version/hash, trạng thái pending/applied/rejected và đối soát sau reconnect |
| P1 | Bí mật/giá trị mặc định còn trong một số đường khởi tạo | Tách khỏi mã, quản lý ở nơi riêng, kiểm tra triển khai và thay khóa theo quy trình |
| P2 | API đọc và WS công khai, chưa cách ly dữ liệu theo thiết bị | Quyết định phạm vi công khai, xác thực server và kiểm thử ACL |
| P2 | Frontend/test MQTT thô lệch backend | Khôi phục đầy đủ model, route, migration, lưu/đọc và kiểm thử hoặc điều chỉnh UI theo phạm vi thực tế |
| P2 | Chuỗi timestamp và cách lọc ngày chưa thống nhất | Chuẩn hóa UTC, validator chung, thử biên UTC+7 và dữ liệu đến muộn |
| P2 | Offset/reset sửa dòng đã sao lưu | Giữ dữ liệu gốc bất biến hoặc thêm revision/đối soát sửa đổi, ghi đủ event reset |
| P2 | Chưa có cơ chế gửi bù Cloudflare bền vững | Outbox (nơi lưu bền vững các bản tin chờ gửi) hoặc worker retry có giới hạn, quan sát backlog (số bản ghi còn chờ xử lý) và kiểm tra lặp an toàn |
| P2 | Bộ test sao lưu/Apps Script chưa đạt toàn bộ | Cập nhật fixture quyền và tên thiết bị, chạy lại toàn bộ trước tuyên bố đạt |
| P3 | Trục biểu đồ theo số mẫu và bộ lọc dùng tập đã tải | Dùng timestamp thực, báo rõ khoảng dữ liệu/số mẫu, tải lịch sử theo khoảng khi cần |
| P3 | Lịch sử tăng không giới hạn, migration tối thiểu | Định nghĩa retention (thời hạn và chính sách lưu giữ dữ liệu), đo dung lượng/truy vấn, bổ sung migration và diễn tập khôi phục |

P1/P2/P3 là thứ tự đề xuất cho kế hoạch phát triển, không phải phân loại sự cố đã được đo mức nghiêm trọng. Việc triển khai cần theo phạm vi được giao và có phép thử tương ứng.

### 20.2. Phạm vi kết luận kỹ thuật

Mã nguồn hiện thể hiện được kiến trúc React HMI – FastAPI – SQLite – MQTT, bốn tab chức năng, luồng tiếp nhận telemetry và các cơ chế xuất/sao lưu dữ liệu. Báo cáo đã đối chiếu các đường xử lý quan trọng để giải thích cách dùng và ý nghĩa kết quả.

Những khẳng định về độ an toàn hoàn chỉnh, hoạt động liên tục, cấu hình luôn đồng bộ, lệnh chắc chắn thực thi hoặc hiệu quả canh tác cần thêm bằng chứng. Các khoảng trống về ACK, dữ liệu cũ, quyền truy cập, MQTT thô và bộ test được giữ rõ trong tài liệu để người vận hành và người phát triển có cùng căn cứ đánh giá.

## 21. Giải thích thuật ngữ

| Thuật ngữ | Giải thích trong ngữ cảnh hệ thống |
| :--- | :--- |
| HMI | Human–Machine Interface: giao diện người–máy để quan sát và yêu cầu thao tác |
| Frontend | Phần chạy trong trình duyệt: tab, sơ đồ, biểu đồ, biểu mẫu và hướng dẫn |
| Backend | Phần máy chủ xử lý API, DB, MQTT và tác vụ nền |
| VPS | Máy chủ ảo dùng để chạy dịch vụ backend và phục vụ web |
| API/REST | Cổng trao đổi dữ liệu qua HTTP; mỗi endpoint có hợp đồng request, response và quyền riêng |
| WebSocket/WSS | Kết nối hai chiều giữ mở để đẩy dữ liệu; WSS là kết nối có TLS |
| MQTT | Giao thức publish/subscribe thường dùng cho thiết bị IoT |
| Broker | Máy chủ MQTT định tuyến bản tin giữa client theo topic |
| Topic | Đường dẫn phân loại bản tin, ví dụ `iot/devices/{device_id}/data` |
| Payload | Phần nội dung của bản tin, thường là JSON trong dự án |
| Telemetry | Dữ liệu thiết bị gửi lên: cảm biến, trạng thái và bộ đếm |
| QoS 1 | Cơ chế giao nhận MQTT ít nhất một lần; tầng ứng dụng vẫn có thể nhận trùng |
| Retained | Broker giữ bản tin mới nhất trên topic để cấp lại cho client subscribe |
| TLS/MQTTS | Bảo vệ kênh truyền; MQTTS là MQTT chạy qua TLS |
| ACK | Phản hồi xác nhận; phải nói rõ xác nhận giao thức hay xác nhận thiết bị thực thi |
| JWT | Token có chữ ký dùng trong xác thực; không thay thế kiểm tra quyền phía server |
| RBAC/ACL | Kiểm soát theo vai trò/danh sách quyền; áp dụng ở API hoặc topic MQTT |
| ADC | Bộ chuyển đổi tương tự–số; số đếm ADC cần hiệu chuẩn mới suy ra chỉ số độ ẩm |
| RH | Độ ẩm tương đối của không khí, đơn vị % |
| VPD | Độ thiếu hụt áp suất hơi nước, đơn vị kPa; chỉ số suy ra từ nhiệt độ và RH |
| RTC | Đồng hồ thời gian thực của thiết bị, liên quan lịch tưới và timestamp |
| RSSI | Chỉ thị mức tín hiệu nhận; trong dữ liệu dự án có biểu diễn dBm |
| Hysteresis/vùng trễ | Dùng ngưỡng bắt đầu và ngưỡng dừng khác nhau để giảm đóng cắt do dao động |
| Soak/thời gian thấm | Khoảng chờ để nước phân bố và đất ổn định trước khi đánh giá tiếp |
| L/phút và L/giờ | Hai đơn vị lưu lượng; 1 L/phút = 60 L/giờ |
| Thể tích tích lũy | Tổng lượng nước từ một mốc xác định; khác với lưu lượng tại một thời điểm |
| Offset | Giá trị bù/trừ để đổi mốc hiển thị mà vẫn có thể giữ bộ đếm thô |
| CSV/BOM | Tệp bảng dạng văn bản và dấu nhận diện mã hóa; BOM UTF-8 hỗ trợ đọc tiếng Việt ở một số phần mềm |
| Snapshot | Biên dữ liệu được chốt khi đọc nhiều trang, ví dụ ID tối đa tại lúc bắt đầu |
| Cursor | Mốc đã xử lý để lần sau đọc tiếp; không đồng nghĩa mọi sửa đổi cũ đều đã được đồng bộ |
| SHA-256/checksum | Giá trị kiểm tra nội dung byte; giúp phát hiện sai khác tệp trong luồng sao lưu |
| Idempotent/lặp an toàn | Thực hiện lại cùng thao tác không làm nhân đôi kết quả ngoài ý muốn |
| Outbox | Cách lưu bền vững việc cần gửi để có thể retry và theo dõi kết quả |
| Migration | Quản lý thay đổi schema dữ liệu giữa các phiên bản phần mềm |
| Live/Demo | Dữ liệu kết nối hệ thống so với dữ liệu mô phỏng giao diện; luôn kiểm tra nhãn trước thao tác |

Các thuật ngữ được giải thích theo cách chúng được sử dụng trong dự án. Khi lập báo cáo thí nghiệm, cần bổ sung nguồn khoa học và phương pháp đo riêng cho các kết luận về cây trồng, cảm biến hoặc hiệu quả tưới.
