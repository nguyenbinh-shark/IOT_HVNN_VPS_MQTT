"""Prepare a private documentation handoff; no secrets, database or dependencies."""
import hashlib
import html
import json
from pathlib import Path
import zipfile

import markdown

root = Path(__file__).resolve().parents[1]
out = root / "artifacts/vps-handoff-2026-11-13"
out.mkdir(parents=True, exist_ok=True)
guide = (root / "docs/HUONG_DAN_VAN_HANH_VPS.md").read_text(encoding="utf-8")
body = markdown.markdown(guide, extensions=["tables", "fenced_code", "toc"])
page = '''<!doctype html><html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hướng dẫn vận hành web tưới cây — VPS</title><style>
:root{color-scheme:light dark}*{box-sizing:border-box}body{margin:0;background:#eef3f2;color:#18312d;font:17px/1.7 "Segoe UI",Arial,sans-serif}
main{max-width:1120px;margin:32px auto;padding:36px 48px;background:white;border:1px solid #d8e3df;border-radius:16px}
h1{font-size:2rem;line-height:1.3}h2{margin-top:2.4em;border-bottom:1px solid #c9dcd4;padding-bottom:.3em}h3{margin-top:1.7em}a{color:#006c51}
table{border-collapse:collapse;width:100%;font-size:.95rem;display:block;overflow-x:auto}th,td{border:1px solid #cedbd6;padding:10px 12px;text-align:left;vertical-align:top}th{background:#e7f1ed}
pre{background:#102b25;color:#e7f5ef;padding:18px;border-radius:9px;overflow:auto;font:14px/1.6 Consolas,monospace}code{font-family:Consolas,monospace;overflow-wrap:anywhere}p code,li code,td code{background:#eaf2ee;padding:2px 4px;border-radius:4px}
li{margin:.35em 0}blockquote{border-left:4px solid #008361;margin:20px 0;padding:4px 18px;background:#eef7f2}.notice{background:#e6f5ee;border:1px solid #8ebda9;border-radius:9px;padding:14px 18px}
@media(max-width:700px){body{font-size:16px}main{margin:0;padding:20px 16px;border-radius:0}h1{font-size:1.6rem}}
@media(prefers-color-scheme:dark){body{background:#10221e;color:#e4f1eb}main{background:#182e28;border-color:#3e5b50}a{color:#87e0bc}th{background:#274438}th,td{border-color:#466557}p code,li code,td code{background:#294438}.notice{background:#214b3b;border-color:#649c82}blockquote{background:#204334}}
@media print{body,main{background:white;color:black}main{margin:0;padding:0;border:0}pre{white-space:pre-wrap;background:#eee;color:black}a{color:black}h2,h3{break-after:avoid}}
</style></head><body><main><div class="notice">Tài liệu nội bộ trên VPS · Bản cập nhật 13/11/2026 · Không chứa mật khẩu hoặc khóa truy cập</div>'''+body+"</main></body></html>"
(out / "BAT_DAU_TAI_DAY.html").write_text(page, encoding="utf-8")
readme = '''# Web tưới cây — hướng dẫn trên VPS

Cập nhật 13/11/2026. Thư mục vận hành: `C:\\backend`.

**Mở `BAT_DAU_TAI_DAY.html`** bằng trình duyệt để đọc hướng dẫn chi tiết.

- [Hướng dẫn vận hành, CSV, Drive và bảo trì](docs/HUONG_DAN_VAN_HANH_VPS.md)
- [Cài/cập nhật Apps Script](docs/GOOGLE_DRIVE_APPS_SCRIPT.md)
- [Nhật ký thay đổi và phạm vi đã kiểm tra](docs/THAY_DOI_2026-11-13.md)
- Mã Apps Script: `google-apps-script/DriveBackup.gs` và `appsscript.json`.
- Nguồn React và bản backend thực tế: `source-snapshots`.
- Chạy kiểm tra chỉ đọc: `.venv\\Scripts\\python.exe kiem_tra_he_thong_vps.py`.

Web: https://plantwatering.dpdns.org · Health: https://plantwatering.dpdns.org/health.

F5 giữ tab/vị trí cuộn trong phiên trình duyệt. Nút sao lưu trên web tạo CSV tại VPS; lịch Drive 15 phút chạy riêng trong Google Apps Script, cần xác nhận trong Triggers/Executions.

Tài liệu này và hướng dẫn vận hành mới là tài liệu cho nhánh VPS/MQTT. Các ghi chú cũ về Worker/D1, tài khoản mẫu hoặc đường dẫn API khác chỉ dùng tham khảo lịch sử. Không sao chép thông tin xác thực từ tài liệu cũ để cấu hình.
'''
(out / "README.md").write_text(readme, encoding="utf-8")

web = root / "web-hmi"
allowed = [p for p in web.rglob("*") if p.is_file() and (
    p.relative_to(web).parts[0] in {"src", "public"} or
    len(p.relative_to(web).parts) == 1 and (p.name in {"package.json", "package-lock.json", "index.html", "vite.config.ts", "postcss.config.js", "postcss.config.cjs", "API_CONTRACT.md"} or p.name.startswith("tsconfig") and p.suffix == ".json")
)]
source_zip = out / "web-hmi-source-2026-11-13.zip"
with zipfile.ZipFile(source_zip, "w", zipfile.ZIP_DEFLATED) as archive:
    for path in sorted(allowed):
        assert not any(part.startswith(".env") for part in path.relative_to(web).parts)
        archive.write(path, "web-hmi/" + path.relative_to(web).as_posix())
    with archive.open("SOURCE_INFO.txt", "w") as info:
        info.write("React source from local workspace, 2026-11-13. Runtime JS index-DC_mTU3j.js; CSS index-Cdvd-muR.css. No .env, node_modules or database. Build with npm ci, npm run typecheck, npm run build:vps in web-hmi.\n".encode())

files = {
    "BAT_DAU_TAI_DAY.html": out / "BAT_DAU_TAI_DAY.html",
    "README.md": out / "README.md",
    "docs/HUONG_DAN_VAN_HANH_VPS.md": root / "docs/HUONG_DAN_VAN_HANH_VPS.md",
    "docs/GOOGLE_DRIVE_APPS_SCRIPT.md": root / "docs/GOOGLE_DRIVE_APPS_SCRIPT.md",
    "docs/RA_SOAT_WEB_2026-11-13.md": root / "docs/RA_SOAT_WEB_2026-11-13.md",
    "docs/THAY_DOI_2026-11-13.md": root / "docs/THAY_DOI_2026-11-13.md",
    "google-apps-script/DriveBackup.gs": root / "google-apps-script/DriveBackup.gs",
    "google-apps-script/appsscript.json": root / "google-apps-script/appsscript.json",
    "google-apps-script/test-incremental.mjs": root / "google-apps-script/test-incremental.mjs",
    "kiem_tra_he_thong_vps.py": root / "scripts/kiem_tra_he_thong_vps.py",
    "source-snapshots/" + source_zip.name: source_zip,
}
manifest = {name: hashlib.sha256(path.read_bytes()).hexdigest() for name, path in files.items()}
bundle = out / "tai-lieu-va-ma-nguon-vps-2026-11-13.zip"
with zipfile.ZipFile(bundle, "w", zipfile.ZIP_DEFLATED) as archive:
    for name, path in files.items():
        archive.write(path, name)
    archive.writestr("HANDOFF_MANIFEST.json", json.dumps(manifest, ensure_ascii=False, indent=2))
with zipfile.ZipFile(bundle) as archive:
    assert archive.testzip() is None
assert '<html lang="vi">' in page and '<table>' in page and len(allowed) > 10
print(json.dumps({"bundle": str(bundle), "files": len(files), "web_source_files": len(allowed), "bundle_bytes": bundle.stat().st_size}, ensure_ascii=True))
