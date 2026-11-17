// Render 24 publication-grade technical diagrams for docs/BAO_CAO_KY_THUAT_WEB.md
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const outDir = path.join(root, 'docs/report_images/diagrams');
fs.mkdirSync(outDir, { recursive: true });

// Inline SVG icon library
const ICONS = {
  chip: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2M9 2v2M20 15h2M20 9h2M9 20v2M15 20v2M2 9h2M2 15h2"/></svg>`,
  signal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20h.01M7 20v-4M12 20v-8M17 20V8M22 4v16"/></svg>`,
  broker: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><circle cx="5" cy="19" r="2"/><path d="m14.5 9.5 3-3M9.5 9.5l-3-3M14.5 14.5l3 3M9.5 14.5l-3 3"/></svg>`,
  server: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="8" x="2" y="2" rx="2" ry="2"/><rect width="20" height="8" x="2" y="14" rx="2" ry="2"/><line x1="6" x2="6.01" y1="6" y2="6"/><line x1="6" x2="6.01" y1="18" y2="18"/></svg>`,
  globe: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg>`,
  database: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/></svg>`,
  cloud: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`,
  file: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h2"/><path d="M14 13h2"/><path d="M8 17h2"/><path d="M14 17h2"/></svg>`,
  droplet: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>`,
  alert: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></svg>`,
  xcircle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>`,
  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>`,
  code: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
  activity: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/></svg>`,
  layers: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/></svg>`
};

const baseCss = `
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
  background: #f1f5f9;
  color: #0f172a;
  -webkit-font-smoothing: antialiased;
}
.canvas {
  width: 1240px;
  padding: 28px 32px;
  background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
  border: 1px solid #cbd5e1;
  border-radius: 24px;
  position: relative;
  overflow: hidden;
}
.canvas::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: radial-gradient(#cbd5e1 1px, transparent 1px);
  background-size: 24px 24px;
  opacity: 0.35;
  pointer-events: none;
}
.header {
  position: relative;
  z-index: 1;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding-bottom: 18px;
  margin-bottom: 22px;
  border-bottom: 2px solid #e2e8f0;
}
.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 1.1px;
  color: #0f766e;
  background: #ccfbf1;
  padding: 5px 12px;
  border-radius: 999px;
  margin-bottom: 8px;
}
.title {
  font-size: 24px;
  font-weight: 800;
  color: #0f172a;
  line-height: 1.25;
}
.subtitle {
  font-size: 14.5px;
  color: #475569;
  margin-top: 5px;
  line-height: 1.45;
}
.sec-badge {
  background: #0f172a;
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  padding: 7px 15px;
  border-radius: 12px;
  white-space: nowrap;
  box-shadow: 0 2px 8px rgba(15,23,42,0.12);
}
.body {
  position: relative;
  z-index: 1;
}
.footer {
  position: relative;
  z-index: 1;
  margin-top: 20px;
  padding: 12px 18px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-left: 4px solid #0f766e;
  border-radius: 12px;
  font-size: 13.5px;
  color: #334155;
  line-height: 1.5;
  display: flex;
  align-items: center;
  gap: 12px;
}
.footer strong {
  color: #0f172a;
}

/* Card themes */
.card {
  background: #ffffff;
  border-radius: 16px;
  padding: 16px 18px;
  border: 2px solid #e2e8f0;
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.05);
  position: relative;
}
.card.green { background: linear-gradient(180deg, #ecfdf5 0%, #ffffff 100%); border-color: #34d399; }
.card.blue { background: linear-gradient(180deg, #eff6ff 0%, #ffffff 100%); border-color: #60a5fa; }
.card.teal { background: linear-gradient(180deg, #f0fdfa 0%, #ffffff 100%); border-color: #2dd4bf; }
.card.dark-teal { background: linear-gradient(135deg, #0f766e 0%, #115e59 100%); border-color: #0d9488; color: #ffffff; }
.card.amber { background: linear-gradient(180deg, #fffbeb 0%, #ffffff 100%); border-color: #fbbf24; }
.card.purple { background: linear-gradient(180deg, #f5f3ff 0%, #ffffff 100%); border-color: #a78bfa; }
.card.rose { background: linear-gradient(180deg, #fff1f2 0%, #ffffff 100%); border-color: #fb7185; }
.card.slate { background: linear-gradient(180deg, #f8fafc 0%, #ffffff 100%); border-color: #94a3b8; }

.card-head {
  display: flex;
  align-items: center;
  gap: 11px;
  margin-bottom: 8px;
}
.icon-box {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.icon-box svg { width: 21px; height: 21px; }
.green .icon-box { background: #d1fae5; color: #047857; }
.blue .icon-box { background: #dbeafe; color: #1d4ed8; }
.teal .icon-box { background: #ccfbf1; color: #0f766e; }
.dark-teal .icon-box { background: rgba(255,255,255,0.18); color: #ffffff; }
.amber .icon-box { background: #fef3c7; color: #b45309; }
.purple .icon-box { background: #ede9fe; color: #6d28d9; }
.rose .icon-box { background: #ffe4e6; color: #be123c; }
.slate .icon-box { background: #e2e8f0; color: #334155; }

.step-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 26px;
  height: 26px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 800;
  background: #0f172a;
  color: #fff;
  flex-shrink: 0;
}
.green .step-num { background: #059669; }
.blue .step-num { background: #2563eb; }
.teal .step-num { background: #0d9488; }
.amber .step-num { background: #d97706; }
.purple .step-num { background: #7c3aed; }
.rose .step-num { background: #e11d48; }

.card-title {
  font-size: 16px;
  font-weight: 800;
  color: #0f172a;
  line-height: 1.3;
}
.dark-teal .card-title { color: #ffffff; }
.card-sub {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #64748b;
}
.dark-teal .card-sub { color: #99f6e4; }
.card-desc {
  font-size: 13.8px;
  color: #334155;
  line-height: 1.48;
}
.dark-teal .card-desc { color: #f0fdfa; }
.card-list {
  list-style: none;
  margin-top: 6px;
  display: grid;
  gap: 5px;
}
.card-list li {
  font-size: 13.5px;
  color: #334155;
  line-height: 1.42;
  padding-left: 14px;
  position: relative;
}
.card-list li::before {
  content: '•';
  position: absolute;
  left: 0;
  color: #0d9488;
  font-weight: bold;
}
.dark-teal .card-list li { color: #ccfbf1; }
.dark-teal .card-list li::before { color: #5eead4; }

.pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: #f1f5f9;
  color: #334155;
  border: 1px solid #cbd5e1;
  white-space: nowrap;
}
.pill.green { background: #d1fae5; color: #065f46; border-color: #6ee7b7; }
.pill.blue { background: #dbeafe; color: #1e40af; border-color: #93c5fd; }
.pill.amber { background: #fef3c7; color: #92400e; border-color: #fcd34d; }
.pill.rose { background: #ffe4e6; color: #9f1239; border-color: #fda4af; }
.pill.purple { background: #ede9fe; color: #5b21b6; border-color: #c4b5fd; }

.arrow-h {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 4px;
  color: #475569;
  font-size: 12px;
  font-weight: 700;
  text-align: center;
}
.arrow-v {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 6px 0;
  color: #475569;
  font-size: 12px;
  font-weight: 700;
}
code.k {
  font-family: 'Consolas', 'Courier New', monospace;
  font-size: 12.5px;
  font-weight: 700;
  background: rgba(15, 23, 42, 0.07);
  padding: 2px 6px;
  border-radius: 5px;
  color: #0f172a;
}
.dark-teal code.k {
  background: rgba(255, 255, 255, 0.2);
  color: #ffffff;
}
`;

function wrapDiagram({ eyebrow, section, title, subtitle, bodyHtml, footerHtml }) {
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<style>${baseCss}</style>
</head>
<body>
<div class="canvas">
  <div class="header">
    <div>
      <div class="eyebrow">${eyebrow}</div>
      <h1 class="title">${title}</h1>
      <p class="subtitle">${subtitle}</p>
    </div>
    <div class="sec-badge">${section}</div>
  </div>
  <div class="body">${bodyHtml}</div>
  <div class="footer">${footerHtml}</div>
</div>
</body>
</html>`;
}

const arrowRightSvg = `<svg width="36" height="18" viewBox="0 0 36 18" fill="none"><path d="M2 9h30M26 3l6 6-6 6" stroke="#0f766e" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const arrowBiSvg = `<svg width="44" height="18" viewBox="0 0 44 18" fill="none"><path d="M4 9h36M9 3L3 9l6 6M35 3l6 6-6 6" stroke="#2563eb" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const arrowDownSvg = `<svg width="18" height="26" viewBox="0 0 18 26" fill="none"><path d="M9 2v20M3 16l6 6 6-6" stroke="#475569" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const diagrams = [
  // 1. Sơ đồ 0.1
  {
    file: 'd00_overview.png',
    eyebrow: 'TÓM TẮT ĐIỀU HÀNH · KIẾN TRÚC TỔNG THỂ',
    section: 'Sơ đồ 0.1',
    title: 'Luồng dữ liệu giám sát, điều khiển và sao lưu toàn hệ thống',
    subtitle: 'Đọc từ trái sang phải: số đo từ vườn đi qua trạm chuyển tin đến máy chủ rồi hiển thị lên web; lệnh điều khiển đi theo chiều ngược lại.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: 1fr auto 1fr auto 1.1fr auto 1fr; align-items:stretch; gap:8px;">
        <div class="card green">
          <div class="card-head"><div class="icon-box">${ICONS.chip}</div><div><div class="card-sub">Tầng hiện trường</div><div class="card-title">THIẾT BỊ NGOÀI VƯỜN</div></div></div>
          <ul class="card-list">
            <li>Vi điều khiển <strong>STM32</strong> kết nối <strong>4G</strong></li>
            <li>Đọc cảm biến đất, nhiệt độ, RH</li>
            <li>Trực tiếp đóng/ngắt bơm & 3 van</li>
          </ul>
        </div>
        <div class="arrow-h"><span class="pill blue">4G · MQTT</span>${arrowBiSvg}<span style="font-size:11px;color:#64748b">2 chiều</span></div>
        <div class="card blue">
          <div class="card-head"><div class="icon-box">${ICONS.broker}</div><div><div class="card-sub">Trạm trung chuyển</div><div class="card-title">TRẠM CHUYỂN TIN</div></div></div>
          <ul class="card-list">
            <li><strong>MQTT Broker (EMQX)</strong></li>
            <li>Định tuyến theo mã <code class="k">device_id</code></li>
            <li>Giữ bản cài đặt mới nhất (Retain)</li>
          </ul>
        </div>
        <div class="arrow-h"><span class="pill blue">QoS 1 · TLS</span>${arrowBiSvg}<span style="font-size:11px;color:#64748b">Số liệu & Lệnh</span></div>
        <div class="card dark-teal">
          <div class="card-head"><div class="icon-box">${ICONS.server}</div><div><div class="card-sub">Trung tâm xử lý</div><div class="card-title">MÁY CHỦ VPS</div></div></div>
          <ul class="card-list">
            <li>Tiếp nhận, điều tiết (5s/mẫu) & lưu SQLite</li>
            <li>Kiểm tra quyền & điều kiện an toàn</li>
            <li>Cấp REST API & đẩy WebSocket</li>
          </ul>
        </div>
        <div class="arrow-h"><span class="pill green">REST + WS</span>${arrowBiSvg}<span style="font-size:11px;color:#64748b">Trực tuyến</span></div>
        <div class="card teal">
          <div class="card-head"><div class="icon-box">${ICONS.globe}</div><div><div class="card-sub">Giao diện người dùng</div><div class="card-title">WEB THEO DÕI (HMI)</div></div></div>
          <ul class="card-list">
            <li>Sơ đồ thủy lực 3 hàng A / B / C</li>
            <li>Biểu đồ phân tích 1h–24h</li>
            <li>Gửi thao tác tưới & cấu hình</li>
          </ul>
        </div>
      </div>
      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:16px; margin-top:16px; padding-top:14px; border-top: 2px dashed #cbd5e1;">
        <div class="card amber" style="display:flex; align-items:center; gap:14px;">
          <div class="icon-box" style="width:46px;height:46px;">${ICONS.file}</div>
          <div>
            <div style="display:flex;align-items:center;gap:8px;"><span class="pill amber">Nhánh sao lưu 1 · Tại VPS</span><strong class="card-title">TỆP CSV TRÊN MÁY CHỦ VPS</strong></div>
            <p class="card-desc" style="margin-top:4px;">Tiến trình nền xuất định kỳ mỗi 30 phút (chuẩn UTF-8 BOM 27 cột) để người dùng tải trực tiếp và đối chiếu.</p>
          </div>
        </div>
        <div class="card purple" style="display:flex; align-items:center; gap:14px;">
          <div class="icon-box" style="width:46px;height:46px;">${ICONS.cloud}</div>
          <div>
            <div style="display:flex;align-items:center;gap:8px;"><span class="pill purple">Nhánh sao lưu 2 · Đám mây</span><strong class="card-title">BẢN SAO TRÊN GOOGLE DRIVE</strong></div>
            <p class="card-desc" style="margin-top:4px;">Google Apps Script tự động lấy phần số liệu mới theo con trỏ, kiểm tra mã băm SHA-256 và lưu tệp theo ngày.</p>
          </div>
        </div>
      </div>
    `,
    footerHtml: `<span>💡 <strong>Điểm cốt lõi:</strong> Trang web chỉ giao tiếp qua Máy chủ VPS; mạch STM32 ngoài vườn là nơi duy nhất trực tiếp đóng/ngắt bơm và van vật lý.</span>`
  },

  // 2. Sơ đồ 3.1
  {
    file: 'd03_1_connections.png',
    eyebrow: 'TỔ CHỨC HỆ THỐNG · MỤC 3.1',
    section: 'Sơ đồ 3.1',
    title: 'Các phần chính trong hệ thống kết nối với nhau như thế nào?',
    subtitle: 'Mũi tên hai chiều thể hiện sự trao đổi qua lại giữa số đo gửi lên và yêu cầu điều khiển truyền xuống.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:18px; align-items:stretch;">
        <div class="card green">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">NGOÀI VƯỜN</div></div>
          <p class="card-desc">Cảm biến đo độ ẩm đất, nhiệt độ, không khí · Bộ điều khiển STM32 vận hành bơm và 3 van nhánh.</p>
          <div style="margin-top:12px;"><span class="pill green">Qua mạng di động 4G ⇄</span></div>
        </div>
        <div class="card blue">
          <div class="card-head"><span class="step-num">2</span><div class="card-title">NƠI CHUYỂN TIN</div></div>
          <p class="card-desc">Trạm trung chuyển MQTT nhận và chuyển tiếp thông tin hai chiều giữa khu vườn với máy chủ.</p>
          <div style="margin-top:12px;"><span class="pill blue">Số liệu & Yêu cầu ⇄</span></div>
        </div>
        <div class="card dark-teal">
          <div class="card-head"><span class="step-num" style="background:#14b8a6">3</span><div class="card-title">MÁY CHỦ VPS</div></div>
          <p class="card-desc">Xử lý yêu cầu, kiểm tra phân quyền, lưu trữ cơ sở dữ liệu và cập nhật thông tin cho trang web.</p>
          <div style="margin-top:12px;"><span class="pill green">Qua Internet (HTTPS/WS) ⇄</span></div>
        </div>
        <div class="card teal">
          <div class="card-head"><span class="step-num">4</span><div class="card-title">TRANG WEB HMI</div></div>
          <p class="card-desc">Nơi người dùng quan sát sơ đồ vườn, xem biểu đồ, gửi yêu cầu tưới và tra cứu lịch sử hoạt động.</p>
          <div style="margin-top:12px;"><span class="pill">Trình duyệt máy tính / ĐT</span></div>
        </div>
      </div>
      <div style="margin-top:16px; display:flex; align-items:center; justify-content:center; gap:14px; background:#f5f3ff; border:2px solid #c4b5fd; border-radius:16px; padding:14px 22px;">
        <div class="icon-box" style="background:#ede9fe;color:#6d28d9;">${ICONS.cloud}</div>
        <div>
          <strong style="font-size:15.5px; color:#4c1d95;">5. BẢN SAO DỮ LIỆU (Tệp CSV trên máy chủ VPS & thư mục Google Drive)</strong>
          <p style="font-size:13.5px; color:#5b21b6; margin-top:2px;">Nhận dữ liệu một chiều từ <strong>MÁY CHỦ VPS</strong> để giữ lại lịch sử phục vụ đối chiếu và phân tích thực nghiệm lâu dài.</p>
        </div>
      </div>
    `,
    footerHtml: `<span>📌 <strong>Lưu ý vận hành:</strong> Nhánh sao lưu Google Drive hoạt động tự động sau khi đã cấu hình lịch chạy (Trigger) và khóa truy cập hợp lệ.</span>`
  },

  // 3. Sơ đồ 3.2
  {
    file: 'd03_2_roles.png',
    eyebrow: 'TỔ CHỨC HỆ THỐNG · MỤC 3.2',
    section: 'Sơ đồ 3.2',
    title: 'Phân chia nhiệm vụ giữa các thành phần trong hệ thống',
    subtitle: 'Tránh nhầm lẫn giữa nơi hiển thị yêu cầu trên màn hình và nơi thực sự đóng/ngắt bơm van ngoài vườn.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:16px;">
        <div class="card green">
          <div class="card-head"><div class="icon-box">${ICONS.chip}</div><div><div class="card-sub">Trách nhiệm tại biên</div><div class="card-title">1. BỘ ĐIỀU KHIỂN NGOÀI VƯỜN (STM32)</div></div></div>
          <ul class="card-list">
            <li>Đọc trực tiếp 4 cảm biến ẩm đất, cảm biến nhiệt ẩm không khí và đồng hồ RTC.</li>
            <li>Thực thi thuật toán tưới tự động (A theo giờ, B theo đất, C theo đất + VPD).</li>
            <li><strong>Kiểm tra an toàn tại chỗ:</strong> tự ngắt bơm ngay khi cả 3 van đều đóng hoặc hết thời gian tối đa.</li>
          </ul>
        </div>
        <div class="card blue">
          <div class="card-head"><div class="icon-box">${ICONS.broker}</div><div><div class="card-sub">Trách nhiệm truyền thông</div><div class="card-title">2. NƠI CHUYỂN TIN (MQTT BROKER)</div></div></div>
          <ul class="card-list">
            <li>Đưa bản tin số liệu và sự kiện từ thiết bị về đúng máy chủ đăng ký nhận.</li>
            <li>Chuyển lệnh điều khiển và thông số cài đặt từ máy chủ xuống đúng mã trạm.</li>
            <li>Lưu giữ bản cài đặt mới nhất (<code class="k">Retained</code>) để cấp lại khi thiết bị vừa nối mạng.</li>
          </ul>
        </div>
        <div class="card purple">
          <div class="card-head"><div class="icon-box">${ICONS.server}</div><div><div class="card-sub">Trách nhiệm điều phối & lưu trữ</div><div class="card-title">3. MÁY CHỦ (BACKEND VPS)</div></div></div>
          <ul class="card-list">
            <li>Lưu trữ toàn bộ chuỗi thời gian, nhật ký sự kiện, cảnh báo và lịch sử lệnh.</li>
            <li>Kiểm tra xác thực tài khoản (Guest / User / Admin) và điều kiện trước khi phát lệnh.</li>
            <li>Cung cấp dữ liệu lịch sử (1h–24h), xuất tệp CSV và phục vụ đồng bộ Google Drive.</li>
          </ul>
        </div>
        <div class="card teal">
          <div class="card-head"><div class="icon-box">${ICONS.globe}</div><div><div class="card-sub">Trách nhiệm trực quan hóa</div><div class="card-title">4. TRANG WEB (GIAO DIỆN WEB HMI)</div></div></div>
          <ul class="card-list">
            <li>Hiển thị trực quan tình hình vườn, sơ đồ thủy lực, biểu đồ và bảng so sánh A/B/C.</li>
            <li>Tiếp nhận thao tác của người dùng kèm hộp thoại xác nhận và khóa nút an toàn.</li>
            <li>Cung cấp chế độ <strong>Demo</strong> mô phỏng độc lập và tài liệu <strong>Hướng dẫn</strong> tra cứu tại chỗ.</li>
          </ul>
        </div>
      </div>
    `,
    footerHtml: `<span>🛡️ <strong>Bảo vệ nhiều lớp:</strong> Khi cả 3 van đều đóng, mạch STM32 tự khóa bơm tại vườn; đồng thời Máy chủ và Giao diện Web cũng chặn các yêu cầu bật bơm từ xa.</span>`
  },

  // 4. Sơ đồ 3.3
  {
    file: 'd03_3_ui_areas.png',
    eyebrow: 'BỐ CỤC GIAO DIỆN · MỤC 3.3',
    section: 'Sơ đồ 3.3',
    title: 'Giao diện Web HMI được chia thành những khu vực nào?',
    subtitle: 'Thanh công cụ đầu trang được giữ cố định; bốn khu vực chính bên dưới đều hiển thị dữ liệu gắn với trạm đang chọn.',
    bodyHtml: `
      <div class="card dark-teal" style="margin-bottom:16px; display:flex; justify-content:space-between; align-items:center;">
        <div style="display:flex; align-items:center; gap:12px;">
          <div class="icon-box">${ICONS.layers}</div>
          <div>
            <div class="card-sub">Thanh điều khiển dùng chung toàn trang</div>
            <div class="card-title">TRẠM ĐANG CHỌN · CHẾ ĐỘ XEM (LIVE / DEMO) · TÀI KHOẢN · DỪNG KHẨN CẤP (E-STOP)</div>
          </div>
        </div>
        <span class="pill green">Luôn hiển thị ở đầu trang</span>
      </div>
      <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:14px;">
        <div class="card green">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">TỔNG QUAN</div></div>
          <ul class="card-list">
            <li>Sơ đồ thủy lực vườn 12 chậu</li>
            <li>Trạng thái bơm, bồn & 3 van</li>
            <li>Số đo đất, không khí, VPD</li>
            <li>So sánh lượng nước A / B / C</li>
          </ul>
          <div style="margin-top:12px; padding:10px; background:#d1fae5; border-radius:10px; font-size:12.5px; color:#065f46; font-weight:700;">
            ↳ Mở rộng: Cửa sổ Biểu đồ phân tích chi tiết (1h–24h)
          </div>
        </div>
        <div class="card blue">
          <div class="card-head"><span class="step-num">2</span><div class="card-title">NHẬT KÝ</div></div>
          <ul class="card-list">
            <li>Sự kiện các lượt tưới A/B/C</li>
            <li>Danh sách cảnh báo kỹ thuật</li>
            <li>Lịch sử yêu cầu lệnh đã gửi</li>
            <li>Hoạt động tài khoản & bản tin gốc</li>
          </ul>
          <div style="margin-top:12px;"><span class="pill blue">Yêu cầu quyền User / Admin</span></div>
        </div>
        <div class="card purple">
          <div class="card-head"><span class="step-num">3</span><div class="card-title">CÀI ĐẶT</div></div>
          <ul class="card-list">
            <li>Thông số tưới 3 hàng A, B, C</li>
            <li>Ngưỡng độ ẩm đất & bù VPD</li>
            <li>Hiệu chuẩn ADC & 12 đầu giọt</li>
            <li>Quản lý trạm, tài khoản & sao lưu</li>
          </ul>
          <div style="margin-top:12px;"><span class="pill purple">Chỉnh sửa cần quyền Admin</span></div>
        </div>
        <div class="card amber">
          <div class="card-head"><span class="step-num">4</span><div class="card-title">HƯỚNG DẪN</div></div>
          <ul class="card-list">
            <li>11 chương cẩm nang vận hành</li>
            <li>Hình chụp đánh số chú thích</li>
            <li>Ô tìm kiếm nhanh theo từ khóa</li>
            <li>Bảng giải thích thuật ngữ</li>
          </ul>
          <div style="margin-top:12px;"><span class="pill amber">Mở công khai cho mọi người</span></div>
        </div>
      </div>
    `,
    footerHtml: `<span>🧭 <strong>Cách tra cứu nhanh:</strong> Xem số liệu hiện tại ở <strong>Tổng quan</strong> → Đối chiếu sự việc đã qua ở <strong>Nhật ký</strong> → Thay đổi ngưỡng vận hành ở <strong>Cài đặt</strong>.</span>`
  },

  // 5. Sơ đồ 3.4
  {
    file: 'd03_4_code_structure.png',
    eyebrow: 'KIẾN TRÚC MÃ NGUỒN · MỤC 3.4',
    section: 'Sơ đồ 3.4',
    title: 'Tổ chức cây thư mục mã nguồn theo nhóm công việc',
    subtitle: 'Ba nhóm thư mục độc lập giúp dễ dàng định vị tệp cần kiểm tra hoặc nâng cấp.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:18px;">
        <div class="card green">
          <div class="card-head"><div class="icon-box">${ICONS.globe}</div><div><div class="card-sub">Thư mục giao diện</div><div class="card-title">web-hmi/</div></div></div>
          <p class="card-desc" style="font-weight:700; color:#047857; margin-bottom:8px;">Phần người dùng nhìn thấy và thao tác trên trình duyệt</p>
          <ul class="card-list">
            <li><code class="k">src/components/</code>: Các màn hình Tổng quan, Nhật ký, Cài đặt, Hướng dẫn, Sơ đồ vườn SVG và Biểu đồ chi tiết.</li>
            <li><code class="k">src/services/api.ts</code>: Gửi yêu cầu REST API và duy trì kết nối WebSocket.</li>
            <li><code class="k">src/types.ts</code>: Định nghĩa cấu trúc dữ liệu và bộ thông số mặc định.</li>
          </ul>
        </div>
        <div class="card blue">
          <div class="card-head"><div class="icon-box">${ICONS.server}</div><div><div class="card-sub">Thư mục máy chủ</div><div class="card-title">backend/</div></div></div>
          <p class="card-desc" style="font-weight:700; color:#1d4ed8; margin-bottom:8px;">Phần xử lý nghiệp vụ và lưu trữ trên máy chủ VPS</p>
          <ul class="card-list">
            <li><code class="k">mqtt.py</code>: Nhận bản tin từ vườn, điều tiết tần suất (5s/lần) và phát lệnh điều khiển.</li>
            <li><code class="k">api.py</code>: Kiểm tra phân quyền, điều kiện an toàn và cấp dữ liệu cho web.</li>
            <li><code class="k">db.py</code> & <code class="k">backup_worker.py</code>: Quản lý 9 bảng SQLite và xuất tệp CSV định kỳ.</li>
          </ul>
        </div>
        <div class="card purple">
          <div class="card-head"><div class="icon-box">${ICONS.cloud}</div><div><div class="card-sub">Thư mục sao lưu đám mây</div><div class="card-title">google-apps-script/</div></div></div>
          <p class="card-desc" style="font-weight:700; color:#6d28d9; margin-bottom:8px;">Phần đồng bộ bản sao tự động lên Google Drive</p>
          <ul class="card-list">
            <li><code class="k">DriveBackup.gs</code>: Kịch bản chạy định kỳ trên hạ tầng Google Cloud.</li>
            <li>Truy vấn các mẫu dữ liệu mới theo con trỏ <code class="k">after_id</code>.</li>
            <li>Kiểm tra toàn vẹn SHA-256 và gộp vào tệp CSV theo từng trạm, từng ngày.</li>
          </ul>
        </div>
      </div>
    `,
    footerHtml: `<span>📂 <strong>Liên kết bổ trợ:</strong> Ngoài 3 nhóm trên, thư mục <code class="k">firmware_stm32/</code> chứa mã nguồn C cho vi điều khiển ngoài vườn và <code class="k">docs/</code> chứa báo cáo kỹ thuật.</span>`
  },

  // 6. Sơ đồ 4.1
  {
    file: 'd04_1_activity_overview.png',
    eyebrow: 'CÁC LUỒNG HOẠT ĐỘNG · MỤC 4.1',
    section: 'Sơ đồ 4.1',
    title: 'Nhìn nhanh toàn bộ vòng tuần hoàn hoạt động của hệ thống',
    subtitle: 'Số liệu đi từ vườn lên màn hình để quan sát; thao tác điều khiển đi từ màn hình xuống vườn qua sự điều phối của máy chủ.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: 1fr 1.2fr 1fr; gap:20px; align-items:center;">
        <div class="card green" style="height:100%;">
          <div class="card-head"><div class="icon-box">${ICONS.droplet}</div><div><div class="card-sub">Hiện trường canh tác</div><div class="card-title">NGOÀI VƯỜN</div></div></div>
          <ul class="card-list">
            <li>Cảm biến đo độ ẩm đất & vi khí hậu</li>
            <li>Bộ điều khiển STM32 + 4G</li>
            <li>Bơm cấp nước & 3 van điện từ A/B/C</li>
          </ul>
        </div>
        <div style="display:flex; flex-direction:column; gap:12px;">
          <div style="background:#ecfdf5; border:1.5px solid #6ee7b7; border-radius:12px; padding:10px 14px; display:flex; align-items:center; justify-content:space-between;">
            <span class="pill green">Chiều lên (Giám sát)</span>
            <span style="font-size:13px; font-weight:700; color:#065f46;">1. Gửi số đo & sự kiện ➔ 2. Cập nhật màn hình</span>
          </div>
          <div class="card dark-teal" style="text-align:center;">
            <div style="font-size:17px; font-weight:800;">TRUNG TÂM MÁY CHỦ VPS</div>
            <p style="font-size:13px; color:#ccfbf1; margin-top:4px;">Nhận thông tin · Lưu lịch sử · Kiểm tra quyền & Chuyển yêu cầu</p>
          </div>
          <div style="background:#eff6ff; border:1.5px solid #93c5fd; border-radius:12px; padding:10px 14px; display:flex; align-items:center; justify-content:space-between;">
            <span style="font-size:13px; font-weight:700; color:#1e40af;">4. Phát lệnh MQTT ⬅ 3. Gửi thao tác</span>
            <span class="pill blue">Chiều xuống (Điều khiển)</span>
          </div>
        </div>
        <div class="card teal" style="height:100%;">
          <div class="card-head"><div class="icon-box">${ICONS.globe}</div><div><div class="card-sub">Người vận hành</div><div class="card-title">TRANG WEB HMI</div></div></div>
          <ul class="card-list">
            <li>Xem số liệu & biểu đồ trực tuyến</li>
            <li>Thao tác bật/tắt bơm, mở/đóng van</li>
            <li>Thay đổi cài đặt ngưỡng tưới</li>
          </ul>
        </div>
      </div>
      <div class="card purple" style="margin-top:16px; display:flex; align-items:center; justify-content:space-between;">
        <div style="display:flex; align-items:center; gap:12px;">
          <div class="icon-box">${ICONS.database}</div>
          <div>
            <div class="card-title">5. NƠI LƯU TRỮ & ĐỐI CHIẾU DỮ LIỆU DÀI HẠN</div>
            <p class="card-desc">Tất cả số đo và sự kiện đi qua Máy chủ đều được ghi vào <strong>Lịch sử trên máy chủ (SQLite & CSV)</strong> và đồng bộ sang <strong>Bản sao Google Drive</strong>.</p>
          </div>
        </div>
        <span class="pill purple">Lưu tự động</span>
      </div>
    `,
    footerHtml: `<span>🔄 <strong>7 luồng nghiệp vụ chi tiết:</strong> (1) Nhận số đo · (2) Mở web · (3) Gửi lệnh điều khiển · (4) Đặt lại số lít · (5) Đổi cài đặt · (6) Đăng nhập · (7) Sao lưu dữ liệu.</span>`
  },

  // 7. Sơ đồ 4.2 (Luồng 1)
  {
    file: 'd04_2_flow1_telemetry.png',
    eyebrow: 'LUỒNG HOẠT ĐỘNG 1 · MỤC 4.2',
    section: 'Sơ đồ 4.2',
    title: 'Luồng 1: Từ số đo ngoài vườn đến màn hình theo dõi',
    subtitle: 'Quá trình truyền nhận định kỳ mỗi 5 giây cùng nhánh thông báo tức thời khi có sự cố phát sinh.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: repeat(5, 1fr); gap:12px; align-items:stretch;">
        <div class="card green">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">Đo tại vườn</div></div>
          <p class="card-desc">Cảm biến đọc độ ẩm đất (4 điểm), nhiệt độ, RH và trạng thái vận hành bơm/van.</p>
        </div>
        <div class="card blue">
          <div class="card-head"><span class="step-num">2</span><div class="card-title">Gửi qua 4G</div></div>
          <p class="card-desc">Bộ điều khiển STM32 đóng gói bản tin JSON gửi lên kênh <code class="k">/data</code>.</p>
        </div>
        <div class="card blue">
          <div class="card-head"><span class="step-num">3</span><div class="card-title">Máy chủ lưu</div></div>
          <p class="card-desc">Máy chủ VPS tiếp nhận (điều tiết tối đa 5s/gói) và ghi vào cơ sở dữ liệu.</p>
        </div>
        <div class="card teal">
          <div class="card-head"><span class="step-num">4</span><div class="card-title">Đẩy lên Web</div></div>
          <p class="card-desc">Máy chủ phát ngay thông tin mới qua kênh trực tuyến WebSocket.</p>
        </div>
        <div class="card green">
          <div class="card-head"><span class="step-num">5</span><div class="card-title">Cập nhật HMI</div></div>
          <p class="card-desc">Các con số, màu sắc sơ đồ vườn và đường biểu đồ tự động thay đổi.</p>
        </div>
      </div>
      <div class="card amber" style="margin-top:14px; display:flex; align-items:center; justify-content:space-between; gap:16px;">
        <div style="display:flex; align-items:center; gap:12px;">
          <div class="icon-box">${ICONS.alert}</div>
          <div>
            <div class="card-title">Nhánh bổ sung khi có thông báo sự kiện / sự cố từ vườn (Kênh <code class="k">/events</code>)</div>
            <p class="card-desc">Ví dụ: lượt tưới bắt đầu/kết thúc hoặc chạm giới hạn thời gian tối đa ➔ <strong>Máy chủ lưu sự việc & tạo cảnh báo</strong> ➔ Chuyển thẳng vào <strong>Bước 4</strong> để hiện thông báo trên Web.</p>
          </div>
        </div>
        <span class="pill amber">Không bị trễ nhịp</span>
      </div>
    `,
    footerHtml: `<span>⏱️ <strong>Mẹo kiểm tra:</strong> Luôn nhìn nhãn <em>"Cập nhật ... trước"</em> ở đầu trang để phân biệt số liệu vừa mới gửi lên với số liệu cũ còn lưu lại khi mất sóng.</span>`
  },

  // 8. Sơ đồ 4.3 (Luồng 2)
  {
    file: 'd04_3_flow2_open_web.png',
    eyebrow: 'LUỒNG HOẠT ĐỘNG 2 · MỤC 4.3',
    section: 'Sơ đồ 4.3',
    title: 'Luồng 2: Khi người dùng mở trang web hoặc chuyển trạm theo dõi',
    subtitle: 'Kết hợp tải dữ liệu nền ngay lập tức, mở đường nhận tin liên tục và tự động khôi phục khi mạng chập chờn.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: 1fr 1.25fr 1fr; gap:16px; align-items:center;">
        <div class="card green">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">Mở Web / Chọn trạm</div></div>
          <p class="card-desc">Người dùng truy cập địa chỉ web hoặc đổi trạm cần quan sát ở thanh đầu trang.</p>
        </div>
        <div style="display:grid; gap:10px;">
          <div class="card blue" style="padding:12px 15px;">
            <div class="card-head" style="margin-bottom:4px;"><span class="step-num">2A</span><div class="card-title">Lấy số liệu gần nhất & lịch sử đã lưu</div></div>
            <p class="card-desc">Gọi REST API (<code class="k">/latest</code>, <code class="k">/history</code>) để có thông tin vẽ ngay lên màn hình.</p>
          </div>
          <div class="card blue" style="padding:12px 15px;">
            <div class="card-head" style="margin-bottom:4px;"><span class="step-num">2B</span><div class="card-title">Mở kết nối nhận cập nhật liên tục</div></div>
            <p class="card-desc">Thiết lập kênh <code class="k">WebSocket</code> để chờ nhận các mẫu đo tiếp theo.</p>
          </div>
        </div>
        <div class="card green">
          <div class="card-head"><span class="step-num">3</span><div class="card-title">Hiển thị giao diện</div></div>
          <p class="card-desc">Vẽ sơ đồ thủy lực, các thẻ chỉ số và biểu đồ của đúng trạm đã chọn.</p>
        </div>
      </div>
      <div style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:14px; margin-top:16px;">
        <div class="card teal">
          <div class="card-head"><div class="icon-box">${ICONS.check}</div><div class="card-title">Khi kết nối ổn định</div></div>
          <p class="card-desc">Web tiếp tục nhận số liệu và sự kiện mới tức thời mà không cần bấm nút Làm mới.</p>
        </div>
        <div class="card amber">
          <div class="card-head"><div class="icon-box">${ICONS.refresh}</div><div class="card-title">Nếu kết nối bị gián đoạn</div></div>
          <p class="card-desc">Báo trạng thái mất kết nối và <strong>tự động thử nối lại sau khoảng 4 giây</strong> cho tới khi thông suốt.</p>
        </div>
        <div class="card slate">
          <div class="card-head"><div class="icon-box">${ICONS.clock}</div><div class="card-title">Chu kỳ hỏi lại 30 giây</div></div>
          <p class="card-desc">Cứ mỗi 30 giây, Web tự hỏi lại máy chủ (Bước 2A) để bù đắp các thông tin có thể bị bỏ lỡ.</p>
        </div>
      </div>
    `,
    footerHtml: `<span>🔍 <strong>Điểm cần phân biệt:</strong> Web còn nối được với Máy chủ VPS chưa đồng nghĩa thiết bị ngoài vườn đang gửi tin; cần xem thêm trạng thái trạm và thời gian mẫu cuối.</span>`
  },

  // 9. Sơ đồ 4.4 (Luồng 3)
  {
    file: 'd04_4_flow3_command.png',
    eyebrow: 'LUỒNG HOẠT ĐỘNG 3 · MỤC 4.4',
    section: 'Sơ đồ 4.4',
    title: 'Luồng 3: Từ thao tác trên web đến yêu cầu điều khiển ngoài vườn',
    subtitle: 'Mọi thao tác điều khiển đều phải vượt qua hai chốt kiểm tra (Quyền tài khoản & Điều kiện an toàn) trước khi phát xuống vườn.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:14px;">
        <div class="card green">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">Chọn thao tác</div></div>
          <p class="card-desc">Người dùng bấm nút điều khiển (ví dụ: yêu cầu <strong>Bật bơm</strong> hoặc <strong>Mở van B</strong>) và xác nhận.</p>
        </div>
        <div class="card amber">
          <div class="card-head"><span class="step-num">2</span><div class="card-title">Xét quyền tài khoản</div></div>
          <p class="card-desc">Đã đăng nhập và có quyền <strong>User</strong> hoặc <strong>Admin</strong>?</p>
          <div style="margin-top:8px; padding:8px; background:#ffe4e6; border-radius:8px; font-size:12px; color:#9f1239; font-weight:700;">
            ✘ Chưa đạt: Chặn & yêu cầu đăng nhập đúng quyền.
          </div>
        </div>
        <div class="card amber">
          <div class="card-head"><span class="step-num">3</span><div class="card-title">Xét điều kiện an toàn</div></div>
          <p class="card-desc">Bồn còn nước? Nếu bật bơm thì đã có ít nhất 1 van mở chưa?</p>
          <div style="margin-top:8px; padding:8px; background:#ffe4e6; border-radius:8px; font-size:12px; color:#9f1239; font-weight:700;">
            ✘ Bồn cạn / Van đóng hết: Chặn & báo rõ lý do.
          </div>
        </div>
        <div class="card blue">
          <div class="card-head"><span class="step-num">4</span><div class="card-title">Phát lệnh & Ghi sổ</div></div>
          <p class="card-desc">Máy chủ lưu vào sổ <code class="k">commands</code> và phát bản tin xuống kênh MQTT <code class="k">/command</code>.</p>
        </div>
      </div>
      <div style="display:grid; grid-template-columns: 1fr 1.4fr; gap:16px; margin-top:14px;">
        <div class="card rose">
          <div class="card-head"><div class="icon-box">${ICONS.xcircle}</div><div><div class="card-sub">Trường hợp đường truyền lỗi</div><div class="card-title">5A. Chưa gửi được qua MQTT (<code class="k">queued_offline</code>)</div></div></div>
          <p class="card-desc">Máy chủ ghi nhận trạng thái chưa gửi được. Hiện chưa có tiến trình tự động phát lại lệnh cũ, người vận hành cần kiểm tra kết nối trước khi thao tác lại.</p>
        </div>
        <div class="card green">
          <div class="card-head"><div class="icon-box">${ICONS.check}</div><div><div class="card-sub">Trường hợp gửi thành công</div><div class="card-title">5B. Đã phát lệnh (<code class="k">published_mqtt</code>) ➔ 6. Theo dõi phản hồi từ vườn</div></div></div>
          <p class="card-desc">Xác nhận yêu cầu đã lên đường truyền. Bước tiếp theo là quan sát số liệu mới từ trạm gửi về (<code class="k">/data</code>, <code class="k">/events</code>) và kiểm tra thực tế ngoài vườn.</p>
        </div>
      </div>
    `,
    footerHtml: `<span>⚠️ <strong>Nguyên tắc 3 mức:</strong> (1) Đã gửi yêu cầu từ web ≠ (2) Thiết bị đã nhận lệnh ≠ (3) Bơm/van ngoài vườn đã thực sự cấp nước.</span>`
  },

  // 10. Sơ đồ 4.5 (Luồng 4)
  {
    file: 'd04_5_flow4_reset_water.png',
    eyebrow: 'LUỒNG HOẠT ĐỘNG 4 · MỤC 4.5',
    section: 'Sơ đồ 4.5',
    title: 'Luồng 4: Đặt lại số lít nước hiển thị về 0 (Software Offset & Hardware Reset)',
    subtitle: 'Kết hợp trừ mốc bù trên máy chủ để giao diện về 0 ngay lập tức, đồng thời gửi lệnh đặt lại bộ đếm xuống vi điều khiển.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:14px;">
        <div class="card green">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">Bấm Đặt lại nước</div></div>
          <p class="card-desc">Người dùng chọn đặt lại số lít của một hàng (A, B, C) hoặc cả 3 hàng về 0.</p>
        </div>
        <div class="card blue">
          <div class="card-head"><span class="step-num">2</span><div class="card-title">Lưu mốc bù (Offset)</div></div>
          <p class="card-desc">Máy chủ ghi nhớ số lít thô hiện tại vào <code class="k">water_offsets.json</code> làm mốc bắt đầu mới.</p>
        </div>
        <div class="card teal">
          <div class="card-head"><span class="step-num">3</span><div class="card-title">Hiển thị 0,00 L ngay</div></div>
          <p class="card-desc">Giao diện Web hiển thị ngay <strong>0,00 lít</strong> cho đợt theo dõi mới và ghi lại lịch sử thao tác.</p>
        </div>
        <div class="card green">
          <div class="card-head"><span class="step-num">4</span><div class="card-title">Tính phần tăng thêm</div></div>
          <p class="card-desc">Khi có mẫu mới: <br/><strong>Hiển thị = Số thô − Mốc bù</strong>.<br/>Ví dụ: 15 L − 12 L = <strong>3 L</strong>.</p>
        </div>
      </div>
      <div class="card purple" style="margin-top:14px; display:flex; align-items:center; justify-content:space-between; gap:16px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <div class="icon-box">${ICONS.refresh}</div>
          <div>
            <div class="card-title">Nhánh song song xuống thiết bị: Gửi lệnh <code class="k">reset_water</code> qua MQTT & Tự động đồng bộ mốc</div>
            <p class="card-desc">Từ Bước 2, máy chủ đồng thời gửi lệnh xuống vườn. Khi bộ điều khiển STM32 nhận được và đặt biến đếm thô về <strong>0 L</strong> (nhỏ hơn mốc bù cũ), máy chủ tự động xóa mốc bù về 0 để tiếp tục tính chính xác.</p>
          </div>
        </div>
        <span class="pill purple">Tự xóa mốc cũ</span>
      </div>
    `,
    footerHtml: `<span>📊 <strong>Lưu ý khi đối chiếu CSV:</strong> Tệp sao lưu đã xuất trước thời điểm bấm Đặt lại vẫn giữ số tích lũy cũ của đợt trước đó.</span>`
  },

  // 11. Sơ đồ 4.6 (Luồng 5)
  {
    file: 'd04_6_flow5_config.png',
    eyebrow: 'LUỒNG HOẠT ĐỘNG 5 · MỤC 4.6',
    section: 'Sơ đồ 4.6',
    title: 'Luồng 5: Thay đổi và đồng bộ bộ thông số cài đặt tưới',
    subtitle: 'Nhờ cơ chế giữ bản tin mới nhất (MQTT Retained), thiết bị ngoài vườn vẫn nhận được bộ cài đặt ngay cả khi vừa kết nối lại.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:16px;">
        <div class="card green">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">Admin sửa & bấm Lưu</div></div>
          <p class="card-desc">Người quản trị chỉnh sửa lịch tưới, ngưỡng độ ẩm, hệ số VPD hoặc định mức nhỏ giọt rồi bấm <strong>Lưu & Gửi</strong>.</p>
        </div>
        <div class="card blue">
          <div class="card-head"><span class="step-num">2</span><div class="card-title">Máy chủ lưu bản cài đặt</div></div>
          <p class="card-desc">Máy chủ kiểm tra quyền Admin, lưu bền vững bộ cấu hình vào bảng <code class="k">devices</code> trong cơ sở dữ liệu.</p>
        </div>
        <div class="card purple">
          <div class="card-head"><span class="step-num">3</span><div class="card-title">Phát lên kênh <code class="k">/config</code></div></div>
          <p class="card-desc">Gửi bản tin JSON tới MQTT Broker với cờ <strong>Retain = True</strong> và mức <strong>QoS = 1</strong>.</p>
        </div>
      </div>
      <div style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:14px; margin-top:14px;">
        <div class="card amber">
          <div class="card-head"><div class="icon-box">${ICONS.alert}</div><div class="card-title">Nếu gửi MQTT chưa thành công</div></div>
          <p class="card-desc">Bản lưu trên máy chủ vẫn được giữ nguyên, nhưng giao diện báo chưa xác nhận gửi được xuống vườn.</p>
        </div>
        <div class="card teal">
          <div class="card-head"><div class="icon-box">${ICONS.clock}</div><div class="card-title">Nếu thiết bị đang mất sóng</div></div>
          <p class="card-desc">Nơi chuyển tin MQTT giữ lại bản cài đặt mới nhất và chờ thiết bị kết nối lại.</p>
        </div>
        <div class="card green">
          <div class="card-head"><div class="icon-box">${ICONS.check}</div><div class="card-title">4. Thiết bị nhận & áp dụng</div></div>
          <p class="card-desc">Khi đang kết nối (hoặc ngay khi nối lại), bộ điều khiển STM32 nhận bản cài đặt để vận hành.</p>
        </div>
      </div>
    `,
    footerHtml: `<span>📌 <strong>Ba mốc cần phân biệt:</strong> (1) Đang sửa trên màn hình ➔ (2) Đã lưu trên máy chủ ➔ (3) Thiết bị ngoài vườn đã nhận và áp dụng.</span>`
  },

  // 12. Sơ đồ 4.7 (Luồng 6)
  {
    file: 'd04_7_flow6_auth.png',
    eyebrow: 'LUỒNG HOẠT ĐỘNG 6 · MỤC 4.7',
    section: 'Sơ đồ 4.7',
    title: 'Luồng 6: Đăng nhập và kiểm tra phân quyền khi thao tác',
    subtitle: 'Quyền hạn được kiểm tra lại ở phía máy chủ trên mỗi yêu cầu bảo vệ, không chỉ dựa vào việc ẩn/hiện nút trên trình duyệt.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: repeat(5, 1fr); gap:12px;">
        <div class="card green">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">Nhập tài khoản</div></div>
          <p class="card-desc">Người dùng nhập tên đăng nhập và mật khẩu tại cửa sổ Tài khoản.</p>
        </div>
        <div class="card amber">
          <div class="card-head"><span class="step-num">2</span><div class="card-title">Kiểm tra mật khẩu</div></div>
          <p class="card-desc">Máy chủ đối chiếu mật khẩu băm.<br/><strong style="color:#be123c;">✘ Sai:</strong> Báo lỗi để nhập lại.</p>
        </div>
        <div class="card blue">
          <div class="card-head"><span class="step-num">3</span><div class="card-title">Cấp quyền phiên</div></div>
          <p class="card-desc">Cấp mã phiên (<code class="k">Token</code>) và mở giao diện theo quyền: Guest / User / Admin.</p>
        </div>
        <div class="card teal">
          <div class="card-head"><span class="step-num">4</span><div class="card-title">Gửi yêu cầu</div></div>
          <p class="card-desc">Người dùng bấm điều khiển bơm/van hoặc lưu thông số cài đặt.</p>
        </div>
        <div class="card green">
          <div class="card-head"><span class="step-num">5</span><div class="card-title">Thẩm định & Xử lý</div></div>
          <p class="card-desc"><strong style="color:#047857;">✔ Đủ quyền:</strong> Xử lý tiếp.<br/><strong style="color:#be123c;">✘ Hết hạn/Thiếu quyền:</strong> Chặn (401/403).</p>
        </div>
      </div>
    `,
    footerHtml: `<span>🔐 <strong>Phân cấp 3 bậc:</strong> <strong>Guest</strong> chỉ xem giám sát & hướng dẫn · <strong>User</strong> được điều khiển tưới & xem nhật ký · <strong>Admin</strong> được chỉnh cài đặt & quản lý tài khoản.</span>`
  },

  // 13. Sơ đồ 4.8 (Luồng 7)
  {
    file: 'd04_8_flow7_backup.png',
    eyebrow: 'LUỒNG HOẠT ĐỘNG 7 · MỤC 4.8',
    section: 'Sơ đồ 4.8',
    title: 'Luồng 7: Giữ lại dữ liệu theo hai hướng độc lập để xem và đối chiếu',
    subtitle: 'Kết hợp tạo tệp CSV ngay tại máy chủ VPS và đồng bộ tăng dần (Incremental Sync) lên Google Drive.',
    bodyHtml: `
      <div class="card dark-teal" style="margin-bottom:14px; display:flex; align-items:center; justify-content:space-between;">
        <div style="display:flex; align-items:center; gap:12px;">
          <div class="icon-box">${ICONS.database}</div>
          <div>
            <div class="card-sub">Nguồn dữ liệu gốc</div>
            <div class="card-title">SỐ LIỆU ĐO TỪ VƯỜN ĐÃ LƯU TRONG CƠ SỞ DỮ LIỆU MÁY CHỦ (SQLite <code class="k">telemetry_logs</code>)</div>
          </div>
        </div>
        <span class="pill green">Lưu liên tục 24/7</span>
      </div>
      <div style="display:grid; grid-template-columns: 1fr 1.35fr; gap:16px;">
        <div class="card amber">
          <div class="card-head"><div class="icon-box">${ICONS.file}</div><div><div class="card-sub">Hướng 1 · Tại máy chủ VPS</div><div class="card-title">BẢN SAO CỤC BỘ TRÊN MÁY CHỦ</div></div></div>
          <ul class="card-list">
            <li>Tiến trình nền tự động chạy <strong>mỗi 30 phút</strong> (hoặc khi người dùng bấm nút tạo ngay).</li>
            <li>Trích xuất toàn bộ số liệu trong ngày của từng trạm ra tệp bảng tính <strong>CSV chuẩn 27 cột</strong>.</li>
            <li>Lưu trong thư mục <code class="k">backups/</code> trên VPS để người dùng tải về máy bất cứ lúc nào.</li>
          </ul>
        </div>
        <div class="card purple">
          <div class="card-head"><div class="icon-box">${ICONS.cloud}</div><div><div class="card-sub">Hướng 2 · Đám mây độc lập</div><div class="card-title">BẢN SAO TRÊN GOOGLE DRIVE (GOOGLE APPS SCRIPT)</div></div></div>
          <ul class="card-list">
            <li><strong>Bước 1:</strong> Yêu cầu phần số liệu mới chưa sao lưu (dựa theo mốc con trỏ <code class="k">after_id</code>).</li>
            <li><strong>Bước 2 (Kiểm tra toàn vẹn):</strong> Đối chiếu mã băm <code class="k">SHA-256</code> và số dòng nhận về:
              <br/>• <strong style="color:#047857;">✔ Đạt:</strong> Gộp vào tệp CSV theo trạm & ngày (chống ghi trùng), lưu lên Drive và cập nhật mốc <code class="k">after_id</code> mới.
              <br/>• <strong style="color:#b45309;">✘ Chưa đạt:</strong> Giữ nguyên mốc sao lưu cũ để lần chạy tiếp theo tải lại phần còn thiếu.</li>
          </ul>
        </div>
      </div>
    `,
    footerHtml: `<span>🛡️ <strong>An toàn dữ liệu:</strong> Cơ chế kiểm tra mã băm SHA-256 và con trỏ <code class="k">after_id</code> giúp bản sao trên Google Drive không bị trùng dòng hay mất mẫu khi mạng gián đoạn.</span>`
  },

  // 14. Sơ đồ 6.1
  {
    file: 'd06_1_mqtt_path.png',
    eyebrow: 'GIAO THỨC MQTT · MỤC 6.1',
    section: 'Sơ đồ 6.1',
    title: 'Thông tin đi qua những đâu trong mô hình truyền tin MQTT?',
    subtitle: 'Trang web không nối trực tiếp với mạch STM32 mà làm việc qua Máy chủ; MQTT Broker làm nhiệm vụ chuyển phát bản tin.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: 1fr auto 1fr auto 1fr auto 1fr; gap:8px; align-items:center;">
        <div class="card green">
          <div class="card-head"><div class="icon-box">${ICONS.chip}</div><div><div class="card-sub">Thiết bị biên</div><div class="card-title">NGOÀI VƯỜN</div></div></div>
          <p class="card-desc">Bộ điều khiển STM32 và cụm cảm biến, rơ-le bơm/van.</p>
        </div>
        <div class="arrow-h"><span class="pill green">Qua sóng 4G</span>${arrowBiSvg}<span style="font-size:11px;">MQTT/TLS</span></div>
        <div class="card blue">
          <div class="card-head"><div class="icon-box">${ICONS.broker}</div><div><div class="card-sub">Trạm trung gian</div><div class="card-title">MQTT BROKER</div></div></div>
          <p class="card-desc">Nhận và chuyển bản tin đến đúng bên đăng ký theo tên kênh (Topic).</p>
        </div>
        <div class="arrow-h"><span class="pill blue">Bản tin JSON</span>${arrowBiSvg}<span style="font-size:11px;">QoS 1</span></div>
        <div class="card dark-teal">
          <div class="card-head"><div class="icon-box">${ICONS.server}</div><div><div class="card-sub">Backend VPS</div><div class="card-title">MÁY CHỦ</div></div></div>
          <p class="card-desc">Xử lý yêu cầu, kiểm tra điều kiện và lưu trữ số liệu vào CSDL.</p>
        </div>
        <div class="arrow-h"><span class="pill">HTTPS / WS</span>${arrowBiSvg}<span style="font-size:11px;">Thông tin Web</span></div>
        <div class="card teal">
          <div class="card-head"><div class="icon-box">${ICONS.globe}</div><div><div class="card-sub">Trình duyệt</div><div class="card-title">TRANG WEB</div></div></div>
          <p class="card-desc">Hiển thị giao diện theo dõi và nhận thao tác của người dùng.</p>
        </div>
      </div>
    `,
    footerHtml: `<span>📡 <strong>Ưu điểm của MQTT:</strong> Gói tin cực nhẹ, tiêu tốn ít băng thông 4G và tự động duy trì kết nối ổn định cho thiết bị đặt ngoài đồng ruộng.</span>`
  },

  // 15. Sơ đồ 6.2 (Cấu trúc địa chỉ Topic MQTT)
  {
    file: 'd06_2_topic_anatomy.png',
    eyebrow: 'GIAO THỨC MQTT · MỤC 6.2',
    section: 'Sơ đồ 6.2',
    title: 'Cách đọc cấu trúc địa chỉ của một kênh bản tin (MQTT Topic)',
    subtitle: 'Mỗi địa chỉ bản tin gồm 3 phần phân cách bằng dấu gạch chéo (/): Nhánh hệ thống, Mã trạm và Loại thông tin.',
    bodyHtml: `
      <div style="background:#0f172a; color:#fff; border-radius:18px; padding:20px 26px; margin-bottom:16px; display:flex; align-items:center; justify-content:center; gap:10px; font-family:'Consolas',monospace; font-size:26px; font-weight:800;">
        <span style="background:#1e293b; color:#38bdf8; padding:8px 16px; border-radius:10px; border:1px solid #334155;">iot / devices</span>
        <span style="color:#64748b;">/</span>
        <span style="background:#064e3b; color:#34d399; padding:8px 16px; border-radius:10px; border:1px solid #059669;">tram_01</span>
        <span style="color:#64748b;">/</span>
        <span style="background:#3b0764; color:#c084fc; padding:8px 16px; border-radius:10px; border:1px solid #7e22ce;">data</span>
      </div>
      <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:16px;">
        <div class="card blue">
          <div class="card-head"><span class="step-num">Phần 1</span><div class="card-title">iot/devices</div></div>
          <p class="card-desc"><strong>Phần tên chung của hệ thống:</strong> Xác định nhánh bản tin thuộc hệ thống thiết bị IoT nông nghiệp.</p>
        </div>
        <div class="card green">
          <div class="card-head"><span class="step-num">Phần 2</span><div class="card-title">tram_01 (<code class="k">{device_id}</code>)</div></div>
          <p class="card-desc"><strong>Mã định danh trạm đang gửi/nhận:</strong> Giúp máy chủ phân biệt chính xác dữ liệu thuộc khu vườn nào.</p>
        </div>
        <div class="card purple">
          <div class="card-head"><span class="step-num">Phần 3</span><div class="card-title">data / events / command...</div></div>
          <p class="card-desc"><strong>Loại thông tin:</strong> <code class="k">data</code> (số đo), <code class="k">events</code> (sự kiện), <code class="k">status</code> (kết nối), <code class="k">command</code> (lệnh), <code class="k">config</code> (cài đặt).</p>
        </div>
      </div>
    `,
    footerHtml: `<span>🔑 <strong>Quy tắc đồng nhất:</strong> Máy chủ nhận diện trạm theo mã nằm trong địa chỉ kênh (<code class="k">device_id</code>), do đó mã trên kênh và mã trong nội dung JSON phải trùng khớp.</span>`
  },

  // 16. Sơ đồ 6.5
  {
    file: 'd06_5_command_lifecycle.png',
    eyebrow: 'GIAO THỨC MQTT · MỤC 6.5',
    section: 'Sơ đồ 6.5',
    title: 'Một thao tác trên Web được chuyển thành lệnh và đối chiếu kết quả ra sao?',
    subtitle: 'Ví dụ minh họa khi người vận hành bấm nút "Mở van B" trên giao diện Web HMI.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: repeat(5, 1fr); gap:12px;">
        <div class="card green">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">Chọn Mở van B</div></div>
          <p class="card-desc">Người dùng bấm nút <strong>Mở van</strong> ở thẻ Hàng B trên màn hình Web HMI.</p>
        </div>
        <div class="card blue">
          <div class="card-head"><span class="step-num">2</span><div class="card-title">Phát lệnh <code class="k">/command</code></div></div>
          <p class="card-desc">Máy chủ kiểm tra quyền & điều kiện rồi gửi tin <code class="k">{"action":"start","row":2}</code>.</p>
        </div>
        <div class="card blue">
          <div class="card-head"><span class="step-num">3</span><div class="card-title">STM32 xử lý</div></div>
          <p class="card-desc">Khi nhận được tin, bộ điều khiển kiểm tra bồn nước và kích mở rơ-le van B.</p>
        </div>
        <div class="card teal">
          <div class="card-head"><span class="step-num">4</span><div class="card-title">Báo trạng thái mới</div></div>
          <p class="card-desc">Thiết bị gửi trạng thái <code class="k">valve:true</code> qua <code class="k">/data</code> và sự kiện <code class="k">manual_start</code> qua <code class="k">/events</code>.</p>
        </div>
        <div class="card green">
          <div class="card-head"><span class="step-num">5</span><div class="card-title">Cập nhật màn hình</div></div>
          <p class="card-desc">Máy chủ đẩy dữ liệu mới lên Web để đổi màu van B sang xanh và ghi Nhật ký.</p>
        </div>
      </div>
    `,
    footerHtml: `<span>🔍 <strong>Lưu ý kiểm chứng:</strong> Thông báo "Đã gửi lệnh" ở Bước 2 chỉ xác nhận phần mềm đã phát tin; cần xem trạng thái ở Bước 5 và quan sát nước thực tế ngoài vườn.</span>`
  },

  // 17. Sơ đồ 7.3
  {
    file: 'd07_3_data_relations.png',
    eyebrow: 'CƠ SỞ DỮ LIỆU · MỤC 7.3',
    section: 'Sơ đồ 7.3',
    title: 'Dữ liệu của một trạm và tài khoản được nối với nhau ra sao?',
    subtitle: 'Mã thiết bị (device_id) và mã tài khoản (performer_id) là hai khóa liên kết toàn bộ các sổ theo dõi trong cơ sở dữ liệu.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: 1fr 1.35fr 1fr; gap:18px; align-items:center;">
        <div style="display:grid; gap:16px;">
          <div class="card green">
            <div class="card-head"><div class="icon-box">${ICONS.chip}</div><div><div class="card-sub">Khóa thiết bị</div><div class="card-title">MỘT TRẠM (<code class="k">device_id</code>)</div></div></div>
            <p class="card-desc">Ví dụ: <code class="k">stm32_hvnn_test_01</code>. Tên hiển thị có thể đổi nhưng mã trạm luôn cố định.</p>
          </div>
          <div class="card purple">
            <div class="card-head"><div class="icon-box">${ICONS.user}</div><div><div class="card-sub">Khóa người dùng</div><div class="card-title">TÀI KHOẢN (<code class="k">users</code>)</div></div></div>
            <p class="card-desc">Lưu thông tin người vận hành hoặc quản trị viên thực hiện thao tác trên web.</p>
          </div>
        </div>
        <div style="display:grid; gap:12px;">
          <div class="card blue" style="padding:12px 16px;">
            <div style="display:flex;justify-content:space-between;align-items:center;"><strong class="card-title">1. Số đo & Trạng thái (<code class="k">telemetry_logs</code>, <code class="k">sensor_data</code>)</strong><span class="pill green">Gắn với Mã trạm</span></div>
            <p class="card-desc" style="margin-top:4px;">Trả lời câu hỏi: <em>Trạm đã gửi những mẫu đo độ ẩm, nhiệt độ, VPD và lượng nước nào?</em></p>
          </div>
          <div class="card amber" style="padding:12px 16px;">
            <div style="display:flex;justify-content:space-between;align-items:center;"><strong class="card-title">2. Sự kiện & Cảnh báo (<code class="k">event_logs</code>, <code class="k">alerts</code>)</strong><span class="pill green">Gắn với Mã trạm</span></div>
            <p class="card-desc" style="margin-top:4px;">Trả lời câu hỏi: <em>Đã có lượt tưới tự động hay cảnh báo bồn cạn nào được báo về?</em></p>
          </div>
          <div class="card teal" style="padding:12px 16px;">
            <div style="display:flex;justify-content:space-between;align-items:center;"><strong class="card-title">3. Yêu cầu điều khiển (<code class="k">commands</code>)</strong><span class="pill blue">Nối Trạm + Tài khoản</span></div>
            <p class="card-desc" style="margin-top:4px;">Trả lời câu hỏi: <em>Ai đã yêu cầu bơm/van của trạm này làm gì và trạng thái gửi ra sao?</em></p>
          </div>
          <div class="card slate" style="padding:12px 16px;">
            <div style="display:flex;justify-content:space-between;align-items:center;"><strong class="card-title">4. Nhật ký hoạt động (<code class="k">history</code>)</strong><span class="pill purple">Gắn với Tài khoản</span></div>
            <p class="card-desc" style="margin-top:4px;">Trả lời câu hỏi: <em>Hệ thống đã ghi nhận thao tác đăng nhập, đổi cấu hình hay quản trị nào?</em></p>
          </div>
        </div>
        <div class="card dark-teal" style="height:100%; display:flex; flex-direction:column; justify-content:center;">
          <div class="icon-box" style="margin-bottom:12px;">${ICONS.activity}</div>
          <div class="card-title" style="font-size:18px; margin-bottom:8px;">Tra cứu chéo khi phân tích sự việc</div>
          <p class="card-desc">Nhờ liên kết chung theo mã trạm và thời gian, người vận hành có thể đặt cạnh nhau: <strong>Lệnh đã bấm</strong> ➔ <strong>Sự kiện thiết bị báo</strong> ➔ <strong>Diễn biến độ ẩm đất sau đó</strong>.</p>
        </div>
      </div>
    `,
    footerHtml: `<span>🗂️ <strong>Nguyên tắc quản lý:</strong> Khi đổi tên hiển thị của trạm trong Cài đặt, toàn bộ lịch sử số đo và nhật ký vẫn được bảo toàn nguyên vẹn theo mã <code class="k">device_id</code>.</span>`
  },

  // 18. Sơ đồ 7.4
  {
    file: 'd07_4_time_meaning.png',
    eyebrow: 'CƠ SỞ DỮ LIỆU & THỜI GIAN · MỤC 7.4',
    section: 'Sơ đồ 7.4',
    title: 'Phân biệt ba mốc thời gian: Giờ ghi mẫu, Giờ máy chủ nhận và Giờ đang xem',
    subtitle: 'Hiểu đúng từng mốc thời gian giúp đọc chính xác chỉ báo "Cập nhật cách đây..." và trục thời gian trên biểu đồ.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: 1fr auto 1fr auto 1fr; gap:12px; align-items:stretch;">
        <div class="card green">
          <div class="card-head"><div class="icon-box">${ICONS.clock}</div><div><div class="card-sub">Mốc 1 · Tại mạch STM32</div><div class="card-title">Ở VƯỜN · 13:30:00</div></div></div>
          <div style="margin:8px 0;"><span class="pill green">Trường <code class="k">recorded_at</code></span></div>
          <p class="card-desc">Thời điểm thiết bị ngoài vườn ghi nhận mẫu đo (theo đồng hồ RTC DS3231). Dùng để vẽ trục thời gian trên biểu đồ phân tích.</p>
        </div>
        <div class="arrow-h"><span class="pill blue">+8 giây</span>${arrowRightSvg}<span style="font-size:11px;color:#64748b">Truyền 4G</span></div>
        <div class="card blue">
          <div class="card-head"><div class="icon-box">${ICONS.server}</div><div><div class="card-sub">Mốc 2 · Tại Backend VPS</div><div class="card-title">MÁY CHỦ · 13:30:08</div></div></div>
          <div style="margin:8px 0;"><span class="pill blue">Trường <code class="k">received_at</code></span></div>
          <p class="card-desc">Thời điểm máy chủ VPS thực sự nhận được bản tin MQTT và ghi vào cơ sở dữ liệu. Dùng để kiểm tra độ trễ đường truyền.</p>
        </div>
        <div class="arrow-h"><span class="pill amber">+52 giây</span>${arrowRightSvg}<span style="font-size:11px;color:#64748b">Mở trình duyệt</span></div>
        <div class="card teal">
          <div class="card-head"><div class="icon-box">${ICONS.globe}</div><div><div class="card-sub">Mốc 3 · Tại trình duyệt</div><div class="card-title">NGƯỜI XEM · 13:31:00</div></div></div>
          <div style="margin:8px 0;"><span class="pill">Đồng hồ máy người dùng</span></div>
          <p class="card-desc">Thời điểm người vận hành nhìn vào màn hình. Lúc này mẫu đo cách giờ ghi <strong>60 giây</strong> và cách giờ nhận <strong>52 giây</strong>.</p>
        </div>
      </div>
    `,
    footerHtml: `<span>🌐 <strong>Thống nhất múi giờ:</strong> Chuỗi giờ <code class="k">13:30:00+07:00</code> (giờ Việt Nam) và <code class="k">06:30:00Z</code> (giờ chuẩn UTC) biểu diễn cùng một thời điểm vật lý.</span>`
  },

  // 19. Sơ đồ 8.6
  {
    file: 'd08_6_rest_websocket.png',
    eyebrow: 'API REST & WEBSOCKET · MỤC 8.6',
    section: 'Sơ đồ 8.6',
    title: 'Vì sao trang web tự động thay đổi số liệu mà không cần bấm Làm mới?',
    subtitle: 'Sự phối hợp giữa REST API (lấy dữ liệu nền khi mở trang) và WebSocket (đẩy bản tin mới tức thời).',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:14px;">
        <div class="card green">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">Tải dữ liệu ban đầu</div></div>
          <p class="card-desc">Khi mở trang, Web gọi REST API (<code class="k">GET /latest</code>, <code class="k">/history</code>) để lấy số liệu đã lưu và hiển thị ngay.</p>
        </div>
        <div class="card blue">
          <div class="card-head"><span class="step-num">2</span><div class="card-title">Mở đường WebSocket</div></div>
          <p class="card-desc">Trình duyệt mở kết nối thường trực tại địa chỉ <code class="k">/ws/sensor_data</code> tới máy chủ VPS.</p>
        </div>
        <div class="card purple">
          <div class="card-head"><span class="step-num">3</span><div class="card-title">Máy chủ đẩy tin mới</div></div>
          <p class="card-desc">Mỗi khi có bản tin từ vườn gửi lên, máy chủ chuyển ngay bản tin đó qua đường kết nối đang mở.</p>
        </div>
        <div class="card green">
          <div class="card-head"><span class="step-num">4</span><div class="card-title">Kiểm tra & Vẽ lại</div></div>
          <p class="card-desc">Web kiểm tra đúng mã trạm đang chọn rồi tự động cập nhật chỉ số, sơ đồ vườn, biểu đồ và nhật ký.</p>
        </div>
      </div>
    `,
    footerHtml: `<span>⚡ <strong>Hiệu quả vận hành:</strong> Người dùng vừa có ngay lịch sử khi mới mở trang (nhờ REST API), vừa xem được biến động trực tiếp từng 5 giây (nhờ WebSocket).</span>`
  },

  // 20. Sơ đồ 9.1
  {
    file: 'd09_1_three_strategies.png',
    eyebrow: 'BA PHƯƠNG ÁN TƯỚI ĐỐI CHỨNG · MỤC 9.1',
    section: 'Sơ đồ 9.1',
    title: 'Nhìn nhanh sự khác nhau giữa ba phương án tưới đối chứng (A, B, C)',
    subtitle: 'Ba hàng cây cùng đặt trong một khu vườn nhưng áp dụng ba nguyên lý quyết định tưới khác nhau để phục vụ nghiên cứu so sánh.',
    bodyHtml: `
      <div class="card dark-teal" style="text-align:center; margin-bottom:14px; padding:12px;">
        <strong style="font-size:16px;">CÙNG THEO DÕI BA HÀNG CÂY CÀ CHUA (MỖI HÀNG 4 CHẬU · CÙNG NGUỒN NƯỚC CẤP)</strong>
      </div>
      <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:16px;">
        <div class="card blue">
          <div class="card-head"><div class="icon-box">${ICONS.clock}</div><div><div class="card-sub">Phương án đối chứng nền</div><div class="card-title">HÀNG A · TƯỚI THEO GIỜ</div></div></div>
          <ul class="card-list">
            <li><strong>Căn cứ bắt đầu:</strong> Đến đúng mốc giờ đặt sẵn trong ngày (mặc định <code class="k">06:00</code> và <code class="k">17:00</code>).</li>
            <li><strong>Căn cứ dừng:</strong> Đủ lượng nước mục tiêu (2,0 L) hoặc đủ thời lượng giây.</li>
            <li><strong>Đặc điểm:</strong> Không xét độ ẩm đất hay thời tiết khi bắt đầu.</li>
          </ul>
        </div>
        <div class="card green">
          <div class="card-head"><div class="icon-box">${ICONS.droplet}</div><div><div class="card-sub">Phương án phản hồi theo đất</div><div class="card-title">HÀNG B · TƯỚI THEO ĐẤT</div></div></div>
          <ul class="card-list">
            <li><strong>Căn cứ bắt đầu:</strong> Độ ẩm trung bình 2 cảm biến <code class="k">B-1</code>, <code class="k">B-3</code> xuống <strong>dưới 35%</strong>.</li>
            <li><strong>Căn cứ dừng:</strong> Độ ẩm đạt <strong>từ 55%</strong> (hoặc chạm giới hạn nước / thời gian).</li>
            <li><strong>Đặc điểm:</strong> Có khoảng <strong>nghỉ chờ thấm 30 phút</strong> sau mỗi lượt tưới.</li>
          </ul>
        </div>
        <div class="card amber">
          <div class="card-head"><div class="icon-box">${ICONS.sun}</div><div><div class="card-sub">Phương án kết hợp vi khí hậu</div><div class="card-title">HÀNG C · ĐẤT + KHÔNG KHÍ (VPD)</div></div></div>
          <ul class="card-list">
            <li><strong>Căn cứ bắt đầu:</strong> Độ ẩm trung bình <code class="k">C-1</code>, <code class="k">C-3</code> kết hợp chỉ số khô hạn <strong>VPD</strong>.</li>
            <li><strong>Tự động điều chỉnh:</strong> Khi trời nóng khô (<code class="k">VPD ≥ 1,50 kPa</code>), tự nâng ngưỡng ẩm thêm <strong>+8%</strong> và tăng lượng nước <strong>+35%</strong>.</li>
            <li><strong>Đặc điểm:</strong> Phản ứng sớm hơn khi nhu cầu bốc thoát hơi nước cao.</li>
          </ul>
        </div>
      </div>
      <div class="card teal" style="margin-top:14px; text-align:center; padding:12px;">
        <strong style="font-size:15px; color:#0f766e;">➔ Giao diện Web HMI hiển thị song song trạng thái, lịch sử độ ẩm và lượng nước ước tính của cả A / B / C trên cùng thang đo</strong>
      </div>
    `,
    footerHtml: `<span>🔬 <strong>Ý nghĩa thực nghiệm:</strong> Giúp đối chiếu trực quan lượng nước tiêu thụ và độ ổn định ẩm độ đất giữa tưới hẹn giờ truyền thống (A), tưới theo đất (B) và tưới thông minh bù VPD (C).</span>`
  },

  // 21. Sơ đồ 9.2 (Hàng B)
  {
    file: 'd09_2_row_b_logic.png',
    eyebrow: 'THUẬT TOÁN TƯỚI TỰ ĐỘNG · MỤC 9.3',
    section: 'Sơ đồ 9.2',
    title: 'Lưu đồ một chu kỳ tưới tự động của Hàng B theo độ ẩm đất',
    subtitle: 'Sử dụng cặp ngưỡng Bật (35%) và Dừng (55%) kết hợp thời gian nghỉ chờ thấm để chống bật/tắt bơm liên tục.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:14px;">
        <div class="card blue">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">Đọc & Tính trung bình</div></div>
          <p class="card-desc">Đọc số đo hai cảm biến đất tại chậu <code class="k">B-1</code> và <code class="k">B-3</code>, sau đó tính giá trị độ ẩm trung bình của Hàng B.</p>
        </div>
        <div class="card amber">
          <div class="card-head"><span class="step-num">2</span><div class="card-title">Xét ngưỡng bắt đầu (< 35%)</div></div>
          <p class="card-desc">Kiểm tra: <strong>Đất dưới 35%</strong> và hàng đang sẵn sàng (chế độ AUTO, bồn còn nước)?</p>
          <div style="margin-top:6px; font-size:12.5px; color:#92400e; font-weight:700;">• Nếu chưa: Tiếp tục chờ và theo dõi.</div>
        </div>
        <div class="card green">
          <div class="card-head"><span class="step-num">3</span><div class="card-title">Mở van B & Bật bơm</div></div>
          <p class="card-desc">Khi đất khô dưới 35%, bộ điều khiển mở van điện từ nhánh B và kích hoạt bơm cấp nước.</p>
        </div>
      </div>
      <div style="display:grid; grid-template-columns: 1fr 1.3fr 1fr; gap:14px; margin-top:14px;">
        <div class="card teal">
          <div class="card-head"><span class="step-num">4</span><div class="card-title">Theo dõi trong lúc tưới</div></div>
          <p class="card-desc">Liên tục cập nhật độ ẩm đất mới, thời gian đã chạy và lượng nước ước tính của lượt tưới.</p>
        </div>
        <div class="card rose">
          <div class="card-head"><span class="step-num">5</span><div class="card-title">Dừng khi chạm 1 trong 3 điều kiện</div></div>
          <ul class="card-list">
            <li>Độ ẩm trung bình đạt <strong>từ 55% trở lên</strong></li>
            <li>Đạt đủ <strong>lượng nước giới hạn</strong> (ví dụ 2,00 L)</li>
            <li>Hoặc chạm <strong>thời gian tối đa</strong> (900 giây)</li>
          </ul>
        </div>
        <div class="card purple">
          <div class="card-head"><span class="step-num">6</span><div class="card-title">Nghỉ chờ thấm 30 phút</div></div>
          <p class="card-desc">Đóng van B và chờ <strong>1.800 giây</strong> để nước ngấm đều vào đất trước khi quay lại Bước 1 đánh giá tiếp.</p>
        </div>
      </div>
    `,
    footerHtml: `<span>💧 <strong>Vai trò của khoảng nghỉ thấm:</strong> Nước từ đầu nhỏ giọt cần thời gian lan tỏa tới đầu dò cảm biến; nghỉ 30 phút giúp tránh việc vừa tắt đã tưới lặp lại ngay.</span>`
  },

  // 22. Sơ đồ 9.3 (Hàng C - VPD)
  {
    file: 'd09_3_row_c_vpd.png',
    eyebrow: 'THUẬT TOÁN BÙ KHÍ HẬU VPD · MỤC 9.4',
    section: 'Sơ đồ 9.3',
    title: 'Cách Hàng C tự động điều chỉnh ngưỡng tưới và lượng nước theo chỉ số VPD',
    subtitle: 'Ví dụ minh họa theo bộ thông số mặc định khi chỉ số thiếu hụt áp suất hơi nước VPD vượt mốc 1,50 kPa.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: 1fr auto 1fr; gap:12px; align-items:center; margin-bottom:16px;">
        <div class="card blue" style="padding:12px 16px;">
          <div class="card-head" style="margin-bottom:4px;"><div class="icon-box">${ICONS.sun}</div><div><div class="card-sub">Đầu vào vi khí hậu</div><div class="card-title">1. Đo Nhiệt độ (T) + Độ ẩm không khí (RH)</div></div></div>
        </div>
        <div class="arrow-h">${arrowRightSvg}</div>
        <div class="card amber" style="padding:12px 16px;">
          <div class="card-head" style="margin-bottom:4px;"><div class="icon-box">${ICONS.activity}</div><div><div class="card-sub">Tính toán & So sánh mốc 1,50 kPa</div><div class="card-title">2. Tính VPD (kPa) và xét điều kiện: <code class="k">VPD ≥ 1,50 kPa</code>?</div></div></div>
        </div>
      </div>
      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:18px;">
        <div class="card green">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span class="pill green">Khi VPD < 1,50 kPa (Không khí dịu mát)</span>
            <strong style="color:#047857;font-size:13px;">GIỮ MỨC CƠ SỞ</strong>
          </div>
          <div class="card-title" style="font-size:18px; margin-bottom:8px;">Dùng bộ thông số nền của Hàng C</div>
          <ul class="card-list">
            <li>Ngưỡng bắt đầu tưới: khi đất <strong>dưới 38%</strong></li>
            <li>Ngưỡng dừng tưới: khi đất đạt <strong>từ 58%</strong></li>
            <li>Lượng nước mục tiêu: <strong>2,00 lít / lượt</strong></li>
          </ul>
        </div>
        <div class="card rose" style="background:linear-gradient(180deg, #fff7ed 0%, #ffffff 100%); border-color:#fb923c;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span class="pill amber">Khi VPD ≥ 1,50 kPa (Trời nắng nóng khô)</span>
            <strong style="color:#c2410c;font-size:13px;">BÙ TĂNG CƯỜNG VPD</strong>
          </div>
          <div class="card-title" style="font-size:18px; margin-bottom:8px; color:#9a3412;">Dùng bộ thông số đã cộng bù VPD</div>
          <ul class="card-list">
            <li>Ngưỡng bắt đầu tưới: nâng lên <strong>dưới 46%</strong> <em>(+8 điểm %)</em></li>
            <li>Ngưỡng dừng tưới: nâng lên <strong>từ 66%</strong> <em>(+8 điểm %)</em></li>
            <li>Lượng nước mục tiêu: tăng lên <strong>2,70 lít / lượt</strong> <em>(×1,35 = +35%)</em></li>
          </ul>
        </div>
      </div>
      <div class="card slate" style="margin-top:14px; text-align:center; padding:11px;">
        <strong style="font-size:14px;">3. Đem bộ ngưỡng đã chọn so sánh với độ ẩm trung bình Hàng C (<code class="k">C-1</code>, <code class="k">C-3</code>) · Vẫn áp dụng giới hạn thời gian tối đa và khóa an toàn bồn nước</strong>
      </div>
    `,
    footerHtml: `<span>🌡️ <strong>Ví dụ trực quan:</strong> Nếu đất Hàng C đang ở mức <strong>42%</strong>, trời mát (ngưỡng 38%) hàng chưa tưới; nhưng khi trời nắng gắt VPD ≥ 1,50 kPa (ngưỡng nâng lên 46%), Hàng C sẽ chủ động tưới sớm để chống héo.</span>`
  },

  // 23. Sơ đồ 10.1 (ADC -> %)
  {
    file: 'd10_1_adc_to_moisture.png',
    eyebrow: 'CÔNG THỨC QUY ĐỔI · MỤC 10.3',
    section: 'Sơ đồ 10.1',
    title: 'Quy đổi từ số đọc cảm biến thô (ADC) sang phần trăm độ ẩm đất (0–100%)',
    subtitle: 'Mỗi cảm biến điện dung có hai mốc hiệu chuẩn Khô (0%) và Ướt (100%) riêng để nội suy tuyến tính.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:14px;">
        <div class="card blue">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">Đọc số đếm ADC</div></div>
          <p class="card-desc">Vi điều khiển đọc giá trị điện áp số từ chân cảm biến.<br/>Ví dụ: <code class="k">ADC = 2.175</code>.</p>
        </div>
        <div class="card amber">
          <div class="card-head"><span class="step-num">2</span><div class="card-title">So hai mốc chuẩn</div></div>
          <p class="card-desc">Đặt vào khoảng giữa:<br/>• <strong>Mốc Khô (0%):</strong> <code class="k">3.100</code><br/>• <strong>Mốc Ướt (100%):</strong> <code class="k">1.250</code></p>
        </div>
        <div class="card green">
          <div class="card-head"><span class="step-num">3</span><div class="card-title">Nội suy thang 0–100%</div></div>
          <p class="card-desc">Tính tỷ lệ: <br/><code class="k">(3100 - 2175) / (3100 - 1250) × 100 = 50%</code> (kẹp trong 0–100%).</p>
        </div>
        <div class="card teal">
          <div class="card-head"><span class="step-num">4</span><div class="card-title">Làm mượt & Sử dụng</div></div>
          <p class="card-desc">Lọc mượt tín hiệu rồi gửi lên Web HMI và đưa vào bộ xét ngưỡng tưới B, C.</p>
        </div>
      </div>
    `,
    footerHtml: `<span>📐 <strong>Lưu ý kỹ thuật:</strong> Cảm biến độ ẩm đất điện dung có số đọc ADC giảm dần khi đất càng ướt (Mốc Khô 3.100 > Mốc Ướt 1.250).</span>`
  },

  // 24. Sơ đồ 11.1 (Bảo mật & Xác thực)
  {
    file: 'd11_1_auth_security.png',
    eyebrow: 'BẢO MẬT & KIỂM SOÁT TRUY CẬP · MỤC 11.2',
    section: 'Sơ đồ 11.1',
    title: 'Luồng kiểm tra từ lúc đăng nhập đến lúc được phép thực thi thao tác',
    subtitle: 'Áp dụng cho tất cả các chức năng điều khiển bơm/van, thay đổi cài đặt và quản trị hệ thống.',
    bodyHtml: `
      <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:14px;">
        <div class="card blue">
          <div class="card-head"><span class="step-num">1</span><div class="card-title">Nhập thông tin đăng nhập</div></div>
          <p class="card-desc">Người dùng nhập tên đăng nhập và mật khẩu. Máy chủ băm mật khẩu bằng <code class="k">PBKDF2-SHA256</code> để đối chiếu.</p>
        </div>
        <div class="card amber">
          <div class="card-head"><span class="step-num">2</span><div class="card-title">Kiểm tra tài khoản</div></div>
          <p class="card-desc"><strong style="color:#be123c;">✘ Nếu sai:</strong> Báo không đăng nhập được.<br/><strong style="color:#047857;">✔ Nếu đúng:</strong> Chuyển sang Bước 3 cấp mã phiên.</p>
        </div>
        <div class="card green">
          <div class="card-head"><span class="step-num">3</span><div class="card-title">Cấp mã phiên có thời hạn</div></div>
          <p class="card-desc">Máy chủ ký mã <code class="k">JWT Token</code> (hạn mặc định <strong>720 phút = 12 giờ</strong>) trả về cho trình duyệt lưu giữ.</p>
        </div>
      </div>
      <div style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:14px; margin-top:14px;">
        <div class="card teal">
          <div class="card-head"><span class="step-num">4</span><div class="card-title">Đính kèm mã phiên</div></div>
          <p class="card-desc">Khi bấm nút điều khiển hoặc lưu cấu hình, Web tự gửi kèm mã phiên trong header <code class="k">Authorization</code>.</p>
        </div>
        <div class="card rose">
          <div class="card-head"><span class="step-num">5A</span><div class="card-title">Nếu hết hạn / Thiếu quyền</div></div>
          <p class="card-desc">Máy chủ trả mã lỗi <code class="k">401</code> (yêu cầu đăng nhập lại) hoặc <code class="k">403</code> (báo tài khoản không đủ quyền).</p>
        </div>
        <div class="card green">
          <div class="card-head"><span class="step-num">5B</span><div class="card-title">Nếu hợp lệ & Đủ quyền</div></div>
          <p class="card-desc">Máy chủ tiếp tục kiểm tra nội dung yêu cầu, điều kiện an toàn bồn/van rồi mới thực thi.</p>
        </div>
      </div>
    `,
    footerHtml: `<span>🔒 <strong>Nguyên tắc bảo mật:</strong> Mật khẩu luôn được băm kèm muối ngẫu nhiên (Salt); mã phiên được kiểm tra chữ ký điện tử tại máy chủ trước mọi thao tác thay đổi.</span>`
  }
];

const cache = path.join(process.env.LOCALAPPDATA, 'npm-cache/_npx');
const modulePath = fs.readdirSync(cache)
  .map(n => path.join(cache, n, 'node_modules/puppeteer/lib/puppeteer/puppeteer.js'))
  .find(p => fs.existsSync(p));
if (!modulePath) throw new Error('Puppeteer not found in npm cache.');

const { default: puppeteer } = await import(pathToFileURL(modulePath).href);
const browser = await puppeteer.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox']
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1300, height: 1200, deviceScaleFactor: 2 });
  for (const d of diagrams) {
    await page.setContent(wrapDiagram(d), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const el = await page.$('.canvas');
    const outPath = path.join(outDir, d.file);
    await el.screenshot({ path: outPath });
    console.log('Rendered:', d.file);
  }
} finally {
  await browser.close();
}
console.log('Successfully generated all', diagrams.length, 'diagrams!');
