import os
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import cm
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, KeepTogether
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

def generate_pdf():
    pdf_path = r"P:\prj_2026.1\IOT_HVNN_VPS_MQTT\docs\Huong_Dan_Thuat_Toan_Tuoi_Hang_C.pdf"
    
    # Register TrueType Fonts with Vietnamese support
    font_regular = r"C:\Windows\Fonts\arial.ttf"
    font_bold = r"C:\Windows\Fonts\arialbd.ttf"
    font_italic = r"C:\Windows\Fonts\ariali.ttf"
    
    pdfmetrics.registerFont(TTFont('Arial', font_regular))
    pdfmetrics.registerFont(TTFont('Arial-Bold', font_bold))
    pdfmetrics.registerFont(TTFont('Arial-Italic', font_italic))

    doc = SimpleDocTemplate(
        pdf_path,
        pagesize=A4,
        leftMargin=1.5*cm,
        rightMargin=1.5*cm,
        topMargin=1.2*cm,
        bottomMargin=1.2*cm
    )

    styles = getSampleStyleSheet()
    
    title_style = ParagraphStyle(
        'DocTitle',
        fontName='Arial-Bold',
        fontSize=15,
        leading=19,
        textColor=colors.HexColor('#0F172A'),
        alignment=1, # Center
        spaceAfter=4
    )
    
    subtitle_style = ParagraphStyle(
        'DocSubTitle',
        fontName='Arial-Italic',
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor('#475569'),
        alignment=1,
        spaceAfter=10
    )
    
    h2_style = ParagraphStyle(
        'Heading2',
        fontName='Arial-Bold',
        fontSize=11,
        leading=15,
        textColor=colors.HexColor('#1E3A8A'),
        spaceBefore=7,
        spaceAfter=3
    )

    body_style = ParagraphStyle(
        'Body',
        fontName='Arial',
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor('#1E293B'),
        spaceAfter=3
    )
    
    body_bold = ParagraphStyle(
        'BodyBold',
        fontName='Arial-Bold',
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor('#1E293B')
    )

    table_header_style = ParagraphStyle(
        'TableHeader',
        fontName='Arial-Bold',
        fontSize=8,
        leading=10.5,
        textColor=colors.white,
        alignment=1
    )

    table_cell_style = ParagraphStyle(
        'TableCell',
        fontName='Arial',
        fontSize=7.8,
        leading=10.5,
        textColor=colors.HexColor('#1E293B')
    )

    table_cell_bold = ParagraphStyle(
        'TableCellBold',
        fontName='Arial-Bold',
        fontSize=7.8,
        leading=10.5,
        textColor=colors.HexColor('#0F172A')
    )

    table_cell_center = ParagraphStyle(
        'TableCellCenter',
        fontName='Arial-Bold',
        fontSize=8.2,
        leading=11,
        alignment=1,
        textColor=colors.HexColor('#0F172A')
    )

    story = []

    # Title & Header
    story.append(Paragraph("HỆ THỐNG IoT TƯỚI NHỎ GIỌT CHÍNH XÁC - HÀNG C", title_style))
    story.append(Paragraph("Tài liệu chú giải thuật toán & thông số điều khiển đa biến bù vi khí hậu (VPD)", subtitle_style))
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#CBD5E1"), spaceAfter=8))

    # Section 1: Concept
    story.append(Paragraph("1. NGUYÊN LÝ CỐT LÕI: TƯỚI THÍCH NGHI THEO THỜI TIẾT", h2_style))
    story.append(Paragraph(
        "Khác với phương pháp truyền thống chỉ đo độ ẩm đất, <b>Hàng C</b> kết hợp đồng thời độ ẩm đất tầng rễ và "
        "nhu cầu thoát hơi nước của khí quyển thông qua chỉ số <b>VPD (Vapor Pressure Deficit — Thâm hụt áp suất hơi nước)</b> "
        "tính từ cảm biến không khí AHT30 (Nhiệt độ & Độ ẩm tương đối theo phương trình Magnus–Tetens).",
        body_style
    ))
    story.append(Paragraph(
        "• <b>Trời râm mát / mưa (VPD &lt; 1.5 kPa):</b> Không khí ẩm, cây bốc hơi chậm &rarr; Tưới theo ngưỡng định mức cơ sở, tiết kiệm nước.<br/>"
        "• <b>Trời nắng gắt, hanh khô (VPD &ge; 1.5 kPa):</b> Bầu không khí hút nước mạnh &rarr; Hệ thống tự động <b>tưới đón đầu sớm hơn (+8%)</b> "
        "và <b>tăng lượng nước (+35%)</b> để bảo vệ cây không bị sốc nhiệt giữa trưa.",
        body_style
    ))
    story.append(Spacer(1, 4))

    # Section 2: Parameters Table
    story.append(Paragraph("2. BẢNG CHÚ GIẢI 8 THÔNG SỐ CÀI ĐẶT TRÊN HMI", h2_style))
    
    headers = [
        Paragraph("Thông số", table_header_style),
        Paragraph("Giá trị", table_header_style),
        Paragraph("Giải thích ý nghĩa & vai trò vận hành", table_header_style)
    ]
    
    param_data = [
        headers,
        [
            Paragraph("Ngưỡng bật cơ sở (%)", table_cell_bold),
            Paragraph("30", table_cell_center),
            Paragraph("Độ ẩm đất trung bình giảm xuống dưới <b>30%</b> thì hệ thống tự động mở van bắt đầu tưới (ở điều kiện thời tiết ôn hòa).", table_cell_style)
        ],
        [
            Paragraph("Ngưỡng ngắt cơ sở (%)", table_cell_bold),
            Paragraph("70", table_cell_center),
            Paragraph("Khi độ ẩm đất đạt đến <b>70%</b>, hệ thống xác nhận đất đã đủ ẩm và lập tức ngắt tưới.", table_cell_style)
        ],
        [
            Paragraph("Thể tích max (Lít)", table_cell_bold),
            Paragraph("2", table_cell_center),
            Paragraph("Lượng nước tối đa cấp trong 1 đợt là <b>2.0 Lít</b> (cho 4 chậu), ngăn ngừa rủi ro ngập úng mặt luống.", table_cell_style)
        ],
        [
            Paragraph("Ngưỡng VPD nóng (kPa)", table_cell_bold),
            Paragraph("1.5", table_cell_center),
            Paragraph("Vạch phân biệt khí hậu: Dưới 1.5 kPa là bình thường; từ <b>1.5 kPa trở lên</b> là nắng gắt/hanh khô, kích hoạt chế độ bù.", table_cell_style)
        ],
        [
            Paragraph("Bù ngưỡng ẩm (+%)", table_cell_bold),
            Paragraph("8", table_cell_center),
            Paragraph("Khi trời nắng gắt (VPD &ge; 1.5), hệ thống cộng thêm 8%: Đất chạm <b>38%</b> (30+8) đã bật tưới sớm đón đầu.", table_cell_style)
        ],
        [
            Paragraph("Hệ số tăng nước", table_cell_bold),
            Paragraph("0.35", table_cell_center),
            Paragraph("Khi trời nắng gắt, tăng thể tích tưới thêm 35%: <b>2.0 L &times; 1.35 = 2.70 Lít</b> để bù lượng nước bốc hơi nhanh.", table_cell_style)
        ],
        [
            Paragraph("Nghỉ thấm (giây)", table_cell_bold),
            Paragraph("1800<br/>(30 ph)", table_cell_center),
            Paragraph("Sau mỗi đợt tưới, van đóng và bắt buộc nghỉ <b>30 phút</b> để nước ngấm sâu đến vùng rễ trước khi đánh giá lại cảm biến.", table_cell_style)
        ],
        [
            Paragraph("Mở tối đa (giây)", table_cell_bold),
            Paragraph("900<br/>(15 ph)", table_cell_center),
            Paragraph("Khóa an toàn chống tràn: Van mở tối đa <b>15 phút</b>; hết thời gian này sẽ cưỡng bức đóng để bảo vệ bơm và đường ống.", table_cell_style)
        ]
    ]

    col_widths = [4.2*cm, 1.8*cm, 12.0*cm]
    t_params = Table(param_data, colWidths=col_widths, repeatRows=1)
    t_params.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1E3A8A')),
        ('ALIGN', (0,0), (-1,-1), 'LEFT'),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('LEFTPADDING', (0,0), (-1,-1), 4),
        ('RIGHTPADDING', (0,0), (-1,-1), 4),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#F8FAFC')])
    ]))
    story.append(t_params)
    story.append(Spacer(1, 6))

    # Section 3: Scenario Comparison Table
    story.append(Paragraph("3. TỔNG HỢP VẬN HÀNH THEO 2 KỊCH BẢN THỰC TẾ", h2_style))
    
    scenario_headers = [
        Paragraph("Điều kiện thời tiết", table_header_style),
        Paragraph("Ngưỡng bật tưới", table_header_style),
        Paragraph("Thể tích nước cấp", table_header_style),
        Paragraph("Ngưỡng ngắt ẩm", table_header_style),
        Paragraph("Chu kỳ sau tưới", table_header_style)
    ]
    
    scenario_data = [
        scenario_headers,
        [
            Paragraph("<b>Trời mát / ẩm</b><br/>(VPD &lt; 1.5 kPa)", table_cell_style),
            Paragraph("Đất &lt; <b>30%</b>", table_cell_center),
            Paragraph("Tối đa <b>2.0 Lít</b>", table_cell_center),
            Paragraph("Đất &ge; <b>70%</b>", table_cell_center),
            Paragraph("Nghỉ thấm <b>30 phút</b><br/>(Soaking)", table_cell_center)
        ],
        [
            Paragraph("<b>Trời nắng nóng gắt</b><br/>(VPD &ge; 1.5 kPa)", table_cell_style),
            Paragraph("<font color='#B91C1C'><b>Đất &lt; 38%</b><br/>(Tưới đón đầu)</font>", table_cell_center),
            Paragraph("<font color='#15803D'><b>Tối đa 2.7 Lít</b><br/>(+35% nước)</font>", table_cell_center),
            Paragraph("Đất &ge; <b>78%</b><br/>(70 + 8%)", table_cell_center),
            Paragraph("Nghỉ thấm <b>30 phút</b><br/>(Soaking)", table_cell_center)
        ]
    ]

    sc_widths = [4.2*cm, 3.4*cm, 3.4*cm, 3.4*cm, 3.6*cm]
    t_scenario = Table(scenario_data, colWidths=sc_widths, repeatRows=1)
    t_scenario.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#0F766E')),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
        ('TOPPADDING', (0,0), (-1,-1), 4),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ('LEFTPADDING', (0,0), (-1,-1), 3),
        ('RIGHTPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#F0FDF4')])
    ]))
    story.append(t_scenario)
    story.append(Spacer(1, 6))

    # Section 4: Safety & WUE
    story.append(Paragraph("4. Ý NGHĨA KHOA HỌC & ĐỘ AN TOÀN", h2_style))
    story.append(Paragraph(
        "• <b>Cơ chế nghỉ thấm (Soaking 30 phút):</b> Nước tưới nhỏ giọt cần thời gian mao dẫn xuống độ sâu 15 cm nơi rễ tập trung. Việc ngắt nghỉ 30 phút giữa các đợt bơm giải quyết triệt để hiện tượng <i>\"tưới dư cục bộ bề mặt\"</i>, chống nấm rễ và rửa trôi phân bón.<br/>"
        "• <b>Hiệu quả sử dụng nước (WUE):</b> Giúp cây duy trì trạng thái quang hợp tối đa vào giờ cao điểm nắng nóng mà vẫn tiết kiệm 18% – 28% lượng nước tiêu thụ so với tưới hẹn giờ truyền thống (Hàng A đối chứng).",
        body_style
    ))

    doc.build(story)
    print("PDF generated successfully:", pdf_path)

if __name__ == "__main__":
    generate_pdf()
