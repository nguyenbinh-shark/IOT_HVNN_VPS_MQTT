# -*- coding: utf-8 -*-
"""
Script tạo tài liệu PDF tóm tắt hệ thống tưới thông minh dành cho học sinh Nông nghiệp.
Bao gồm:
- Sơ đồ khối tổng quan (Cấp 0) trực quan, màu sắc sinh động, dễ nhìn trên điện thoại.
- Các sơ đồ phân hệ chi tiết (Cấp 1):
  + Phân hệ 1: Cảm biến & Vi điều khiển STM32.
  + Phân hệ 2: Module Rơ-le & Mạng lưới Thủy lực 3 hàng.
  + Phân hệ 3: Phân phối Nguồn điện & Kênh truyền thông 4G lên Đám mây.
- Chu trình tưới 5 bước, an toàn nông trại, checklist bàn giao, so sánh hiệu quả canh tác.
Tổng cộng: 8 trang chuẩn tỷ lệ 9:16 (108mm x 192mm) tối ưu cho màn hình điện thoại.
"""
import subprocess
import os

html_content = """<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>Hệ Thống Tưới Cây Tự Động Thông Minh - Sơ Đồ & Cẩm Nang Nông Nghiệp</title>
<style>
  @page {
    size: 108mm 192mm; /* Khổ màn hình điện thoại tỷ lệ 9:16 */
    margin: 5mm 5.5mm 5.5mm 5.5mm;
  }
  
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    color: #1a2e1d;
    background-color: #ffffff;
    margin: 0;
    padding: 0;
    font-size: 8.9pt;
    line-height: 1.42;
  }

  .page {
    width: 100%;
    min-height: 179mm;
    page-break-after: always;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 1.5mm 0.5mm;
    position: relative;
  }

  .page:last-child {
    page-break-after: avoid;
  }

  /* Header thanh trên */
  .top-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1.5px solid #2e7d32;
    padding-bottom: 3.5px;
    margin-bottom: 7px;
  }

  .top-tag {
    background: #e8f5e9;
    color: #1b5e20;
    font-size: 7.2pt;
    font-weight: 700;
    padding: 2px 6.5px;
    border-radius: 12px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    border: 0.5px solid #a5d6a7;
  }

  .top-project {
    font-size: 7.2pt;
    color: #4b6b50;
    font-weight: 600;
  }

  /* Footer số trang */
  .footer-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-top: 1px solid #e0e0e0;
    padding-top: 3.5px;
    margin-top: 6px;
    font-size: 6.8pt;
    color: #718774;
  }

  /* Tiêu đề & typography */
  h1 {
    font-size: 13pt;
    line-height: 1.25;
    color: #1b5e20;
    margin: 3px 0 6px 0;
    font-weight: 800;
  }

  h2 {
    font-size: 10.5pt;
    line-height: 1.3;
    color: #2e7d32;
    margin: 1px 0 5px 0;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 4px;
  }

  h3 {
    font-size: 8.9pt;
    color: #1b5e20;
    margin: 4px 0 2px 0;
    font-weight: 700;
  }

  p {
    margin: 0 0 5px 0;
    text-align: justify;
  }

  /* Thẻ nội dung (Cards) */
  .card {
    background: #fbfdfb;
    border: 1px solid #d8ebd9;
    border-radius: 6px;
    padding: 5.5px 7.5px;
    margin-bottom: 5.5px;
    box-shadow: 0 1px 2px rgba(0,0,0,0.03);
  }

  .card-highlight {
    background: #e8f5e9;
    border-left: 3.5px solid #2e7d32;
    border-color: #c8e6c9 #c8e6c9 #c8e6c9 #2e7d32;
  }

  .card-blue {
    background: #f0f7fc;
    border: 1px solid #c9e2f5;
    border-left: 3.5px solid #0288d1;
  }

  .card-amber {
    background: #fffcf5;
    border: 1px solid #fce8b2;
    border-left: 3.5px solid #f57c00;
  }

  .card-purple {
    background: #f8f5fc;
    border: 1px solid #e1d8f2;
    border-left: 3.5px solid #673ab7;
  }

  /* Sơ đồ khối trực quan (Visual Block Diagram CSS) */
  .diagram-container {
    background: #f7faf7;
    border: 1px solid #c8e6c9;
    border-radius: 7px;
    padding: 7px 6px;
    margin: 5px 0 7px 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3.5px;
  }

  .diag-block {
    width: 100%;
    border-radius: 5px;
    padding: 5px 7px;
    font-size: 8pt;
    box-shadow: 0 1px 2px rgba(0,0,0,0.04);
    border: 1px solid;
  }

  .diag-title {
    font-weight: 800;
    font-size: 8.3pt;
    margin-bottom: 2px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .diag-sub {
    font-size: 7.2pt;
    line-height: 1.25;
  }

  /* Màu khối sơ đồ */
  .block-green {
    background: #e8f5e9;
    border-color: #81c784;
    color: #1b5e20;
  }
  .block-blue {
    background: #e1f5fe;
    border-color: #4fc3f7;
    color: #01579b;
  }
  .block-purple {
    background: #ede7f6;
    border-color: #b39ddb;
    color: #4a148c;
  }
  .block-orange {
    background: #fff3e0;
    border-color: #ffb74d;
    color: #e65100;
  }
  .block-dark {
    background: #eceff1;
    border-color: #b0bec5;
    color: #263238;
  }

  .diag-arrow {
    font-size: 8pt;
    color: #2e7d32;
    font-weight: 700;
    line-height: 1;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 1px 0;
  }
  .diag-arrow span {
    font-size: 6.8pt;
    background: #ffffff;
    border: 0.5px solid #a5d6a7;
    padding: 1px 5px;
    border-radius: 8px;
    color: #2e7d32;
  }

  .diag-split {
    display: flex;
    gap: 5px;
    width: 100%;
  }
  .diag-split .diag-block {
    flex: 1;
  }

  /* Bảng biểu */
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 7.4pt;
    margin: 4px 0 5px 0;
  }

  th {
    background: #2e7d32;
    color: white;
    padding: 4px 5px;
    text-align: left;
    font-weight: 700;
  }

  td {
    padding: 3.5px 5px;
    border-bottom: 1px solid #e0e0e0;
    vertical-align: top;
  }

  tr:nth-child(even) td {
    background: #f9fbf9;
  }

  /* Bước quy trình */
  .step-flow {
    display: flex;
    flex-direction: column;
    gap: 3.5px;
    margin: 5px 0;
  }

  .step-item {
    display: flex;
    align-items: center;
    background: #ffffff;
    border: 1px solid #c8e6c9;
    border-radius: 5px;
    padding: 4px 7px;
    gap: 7px;
  }

  .step-num {
    background: #2e7d32;
    color: white;
    font-size: 7.5pt;
    font-weight: 800;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .step-content {
    flex: 1;
  }
  .step-title {
    font-weight: 700;
    color: #1b5e20;
    font-size: 8.4pt;
  }
  .step-desc {
    font-size: 7.4pt;
    color: #49634d;
    line-height: 1.22;
  }

  .step-arrow {
    text-align: center;
    color: #81c784;
    font-size: 8pt;
    line-height: 1;
    margin: -2px 0;
  }

  ul {
    margin: 2px 0 5px 0;
    padding-left: 14px;
  }
  li {
    margin-bottom: 2.5px;
  }

  .banner-icon {
    font-size: 18pt;
    line-height: 1;
    margin-bottom: 3px;
  }
</style>
</head>
<body>

  <!-- ==================== TRANG 1: BÌA & MỤC TIÊU ==================== -->
  <div class="page">
    <div>
      <div class="top-bar">
        <span class="top-tag">Cẩm Nang Nông Nghiệp 4.0</span>
        <span class="top-project">Hệ Thống 3 Hàng × 4 Chậu</span>
      </div>

      <div style="text-align: center; margin: 8px 0 12px 0;">
        <div class="banner-icon">🌱💧📡</div>
        <h1>HỆ THỐNG TƯỚI CÂY TỰ ĐỘNG THÔNG MINH</h1>
        <p style="font-size: 8.3pt; color: #38663c; font-weight: 600; text-align: center; margin-top: -3px;">
          Tài liệu sơ đồ khối & nguyên lý vận hành dành cho học sinh, sinh viên Nông nghiệp
        </p>
      </div>

      <div class="card card-highlight">
        <h2 style="font-size: 9.8pt; margin-top: 0;">🎯 Mục Tiêu: Nông Nghiệp Chính Xác</h2>
        <p>Hệ thống tự động hóa quá trình cấp ẩm cho cây trồng theo nguyên tắc <strong>3 ĐÚNG</strong>:</p>
        <ul style="margin-bottom: 0;">
          <li><strong>Đúng lúc:</strong> Chỉ tưới khi độ ẩm đất tụt xuống dưới ngưỡng sinh lý cây cần.</li>
          <li><strong>Đúng lượng:</strong> Khống chế thời gian mở van chuẩn xác, chống úng rễ.</li>
          <li><strong>Đúng vị trí:</strong> Hàng nào thiếu ẩm thì chỉ mở van cấp nước riêng hàng đó.</li>
        </ul>
      </div>

      <div class="card">
        <h3>🌿 Mô hình thực nghiệm tại vườn</h3>
        <p>Gồm <strong>3 hàng luống (Hàng A, B, C)</strong>, mỗi hàng bố trí <strong>4 chậu</strong> cây ăn quả ngắn ngày (cà chua, dưa lưới). Trạng thái ẩm của từng hàng được đo lường liên tục và đồng bộ lên nhật ký điện tử.</p>
      </div>

      <div class="card card-amber">
        <strong>💡 Ý nghĩa đối với người làm nông:</strong>
        <p style="font-size: 7.8pt; margin: 2px 0 0 0;">
          Giải phóng công sức tưới thủ công, tiết kiệm nước tối ưu và tạo kho dữ liệu số chuẩn xác phục vụ nghiên cứu khoa học và nhật ký canh tác.
        </p>
      </div>
    </div>

    <div class="footer-bar">
      <span>Dự án Tưới Thông Minh IoT</span>
      <span>Trang 1 / 8</span>
    </div>
  </div>

  <!-- ==================== TRANG 2: SƠ ĐỒ KHỐI TỔNG QUAN (CẤP 0) ==================== -->
  <div class="page">
    <div>
      <div class="top-bar">
        <span class="top-tag">Sơ Đồ Hệ Thống</span>
        <span class="top-project">Tổng Quan Cấp 0</span>
      </div>

      <h2>🗺️ Sơ Đồ Khối Tổng Quan Của Hệ Thống</h2>
      <p style="font-size: 7.9pt; color: #49634d; margin-bottom: 5px;">
        Bức tranh toàn cảnh thể hiện sự liên kết giữa môi trường đồng ruộng, tủ điều khiển và thiết bị người dùng:
      </p>

      <div class="diagram-container">
        <!-- Khối Cảm biến -->
        <div class="diag-block block-green">
          <div class="diag-title">
            <span>🌱 KHỐI CẢM BIẾN NGOÀI VƯỜN</span>
            <span style="font-size: 7pt; font-weight: normal;">[ĐẦU VÀO]</span>
          </div>
          <div class="diag-sub">4 Cảm biến độ ẩm đất (vùng rễ) + 1 Cảm biến AHT30 (nhiệt ẩm tán lá)</div>
        </div>

        <div class="diag-arrow">▼ <span>1. Gửi tín hiệu điện áp & dữ liệu số</span></div>

        <!-- Khối Tủ điện trung tâm -->
        <div class="diag-block block-purple">
          <div class="diag-title">
            <span>🧠 TỦ ĐIỀU KHIỂN TRUNG TÂM (STM32)</span>
            <span style="font-size: 7pt; font-weight: normal;">[BỘ NÃO]</span>
          </div>
          <div class="diag-sub">So sánh ngưỡng ẩm sinh lý • Đếm thời gian tưới • Đồng hồ RTC giữ giờ</div>
        </div>

        <div class="diag-arrow">▼ <span>2. Xuất lệnh kích Rơ-le & Bắn dữ liệu 4G</span></div>

        <!-- Nhánh đôi: Thủy lực & Đám mây -->
        <div class="diag-split">
          <div class="diag-block block-blue">
            <div class="diag-title">
              <span>💧 THỦY LỰC</span>
              <span style="font-size: 6.8pt;">[CHẤP HÀNH]</span>
            </div>
            <div class="diag-sub">Bơm 12V + 3 Van điện từ cấp nước cho 12 chậu cây</div>
          </div>

          <div class="diag-block block-dark">
            <div class="diag-title">
              <span>☁️ MÁY CHỦ CLOUD</span>
              <span style="font-size: 6.8pt;">[LƯU TRỮ]</span>
            </div>
            <div class="diag-sub">Module SIM 4G gửi dữ liệu lên Web & Google Drive</div>
          </div>
        </div>

        <div class="diag-arrow">▼ <span>3. Truy cập từ xa qua Internet</span></div>

        <!-- Khối người dùng -->
        <div class="diag-block block-orange">
          <div class="diag-title">
            <span>📱 BẢNG ĐIỀU KHIỂN ĐIỆN THOẠI / LAPTOP</span>
            <span style="font-size: 7pt; font-weight: normal;">[NGƯỜI DÙNG]</span>
          </div>
          <div class="diag-sub">Xem trực tiếp độ ẩm 12 chậu • Bấm tưới thủ công từ xa • Tải báo cáo Excel</div>
        </div>
      </div>

      <div class="card card-highlight">
        <strong style="font-size: 8pt; color: #1b5e20;">Hai vòng lặp vận hành khép kín:</strong>
        <p style="font-size: 7.5pt; margin: 1px 0 0 0;">
          <strong>• Vòng lặp tại vườn:</strong> Cảm biến ➔ Tủ điện phân tích ➔ Bơm & Van tưới bù nước.<br>
          <strong>• Vòng lặp từ xa:</strong> SIM 4G ➔ Đám mây ➔ Điện thoại người trồng giám sát 24/7.
        </p>
      </div>
    </div>

    <div class="footer-bar">
      <span>Dự án Tưới Thông Minh IoT</span>
      <span>Trang 2 / 8</span>
    </div>
  </div>

  <!-- ==================== TRANG 3: CHU TRÌNH 5 BƯỚC ==================== -->
  <div class="page">
    <div>
      <div class="top-bar">
        <span class="top-tag">Nguyên Lý Vận Hành</span>
        <span class="top-project">Chu Trình Khép Kín</span>
      </div>

      <h2>🔄 Chu Trình Tưới Thông Minh 5 Bước</h2>
      <p style="font-size: 7.9pt; color: #49634d; margin-bottom: 6px;">
        Toàn bộ quy trình diễn ra tự động dựa trên độ ẩm đất thực tế và kiểm soát thời gian:
      </p>

      <div class="step-flow">
        <div class="step-item">
          <div class="step-num">1</div>
          <div class="step-content">
            <div class="step-title">Đo lường đất & Vi khí hậu</div>
            <div class="step-desc">Cụm cảm biến cắm tại vùng rễ đo % ẩm đất; cảm biến trên cao đo nhiệt độ và độ ẩm không khí.</div>
          </div>
        </div>

        <div class="step-arrow">▼</div>

        <div class="step-item">
          <div class="step-num">2</div>
          <div class="step-content">
            <div class="step-title">Đánh giá nhu cầu của cây</div>
            <div class="step-desc">Tủ điều khiển đối chiếu độ ẩm đất với ngưỡng sinh lý (Ví dụ: &lt; 45% là cây đang thiếu ẩm).</div>
          </div>
        </div>

        <div class="step-arrow">▼</div>

        <div class="step-item">
          <div class="step-num">3</div>
          <div class="step-content">
            <div class="step-title">Phân phối nước theo vùng</div>
            <div class="step-desc">Mở van điện từ đúng hàng cây đang khô, khởi động máy bơm màng cấp nước vào vùng gốc.</div>
          </div>
        </div>

        <div class="step-arrow">▼</div>

        <div class="step-item">
          <div class="step-num">4</div>
          <div class="step-content">
            <div class="step-title">Kiểm soát thời gian & Ngắt an toàn</div>
            <div class="step-desc">Tủ điều khiển đếm thời gian tưới theo giây; tự động ngắt bơm khi hết chu kỳ hoặc khi độ ẩm phục hồi.</div>
          </div>
        </div>

        <div class="step-arrow">▼</div>

        <div class="step-item">
          <div class="step-num">5</div>
          <div class="step-content">
            <div class="step-title">Ghi chép nhật ký nông vụ</div>
            <div class="step-desc">Lưu lại lịch sử tưới vào máy chủ và đồng bộ lên Google Drive để người trồng theo dõi trên điện thoại.</div>
          </div>
        </div>
      </div>

      <div class="card card-blue" style="margin-top: 4px;">
        <strong style="color: #0277bd; font-size: 8.2pt;">Ưu thế vượt trội so với hẹn giờ (Timer) cơ học:</strong>
        <p style="font-size: 7.6pt; margin: 2px 0 0 0;">
          Hẹn giờ thông thường vẫn tưới mù ngay cả khi đất đang ướt hoặc trời mưa. Hệ thống thông minh <strong>chỉ kích hoạt chu kỳ tưới khi cảm biến báo đất thực sự khô</strong>.
        </p>
      </div>
    </div>

    <div class="footer-bar">
      <span>Dự án Tưới Thông Minh IoT</span>
      <span>Trang 3 / 8</span>
    </div>
  </div>

  <!-- ==================== TRANG 4: SƠ ĐỒ CHI TIẾT 1 (CẢM BIẾN & STM32) ==================== -->
  <div class="page">
    <div>
      <div class="top-bar">
        <span class="top-tag">Phân Hệ Chi Tiết 1</span>
        <span class="top-project">Giác Quan & Bộ Não</span>
      </div>

      <h2>🌱 Sơ Đồ Cụm Cảm Biến & Tủ Xử Lý Trung Tâm</h2>
      <p style="font-size: 7.9pt; color: #49634d; margin-bottom: 5px;">
        Chi tiết đường truyền tín hiệu từ đất và không khí đi vào bo mạch STM32:
      </p>

      <div class="diagram-container">
        <!-- Các cảm biến ngoài vườn -->
        <div class="diag-block block-green">
          <div class="diag-title">
            <span>CẢM BIẾN ĐỒNG RUỘNG</span>
            <span style="font-size: 7pt;">[NGOÀI ĐẤT & TÁN LÁ]</span>
          </div>
          <div class="diag-sub">
            • <strong>S1, S2:</strong> Ẩm đất Hàng A &nbsp;&nbsp;|&nbsp;&nbsp; • <strong>S3:</strong> Ẩm đất Hàng B &nbsp;&nbsp;|&nbsp;&nbsp; • <strong>S4:</strong> Ẩm đất Hàng C<br>
            • <strong>AHT30:</strong> Đo nhiệt độ (°C) & độ ẩm không khí (%RH) quanh tán lá
          </div>
        </div>

        <div class="diag-arrow">
          ▼ <span>Dây Analog: PA0, PA1, PA2, PA3 | Dây I2C: PB6, PB7</span>
        </div>

        <!-- Bo mạch điều khiển -->
        <div class="diag-block block-purple">
          <div class="diag-title">
            <span>BO MẠCH VI XỬ LÝ STM32F401 (TỦ ĐIỆN)</span>
            <span style="font-size: 7pt;">[TRUNG TÂM XỬ LÝ]</span>
          </div>
          <div class="diag-sub">
            <strong>1. Chuyển đổi tín hiệu:</strong> Đổi điện áp analog sang % độ ẩm đất thực tế.<br>
            <strong>2. Tính toán Nông học:</strong> Tự động tính chỉ số thâm hụt áp suất hơi nước <strong>VPD</strong>.<br>
            <strong>3. Ra quyết định:</strong> So sánh độ ẩm với ngưỡng cài đặt, định giờ tưới.
          </div>
        </div>

        <div class="diag-arrow">
          ▲▼ <span>Đồng bộ thời gian liên tục</span>
        </div>

        <!-- Khối RTC -->
        <div class="diag-block block-orange">
          <div class="diag-title">
            <span>ĐỒNG HỒ THỰC TẾ RTC (PIN NUÔI RIÊNG)</span>
            <span style="font-size: 7pt;">[GIỮ GIỜ ĐỘC LẬP]</span>
          </div>
          <div class="diag-sub">Duy trì chính xác ngày/giờ thực tế ngay cả khi nông trại bị mất điện.</div>
        </div>
      </div>

      <div class="card card-highlight">
        <h3 style="margin-top: 0; color: #1b5e20;">🍃 Ý nghĩa Nông học: Chỉ số VPD là gì?</h3>
        <p style="font-size: 7.5pt; margin-bottom: 2px;">
          <strong>VPD (Vapor Pressure Deficit)</strong> phản ánh khả năng bốc thoát hơi nước của lá cây:
        </p>
        <ul style="font-size: 7.3pt; margin-bottom: 1px;">
          <li><strong>VPD cao (&gt; 1.5 kPa):</strong> Nắng gắt khô hanh, cây thoát nước nhanh, rễ cần nhiều ẩm để bù.</li>
          <li><strong>VPD thấp (&lt; 0.4 kPa):</strong> Không khí bão hòa ẩm, cây ngưng thoát nước, dễ tích nấm bệnh.</li>
        </ul>
      </div>
    </div>

    <div class="footer-bar">
      <span>Dự án Tưới Thông Minh IoT</span>
      <span>Trang 4 / 8</span>
    </div>
  </div>

  <!-- ==================== TRANG 5: SƠ ĐỒ CHI TIẾT 2 (RƠ-LE & THỦY LỰC) ==================== -->
  <div class="page">
    <div>
      <div class="top-bar">
        <span class="top-tag">Phân Hệ Chi Tiết 2</span>
        <span class="top-project">Chấp Hành & Thủy Lực</span>
      </div>

      <h2>🚰 Sơ Đồ Điều Khiển Rơ-Le & Mạng Thủy Lực</h2>
      <p style="font-size: 7.9pt; color: #49634d; margin-bottom: 5px;">
        Đường đi của dòng điện kích hoạt và dòng nước tưới đến từng hàng chậu cây:
      </p>

      <div class="diagram-container">
        <!-- Tín hiệu điều khiển -->
        <div class="diag-block block-purple">
          <div class="diag-title">
            <span>LỆNH TỪ BO STM32</span>
            <span style="font-size: 7pt;">[TÍN HIỆU ĐIỆN 3.3V]</span>
          </div>
          <div class="diag-sub">
            Chân <strong>PB4</strong> (Bơm) | Chân <strong>PB5</strong> (Van A) | Chân <strong>PB8</strong> (Van B) | Chân <strong>PB9</strong> (Van C)
          </div>
        </div>

        <div class="diag-arrow">▼ <span>Kích cuộn hút Rơ-le</span></div>

        <!-- Module 4 Rơ-le -->
        <div class="diag-block block-orange">
          <div class="diag-title">
            <span>MODULE 4 RƠ-LE ĐIỆN TỬ CÁCH LY</span>
            <span style="font-size: 7pt;">[CÔNG TẮC TỰ ĐỘNG]</span>
          </div>
          <div class="diag-sub">Đóng tiếp điểm cấp dòng điện 12V công suất ra các thiết bị ngoài vườn.</div>
        </div>

        <div class="diag-arrow">▼ <span>Cấp điện 12V mở van & chạy bơm</span></div>

        <!-- Thiết bị điện 12V -->
        <div class="diag-block block-blue">
          <div class="diag-title">
            <span>BƠM MÀNG 12V & 3 VAN ĐIỆN TỪ 12V</span>
            <span style="font-size: 7pt;">[ĐỘNG LỰC NƯỚC]</span>
          </div>
          <div class="diag-sub">Bơm hút nước từ bồn đẩy vào ống chính ➔ Van A, B, C mở rẽ nước vào từng hàng.</div>
        </div>

        <div class="diag-arrow">▼ <span>Dòng nước nhỏ giọt vào gốc</span></div>

        <!-- 3 Hàng cây -->
        <div class="diag-block block-green">
          <div class="diag-title">
            <span>12 CHẬU CÂY TRỒNG (3 HÀNG × 4 CHẬU)</span>
            <span style="font-size: 7pt;">[ĐIỂM TƯỚI]</span>
          </div>
          <div class="diag-sub">
            • <strong>Hàng A:</strong> 4 chậu (A1 - A4) &nbsp;|&nbsp; • <strong>Hàng B:</strong> 4 chậu (B1 - B4) &nbsp;|&nbsp; • <strong>Hàng C:</strong> 4 chậu (C1 - C4)
          </div>
        </div>
      </div>

      <div class="card card-highlight">
        <strong style="font-size: 8pt; color: #1b5e20;">Tại sao cần 3 van độc lập?</strong>
        <p style="font-size: 7.5pt; margin: 1px 0 0 0;">
          Cây ở vị trí hướng nắng sẽ khô nhanh hơn cây ở góc râm. Khi Hàng A thiếu ẩm, chỉ có Van A mở để tưới; Van B và C vẫn đóng kín để không làm úng rễ các hàng khác.
        </p>
      </div>
    </div>

    <div class="footer-bar">
      <span>Dự án Tưới Thông Minh IoT</span>
      <span>Trang 5 / 8</span>
    </div>
  </div>

  <!-- ==================== TRANG 6: SƠ ĐỒ CHI TIẾT 3 (NGUỒN & 4G) ==================== -->
  <div class="page">
    <div>
      <div class="top-bar">
        <span class="top-tag">Phân Hệ Chi Tiết 3</span>
        <span class="top-project">Nguồn Điện & Truyền Thông</span>
      </div>

      <h2>⚡ Sơ Đồ Nguồn Điện & Truyền Tin 4G</h2>
      <p style="font-size: 7.9pt; color: #49634d; margin-bottom: 5px;">
        Cấu trúc phân phối điện an toàn và luồng truyền dữ liệu không dây ra ngoài ruộng:
      </p>

      <div class="diagram-container">
        <!-- Sơ đồ nguồn -->
        <div class="diag-block block-orange">
          <div class="diag-title">
            <span>⚡ NGUỒN CẤP 12V DC (ADAPTER / TỔ ONG)</span>
            <span style="font-size: 7pt;">[NGUỒN NĂNG LƯỢNG]</span>
          </div>
          <div class="diag-sub">
            • <strong>Đường 12V:</strong> Chờ sẵn tại Rơ-le nuôi Bơm màng và cuộn hút Van điện từ.<br>
            • <strong>Hạ áp 5V/3.3V:</strong> Nuôi Bo mạch STM32, Module 4G và các Cảm biến an toàn.<br>
            • <em>(Tất cả dùng chung đường dây Mass / GND để đồng bộ điện thế).</em>
          </div>
        </div>

        <div class="diag-arrow">▲▼ <span>Bo STM32 kết nối Module 4G qua chân PA9 (TX), PA10 (RX)</span></div>

        <!-- Sơ đồ truyền thông 4G -->
        <div class="diag-block block-dark">
          <div class="diag-title">
            <span>📶 MODULE SIM 4G LTE (QUECTEL EC600N)</span>
            <span style="font-size: 7pt;">[KÊNH TRUYỀN TIN]</span>
          </div>
          <div class="diag-sub">Gắn SIM di động 4G + Ăng-ten ngoài trời phát sóng không dây về máy chủ đám mây.</div>
        </div>

        <div class="diag-arrow">▼ <span>Truyền tin qua mạng Internet bảo mật</span></div>

        <!-- Máy chủ và Lưu trữ -->
        <div class="diag-block block-blue">
          <div class="diag-title">
            <span>☁️ MÁY CHỦ CLOUD & SỔ NHẬT KÝ ĐỒNG RUỘNG</span>
            <span style="font-size: 7pt;">[XỬ LÝ DỮ LIỆU]</span>
          </div>
          <div class="diag-sub">
            • <strong>Máy chủ Web:</strong> Nhận số liệu thời gian thực và chuyển tiếp lệnh tưới.<br>
            • <strong>Google Drive / Excel:</strong> Tự động ghi chép nhật ký nông vụ mỗi ngày.
          </div>
        </div>
      </div>

      <div class="card card-blue">
        <strong style="color: #0277bd; font-size: 8pt;">Lợi ích của kết nối 4G không dây:</strong>
        <p style="font-size: 7.5pt; margin: 1px 0 0 0;">
          Ruộng vườn thường ở xa, không có sẵn Wi-Fi. Việc dùng SIM 4G giúp hệ thống đặt ở bất kỳ đâu trên đồng ruộng cũng gửi được báo cáo về điện thoại chỉ trong 1 giây!
        </p>
      </div>
    </div>

    <div class="footer-bar">
      <span>Dự án Tưới Thông Minh IoT</span>
      <span>Trang 6 / 8</span>
    </div>
  </div>

  <!-- ==================== TRANG 7: VẬN HÀNH AN TOÀN & BÀN GIAO ==================== -->
  <div class="page">
    <div>
      <div class="top-bar">
        <span class="top-tag">Chuyển Giao Kỹ Thuật</span>
        <span class="top-project">An Toàn & Bàn Giao</span>
      </div>

      <h2>🛡️ Cơ Chế An Toàn & Quy Trình Bàn Giao</h2>
      <p style="font-size: 7.9pt; color: #49634d; margin-bottom: 5px;">
        Các giải pháp tự bảo vệ và bảng tra cứu đấu nối dành cho người vận hành:
      </p>

      <div class="card card-amber">
        <strong style="color: #e65100; font-size: 8.2pt;">⏱️ Giới hạn thời gian tưới tối đa (Timeout Protection):</strong>
        <p style="font-size: 7.5pt; margin: 1px 0 0 0;">
          Mỗi chu kỳ tưới được cài thời gian tối đa (ví dụ 3 phút/hàng). Dù cảm biến có đo sai, tủ điện <strong>luôn tự ngắt bơm đúng giờ</strong>, tuyệt đối không để bơm chạy liên tục gây ngập úng hoặc cháy máy.
        </p>
      </div>

      <div class="card">
        <h3 style="margin-top: 0;">📋 Bảng tra cứu chân cắm trong tủ điều khiển:</h3>
        <table>
          <thead>
            <tr>
              <th>Thiết bị</th>
              <th>Chân bo mạch</th>
              <th>Chức năng</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Cảm biến ẩm đất S1, S2</strong></td>
              <td>PA0, PA1</td>
              <td>Đo độ ẩm Hàng A (Chậu 1, 2)</td>
            </tr>
            <tr>
              <td><strong>Cảm biến ẩm đất S3, S4</strong></td>
              <td>PA2, PA3</td>
              <td>Đo độ ẩm Hàng B và Hàng C</td>
            </tr>
            <tr>
              <td><strong>Cảm biến nhiệt ẩm AHT30</strong></td>
              <td>PB6, PB7</td>
              <td>Đo nhiệt & ẩm không khí (VPD)</td>
            </tr>
            <tr>
              <td><strong>Rơ-le Bơm tưới 12V</strong></td>
              <td>PB4</td>
              <td>Bật / tắt động cơ máy bơm</td>
            </tr>
            <tr>
              <td><strong>Rơ-le Van Hàng A, B, C</strong></td>
              <td>PB5, PB8, PB9</td>
              <td>Đóng / mở 3 đường nước riêng</td>
            </tr>
            <tr>
              <td><strong>Module SIM 4G LTE</strong></td>
              <td>PA9, PA10</td>
              <td>Phát dữ liệu lên Web & Điện thoại</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="card card-highlight">
        <strong style="color: #1b5e20; font-size: 8pt;">🔍 3 Bước kiểm tra nhanh khi bàn giao ngoài vườn:</strong>
        <p style="font-size: 7.4pt; margin: 1px 0 0 0;">
          <strong>1. Đèn bo mạch:</strong> Đèn xanh nhấp nháy 1 giây/lần là mạch đang chạy tốt.<br>
          <strong>2. Tiếng Rơ-le:</strong> Bấm thử trên web nghe tiếng "tách", đèn van sáng là thông điện.<br>
          <strong>3. Đèn mạng 4G:</strong> Đèn trên module SIM chớp chậm là đã kết nối Internet.
        </p>
      </div>
    </div>

    <div class="footer-bar">
      <span>Dự án Tưới Thông Minh IoT</span>
      <span>Trang 7 / 8</span>
    </div>
  </div>

  <!-- ==================== TRANG 8: SO SÁNH & TỔNG KẾT ==================== -->
  <div class="page">
    <div>
      <div class="top-bar">
        <span class="top-tag">Hiệu Quả Nông Học</span>
        <span class="top-project">So Sánh & Kết Luận</span>
      </div>

      <h2>📈 So Sánh Hiệu Quả Canh Tác</h2>

      <table>
        <thead>
          <tr>
            <th>Tiêu chí</th>
            <th>Tưới truyền thống</th>
            <th>Tưới thông minh 3 hàng</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Đo nhu cầu</strong></td>
            <td>Cảm tính bằng mắt hoặc hẹn giờ cố định</td>
            <td>Cảm biến điện dung đo chính xác ẩm độ tầng rễ</td>
          </tr>
          <tr>
            <td><strong>Phân vùng tưới</strong></td>
            <td>Tưới đại trà cả vườn, thừa thiếu không đều</td>
            <td>Tách riêng 3 van độc lập cho từng hàng A, B, C</td>
          </tr>
          <tr>
            <td><strong>Kiểm soát nước</strong></td>
            <td>Dễ quên tắt vòi gây úng nước, thối rễ</td>
            <td>Định lượng bằng thời gian và chu kỳ ngắt tự động</td>
          </tr>
          <tr>
            <td><strong>Ghi chép số liệu</strong></td>
            <td>Ghi chép sổ tay dễ quên, thiếu dữ liệu</td>
            <td>Tự động xuất bảng tính Google Drive / Excel</td>
          </tr>
        </tbody>
      </table>

      <div class="card card-highlight">
        <h3 style="margin-top: 0; color: #1b5e20;">🌿 Thông điệp dành cho sinh viên Nông nghiệp</h3>
        <p style="font-size: 7.9pt; margin-bottom: 0;">
          Nông nghiệp hiện đại không chỉ là kinh nghiệm đồng ruộng, mà là sự kết hợp giữa <strong>Sinh lý cây trồng</strong> và <strong>Công nghệ kiểm soát số</strong>. Việc ứng dụng hệ thống cảm biến và van phân vùng giúp nâng cao năng suất, tiết kiệm tài nguyên và phục vụ trực tiếp cho các nghiên cứu nông học chính xác.
        </p>
      </div>

      <div style="text-align: center; margin-top: 10px; font-size: 7.4pt; color: #557758;">
        <strong>Hệ thống tưới 3 hàng × 4 chậu — Dự án Nông Nghiệp Thông Minh</strong><br>
        Xem bảng điều khiển trực tuyến: <em>plantwatering.dpdns.org</em>
      </div>
    </div>

    <div class="footer-bar">
      <span>Dự án Tưới Thông Minh IoT</span>
      <span>Trang 8 / 8</span>
    </div>
  </div>

</body>
</html>
"""

html_path = os.path.abspath("docs/tai_lieu_tuoi_thong_minh_mobile.html")
pdf_path = os.path.abspath("docs/Tai_Lieu_Tuoi_Thong_Minh_Nong_Nghiep.pdf")

with open(html_path, "w", encoding="utf-8") as f:
    f.write(html_content)

print(f"Đã cập nhật file HTML tại: {html_path}")

edge_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if not os.path.exists(edge_path):
    edge_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

cmd = [
    edge_path,
    "--headless",
    "--disable-gpu",
    "--no-pdf-header-footer",
    f"--print-to-pdf={pdf_path}",
    f"file:///{html_path.replace(os.sep, '/')}"
]

print("Đang tiến hành xuất lại file PDF chứa các sơ đồ khối trực quan...")
res = subprocess.run(cmd, capture_output=True, text=True)

if os.path.exists(pdf_path) and os.path.getsize(pdf_path) > 0:
    print(f"Xuất PDF thành công! Kích thước: {os.path.getsize(pdf_path)} bytes")
    print(f"Đường dẫn PDF: {pdf_path}")
else:
    print(f"Xuất PDF thất bại. Mã lỗi: {res.returncode}")
    print(res.stderr)
