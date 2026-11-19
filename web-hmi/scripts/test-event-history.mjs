// Render real LogsTab with misleading nearby commands; never contact a device.
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { default: LogsTab } = await server.ssrLoadModule('/src/components/LogsTab.tsx');
  const now = new Date().toISOString();
  const commands = [{ id: 'fixture-cmd', device_id: 'test', action: 'stop', params: { row: 3 },
    created_at: now, status: 'published_mqtt', performer_name: 'Fixture Admin' }];
  const render = (type, performer_name = null) => renderToStaticMarkup(React.createElement(LogsTab, {
    events: [{ id: 1, recorded_at: now, row: 3, type, liters: 0.15, performer_name }],
    commands, alerts: [], mqttMessages: [], showMqttMessages: false,
    canControl: false, busy: false, onClearFault() {},
  }));
  const auto = render('auto_stop');
  assert.match(auto, /Kết thúc tưới tự động/);
  assert.doesNotMatch(auto, /Người tắt:/);
  assert.doesNotMatch(render('auto_start'), /Người bật:/);
  assert.match(render('cycle_cancelled'), /Đợt tưới bị hủy/);
  assert.doesNotMatch(render('manual_stop'), /Người tắt:/);
  assert.match(render('manual_stop', 'Fixture Admin'), /Người tắt:/);
  assert.match(render('manual_stop', 'Fixture Admin'), /Đóng van thủ công/);
  console.log('PASS: AUTO labels, neutral cancellation, no command fallback, real manual attribution');
} finally {
  await server.close();
}
