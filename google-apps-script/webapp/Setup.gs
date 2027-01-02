/**
 * =========================================================================
 * FILE 1: Setup.gs — Setup Instalasi Database Google Sheets (11 Tab)
 * =========================================================================
 * Cara pakai:
 * 1. Buka Google Sheets baru (https://sheets.new) -> Ekstensi -> Apps Script.
 * 2. Buat file Script baru bernama "Setup" (tanpa .gs), lalu tempel kode ini.
 * 3. Pilih fungsi "setupDatabase" di toolbar atas -> klik Jalankan (Run).
 *    (Opsional: jalankan "seedSampleData" untuk mengisi contoh DEPO & aset.)
 */

const DB_SCHEMAS = {
  Depo: [
    'id', 'code', 'name', 'region', 'city',
    'managerName', 'address', 'capacityTarget', 'isActive'
  ],
  Aset: [
    'id', 'assetCode', 'name', 'category', 'brandModel', 'serialOrPlate',
    'depotId', 'roomOrZone', 'quantity', 'unit', 'condition', 'status', 'action',
    'purchaseDate', 'purchaseValue', 'usefulLifeYears', 'salvageValue',
    'bookValue', 'picName', 'warrantyUntil', 'nextServiceDate', 'notes', 'photoUrl'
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

/** Menu cepat di Google Sheets saat spreadsheet dibuka */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Inventaris.Aset')
    .addItem('1. Setup Database (11 Tab)', 'setupDatabase')
    .addItem('2. Isi Data Contoh DEPO', 'seedSampleData')
    .addToUi();
}

/** Membuat otomatis 11 tab database beserta header berwarna #0E4D57 */
function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(DB_SCHEMAS).forEach(function (sheetName) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    const headers = DB_SCHEMAS[sheetName];
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setValues([headers]);
    headerRange.setBackground('#0E4D57');
    headerRange.setFontColor('#FFFFFF');
    headerRange.setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, headers.length);
  });

  // Pastikan pengaturan awal tersedia
  const setSheet = ss.getSheetByName('Pengaturan');
  if (setSheet && setSheet.getLastRow() < 2) {
    setSheet.getRange(2, 1, 4, 2).setValues([
      ['orgName', 'Inventaris.Aset (DEPO)'],
      ['assetCodePrefix', 'AST'],
      ['defaultUsefulLifeYears', 5],
      ['qrFields', JSON.stringify({ category: true, location: true, serial: true, condition: true, price: false, pic: false })]
    ]);
  }

  // Hapus Sheet1 / Lembar1 default jika kosong
  const defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }

  return { ok: true, message: 'Database 11 tab Inventaris.Aset berhasil dibuat.' };
}

/** Opsional: Isi data contoh DEPO, 4 aset awal */
function seedSampleData() {
  setupDatabase();
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const depoSheet = ss.getSheetByName('Depo');
  if (depoSheet.getLastRow() < 2) {
    const depots = [
      ['depo-jkt', 'DPO-JKT', 'Depo Jakarta Utara', 'Jabodetabek', 'Jakarta Utara', 'Hendra Wijaya', 'Jl. Yos Sudarso Kav. 48', 120, true],
      ['depo-bdg', 'DPO-BDG', 'Depo Bandung', 'Jawa Barat', 'Bandung', 'Rina Marlina', 'Jl. Soekarno Hatta No. 612', 80, true],
      ['depo-smg', 'DPO-SMG', 'Depo Semarang', 'Jawa Tengah', 'Semarang', 'Budi Santoso', 'Kawasan Industri Terboyo', 75, true],
      ['depo-sby', 'DPO-SBY', 'Depo Surabaya', 'Jawa Timur', 'Surabaya', 'Fajar Nugroho', 'Jl. Margomulyo Indah No. 22', 100, true],
      ['depo-mdn', 'DPO-MDN', 'Depo Medan', 'Sumatera Utara', 'Medan', 'Siti Rahma', 'Jl. Krakatau Ujung No. 140', 70, true],
      ['depo-plb', 'DPO-PLB', 'Depo Palembang', 'Sumatera Selatan', 'Palembang', 'Dedi Kurniawan', 'Jl. Alang-Alang Lebar Km. 11', 60, true],
      ['depo-mks', 'DPO-MKS', 'Depo Makassar', 'Sulawesi Selatan', 'Makassar', 'Arif Pratama', 'Jl. Ir. Sutami No. 35', 65, true],
      ['depo-bpn', 'DPO-BPN', 'Depo Balikpapan', 'Kalimantan Timur', 'Balikpapan', 'Nadia Putri', 'Jl. Mulawarman No. 88', 60, true]
    ];
    depoSheet.getRange(2, 1, depots.length, depots[0].length).setValues(depots);
  }

  const asetSheet = ss.getSheetByName('Aset');
  if (asetSheet.getLastRow() < 2) {
    const assets = [
      ['ast-001', 'AST-AC-001', 'AC Split Inverter 2 PK', 'Peralatan Kantor', 'Daikin FTKC50', 'DKN-24-88211', 'depo-jkt', 'Kantor Lt. 2', 4, 'Unit', 'Baik-Digunakan', 'Aktif', 'None', '2024-03-14', 38400000, 5, 0, 26880000, 'Hendra Wijaya', '2027-03-14', '2027-01-18', 'Cuci rutin 3 bulan', ''],
      ['ast-002', 'AST-KND-002', 'Truk Box Engkel Distribusi', 'Kendaraan Non Leasing > 2R', 'Isuzu NLR 55', 'B 9482 KXA', 'depo-jkt', 'Bay Armada 1', 1, 'Unit', 'Baik-Digunakan', 'Aktif', 'None', '2023-06-20', 365000000, 8, 50000000, 227187500, 'Hendra Wijaya', '2026-06-20', '2027-01-12', 'Pajak tahunan aktif', ''],
      ['ast-003', 'AST-EL-003', 'Laptop Operasional Depo', 'Peralatan IT', 'Lenovo ThinkPad E14', 'PF4X9K2M', 'depo-sby', 'Ruang Admin', 6, 'Unit', 'Baik-Digunakan', 'Aktif', 'None', '2025-01-10', 72000000, 4, 0, 39000000, 'Fajar Nugroho', '2027-01-10', '', 'Stok operasional', ''],
      ['ast-004', 'AST-GD-004', 'Hand Pallet Hydraulic 3 Ton', 'Prasarana dan Instalasi', 'Noblift AC30', 'NBL-24-4490', 'depo-bpn', 'Area Transit', 3, 'Unit', 'Baik - Jarang digunakan', 'Aktif', 'Perbaiki', '2024-06-18', 14400000, 5, 0, 8640000, 'Nadia Putri', '2026-06-18', '2027-01-09', 'Cek roda nilon', '']
    ];
    asetSheet.getRange(2, 1, assets.length, assets[0].length).setValues(assets);
  }

  return { ok: true, message: 'Data contoh DEPO & 4 aset berhasil dimuat.' };
}
