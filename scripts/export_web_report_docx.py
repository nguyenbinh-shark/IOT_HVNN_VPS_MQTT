# -*- coding: utf-8 -*-
"""
Chuyển đổi báo cáo kỹ thuật docs/BAO_CAO_KY_THUAT_WEB.md sang định dạng Word (.docx) chuẩn.
- Khổ giấy A4 (210 x 297 mm), lề chuẩn (Trái 30mm, Phải 20mm, Trên 20mm, Dưới 20mm).
- Font chữ chuẩn báo cáo kỹ thuật: Times New Roman 12.5pt, giãn dòng 1.25, căn đều 2 bên (Justify).
- Tự động định dạng hệ thống phân cấp tiêu đề (Heading 1, 2, 3, 4), bảng biểu có màu tiêu đề & kẻ khung chuẩn,
  hộp ghi chú (Callout), khối mã nguồn (Consolas), công thức toán học đóng khung và nhúng toàn bộ 53 sơ đồ/hình ảnh.
"""

import io
import re
from pathlib import Path
from PIL import Image
import docx
from docx.shared import Mm, Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls

ROOT = Path(__file__).resolve().parent.parent
MD_PATH = ROOT / "docs" / "BAO_CAO_KY_THUAT_WEB.md"
OUT_PATH = ROOT / "docs" / "BAO_CAO_KY_THUAT_WEB.docx"

# Bảng màu chuẩn báo cáo kỹ thuật
COLOR_PRIMARY = RGBColor(15, 76, 92)      # #0F4C5C - Xanh đậm chủ đạo
COLOR_SECONDARY = RGBColor(15, 118, 110)  # #0F766E - Xanh cổ vịt
COLOR_ACCENT = RGBColor(30, 58, 138)      # #1E3A8A - Xanh lam đậm
COLOR_TEXT = RGBColor(15, 23, 42)         # #0F172A - Đen xám đậm
COLOR_MUTED = RGBColor(71, 85, 105)       # #475569 - Xám chú thích
COLOR_CODE = RGBColor(180, 83, 9)         # #B45309 - Nâu hổ phách cho inline code


def set_east_asia_font(style_or_run, font_name: str):
    """Đảm bảo font hiển thị đồng nhất cho cả tiếng Việt Unicode trên mọi phiên bản Word."""
    rPr = style_or_run._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.append(rFonts)
    rFonts.set(qn("w:ascii"), font_name)
    rFonts.set(qn("w:hAnsi"), font_name)
    rFonts.set(qn("w:cs"), font_name)
    rFonts.set(qn("w:eastAsia"), font_name)


def set_cell_shading(cell, color_hex: str):
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{color_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def set_cell_margins(cell, top=110, bottom=110, left=150, right=150):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for m, val in [("top", top), ("bottom", bottom), ("left", left), ("right", right)]:
        node = OxmlElement(f"w:{m}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)


def set_table_borders(table, color="CBD5E1", sz="4", val="single"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:bottom w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:left w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:right w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:insideH w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:insideV w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f"</w:tblBorders>"
    )
    tblPr.append(borders)


def set_callout_borders(table, left_color="0F766E", border_color="CCFBF1"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="6" w:space="0" w:color="{border_color}"/>'
        f'<w:bottom w:val="single" w:sz="6" w:space="0" w:color="{border_color}"/>'
        f'<w:left w:val="single" w:sz="24" w:space="0" w:color="{left_color}"/>'
        f'<w:right w:val="single" w:sz="6" w:space="0" w:color="{border_color}"/>'
        f"</w:tblBorders>"
    )
    tblPr.append(borders)


def add_bottom_border_to_paragraph(paragraph, color_hex="0F766E", sz="12"):
    pPr = paragraph._p.get_or_add_pPr()
    pBdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}>'
        f'<w:bottom w:val="single" w:sz="{sz}" w:space="4" w:color="{color_hex}"/>'
        f"</w:pBdr>"
    )
    pPr.append(pBdr)


def add_page_number_fields(run):
    fldChar1 = parse_xml(r'<w:fldChar %s w:fldCharType="begin"/>' % nsdecls("w"))
    instrText = parse_xml(r'<w:instrText %s xml:space="preserve"> PAGE </w:instrText>' % nsdecls("w"))
    fldChar2 = parse_xml(r'<w:fldChar %s w:fldCharType="separate"/>' % nsdecls("w"))
    fldChar3 = parse_xml(r'<w:fldChar %s w:fldCharType="end"/>' % nsdecls("w"))
    run._r.append(fldChar1)
    run._r.append(instrText)
    run._r.append(fldChar2)
    run._r.append(fldChar3)


def add_total_pages_fields(run):
    fldChar1 = parse_xml(r'<w:fldChar %s w:fldCharType="begin"/>' % nsdecls("w"))
    instrText = parse_xml(r'<w:instrText %s xml:space="preserve"> NUMPAGES </w:instrText>' % nsdecls("w"))
    fldChar2 = parse_xml(r'<w:fldChar %s w:fldCharType="separate"/>' % nsdecls("w"))
    fldChar3 = parse_xml(r'<w:fldChar %s w:fldCharType="end"/>' % nsdecls("w"))
    run._r.append(fldChar1)
    run._r.append(instrText)
    run._r.append(fldChar2)
    run._r.append(fldChar3)


def clean_links_in_text(text: str) -> str:
    """Loại bỏ các liên kết '[Mở ảnh lớn](...)' và chuyển '[label](url)' thành 'label'."""
    # Bỏ '[Mở ảnh lớn](...)'
    text = re.sub(r"\s*\[Mở ảnh lớn\]\([^)]+\)\.?", "", text)
    # Nếu link là URL web bên ngoài như [plantwatering.dpdns.org](https://...) thì giữ label
    def repl_link(m):
        label, url = m.group(1), m.group(2)
        if url.startswith("http") and label != url and not label.startswith("http"):
            return f"{label} ({url})"
        return label
    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", repl_link, text)
    # Thay thế inline math đơn giản
    text = text.replace(r"$VPD > 1.5\text{ kPa}$", "VPD > 1,5 kPa")
    return text


def add_formatted_runs(paragraph, text: str, base_font="Times New Roman", base_size=Pt(12.5), base_color=COLOR_TEXT, default_italic=False, default_bold=False):
    """Phân tích chuỗi Markdown inline (**bold**, *italic*, `code`) thành các Run trong Word."""
    text = clean_links_in_text(text)
    # Tokenize theo thứ tự: `code`, **bold**, *italic*
    pattern = re.compile(r"(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)")
    pos = 0
    for match in pattern.finditer(text):
        if match.start() > pos:
            plain = text[pos:match.start()]
            r = paragraph.add_run(plain)
            r.font.name = base_font
            set_east_asia_font(r, base_font)
            r.font.size = base_size
            r.font.color.rgb = base_color
            r.italic = default_italic
            r.bold = default_bold

        token = match.group(0)
        if token.startswith("`") and token.endswith("`"):
            code_str = token[1:-1]
            r = paragraph.add_run(code_str)
            r.font.name = "Consolas"
            set_east_asia_font(r, "Consolas")
            r.font.size = Pt(max(9.5, base_size.pt - 1.5))
            r.font.bold = True
            r.font.color.rgb = COLOR_SECONDARY if base_color != RGBColor(255, 255, 255) else RGBColor(255, 255, 255)
        elif token.startswith("**") and token.endswith("**"):
            inner = token[2:-2]
            # Hỗ trợ trường hợp có *italic* hoặc `code` bên trong **bold**
            add_formatted_runs(paragraph, inner, base_font, base_size, base_color, default_italic=default_italic, default_bold=True)
        elif token.startswith("*") and token.endswith("*"):
            inner = token[1:-1]
            add_formatted_runs(paragraph, inner, base_font, base_size, base_color, default_italic=True, default_bold=default_bold)
        pos = match.end()

    if pos < len(text):
        r = paragraph.add_run(text[pos:])
        r.font.name = base_font
        set_east_asia_font(r, base_font)
        r.font.size = base_size
        r.font.color.rgb = base_color
        r.italic = default_italic
        r.bold = default_bold


def format_latex_equation(latex_str: str) -> str:
    """Chuyển đổi các công thức LaTeX trong báo cáo sang dạng ký hiệu toán học chuẩn dễ đọc."""
    s = latex_str.strip()
    if "Độ ẩm quy đổi" in s:
        return "Độ ẩm quy đổi (%)  =  [ (Mốc khô − Số đang đọc) / (Mốc khô − Mốc ướt) ] × 100"
    if "e_s(T)" in s and "0.6108" in s:
        return "eₛ(T)  =  0,6108 × exp[ (17,27 × T) / (T + 237,3) ]    (kPa)"
    if r"\text{VPD}" in s:
        return "VPD  =  eₛ(T) × (1 − RH / 100)    (kPa)"
    if "Q_{\\text{hàng}}" in s and "q_1" in s:
        return "Q_hàng  =  q₁ + q₂ + q₃ + q₄    (lít/giờ)"
    if "V_{\\text{ước tính}}" in s:
        return "V_ước tính  =  Q_hàng × (t_giây / 3600)    (lít)"
    if "Mức giảm so với A" in s:
        return "Mức giảm nước so với Hàng A (%)  =  [ (V_A − V_X) / V_A ] × 100    (với X = B hoặc C)"
    return s


def configure_document_styles(doc):
    # Thiết lập khổ giấy A4 và căn lề chuẩn
    section = doc.sections[0]
    section.page_width = Mm(210)
    section.page_height = Mm(297)
    section.left_margin = Mm(30)
    section.right_margin = Mm(20)
    section.top_margin = Mm(20)
    section.bottom_margin = Mm(20)
    section.header_distance = Mm(10)
    section.footer_distance = Mm(10)

    # Header
    header = section.header
    hp = header.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    hrun = hp.add_run("Báo cáo kỹ thuật phân hệ Web HMI và Backend VPS — Hệ thống tưới cà chua thông minh IoT")
    hrun.font.name = "Times New Roman"
    set_east_asia_font(hrun, "Times New Roman")
    hrun.font.size = Pt(9.5)
    hrun.font.italic = True
    hrun.font.color.rgb = COLOR_MUTED
    add_bottom_border_to_paragraph(hp, color_hex="CBD5E1", sz="4")

    # Footer
    footer = section.footer
    fp = footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    frun1 = fp.add_run("Hệ thống IoT STM32 - 4G MQTT - VPD  |  Trang ")
    frun1.font.name = "Times New Roman"
    set_east_asia_font(frun1, "Times New Roman")
    frun1.font.size = Pt(9.5)
    frun1.font.color.rgb = COLOR_MUTED

    frun_pg = fp.add_run()
    frun_pg.font.name = "Times New Roman"
    set_east_asia_font(frun_pg, "Times New Roman")
    frun_pg.font.size = Pt(9.5)
    frun_pg.font.bold = True
    frun_pg.font.color.rgb = COLOR_PRIMARY
    add_page_number_fields(frun_pg)

    frun2 = fp.add_run(" / ")
    frun2.font.name = "Times New Roman"
    set_east_asia_font(frun2, "Times New Roman")
    frun2.font.size = Pt(9.5)
    frun2.font.color.rgb = COLOR_MUTED

    frun_tot = fp.add_run()
    frun_tot.font.name = "Times New Roman"
    set_east_asia_font(frun_tot, "Times New Roman")
    frun_tot.font.size = Pt(9.5)
    frun_tot.font.color.rgb = COLOR_MUTED
    add_total_pages_fields(frun_tot)

    # Style Normal
    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    set_east_asia_font(normal, "Times New Roman")
    normal.font.size = Pt(12.5)
    normal.font.color.rgb = COLOR_TEXT
    normal.paragraph_format.line_spacing = 1.25
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY


def add_heading_styled(doc, level: int, text: str):
    style_map = {1: "Title", 2: "Heading 1", 3: "Heading 2", 4: "Heading 3"}
    p = doc.add_paragraph(style=style_map.get(level, "Heading 3"))
    p.paragraph_format.keep_with_next = True
    clean_txt = clean_links_in_text(text)

    if level == 1:
        # Tiêu đề lớn nhất đầu báo cáo
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(6)
        p.paragraph_format.space_after = Pt(12)
        r = p.add_run(clean_txt.upper())
        r.font.name = "Times New Roman"
        set_east_asia_font(r, "Times New Roman")
        r.font.size = Pt(17)
        r.font.bold = True
        r.font.color.rgb = COLOR_PRIMARY
        add_bottom_border_to_paragraph(p, color_hex="0F766E", sz="16")
    elif level == 2:
        # Các chương / mục lớn (## ...)
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.space_before = Pt(16)
        p.paragraph_format.space_after = Pt(8)
        r = p.add_run(clean_txt)
        r.font.name = "Times New Roman"
        set_east_asia_font(r, "Times New Roman")
        r.font.size = Pt(14.5)
        r.font.bold = True
        r.font.color.rgb = COLOR_PRIMARY
        add_bottom_border_to_paragraph(p, color_hex="0F766E", sz="8")
    elif level == 3:
        # Mục con (### ...)
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.space_before = Pt(12)
        p.paragraph_format.space_after = Pt(5)
        r = p.add_run(clean_txt)
        r.font.name = "Times New Roman"
        set_east_asia_font(r, "Times New Roman")
        r.font.size = Pt(13)
        r.font.bold = True
        r.font.color.rgb = COLOR_ACCENT
    else:
        # Mục cấp 4 (#### ...)
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.space_before = Pt(9)
        p.paragraph_format.space_after = Pt(4)
        r = p.add_run(clean_txt)
        r.font.name = "Times New Roman"
        set_east_asia_font(r, "Times New Roman")
        r.font.size = Pt(12.5)
        r.font.bold = True
        r.font.italic = True
        r.font.color.rgb = COLOR_SECONDARY


def add_callout_box(doc, lines):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_callout_borders(tbl, left_color="0F766E", border_color="99F6E4")
    cell = tbl.cell(0, 0)
    cell.width = Mm(160)
    set_cell_shading(cell, "F0FDFA")
    set_cell_margins(cell, top=140, bottom=140, left=200, right=180)

    first = True
    for raw_line in lines:
        line = re.sub(r"^>\s*", "", raw_line).strip()
        if not line or line.startswith("[!"):
            continue
        p = cell.paragraphs[0] if first else cell.add_paragraph()
        first = False
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.2
        if line.startswith("- "):
            p.paragraph_format.left_indent = Mm(5)
            add_formatted_runs(p, "• " + line[2:].strip(), base_size=Pt(11.5), base_color=COLOR_TEXT)
        else:
            add_formatted_runs(p, line, base_size=Pt(11.5), base_color=COLOR_PRIMARY)

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(4)


def add_code_block(doc, code_lines, lang=""):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(tbl, color="CBD5E1", sz="6")
    cell = tbl.cell(0, 0)
    cell.width = Mm(160)
    set_cell_shading(cell, "F8FAFC")
    set_cell_margins(cell, top=120, bottom=120, left=180, right=180)

    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    text = "\n".join(code_lines)
    r = p.add_run(text)
    r.font.name = "Consolas"
    set_east_asia_font(r, "Consolas")
    r.font.size = Pt(10)
    r.font.color.rgb = RGBColor(30, 41, 59)

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(4)


def add_equation_box(doc, latex_lines):
    formula_text = format_latex_equation(" ".join(latex_lines))
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(tbl, color="99F6E4", sz="6")
    cell = tbl.cell(0, 0)
    cell.width = Mm(160)
    set_cell_shading(cell, "F0FDFA")
    set_cell_margins(cell, top=110, bottom=110, left=160, right=160)

    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(formula_text)
    r.font.name = "Cambria Math"
    set_east_asia_font(r, "Times New Roman")
    r.font.size = Pt(12)
    r.font.bold = True
    r.font.color.rgb = COLOR_PRIMARY

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(4)


def add_markdown_table(doc, table_lines):
    rows_data = []
    for line in table_lines:
        s = line.strip()
        if not s.startswith("|"):
            continue
        cells = [c.strip() for c in s.strip("|").split("|")]
        # Bỏ dòng phân cách :---
        if all(re.match(r"^:?-{2,}:?$", c) for c in cells):
            continue
        rows_data.append(cells)

    if not rows_data:
        return

    num_cols = max(len(r) for r in rows_data)
    tbl = doc.add_table(rows=len(rows_data), cols=num_cols)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = True
    set_table_borders(tbl, color="CBD5E1", sz="4")

    total_width_mm = 160.0
    col_width_mm = total_width_mm / num_cols

    for r_idx, row_cells in enumerate(rows_data):
        row = tbl.rows[r_idx]
        # Cho phép lặp lại hàng tiêu đề khi bảng sang trang mới
        if r_idx == 0:
            trPr = row._tr.get_or_add_trPr()
            trPr.append(parse_xml(f'<w:tblHeader {nsdecls("w")}/>'))

        for c_idx in range(num_cols):
            val = row_cells[c_idx] if c_idx < len(row_cells) else ""
            cell = row.cells[c_idx]
            cell.width = Mm(col_width_mm)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_margins(cell, top=95, bottom=95, left=120, right=120)

            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(1)
            p.paragraph_format.space_after = Pt(1)
            p.paragraph_format.line_spacing = 1.15
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT

            if r_idx == 0:
                set_cell_shading(cell, "0F4C5C")
                add_formatted_runs(
                    p,
                    val,
                    base_font="Times New Roman",
                    base_size=Pt(11),
                    base_color=RGBColor(255, 255, 255),
                    default_bold=True,
                )
            else:
                bg = "F8FAFC" if r_idx % 2 == 0 else "FFFFFF"
                set_cell_shading(cell, bg)
                add_formatted_runs(
                    p,
                    val,
                    base_font="Times New Roman",
                    base_size=Pt(11),
                    base_color=COLOR_TEXT,
                )

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(4)


def add_image_and_caption(doc, alt_text: str, rel_path: str):
    img_path = (MD_PATH.parent / rel_path).resolve()
    if not img_path.exists():
        return

    with Image.open(img_path) as im:
        w_px, h_px = im.size
        # Chuyển đổi sang RGB/PNG trong bộ nhớ để hỗ trợ cả .webp và .png
        buf = io.BytesIO()
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            im.convert("RGBA").save(buf, format="PNG")
        else:
            im.convert("RGB").save(buf, format="PNG")
        buf.seek(0)

    # Tính kích thước hiển thị tối ưu trên trang A4 (rộng tối đa 158 mm, cao tối đa 195 mm)
    max_w_mm = 158.0
    max_h_mm = 195.0
    aspect = h_px / max(1, w_px)
    disp_w_mm = max_w_mm
    disp_h_mm = disp_w_mm * aspect
    if disp_h_mm > max_h_mm:
        disp_h_mm = max_h_mm
        disp_w_mm = disp_h_mm / aspect

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.keep_with_next = True
    run = p.add_run()
    run.add_picture(buf, width=Mm(disp_w_mm))


def build_docx(md_path: Path = MD_PATH, out_path: Path = OUT_PATH):
    doc = docx.Document()
    configure_document_styles(doc)

    lines = md_path.read_text(encoding="utf-8").splitlines()
    n = len(lines)
    i = 0

    while i < n:
        line = lines[i]
        stripped = line.strip()

        # 1. Bỏ dòng trống hoặc đường kẻ ngang ---
        if not stripped or re.match(r"^-{3,}$", stripped):
            i += 1
            continue

        # 2. Khối code ```...```
        if stripped.startswith("```"):
            lang = stripped[3:].strip()
            code_lines = []
            i += 1
            while i < n and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            i += 1  # bỏ dòng đóng ```
            add_code_block(doc, code_lines, lang)
            continue

        # 3. Khối công thức toán học $$ ... $$
        if stripped == "$$":
            math_lines = []
            i += 1
            while i < n and lines[i].strip() != "$$":
                math_lines.append(lines[i].strip())
                i += 1
            i += 1
            add_equation_box(doc, math_lines)
            continue

        # 4. Khối Callout / Quote (> ...)
        if stripped.startswith(">"):
            quote_lines = []
            while i < n and lines[i].strip().startswith(">"):
                quote_lines.append(lines[i])
                i += 1
            add_callout_box(doc, quote_lines)
            continue

        # 5. Bảng Markdown (| ... |)
        if stripped.startswith("|"):
            tbl_lines = []
            while i < n and lines[i].strip().startswith("|"):
                tbl_lines.append(lines[i])
                i += 1
            add_markdown_table(doc, tbl_lines)
            continue

        # 6. Tiêu đề (#, ##, ###, ####)
        m_head = re.match(r"^(#{1,4})\s+(.+)$", stripped)
        if m_head:
            level = len(m_head.group(1))
            title_txt = m_head.group(2).strip()
            # Bỏ qua mục lục liên kết neo Markdown vì trong Word có Navigation Pane / Heading chuẩn
            if level == 2 and title_txt.lower().startswith("mục lục"):
                i += 1
                while i < n and not lines[i].strip().startswith("## "):
                    i += 1
                continue
            add_heading_styled(doc, level, title_txt)
            i += 1
            continue

        # 7. Hình ảnh ![alt](path)
        m_img = re.match(r"^!\[([^\]]*)\]\(([^)]+)\)$", stripped)
        if m_img:
            alt_txt, img_rel = m_img.group(1), m_img.group(2)
            add_image_and_caption(doc, alt_txt, img_rel)
            i += 1
            continue

        # 8. Dòng chú thích hình ảnh / sơ đồ (*Hình ...* hoặc *Sơ đồ ...*)
        if stripped.startswith("*") and stripped.endswith("*") and not stripped.startswith("**"):
            cap_text = stripped[1:-1].strip()
            if cap_text.startswith(("Hình ", "Sơ đồ ")):
                p = doc.add_paragraph()
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                p.paragraph_format.space_before = Pt(2)
                p.paragraph_format.space_after = Pt(10)
                add_formatted_runs(
                    p,
                    cap_text,
                    base_font="Times New Roman",
                    base_size=Pt(11),
                    base_color=COLOR_MUTED,
                    default_italic=True,
                )
                i += 1
                continue

        # 9. Danh sách dấu đầu dòng (- ... hoặc   - ...)
        m_bullet = re.match(r"^(\s*)-\s+(.+)$", line)
        if m_bullet:
            indent_spaces = len(m_bullet.group(1))
            item_txt = m_bullet.group(2).strip()
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.left_indent = Mm(6 if indent_spaces < 2 else 12)
            p.paragraph_format.first_line_indent = Mm(-4)
            p.paragraph_format.space_before = Pt(1)
            p.paragraph_format.space_after = Pt(4)
            bullet_char = "•  " if indent_spaces < 2 else "◦  "
            r = p.add_run(bullet_char)
            r.font.name = "Times New Roman"
            r.font.size = Pt(12.5)
            r.font.bold = True
            r.font.color.rgb = COLOR_SECONDARY
            add_formatted_runs(p, item_txt)
            i += 1
            continue

        # 10. Danh sách đánh số (1. ... 2. ...)
        m_num = re.match(r"^(\d+\.)\s+(.+)$", stripped)
        if m_num:
            num_label, item_txt = m_num.group(1), m_num.group(2).strip()
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.left_indent = Mm(7)
            p.paragraph_format.first_line_indent = Mm(-5)
            p.paragraph_format.space_before = Pt(1)
            p.paragraph_format.space_after = Pt(4)
            r = p.add_run(f"{num_label} ")
            r.font.name = "Times New Roman"
            set_east_asia_font(r, "Times New Roman")
            r.font.size = Pt(12.5)
            r.font.bold = True
            r.font.color.rgb = COLOR_PRIMARY
            add_formatted_runs(p, item_txt)
            i += 1
            continue

        # 11. Đoạn văn bản thông thường (gộp các dòng liên tiếp cùng đoạn nếu có)
        para_lines = [stripped]
        i += 1
        while i < n:
            nxt = lines[i].strip()
            if (
                not nxt
                or nxt.startswith(("#", "```", "$$", ">", "|", "- ", "!["))
                or re.match(r"^(\d+\.)\s+", nxt)
                or re.match(r"^-{3,}$", nxt)
                or (nxt.startswith("*") and nxt.endswith("*") and not nxt.startswith("**"))
            ):
                break
            para_lines.append(nxt)
            i += 1

        # Nếu đoạn chứa nhiều dòng metadata đầu trang (**Đề tài:** ..., **Phạm vi...:**) thì tách riêng từng dòng
        if len(para_lines) > 1 and all(pl.startswith("**") for pl in para_lines):
            for pl in para_lines:
                p = doc.add_paragraph()
                p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
                p.paragraph_format.space_before = Pt(1)
                p.paragraph_format.space_after = Pt(3)
                add_formatted_runs(p, pl)
        else:
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            add_formatted_runs(p, " ".join(para_lines))

    try:
        doc.save(out_path)
        print(f"Saved: {out_path} ({out_path.stat().st_size / (1024*1024):.2f} MB)")
    except PermissionError:
        print(f"Skipped (file is currently open in Word): {out_path}")


if __name__ == "__main__":
    import sys
    if len(sys.argv) >= 3:
        build_docx(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
    else:
        build_docx(MD_PATH, OUT_PATH)
        guide_md = ROOT / "docs" / "HUONG_DAN_SU_DUNG_WEB_HMI.md"
        guide_docx = ROOT / "docs" / "HUONG_DAN_SU_DUNG_WEB_HMI.docx"
        if guide_md.exists():
            build_docx(guide_md, guide_docx)
