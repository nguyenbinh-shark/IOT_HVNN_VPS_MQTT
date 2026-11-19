// Browser regression with a localhost fake API; never sends device commands.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = process.argv[2] || 'dist';
const source = await readFile(path.join(root, 'src/types.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { DEFAULT_CONFIG } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
let config = { ...structuredClone(DEFAULT_CONFIG), preservedServerField: 'keep-me' };
let failSave = false;
const writes = [];
const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const json = value => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(value)); };
  if (pathname === '/config') {
    if (req.method === 'POST') {
      let body = ''; for await (const chunk of req) body += chunk;
      if (failSave) { res.statusCode = 503; return json({ detail: 'Fixture save unavailable' }); }
      const payload = JSON.parse(body); writes.push(payload); config = payload.config;
      return json({ mqtt_published: true });
    }
    return json({ config });
  }
  if (pathname === '/devices') return json([{ id: 'station_test', name: 'Flow fixture', status: 'online' }]);
  if (pathname.endsWith('/latest')) return json({ status: 'online', telemetry: null });
  if (pathname === '/health') return json({ status: 'healthy', mqtt_connected: true });
  if (pathname.startsWith('/assets/') || pathname === '/') {
    const target = path.resolve(root, dist, pathname === '/' ? 'index.html' : pathname.slice(1));
    if (!target.startsWith(path.resolve(root, dist) + path.sep)) { res.statusCode = 403; return res.end(); }
    try {
      res.setHeader('Content-Type', { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(target)] || 'application/octet-stream');
      return res.end(await readFile(target));
    } catch { res.statusCode = 404; return res.end(); }
  }
  return json([]);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const cache = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const links = path.join(cache, '.links');
const linked = await Promise.all((await readdir(links)).map(name => readFile(path.join(links, name), 'utf8')));
const { chromium } = await import(pathToFileURL(path.join(linked.find(p => p.includes('playwright-core')).trim(), 'index.mjs')));
const installed = (await readdir(cache)).filter(name => /^chromium-\d+$/.test(name)).sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
const browser = await chromium.launch({ headless: true, executablePath: path.join(cache, installed[0], 'chrome-win64/chrome.exe') });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
  await page.addInitScript(({ origin }) => {
    localStorage.setItem('TOMATO_UI_MODE', 'live');
    localStorage.setItem('TOMATO_BACKEND_URL', origin);
    localStorage.setItem('TOMATO_AUTH_SESSION', JSON.stringify({ token: 'fixture-only', username: 'fixture', role: localStorage.getItem('FLOW_TEST_ROLE') || 'admin' }));
    localStorage.setItem('TOMATO_DEVICE_ID', 'station_test');
    sessionStorage.setItem('TOMATO_CURRENT_TAB', 'config');
    const original = window.setInterval.bind(window);
    window.setInterval = (fn, ms, ...args) => original(fn, ms === 30000 ? 150 : ms, ...args);
  }, { origin });
  await page.goto(origin);
  const openCalibration = async () => {
    for (const title of ['Cấu hình kỹ thuật', 'Calib lưu lượng từng vòi']) {
      const summary = page.locator('summary').filter({ hasText: title });
      if (!await summary.evaluate(node => node.parentElement.open)) await summary.click();
    }
  };
  const rate = page.getByTitle('Lưu lượng đầu nhỏ giọt chậu A-1 (Lít/giờ)', { exact: true });
  await openCalibration();
  await rate.fill('2.4');
  // Multiple background refreshes must not overwrite the unsaved decimal.
  await page.waitForTimeout(650);
  assert.equal(await rate.inputValue(), '2.4');
  await page.getByRole('button', { name: 'Lưu & Gửi thông số', exact: true }).first().click();
  await page.waitForFunction(() => document.body.innerText.includes('Đã lưu cấu hình trên máy chủ'));
  assert.equal(config.potDripRateLph['A-1'], 2.4);
  await page.reload();
  await openCalibration();
  assert.equal(await rate.inputValue(), '2.4');
  await page.getByRole('button', { name: 'Giám sát & Điều khiển', exact: true }).click();
  const openNozzle = code => page.getByRole('button', { name: `Bấm để chỉnh lưu lượng đầu nhỏ giọt chậu ${code}`, exact: true }).click();
  await openNozzle('A-2');
  const modal = page.locator('.fixed.inset-0').filter({ has: page.getByRole('heading', { name: 'Đầu nhỏ giọt Chậu A-2', exact: true }) });
  await modal.getByRole('spinbutton').fill('2.4');
  // A server-only change must survive a save from the nozzle shortcut.
  config = { ...config, row1DurationSec: 17, preservedServerField: 'latest-server-value' };
  const before = writes.length;
  failSave = true;
  await modal.getByRole('button', { name: 'Lưu', exact: true }).click();
  await modal.getByRole('alert').waitFor();
  assert.equal(writes.length, before);
  assert.equal(config.potDripRateLph['A-2'], 2);
  assert.equal(await modal.getByRole('spinbutton').inputValue(), '2.4');
  failSave = false;
  await modal.getByRole('button', { name: 'Lưu', exact: true }).click();
  await modal.waitFor({ state: 'hidden' });
  assert.equal(writes.length, before + 1);
  assert.equal(config.potDripRateLph['A-2'], 2.4);
  assert.equal(config.potDripRateLph['A-1'], 2.4);
  assert.equal(config.potDripRateLph['C-4'], 2);
  assert.equal(config.row1DurationSec, 17);
  assert.equal(config.preservedServerField, 'latest-server-value');
  await openNozzle('A-2');
  assert.equal(await modal.getByRole('spinbutton').inputValue(), '2.4');
  await modal.getByRole('spinbutton').fill('21');
  await modal.getByRole('button', { name: 'Lưu', exact: true }).click();
  await modal.getByText('Nhập lưu lượng từ 0.1 đến 20 L/h.', { exact: true }).waitFor();
  assert.equal(writes.length, before + 1);
  await modal.getByRole('button', { name: 'Đóng', exact: true }).click();
  await page.evaluate(() => localStorage.setItem('FLOW_TEST_ROLE', 'user'));
  await page.reload();
  await page.getByRole('button', { name: 'Giám sát & Điều khiển', exact: true }).click();
  await openNozzle('A-2');
  assert.equal(await modal.getByRole('spinbutton').count(), 0);
  assert.equal(writes.length, before + 1);
  assert.deepEqual(errors, []);
  console.log('Nozzle flow browser regression passed: decimal 2.4, polling, reload, API save, failure/retry, other settings preserved, validation, repeated modal hooks, admin permissions.');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
