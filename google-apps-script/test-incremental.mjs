import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('./DriveBackup.gs', import.meta.url), 'utf8');
const hash = bytes => crypto.createHash('sha256').update(Buffer.from(bytes)).digest('hex');
const blob = value => {
  const bytes = Buffer.from(value);
  return {getBytes: () => [...bytes], getDataAsString: () => bytes.toString('utf8')};
};
const iterator = values => { let n = 0; return {hasNext: () => n < values.length, next: () => values[n++]}; };
const encodeCsv = rows => '\ufeff' + rows.map(row => row.map(x => /[",\r\n]/.test(x)
  ? '"' + x.replaceAll('"', '""') + '"' : x).join(',')).join('\r\n') + '\r\n';

// Stand-in for Google's CSV parser, including quoted commas/newlines/quotes.
function parseCsv(text) {
  const rows = []; let row = [], value = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { value += '"'; i++; } else quoted = !quoted;
    } else if (!quoted && c === ',') { row.push(value); value = ''; }
    else if (!quoted && (c === '\r' || c === '\n')) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(value); rows.push(row); row = []; value = '';
    } else value += c;
  }
  if (value || row.length) { row.push(value); rows.push(row); }
  return rows;
}

function fixture() {
  const props = new Map([['API_BASE', 'https://example.test'], ['FOLDER_ID', 'root'],
    ['BACKUP_READ_TOKEN', 'test-reader-' + 'x'.repeat(48)]]);
  const state = {records: [
    {id: 1, device: 'a', day: '2026-11-13', value: '25'},
    {id: 2, device: 'b', day: '2026-11-12', value: '27'},
    {id: 3, device: 'a', day: '2026-11-13', value: '28'},
  ], folders: [], files: [], calls: [], logs: [], sleeps: 0, badHash: false,
  failHttp: false, failCheckpoint: false, failDescription: false, stripDriveBom: false, locked: false,
  triggers: ['backupDaily', 'backupDaily', 'otherTask'].map(name => ({getHandlerFunction: () => name}))};
  function folder(name) {
    const current = {name, description: '', id: 'folder-' + state.folders.length,
      getName: () => current.name, getId: () => current.id,
      getDescription: () => current.description,
      setDescription: text => { current.description = text; },
      setName: text => { state.files.filter(f => f.folder === current.name).forEach(f => { f.folder = text; }); current.name = text; },
      getFolders: () => iterator([...state.folders]),
      getFoldersByName: n => iterator(state.folders.filter(f => f.name === n)),
      createFolder: n => { const f = folder(n); state.folders.push(f); return f; },
      getFilesByName: n => iterator(state.files.filter(f => f.name === n && f.folder === current.name)),
      createFile: b => {
        const f = {name: b.name, folder: current.name, bytes: b.getBytes(), updates: 0,
          getBlob() { return blob(state.stripDriveBom && this.bytes[0] === 239 ? this.bytes.slice(3) : this.bytes); },
          setContent(s) { this.bytes = [...Buffer.from(s)]; this.updates++; },
          setDescription() { if (state.failDescription) { state.failDescription = false; throw Error('description write failed'); } },
        };
        state.files.push(f); return f;
      }};
    return current;
  }
  const root = folder('root');
  const context = vm.createContext({Date, console: {log: (...args) => state.logs.push(args.join(' '))},
    PropertiesService: {getScriptProperties: () => ({getProperty: k => props.get(k) ?? null,
      setProperty: (k, value) => { if (k === 'BACKUP_CURSOR_V2' && state.failCheckpoint) {
        state.failCheckpoint = false; throw Error('checkpoint write failed'); } props.set(k, value); }})},
    LockService: {getScriptLock: () => ({tryLock: () => !state.locked, releaseLock() {}})},
    Utilities: {DigestAlgorithm: {SHA_256: 'sha256'}, parseCsv,
      computeDigest: (_, bytes) => Int8Array.from(crypto.createHash('sha256').update(Buffer.from(bytes)).digest()),
      newBlob: (value, type, name) => ({...blob(value), name}),
      base64Decode: value => Int8Array.from(Buffer.from(value, 'base64')), sleep: () => state.sleeps++},
    DriveApp: {getFolderById: id => { assert.equal(id, 'root'); return root; }},
    ScriptApp: {getProjectTriggers: () => [...state.triggers],
      deleteTrigger: t => state.triggers.splice(state.triggers.indexOf(t), 1),
      newTrigger: name => ({timeBased() { return this; }, everyMinutes(n) { assert.equal(n, 15); return this; },
        create() { state.triggers.push({getHandlerFunction: () => name}); }})},
    UrlFetchApp: {fetch: (url, options) => {
      assert.equal(options.followRedirects, false); assert.equal(options.validateHttpsCertificates, true);
      assert.equal(options.headers['X-Backup-Token'], props.get('BACKUP_READ_TOKEN'));
      assert.ok(!url.includes(props.get('BACKUP_READ_TOKEN')));
      state.calls.push(url);
      if (state.failHttp) return {getResponseCode: () => 503};
      const q = new URL(url).searchParams, after = Number(q.get('after_id'));
      const snapshot = q.has('snapshot_id') ? Number(q.get('snapshot_id')) : Math.max(0, ...state.records.map(r => r.id));
      const rest = state.records.filter(r => r.id > after && r.id <= snapshot).sort((a,b) => a.id - b.id);
      const selected = rest.slice(0, 2), grouped = new Map();
      for (const r of selected) {
        const key = r.device + ':' + r.day;
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(r);
      }
      const groups = [...grouped.values()].map(records => {
        const first = records[0];
        const csv = encodeCsv([['ID', 'Giá trị'], ...records.map(r => [String(r.id), r.value])]);
        return {device_id: first.device, day: first.day, filename: `Tuoi_cay_${first.day}.csv`,
          ids: records.map(r => r.id), records: records.length,
          csv_base64: Buffer.from(csv).toString('base64'), sha256: state.badHash ? 'bad' : hash(Buffer.from(csv))};
      });
      const page = {version: 2, after_id: after, snapshot_id: snapshot, next_id: selected.at(-1)?.id ?? after,
        records: selected.length, groups, has_more: rest.length > selected.length};
      return {getResponseCode: () => 200, getContentText: () => JSON.stringify(page)};
    }},
  });
  vm.runInContext(source, context);
  return {state, props, root, context, run: name => vm.runInContext(name + '()', context),
    cursor: () => JSON.parse(props.get('BACKUP_CURSOR_V2') || 'null')?.after,
    rows: () => state.files.flatMap(f => parseCsv(Buffer.from(f.bytes).toString().replace(/^\ufeff/, '')).slice(1))};
}

{
  const f = fixture(); f.run('backupNow'); assert.equal(f.cursor(), 3);
  assert.equal(f.state.files.length, 2); assert.deepEqual(f.rows().map(r => r[0]).sort(), ['1','2','3']);
  const calls = f.state.calls.length; f.run('backupNow');
  assert.equal(f.state.calls.length, calls + 1); assert.ok(f.state.files.every(file => file.updates <= 1));
  assert.equal(f.rows().length, 3);
  f.state.records.push({id: 4, device: 'a', day: '2026-11-14', value: '30'},
    {id: 5, device: 'b', day: '2026-11-11', value: 'late, "sample"\nline two'});
  f.run('backupNow'); assert.equal(f.cursor(), 5); assert.equal(f.state.files.length, 4);
  assert.deepEqual(f.rows().map(r => r[0]).sort(), ['1','2','3','4','5']);
  assert.equal(f.rows().find(r => r[0] === '5')[1], 'late, "sample"\nline two');
  console.log('PASS: delta-only fetch, no-change run, rollover and late data preserve quoted CSV');
}
{
  const f = fixture(); f.state.failCheckpoint = true;
  assert.throws(() => f.run('backupNow'), /checkpoint/); assert.equal(f.cursor(), undefined);
  assert.equal(f.rows().length, 2); f.run('backupNow');
  assert.equal(f.cursor(), 3); assert.equal(f.rows().length, 3);
  assert.equal(new Set(f.rows().map(r => r[0])).size, 3);
  console.log('PASS: failure after file write replays safely without duplicate rows');
}
{
  const f = fixture(); f.state.failDescription = true;
  assert.throws(() => f.run('backupNow'), /description/); assert.equal(f.cursor(), undefined);
  f.run('backupNow'); assert.equal(f.cursor(), 3); assert.equal(f.rows().length, 3);
  console.log('PASS: partial page failure resumes across devices');
}
{
  const f = fixture(); f.state.badHash = true;
  assert.throws(() => f.run('backupNow'), /checksum/); assert.equal(f.state.files.length, 0); assert.equal(f.cursor(), undefined);
  f.state.badHash = false; f.state.stripDriveBom = true; f.run('backupNow'); assert.equal(f.cursor(), 3);
  console.log('PASS: strict base64 checksum and Google Drive BOM normalization');
}
{
  const f = fixture(); f.state.failHttp = true;
  assert.throws(() => f.run('backupNow'), /503/); assert.equal(f.state.sleeps, 2); assert.equal(f.cursor(), undefined);
  f.state.failHttp = false; f.run('backupNow');
  f.props.set('FOLDER_ID', 'changed-folder');
  assert.throws(() => f.run('backupNow'), /Cursor/);
  assert.ok(f.state.logs.every(log => !log.includes(f.props.get('BACKUP_READ_TOKEN'))));
  console.log('PASS: HTTP retry, no secret logs, cursor bound to destination');
}
{
  const f = fixture(); assert.throws(() => f.run('installBackupTriggers'), /backupNow/);
  f.run('backupNow'); f.run('installBackupTriggers'); f.run('installBackupTriggers');
  assert.deepEqual(f.state.triggers.map(t => t.getHandlerFunction()).sort(), ['backupIncremental', 'otherTask']);
  f.state.locked = true; const calls = f.state.calls.length; f.run('backupNow'); assert.equal(f.state.calls.length, calls);
  console.log('PASS: one 15-minute trigger, unrelated schedules retained, concurrent run skipped');
}
{
  const f = fixture();
  // Simulate an existing CSV written by v1 before installing incremental backup.
  const folderName = 'a_' + hash(Buffer.from('a')).slice(0, 8);
  f.root.createFolder(folderName).createFile({...blob(encodeCsv([['ID', 'Giá trị'], ['1', '25']])), name: 'Tuoi_cay_2026-11-13.csv'});
  f.run('backupNow'); assert.equal(f.state.files.length, 2); assert.equal(f.rows().length, 3);
  assert.equal(f.cursor(), 3);
  console.log('PASS: migration merges existing daily CSV without duplicate files or records');
}
{
  const f = fixture(), device = 'stm32_hvnn_test_01';
  const legacy = device + '_' + hash(Buffer.from(device)).slice(0, 8);
  const old = f.root.createFolder(legacy);
  old.createFile({...blob(encodeCsv([['ID', 'Giá trị'], ['11', '25']])), name: 'Tuoi_cay_2026-11-13.csv'});
  const id = old.getId();
  f.run('renameBackupFolders');
  assert.equal(old.getName(), 'Trạm tưới 01'); assert.equal(old.getId(), id);
  assert.equal(f.state.files[0].folder, 'Trạm tưới 01');
  assert.equal(f.state.folders.length, 1); assert.equal(f.state.files.length, 1);
  assert.ok(old.getDescription().includes(device));
  f.run('renameBackupFolders'); assert.equal(f.state.folders.length, 1);
  console.log('PASS: readable station folder renamed in place, preserving files and folder ID');
}
{
  const f = fixture();
  f.root.createFolder('Trạm tưới 01');
  const device = 'stm32_hvnn_test_01';
  const old = f.root.createFolder(device + '_' + hash(Buffer.from(device)).slice(0, 8));
  assert.throws(() => f.run('renameBackupFolders'), /đang được dùng/);
  assert.ok(old.getName().startsWith(device));
  f.props.set('DEVICE_FOLDER_NAMES', JSON.stringify({[device]: 'Vườn cà chua'}));
  f.run('renameBackupFolders'); assert.equal(old.getName(), 'Vườn cà chua');
  console.log('PASS: naming collision cannot merge devices, custom name supported');
}
