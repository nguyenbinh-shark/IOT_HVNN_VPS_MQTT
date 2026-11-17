// Render code-native screenshot callouts. Original UI screenshots stay unchanged.
// Run from the repository root after capture_section5_sources.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const out = path.join(root, 'docs/report_images/section5');
const old = name => 'web-hmi/src/assets/guide/' + name + '.webp';
const fresh = name => 'docs/report_images/section5/source/' + name + '.png';
const c = (x, y, title, text) => ({ x, y, title, text });
const figures = [
  { id:'01', section:1, title:'Tìm đúng khu vực trên trang web', source:fresh('demo-overview'), crop:[0,0,1680,520], callouts:[
    c(3,20,'Chọn khu vực','Thanh bên mở Giám sát, Nhật ký, Cài đặt và Hướng dẫn.'),
    c(20,5,'Kiểm tra trạm','Danh sách đầu trang xác định trạm đang được xem.'),
    c(58,32,'Đọc nội dung chính','Bảng chỉ số và sơ đồ thuộc trạm, chế độ đang chọn.'),
  ]},
  { id:'02', section:2, title:'Đọc thanh trạng thái trước khi thao tác', source:old('overview'), crop:[0,0,1680,65], callouts:[
    c(12,70,'Trạm và kết nối','Kiểm tra tên trạm, trạng thái thiết bị và thông tin sóng.'),
    c(58,70,'Tóm tắt và làm mới','Mở báo cáo nhanh hoặc lấy lại số liệu từ máy chủ.'),
    c(92,70,'Nút dừng toàn bộ','Nút đỏ mở xác nhận gửi yêu cầu dừng qua mạng.'),
  ]},
  { id:'03', section:3, title:'Đăng nhập để sử dụng đúng quyền', source:fresh('login'), callouts:[
    c(4,31,'Chọn Đăng nhập','Dùng phần này khi đã có tài khoản.'),
    c(5,62,'Điền thông tin','Nhập tên đăng nhập và mật khẩu của tài khoản.'),
    c(99,91,'Gửi yêu cầu đăng nhập','Sau khi đăng nhập, kiểm tra lại trạm và bậc quyền.'),
  ]},
  { id:'03b', section:3, title:'Đăng ký mới chỉ tạo tài khoản khách', source:fresh('register'), extra:true, callouts:[
    c(95,26,'Chọn Đăng ký','Tên hiển thị có thể nhập để dễ nhận biết.'),
    c(5,60,'Tên và mật khẩu','Điền thông tin cho tài khoản mới.'),
    c(99,92,'Tạo tài khoản Guest','Cần Admin cấp User nếu muốn được điều khiển tưới.'),
  ]},
  { id:'04', section:4, title:'Đọc nhanh bảng tóm tắt', source:old('summary'), callouts:[
    c(3,25,'Báo cáo ngắn','Đọc tổng nước, tình hình đất và số lượt được ghi nhận.'),
    c(3,58,'Các ô trạng thái','Đối chiếu bơm, bồn, không khí, đất và lượng nước.'),
    c(96,94,'Quay về giám sát','Đóng bảng để xem sơ đồ và dữ liệu chi tiết.'),
  ]},
  { id:'05', section:5, title:'Nhận diện các điểm trên sơ đồ vườn', source:old('monitor'), callouts:[
    c(7,34,'Bồn và bơm','Xem trạng thái phao, bồn; bơm nằm ở đường cấp chung.'),
    c(29,35,'Van từng hàng','A, B và C có van riêng ở đầu mỗi nhánh.'),
    c(77,65,'Cảm biến đất','Chỉ B-1, B-3, C-1, C-3 có số đo đất riêng.'),
    c(46,59,'Đầu nhỏ giọt','Bấm nhãn L/h trên chậu để xem định mức.'),
  ]},
  { id:'06', section:6, title:'Xem rõ một cảm biến đất', source:fresh('soil-detail'), callouts:[
    c(5,12,'Đúng vị trí','Tiêu đề cho biết cảm biến, hàng và chậu đang xem.'),
    c(5,38,'Số đo và ngưỡng','Đọc giá trị hiện tại, trung bình hàng và ngưỡng bật/ngắt.'),
    c(5,61,'Mốc Khô / Ướt','Hai mốc dùng quy đổi số đọc gốc sang phần trăm.'),
  ]},
  { id:'07', section:7, title:'Tưới thủ công: mở van trước, bật bơm sau', source:old('manual'), callouts:[
    c(78,4,'1 · Chọn THỦ CÔNG','Đăng nhập đúng quyền, kiểm tra trạm và nước bồn.'),
    c(29,58,'2 · Mở van cần tưới','Ví dụ chọn van B hoặc nút Mở van ở thẻ hàng B.'),
    c(7,77,'3 · Yêu cầu bật bơm','Sau đó đợi số liệu mới và kiểm tra nước ra thực tế.'),
  ], note:'Ảnh Demo. Hình dòng nước và số lít trên web không phải phép đo dòng nước thực tế.' },
  { id:'08', section:8, title:'Đọc lại yêu cầu trước khi xác nhận', source:old('confirm'), callouts:[
    c(5,14,'Kiểm tra hành động','Đúng mở/đóng và đúng hàng trước khi gửi.'),
    c(5,42,'Đọc tác động','Mở van không tự đồng nghĩa với bật bơm.'),
    c(92,83,'Xác nhận hoặc hủy','Nút Xác nhận gửi yêu cầu; Hủy bỏ quay về.'),
  ]},
  { id:'09', section:9, title:'Đọc riêng trạng thái của A, B và C', source:old('auto'), callouts:[
    c(3,9,'A · Hẹn giờ','Xem lịch, mục tiêu và trạng thái của hàng đối chứng.'),
    c(36,9,'B · Theo đất','Xem hai cảm biến, trung bình và ngưỡng thấp/cao.'),
    c(69,9,'C · Đất và không khí','Xem ngưỡng nền cùng điều kiện bù VPD.'),
  ]},
  { id:'10', section:10, title:'So sánh lượng nước trên cùng mốc theo dõi', source:old('comparison'), callouts:[
    c(3,48,'A làm mốc','Đọc số lít của A trước khi xem phần trăm chênh lệch.'),
    c(62,48,'Đối chiếu B và C','So cùng khoảng thời gian và mốc bộ đếm.'),
    c(95,10,'Lấy số liệu ra tệp','Xuất CSV để kiểm tra và tính toán tiếp.'),
  ], note:'Lượng nước được ước tính từ định mức đầu nhỏ giọt và thời gian tưới; không dùng cảm biến lưu lượng.' },
  { id:'11', section:11, title:'Dùng biểu đồ chi tiết để đọc từng thời điểm', source:fresh('detailed-chart'), callouts:[
    c(3,12,'Chọn nhóm số liệu','Đất, không khí, nước hoặc trạng thái bơm và van.'),
    c(82,12,'Chọn khoảng xem','Khung thời gian lọc các mẫu đã tải vào giao diện.'),
    c(48,61,'Đọc trên biểu đồ','Di chuột hoặc chạm để đối chiếu các đường.'),
    c(88,4,'Bảng số liệu / CSV','Mở bảng hoặc xuất các mẫu trong cửa sổ này.'),
  ]},
  { id:'12', section:12, title:'Tìm sự kiện tưới và yêu cầu đã gửi', source:old('logs'), crop:[0,300,1232,650], callouts:[
    c(3,11,'Sự kiện tưới','Đọc hàng, thời gian, loại sự kiện và lý do.'),
    c(60,10,'Lọc theo hàng','Chọn tất cả hoặc riêng A, B, C.'),
    c(96,10,'Lịch sử lệnh','Đã gửi yêu cầu chưa chứng minh bơm/van đã thực hiện.'),
  ]},
  { id:'13', section:13, title:'Ví dụ cảnh báo phù hợp: bồn báo cạn', source:fresh('empty-tank'), crop:[390,350,235,310], callouts:[
    c(90,42,'Phao báo cạn','Đọc tín hiệu bồn thay vì dựa vào hình dòng nước.'),
    c(90,79,'Nhãn BỒN: CẠN','Kiểm tra nước và phao ngoài vườn trước khi chạy lại.'),
  ], note:'Tình huống bồn cạn được thử trong Demo. Hệ thống không dùng cảm biến lưu lượng để xác nhận tắc ống.' },
  { id:'14', section:14, title:'Chỉnh đúng cột của từng phương án tưới', source:old('settings'), callouts:[
    c(3,30,'Cột A','Lịch tưới, cách dừng, thể tích hoặc thời lượng.'),
    c(36,30,'Cột B','Ngưỡng thấp/cao, số lít mỗi đợt và nghỉ thấm.'),
    c(69,30,'Cột C','Ngưỡng đất cùng các giá trị bù theo VPD.'),
    c(97,6,'Lưu và gửi','Admin kiểm tra đơn vị rồi gửi bộ thông số.'),
  ]},
  { id:'15', section:15, title:'Hiệu chuẩn đúng cảm biến, đúng hai mốc', source:fresh('soil-calibration'), callouts:[
    c(3,30,'Đúng S1–S4','Đối chiếu mã cảm biến với vị trí B-1, B-3, C-1, C-3.'),
    c(27,50,'Mốc Khô','Nhập số đọc gốc ứng với mốc khô đã xác định.'),
    c(52,66,'Mốc Ướt','Nhập mốc ướt và kiểm tra thứ tự hai mốc.'),
    c(3,15,'Lưu mốc ADC','Cần quyền Admin để gửi các giá trị hiệu chuẩn.'),
  ]},
  { id:'15b', section:15, title:'Nhập định mức cho đủ 12 đầu nhỏ giọt', source:old('drip-grid'), extra:true, callouts:[
    c(3,45,'Đúng mã chậu','Các ô A-1 đến C-4 được chia thành ba hàng.'),
    c(52,75,'Nhập lít/giờ','Dùng giá trị đã đong và quy đổi theo thời gian.'),
    c(96,38,'Đọc tổng cả hàng','Tổng bốn đầu dùng để ước tính nước tưới.'),
  ], note:'Ví dụ: 100 mL trong 180 giây tương đương 2 L/giờ. Đây là định mức, không phải cảm biến lưu lượng.' },
  { id:'16', section:16, title:'Đổi tên để nhận diện đúng trạm', source:fresh('device-settings'), callouts:[
    c(3,32,'Kiểm tra mã thiết bị','Tên hiển thị có thể đổi; mã nhận diện vẫn giữ nguyên.'),
    c(3,49,'Nhập tên dễ nhận biết','Đặt tên gắn với đúng khu vườn hoặc vị trí trạm.'),
    c(96,77,'Sửa từng thiết bị','Dùng danh sách phía dưới để chọn đúng dòng cần sửa.'),
  ]},
  { id:'16b', section:16, title:'Tạo tài khoản và chọn bậc quyền', source:old('accounts'), extra:true, callouts:[
    c(3,60,'Thông tin tài khoản','Điền tên đăng nhập, tên hiển thị và mật khẩu.'),
    c(67,80,'Chọn vai trò','Guest chỉ xem; User vận hành; Admin quản trị.'),
    c(95,62,'Thêm tài khoản','Kiểm tra lại trước khi tạo bằng tài khoản Admin.'),
  ]},
  { id:'17', section:17, title:'Xuất CSV: chọn → kiểm tra → tải', source:old('csv'), callouts:[
    c(3,20,'1 · Chọn trạm','Kiểm tra lại trạm ngay trong cửa sổ xuất.'),
    c(3,39,'2 · Chọn thời gian','Chọn mốc nhanh hoặc nhập ngày giờ bắt đầu/kết thúc.'),
    c(3,51,'3 · Kiểm tra dữ liệu','Đọc số dòng và thời điểm đầu/cuối của kết quả.'),
    c(95,94,'4 · Tải và mở tệp','Kiểm tra cột thời gian và số liệu sau khi tải.'),
  ]},
  { id:'18', section:18, title:'Tìm nút tạo bản sao và tải tệp', source:fresh('backup-panel'), callouts:[
    c(94,13,'Tạo tệp hôm nay','Yêu cầu xuất số liệu ngày hiện tại trên máy chủ.'),
    c(95,58,'Làm mới danh sách','Xem các tệp mà máy chủ đang cung cấp.'),
    c(75,25,'Mở nơi lưu Drive','Kiểm tra tệp và thời điểm cập nhật trong thư mục.'),
  ], note:'Ảnh chụp cục bộ với danh sách tệp trống minh họa; không phải kết quả sao lưu đang chạy trên VPS.' },
  { id:'19', section:19, title:'Phân biệt dự báo khu vực với số đo tại vườn', source:old('weather'), callouts:[
    c(79,9,'Chọn khu vực','Đổi địa danh, dùng GPS khi cấp quyền hoặc làm mới.'),
    c(36,46,'Giờ thiết bị','Đồng bộ gửi giờ xuống RTC; cần đối chiếu giờ nhận về.'),
    c(58,25,'Dự báo bốn ngày','Đây là thông tin thời tiết khu vực.'),
    c(3,91,'Không khí tại vườn','Dòng riêng này lấy nhiệt độ, độ ẩm, VPD từ trạm.'),
  ]},
  { id:'20', section:20, title:'Ba tình huống Demo dùng để làm quen', source:fresh('demo-tools'), callouts:[
    c(5,75,'Bồn cạn','Thử cách giao diện hiển thị bồn thiếu nước.'),
    c(42,75,'Đất khô','Hạ số đo mô phỏng để quan sát điều kiện AUTO.'),
    c(82,75,'Nóng khô','Thử điều kiện VPD cao và phần bù hàng C.'),
  ], note:'Các nút trong hình tạo tình huống trên trình duyệt, không phải lệnh vận hành phần cứng thật.' },
  { id:'21', section:21, title:'Tìm câu trả lời ngay trong phần Hướng dẫn', source:fresh('guide-search'), crop:[330,100,1250,650], callouts:[
    c(5,49,'Tìm theo từ khóa','Nhập tên nút, thao tác hoặc chỉ số cần tìm.'),
    c(96,53,'Mở hoặc thu gọn','Điều chỉnh lượng hướng dẫn hiển thị.'),
    c(4,72,'Chọn chủ đề','Mục lục đưa đến phần đang cần đọc.'),
  ]},
  { id:'22', section:22, title:'Nhận biết lúc chưa có dữ liệu từ trạm', source:fresh('live-waiting'), crop:[240,0,1440,335], callouts:[
    c(22,7,'Đọc trạng thái','Chờ kết nối không đồng nghĩa với số đo bằng 0.'),
    c(60,7,'Làm mới và hiển thị','Tải lại số liệu, đổi sáng/tối hoặc ngôn ngữ.'),
    c(55,72,'Xem các ô số liệu','Dấu gạch hoặc trạng thái chờ cần được đọc cùng thời điểm mẫu.'),
  ], note:'Chụp cục bộ khi chưa nối máy chủ; đây là minh họa trạng thái chờ, không phải tình trạng hiện tại của vườn.' },
];

const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const sizes = { overview:[1680,1035], monitor:[1200,925], manual:[1200,935], confirm:[449,211], auto:[1232,227], settings:[1200,435], summary:[672,590], comparison:[1232,195], logs:[1232,1002], csv:[512,683], weather:[1232,474], 'drip-grid':[1183,193], accounts:[1183,187] };
function prepare(f) {
  const absolute = path.join(root, f.source);
  const data = fs.readFileSync(absolute);
  const isPng = path.extname(absolute) === '.png';
  const [sw, sh] = isPng ? [data.readUInt32BE(16),data.readUInt32BE(20)] : sizes[path.basename(absolute,'.webp')];
  const [cx, cy, cw, ch] = f.crop ? f.crop.map(n => n * (isPng ? 2 : 1)) : [0,0,sw,sh];
  if (cx < 0 || cy < 0 || cx+cw > sw || cy+ch > sh) throw new Error('Crop outside source: '+f.id);
  for (const p of f.callouts) if (p.x<0 || p.x>100 || p.y<0 || p.y>100) throw new Error('Invalid marker: '+f.id);
  const image = `data:image/${isPng?'png':'webp'};base64,${data.toString('base64')}`;
  return { ...f, sw,sh,cx,cy,cw,ch,image,wide:cw/ch>2.6, compact:cw<1440 && isPng || !isPng && cw<720, narrow:Boolean(f.crop) && cw/ch<0.9 && cw<800, file:`s5_${f.id}.png` };
}
const prepared = figures.map(prepare);
const css = `
*{box-sizing:border-box}body{margin:0;background:#e9eff1;color:#153c3a;font-family:Arial,sans-serif}
.sheet{width:1360px;padding:30px;background:linear-gradient(135deg,#f8fbfa,#eef6f3)}
.top{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.eyebrow{font-size:14px;font-weight:700;letter-spacing:1.2px;color:#47816f}.chapter{background:#146747;color:white;font-size:15px;font-weight:bold;border-radius:30px;padding:8px 16px}
h1{font-size:28px;line-height:1.3;margin:5px 0 22px;color:#143e35}
.content{display:grid;grid-template-columns:minmax(0,1fr) 375px;gap:25px;align-items:start}.wide .content{display:block}
.compact:not(.wide) .content{grid-template-columns:580px minmax(0,1fr)}.narrow:not(.wide) .content{grid-template-columns:420px minmax(0,1fr)}
.frame{padding:15px;background:#fff;border:1px solid #d7e4de;border-radius:19px;box-shadow:0 5px 20px #143e350b}
.screen{position:relative;overflow:visible;background:#fff;border-radius:9px;isolation:isolate}.viewport{position:absolute;inset:0;overflow:hidden;border-radius:9px}.screen img{position:absolute;max-width:none}
.short .frame{padding-bottom:65px}.short .mark{top:calc(100% + 30px)!important}.short .mark:before{content:'';position:absolute;height:28px;width:2px;background:#bf791a;bottom:100%;left:50%}
.mark{position:absolute;width:35px;height:35px;border-radius:50%;transform:translate(-50%,-50%);display:grid;place-items:center;background:#ed9c29;color:#342508;border:3px solid #fff;box-shadow:0 0 0 2px #bf791a,0 3px 10px #0003;font-size:19px;font-weight:800;z-index:2}
.legend{display:grid;gap:14px}.wide .legend{grid-template-columns:repeat(3,minmax(0,1fr));margin-top:20px}.wide.four .legend{grid-template-columns:repeat(4,minmax(0,1fr))}
.card{display:flex;gap:12px;background:#fff;border:1px solid #d8e5df;padding:16px;border-radius:14px;min-height:112px}.number{flex-shrink:0;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:#176a4b;color:white;font-size:18px;font-weight:bold}.card h2{font-size:22px;margin:2px 0 8px;line-height:1.3}.card p{font-size:20px;line-height:1.5;margin:0;color:#49615a}
.note{margin:20px 0 0;border-left:4px solid #e6ae45;background:#fff7e6;padding:13px 17px;border-radius:0 10px 10px 0;font-size:17px;line-height:1.5;color:#695127}
.gallery{max-width:1450px;margin:30px auto;padding:20px}.gallery h1{font-size:34px}.gallery nav{display:flex;flex-wrap:wrap;gap:9px;margin-bottom:30px}.gallery nav a{color:#145c43;background:white;padding:9px 13px;border-radius:9px;text-decoration:none}.gallery figure{margin:30px 0;background:white;border-radius:20px;padding:15px}.gallery figure img{width:100%;height:auto;display:block}.gallery figcaption{font-size:19px;padding:12px;color:#385e4e}
`;
function html(f) {
  const markers = f.callouts.map((p,i)=>`<span class="mark" style="left:${p.x}%;top:${p.y}%">${i+1}</span>`).join('');
  const cards = f.callouts.map((p,i)=>`<div class="card"><span class="number">${i+1}</span><div><h2>${esc(p.title)}</h2><p>${esc(p.text)}</p></div></div>`).join('');
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><title>${esc(f.title)}</title><style>${css}</style><article class="sheet ${f.wide?'wide':''} ${f.compact?'compact':''} ${f.narrow?'narrow':''} ${f.ch<180?'short':''} ${f.callouts.length===4?'four':''}"><div class="top"><span class="eyebrow">HƯỚNG DẪN NHÌN NHANH · PHẦN 5</span><span class="chapter">Mục 5.${f.section}</span></div><h1>${esc(f.title)}</h1><div class="content"><div class="frame"><div class="screen" style="aspect-ratio:${f.cw}/${f.ch}"><div class="viewport"><img alt="Ảnh giao diện gốc" src="${f.image}" style="width:${f.sw/f.cw*100}%;height:auto;left:${-f.cx/f.cw*100}%;top:${-f.cy/f.ch*100}%"></div>${markers}</div></div><div class="legend">${cards}</div></div><p class="note">${esc(f.note ?? 'Ảnh giao diện minh họa. Đọc các số đánh dấu theo thứ tự; số liệu trong ảnh không cập nhật trực tiếp từ vườn.')}</p></article></html>`;
}

fs.mkdirSync(out,{recursive:true});
const cache=path.join(process.env.LOCALAPPDATA,'npm-cache/_npx');
const modulePath=fs.readdirSync(cache).map(n=>path.join(cache,n,'node_modules/puppeteer/lib/puppeteer/puppeteer.js')).find(p=>fs.existsSync(p));
if(!modulePath) throw new Error('Puppeteer is required in the npm cache.');
const {default:puppeteer}=await import(pathToFileURL(modulePath).href);
const browser=await puppeteer.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--no-sandbox']});
try {
  const page=await browser.newPage();
  await page.setViewport({width:1400,height:1800,deviceScaleFactor:1});
  for(const f of prepared){
    await page.setContent(html(f),{waitUntil:'load'});
    await page.evaluate(()=>document.fonts.ready);
    const overflow = await page.evaluate(() => [...document.querySelectorAll('.card,.note,h1')].some(el => el.scrollWidth > el.clientWidth + 1));
    if (overflow) throw new Error('Text overflow in figure: '+f.id);
    await (await page.$('.sheet')).screenshot({path:path.join(out,f.file)});
    console.log('Rendered',f.file);
  }
} finally { await browser.close(); }
const manifest=prepared.map(({image,...f})=>f);
fs.writeFileSync(path.join(out,'figures.json'),JSON.stringify({date:'2026-11-16',method:'HTML/CSS callouts over unchanged UI screenshots; fresh sources captured locally in Demo or an unconnected session.',figures:manifest},null,2));
const nav=prepared.map(f=>`<a href="#f${f.id}">5.${f.section}${f.extra?' · thêm':''}</a>`).join('');
const gallery=prepared.map(f=>`<figure id="f${f.id}"><a href="${f.file}" target="_blank"><img loading="lazy" src="${f.file}" alt="${esc(f.title)}"></a><figcaption>Mục 5.${f.section} — ${esc(f.title)} · Bấm vào hình để mở ảnh lớn.</figcaption></figure>`).join('');
fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hình chỉ dẫn phần 5</title><style>${css}</style><main class="gallery"><h1>Hình chỉ dẫn sử dụng web</h1><p>25 hình theo 22 mục chức năng. Các số trên ảnh tương ứng với thẻ giải thích bên cạnh. Nước được ước tính từ định mức đầu nhỏ giọt và thời gian tưới.</p><nav>${nav}</nav>${gallery}</main></html>`);
console.log('Saved',prepared.length,'annotated figures and gallery.');
