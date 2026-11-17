/**
 * v2.3: Sao lưu telemetry tự động lên Google Drive theo từng thư mục thiết bị riêng biệt.
 * Phân biệt rõ ràng: "Hệ thống tưới tự động ( Vườn )" và "Thiết bị test 01".
 */
const BACKUP_TZ = 'Asia/Ho_Chi_Minh';
const BACKUP_CURSOR_KEY = 'BACKUP_CURSOR_V2';
// Giới hạn dung lượng tối đa cho 1 file CSV ngày trên Drive (Google Apps Script cho phép tối đa 50 MB / Blob)
const MAX_CSV_SIZE_BYTES = 40 * 1024 * 1024; // 40 MB (đáp ứng > 180.000 bản ghi/ngày)

/**
 * =========================================================================
 * BƯỚC 1: Chọn hàm này và bấm "Chạy" (Run) để tự động nạp cấu hình hệ thống
 * =========================================================================
 */
function caiDatBanDau() {
  const p = PropertiesService.getScriptProperties();
  p.setProperties({
    'API_BASE': 'https://plantwatering.dpdns.org',
    'BACKUP_READ_TOKEN': 'TomatoBackupKey_2026_HVNN_Secured_Token_X99',
    'FOLDER_ID': '16SKU77l-dcnhawxh-SAJGT0E8i2um0QZ',
    'DEVICE_FOLDER_NAMES': JSON.stringify({
      'stm32_hvnn_test_01': 'Hệ thống tưới tự động ( Vườn )',
      'stm32_vnn_test_01': 'Thiết bị test 01'
    })
  });
  console.log('✅ Đã nạp cấu hình hệ thống thành công!');
  console.log('👉 Hãy chọn hàm "backupNow" rồi bấm "Chạy" để đồng bộ dữ liệu ngay lập tức.');
}

/**
 * Tách biệt và đổi tên chính xác 2 thư mục: Vườn (3 MB) và Test (0.9 KB)
 */
function tachBietThuMucThietBiTest() {
  const c = config_();
  const root = DriveApp.getFolderById(c.folder);
  const folders = root.getFolders();
  while (folders.hasNext()) {
    const f = folders.next();
    const files = f.getFilesByName('Tuoi_cay_2026-11-15.csv');
    if (files.hasNext()) {
      const file = files.next();
      // File < 50 KB là của thiết bị test mô phỏng
      if (file.getSize() < 50 * 1024) {
        f.setName('Thiết bị test 01');
        f.setDescription('tomato-backup-device=stm32_vnn_test_01');
        console.log('✅ Đã đổi tên thư mục chứa file test thành: "Thiết bị test 01"');
      } else {
        f.setName('Hệ thống tưới tự động ( Vườn )');
        f.setDescription('tomato-backup-device=stm32_hvnn_test_01');
        console.log('✅ Đã xác nhận thư mục mạch vườn: "Hệ thống tưới tự động ( Vườn )"');
      }
    }
  }
}

/**
 * BẤM CHẠY HÀM NÀY ĐỂ XÓA CON TRỎ -> SCRIPT SẼ TẢI LẠI TOÀN BỘ 28.000+ BẢN GHI TỪ ĐẦU
 */
function datLaiCursorTuDau() {
  PropertiesService.getScriptProperties().deleteProperty(BACKUP_CURSOR_KEY);
  console.log('✅ Đã xóa con trỏ cũ thành công!');
  console.log('👉 Bây giờ hãy chọn hàm "backupNow" và bấm "Chạy" (Run) để đồng bộ toàn bộ dữ liệu lên Drive.');
}

/**
 * Kiểm tra kết nối và hiển thị chi tiết các file bên trong từng thư mục con trên Google Drive
 */
function kiemTraKetNoiDrive() {
  const c = config_();
  console.log('🔍 Đang kiểm tra thư mục Drive ID: ' + c.folder);
  try {
    const root = DriveApp.getFolderById(c.folder);
    console.log('✅ Kết nối Drive thành công! Thư mục gốc: "' + root.getName() + '"');
    
    const folders = root.getFolders();
    let folderCount = 0;
    while (folders.hasNext()) {
      folderCount++;
      const f = folders.next();
      const filesInSub = f.getFiles();
      const subFiles = [];
      while (filesInSub.hasNext()) {
        const file = filesInSub.next();
        subFiles.push(file.getName() + ' (' + (file.getSize() / 1024).toFixed(1) + ' KB)');
      }
      console.log('📁 Thư mục con [' + f.getName() + '] có ' + subFiles.length + ' file:');
      if (subFiles.length) {
        subFiles.forEach(name => console.log('   📄 ' + name));
      } else {
        console.log('   (Chưa có file CSV bên trong)');
      }
    }
    if (folderCount === 0) {
      console.log('📁 Chưa có thư mục con nào trong thư mục gốc.');
    }
  } catch (err) {
    console.error('❌ Lỗi truy cập thư mục Drive: ' + err.message);
  }
}

function config_() {
  const p = PropertiesService.getScriptProperties();
  const c = {
    base: (p.getProperty('API_BASE') || '').replace(/\/+$/, ''),
    token: p.getProperty('BACKUP_READ_TOKEN') || '',
    folder: p.getProperty('FOLDER_ID') || ''
  };
  if (!/^https:\/\/[^/?#]+$/.test(c.base) || c.token.length < 32 || !c.folder)
    throw new Error('Chưa cài đặt cấu hình! Hãy chọn hàm "caiDatBanDau" và bấm "Chạy" trước.');
  return c;
}

function fetch_(c, path) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let response;
    try {
      response = UrlFetchApp.fetch(c.base + path, {
        headers: {
          'X-Backup-Token': c.token,
          'User-Agent': 'TomatoDriveBackup/2.0',
          'Accept-Encoding': 'identity'
        },
        muteHttpExceptions: true,
        followRedirects: false,
        validateHttpsCertificates: true
      });
    } catch (_) {
      if (attempt === 2) throw new Error('Không kết nối được VPS. Lượt chạy sau sẽ thử lại.');
      Utilities.sleep(1000 * (attempt + 1));
      continue;
    }
    const code = response.getResponseCode();
    if (code === 200) return response;
    if ((code === 429 || code >= 500) && attempt < 2) {
      Utilities.sleep(1000 * (attempt + 1));
      continue;
    }
    throw new Error('API sao lưu trả HTTP ' + code + '. HTTP 409: kiểm tra database/cursor. HTTP 401: kiểm tra khóa.');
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
      previous = id;
      ids.add(id);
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
  
  // Tên thư mục trực quan, rõ ràng cho từng thiết bị
  const defaultNames = {
    'stm32_hvnn_test_01': 'Hệ thống tưới tự động ( Vườn )',
    'stm32_vnn_test_01': 'Thiết bị test 01',
    'stm32_01': 'Thiết bị stm32_01',
    'backup_test_drive': 'Thử nghiệm sao lưu'
  };
  if (defaultNames[device]) return defaultNames[device];

  const clean = device.replace(/^stm32[_-]?/i, '').replace(/[_-]+/g, ' ').trim();
  return 'Thiết bị ' + (clean ? clean.toUpperCase() : device);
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
    if (other.getId() !== folder.getId()) {
      if (!folderDevice_(other)) {
        const old = other.getDescription() || '';
        other.setDescription((old ? old + '\n' : '') + 'tomato-backup-device=' + device);
      }
      return other;
    }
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
      existing = folder;
      break;
    }
  }
  
  const desired = friendlyFolderName_(device);

  if (existing) {
    if (existing.getName() !== desired) {
      existing.setName(desired);
      console.log('🔄 Đã cập nhật tên thư mục thành: "' + desired + '"');
    }
    return existing;
  }

  const legacy = root.getFoldersByName(legacyFolderName_(device));
  if (legacy.hasNext()) {
    const folder = legacy.next();
    return nameDeviceFolder_(root, folder, device);
  }
  
  const byName = root.getFoldersByName(desired);
  if (byName.hasNext()) {
    const folder = byName.next();
    if (!folderDevice_(folder)) {
      const old = folder.getDescription() || '';
      folder.setDescription((old ? old + '\n' : '') + 'tomato-backup-device=' + device);
    }
    return folder;
  }
  
  return nameDeviceFolder_(root, root.createFolder(desired), device);
}

function saveGroup_(root, group) {
  const item = group.item, incoming = group.rows, folder = deviceFolder_(root, item.device_id);
  const files = folder.getFilesByName(item.filename);
  let file = null, stored = [incoming[0]];
  if (files.hasNext()) {
    file = files.next();
    if (files.hasNext()) throw new Error('Có file CSV trùng tên trong thư mục ' + folder.getName() + '; cần kiểm tra Drive.');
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
  if (blob.getBytes().length > MAX_CSV_SIZE_BYTES) {
    throw new Error('CSV vượt quá giới hạn ' + Math.round(MAX_CSV_SIZE_BYTES / (1024 * 1024)) + ' MB; cần chia nhỏ file.');
  }
  if (!file) file = folder.createFile(blob);
  else if (added) file.setContent(text);
  const expected = digest_(stripBomBytes_(blob.getBytes()));
  if (digest_(stripBomBytes_(file.getBlob().getBytes())) !== expected)
    throw new Error('Kiểm tra file Drive thất bại; con trỏ chưa được cập nhật.');
  file.setDescription('Thiết bị: ' + item.device_id + '; Ngày: ' + item.day + '; Số bản ghi: ' + byId.size
    + '; SHA256 không BOM: ' + expected + '; Cập nhật: ' + new Date().toISOString());
  return added;
}

/**
 * Đồng bộ gia tăng telemetry vào các thư mục con theo thiết bị trên Google Drive.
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
      throw new Error('Cursor không hợp lệ. Hãy chạy hàm "datLaiCursorTuDau" để đồng bộ lại từ đầu.');
    const root = DriveApp.getFolderById(c.folder), started = Date.now();
    if (props.getProperty('FOLDER_NAMING_V3') !== c.folder) {
      renameLegacyFolders_(root);
      props.setProperty('FOLDER_NAMING_V3', c.folder);
    }
    let snapshot = null, saved = 0;
    for (let n = 0; n < 12; n++) {
      if (Date.now() - started > 240000) break;
      const path = '/drive-backup/changes?after_id=' + cursor.after + (snapshot === null ? '' : '&snapshot_id=' + snapshot) + '&limit=1000';
      const page = JSON.parse(fetch_(c, path).getContentText('UTF-8'));
      if (snapshot !== null && page.snapshot_id !== snapshot) throw new Error('Snapshot thay đổi giữa các trang.');
      const groups = checkedPage_(page, cursor.after);
      snapshot = page.snapshot_id;
      for (const group of groups) {
        if (Date.now() - started > 240000) throw new Error('Hết thời gian lượt này; lượt sau tiếp tục.');
        saved += saveGroup_(root, group);
      }
      cursor.after = page.next_id;
      props.setProperty(BACKUP_CURSOR_KEY, JSON.stringify(cursor));
      props.setProperty('LAST_SUCCESS_AT', new Date().toISOString());
      if (!page.has_more) break;
    }
    if (saved === 0) {
      console.log('ℹ️ Lượt này thêm 0 bản ghi mới vì con trỏ đã ở bản ghi mới nhất (ID ' + cursor.after + ').');
    } else {
      console.log('✅ Sao lưu xong lượt này: Thêm ' + saved + ' bản ghi mới; Đã lưu đến ID ' + cursor.after + '.');
    }
  } finally { lock.releaseLock(); }
}

/**
 * Bấm chạy hàm này để chạy ngay sao lưu lập tức và tạo thư mục trên Drive.
 */
function backupNow() {
  backupIncremental();
}

/**
 * Đổi tên lại các thư mục cũ nếu có mà không tải lại dữ liệu.
 */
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

function backupDaily() {
  backupIncremental();
}

/**
 * Bấm chạy hàm này để cài đặt kích hoạt tự động đồng bộ mỗi 15 phút.
 */
function installBackupTriggers() {
  const c = config_(), props = PropertiesService.getScriptProperties();
  const state = JSON.parse(props.getProperty(BACKUP_CURSOR_KEY) || 'null');
  if (!state || state.base !== c.base || state.folder !== c.folder)
    throw new Error('Hãy chọn hàm "backupNow" và bấm "Chạy" trước để kiểm tra Drive trước khi cài lịch.');
  ScriptApp.getProjectTriggers().filter(t => ['backupDaily', 'backupIncremental'].includes(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backupIncremental').timeBased().everyMinutes(15).create();
  console.log('✅ Đã cài đặt tự động sao lưu mỗi 15 phút lên Google Drive!');
}
