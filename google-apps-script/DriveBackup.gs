/** v2: incremental telemetry backup every 15 minutes; no Web App deployment needed.
 * Script properties: API_BASE, BACKUP_READ_TOKEN, FOLDER_ID.
 * Replace Code.gs, run backupNow, inspect Drive, then run installBackupTriggers.
 */
const BACKUP_TZ = 'Asia/Ho_Chi_Minh';
const BACKUP_CURSOR_KEY = 'BACKUP_CURSOR_V2';

function config_() {
  const p = PropertiesService.getScriptProperties();
  const c = {base: (p.getProperty('API_BASE') || '').replace(/\/+$/, ''),
    token: p.getProperty('BACKUP_READ_TOKEN') || '', folder: p.getProperty('FOLDER_ID') || ''};
  if (!/^https:\/\/[^/?#]+$/.test(c.base) || c.token.length < 32 || !c.folder)
    throw new Error('Thiếu API_BASE (HTTPS), BACKUP_READ_TOKEN hoặc FOLDER_ID.');
  return c;
}

function fetch_(c, path) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let response;
    try {
      response = UrlFetchApp.fetch(c.base + path, {headers: {'X-Backup-Token': c.token,
        'User-Agent': 'TomatoDriveBackup/2.0', 'Accept-Encoding': 'identity'},
        muteHttpExceptions: true, followRedirects: false, validateHttpsCertificates: true});
    } catch (_) {
      if (attempt === 2) throw new Error('Không kết nối được VPS. Lượt chạy sau sẽ thử lại.');
      Utilities.sleep(1000 * (attempt + 1)); continue;
    }
    const code = response.getResponseCode();
    if (code === 200) return response;
    if ((code === 429 || code >= 500) && attempt < 2) { Utilities.sleep(1000 * (attempt + 1)); continue; }
    throw new Error('API sao lưu trả HTTP ' + code + '. HTTP 409: kiểm tra database/cursor trước khi đặt lại. HTTP 401: kiểm tra khóa.');
  }
}

function digest_(bytes) {
  return Array.from(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes),
    b => (b & 255).toString(16).padStart(2, '0')).join('');
}

function stripBomBytes_(bytes) {
  const a = Array.from(bytes);
  return (a[0] & 255) === 239 && (a[1] & 255) === 187 && (a[2] & 255) === 191 ? a.slice(3) : a;
}

function csvRows_(bytes) {
  const rows = Utilities.parseCsv(Utilities.newBlob(bytes).getDataAsString('UTF-8').replace(/^\uFEFF+/, ''));
  while (rows.length && rows[rows.length - 1].every(cell => cell === '')) rows.pop();
  return rows;
}

function csvText_(rows) {
  return '\uFEFF' + rows.map(row => row.map(value => {
    const s = String(value);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\r\n') + '\r\n';
}

function checkedPage_(page, after) {
  if (page.version !== 2 || page.after_id !== after || !Number.isSafeInteger(page.snapshot_id)
      || page.snapshot_id < after || !Array.isArray(page.groups) || typeof page.has_more !== 'boolean')
    throw new Error('Trang dữ liệu sao lưu không hợp lệ.');
  const ids = new Set();
  const groups = page.groups.map(item => {
    if (typeof item.device_id !== 'string' || !item.device_id || item.device_id.length > 64
        || !/^\d{4}-\d{2}-\d{2}$/.test(item.day) || item.filename !== 'Tuoi_cay_' + item.day + '.csv'
        || !Array.isArray(item.ids) || item.ids.length === 0 || item.ids.length !== item.records)
      throw new Error('Nhóm dữ liệu sao lưu không hợp lệ.');
    const bytes = Utilities.base64Decode(item.csv_base64);
    if (digest_(bytes) !== item.sha256) throw new Error('CSV không khớp checksum; chưa ghi dữ liệu lên Drive.');
    const rows = csvRows_(bytes);
    if (rows.length !== item.records + 1) throw new Error('Số dòng CSV không khớp dữ liệu API.');
    let previous = after;
    rows.slice(1).forEach((row, i) => {
      const id = item.ids[i];
      if (!Number.isSafeInteger(id) || id <= previous || id > page.snapshot_id || ids.has(id)
          || row[0] !== String(id) || row.length !== rows[0].length)
        throw new Error('ID hoặc cấu trúc bản ghi CSV không hợp lệ.');
      previous = id; ids.add(id);
    });
    return {item, rows};
  });
  const max = ids.size ? Math.max(...ids) : after;
  if (ids.size !== page.records || page.next_id !== max || (page.has_more && ids.size === 0))
    throw new Error('Con trỏ hoặc số bản ghi của trang không hợp lệ.');
  return groups;
}

function legacyFolderName_(device) {
  return device.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) + '_'
    + digest_(Utilities.newBlob(device).getBytes()).slice(0, 8);
}

function friendlyFolderName_(device) {
  const overrides = JSON.parse(PropertiesService.getScriptProperties().getProperty('DEVICE_FOLDER_NAMES') || '{}');
  if (overrides[device]) {
    if (typeof overrides[device] !== 'string' || !overrides[device].trim()) throw new Error('Tên thư mục tùy chọn không hợp lệ.');
    return overrides[device].trim().replace(/[\/\\]/g, '-').slice(0, 100);
  }
  if (device === 'backup_test_drive') return 'Thử nghiệm sao lưu';
  const number = device.match(/(?:^|[_-])(\d+)$/);
  if (number) return 'Trạm tưới ' + number[1].padStart(2, '0');
  return 'Trạm tưới ' + device.replace(/^stm32[_-]?/i, '').replace(/[_-]+/g, ' ');
}

function folderDevice_(folder) {
  const match = (folder.getDescription() || '').match(/^tomato-backup-device=(.+)$/m);
  return match ? match[1] : null;
}

function nameDeviceFolder_(root, folder, device) {
  const desired = friendlyFolderName_(device);
  const matches = root.getFoldersByName(desired);
  while (matches.hasNext()) {
    const other = matches.next();
    if (other.getId() !== folder.getId())
      throw new Error('Tên thư mục "' + desired + '" đang được dùng. Đặt tên riêng qua DEVICE_FOLDER_NAMES để tránh gộp nhầm thiết bị.');
  }
  if (folderDevice_(folder) && folderDevice_(folder) !== device) throw new Error('Thư mục đang thuộc thiết bị khác.');
  if (!folderDevice_(folder)) {
    const old = folder.getDescription() || '';
    folder.setDescription((old ? old + '\n' : '') + 'tomato-backup-device=' + device);
  }
  folder.setName(desired);
  return folder;
}

function renameLegacyFolders_(root) {
  const folders = root.getFolders();
  let count = 0;
  while (folders.hasNext()) {
    const folder = folders.next(), match = folder.getName().match(/^(.+)_([0-9a-f]{8})$/);
    if (!match || legacyFolderName_(match[1]) !== folder.getName()) continue;
    nameDeviceFolder_(root, folder, match[1]);
    count++;
  }
  return count;
}

function deviceFolder_(root, device) {
  const all = root.getFolders();
  let existing = null;
  while (all.hasNext()) {
    const folder = all.next();
    if (folderDevice_(folder) === device) {
      if (existing) throw new Error('Có nhiều thư mục cùng mã thiết bị; cần kiểm tra Drive.');
      existing = folder;
    }
  }
  if (existing) return existing;
  const legacy = root.getFoldersByName(legacyFolderName_(device));
  if (legacy.hasNext()) {
    const folder = legacy.next();
    if (legacy.hasNext()) throw new Error('Có thư mục thiết bị trùng tên; cần kiểm tra Drive.');
    return nameDeviceFolder_(root, folder, device);
  }
  const desired = friendlyFolderName_(device);
  if (root.getFoldersByName(desired).hasNext())
    throw new Error('Tên thư mục "' + desired + '" đang được dùng. Đặt tên riêng qua DEVICE_FOLDER_NAMES.');
  return nameDeviceFolder_(root, root.createFolder(desired), device);
}

function saveGroup_(root, group) {
  const item = group.item, incoming = group.rows, folder = deviceFolder_(root, item.device_id);
  const files = folder.getFilesByName(item.filename);
  let file = null, stored = [incoming[0]];
  if (files.hasNext()) {
    file = files.next();
    if (files.hasNext()) throw new Error('Có file CSV trùng tên; cần kiểm tra Drive.');
    stored = csvRows_(file.getBlob().getBytes());
    if (!stored.length || JSON.stringify(stored[0]) !== JSON.stringify(incoming[0]))
      throw new Error('Cấu trúc file CSV trên Drive đã thay đổi; không ghi đè.');
  }
  const byId = new Map();
  stored.slice(1).forEach(row => {
    const id = Number(row[0]);
    if (!Number.isSafeInteger(id) || id < 1 || row.length !== incoming[0].length || byId.has(id))
      throw new Error('File CSV cũ có ID trùng hoặc dòng không hợp lệ; không ghi đè.');
    byId.set(id, row);
  });
  let added = 0;
  incoming.slice(1).forEach(row => {
    const id = Number(row[0]), old = byId.get(id);
    if (old && JSON.stringify(old) !== JSON.stringify(row))
      throw new Error('Nội dung bản ghi ID ' + id + ' đã thay đổi; cần đối chiếu trước khi ghi đè.');
    if (!old) { byId.set(id, row); added++; }
  });
  const merged = [incoming[0], ...Array.from(byId).sort((a, b) => a[0] - b[0]).map(pair => pair[1])];
  const text = csvText_(merged), blob = Utilities.newBlob(text, 'text/csv', item.filename);
  if (blob.getBytes().length > 8 * 1024 * 1024) throw new Error('CSV trên 8 MB; cần chia nhỏ file. Con trỏ chưa được cập nhật.');
  if (!file) file = folder.createFile(blob);
  else if (added) file.setContent(text);
  const expected = digest_(stripBomBytes_(blob.getBytes()));
  if (digest_(stripBomBytes_(file.getBlob().getBytes())) !== expected)
    throw new Error('Kiểm tra file Drive thất bại; con trỏ chưa được cập nhật.');
  file.setDescription('Ngày Việt Nam: ' + item.day + '; số bản ghi: ' + byId.size
    + '; SHA256 không BOM: ' + expected + '; cập nhật: ' + new Date().toISOString());
  return added;
}

/** Advance the cursor only after every group is saved and verified.
 * Replaying a failed page deduplicates IDs against the actual CSV on Drive.
 */
function backupIncremental() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const c = config_(), props = PropertiesService.getScriptProperties();
    const raw = props.getProperty(BACKUP_CURSOR_KEY);
    let cursor = raw ? JSON.parse(raw) : {version: 2, base: c.base, folder: c.folder, after: 0};
    if (cursor.version !== 2 || cursor.base !== c.base || cursor.folder !== c.folder
        || !Number.isSafeInteger(cursor.after) || cursor.after < 0)
      throw new Error('Cursor thuộc API/thư mục khác hoặc không hợp lệ. Kiểm tra trước khi xóa BACKUP_CURSOR_V2 để lấy lại từ đầu.');
    const root = DriveApp.getFolderById(c.folder), started = Date.now();
    if (props.getProperty('FOLDER_NAMING_V3') !== c.folder) {
      renameLegacyFolders_(root);
      props.setProperty('FOLDER_NAMING_V3', c.folder);
    }
    let snapshot = null, saved = 0;
    for (let n = 0; n < 12; n++) {
      if (Date.now() - started > 240000) break;
      const path = '/drive-backup/changes?after_id=' + cursor.after + (snapshot === null ? '' : '&snapshot_id=' + snapshot);
      const page = JSON.parse(fetch_(c, path).getContentText('UTF-8'));
      if (snapshot !== null && page.snapshot_id !== snapshot) throw new Error('Snapshot thay đổi giữa các trang.');
      const groups = checkedPage_(page, cursor.after);
      snapshot = page.snapshot_id;
      for (const group of groups) {
        if (Date.now() - started > 240000) throw new Error('Hết thời gian lượt này; lượt sau tiếp tục trang chưa xong.');
        saved += saveGroup_(root, group);
      }
      cursor.after = page.next_id;
      props.setProperty(BACKUP_CURSOR_KEY, JSON.stringify(cursor));
      props.setProperty('LAST_SUCCESS_AT', new Date().toISOString());
      if (!page.has_more) break;
    }
    console.log('Sao lưu xong lượt này: thêm ' + saved + ' bản ghi; đã lưu đến ID ' + cursor.after + '.');
  } finally { lock.releaseLock(); }
}

function backupNow() { backupIncremental(); }

/** Rename existing script-created folders without downloading telemetry again. */
function renameBackupFolders() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) throw new Error('Một lượt sao lưu khác đang chạy.');
  try {
    const c = config_();
    const count = renameLegacyFolders_(DriveApp.getFolderById(c.folder));
    PropertiesService.getScriptProperties().setProperty('FOLDER_NAMING_V3', c.folder);
    console.log('Đã đổi tên ' + count + ' thư mục sao lưu.');
  } finally { lock.releaseLock(); }
}
// Existing hourly/daily schedules work until replaced by installBackupTriggers.
function backupDaily() { backupIncremental(); }

function installBackupTriggers() {
  const c = config_(), props = PropertiesService.getScriptProperties();
  const state = JSON.parse(props.getProperty(BACKUP_CURSOR_KEY) || 'null');
  if (!state || state.base !== c.base || state.folder !== c.folder)
    throw new Error('Hãy chạy backupNow và kiểm tra file Drive trước khi cài lịch.');
  ScriptApp.getProjectTriggers().filter(t => ['backupDaily', 'backupIncremental'].includes(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backupIncremental').timeBased().everyMinutes(15).create();
  console.log('Đã cài một lịch sao lưu mỗi 15 phút.');
}
