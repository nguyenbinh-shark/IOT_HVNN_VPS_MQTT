import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const output = path.join(root, 'docs/report_images/section5/source');
fs.mkdirSync(output, { recursive: true });
const cache = path.join(process.env.LOCALAPPDATA, 'npm-cache/_npx');
const moduleRoot = fs.readdirSync(cache).map(name => path.join(cache, name, 'node_modules/puppeteer/lib/puppeteer/puppeteer.js')).find(file => fs.existsSync(file));
if (!moduleRoot) throw new Error('Puppeteer is required in the npm cache.');
const { default: puppeteer } = await import(pathToFileURL(moduleRoot).href);
const browser = await puppeteer.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1680, height: 1050, deviceScaleFactor: 2 });
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.hostname === '127.0.0.1' && url.port === '4177') {
      if (request.method() !== 'GET') return request.abort();
      if (url.pathname === '/backups') return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ files: [] }) });
      return request.continue();
    }
    if (['data:', 'blob:'].includes(url.protocol)) return request.continue();
    return request.abort();
  });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('TOMATO_UI_MODE', 'demo');
    localStorage.setItem('TOMATO_BACKEND_URL', 'http://127.0.0.1:4177');
    localStorage.setItem('tomato_hmi_theme', 'light');
    localStorage.setItem('tomato_hmi_lang', 'vi');
  });
  await page.goto('http://127.0.0.1:4177', { waitUntil: 'networkidle0' });
  const pause = () => new Promise(resolve => setTimeout(resolve, 250));
  const click = async text => {
    const ok = await page.evaluate(text => {
      const el = [...document.querySelectorAll('button')].find(el => el.textContent.trim() === text && el.getBoundingClientRect().width);
      el?.click(); return Boolean(el);
    }, text);
    if (!ok) throw new Error('Button not found: ' + text);
    await pause();
  };
  const snap = async (name, selector) => {
    const el = await page.$(selector);
    if (!el) throw new Error('Missing screenshot target: ' + selector);
    await el.screenshot({ path: path.join(output, name + '.png') });
    console.log('Captured:', name);
  };
  const section = async (name, text, parentSelector = '.rounded-2xl') => {
    const el = await page.evaluateHandle((text, parentSelector) => {
      const h = [...document.querySelectorAll('h1,h2,h3,summary')].find(el => el.textContent.includes(text));
      return h?.closest(parentSelector);
    }, text, parentSelector);
    if (!el.asElement()) throw new Error('Missing section: ' + text);
    await el.asElement().screenshot({ path: path.join(output, name + '.png') });
    console.log('Captured:', name);
  };
  await page.screenshot({ path: path.join(output, 'demo-overview.png') });
  await page.click('[aria-label="Xem thông tin cảm biến độ ẩm đất Chậu B-1"]');
  await pause();
  await snap('soil-detail', '.fixed.inset-0 > .max-w-md');
  await click('Đóng');
  await click('Phóng to chi tiết');
  await snap('detailed-chart', '[role="dialog"] > .max-w-6xl');
  await page.keyboard.press('Escape');
  await click('Giả lập bồn cạn');
  await page.evaluate(() => window.scrollTo(0, 0));
  await pause();
  await page.screenshot({ path: path.join(output, 'empty-tank.png') });
  await click('Đổ đầy bồn');
  await new Promise(resolve => setTimeout(resolve, 4200));
  await page.evaluate(() => {
    const names = ['Giả lập bồn cạn', 'Làm khô đất (test AUTO)', 'Trời nóng khô (VPD cao)'];
    const els = [...document.querySelectorAll('button')].filter(el => names.includes(el.textContent.trim()));
    els[0].scrollIntoView({ block: 'center' });
  });
  const toolsClip = await page.evaluate(() => {
    const names = ['Giả lập bồn cạn', 'Làm khô đất (test AUTO)', 'Trời nóng khô (VPD cao)'];
    const rects = [...document.querySelectorAll('button')].filter(el => names.includes(el.textContent.trim())).map(el => el.getBoundingClientRect());
    const x = Math.min(...rects.map(r => r.x)) - 8;
    const y = Math.min(...rects.map(r => r.y)) - 10;
    return { x: x + scrollX, y: y + scrollY, width: Math.max(...rects.map(r => r.right)) - x + 8, height: Math.max(...rects.map(r => r.bottom)) - y + 10 };
  });
  await page.screenshot({ path: path.join(output, 'demo-tools.png'), clip: toolsClip });
  await click('Cài đặt');
  await section('device-settings', 'Quản lý & Đổi tên thiết bị');
  await section('confirmation-switch', 'Hỏi xác nhận');
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('details')) el.open = true;
  });
  await section('soil-calibration', 'ADC 0', 'details');
  await section('backup-panel', 'Sao lưu Google Drive');
  await click('Hướng dẫn sử dụng');
  await page.evaluate(() => window.scrollTo(0, 0));
  await pause();
  await page.screenshot({ path: path.join(output, 'guide-search.png') });
  await click('Live');
  await click('Giám sát & Điều khiển');
  await page.evaluate(() => window.scrollTo(0, 0));
  await pause();
  await page.screenshot({ path: path.join(output, 'live-waiting.png') });
  await page.evaluate(() => {
    [...document.querySelectorAll('button')].find(el => el.textContent.includes('Guest') && el.getBoundingClientRect().width)?.click();
  });
  await pause();
  await snap('login', '[role="dialog"]');
  await click('Đăng ký (Guest)');
  await snap('register', '[role="dialog"]');
  fs.writeFileSync(path.join(output, 'capture.json'), JSON.stringify({
    capturedAt: new Date().toISOString(), viewport: { width: 1680, height: 1050, deviceScaleFactor: 2 },
    origin: 'http://127.0.0.1:4177', mode: 'Demo, or Live without a connected backend',
    backupList: 'Empty local JSON fixture', productionAccess: false,
  }, null, 2));
  console.log('Captured local UI sources. No production service was accessed.');
} finally {
  await browser.close();
}
