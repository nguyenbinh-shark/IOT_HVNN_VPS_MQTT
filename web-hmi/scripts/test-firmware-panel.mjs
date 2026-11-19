// Browser tests against the built web app and a localhost-only fake API.
// The fake API records reset requests; no device or public backend is contacted.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const links = path.join(process.env.LOCALAPPDATA, 'ms-playwright/.links');
const linked = await Promise.all((await readdir(links)).map(name => readFile(path.join(links, name), 'utf8')));
const { chromium } = await import(pathToFileURL(path.join(linked.find(p => p.includes('playwright-core')).trim(), 'index.mjs')));
let state = {
  device_id: 'station_test', configured: true, mqtt_connected: true,
  stm32_link: 'connected', probe_ready: true, detail: 'Fixture: STM32F401',
  last_seen: Date.now() / 1000, operation: null, logs: [], reset: null,
  programmer: { device_id:'esp_preview_01', ip:'192.168.1.211', firmware:'ota-reliability-v2',
    mqtt_state:'online', last_seen_age_s:0, heartbeat_supported:true, timeout_s:90,
    rssi:-61, uptime_s:3600, busy:false },
};
const requests = [];
const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const json = value => { res.setHeader('Content-Type','application/json'); res.end(JSON.stringify(value)); };
  if (pathname === '/firmware/status') return json(state);
  if (/^\/firmware\/reset-(esp32|stm32|ec600n)$/.test(pathname)) {
    const target=pathname.split('reset-')[1];
    const label={esp32:'ESP32',stm32:'STM32',ec600n:'EC600N'}[target];
    let body=''; for await (const chunk of req) body+=chunk;
    requests.push({ path:pathname,method:req.method, body:JSON.parse(body) });
    const requestedAt=Date.now()/1000;
    state = { ...state, probe_ready:false, reset:{target,state:'requested',requested_at:requestedAt,detail:`Đã gửi lệnh reset ${label} qua MQTT; đang chờ ESP32 xác nhận.`} };
    return json(state.reset);
  }
  if (pathname === '/devices') return json([{id:'station_test',name:'Trạm xem thử',status:'online'}]);
  if (pathname.endsWith('/latest')) return json({status:'online',telemetry:null});
  if (pathname === '/config') return json({config:null});
  if (pathname === '/health') return json({status:'healthy',mqtt_connected:true});
  if (pathname.startsWith('/static/') || pathname.startsWith('/assets/') || pathname === '/') {
    const file = pathname === '/' ? 'index.html' : pathname.startsWith('/static/') ? pathname.slice(8) : pathname.slice(1);
    const target = path.resolve(root,'backend/static',file);
    if (!target.startsWith(path.resolve(root,'backend/static')+path.sep)) { res.statusCode=403;return res.end(); }
    try {
      const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp'};
      res.setHeader('Content-Type',mime[path.extname(target)]||'application/octet-stream');
      return res.end(await readFile(target));
    } catch { res.statusCode=404; return res.end(); }
  }
  return json([]);
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
const cache=path.join(process.env.LOCALAPPDATA,'ms-playwright');
const installed=(await readdir(cache)).filter(name=>/^chromium-\d+$/.test(name)).sort((a,b)=>Number(b.split('-')[1])-Number(a.split('-')[1]));
const executablePath=process.env.CHROMIUM_EXECUTABLE || (installed[0] ? path.join(cache,installed[0],'chrome-win64/chrome.exe') : undefined);
const browser=await chromium.launch({headless:true,executablePath});
try {
  const page=await browser.newPage({viewport:{width:1440,height:1100}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
  await page.addInitScript(({origin}) => {
    localStorage.setItem('TOMATO_UI_MODE','live');
    localStorage.setItem('TOMATO_BACKEND_URL',origin);
    localStorage.setItem('TOMATO_AUTH_SESSION',JSON.stringify({token:'local-fixture-only',username:'preview',role:'admin'}));
    localStorage.setItem('TOMATO_DEVICE_ID','station_test');
    sessionStorage.setItem('TOMATO_CURRENT_TAB','firmware');
  },{origin});
  await page.goto(origin);
  await page.getByRole('heading',{name:'Cập nhật firmware STM32 qua ESP32',exact:true}).waitFor({timeout:10000}).catch(async e=>{console.log('UI diagnostic:',(await page.locator('body').innerText()).slice(0,2500));console.log('Page errors:',errors);throw e;});
  const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Cập nhật firmware STM32 qua ESP32',exact:true})});
  await panel.getByText('Đang có tín hiệu MQTT',{exact:true}).waitFor();
  assert.ok(await panel.getByText('esp_preview_01',{exact:false}).isVisible());
  const artifact=process.argv[2];
  if(artifact){await mkdir(artifact,{recursive:true});await panel.screenshot({path:path.join(artifact,'esp32-desktop.png')});}
  for(const [target,label] of [['esp32','ESP32'],['stm32','STM32'],['ec600n','EC600N']]) {
    state={...state,reset:null};await page.reload();
    const before=requests.length;
    await panel.getByRole('button',{name:`Reset ${label}`,exact:true}).click();
    assert.equal(requests.length,before);
    await panel.getByRole('button',{name:'Hủy',exact:true}).click();
    assert.equal(requests.length,before);
    await panel.getByRole('button',{name:`Reset ${label}`,exact:true}).click();
    await panel.getByRole('button',{name:`Xác nhận reset ${label}`,exact:true}).click();
    await panel.getByText(`Đã gửi lệnh reset ${label} qua MQTT; đang chờ ESP32 xác nhận.`,{exact:true}).waitFor();
    assert.equal(requests.length,before+1);
    assert.deepEqual(requests.at(-1),{path:`/firmware/reset-${target}`,method:'POST',body:{device_id:'station_test',confirm_restart:true}});
    for(const other of ['ESP32','STM32','EC600N']) assert.ok(await panel.getByRole('button',{name:`Reset ${other}`,exact:true}).isEnabled());
    // Send again immediately without ACK, cooldown or a timeout.
    await panel.getByRole('button',{name:`Reset ${label}`,exact:true}).click();
    const repeatResponse=page.waitForResponse(response=>response.url().endsWith(`/firmware/reset-${target}`) && response.request().method()==='POST');
    await panel.getByRole('button',{name:`Xác nhận reset ${label}`,exact:true}).click();
    await repeatResponse;
    await panel.getByText(`Đã gửi lệnh reset ${label} qua MQTT; đang chờ ESP32 xác nhận.`,{exact:true}).waitFor();
    assert.equal(requests.length,before+2);
  }
  state={...state,reset:{...state.reset,state:'pulse_sent',detail:'ESP32 báo đã phát xong xung reset EC600N. Cần đối chiếu telemetry để xác nhận modem kết nối lại.'}};
  await page.reload();
  await panel.getByText('ESP32 báo đã phát xong xung reset EC600N.',{exact:false}).waitFor();
  assert.ok(await panel.getByRole('button',{name:'Reset EC600N',exact:true}).isEnabled());
  const beforePoll=requests.length;
  state={...state,reset:{...state.reset,state:'requested',requested_at:Date.now()/1000-3600,detail:'Đã gửi lệnh reset EC600N qua MQTT; đang chờ ESP32 xác nhận.'}};
  await page.reload();
  await panel.getByText('Không tự gửi lại, không khóa thời gian chờ phản hồi.',{exact:false}).waitFor();
  assert.ok(await panel.getByRole('button',{name:'Reset EC600N',exact:true}).isEnabled());
  assert.equal(requests.length,beforePoll);
  state={...state,reset:null,operation:{state:'running',phase:'program',started_at:Date.now()/1000,detail:'flash: program 25%'}};
  await page.reload();
  await panel.getByText('Đang ghi firmware STM32',{exact:true}).waitFor();
  for(const label of ['ESP32','STM32','EC600N']) assert.ok(await panel.getByRole('button',{name:`Reset ${label}`,exact:true}).isEnabled());
  state={...state,operation:null,programmer:{...state.programmer,mqtt_state:'unknown',heartbeat_supported:false,firmware:undefined}};
  await page.reload();
  await panel.getByText('Chưa xác định kết nối',{exact:true}).waitFor();
  assert.ok(await panel.getByText('ESP32 chưa báo heartbeat định kỳ.',{exact:false}).isVisible());
  state={...state,programmer:{...state.programmer,mqtt_state:'offline',heartbeat_supported:true}};
  await page.setViewportSize({width:390,height:844});await page.reload();
  await panel.getByText('Mất tín hiệu MQTT',{exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  if(artifact) await panel.screenshot({path:path.join(artifact,'esp32-mobile.png')});
  assert.deepEqual(errors,[]);
  console.log('PASS: three reset targets, immediate manual repeats without ACK/timeout/cooldown, no pending/flash button locks, one request per confirmation, presence and mobile layout. Only localhost fake API received commands.');
} finally { await browser.close();server.close(); }
