# -*- coding: utf-8 -*-
"""
scripts/tao_tai_lieu_dien_tu_stm32.py
Tạo tài liệu Word (.docx) mô tả toàn bộ hệ thống điện tử của firmware STM32.
Cập nhật theo yêu cầu:
1. Không có lời mở đầu, không ẩn dụ, dùng thuật ngữ chuyên môn chính xác, rõ ràng.
2. Chương 2 tích hợp ảnh Mach_Dieu_Khien.png (Sơ đồ thiết kế bo mạch điều khiển).
3. Mục 2.2 bỏ phần hàn tụ/sửa mạch cho mô-đun 4G, chỉ giữ các đường nguồn chuẩn an toàn.
4. Mục 3.3 nêu rõ các công thức và thông số chỉ là mặc định tham khảo, người dùng hoàn toàn điều khiển và cài đặt được từ xa qua giao diện Web HMI.
5. Chương 4 viết lại toàn diện: Hiệu chỉnh cảm biến độ ẩm đất dựa trên con số % thực tế hiển thị trên Web (không mặc định để ngoài không khí là 0%, hướng dẫn ghi lại mốc khô 10-20% và mốc ướt trong can nước, cài ngưỡng trên Web), 4 bài test qua Web, không dùng cáp USB hay lệnh debug.
6. Chương 5 viết lại toàn diện: Hướng dẫn người dùng quan sát đèn tủ điện và giao diện Web (trạng thái Online, bảng thông số thời gian thực, vận hành chế độ Tự động, Thủ công, nút dừng khẩn cấp ESTOP), không dùng thuật ngữ topic MQTT.
7. Chương 7: Đưa Nguyên tắc vàng số 1 (Khởi động lại nguồn tổng) lên đầu; bổ sung xử lý lỏng khay SIM (vệ sinh gắn lại thẻ SIM, phân biệt rõ tháo thẻ SIM với tháo module); cảm biến ẩm bị ngấm nước hoặc trôi thông số, đề xuất nâng cấp cảm biến que kim loại công nghiệp RS485; lỗi RTC chỉ cần lên Web bấm nút "Đồng bộ thời gian".
"""

import os
import sys
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import parse_xml, OxmlElement
from docx.oxml.ns import nsdecls, qn

def set_cell_background(cell, fill_hex):
    """Đặt màu nền cho một ô trong bảng."""
    shading_elm = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading_elm)

def set_cell_margins(cell, top=120, bottom=120, left=150, right=150):
    """Đặt lề trong (khoảng đệm padding) cho ô."""
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for m, val in [('top', top), ('bottom', bottom), ('left', left), ('right', right)]:
        node = OxmlElement(f'w:{m}')
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)

def set_table_borders(table, color="D3D3D3", sz="4", val="single"):
    """Tạo đường viền ngang thanh mảnh, lịch sự cho bảng."""
    tblPr = table._tbl.tblPr
    tblBorders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>\n'
        f'  <w:top w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>\n'
        f'  <w:bottom w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>\n'
        f'  <w:insideH w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>\n'
        f'  <w:left w:val="none"/>\n'
        f'  <w:right w:val="none"/>\n'
        f'  <w:insideV w:val="none"/>\n'
        f'</w:tblBorders>'
    )
    tblPr.append(tblBorders)

def format_row(row, is_header=False, bg_color=None, min_height=Pt(20)):
    """Định dạng phông chữ, khoảng đệm và chiều cao cho từng dòng trong bảng."""
    trPr = row._tr.get_or_add_trPr()
    trHeight = parse_xml(f'<w:trHeight {nsdecls("w")} w:val="{int(min_height.pt * 20)}" w:hRule="atLeast"/>')
    trPr.append(trHeight)
    
    for cell in row.cells:
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        set_cell_margins(cell, top=100, bottom=100, left=140, right=140)
        if bg_color:
            set_cell_background(cell, bg_color)
        for p in cell.paragraphs:
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(2)
            for run in p.runs:
                run.font.name = "Arial"
                if is_header:
                    run.font.size = Pt(10)
                    run.font.bold = True
                    run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
                else:
                    run.font.size = Pt(9.5)
                    run.font.color.rgb = RGBColor(0x2B, 0x2D, 0x42)

def add_callout_box(doc, title, text, box_type="info"):
    """Tạo hộp thông tin làm nổi bật (Callout Box) chuyên nghiệp."""
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    tbl.columns[0].width = Inches(6.5)
    
    cell = tbl.rows[0].cells[0]
    set_cell_margins(cell, top=140, bottom=140, left=180, right=180)
    
    if box_type == "tip":
        border_color = "059669"  # Xanh ngọc lục bảo
        bg_color = "ECFDF5"
        title_color = RGBColor(0x06, 0x5F, 0x46)
        icon_prefix = "[MẸO KỸ THUẬT] "
    elif box_type == "warning":
        border_color = "D97706"  # Vàng cam hổ phách
        bg_color = "FFFBEB"
        title_color = RGBColor(0x92, 0x40, 0x0E)
        icon_prefix = "[LƯU Ý QUAN TRỌNG] "
    elif box_type == "danger":
        border_color = "DC2626"  # Đỏ cảnh báo
        bg_color = "FEF2F2"
        title_color = RGBColor(0x99, 0x1B, 0x1B)
        icon_prefix = "[CẢNH BÁO NGUY HIỂM] "
    else:
        border_color = "134074"  # Xanh navy
        bg_color = "F0F4F8"
        title_color = RGBColor(0x0B, 0x25, 0x45)
        icon_prefix = "[THÔNG TIN KỸ THUẬT] "
        
    set_cell_background(cell, bg_color)
    
    tcPr = cell._tc.get_or_add_tcPr()
    tcBorders = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>\n'
        f'  <w:left w:val="single" w:sz="24" w:space="0" w:color="{border_color}"/>\n'
        f'  <w:top w:val="none"/>\n'
        f'  <w:right w:val="none"/>\n'
        f'  <w:bottom w:val="none"/>\n'
        f'</w:tcBorders>'
    )
    tcPr.append(tcBorders)
    
    p = cell.paragraphs[0]
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(3)
    r_title = p.add_run(f"{icon_prefix}{title}")
    r_title.bold = True
    r_title.font.name = "Arial"
    r_title.font.size = Pt(10)
    r_title.font.color.rgb = title_color
    
    p_body = cell.add_paragraph()
    p_body.paragraph_format.line_spacing = 1.15
    p_body.paragraph_format.space_before = Pt(2)
    p_body.paragraph_format.space_after = Pt(2)
    r_body = p_body.add_run(text)
    r_body.font.name = "Arial"
    r_body.font.size = Pt(9.5)
    r_body.font.color.rgb = RGBColor(0x1F, 0x29, 0x37)
    
    p_sp = doc.add_paragraph()
    p_sp.paragraph_format.space_before = Pt(2)
    p_sp.paragraph_format.space_after = Pt(2)

def build_word_document():
    doc = docx.Document()
    
    # Thiết lập căn lề trang chuẩn A4 (Lề 2cm mỗi bên)
    for section in doc.sections:
        section.top_margin = Inches(0.8)
        section.bottom_margin = Inches(0.8)
        section.left_margin = Inches(0.8)
        section.right_margin = Inches(0.8)
        section.page_width = Inches(8.27)
        section.page_height = Inches(11.69)
        
        # Header / Footer trang trọng
        footer = section.footer
        p_ft = footer.paragraphs[0]
        p_ft.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        r_ft = p_ft.add_run("Tài Liệu Kỹ Thuật Hệ Thống Điều Khiển Tưới Nông Nghiệp Thông Minh STM32")
        r_ft.font.name = "Arial"
        r_ft.font.size = Pt(8)
        r_ft.font.color.rgb = RGBColor(0x8D, 0x99, 0xAE)

    # --------------------------------------------------------------------------
    # TIÊU ĐỀ CHÍNH CỦA TÀI LIỆU
    # --------------------------------------------------------------------------
    title_p = doc.add_paragraph()
    title_p.paragraph_format.space_before = Pt(12)
    title_p.paragraph_format.space_after = Pt(4)
    title_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run_title = title_p.add_run("TÀI LIỆU MÔ TẢ KỸ THUẬT HỆ THỐNG ĐIỆN TỬ VÀ FIRMWARE TRẠM TƯỚI NÔNG NGHIỆP THÔNG MINH STM32")
    run_title.font.name = "Arial"
    run_title.font.size = Pt(16)
    run_title.font.bold = True
    run_title.font.color.rgb = RGBColor(0x0B, 0x25, 0x45)

    sub_p = doc.add_paragraph()
    sub_p.paragraph_format.space_before = Pt(0)
    sub_p.paragraph_format.space_after = Pt(12)
    sub_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run_sub = sub_p.add_run("Dự Án Nghiên Cứu & Triển Khai Thực Nghiệm Hệ Thống Tưới Tự Động Cho Cây Trồng — Học Viện Nông Nghiệp Việt Nam")
    run_sub.font.name = "Arial"
    run_sub.font.size = Pt(10.5)
    run_sub.font.italic = True
    run_sub.font.color.rgb = RGBColor(0x4A, 0x55, 0x68)

    # Bảng thông tin dự án
    tbl_meta = doc.add_table(rows=4, cols=2)
    tbl_meta.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_meta.autofit = False
    tbl_meta.columns[0].width = Inches(2.2)
    tbl_meta.columns[1].width = Inches(4.3)
    meta_info = [
        ("Nền tảng vi điều khiển", "STM32F401CCU6 Black Pill (32-bit ARM Cortex-M4, 84 MHz, 256KB Flash)"),
        ("Mô-đun truyền thông IoT", "Quectel EC600N-CN 4G LTE Cat 1 (Truyền thông MQTTS bảo mật SSL/TLS)"),
        ("Giao thức mạng máy chủ", "MQTTS Broker chuẩn TLS cổng 8883 / EMQX Cloud Server"),
        ("Thời gian phát hành tài liệu", "Tháng 11 Năm 2026 — Phiên bản kỹ thuật hoàn thiện")
    ]
    for idx, (label, val) in enumerate(meta_info):
        row = tbl_meta.rows[idx]
        row.cells[0].paragraphs[0].add_run(label)
        row.cells[1].paragraphs[0].add_run(val)
        bg = "F0F4F8" if idx % 2 == 0 else "FFFFFF"
        format_row(row, is_header=False, bg_color=bg)
        row.cells[0].paragraphs[0].runs[0].font.bold = True
    set_table_borders(tbl_meta)

    p_sp = doc.add_paragraph()
    p_sp.paragraph_format.space_before = Pt(4)
    p_sp.paragraph_format.space_after = Pt(4)

    # --------------------------------------------------------------------------
    # CHƯƠNG 1: TỔNG QUAN & CHI TIẾT CÁC THÀNH PHẦN LINH KIỆN ĐIỆN TỬ
    # --------------------------------------------------------------------------
    h1 = doc.add_heading("CHƯƠNG 1: TỔNG QUAN & CHI TIẾT CÁC THÀNH PHẦN LINH KIỆN ĐIỆN TỬ", level=1)
    h1.paragraph_format.space_before = Pt(14)
    h1.paragraph_format.space_after = Pt(6)
    for r in h1.runs:
        r.font.name = "Arial"
        r.font.size = Pt(13)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x0B, 0x25, 0x45)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Hệ thống điện tử trạm tưới thông minh bao gồm các linh kiện công nghiệp và vi mạch bán dẫn chuyên dụng được tích hợp đồng bộ theo bảng dưới đây:")

    # Bảng tổng hợp linh kiện
    tbl_parts = doc.add_table(rows=1, cols=4)
    tbl_parts.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_parts.autofit = False
    tbl_parts.columns[0].width = Inches(1.5)
    tbl_parts.columns[1].width = Inches(1.3)
    tbl_parts.columns[2].width = Inches(1.1)
    tbl_parts.columns[3].width = Inches(2.6)

    hdr = tbl_parts.rows[0]
    hdr.cells[0].paragraphs[0].add_run("Tên linh kiện")
    hdr.cells[1].paragraphs[0].add_run("Mã kỹ thuật")
    hdr.cells[2].paragraphs[0].add_run("Điện áp cấp")
    hdr.cells[3].paragraphs[0].add_run("Chức năng kỹ thuật chi tiết")
    format_row(hdr, is_header=True, bg_color="134074")

    parts_data = [
        ("Bo mạch vi điều khiển trung tâm", "STM32F401CCU6 (Black Pill)", "5V DC qua USB / Chân 5V", "Bộ xử lý trung tâm 32-bit ARM Cortex-M4 (84MHz), tính toán giải thuật, đọc ADC, quản lý máy trạng thái và điều khiển toàn hệ thống."),
        ("Mô-đun truyền thông 4G LTE", "Quectel EC600N-CN (Cat 1)", "3.8V – 4.2V DC (Đỉnh 2A)", "Kết nối Internet di động 4G, thực thi giao thức MQTTS bảo mật TLS tới máy chủ đám mây, nhận lệnh điều khiển và gửi dữ liệu đo."),
        ("Bộ 4 Cảm biến độ ẩm đất", "Capacitive Soil Moisture v1.2", "3.3V DC (từ STM32)", "Đo độ ẩm đất thông qua biến thiên điện dung môi trường (Analog 0-3.3V), chống ăn mòn điện hóa vượt trội so với cảm biến điện trở."),
        ("Cảm biến nhiệt độ, độ ẩm khí quyển", "AHT30 (Aosong Digital)", "3.3V DC", "Đo nhiệt độ (°C) và độ ẩm tương đối (%RH) không khí qua giao tiếp I2C1, cung cấp số liệu để tính toán chỉ số thâm hụt áp suất hơi nước VPD."),
        ("Mạch công suất Rơ-le 4 kênh", "Relay Module 4-Channel 12V", "12V DC (Tín hiệu kích 3.3V)", "Cách ly quang (Optocoupler), đóng ngắt nguồn 12V công suất cao điều khiển động cơ máy bơm và 3 van điện từ tưới nước độc lập."),
        ("Van điện từ đóng mở nước (3 van)", "Solenoid Valve 12V Thường đóng", "12V DC (0.4A / cuộn)", "Cơ cấu chấp hành thủy lực đóng ngắt dòng nước cấp cho 3 hàng cây thử nghiệm độc lập (Hàng A, Hàng B, Hàng C)."),
        ("Động cơ máy bơm màng áp lực", "Diaphragm Water Pump 12V", "12V DC (2.0A – 3.5A)", "Bơm nước từ bồn chứa trung tâm đẩy qua hệ thống lọc đĩa và các béc nhỏ giọt đến từng gốc cây."),
        ("Đồng hồ thời gian thực RTC tích hợp", "Hardware RTC + Thạch anh 32.768kHz", "Nguồn 3.3V & Pin Backup", "Duy trì ngày giờ chính xác từng giây để kích hoạt các kịch bản tưới theo lịch trình cố định ngay cả khi mất kết nối mạng."),
        ("Bộ nguồn công nghiệp tổ ong", "Switching Power Supply 12V 5A", "220V AC -> 12V DC", "Chuyển đổi nguồn điện lưới 220V xoay chiều thành nguồn một chiều 12V ổn định nuôi máy bơm, van điện và mạch hạ áp."),
        ("Mạch hạ áp xung DC-DC", "Buck LM2596 / Mini560", "12V DC -> 5V DC (3A)", "Hạ điện áp 12V công suất xuống 5V ổn định nuôi bo mạch vi điều khiển STM32 và cảm biến ngoại vi.")
    ]

    for idx, (ten, ma, dienap, chucnang) in enumerate(parts_data):
        row = tbl_parts.add_row()
        row.cells[0].paragraphs[0].add_run(ten)
        row.cells[1].paragraphs[0].add_run(ma)
        row.cells[2].paragraphs[0].add_run(dienap)
        row.cells[3].paragraphs[0].add_run(chucnang)
        bg = "F8FAFC" if idx % 2 == 1 else "FFFFFF"
        format_row(row, is_header=False, bg_color=bg)

    set_table_borders(tbl_parts)

    p_sp = doc.add_paragraph()
    p_sp.paragraph_format.space_before = Pt(4)
    p_sp.paragraph_format.space_after = Pt(4)

    # 1.1 Chi tiết vi điều khiển
    h2 = doc.add_heading("1.1 Bo mạch vi điều khiển trung tâm STM32F401CCU6", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("• ")
    r = p.add_run("Thông số kỹ thuật: ")
    r.bold = True
    p.add_run("Lõi vi xử lý 32-bit ARM Cortex-M4 tích hợp bộ đồng xử lý số thực phần cứng FPU (Floating Point Unit); tần số xung nhịp tối đa 84 MHz; bộ nhớ Flash 256 KB lưu trữ chương trình điều khiển; bộ nhớ SRAM 64 KB phục vụ các tác vụ tính toán thời gian thực; điện áp nguồn hoạt động lõi 3.3V DC.\n• ")
    r = p.add_run("Tác dụng trong hệ thống: ")
    r.bold = True
    p.add_run("Đóng vai trò làm bộ xử lý trung tâm, trực tiếp thực thi toàn bộ thuật toán điều khiển tưới nước. Vi điều khiển định kỳ lấy mẫu 4 kênh cảm biến tương tự ADC, đọc giá trị nhiệt độ độ ẩm từ cảm biến AHT30 qua bus I2C1, cập nhật đồng hồ RTC, điều khiển đóng ngắt các tiếp điểm rơ-le công suất, đồng thời quản lý luồng dữ liệu truyền nhận hai chiều với mô-đun 4G qua cổng giao tiếp nối tiếp USART1.")

    # 1.2 Chi tiết mô-đun 4G
    h2 = doc.add_heading("1.2 Mô-đun truyền thông không dây 4G LTE Quectel EC600N-CN", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("• ")
    r = p.add_run("Thông số kỹ thuật: ")
    r.bold = True
    p.add_run("Chuẩn mạng di động LTE Cat 1 (tốc độ tải xuống 10 Mbps, tải lên 5 Mbps); dải tần hoạt động tương thích hoàn toàn với tất cả các nhà mạng viễn thông tại Việt Nam (Viettel, VNPT/VinaPhone, MobiFone); hỗ trợ ngăn xếp giao thức mạng nhúng phần cứng TCP/IP, UDP, PPP, MQTT, MQTTS (mã hóa SSL/TLS 1.2); giao tiếp điều khiển qua tập lệnh chuẩn AT Commands tốc độ truyền mặc định 115200 bps.\n• ")
    r = p.add_run("Tác dụng trong hệ thống: ")
    r.bold = True
    p.add_run("Đảm nhận toàn bộ hạ tầng truyền dẫn không dây đường dài. Mô-đun 4G duy trì một đường hầm truyền dữ liệu bảo mật MQTTS liên tục 24/7 lên máy chủ đám mây EMQX Broker. Định kỳ gửi dữ liệu đo đạc cảm biến thời gian thực, truyền phát tức thời các sự kiện bật/tắt thiết bị hoặc cảnh báo sự cố, và tiếp nhận các gói tin cấu hình từ xa do người dùng thiết lập trên giao diện Web.")

    # 1.3 Chi tiết cảm biến độ ẩm đất điện dung
    h2 = doc.add_heading("1.3 Cảm biến độ ẩm đất dạng điện dung (Capacitive Soil Moisture Sensor v1.2)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("• ")
    r = p.add_run("Thông số kỹ thuật: ")
    r.bold = True
    p.add_run("Điện áp nguồn cấp hoạt động 3.3V DC; tín hiệu ngõ ra là mức điện áp tương tự (Analog Voltage) tuyến tính trong dải từ 0V đến 3.0V DC; sử dụng mạch dao động tích hợp IC định thời NE555/TLC555 để đo hằng số điện môi của đất.\n• ")
    r = p.add_run("Tác dụng trong hệ thống: ")
    r.bold = True
    p.add_run("Đo lường hàm lượng nước chứa trong đất tại vùng rễ của cây trồng. Khác với các dòng cảm biến điện trở giá rẻ truyền thống bị phân cực làm tan rã các chân kim loại chỉ sau vài tuần, cảm biến điện dung được bảo vệ bởi lớp sơn cách điện epoxy phủ kín hai mặt mạch in, hoàn toàn không cho dòng điện một chiều đi xuyên qua đất. Nhờ đó, cảm biến triệt tiêu hiện tượng ăn mòn điện hóa, duy trì độ chính xác cao và tuổi thọ bền bỉ trong môi trường đất ẩm nông nghiệp.")

    # 1.4 Chi tiết cảm biến nhiệt ẩm không khí AHT30
    h2 = doc.add_heading("1.4 Cảm biến nhiệt độ và độ ẩm không khí chuyên dụng AHT30", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("• ")
    r = p.add_run("Thông số kỹ thuật: ")
    r.bold = True
    p.add_run("Dải đo nhiệt độ từ -40°C đến +120°C (sai số chuẩn ±0.3°C); dải đo độ ẩm tương đối từ 0% đến 100% RH (sai số chuẩn ±2% RH); chuẩn giao tiếp dữ liệu số I2C tốc độ chuẩn 100 kHz (địa chỉ cố định 0x38 trên đường bus).\n• ")
    r = p.add_run("Tác dụng trong hệ thống: ")
    r.bold = True
    p.add_run("Cung cấp số liệu vi khí hậu chính xác xung quanh khu vực canh tác. Dữ liệu nhiệt độ và độ ẩm không khí do AHT30 thu thập được vi điều khiển STM32 đưa vào phương trình tính toán áp suất hơi bão hòa và áp suất hơi thực tế, từ đó suy ra chỉ số thâm hụt áp suất hơi nước VPD (Vapor Pressure Deficit). Chỉ số này phản ánh cường độ thoát hơi nước qua bề mặt lá cây, là cơ sở khoa học để vi điều khiển tự động tăng lượng nước tưới trong những ngày nắng nóng gay gắt.")

    # 1.5 Mạch Rơ-le công suất
    h2 = doc.add_heading("1.5 Bo mạch Rơ-le công suất 4 kênh cách ly quang (Optocoupler Isolation)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("• ")
    r = p.add_run("Thông số kỹ thuật: ")
    r.bold = True
    p.add_run("Điện áp cuộn hút rơ-le 12V DC; tiếp điểm cơ khí chịu tải định mức 10A/250V AC hoặc 10A/30V DC; ngõ vào kích hoạt mức cao (Active-HIGH) tương thích mức logic 3.3V của STM32; tích hợp vi mạch cách ly quang PC817 và đi-ốt chống xung điện áp cảm ứng ngược (Flyback Diode).\n• ")
    r = p.add_run("Tác dụng trong hệ thống: ")
    r.bold = True
    p.add_run("Đóng vai trò làm tầng giao tiếp công suất trung gian giữa mạch logic vi điều khiển (3.3V DC) và các tải chấp hành công suất lớn (12V DC gồm Động cơ máy bơm PB4 và 3 Van điện từ PB5, PB8, PB9). Tầng cách ly quang đảm bảo bảo vệ tuyệt đối mạch STM32 khỏi các tia nhiễu xung điện áp cảm ứng sinh ra khi cuộn dây cơ điện đóng/ngắt.")

    # 1.6 Van điện từ và Máy bơm
    h2 = doc.add_heading("1.6 Động cơ máy bơm màng áp lực và Hệ thống 3 Van điện từ 12V", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("• ")
    r = p.add_run("Động cơ máy bơm màng 12V DC: ")
    r.bold = True
    p.add_run("Có khả năng tự mồi nước (Self-priming), tạo áp lực nước đẩy mạnh mẽ (lên tới 4 – 6 Bar), lưu lượng định mức từ 4.0 đến 5.0 Lít/phút, đáp ứng đủ áp lực để cấp nước đồng thời cho các đầu tưới nhỏ giọt bù áp.\n• ")
    r = p.add_run("Hệ thống 3 Van điện từ 12V DC (Loại thường đóng - NC): ")
    r.bold = True
    p.add_run("Khi không có điện áp kích hoạt, lò xo cơ khí ép chặt màng van chặn hoàn toàn dòng nước chảy. Khi nhận tín hiệu điện 12V từ rơ-le, cuộn dây điện từ hút lõi thép mở toang tiết diện cho nước đi qua. Ba van điện từ được lắp độc lập tại ngõ vào của 3 hàng cây (Van 1: Hàng A, Van 2: Hàng B, Van 3: Hàng C), cho phép hệ thống điều tiết nước độc lập tới từng khu vực cây trồng mà không gây ảnh hưởng lẫn nhau.")

    # 1.7 Đồng hồ thời gian thực RTC
    h2 = doc.add_heading("1.7 Khối đồng hồ thời gian thực phần cứng (Hardware RTC)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("• ")
    r = p.add_run("Đặc tính kỹ thuật: ")
    r.bold = True
    p.add_run("Khối phần cứng RTC độc lập nằm trên vi điều khiển STM32, sử dụng bộ dao động thạch anh tần số thấp bên ngoài LSE 32.768 kHz nối vào chân PC14 và PC15; hoạt động trên miền thanh ghi sao lưu Backup Domain (giữ nguyên giá trị thời gian khi xảy ra khởi động lại vi điều khiển nhờ cờ nhận diện 0x32F2 lưu tại RTC_BKP_DR1).\n• ")
    r = p.add_run("Tác dụng trong hệ thống: ")
    r.bold = True
    p.add_run("Cung cấp đồng hồ đếm giờ chuẩn xác đến từng giây phục vụ thuật toán tưới theo lịch trình cố định của Hàng cây số 1 (ví dụ tưới lúc 06:00 sáng và 17:00 chiều). Thời gian này được tự động đồng bộ chính xác theo giờ chuẩn quốc tế từ mạng 4G (NTP/NITZ) hoặc qua nút bấm đồng bộ trên giao diện Web.")

    # --------------------------------------------------------------------------
    # CHƯƠNG 2: SƠ ĐỒ ĐẤU NỐI DÂY & HƯỚNG DẪN LẮP RÁP (CÁCH LÀM)
    # --------------------------------------------------------------------------
    h1 = doc.add_heading("CHƯƠNG 2: SƠ ĐỒ NGUYÊN LÝ, ĐẤU NỐI DÂY & LẮP RÁP PHẦN CỨNG (CÁCH LÀM)", level=1)
    h1.paragraph_format.space_before = Pt(14)
    h1.paragraph_format.space_after = Pt(6)
    for r in h1.runs:
        r.font.name = "Arial"
        r.font.size = Pt(13)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x0B, 0x25, 0x45)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Để đảm bảo mạch điện tử vận hành an toàn và tin cậy, quá trình thi công đấu nối phải tuân thủ nghiêm ngặt sơ đồ chân định tuyến của vi điều khiển STM32 và nguyên tắc phân tách đường cấp nguồn:")

    # CHÈN ẢNH Mach_Dieu_Khien.png VÀO CHƯƠNG 2
    candidate_paths = [
        os.path.abspath("docs/Mach_Dieu_Khien.png"),
        os.path.abspath("Mach_Dieu_Khien.png"),
        os.path.join(os.path.dirname(__file__), "..", "Mach_Dieu_Khien.png"),
        os.path.join(os.path.dirname(__file__), "..", "docs", "Mach_Dieu_Khien.png")
    ]
    img_path = None
    for p_cand in candidate_paths:
        if os.path.exists(p_cand):
            img_path = p_cand
            break

    if img_path:
        p_img = doc.add_paragraph()
        p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_img.paragraph_format.space_before = Pt(8)
        p_img.paragraph_format.space_after = Pt(4)
        run_img = p_img.add_run()
        run_img.add_picture(img_path, width=Inches(6.2))
        
        # Chú thích ảnh
        p_cap = doc.add_paragraph()
        p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_cap.paragraph_format.space_before = Pt(2)
        p_cap.paragraph_format.space_after = Pt(8)
        run_cap = p_cap.add_run("Hình 2.1: Sơ đồ bố trí linh kiện và kết nối dây trên bảng mạch điện tử điều khiển trung tâm")
        run_cap.font.name = "Arial"
        run_cap.font.size = Pt(9.5)
        run_cap.font.bold = True
        run_cap.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    # 2.1 Thuyết minh chi tiết sơ đồ bảng mạch điện tử
    h2 = doc.add_heading("2.1 Thuyết minh chi tiết các khối chức năng và cổng kết nối trên sơ đồ bảng mạch (Hình 2.1)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Sơ đồ bảng mạch điện tử (Hình 2.1) thể hiện trực quan toàn bộ mặt bằng bố trí các linh kiện bán dẫn, vi mạch điều khiển, các khối cấp nguồn và toàn bộ các cổng giắc cắm tín hiệu vào/ra. Cụ thể từng khối chức năng được bố trí và kết nối như sau:\n\n"
              "1. ")
    r = p.add_run("Khối vi điều khiển trung tâm STM32F401RCT6 (Bộ não điều hành):\n")
    r.bold = True
    p.add_run("   • Vị trí: Đặt ở khu vực trung tâm của bo mạch (dạng vi mạch chữ nhật dài bố trí theo chiều dọc).\n"
              "   • Vai trò: Trực tiếp thực thi toàn bộ chương trình firmware điều khiển trạm tưới; đọc tín hiệu điện áp tương tự từ 4 cảm biến độ ẩm đất; giao tiếp số I2C với cảm biến nhiệt độ - độ ẩm không khí AHT30; điều khiển đóng ngắt các tiếp điểm rơ-le bơm và van điện từ; đồng thời duy trì trao đổi dữ liệu nối tiếp hai chiều với mô-đun 4G qua IC chuyển mức logic TXB0108.\n\n"
              "2. ")
    r = p.add_run("Khối mô-đun truyền thông 4G LTE EC600N_CN và IC chuyển mức logic TXB0108:\n")
    r.bold = True
    p.add_run("   • Mô-đun Quectel EC600N_CN: Bố trí ở góc trên bên phải bảng mạch (khối hình chữ nhật bo góc lớn). Đây là thiết bị truyền thông không dây đường dài, đảm nhận việc kết nối mạng di động LTE Cat 1 và thiết lập phiên bảo mật MQTTS liên tục với máy chủ đám mây.\n"
              "   • Vi mạch chuyển mức logic TXB0108: Bố trí nằm ở giữa chip STM32 và mô-đun EC600N. Đây là IC đệm dịch mức điện áp 8 kênh tự động hai chiều (Logic Level Shifter), đóng vai trò cầu nối tương thích điện áp giữa mức 3.3V của vi điều khiển STM32 và mức điện áp vận hành của cổng UART mô-đun 4G. Vi mạch này giúp bảo vệ chống sốc điện cho các chân GPIO của vi điều khiển và đảm bảo tín hiệu truyền thông nối tiếp tốc độ cao (115200 bps) không bị méo dạng xung.\n\n"
              "3. ")
    r = p.add_run("Khối quản lý nguồn điện và công tắc điều khiển nguồn (Góc dưới bên phải):\n")
    r.bold = True
    p.add_run("   • Cổng cắm nguồn vào chính (Connector Dương nguồn / Âm nguồn): Bố trí ở cạnh phải bên dưới. Dây màu đỏ (Dương nguồn +) nối vào điện áp 12V DC từ bộ nguồn tổ ong công nghiệp; dây màu đen (Âm nguồn -) nối vào cực âm (Mass GND) của hệ thống.\n"
              "   • Mạch hạ áp xung Buck 12V - 3.8V: Khối giảm áp xung chuyên dụng hạ từ 12V xuống 3.8V với dòng tải định mức lớn (lên tới 3A). Mạch này cấp nguồn riêng biệt độc lập cho chân VBAT của mô-đun 4G EC600N nhằm đáp ứng tức thì các xung dòng điện đỉnh đột biến (lên tới 2A) khi phát sóng vô tuyến RF, triệt tiêu hoàn toàn rủi ro sụt áp làm sập vi điều khiển.\n"
              "   • Mạch hạ áp xung Buck 12V - 4.2V: Khối giảm áp xung phụ trợ hạ từ 12V xuống 4.2V để cấp dải điện áp ổn định cho các khối linh kiện thứ cấp trên bo mạch.\n"
              "   • Công tắc nguồn vi điều khiển (Bật nguồn / Tắt nguồn vi điều khiển): Bố trí ngay bên dưới chip STM32. Khi gạt sang trái ('Bật nguồn vi điều khiển'), dòng điện cấp vào nuôi chip STM32 để khởi động hệ thống; khi gạt sang phải ('Tắt nguồn vi điều khiển'), nguồn nuôi chip STM32 bị ngắt độc lập. Thiết kế này giúp kỹ thuật viên có thể dễ dàng khởi động lại hoặc cô lập bo mạch vi điều khiển để kiểm tra, nạp phần mềm mà không cần phải rút dây nguồn tổng 12V của toàn tủ.\n\n"
              "4. ")
    r = p.add_run("Cụm cổng cắm cảm biến đầu vào (Bố trí ở cạnh trái bảng mạch):\n")
    r.bold = True
    p.add_run("   • 4 hàng cọc cắm cho 4 Cảm biến độ ẩm đất: Nằm ở phía bên trái chip STM32, gồm 4 cụm giắc cắm riêng biệt cho 4 que cảm biến độ ẩm cắm ngoài các chậu cây. Mỗi cảm biến kết nối bằng giắc cắm 3 chân tiêu chuẩn:\n"
              "     - Chân GND (dây màu đen): Nối cực âm mass chung của mạch.\n"
              "     - Chân VCC (dây màu đỏ): Cấp nguồn điện 3.3V nuôi mạch dao động của que cảm biến.\n"
              "     - Chân DATA (dây màu vàng): Dây truyền tín hiệu điện áp tương tự (Analog 0 - 3.0V) đưa trực tiếp về các chân biến đổi ADC (PA0, PA1, PA2, PA3) trên chip STM32 để đo hàm lượng nước trong đất.\n"
              "   • Cổng cắm Cảm biến nhiệt độ - độ ẩm không khí AHT30: Bố trí ở cạnh trái bảng mạch, sử dụng giắc cắm 4 dây kết nối ra đầu đo vi khí hậu ngoài vườn gồm 4 đường dây riêng biệt: dây VCC đỏ (cấp nguồn 3.3V), dây GND đen (nối mass), dây xung nhịp SCL (chân PB6) và dây dữ liệu SDA (chân PB7) truyền thông số theo giao thức I2C.\n\n"
              "5. ")
    r = p.add_run("Cổng xuất tín hiệu điều khiển Rơ-le công suất (Connector góc dưới bên trái):\n")
    r.bold = True
    p.add_run("   • Khối cọc cắm 4 chân mang nhãn 'Nối vào Relay điều khiển bơm - van điện từ':\n"
              "   • Đây là các ngõ ra tín hiệu mức logic (3.3V Active-HIGH) từ các chân GPIO của vi điều khiển STM32 kết nối trực tiếp sang ngõ vào kích của Bo mạch Rơ-le 4 kênh cách ly quang:\n"
              "     - Kênh 1 (chân PB4): Xuất lệnh đóng ngắt Rơ-le số 1 để bật/tắt Động cơ máy bơm màng áp lực 12V.\n"
              "     - Kênh 2 (chân PB5): Xuất lệnh đóng ngắt Rơ-le số 2 để mở/khóa Van điện từ Hàng cây số 1 (Hàng A).\n"
              "     - Kênh 3 (chân PB8): Xuất lệnh đóng ngắt Rơ-le số 3 để mở/khóa Van điện từ Hàng cây số 2 (Hàng B).\n"
              "     - Kênh 4 (chân PB9): Xuất lệnh đóng ngắt Rơ-le số 4 để mở/khóa Van điện từ Hàng cây số 3 (Hàng C).")

    # 2.2 Bảng định tuyến chân STM32
    h2 = doc.add_heading("2.2 Bảng phân bổ chân tín hiệu vi điều khiển STM32 (Pinout Mapping)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    tbl_pins = doc.add_table(rows=1, cols=4)
    tbl_pins.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_pins.autofit = False
    tbl_pins.columns[0].width = Inches(1.0)
    tbl_pins.columns[1].width = Inches(2.3)
    tbl_pins.columns[2].width = Inches(1.2)
    tbl_pins.columns[3].width = Inches(2.0)

    hdr = tbl_pins.rows[0]
    hdr.cells[0].paragraphs[0].add_run("Chân STM32")
    hdr.cells[1].paragraphs[0].add_run("Tên thiết bị ngoại vi kết nối")
    hdr.cells[2].paragraphs[0].add_run("Điện áp logic")
    hdr.cells[3].paragraphs[0].add_run("Mô tả chức năng chân")
    format_row(hdr, is_header=True, bg_color="134074")

    pins_data = [
        ("PA0", "Cảm biến ẩm đất 1 (Hàng B - Chậu 1)", "3.3 Vôn", "Đo độ ẩm đất dạng tín hiệu điện áp biến thiên"),
        ("PA1", "Cảm biến ẩm đất 2 (Hàng B - Chậu 3)", "3.3 Vôn", "Đo độ ẩm đất dạng tín hiệu điện áp biến thiên"),
        ("PA2", "Cảm biến ẩm đất 3 (Hàng C - Chậu 1)", "3.3 Vôn", "Đo độ ẩm đất dạng tín hiệu điện áp biến thiên"),
        ("PA3", "Cảm biến ẩm đất 4 (Hàng C - Chậu 3)", "3.3 Vôn", "Đo độ ẩm đất dạng tín hiệu điện áp biến thiên"),
        ("PB6", "Chân xung nhịp SCL của cảm biến AHT30", "3.3 Vôn", "Tạo nhịp truyền tín hiệu số cho cảm biến"),
        ("PB7", "Chân dữ liệu SDA của cảm biến AHT30", "3.3 Vôn", "Đường truyền dữ liệu nhiệt độ và độ ẩm không khí"),
        ("PA9", "Chân nhận tín hiệu (RX) của mô-đun 4G", "3.3 Vôn", "Gửi lệnh từ vi điều khiển sang mô-đun 4G"),
        ("PA10", "Chân phát tín hiệu (TX) của mô-đun 4G", "3.3 Vôn", "Nhận dữ liệu từ mô-đun 4G truyền về vi điều khiển"),
        ("PB4", "Kênh Rơ-le số 1: Điều khiển Máy Bơm", "3.3 Vôn kích Rơ-le", "Bật dòng điện 12V cho máy bơm chạy (Mức Cao = Bật)"),
        ("PB5", "Kênh Rơ-le số 2: Van điện Hàng 1 (A)", "3.3 Vôn kích Rơ-le", "Mở nước cho Hàng cây số 1 (Mức Cao = Mở van)"),
        ("PB8", "Kênh Rơ-le số 3: Van điện Hàng 2 (B)", "3.3 Vôn kích Rơ-le", "Mở nước cho Hàng cây số 2 (Mức Cao = Mở van)"),
        ("PB9", "Kênh Rơ-le số 4: Van điện Hàng 3 (C)", "3.3 Vôn kích Rơ-le", "Mở nước cho Hàng cây số 3 (Mức Cao = Mở van)"),
        ("PC13", "Đèn báo trạng thái (Heartbeat LED)", "3.3 Vôn", "Đèn nhấp nháy 1 giây/lần báo hệ thống đang sống tốt"),
        ("PC14", "Chân Thạch anh ngoài 32.768 kHz (OSC32_IN)", "3.3 Vôn", "Cung cấp xung nhịp thời gian thực chuẩn cho RTC"),
        ("PC15", "Chân Thạch anh ngoài 32.768 kHz (OSC32_OUT)", "3.3 Vôn", "Đầu ra mạch dao động thạch anh thời gian thực")
    ]

    for idx, (chan, thietbi, mucdien, mota) in enumerate(pins_data):
        row = tbl_pins.add_row()
        row.cells[0].paragraphs[0].add_run(chan)
        row.cells[1].paragraphs[0].add_run(thietbi)
        row.cells[2].paragraphs[0].add_run(mucdien)
        row.cells[3].paragraphs[0].add_run(mota)
        bg = "F8FAFC" if idx % 2 == 1 else "FFFFFF"
        format_row(row, is_header=False, bg_color=bg)

    set_table_borders(tbl_pins)

    p_sp = doc.add_paragraph()
    p_sp.paragraph_format.space_before = Pt(4)
    p_sp.paragraph_format.space_after = Pt(4)

    # 2.3 Sơ đồ cấp nguồn điện an toàn (đã bỏ mục hàn tụ theo yêu cầu)
    h2 = doc.add_heading("2.3 Sơ đồ cấp nguồn điện an toàn (Chống cháy nổ và chống sụt áp)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Trong kỹ thuật điện tử công nghiệp, độ ổn định của nguồn điện quyết định 90% độ tin cậy của toàn hệ thống. Sơ đồ cấp nguồn chuẩn của hệ thống như sau:\n\n1. ")
    r = p.add_run("Nguồn cấp chính từ điện lưới 220V AC: ")
    r.bold = True
    p.add_run("Điện lưới 220V AC đi qua một Aptomat chống dòng rò (RCBO/ELCB) 6A để ngắt điện an toàn khi có sự cố, sau đó cấp vào bộ nguồn tổ ong công nghiệp chuyển đổi thành dòng điện một chiều 12V DC (dòng tải liên tục 5A).\n2. ")
    r = p.add_run("Đường điện 12V DC công suất: ")
    r.bold = True
    p.add_run("Cấp trực tiếp vào các tiếp điểm rơ-le để cấp nguồn động lực cho Động cơ máy bơm màng và 3 Van điện từ.\n3. ")
    r = p.add_run("Tầng hạ áp 5V DC nuôi vi điều khiển: ")
    r.bold = True
    p.add_run("Từ đường nguồn 12V DC, sử dụng mạch giảm áp xung (Buck DC-DC LM2596) hạ áp xuống 5V DC để cấp vào chân 5V của bo mạch vi điều khiển STM32 và cảm biến nhiệt ẩm AHT30.\n4. ")
    r = p.add_run("Nguyên tắc nối chung cực âm (Dây Mass / Dây GND): ")
    r.bold = True
    p.add_run("Toàn bộ các dây âm (GND) của nguồn 12V DC, nguồn 5V DC, nguồn mô-đun 4G và mạch STM32 ")
    r_gnd = p.add_run("BẮT BUỘC PHẢI ĐƯỢC ĐẤU THÔNG NHAU TẠI MỘT ĐIỂM (STAR TOPOLOGY)")
    r_gnd.bold = True
    p.add_run(" nhằm triệt tiêu hoàn toàn vòng lặp mass (Ground Loop) và tạo mặt bằng điện áp tham chiếu đồng nhất cho bộ chuyển đổi ADC.")

    add_callout_box(doc, "QUY CÁCH LẮP ĐẶT HỘP KỸ THUẬT NGOÀI TRỜI",
                    "Do trạm điều khiển đặt gần nguồn nước và môi trường có độ ẩm cao ngoài vườn, toàn bộ bộ nguồn 220V và các bo mạch điện tử phải được lắp đặt chắc chắn trong Hộp kỹ thuật bằng nhựa ABS chống nước đạt chuẩn bảo vệ IP65. Tất cả dây dẫn ra ngoài máy bơm, van điện và cảm biến phải đi qua các ốc siết cáp chống nước (Cable Gland) và bọc ống ruột gà cách điện.",
                    box_type="warning")

    # --------------------------------------------------------------------------
    # CHƯƠNG 3: NGUYÊN LÝ HOẠT ĐỘNG VÀ CÁC THUẬT TOÁN THÔNG MINH
    # --------------------------------------------------------------------------
    h1 = doc.add_heading("CHƯƠNG 3: NGUYÊN LÝ HOẠT ĐỘNG & THUẬT TOÁN ĐIỀU KHIỂN BẢO VỆ", level=1)
    h1.paragraph_format.space_before = Pt(14)
    h1.paragraph_format.space_after = Pt(6)
    for r in h1.runs:
        r.font.name = "Arial"
        r.font.size = Pt(13)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x0B, 0x25, 0x45)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Firmware STM32 được xây dựng trên nền tảng máy trạng thái hữu hạn (FSM) kết hợp các khối thuật toán khóa liên động an toàn và xử lý tín hiệu số:")

    # 3.1 Khóa an toàn chống nổ ống và cháy bơm
    h2 = doc.add_heading("3.1 Khóa liên động an toàn thủy lực: Chống quá áp đường ống và bảo vệ máy bơm chạy khô", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Để triệt tiêu hoàn toàn rủi ro bục vỡ đường ống hoặc cháy hỏng động cơ bơm, firmware tích hợp bộ quy tắc khóa liên động phần cứng nghiêm ngặt:\n\n• ")
    r = p.add_run("Quy tắc 1 — Khóa an toàn chống quá áp (Dead-head Protection): ")
    r.bold = True
    p.add_run("Động cơ máy bơm (PB4) ")
    p.add_run("CHỈ ĐƯỢC PHÉP KHỞI ĐỘNG khi có ít nhất 1 van điện từ đang mở (1 <= số van mở <= 3)")
    p.add_run(". Nếu cả 3 van điện đều đang đóng mà nhận được lệnh bật bơm từ giao diện web, vi điều khiển sẽ từ chối kích hoạt và gửi cảnh báo INTERLOCK_TRIPPED lên máy chủ, ngăn chặn tình trạng nén áp suất kín gây bung vỡ mối nối đường ống PE.\n• ")
    r = p.add_run("Quy tắc 2 — Tự động ngắt bơm khi đóng toàn bộ van: ")
    r.bold = True
    p.add_run("Khi van cuối cùng của một chu kỳ tưới đóng lại, firmware lập tức ngắt rơ-le máy bơm trong vòng chưa đầy 10 mili-giây.\n• ")
    r = p.add_run("Quy tắc 3 — Bảo vệ chống xâm thực khí do cạn nguồn nước: ")
    r.bold = True
    p.add_run("Khi phao từ báo cạn nước trong bồn, hệ thống khóa toàn bộ chức năng khởi động bơm, bảo vệ phớt cao su và buồng bơm không bị quá nhiệt.\n• ")
    r = p.add_run("Quy tắc 4 — Trình tự đóng ngắt thủy lực (Hydraulic Sequencing): ")
    r.bold = True
    p.add_run("Khi bật tưới: Luôn mở van điện từ trước -> Chờ trễ ổn định áp suất -> Mới kích hoạt bơm. Khi ngắt tưới: Tắt máy bơm trước -> Chờ xả bớt áp lực dư trong đường ống -> Mới đóng van điện từ.")

    # 3.2 Bộ lọc làm sạch số đo cảm biến
    h2 = doc.add_heading("3.2 Thuật toán lọc tín hiệu số: Bộ lọc loại bỏ ngoại lai và bộ lọc thông thấp hàm mũ (EMA)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Tín hiệu analog từ cảm biến độ ẩm đất thường bị ảnh hưởng bởi các xung nhiễu điện áp cao tần sinh ra từ cuộn dây động cơ hoặc sóng RF của mô-đun 4G. Thuật toán xử lý tín hiệu số 2 tầng trên STM32 hoạt động như sau:\n\n• ")
    r = p.add_run("Tầng 1 — Lọc loại bỏ mẫu ngoại lai (Trimmed Mean Filter): ")
    r.bold = True
    p.add_run("Với mỗi kênh cảm biến, bộ chuyển đổi ADC lấy liên tục 16 mẫu đo với thời gian nạp tụ ADC_SAMPLETIME_84CYCLES. Thuật toán sắp xếp chèn (Insertion Sort) phân loại 16 mẫu theo thứ tự tăng dần, loại bỏ hoàn toàn 2 mẫu có giá trị nhỏ nhất và 2 mẫu có giá trị lớn nhất (các đỉnh gai nhiễu điện áp đột biến), sau đó lấy trung bình cộng của 12 mẫu ổn định ở giữa.\n• ")
    r = p.add_run("Tầng 2 — Bộ lọc thông thấp hàm mũ (Exponential Moving Average - EMA): ")
    r.bold = True
    p.add_run("Áp dụng công thức làm mượt: Soil_filtered = (0.30 x Soil_mới) + (0.70 x Soil_cũ). Giúp đường đặc tuyến độ ẩm đất biến thiên liên tục, không bị hiện tượng nhảy số gián đoạn giữa các chu kỳ đọc.")

    # 3.3 Ba Hàng Cây - Ba Cách Tưới (Đã cập nhật khẳng định hoàn toàn điều khiển được từ Web)
    h2 = doc.add_heading("3.3 Thuật toán điều khiển độc lập cho 3 hàng cây (3 phương pháp tưới)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Hệ thống cho phép thực nghiệm và so sánh đồng thời 3 giải thuật tưới trên 3 hàng cây độc lập. ")
    r_cf = p.add_run("LƯU Ý QUAN TRỌNG: Toàn bộ các công thức toán học, thời gian hẹn giờ, ngưỡng độ ẩm và lượng nước liệt kê dưới đây chỉ là CẤU HÌNH MẪU / MẶC ĐỊNH THAM KHẢO (Factory Default) nạp sẵn trong chip. Người vận hành HOÀN TOÀN CÓ THỂ THAY ĐỔI VÀ TÙY BIẾN TẤT CẢ CÁC THÔNG SỐ NÀY TỪ XA THÔNG QUA GIAO DIỆN WEB BẤT CỨ LÚC NÀO mà không cần nạp lại chip hay can thiệp vào mã nguồn vi điều khiển.\n\n1. ")
    r_cf.bold = False
    r = p.add_run("Hàng 1 (Hàng A — Phương pháp đối chứng theo thời gian thực RTC): ")
    r.bold = True
    p.add_run("Tưới nước hoàn toàn tự động theo lịch hẹn giờ cố định (mặc định tham khảo lúc 06:00 sáng và 17:00 chiều). Khi đến giờ hẹn, vi điều khiển tự động mở van 1 và bật bơm tưới đủ số giây định trước (mặc định 45 giây) hoặc theo thể tích nước mục tiêu (mặc định 2.0 Lít). Cơ chế khóa chốt (Latch) đảm bảo trong cùng 1 phút hệ thống chỉ kích hoạt tưới duy nhất 1 lần.\n2. ")
    r = p.add_run("Hàng 2 (Hàng B — Phương pháp điều khiển kín theo độ ẩm đất): ")
    r.bold = True
    p.add_run("Hệ thống tự động tính độ ẩm trung bình từ 2 cảm biến B1 và B2 cắm ở hàng 2. Khi độ ẩm trung bình tụt xuống dưới ngưỡng khô (mặc định tham khảo 35%), van 2 mở và máy bơm tự khởi động. Khi độ ẩm đạt ngưỡng no nước (mặc định 55%) hoặc đạt lượng nước định mức (mặc định 2.0 Lít), van tự khóa và chuyển sang giai đoạn ngâm nước (mặc định đếm lùi 1800 giây) để nước ngấm sâu đều quanh rễ trước khi quay lại trạng thái sẵn sàng.\n3. ")
    r = p.add_run("Hàng 3 (Hàng C — Phương pháp điều khiển đa biến bù trừ khí hậu VPD): ")
    r.bold = True
    p.add_run("Phương pháp tưới thông minh kết hợp đồng thời độ ẩm đất với cảm biến nhiệt độ - độ ẩm không khí AHT30 thông qua chỉ số thiếu hụt áp suất hơi nước VPD. Khi thời tiết nắng gắt, hanh khô vượt ngưỡng nóng (mặc định 1.5 kPa), thuật toán tự động nâng ngưỡng kích hoạt độ ẩm lên (mặc định cộng thêm +8%) và tăng thêm lượng nước tưới (mặc định tăng +35%) nhằm bù đắp chính xác lượng nước thoát qua lá cây, chống sốc nhiệt cho cây trồng.")

    # --------------------------------------------------------------------------
    # CHƯƠNG 4: HƯỚNG DẪN HIỆU CHỈNH & KIỂM TRA CẢM BIẾN ĐỘ ẨM ĐẤT QUA GIAO DIỆN WEB
    # --------------------------------------------------------------------------
    h1 = doc.add_heading("CHƯƠNG 4: HƯỚNG DẪN HIỆU CHỈNH & KIỂM TRA CẢM BIẾN ĐỘ ẨM ĐẤT QUA GIAO DIỆN WEB", level=1)
    h1.paragraph_format.space_before = Pt(14)
    h1.paragraph_format.space_after = Pt(6)
    for r in h1.runs:
        r.font.name = "Arial"
        r.font.size = Pt(13)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x0B, 0x25, 0x45)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Cảm biến độ ẩm đất là mắt xích trực tiếp cung cấp thông tin để hệ thống tự động quyết định đóng/mở van tưới. Với thiết kế tối ưu cho người sử dụng, người vận hành ")
    r_bold_no = p.add_run("KHÔNG CẦN am hiểu lập trình, không cần cắm cáp nạp USB hay gõ lệnh máy tính")
    r_bold_no.bold = True
    p.add_run(". Mọi quá trình theo dõi, kiểm tra và xác lập ngưỡng độ ẩm đều được thực hiện trực quan 100% bằng cách ")
    r_bold_web = p.add_run("quan sát các con số phần trăm (%) phản hồi trực tiếp trên Giao diện Web HMI")
    r_bold_web.bold = True
    p.add_run(" (trên điện thoại thông minh hoặc máy tính cá nhân).")

    # 4.1 Hiểu đúng về số đo % hiển thị
    h2 = doc.add_heading("4.1 Hiểu đúng về chỉ số độ ẩm (%) hiển thị trên Web (Thực tế không nhất thiết là 0% hay 100%)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Cảm biến độ ẩm đất hoạt động dựa trên nguyên lý đo điện dung của môi trường tiếp xúc xung quanh bản cực. Trong thực tế lắp đặt, người dùng cần nắm rõ đặc điểm sau:\n\n• ")
    r = p.add_run("Khi que đo để bình thường ngoài không khí (trạng thái khô kiệt): ")
    r.bold = True
    p.add_run("Chỉ số phần trăm hiển thị trên giao diện Web ")
    r_dry_pct = p.add_run("chưa chắc đã quy đổi về đúng 0%, mà thực tế thường dao động trong khoảng 10% đến 20% (ví dụ 12%, 15% hoặc 18%)")
    r_dry_pct.bold = True
    p.add_run(". Đây là hiện tượng hoàn toàn bình thường do độ ẩm tự nhiên của bầu khí quyển và dung sai sản xuất phần cứng của từng que đo. Người dùng xem con số này chính là mốc ")
    r_mk = p.add_run("Khô ráo hoàn toàn (Dry Baseline)")
    r_mk.bold = True
    p.add_run(".\n• ")
    r = p.add_run("Khi que đo nhúng ngập vào nước (trạng thái ướt đẫm): ")
    r.bold = True
    p.add_run("Chỉ số phần trăm trên Web sẽ tăng vọt lên mức rất cao, thường nằm trong khoảng ")
    r_wet_pct = p.add_run("80% đến 95% (hoặc chạm 100%)")
    r_wet_pct.bold = True
    p.add_run(". Con số này được coi là mốc ")
    r_mu = p.add_run("Ướt đẫm bão hòa nước (Wet Baseline)")
    r_mu.bold = True
    p.add_run(".\n\n• ")
    r = p.add_run("Bản chất của việc 'Hiệu chỉnh' đối với người dùng cuối: ")
    r.bold = True
    p.add_run("Chính là việc bạn ghi nhận xem cảm biến của mình khi để khô ngoài không khí báo bao nhiêu %, khi nhúng vào can nước báo bao nhiêu %; từ đó bạn chỉ việc chọn con số nằm ở giữa để cài đặt làm ngưỡng Bật tưới và Tắt tưới ngay trên giao diện Web mà không cần đụng đến mã nguồn vi điều khiển.")

    # 4.2 Quy trình 3 bước xác định mốc Khô - Ướt và cài đặt ngưỡng trên Web
    h2 = doc.add_heading("4.2 Quy trình 3 bước xác định mốc Khô - Ướt và cài đặt ngưỡng tưới trên Web", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Người sử dụng chỉ cần chuẩn bị một can/cốc nước sạch và một chiếc điện thoại đang mở trang Web điều khiển, sau đó thực hiện lần lượt theo 3 bước đơn giản sau:\n\n1. ")
    r = p.add_run("Bước 1: Xác định Mốc Khô (Để ngoài không khí khô ráo) — Ghi lại thông số:\n")
    r.bold = True
    p.add_run("   - Dùng khăn khô sạch lau khô bề mặt bản cực que cảm biến.\n"
              "   - Để que cảm biến nằm hoặc lơ lửng ngoài không khí khô ráo (không chạm tay vào phần lưỡi đo kim loại).\n"
              "   - Mở giao diện Web, nhìn vào ô hiển thị % độ ẩm của cảm biến tương ứng (ví dụ Cảm biến 1).\n"
              "   - ")
    r_rec1 = p.add_run("Ghi chép lại con số hiển thị: Ví dụ trên Web báo 15% -> Ghi nhận Mốc Khô = 15%.\n\n")
    r_rec1.bold = True
    p.add_run("2. ")
    r = p.add_run("Bước 2: Xác định Mốc Ướt (Nhúng vào can nước) — Ghi lại thông số:\n")
    r.bold = True
    p.add_run("   - Lấy một can hoặc cốc nước sạch đặt cạnh trạm điều khiển.\n"
              "   - Nhúng phần lưỡi đo của que cảm biến ngập vào trong nước. ")
    r_caution = p.add_run("LƯU Ý ĐẶC BIỆT QUAN TRỌNG: Chỉ nhúng ngập phần bản cực đo (khoảng 2/3 chiều dài que). Tuyệt đối KHÔNG để nước ngập lên phần bo mạch điện tử có linh kiện và mối cắm dây phía trên.\n")
    r_caution.bold = True
    p.add_run("   - Nhìn vào màn hình Web, quan sát con số phần trăm nhảy vọt lên và dừng lại ở giá trị ổn định.\n"
              "   - ")
    r_rec2 = p.add_run("Ghi chép lại con số hiển thị: Ví dụ trên Web báo 85% -> Ghi nhận Mốc Ướt = 85%.\n\n")
    r_rec2.bold = True
    p.add_run("3. ")
    r = p.add_run("Bước 3: Thiết lập ngưỡng Bật / Tắt tưới phù hợp ngay trên giao diện Web:\n")
    r.bold = True
    p.add_run("Dựa vào hai con số thực tế vừa ghi nhận (Ví dụ Mốc Khô = 15% và Mốc Ướt = 85%), người dùng vào mục Cấu hình trên trang Web để điền ngưỡng tưới:\n"
              "   • ")
    r_th1 = p.add_run("Ngưỡng bật máy bơm (Đất thiếu nước - Ngưỡng dưới Low): ")
    r_th1.bold = True
    p.add_run("Đặt cao hơn Mốc Khô khoảng 15% đến 20%. Trong ví dụ trên, bạn cài ngưỡng bật tưới là ")
    r_val_low = p.add_run("35% đến 40%")
    r_val_low.bold = True
    p.add_run(" (khi độ ẩm đất ngoài vườn sụt xuống dưới 35%, hệ thống sẽ tự động mở van và bật bơm tưới nước).\n   • ")
    r_th2 = p.add_run("Ngưỡng tắt máy bơm (Đất đã đủ ẩm - Ngưỡng trên High): ")
    r_th2.bold = True
    p.add_run("Đặt thấp hơn Mốc Ướt khoảng 15% đến 20%. Trong ví dụ trên, bạn cài ngưỡng ngắt tưới là ")
    r_val_high = p.add_run("65% đến 70%")
    r_val_high.bold = True
    p.add_run(" (khi nước tưới ngấm đủ làm độ ẩm vượt qua 65%, hệ thống tự động khóa van ngắt bơm, tránh ngập úng rễ cây).\n   • Sau khi nhập các con số, chỉ cần nhấn nút ")
    r_save = p.add_run('"Lưu cấu hình"')
    r_save.bold = True
    p.add_run(" trên màn hình. Máy chủ sẽ tự động gửi lệnh nạp các ngưỡng này xuống tủ điều khiển ngay lập tức.")

    # 4.3 4 bài test trực quan qua Web
    h2 = doc.add_heading("4.3 Bốn bước kiểm tra cảm biến còn hoạt động tốt hay đã hỏng trực quan qua Web", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Người sử dụng có thể tự mình kiểm tra tình trạng cảm biến bất kỳ lúc nào chỉ bằng mắt nhìn giao diện Web và thao tác tay đơn giản theo 4 bài kiểm tra sau:")

    tbl_test = doc.add_table(rows=1, cols=3)
    tbl_test.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_test.autofit = False
    tbl_test.columns[0].width = Inches(1.8)
    tbl_test.columns[1].width = Inches(2.2)
    tbl_test.columns[2].width = Inches(2.5)

    hdr = tbl_test.rows[0]
    hdr.cells[0].paragraphs[0].add_run("Hạng mục kiểm tra")
    hdr.cells[1].paragraphs[0].add_run("Cách thực hiện đơn giản")
    hdr.cells[2].paragraphs[0].add_run("Cách nhận biết qua Màn hình Web")
    format_row(hdr, is_header=True, bg_color="134074")

    test_data = [
        ("Bài kiểm tra 1: Độ nhạy phản hồi (Nhúng nước & Rút ra)",
         "Nhúng que cảm biến vào can nước khoảng 3 giây, sau đó rút que lên và lấy khăn khô lau sạch. Lặp lại 2-3 lần.",
         "• BÌNH THƯỜNG: Vừa nhúng vào nước, số % trên Web lập tức nhảy vọt lên cao (> 75-85%). Khi rút ra lau khô, số % tụt nhanh về mốc khô (10-20%).\n• CẢM BIẾN HỎNG: Số % trên Web đứng im bất động hoặc chỉ thay đổi rất ít dù đã nhúng vào nước (cảm biến bị liệt hoặc đứt dây tín hiệu)."),

        ("Bài kiểm tra 2: Độ ổn định tín hiệu (Không nhảy số loạn)",
         "Để que cảm biến cố định trong can nước hoặc ngoài không khí trong vòng 1 phút, không cử động que.",
         "• BÌNH THƯỜNG: Con số % trên Web đứng yên hoặc chỉ dao động rất nhẹ trong khoảng ±1% đến ±2%.\n• BẤT THƯỜNG: Con số trên Web nhảy giật cục loạn xạ liên tục (ví dụ đang 20% nhảy vọt lên 80% rồi tụt về 5%). Nguyên nhân do lỏng dây mass GND hoặc giắc nối bị chập chờn."),

        ("Bài kiểm tra 3: Xác định đúng que cắm cho từng chậu cây",
         "Cầm lần lượt từng que cảm biến nhúng vào nước để nhận diện chính xác.",
         "• Cầm que số 1 nhúng nước -> Trên Web thấy ô 'Cảm biến 1' nhảy số.\n• Cầm que số 2 nhúng nước -> Trên Web thấy ô 'Cảm biến 2' nhảy số.\n-> Dùng bút dạ hoặc băng dính dán nhãn phân biệt từng que để cắm đúng vào chậu cây tương ứng, tránh cắm nhầm hàng cây."),

        ("Bài kiểm tra 4: Kiểm tra độ ngấm nước thực tế ngoài đất",
         "Cắm que đo sâu vào chậu đất khô, sau đó bật bơm tưới nước nhỏ giọt vào chậu.",
         "• BÌNH THƯỜNG: Khi nước tưới ngấm dần xuống rễ, số % trên Web tăng dần đều đặn (từ 20% -> 30% -> 45% -> 60%).\n• BẤT THƯỜNG: Nước đã ướt đẫm bề mặt chậu nhưng trên Web vẫn báo khô hạn (< 15%). Nguyên nhân do đất quanh que bị rỗng xốp, xuất hiện túi khí cách ly bản cực.")
    ]

    for idx, (tenbai, cachlam, ketluan) in enumerate(test_data):
        row = tbl_test.add_row()
        row.cells[0].paragraphs[0].add_run(tenbai)
        row.cells[1].paragraphs[0].add_run(cachlam)
        row.cells[2].paragraphs[0].add_run(ketluan)
        bg = "F8FAFC" if idx % 2 == 1 else "FFFFFF"
        format_row(row, is_header=False, bg_color=bg)

    set_table_borders(tbl_test)

    p_sp = doc.add_paragraph()
    p_sp.paragraph_format.space_before = Pt(4)
    p_sp.paragraph_format.space_after = Pt(4)

    # 4.4 Lưu ý thi công bảo vệ que cảm biến ngoài trời
    h2 = doc.add_heading("4.4 Các lưu ý thực tế khi cắm que cảm biến ngoài vườn", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("1. ")
    r = p.add_run("Bọc keo chống nước phần bo mạch phía trên (BẮT BUỘC THỰC HIỆN): ")
    r.bold = True
    p.add_run("Cảm biến độ ẩm dạng mạch in chỉ có phần lưỡi bên dưới là chịu được nước. Phần đầu phía trên có gắn các linh kiện dán nhỏ và chân cắm dây nếu bị nước mưa hoặc sương đọng ngấm vào sẽ gây rò điện và hỏng cảm biến ngay. ")
    r_tip = p.add_run("Cách xử lý: ")
    r_tip.bold = True
    p.add_run("Dùng súng bắn keo nến hoặc keo silicon bọc kín hoàn toàn toàn bộ phần linh kiện phía trên và chân giắc nối, sau đó lồng ống màng co nhiệt và hơ nóng bọc kín trước khi mang ra vườn cắm.\n2. ")
    r = p.add_run("Nén nhẹ đất xung quanh que đo: ")
    r.bold = True
    p.add_run("Sau khi cắm que ngập toàn bộ phần lưỡi đo xuống đất, dùng tay ấn nhẹ lớp đất xung quanh để đất tiếp xúc sát hoàn toàn với que đo, triệt tiêu các kẽ hở không khí.\n3. ")
    r = p.add_run("Vị trí và độ sâu cắm que đo: ")
    r.bold = True
    p.add_run("Cắm que cách gốc cây khoảng 7 đến 10 cm, cắm thẳng đứng xuống độ sâu từ 10 đến 15 cm ngang với tầng rễ tập trung hút nước của cây.\n4. ")
    r = p.add_run("Bảo vệ bề mặt lưỡi đo: ")
    r.bold = True
    p.add_run("Không dùng dao cạo hoặc vật sắc nhọn chà xát làm xước lớp sơn đen bảo vệ bên ngoài lưỡi cảm biến.")

    add_callout_box(doc, "TỔNG KẾT HIỆU CHỈNH QUA GIAO DIỆN WEB",
                    "Hiệu chỉnh cảm biến độ ẩm đất đối với người dùng không phải là thao tác nạp phần mềm phức tạp, mà đơn giản là: Quan sát con số % thực tế lúc Khô (ngoài không khí) và lúc Ướt (trong can nước) trên giao diện Web, sau đó cài đặt ngưỡng bật/tắt bơm tương ứng trên trang Cấu hình Web. Phương pháp này trực quan, nhanh chóng và ai cũng có thể làm được.",
                    box_type="tip")

    # --------------------------------------------------------------------------
    # CHƯƠNG 5: HƯỚNG DẪN SỬ DỤNG VÀ VẬN HÀNH HỆ THỐNG QUA GIAO DIỆN WEB
    # --------------------------------------------------------------------------
    h1 = doc.add_heading("CHƯƠNG 5: HƯỚNG DẪN SỬ DỤNG & QUY TRÌNH VẬN HÀNH QUA GIAO DIỆN WEB", level=1)
    h1.paragraph_format.space_before = Pt(14)
    h1.paragraph_format.space_after = Pt(6)
    for r in h1.runs:
        r.font.name = "Arial"
        r.font.size = Pt(13)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x0B, 0x25, 0x45)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Toàn bộ việc vận hành trạm tưới thông minh hằng ngày được thực hiện vô cùng thuận tiện: Người dùng chỉ cần cầm điện thoại hoặc ngồi bên máy tính, mở trang Web điều khiển là có thể nắm bắt mọi diễn biến của trạm tưới ngoài vườn cây:")

    h2 = doc.add_heading("5.1 Quy trình bật nguồn và kiểm tra trạng thái vật lý tại tủ điều khiển", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("1. ")
    r = p.add_run("Kiểm tra nước đầu nguồn: ")
    r.bold = True
    p.add_run("Mở van khóa tay từ bồn cấp nước, đảm bảo bồn chứa còn nước và phao nổi ở trạng thái đầy (không báo cạn).\n2. ")
    r = p.add_run("Bật điện tủ điều khiển: ")
    r.bold = True
    p.add_run("Gạt Aptomat tổng 220V bên trong tủ điều khiển lên vị trí BẬT (ON).\n3. ")
    r = p.add_run("Nhìn đèn tín hiệu bên trong tủ để biết thiết bị hoạt động:\n")
    r.bold = True
    p.add_run("   • Đèn nguồn 12V (trên bộ nguồn tổ ong) và 5V (trên mạch giảm áp) sáng đèn cố định.\n"
              "   • Đèn LED nhỏ màu xanh trên bo mạch STM32 nhấp nháy đều đặn nhịp tim (chu kỳ 1 giây nháy 1 lần), xác nhận vi điều khiển đang xử lý bình thường.\n"
              "   • Đèn tín hiệu mạng trên mô-đun 4G nháy chậm (khoảng 2 – 3 giây nháy 1 lần), báo hiệu đã kết nối thành công sóng di động 4G LTE và đang truyền dữ liệu lên máy chủ.")

    h2 = doc.add_heading("5.2 Theo dõi và làm chủ hệ thống qua Giao diện Web HMI", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Mở trình duyệt Web (Chrome, Safari, Cốc Cốc...) trên điện thoại hoặc máy tính, truy cập vào đường dẫn giao diện quản trị:\n\n• ")
    r = p.add_run("Biểu tượng trạng thái kết nối (Online / Offline): ")
    r.bold = True
    p.add_run("Nhìn lên góc trên của giao diện Web. Nếu thấy biểu tượng tròn màu xanh lá hoặc chữ ")
    r_on = p.add_run('"Online"')
    r_on.bold = True
    p.add_run(", hệ thống đang trực tuyến thông suốt. Nếu hiện chữ ")
    r_off = p.add_run('"Offline"')
    r_off.bold = True
    p.add_run(" màu xám hoặc đỏ, hệ thống đang bị mất nguồn hoặc mất sóng 4G.\n• ")
    r = p.add_run("Bảng đồng hồ thông số môi trường trực tiếp: ")
    r.bold = True
    p.add_run("Màn hình Web hiển thị liên tục số đo nhiệt độ ngoài trời, độ ẩm không khí và 4 ô đo độ ẩm đất của từng chậu cây. Màu sắc trên web sẽ trực quan hóa trạng thái: Đất đủ ẩm (màu xanh lá) hoặc đất khô hạn cần tưới (màu vàng/đỏ).\n• ")
    r = p.add_run("Đồng hồ thời gian thực: ")
    r.bold = True
    p.add_run("Hiển thị ngày giờ thực tế của tủ điều khiển, giúp người dùng đối chiếu chính xác lịch tưới tự động.")

    h2 = doc.add_heading("5.3 Vận hành chế độ Tưới Tự động (Hệ thống tự quyết định)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Trên giao diện Web, khi công tắc chế độ đang ở trạng thái ")
    r_auto = p.add_run('"Tự động" (Auto)')
    r_auto.bold = True
    p.add_run(", người dùng hoàn toàn không cần bấm nút can thiệp. Quy trình diễn ra hoàn toàn tự động như sau:\n\n1. ")
    r = p.add_run("Khi đến giờ hẹn hoặc khi đất khô vượt ngưỡng cài đặt: ")
    r.bold = True
    p.add_run("\n   • ")
    r_web_fb = p.add_run("Phản hồi trên Giao diện Web: ")
    r_web_fb.bold = True
    p.add_run("Biểu tượng Van điện và Máy bơm của hàng cây tương ứng sẽ lập tức đổi sang màu xanh lá cây hoặc hiển thị chữ ")
    r_run_on = p.add_run('"ĐANG TƯỚI"')
    r_run_on.bold = True
    p.add_run(".\n   • ")
    r_phy_fb = p.add_run("Phản hồi ngoài thực tế tại vườn: ")
    r_phy_fb.bold = True
    p.add_run("Trong tủ điều khiển, rơ-le nhảy phát tiếng 'tách', đèn LED đỏ trên bo rơ-le bật sáng; máy bơm màng bắt đầu quay và dòng nước sạch bắt đầu phun nhỏ giọt vào đúng chậu cây cần tưới.\n\n2. ")
    r = p.add_run("Khi đã tưới đủ thời gian hoặc đất đã đạt độ ẩm yêu cầu: ")
    r.bold = True
    p.add_run("\n   • Trên giao diện Web: Biểu tượng Máy bơm và Van điện tự động tắt chuyển về trạng thái nghỉ.\n   • Ngoài thực tế tại vườn: Máy bơm dừng quay, van đóng lại, dòng nước ngắt hoàn toàn và hệ thống bước vào giai đoạn ngâm nước.")

    h2 = doc.add_heading("5.4 Thao tác điều khiển Thủ công từ xa (Khi muốn tưới thêm theo ý muốn)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Nếu người dùng muốn chủ động tưới thêm cho cây bất cứ lúc nào từ điện thoại:\n\n1. Chuyển công tắc trên giao diện Web từ ")
    r_au = p.add_run('"Tự động" (Auto)')
    r_au.bold = True
    p.add_run(" sang ")
    r_ma = p.add_run('"Thủ công" (Manual)')
    r_ma.bold = True
    p.add_run(".\n2. Nhấn nút ")
    r_btn_start = p.add_run('"Bật tưới"')
    r_btn_start.bold = True
    p.add_run(" ở hàng cây mong muốn (Hàng 1, Hàng 2 hoặc Hàng 3): Ngay lập tức trên web hiện van mở và bơm chạy; ngoài thực tế rơ-le đóng và nước chảy ngay.\n3. Khi thấy lượng nước tưới đã đủ cho chậu cây, nhấn nút ")
    r_btn_stop = p.add_run('"Tắt tưới"')
    r_btn_stop.bold = True
    p.add_run(": Máy bơm dừng quay và van đóng lại, hệ thống quay về trạng thái an toàn.")

    h2 = doc.add_heading("5.5 Nút Dừng Khẩn Cấp (Nút đỏ ESTOP - Bảo vệ an toàn tuyệt đối)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Trên giao diện Web luôn bố trí một nút bấm lớn màu đỏ mang tên ")
    r_estop_btn = p.add_run('"DỪNG KHẨN CẤP" (ESTOP)')
    r_estop_btn.bold = True
    p.add_run(":\n\n• ")
    r_when = p.add_run("Khi nào cần bấm nút này: ")
    r_when.bold = True
    p.add_run("Khi người sử dụng phát hiện sự cố bất ngờ ngoài thực địa như vỡ đường ống dẫn nước, tụt béc tưới làm xối xả nước, hoặc muốn ngắt ngay lập tức toàn bộ hệ thống.\n• ")
    r_action = p.add_run("Tác dụng bảo vệ tức thì: ")
    r_action.bold = True
    p.add_run("Ngay khi bạn bấm nút đỏ này trên điện thoại, máy chủ sẽ lập tức truyền tín hiệu khẩn cấp xuống vi điều khiển STM32 ngắt ngay lập tức động cơ máy bơm và khóa toàn bộ 3 van điện từ lại trong vòng chưa đầy 1 giây. Mọi chu trình tưới tự động đều bị tạm dừng cho đến khi người dùng kiểm tra sự cố xong và kích hoạt lại hệ thống.")

    # --------------------------------------------------------------------------
    # CHƯƠNG 6: HƯỚNG DẪN KIỂM TRA, NẠP CHƯƠNG TRÌNH & GỠ LỖI (CÁCH DEBUG)
    # --------------------------------------------------------------------------
    h1 = doc.add_heading("CHƯƠNG 6: HƯỚNG DẪN KIỂM TRA, NẠP FIRMWARE & GỠ LỖI (DEBUG)", level=1)
    h1.paragraph_format.space_before = Pt(14)
    h1.paragraph_format.space_after = Pt(6)
    for r in h1.runs:
        r.font.name = "Arial"
        r.font.size = Pt(13)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x0B, 0x25, 0x45)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Dành cho kỹ sư hoặc kỹ thuật viên phát triển phần cứng: Hệ thống tích hợp sẵn giao diện dòng lệnh tương tác trực tiếp thông qua cổng USB CDC Virtual COM Port của chip STM32:")

    h2 = doc.add_heading("6.1 Bảng lệnh tương tác qua giao diện dòng lệnh USB CDC CLI", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Kết nối cáp Micro-USB vào máy tính, mở terminal nối tiếp (tốc độ 115200 bps) và sử dụng các câu lệnh sau:")

    tbl_cmds = doc.add_table(rows=1, cols=3)
    tbl_cmds.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_cmds.autofit = False
    tbl_cmds.columns[0].width = Inches(1.3)
    tbl_cmds.columns[1].width = Inches(2.2)
    tbl_cmds.columns[2].width = Inches(3.0)

    hdr = tbl_cmds.rows[0]
    hdr.cells[0].paragraphs[0].add_run("Câu lệnh CLI")
    hdr.cells[1].paragraphs[0].add_run("Chế độ thực thi")
    hdr.cells[2].paragraphs[0].add_run("Chức năng chi tiết")
    format_row(hdr, is_header=True, bg_color="134074")

    cmd_rows = [
        ("debug (hoặc test)", "Chế độ Test Cảm biến", "Tạm dừng kết nối mô-đun 4G, liên tục quét và in thông số thô ADC, phần trăm độ ẩm 4 cảm biến đất, nhiệt độ, độ ẩm AHT30 và VPD lên terminal mỗi giây 1 lần."),
        ("normal (hoặc run)", "Chế độ Chạy thật ngoài vườn", "Khởi động mô-đun 4G LTE, kích hoạt phiên kết nối MQTTS tới broker EMQX cổng 8883 và thực thi chu trình gửi telemetry định kỳ."),
        ("status", "Chẩn đoán hệ thống", "In báo cáo toàn diện: Trạng thái đóng/ngắt máy bơm PB4, trạng thái 3 van, cường độ sóng 4G (CSQ và RSSI dBm), thời gian lịch RTC và cờ đồng bộ."),
        ("time [val]", "Đọc / Ghi thời gian RTC", "Gõ 'time' để xem giờ hệ thống; gõ 'time YYYY-MM-DD HH:MM:SS' để nạp trực tiếp ngày giờ vào RTC phần cứng."),
        ("dfu (hoặc boot)", "Nạp lại Firmware qua USB", "Ghi mã cờ 0xDEADBEEF vào thanh ghi RTC_BKP0R và thực hiện Software Reset nhảy vào ST DFU Bootloader để nạp firmware mới mà không cần thao tác nút bấm phần cứng."),
        ("reboot", "Khởi động lại phần mềm", "Thực hiện lệnh NVIC_SystemReset() khởi động lại toàn bộ vi điều khiển."),
        ("help (hoặc ?)", "Trợ giúp lệnh", "In toàn bộ danh mục các câu lệnh và cú pháp hướng dẫn trên terminal.")
    ]

    for idx, (cmd, ten, lamgi) in enumerate(cmd_rows):
        row = tbl_cmds.add_row()
        row.cells[0].paragraphs[0].add_run(cmd)
        row.cells[1].paragraphs[0].add_run(ten)
        row.cells[2].paragraphs[0].add_run(lamgi)
        bg = "F8FAFC" if idx % 2 == 1 else "FFFFFF"
        format_row(row, is_header=False, bg_color=bg)

    set_table_borders(tbl_cmds)

    p_sp = doc.add_paragraph()
    p_sp.paragraph_format.space_before = Pt(4)
    p_sp.paragraph_format.space_after = Pt(4)

    h2 = doc.add_heading("6.2 Bộ công cụ kiểm thử tự động toàn diện hai chiều (test_firmware.py)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Tập lệnh kiểm thử test_firmware.py cho phép giám sát toàn bộ luồng dữ liệu hai chiều giữa phần cứng và phần mềm máy chủ:\n\n")

    p_code = doc.add_paragraph()
    p_code.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run_c = p_code.add_run("python test_firmware.py")
    run_c.bold = True
    run_c.font.size = Pt(11)
    run_c.font.color.rgb = RGBColor(0x05, 0x96, 0x69)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Các phím tắt điều khiển nhanh trên bàn phím máy tính:\n• Phím ")
    p.add_run("1 / 2 / 3: ")
    p.add_run("Gửi lệnh điều khiển mở van Hàng 1 / 2 / 3.\n• Phím ")
    p.add_run("p: ")
    p.add_run("Bật động cơ máy bơm PB4 (áp dụng khóa liên động: chỉ bật khi có ít nhất 1 van mở).\n• Phím ")
    p.add_run("0: ")
    p.add_run("Dừng khẩn cấp toàn bộ hệ thống (ngắt bơm và đóng tất cả các van).\n• Phím ")
    p.add_run("sim: ")
    p.add_run("Kích hoạt máy trạng thái STM32 giả lập (Autonomous Simulator Engine) phục vụ kiểm thử giao diện Web HMI khi chưa kết nối bo mạch thật.\n• Phím ")
    p.add_run("sync: ")
    p.add_run("Gửi gói tin đồng bộ thời gian từ đồng hồ máy tính xuống vi điều khiển STM32.")

    # --------------------------------------------------------------------------
    # CHƯƠNG 7: BẢNG TỔNG HỢP CÁC SỰ CỐ THƯỜNG GẶP, NGUYÊN NHÂN VÀ CÁCH SỬA
    # --------------------------------------------------------------------------
    h1 = doc.add_heading("CHƯƠNG 7: BẢNG TỔNG HỢP CÁC SỰ CỐ THƯỜNG GẶP, NGUYÊN NHÂN & CÁCH SỬA", level=1)
    h1.paragraph_format.space_before = Pt(14)
    h1.paragraph_format.space_after = Pt(6)
    for r in h1.runs:
        r.font.name = "Arial"
        r.font.size = Pt(13)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x0B, 0x25, 0x45)

    # 7.1 Hướng dẫn tự kiểm tra và xử lý sự cố thông thường
    h2 = doc.add_heading("7.1 Hướng dẫn tự kiểm tra và xử lý các sự cố thông thường (Người dùng tự thực hiện)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    # NGUYÊN TẮC VÀNG SỐ 1
    add_callout_box(doc, "NGUYÊN TẮC VÀNG SỐ 1 KHI GẶP SỰ CỐ: KHỞI ĐỘNG LẠI NGUỒN TỔNG TRƯỚC TIÊN",
                    "Đối với hầu hết các sự cố như hệ thống bị mất kết nối mạng, giao diện Web báo Offline, không nhận lệnh điều khiển, hoặc hệ thống hoạt động bất thường:\n\n"
                    "1. Thao tác ưu tiên hàng đầu: Tắt Aptomat nguồn tổng (ngắt điện 220V vào tủ điều khiển) hoặc rút phích cắm nguồn điện.\n"
                    "2. Chờ khoảng 10 – 15 giây để toàn bộ tụ điện bên trong các bo mạch xả sạch điện áp dư thừa.\n"
                    "3. Bật lại Aptomat nguồn tổng và chờ khoảng 30 – 60 giây để hệ thống tự khởi tạo lại: Vi điều khiển STM32 nạp lại chương trình, mô-đun 4G dò lại trạm sóng viễn thông và tự động tái kết nối lại máy chủ Web.\n\n"
                    "Thao tác khởi động lại nguồn tổng giải quyết được hơn 80% các trường hợp lỗi treo truyền thông tạm thời. Chỉ khi đã khởi động lại nguồn tổng mà hệ thống vẫn không thể tự phục hồi, người dùng mới tiến hành kiểm tra chi tiết theo bảng tra cứu dưới đây.",
                    box_type="warning")

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(6)
    p.add_run("Bảng tổng hợp chi tiết các hiện tượng sự cố thông thường, nguyên nhân kỹ thuật và các bước tự xử lý thực địa:")

    tbl_trouble = doc.add_table(rows=1, cols=3)
    tbl_trouble.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_trouble.autofit = False
    tbl_trouble.columns[0].width = Inches(1.8)
    tbl_trouble.columns[1].width = Inches(2.2)
    tbl_trouble.columns[2].width = Inches(2.5)

    hdr = tbl_trouble.rows[0]
    hdr.cells[0].paragraphs[0].add_run("Triệu chứng sự cố")
    hdr.cells[1].paragraphs[0].add_run("Nguyên nhân kỹ thuật")
    hdr.cells[2].paragraphs[0].add_run("Quy trình xử lý khắc phục")
    format_row(hdr, is_header=True, bg_color="134074")

    trouble_data = [
        ("Mô-đun 4G không kết nối mạng (Giao diện Web báo 'Offline')",
         "1. Chân tiếp xúc của khay cắm thẻ SIM bị lỏng (do rung lắc, bám bụi bẩn hoặc oxy hóa lá đồng).\n2. Thẻ SIM hết tiền, hết gói cước data 4G hoặc bị nhà mạng khóa chiều.\n3. Đầu ren nối ăng-ten 4G ngoài trời bị lỏng hoặc đặt ở vùng lõm mất sóng.",
         "1. Tháo thẻ SIM ra vệ sinh và gắn lại: Cần phân biệt rõ: Thao tác này là nhẹ nhàng tháo THẺ SIM NHỎ ra khỏi khe cắm khay SIM, tuyệt đối KHÔNG PHẢI tháo bo mạch mô-đun 4G. Dùng khăn mềm khô lau sạch bề mặt lá đồng rồi gắn chặt lại thẻ SIM vào đúng khay theo đúng chiều khớp.\n2. Lắp thử thẻ SIM vào điện thoại để kiểm tra số dư tài khoản, gia hạn gói cước data 4G và thử truy cập mạng.\n3. Kiểm tra vặn chặt đầu ren ốc ăng-ten 4G và đưa ăng-ten lên vị trí cao, thoáng sóng."),

        ("Cảm biến độ ẩm đất đọc sai (báo 0%, 100% liên tục hoặc nhảy số bất thường)",
         "1. Nước mưa hoặc hơi ẩm ngấm vào phần bo mạch điện tử phía trên que đo làm rò điện chân linh kiện dán SMD.\n2. Sử dụng que đo cảm biến điện dung mạch in giá rẻ: Bản cực dễ bị trôi thông số, suy giảm độ nhạy và bị ăn mòn sau thời gian cắm trong đất ẩm.\n3. Đất quanh que đo bị tơi xốp, xuất hiện túi khí rỗng không tiếp xúc với bản cực.\n4. Chưa ghi nhận đúng mốc Khô/Ướt thực tế trên giao diện Web.",
         "1. Rút que cảm biến lên, dùng máy sấy làm khô bo mạch phía trên. Quét keo silicon hoặc lồng ống co nhiệt bọc kín hoàn toàn phần mạch điện tử phía trên để chống nước tuyệt đối.\n2. Nén nhẹ đất xung quanh que đo để triệt tiêu túi khí.\n3. Xem lại Chương 4 để ghi lại mốc % Khô/Ướt trên Web và cài đặt lại ngưỡng bật/tắt bơm.\n4. Đề xuất nâng cấp phần cứng: Nếu muốn hệ thống đo đạc chính xác tuyệt đối và bền bỉ trong nhiều năm ngoài trời mà không lo hỏng hóc hay trôi thông số, khuyến nghị nâng cấp thay thế sang Cảm biến độ ẩm đất dạng que đo kim loại công nghiệp (loại que thép không gỉ SUS316 đúc khối chuẩn kháng nước IP68, sử dụng giao thức truyền thông công nghiệp RS485 Modbus-RTU hoặc cảm biến điện trở công nghiệp). Dòng cảm biến này có giá thành cao hơn que mạch in thông thường nhưng hoạt động vô cùng ổn định và không sợ ngấm nước hư hỏng."),

        ("Đồng hồ thời gian thực RTC bị lệch giờ hoặc sai giờ",
         "1. Khi mới cúp điện bật lại, mô-đun 4G chưa kịp lấy giờ chuẩn từ trạm sóng viễn thông.\n2. Mất điện kéo dài làm pin CMOS nuôi thạch anh RTC bị yếu.",
         "1. Thao tác nhanh và tiện nhất: Đảm bảo thiết bị đang Online, chỉ cần truy cập vào giao diện Web và bấm nút 'Đồng bộ thời gian' (Sync Time). Máy chủ sẽ lập tức truyền gói tin thời gian chính xác xuống vi điều khiển STM32.\n2. Sau khi có kết nối mạng 4G ổn định, nếu không bấm nút thì hệ thống cũng sẽ tự động đồng bộ lại giờ mạng."),

        ("Máy bơm không khởi động dù trên Web đã bấm bật",
         "1. Khóa an toàn chống quá áp đang kích hoạt do cả 3 van điện đều đang đóng (quy tắc bảo vệ ống dẫn).\n2. Bồn nước bị cạn làm công tắc phao từ ngắt mạch bảo vệ máy bơm chạy khô.\n3. Lỏng dây tín hiệu kích rơ-le số 1 (chân PB4) hoặc mất nguồn 12V nuôi bơm.",
         "1. Mở ít nhất 1 van điện từ trước khi bật bơm (hệ thống tự động mở van trước khi bơm chạy).\n2. Bơm thêm nước vào bồn chứa hoặc vệ sinh phao từ chống kẹt cặn bẩn.\n3. Nhìn đèn LED chỉ thị trên bo rơ-le kênh số 1 xem có sáng đỏ khi nhận lệnh hay không."),

        ("Cảm biến nhiệt ẩm không khí AHT30 báo mất kết nối",
         "1. Cắm lộn dây tín hiệu SDA (chân PB7) và SCL (chân PB6).\n2. Chân giắc cắm cảm biến bị đọng ẩm hoặc lỏng tiếp xúc.",
         "1. Kiểm tra lại đúng sơ đồ cắm dây PB6 vào chân SCL, PB7 vào chân SDA.\n2. Rút giắc cắm cảm biến, vệ sinh sạch bụi ẩm rồi cắm chặt lại."),

        ("Sập nguồn tủ điều khiển khi động cơ bơm vừa khởi động",
         "1. Dòng khởi động tức thời (Inrush current) của máy bơm lớn vượt quá công suất chịu tải của bộ nguồn tổ ong.\n2. Chập mạch hoặc kẹt rác cơ khí trong cánh bơm.",
         "1. Nâng cấp bộ nguồn tổ ong 12V DC lên loại công suất định mức tối thiểu 12V 5A hoặc 12V 10A chính hãng.\n2. Kiểm tra quay nhẹ trục cánh bơm xem có bị kẹt rác hay không."),

        ("Nước tiếp tục rò rỉ qua đầu béc khi van điện từ đã đóng",
         "1. Cặn cát, rác bẩn làm kênh màng cao su đóng mở của van điện từ.\n2. Hiện tượng xi-phông tự chảy do bồn chứa đặt ở vị trí quá cao so với béc tưới.",
         "1. Tháo nắp van điện từ, vệ sinh sạch cặn cát bên trong màng van rồi siết chặt lại.\n2. Lắp đặt van phá chân không (chống xi-phông) và lắp thêm cốc lọc đĩa ở đầu nguồn nước.")
    ]

    for idx, (hientuong, nguyennhan, cachsua) in enumerate(trouble_data):
        row = tbl_trouble.add_row()
        row.cells[0].paragraphs[0].add_run(hientuong)
        row.cells[1].paragraphs[0].add_run(nguyennhan)
        row.cells[2].paragraphs[0].add_run(cachsua)
        bg = "F8FAFC" if idx % 2 == 1 else "FFFFFF"
        format_row(row, is_header=False, bg_color=bg)

    set_table_borders(tbl_trouble)

    p_sp = doc.add_paragraph()
    p_sp.paragraph_format.space_before = Pt(6)
    p_sp.paragraph_format.space_after = Pt(4)

    # 7.2 DANH MỤC CÁC SỰ CỐ BẮT BUỘC PHẢI GỌI KỸ THUẬT VIÊN
    h2 = doc.add_heading("7.2 Danh mục các sự cố nghiêm trọng BẮT BUỘC PHẢI GỌI KỸ THUẬT VIÊN ĐẾN SỬA CHỮA TRỰC TIẾP", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    add_callout_box(doc, "CẢNH BÁO AN TOÀN PHẦN CỨNG & NGUY CƠ HỎNG MẠCH CHUYÊN SÂU",
                    "Đối với các sự cố phần cứng phức tạp liên quan đến vi mạch bán dẫn, lỗi chập cháy điện áp, hoặc sai lệch tín hiệu tầng sâu, người sử dụng TUYỆT ĐỐI KHÔNG TỰ Ý DÙNG MỎ HÀN, ĐO NỐI TẮT DÂY HOẶC THÁO GỠ CÁC VI MẠCH BÊN TRONG BO MẠCH ĐIỀU KHIỂN. Việc can thiệp không đúng kỹ thuật có thể phá hỏng hoàn toàn vi điều khiển STM32, gây chập cháy lan truyền sang toàn bộ các cảm biến và cơ cấu chấp hành, hoặc gây nguy cơ điện giật nguy hiểm từ nguồn điện lưới 220V AC.\n\n"
                    "HÀNH ĐỘNG BẮT BUỘC: Lập tức gạt Aptomat tổng ngắt toàn bộ nguồn điện cấp vào tủ điều khiển, giữ nguyên hiện trạng thiết bị và liên hệ ngay với kỹ thuật viên để được kiểm tra, đo đạc bằng thiết bị chuyên dụng và thay thế linh kiện chính hãng tại trạm.",
                    box_type="danger")

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(6)
    p.add_run("Bảng tổng hợp chi tiết các sự cố nghiêm trọng bắt buộc phải có kỹ thuật viên đến kiểm tra và xử lý trực tiếp:")

    tbl_tech = doc.add_table(rows=1, cols=3)
    tbl_tech.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_tech.autofit = False
    tbl_tech.columns[0].width = Inches(1.8)
    tbl_tech.columns[1].width = Inches(2.2)
    tbl_tech.columns[2].width = Inches(2.5)

    hdr_tech = tbl_tech.rows[0]
    hdr_tech.cells[0].paragraphs[0].add_run("Hiện tượng sự cố & Dấu hiệu nhận biết")
    hdr_tech.cells[1].paragraphs[0].add_run("Nguyên nhân kỹ thuật tầng sâu")
    hdr_tech.cells[2].paragraphs[0].add_run("Lý do không tự sửa & Quy trình kỹ thuật viên xử lý")
    format_row(hdr_tech, is_header=True, bg_color="134074")

    tech_data = [
        ("1. Bật nguồn nhưng đèn LED trên STM32 không nhấp nháy (LED PC13 tắt ngấm hoặc sáng đơ)",
         "• Mạch nguồn hạ áp 5V/3.3V cấp vào chip STM32 bị cháy hỏng.\n• Vi điều khiển bị chết do sốc điện áp hoặc sét lan truyền.\n• Đứt mạch dao động thạch anh ngoài hoặc lỗi bộ nhớ Flash vi điều khiển khiến chip không thể thực thi chương trình.",
         "• Người dùng không có thiết bị đo và mạch nạp.\n• Kỹ thuật viên sẽ dùng đồng hồ VOM/Oscilloscope đo kiểm tra các đường nguồn lõi, dùng mạch nạp ST-Link nạp lại firmware hoặc thay thế bo mạch vi điều khiển STM32 mới."),

        ("2. Bật nguồn nhưng đèn tín hiệu trên mô-đun SIM 4G hoàn toàn không sáng / không nháy",
         "• Mạch giảm áp xung Buck 12V - 3.8V bị hỏng ngõ ra (cháy cuộn cảm hoặc nổ diode xung).\n• Đứt đường mạch cấp nguồn VBAT cho mô-đun 4G.\n• Mô-đun Quectel EC600N bị chập mạch linh kiện công suất RF bên trong.",
         "• Người dùng không thể tự hàn sửa mạch nguồn xung dán SMD.\n• Kỹ thuật viên sẽ đo kiểm tra điện áp đường nguồn VBAT (phải đạt từ 3.8V đến 4.2V), thay thế mạch Buck hạ áp hoặc thay thế cụm mô-đun 4G EC600N chuyên dụng."),

        ("3. Mô-đun 4G có nháy đèn nhưng hệ thống vĩnh viễn không kết nối mạng (Web báo 'Offline' kéo dài)",
         "• Đã khởi động lại nguồn tổng, đã tháo SIM thử vào điện thoại thấy gói cước data 4G vẫn chạy tốt, đã cắm lại khay SIM chắc chắn nhưng Web vẫn báo Offline.\n• Đứt ngầm lõi cáp đồng trục ăng-ten 4G ngoài trời.\n• Hỏng tầng thu phát sóng RF cao tần hoặc hỏng IC đệm chuyển mức logic TXB0108 làm gián đoạn kênh UART giữa STM32 và EC600N.",
         "• Cần phần mềm chẩn đoán chuyên dụng.\n• Kỹ thuật viên sẽ cắm cáp chẩn đoán USB đọc log tập lệnh AT Commands, đo kiểm tra tín hiệu xung UART trên các chân TX/RX, đo độ suy hao cáp ăng-ten và thay thế linh kiện vi mạch bị lỗi."),

        ("4. Cảm biến độ ẩm đất đọc sai nghiêm trọng, nhảy số liên tục với biên độ lớn (sai lệch giá trị nhiều)",
         "• Trên Web số % nhảy loạn xạ cực nhanh (ví dụ từ 5% nhảy vọt lên 95% rồi tụt về 10% trong vài giây), hoặc tất cả 4 cảm biến đồng loạt báo 0% hoặc 100% không đổi dù đất bình thường.\n• Đứt ngầm hoặc hở mạch đường mass tham chiếu chung GND trên bo mạch.\n• Rò điện áp cao từ đường động lực 12V sang chân analog.\n• Hỏng khối ADC trên chip STM32 hoặc ngấm nước làm cháy IC dao động NE555 bên trong que đo.",
         "• Cần kiểm tra lại toàn diện hệ thống mạch mass Star Topology và đường tín hiệu analog.\n• Kỹ thuật viên sẽ đo điện áp tham chiếu ADC, kiểm tra chống nhiễu ghép kênh, thay thế que đo mới hoặc thi công nâng cấp thay thế sang Cảm biến độ ẩm dạng que đo kim loại công nghiệp RS485 Modbus-RTU chống nước IP68."),

        ("5. Cảm biến nhiệt ẩm không khí AHT30 báo mất kết nối vĩnh viễn (DISCONNECTED) trên Web",
         "• Màn hình Web luôn hiển thị dấu gạch ngang '--' hoặc báo mất kết nối dù đã cắm chặt giắc.\n• Treo cứng đường truyền số I2C (I2C Bus Lockup do chân SDA hoặc SCL bị chập xuống mức thấp).\n• Chết IC cảm biến AHT30 ngoài trời do ngấm ẩm lâu ngày hoặc xung sét lan truyền.",
         "• Người dùng không thể can thiệp đường bus số.\n• Kỹ thuật viên sẽ đo điện áp bus I2C (đạt 3.3V khi nghỉ), kích xung giải phóng bus kẹt hoặc thay thế đầu cảm biến AHT30 mới."),

        ("6. Lỗi cơ cấu chấp hành công suất (Bơm hoặc Van không chạy dù rơ-le đóng, Aptomat tự nhảy, có mùi khét)",
         "• Trên Web bấm bật tưới thấy đèn rơ-le sáng đỏ và nghe tiếng 'tách' nhưng bơm không quay, van không mở.\n• Vừa gạt Aptomat lên là Aptomat lập tức nhảy sập nguồn ngay tức thì.\n• Phát hiện mùi khét, bốc khói hoặc tia lửa điện trong tủ kỹ thuật.\n• Chập cháy cuộn dây van điện từ, kẹt cháy động cơ bơm hoặc ngắn mạch nguồn tổ ong 12V.",
         "• NGUY HIỂM CHÁY NỔ & ĐIỆN GIẬT: Người dùng tuyệt đối KHÔNG chạm tay vào mạch, ngắt Aptomat tổng ngay lập tức.\n• Kỹ thuật viên sẽ đo thông mạch tìm điểm ngắn mạch, thay thế cuộn van / máy bơm màng hoặc thay mới bộ nguồn tổ ong công nghiệp.")
    ]

    for idx, (hientuong, nguyennhan, quytrinh) in enumerate(tech_data):
        row = tbl_tech.add_row()
        row.cells[0].paragraphs[0].add_run(hientuong)
        row.cells[1].paragraphs[0].add_run(nguyennhan)
        row.cells[2].paragraphs[0].add_run(quytrinh)
        bg = "F8FAFC" if idx % 2 == 1 else "FFFFFF"
        format_row(row, is_header=False, bg_color=bg)

    set_table_borders(tbl_tech)

    p_sp = doc.add_paragraph()
    p_sp.paragraph_format.space_before = Pt(4)
    p_sp.paragraph_format.space_after = Pt(4)

    # --------------------------------------------------------------------------
    # CHƯƠNG 8: QUY TRÌNH BẢO DƯỠNG ĐỊNH KỲ HỆ THỐNG & DUY TRÌ MÁY CHỦ CLOUD VPS
    # --------------------------------------------------------------------------
    h1 = doc.add_heading("CHƯƠNG 8: QUY TRÌNH BẢO DƯỠNG ĐỊNH KỲ HỆ THỐNG & DUY TRÌ MÁY CHỦ CLOUD VPS", level=1)
    h1.paragraph_format.space_before = Pt(14)
    h1.paragraph_format.space_after = Pt(6)
    for r in h1.runs:
        r.font.name = "Arial"
        r.font.size = Pt(13)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x0B, 0x25, 0x45)

    # 8.1 Bảo dưỡng phần cứng thực địa
    h2 = doc.add_heading("8.1 Lịch bảo dưỡng định kỳ thiết bị phần cứng tại trạm điều khiển ngoài thực địa", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Để đảm bảo trạm điều khiển hoạt động bền bỉ và liên tục trong nhiều mùa vụ canh tác, người vận hành cần tuân thủ lịch kiểm tra và bảo dưỡng định kỳ hằng tháng sau:\n\n1. ")
    r = p.add_run("Vệ sinh cốc lọc đĩa thủy lực đầu nguồn: ")
    r.bold = True
    p.add_run("Tháo cốc lọc đĩa đầu nguồn để xịt rửa sạch cặn cát, rác bẩn, rong rêu và phù sa lắng đọng. Nước sạch là điều kiện tiên quyết để bảo vệ màng cao su van điện từ không bị kẹt kênh và chống tắc nghẽn các đầu béc tưới nhỏ giọt.\n2. ")
    r = p.add_run("Kiểm tra cơ học que cảm biến độ ẩm đất: ")
    r.bold = True
    p.add_run("Kiểm tra xung quanh gốc cây xem đất có bị xói mòn làm trơ bản cực cảm biến ra ngoài không khí hay không. Cắm sâu lại ngập lưỡi đo nếu bị hở và nén nhẹ đất xung quanh que đo để triệt tiêu túi khí.\n3. ")
    r = p.add_run("Thay thế túi hút ẩm trong tủ điều khiển: ")
    r.bold = True
    p.add_run("Thay mới các túi hạt hút ẩm Silicagel bên trong hộp kỹ thuật IP65 để đảm bảo môi trường vi khí hậu trong tủ luôn khô ráo, chống oxy hóa chân cắm và bảo vệ vi mạch vi điều khiển khỏi hơi ẩm nông nghiệp.\n4. ")
    r = p.add_run("Kiểm tra gói cước SIM di động 4G: ")
    r.bold = True
    p.add_run("Duy trì cước phí viễn thông và kiểm tra hạn sử dụng của gói data 4G nhằm đảm bảo đường truyền dữ liệu không dây từ trạm tưới lên máy chủ không bị nhà mạng ngắt quãng.")

    p_sp = doc.add_paragraph()
    p_sp.paragraph_format.space_before = Pt(4)
    p_sp.paragraph_format.space_after = Pt(4)

    # 8.2 Quy trình kiểm tra và đóng phí duy trì máy chủ VPS trên vps1k.net
    h2 = doc.add_heading("8.2 Quy trình kiểm tra và đóng phí duy trì máy chủ đám mây (Cloud VPS trên vps1k.net)", level=2)
    h2.paragraph_format.space_before = Pt(8)
    h2.paragraph_format.space_after = Pt(4)
    for r in h2.runs:
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x13, 0x40, 0x74)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Toàn bộ nền tảng phần mềm quản trị trạm tưới (bao gồm: Máy chủ môi giới MQTT Broker EMQX, Cơ sở dữ liệu và Giao diện Web HMI) được lưu trữ và vận hành liên tục 24/7 trên Máy chủ ảo Cloud VPS thuê tại nhà cung cấp ")
    r_vps = p.add_run("vps1k.net")
    r_vps.bold = True
    p.add_run(". Nếu máy chủ VPS bị quá hạn đóng phí duy trì, nhà cung cấp sẽ tự động tạm khóa (Suspended) hoặc thu hồi máy chủ, dẫn đến hệ thống bị mất kết nối hoàn toàn trên Web và người dùng không thể giám sát hay điều khiển từ xa.\n\nNgười quản lý hệ thống cần theo dõi và duy trì thanh toán phí gia hạn định kỳ theo các thông tin và quy trình dưới đây:")

    # Bảng thông tin tài khoản dịch vụ VPS
    tbl_vps = doc.add_table(rows=5, cols=2)
    tbl_vps.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_vps.autofit = False
    tbl_vps.columns[0].width = Inches(2.4)
    tbl_vps.columns[1].width = Inches(4.1)

    vps_info = [
        ("Cổng quản lý máy chủ", "https://vps1k.net (Mục Khách hàng / Đăng nhập)"),
        ("Tài khoản Email đăng ký dịch vụ (Do quản trị viên tự điền):", "[ .................................................................................... ]"),
        ("Mật khẩu đăng nhập cổng VPS:", "[ .................................................................................... ]"),
        ("Địa chỉ IP máy chủ Cloud VPS:", "[ .................................................................................... ]"),
        ("Chu kỳ thanh toán phí dịch vụ:", "Hằng tháng / Hằng quý / Hằng năm (Theo gói cước đã đăng ký)")
    ]

    for idx, (label, val) in enumerate(vps_info):
        row = tbl_vps.rows[idx]
        row.cells[0].paragraphs[0].add_run(label)
        row.cells[1].paragraphs[0].add_run(val)
        bg = "F0F4F8" if idx % 2 == 0 else "FFFFFF"
        format_row(row, is_header=False, bg_color=bg)
        row.cells[0].paragraphs[0].runs[0].font.bold = True

    set_table_borders(tbl_vps)

    p_sp = doc.add_paragraph()
    p_sp.paragraph_format.space_before = Pt(4)
    p_sp.paragraph_format.space_after = Pt(4)

    # Hướng dẫn kiểm tra trên Web vps1k.net
    h3_web = doc.add_heading("A. Hướng dẫn kiểm tra hóa đơn cần đóng / đã đóng trực tiếp trên trang Web vps1k.net", level=3)
    h3_web.paragraph_format.space_before = Pt(6)
    h3_web.paragraph_format.space_after = Pt(3)
    for r in h3_web.runs:
        r.font.name = "Arial"
        r.font.size = Pt(10.5)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x06, 0x5F, 0x46)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("1. ")
    r = p.add_run("Bước 1 — Truy cập và Đăng nhập:\n")
    r.bold = True
    p.add_run("   • Mở trình duyệt Web (Chrome, Cốc Cốc, Safari...), truy cập vào địa chỉ ")
    p.add_run("https://vps1k.net")
    p.add_run(".\n   • Bấm vào nút ")
    r_dn = p.add_run('"Đăng nhập"')
    r_dn.bold = True
    p.add_run(" hoặc biểu tượng tài khoản khách hàng, sau đó nhập địa chỉ Email đã đăng ký và mật khẩu của bạn.\n"
              "2. ")
    r = p.add_run("Bước 2 — Kiểm tra tình trạng Dịch vụ Máy chủ (Services):\n")
    r.bold = True
    p.add_run("   • Vào mục ")
    r_sv = p.add_run('"Dịch vụ của tôi" (My Services / Services)')
    r_sv.bold = True
    p.add_run(": Xem gói Cloud VPS đang thuê cho trạm tưới.\n"
              "   • Nếu trạng thái hiển thị ")
    r_act = p.add_run('"Đang hoạt động" (Active)')
    r_act.bold = True
    p.add_run(" màu xanh lá: Máy chủ đang vận hành bình thường.\n"
              "   • Nếu trạng thái hiển thị ")
    r_susp = p.add_run('"Tạm ngưng" (Suspended)')
    r_susp.bold = True
    p.add_run(" màu đỏ hoặc vàng: Máy chủ đã bị tạm khóa do quá hạn thanh toán hóa đơn. Cần thanh toán ngay lập tức để hệ thống tự động mở lại dịch vụ.\n"
              "3. ")
    r = p.add_run("Bước 3 — Kiểm tra danh sách Hóa đơn (Invoices / Billing):\n")
    r.bold = True
    p.add_run("   • Bấm vào mục ")
    r_bill = p.add_run('"Hóa đơn" (Invoices)')
    r_bill.bold = True
    p.add_run(" trên thanh điều hướng:\n"
              "   • ")
    r_unp = p.add_run("Hóa đơn CẦN ĐÓNG (Chưa thanh toán - Unpaid): ")
    r_unp.bold = True
    p.add_run("Nếu có hóa đơn hiển thị nhãn màu đỏ/vàng ")
    r_unp_lb = p.add_run('"Chưa thanh toán" (Unpaid)')
    r_unp_lb.bold = True
    p.add_run(", kèm theo Số tiền cần thanh toán và Ngày hết hạn (Due Date): Người dùng bấm trực tiếp vào mã hóa đơn đó để xem chi tiết. Màn hình sẽ hiển thị mã quét ")
    r_qr = p.add_run("VietQR")
    r_qr.bold = True
    p.add_run(" và thông tin chuyển khoản ngân hàng (gồm Số tài khoản, Ngân hàng và Cú pháp nội dung chuyển khoản bắt buộc). Bạn chỉ cần mở ứng dụng ngân hàng trên điện thoại quét mã QR và xác nhận chuyển tiền.\n"
              "   • ")
    r_pd = p.add_run("Hóa đơn ĐÃ ĐÓNG (Đã thanh toán - Paid): ")
    r_pd.bold = True
    p.add_run("Sau khi chuyển khoản thành công từ 1 đến 3 phút, hệ thống tự động gạch nợ. Làm mới lại trang web (F5), hóa đơn sẽ chuyển sang trạng thái ")
    r_pd_lb = p.add_run('"Đã thanh toán" (Paid)')
    r_pd_lb.bold = True
    p.add_run(" màu xanh lá cây, xác nhận máy chủ đã được gia hạn thêm chu kỳ mới an toàn.")

    # Hướng dẫn kiểm tra qua Gmail
    h3_mail = doc.add_heading("B. Hướng dẫn kiểm tra hóa đơn và thông báo gia hạn qua hộp thư Gmail", level=3)
    h3_mail.paragraph_format.space_before = Pt(6)
    h3_mail.paragraph_format.space_after = Pt(3)
    for r in h3_mail.runs:
        r.font.name = "Arial"
        r.font.size = Pt(10.5)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x06, 0x5F, 0x46)

    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(4)
    p.add_run("Hệ thống máy chủ vps1k.net luôn tự động gửi email thông báo nhắc cước trước ngày hết hạn (thường gửi trước 7 ngày, 3 ngày và vào ngày hết hạn) vào địa chỉ Gmail đăng ký. Cách kiểm tra như sau:\n\n"
              "1. ")
    r = p.add_run("Bước 1: ")
    r.bold = True
    p.add_run("Đăng nhập vào ứng dụng hoặc trang Web Gmail bằng tài khoản Email đã đăng ký thuê VPS.\n"
              "2. ")
    r = p.add_run("Bước 2 (Tìm kiếm thư nhanh): ")
    r.bold = True
    p.add_run("Tại thanh tìm kiếm ở đầu trang Gmail, gõ từ khóa: ")
    r_kw = p.add_run('"vps1k" hoặc "vps1k.net" hoặc "Invoice" hoặc "Hóa đơn"')
    r_kw.bold = True
    p.add_run(" rồi nhấn Enter.\n"
              "3. ")
    r = p.add_run("Bước 3 (Phân loại các thư thông báo quan trọng):\n")
    r.bold = True
    p.add_run("   • ")
    r_m1 = p.add_run("Email thông báo hóa đơn CẦN THANH TOÁN: ")
    r_m1.bold = True
    p.add_run("Thường có tiêu đề: ")
    r_m1_sub = p.add_run('"Thông báo phát hành hóa đơn mới" hoặc "Customer Invoice" / "Service Renewal Notice"')
    r_m1_sub.bold = True
    p.add_run(". Mở thư xem số tiền cần đóng, ngày hết hạn và bấm vào đường link đính kèm trong thư để mở hóa đơn quét mã QR thanh toán nhanh chóng.\n"
              "   • ")
    r_m2 = p.add_run("Email xác nhận ĐÃ THANH TOÁN THÀNH CÔNG: ")
    r_m2.bold = True
    p.add_run("Sau khi bạn đã nạp tiền, hệ thống sẽ gửi một email xác nhận có tiêu đề: ")
    r_m2_sub = p.add_run('"Xác nhận thanh toán hóa đơn thành công" hoặc "Invoice Payment Confirmation / Receipt"')
    r_m2_sub.bold = True
    p.add_run(". Đây là bằng chứng xác nhận máy chủ đã được thanh toán cước hoàn tất và an toàn tiếp tục chạy.\n"
              "   • ")
    r_m3 = p.add_run("Lưu ý kiểm tra mục Thư Rác (Spam): ")
    r_m3.bold = True
    p.add_run("Đôi khi các email tự động từ hệ thống có thể bị bộ lọc của Google xếp nhầm vào mục ")
    r_sp = p.add_run('"Thư rác" (Spam)')
    r_sp.bold = True
    p.add_run(" hoặc ")
    r_pr = p.add_run('"Quảng cáo" (Promotions)')
    r_pr.bold = True
    p.add_run(". Nếu đến gần kỳ hạn thanh toán mà chưa thấy thư ở Hộp thư đến (Inbox), bạn hãy mở mục Spam để kiểm tra và bấm chọn ")
    r_not_sp = p.add_run('"Không phải thư rác" (Not Spam)')
    r_not_sp.bold = True
    p.add_run(" để các lần sau thư được gửi thẳng vào hộp thư chính.")

    add_callout_box(doc, "HẬU QUẢ KHI QUÊN THANH TOÁN PHÍ MÁY CHỦ VPS",
                    "Nếu máy chủ Cloud VPS trên vps1k.net bị tạm khóa do quá hạn thanh toán cước:\n- Toàn bộ máy chủ MQTT Broker và dịch vụ Web HMI sẽ ngừng hoạt động ngay lập tức.\n- Giao diện Web trên điện thoại sẽ báo không thể truy cập trang (lỗi 502 Bad Gateway hoặc Connection Refused).\n- Trạm điều khiển ngoài vườn mất kênh truyền số liệu lên đám mây, người dùng không thể theo dõi từ xa hay nhận được cảnh báo.\n=> Khuyến cáo: Luôn thanh toán trước ngày hết hạn từ 3 đến 5 ngày để đảm bảo máy chủ vận hành thông suốt 24/7.",
                    box_type="warning")

    add_callout_box(doc, "KẾT LUẬN THIẾT KẾ PHẦN CỨNG",
                    "Hệ thống điều khiển tưới tự động STM32F401 kết hợp truyền thông Quectel EC600N 4G LTE được thiết kế tối ưu hóa cho môi trường nông nghiệp công nghệ cao, đảm bảo tính tự chủ vận hành hoàn toàn, độ an toàn thủy lực tuyệt đối và khả năng quản lý giám sát tin cậy từ xa qua nền tảng đám mây.",
                    box_type="tip")

    # Lưu tài liệu ra thư mục docs/ và thư mục gốc
    output_docs_path = os.path.abspath("docs/Mo_Ta_He_Thong_Dien_Tu_Tuoi_Thong_Minh_STM32.docx")
    output_root_path = os.path.abspath("Mo_Ta_He_Thong_Dien_Tu_Tuoi_Thong_Minh_STM32.docx")

    doc.save(output_docs_path)
    print(f"Đã tạo thành công file Word cập nhật tại:")
    print(f"1. {output_docs_path}")

    try:
        doc.save(output_root_path)
        print(f"2. {output_root_path}")
    except PermissionError:
        output_alt_path = os.path.abspath("Mo_Ta_He_Thong_Dien_Tu_Tuoi_Thong_Minh_STM32_Moi.docx")
        doc.save(output_alt_path)
        print(f"2. [CHÚ Ý] File '{output_root_path}' đang được mở trong Word, đã lưu bản cập nhật mới vào:\n   -> {output_alt_path}")

if __name__ == "__main__":
    build_word_document()
