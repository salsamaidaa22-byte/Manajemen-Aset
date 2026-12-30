/**
 * DepoAset — Backend Logic Google Apps Script (GAS) + Google Sheets Database
 * -------------------------------------------------------------------------
 * Panduan Singkat:
 * 1. Buka Google Sheets baru (https://sheets.new).
 * 2. Klik menu Ekstensi (Extensions) -> Apps Script.
 * 3. Hapus kode lama, tempel seluruh isi file Code.gs ini, lalu Simpan (Ctrl+S).
 * 4. Pilih fungsi "setupDatabase" di toolbar atas -> klik Jalankan (Run) & beri izin.
 *    Ini akan otomatis membuat 11 tab sheet lengkap dengan header berwarna.
 * 5. Klik Deploy -> Deployment baru (New deployment) -> jenis "Aplikasi web (Web app)".
 *    - Jalankan sebagai (Execute as): Saya (Me)
 *    - Yang memiliki akses (Who has access): Siapa saja (Anyone)
 * 6. Salin URL Web App yang dihasilkan, lalu tempel di menu "Google Sheets & GAS" di DepoAset.
 */

const SHEET_SCHEMAS = {
  Depo: ['id', 'code', 'name', 'region', 'city', 'managerName', 'address', 'capacityTarget', 'isActive'],
  Aset: [
    'id', 'assetCode', 'name', 'category', 'brandModel', 'serialOrPlate',
    'depotId', 'roomOrZone', 'quantity', 'unit', 'condition', 'status',
    'purchaseDate', 'purchaseValue', 'usefulLifeYears', 'salvageValue',
    'bookValue', 'picName', 'warrantyUntil', 'nextServiceDate', 'notes'
  ],
  Peminjaman: [
    'id', 'assetId', 'assetCode', 'assetName', 'depotId', 'borrowerName',
    'contact', 'borrowDate', 'dueDate', 'returnDate', 'returnCondition', 'status', 'notes'
  ],
  Perawatan: [
    'id', 'assetId', 'assetCode', 'assetName', 'depotId', 'serviceType',
    'scheduledDate', 'vendor', 'estimatedCost', 'status', 'notes'
  ],
  Mutasi: [
    'id', 'transferCode', 'requestType', 'assetId', 'assetCode', 'assetName',
    'quantity', 'unit', 'fromDepotId', 'toDepotId', 'reason', 'status',
    'requesterName', 'approverNote', 'shippingRef', 'receivedNote'
  ],
  Opname: [
    'id', 'sessionDate', 'auditorName', 'depotFilter', 'totalChecked',
    'foundCount', 'missingCount', 'notes', 'summaryJson'
  ],
  Kerusakan: [
    'id', 'assetId', 'assetCode', 'assetName', 'depotId', 'severity',
    'reportDate', 'reporter', 'description', 'status', 'resolutionNotes'
  ],
  Kehilangan: [
    'id', 'assetId', 'assetCode', 'assetName', 'depotId', 'reportDate',
    'source', 'lastLocation', 'status', 'investigationNotes', 'foundDate'
  ],
  Penghapusan: [
    'id', 'assetId', 'assetCode', 'assetName', 'depotId', 'requestDate',
    'reason', 'bookValueAtRequest', 'status', 'decisionNote'
  ],
  Aktivitas: ['id', 'timestamp', 'actor', 'action', 'module', 'detail'],
  Pengaturan: ['key', 'value']
};

function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEET_SCHEMAS).forEach(function(sheetName) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    const headers = SHEET_SCHEMAS[sheetName];
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setValues([headers]);
    headerRange.setBackground('#0E4D57');
    headerRange.setFontColor('#FFFFFF');
    headerRange.setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, headers.length);
  });

  // Hapus sheet default kosong jika ada
  const defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
  if (defaultSheet && ss.getSheets().length > 1) {
    const hasData = defaultSheet.getLastRow() > 0;
    if (!hasData) ss.deleteSheet(defaultSheet);
  }
  return { ok: true, message: 'Database 11 tab DepoAset berhasil dibuat.' };
}

function readSheetObjects(ss, sheetName) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = values[i][j];
    }
    rows.push(obj);
  }
  return rows;
}

function replaceSheetRows(ss, sheetName, rows) {
  const headers = SHEET_SCHEMAS[sheetName];
  if (!headers) return;
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  sheet.clearContents();
  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setValues([headers]);
  headerRange.setBackground('#0E4D57');
  headerRange.setFontColor('#FFFFFF');
  headerRange.setFontWeight('bold');
  sheet.setFrozenRows(1);

  if (Array.isArray(rows) && rows.length > 0) {
    const matrix = rows.map(function(row) {
      return headers.map(function(h) {
        const val = row[h];
        if (val === undefined || val === null) return '';
        if (typeof val === 'object') return JSON.stringify(val);
        return val;
      });
    });
    sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
  }
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'ping';
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === 'ping') {
    return jsonResponse({
      ok: true,
      spreadsheetName: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      sheets: ss.getSheets().map(function(s) { return s.getName(); }),
      serverTime: new Date().toISOString()
    });
  }

  if (action === 'pull') {
    const data = {};
    Object.keys(SHEET_SCHEMAS).forEach(function(name) {
      data[name] = readSheetObjects(ss, name);
    });
    return jsonResponse({
      ok: true,
      spreadsheetName: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      data: data,
      pulledAt: new Date().toISOString()
    });
  }

  return jsonResponse({ ok: false, error: 'Action tidak dikenal: ' + action });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    const action = body.action || 'syncAll';
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'setup') {
      return jsonResponse(setupDatabase());
    }

    if (action === 'syncAll' && body.data) {
      Object.keys(SHEET_SCHEMAS).forEach(function(sheetName) {
        if (Array.isArray(body.data[sheetName])) {
          replaceSheetRows(ss, sheetName, body.data[sheetName]);
        }
      });
      return jsonResponse({
        ok: true,
        message: 'Seluruh tabel berhasil disinkronkan ke Google Sheets.',
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        syncedAt: new Date().toISOString()
      });
    }

    return jsonResponse({ ok: false, error: 'Payload tidak valid untuk action: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}
