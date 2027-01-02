import { useState } from 'react';
import * as XLSX from 'xlsx';
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';
import {
  ASSET_CATEGORIES,
  ASSET_CONDITIONS,
  type AssetCategory,
  type AssetCondition,
  type Depot,
} from '../types';
import { SEED_DEPOTS } from '../lib/seedData';
import type { ImportAssetRow } from '../services/firestoreService';
import { formatNumber, formatRupiah, sanitizeCode, sanitizeId } from '../lib/format';

interface ImportAssetsModalProps {
  open: boolean;
  depots: Depot[];
  onClose: () => void;
  onImport: (rows: ImportAssetRow[]) => Promise<void>;
}

function normalizeHeader(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findColumn(obj: Record<string, unknown>, aliases: string[]): unknown {
  const keys = Object.keys(obj);
  for (const alias of aliases) {
    const normAlias = normalizeHeader(alias);
    const exact = keys.find((k) => normalizeHeader(k) === normAlias);
    if (exact && obj[exact] !== undefined && obj[exact] !== null && String(obj[exact]).trim() !== '') {
      return obj[exact];
    }
  }
  for (const alias of aliases) {
    const normAlias = normalizeHeader(alias);
    const partial = keys.find((k) => normalizeHeader(k).includes(normAlias));
    if (partial && obj[partial] !== undefined && obj[partial] !== null && String(obj[partial]).trim() !== '') {
      return obj[partial];
    }
  }
  return '';
}

function mapCategory(raw: string): AssetCategory {
  const v = raw.trim().toLowerCase();
  if (!v) return 'Peralatan Kantor';
  const exact = ASSET_CATEGORIES.find((c) => c.toLowerCase() === v);
  if (exact) return exact;
  if (v.includes('auc')) return 'AUC';
  if (v.includes('lva') && v.includes('eoy')) return 'LVA Eoy';
  if (v.includes('lva')) return 'LVA';
  if (v.includes('leasing') && !v.includes('non')) return 'Kendaraan Leasing';
  if ((v.includes('r2') || v.includes('2r') || v.includes('motor')) && v.includes('non')) return 'Kendaraan Non Leasing R2';
  if (v.includes('non leasing') && (v.includes('>') || v.includes('4r') || v.includes('mobil') || v.includes('truk'))) {
    return 'Kendaraan Non Leasing > 2R';
  }
  if (v.includes('kendaraan') || v.includes('mobil') || v.includes('truk') || v.includes('armada')) {
    return 'Kendaraan Non Leasing > 2R';
  }
  if (v.includes('motor') || v.includes('r2')) return 'Kendaraan Non Leasing R2';
  if (v.includes('it') || v.includes('komputer') || v.includes('laptop') || v.includes('printer') || v.includes('elektronik')) {
    return 'Peralatan IT';
  }
  if (v.includes('prasarana') || v.includes('instalasi') || v.includes('gudang') || v.includes('genset') || v.includes('forklift')) {
    return 'Prasarana dan Instalasi';
  }
  if (v.includes('tanah') || v.includes('land')) return 'Tanah';
  return 'Peralatan Kantor';
}

function mapCondition(raw: string): AssetCondition {
  const v = raw.trim().toLowerCase();
  if (!v) return 'Baik-Digunakan';
  const exact = ASSET_CONDITIONS.find((c) => c.toLowerCase() === v);
  if (exact) return exact;
  if (v.includes('tidak layak') || v.includes('rusak berat') || v.includes('scrap') || v.includes('afkir')) {
    return 'Tidak Layak';
  }
  if (v.includes('rusak') || v.includes('perbaiki') || v.includes('servis')) {
    return 'Rusak-Perbaiki';
  }
  if (v.includes('jarang')) return 'Baik - Jarang digunakan';
  return 'Baik-Digunakan';
}

function resolveDepot(raw: string, depots: Depot[]): { id: string; name: string } {
  const clean = raw.trim();
  const norm = clean.toLowerCase();
  if (!clean) {
    const first = SEED_DEPOTS[0] || depots[0];
    return { id: first.id, name: first.name };
  }

  // Always prefer canonical uppercase SEED_DEPOTS first (avoids duplicate Title Case depots)
  const seed = SEED_DEPOTS.find(
    (d) =>
      d.id.toLowerCase() === norm ||
      d.code.toLowerCase() === norm ||
      d.name.toLowerCase() === norm ||
      d.city.toLowerCase() === norm ||
      norm.includes(d.name.toLowerCase()) ||
      norm.includes(d.city.toLowerCase()),
  );
  if (seed) return { id: seed.id, name: seed.name };

  // Match existing custom depots
  const existing = depots.find(
    (d) =>
      d.id.toLowerCase() === norm ||
      d.code.toLowerCase() === norm ||
      d.name.toLowerCase() === norm ||
      d.city.toLowerCase() === norm ||
      norm.includes(d.city.toLowerCase()),
  );
  if (existing) return { id: existing.id, name: existing.name.toUpperCase() };

  // Fallback generated ID
  const slug = sanitizeId(clean.toLowerCase().replace(/\s+/g, '-')).slice(0, 32) || 'depo-baru';
  return { id: slug.startsWith('depo-') ? slug : `depo-${slug}`, name: clean.toUpperCase() };
}

function parseExcelDate(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    const utc = (val - 25569) * 86400 * 1000;
    const d = new Date(utc);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return '';
}

function parseNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val || '')
    .replace(/[^0-9,.-]/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

export function ImportAssetsModal({
  open,
  depots,
  onClose,
  onImport,
}: ImportAssetsModalProps) {
  const [fileName, setFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<ImportAssetRow[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [importing, setImporting] = useState(false);

  if (!open) return null;

  function reset() {
    setFileName('');
    setParsedRows([]);
    setErrorMsg('');
  }

  function handleFile(file: File | undefined) {
    if (!file) return;
    reset();
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        if (!data) throw new Error('File tidak dapat dibaca.');
        const wb = XLSX.read(data, { type: 'array' });
        const sheetName = wb.SheetNames[0];
        if (!sheetName) throw new Error('Spreadsheet tidak memiliki sheet.');
        const ws = wb.Sheets[sheetName];
        const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

        if (json.length === 0) {
          setErrorMsg('File kosong atau tidak memiliki baris data.');
          return;
        }

        const headersNorm = Object.keys(json[0]).map(normalizeHeader);
        const looksLikePivot =
          (headersNorm.some((h) => h.includes('rowlabels')) &&
            headersNorm.some((h) => h.includes('countof'))) ||
          headersNorm.some((h) => h.includes('typeprint'));

        if (looksLikePivot) {
          setErrorMsg(
            'File ini terdeteksi sebagai ringkasan PivotTable (hanya jumlah aset per depo, tanpa nomor/nama/jenis aset). Silakan ekspor sheet data detailnya (yang berisi baris per aset), lalu unggah kembali di sini.',
          );
          return;
        }

        const rows: ImportAssetRow[] = [];
        for (let idx = 0; idx < json.length; idx += 1) {
          const r = json[idx];
          const rawCode = String(
            findColumn(r, [
              'assetcode',
              'nomoraset',
              'nomeraset',
              'noaset',
              'kodeaset',
              'assetno',
              'assetnumber',
              'assetid',
              'kode',
              'asset',
            ]),
          ).trim();
          const rawName = String(
            findColumn(r, [
              'name',
              'namaaset',
              'namabarang',
              'deskripsi',
              'description',
              'uraian',
              'keteranganaset',
              'item',
            ]),
          ).trim();
          const rawDepot = String(
            findColumn(r, ['depo', 'depot', 'lokasi', 'cabang', 'location', 'branch', 'plant']),
          ).trim();

          if (!rawCode && !rawName) continue;
          if (/^grand\s*total$/i.test(rawName) || /^grand\s*total$/i.test(rawDepot)) continue;

          const depot = resolveDepot(rawDepot, depots);
          const rawCat = String(
            findColumn(r, ['kategori', 'category', 'jenisaset', 'jenis', 'class', 'assetclass', 'tipe', 'type']),
          ).trim();
          const rawCond = String(
            findColumn(r, ['kondisi', 'condition', 'statusfisik', 'keadaan']),
          ).trim();
          const rawBrand = String(
            findColumn(r, ['brandmodel', 'merek', 'merk', 'brand', 'model', 'spesifikasi']),
          ).trim();
          const rawSerial = String(
            findColumn(r, ['serialorplate', 'serial', 'noseri', 'sn', 'plat', 'nopol', 'polisi', 'platnomor']),
          ).trim();
          const rawRoom = String(
            findColumn(r, ['roomorzone', 'ruangan', 'zona', 'area', 'room', 'sublokasi']),
          ).trim();
          const rawQty = parseNumber(findColumn(r, ['quantity', 'qty', 'jumlah', 'unitqty']));
          const rawUnit = String(findColumn(r, ['unit', 'satuan', 'uom'])).trim() || 'Unit';
          const rawPurchaseDate = parseExcelDate(
            findColumn(r, ['purchasedate', 'tanggalbeli', 'tglbeli', 'tanggalperolehan', 'tglperolehan', 'acquistiondate', 'acquisitiondate']),
          );
          const rawValue = parseNumber(
            findColumn(r, ['purchasevalue', 'hargaperolehan', 'harga', 'nilaiperolehan', 'nilai', 'cost', 'price', 'amount']),
          );
          const rawService = parseExcelDate(
            findColumn(r, ['nextservicedate', 'servisberikut', 'jadwalservis']),
          );
          const rawPic = String(
            findColumn(r, ['pic', 'penanggungjawab', 'pj', 'pemegang', 'karyawan']),
          ).trim();
          const rawNotes = String(
            findColumn(r, ['notes', 'catatan', 'keterangan', 'remarks']),
          ).trim();
          const combinedNotes = [
            rawPic && rawPic !== '0' ? `PIC: ${rawPic}` : '',
            rawNotes,
          ]
            .filter(Boolean)
            .join(' | ');

          const safeCode = sanitizeCode(rawCode || `AST-${String(idx + 1).padStart(4, '0')}`).slice(0, 32);

          rows.push({
            assetCode: safeCode.length >= 3 ? safeCode : `AST-${safeCode || idx + 1}`.slice(0, 32),
            name: (rawName || safeCode).slice(0, 120),
            category: mapCategory(rawCat),
            brandModel: rawBrand.slice(0, 100),
            serialOrPlate: rawSerial.slice(0, 60),
            depotId: depot.id,
            depotName: depot.name,
            roomOrZone: rawRoom.slice(0, 80),
            quantity: Math.max(1, Math.round(rawQty || 1)),
            unit: rawUnit.slice(0, 20),
            condition: mapCondition(rawCond),
            status: 'Aktif',
            purchaseDate: rawPurchaseDate,
            purchaseValue: rawValue,
            nextServiceDate: rawService,
            notes: combinedNotes.slice(0, 500),
          });
        }

        if (rows.length === 0) {
          setErrorMsg(
            'Tidak ditemukan baris aset yang valid. Pastikan baris pertama berisi judul kolom seperti: Nomor Aset, Nama Aset, Depo, Jenis Aset, Kondisi.',
          );
          return;
        }
        setParsedRows(rows);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca file Excel/CSV.');
      }
    };
    reader.readAsArrayBuffer(file);
  }

  async function handleConfirmImport() {
    if (parsedRows.length === 0) return;
    setImporting(true);
    setErrorMsg('');
    try {
      await onImport(parsedRows);
      reset();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengimpor data ke database.');
    } finally {
      setImporting(false);
    }
  }

  const depotSummary = parsedRows.reduce<Record<string, number>>((acc, r) => {
    acc[r.depotName] = (acc[r.depotName] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#3730A3]" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">Import Data Aset (Excel / CSV)</h3>
              <p className="text-xs text-slate-500">
                Unggah file detail `.xlsx`, `.xls`, atau `.csv` untuk langsung masuk ke database.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              reset();
              onClose();
            }}
            className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-[#3730A3] bg-slate-50/70 rounded-xl p-6 text-center cursor-pointer transition-colors">
            <Upload className="w-6 h-6 text-[#3730A3] mb-2" />
            <p className="text-sm font-medium text-slate-800">
              {fileName || 'Klik untuk memilih file Excel / CSV'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Kolom dikenali otomatis: Nomor Aset, Nama Aset, Depo, Jenis Aset/Kategori, Kondisi, Harga, Tgl Beli, Serial/Plat
            </p>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </label>

          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {parsedRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  Siap mengimpor {formatNumber(parsedRows.length)} aset
                </span>
                <span className="font-mono text-[11px] text-emerald-800">
                  {Object.entries(depotSummary)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(' · ')}
                </span>
              </div>

              <div className="rounded-2xl bg-indigo-50/45 border border-indigo-200/40 px-2 pb-1 overflow-x-auto">
                <table className="glossy-bubble-table-compact text-left text-xs">
                  <thead>
                    <tr className="glossy-bubble-head text-[10px] font-semibold uppercase tracking-wide text-indigo-900/75">
                      <th className="py-2.5 px-3">Kode</th>
                      <th className="py-2.5 px-3">Nama Aset</th>
                      <th className="py-2.5 px-3">Depo</th>
                      <th className="py-2.5 px-3">Kategori</th>
                      <th className="py-2.5 px-3">Kondisi</th>
                      <th className="py-2.5 px-3 text-right">Nilai</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedRows.slice(0, 10).map((r, i) => (
                      <tr key={`${r.assetCode}-${i}`} className="glossy-bubble-row">
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#3730A3] whitespace-nowrap">{r.assetCode}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900 max-w-[180px] truncate">{r.name}</td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{r.depotName}</td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{r.category}</td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{r.condition}</td>
                        <td className="py-2.5 px-3 font-mono font-medium text-indigo-950 text-right whitespace-nowrap">
                          {formatRupiah(r.purchaseValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {parsedRows.length > 10 && (
                  <p className="px-3 py-2 text-[11px] text-indigo-900/70">
                    ...dan {formatNumber(parsedRows.length - 10)} baris aset lainnya.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0 bg-slate-50/50">
          <button
            type="button"
            onClick={() => {
              reset();
              onClose();
            }}
            className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={importing || parsedRows.length === 0}
            onClick={() => void handleConfirmImport()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] disabled:opacity-50 rounded-lg cursor-pointer"
          >
            {importing ? 'Mengimpor...' : `Import ${parsedRows.length} Aset`}
          </button>
        </div>
      </div>
    </div>
  );
}
