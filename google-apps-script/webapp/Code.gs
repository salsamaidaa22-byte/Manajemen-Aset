/**
 * =========================================================================
 * FILE 2: Code.gs — Backend & API Controller (Web App + JSON Sync API)
 * =========================================================================
 * - Menggantikan isi default file Code.gs di Google Apps Script.
 * - Mendukung dua mode sekaligus:
 *   1. Web App mandiri (buka URL /exec di browser -> tampil Index.html)
 *   2. API JSON (?action=ping / ?action=pull & POST syncAll dari DepoAset)
 */

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getSpreadsheet() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function jsonOut(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Membaca seluruh isi sheet menjadi array of object */
function readTable(sheetName) {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    if (values[i][0] === '' && values[i][1] === '') continue;
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      let cell = values[i][j];
      if (cell instanceof Date) {
        cell = Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      }
      obj[headers[j]] = cell;
    }
    rows.push(obj);
  }
  return rows;
}

/** Mengganti seluruh baris data pada satu tab sheet */
function replaceTable(sheetName, rows) {
  const headers = DB_SCHEMAS[sheetName];
  if (!headers) return;
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);

  sheet.clearContents();
  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setValues([headers]);
  headerRange.setBackground('#0E4D57');
  headerRange.setFontColor('#FFFFFF');
  headerRange.setFontWeight('bold');
  sheet.setFrozenRows(1);

  if (Array.isArray(rows) && rows.length > 0) {
    const matrix = rows.map(function (row) {
      return headers.map(function (h) {
        const val = row[h];
        if (val === undefined || val === null) return '';
        if (typeof val === 'object') return JSON.stringify(val);
        return val;
      });
    });
    sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
  }
}

/** Menambah atau memperbarui satu baris berdasarkan kolom "id" */
function upsertRow(sheetName, record) {
  const headers = DB_SCHEMAS[sheetName];
  if (!headers) throw new Error('Tabel tidak ditemukan: ' + sheetName);
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(sheetName);
  }
  const id = record.id || (sheetName.slice(0, 3).toLowerCase() + '-' + Date.now().toString(36));
  record.id = id;
  const rowValues = headers.map(function (h) {
    const val = record[h];
    if (val === undefined || val === null) return '';
    if (typeof val === 'object') return JSON.stringify(val);
    return val;
  });

  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(id)) {
        sheet.getRange(i + 2, 1, 1, headers.length).setValues([rowValues]);
        return { ok: true, id: id, mode: 'updated' };
      }
    }
  }
  sheet.appendRow(rowValues);
  return { ok: true, id: id, mode: 'created' };
}

/** Menghapus baris berdasarkan "id" */
function deleteRowById(sheetName, id) {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return { ok: false, error: 'Data kosong.' };
  const ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      sheet.deleteRow(i + 2);
      return { ok: true, id: id };
    }
  }
  return { ok: false, error: 'ID tidak ditemukan.' };
}

function logActivity(action, moduleName, detail) {
  try {
    upsertRow('Aktivitas', {
      id: 'act-' + Date.now().toString(36),
      timestamp: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'),
      actor: Session.getActiveUser().getEmail() || 'Admin',
      action: action,
      module: moduleName,
      detail: detail
    });
  } catch (err) {
    // Abaikan error log agar operasi utama tetap berjalan
  }
}

/* ======================== HTTP GET & POST API ======================== */

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : '';
  const ss = getSpreadsheet();

  if (action === 'ping') {
    return jsonOut({
      ok: true,
      spreadsheetName: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      sheets: ss.getSheets().map(function (s) { return s.getName(); }),
      serverTime: new Date().toISOString()
    });
  }

  if (action === 'pull') {
    return jsonOut({
      ok: true,
      spreadsheetName: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      data: getAllData(),
      pulledAt: new Date().toISOString()
    });
  }

  // Default: tampilkan Web App UI (Index.html)
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Inventaris.Aset — 8 Depo')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    const action = body.action || 'syncAll';

    if (action === 'setup') return jsonOut(setupDatabase());
    if (action === 'seed') return jsonOut(seedSampleData());

    if (action === 'syncAll' && body.data) {
      Object.keys(DB_SCHEMAS).forEach(function (sheetName) {
        if (Array.isArray(body.data[sheetName])) {
          replaceTable(sheetName, body.data[sheetName]);
        }
      });
      const ss = getSpreadsheet();
      return jsonOut({
        ok: true,
        message: 'Seluruh 11 tab database berhasil disinkronkan.',
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        syncedAt: new Date().toISOString()
      });
    }

    if (action === 'upsert' && body.table && body.record) {
      return jsonOut(upsertRow(body.table, body.record));
    }

    if (action === 'delete' && body.table && body.id) {
      return jsonOut(deleteRowById(body.table, body.id));
    }

    return jsonOut({ ok: false, error: 'Action tidak valid: ' + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

/* ================== RPC FUNCTIONS (google.script.run) ================== */

function getAllData() {
  const result = {};
  Object.keys(DB_SCHEMAS).forEach(function (name) {
    result[name] = readTable(name);
  });
  return result;
}

function apiSaveAsset(asset) {
  const res = upsertRow('Aset', asset);
  logActivity(res.mode === 'created' ? 'Menambah aset' : 'Mengubah aset', 'Aset', (asset.assetCode || '') + ' - ' + (asset.name || ''));
  return getAllData();
}

function apiDeleteAsset(id) {
  deleteRowById('Aset', id);
  logActivity('Menghapus aset', 'Aset', id);
  return getAllData();
}

function apiSaveRecord(table, record, label) {
  upsertRow(table, record);
  logActivity('Menyimpan ' + (label || table), table, record.assetCode || record.name || record.id);
  return getAllData();
}

function apiDeleteRecord(table, id) {
  deleteRowById(table, id);
  logActivity('Menghapus data', table, id);
  return getAllData();
}

function apiSaveSettings(pairs) {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName('Pengaturan');
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName('Pengaturan');
  }
  sheet.clearContents();
  sheet.getRange(1, 1, 1, 2).setValues([['key', 'value']]).setBackground('#0E4D57').setFontColor('#FFFFFF').setFontWeight('bold');
  const rows = Object.keys(pairs).map(function (k) {
    return [k, typeof pairs[k] === 'object' ? JSON.stringify(pairs[k]) : pairs[k]];
  });
  if (rows.length) sheet.getRange(2, 1, rows.length, 2).setValues(rows);
  logActivity('Memperbarui pengaturan', 'Pengaturan', 'Pengaturan umum & QR');
  return getAllData();
}
