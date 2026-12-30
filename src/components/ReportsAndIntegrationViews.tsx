import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { ASSET_CATEGORIES, type Asset, type Depot, type UserProfile, type UserRole } from '../types';
import {
  calculateBookValue,
  type AppSettings,
  type AssetMetaExtra,
  type QRLabelFields,
} from '../types/extended';
import {
  exportFullExcelWorkbook,
  exportSingleSheetExcel,
  type FullExportBundle,
} from '../lib/excelExport';
import {
  downloadTextFile,
  GAS_WEBAPP_FILES,
  pushToGoogleSheets,
  testGasConnection,
  type GasSyncPayload,
} from '../lib/gasTemplate';
import { formatRupiah } from '../lib/format';
import { PWAInstallButton } from './PWAInstallButton';

/* ==================== 1. LAPORAN EXCEL MULTI-SHEET ==================== */
export function ReportsView({ bundle }: { bundle: FullExportBundle }) {
  const recaps = useMemo(() => {
    return ASSET_CATEGORIES.map((cat) => {
      const items = bundle.assets.filter((a) => a.category === cat);
      const purchase = items.reduce((s, a) => s + a.purchaseValue, 0);
      const book = items.reduce((s, a) => {
        const meta = bundle.assetMeta[a.id];
        return (
          s +
          calculateBookValue(
            a.purchaseValue,
            a.purchaseDate,
            meta?.usefulLifeYears ?? bundle.defaultUsefulLifeYears,
            meta?.salvageValue ?? 0,
          ).bookValue
        );
      }, 0);
      return { category: cat, count: items.length, units: items.reduce((s, a) => s + a.quantity, 0), purchase, book };
    });
  }, [bundle]);

  const totals = recaps.reduce(
    (acc, r) => ({
      count: acc.count + r.count,
      units: acc.units + r.units,
      purchase: acc.purchase + r.purchase,
      book: acc.book + r.book,
    }),
    { count: 0, units: 0, purchase: 0, book: 0 },
  );

  const cards = [
    {
      title: 'Daftar aset lengkap',
      desc: 'Seluruh aset 8 depo, kondisi, lokasi, penanggung jawab, dan nilai buku.',
      action: () =>
        exportSingleSheetExcel(
          'Daftar Aset',
          'Daftar-Aset',
          bundle.assets.map((a) => ({
            Kode: a.assetCode,
            Nama: a.name,
            Kategori: a.category,
            Depo: bundle.depots.find((d) => d.id === a.depotId)?.name || a.depotId,
            Jumlah: a.quantity,
            Kondisi: a.condition,
            Status: a.status,
            'Harga Perolehan': a.purchaseValue,
          })),
        ),
    },
    {
      title: 'Nilai & penyusutan',
      desc: 'Harga perolehan, umur ekonomis, akumulasi penyusutan, dan nilai buku.',
      action: () =>
        exportSingleSheetExcel(
          'Penyusutan',
          'Nilai-Penyusutan',
          bundle.assets.map((a) => {
            const meta = bundle.assetMeta[a.id];
            const dep = calculateBookValue(a.purchaseValue, a.purchaseDate, meta?.usefulLifeYears ?? bundle.defaultUsefulLifeYears, meta?.salvageValue ?? 0);
            return {
              Kode: a.assetCode,
              Nama: a.name,
              'Tgl Beli': a.purchaseDate,
              'Harga Beli': a.purchaseValue,
              'Akumulasi Susut': dep.accumulatedDepreciation,
              'Nilai Buku': dep.bookValue,
            };
          }),
        ),
    },
    {
      title: 'Riwayat mutasi 8 depo',
      desc: 'Seluruh pengajuan permintaan & transfer stok antar depo beserta surat jalan.',
      action: () =>
        exportSingleSheetExcel(
          'Mutasi 8 Depo',
          'Mutasi-8-Depo',
          bundle.transfers.map((t) => ({
            Kode: t.transferCode,
            Aset: t.assetName,
            Jumlah: `${t.quantity} ${t.unit}`,
            Asal: bundle.depots.find((d) => d.id === t.fromDepotId)?.name || t.fromDepotId,
            Tujuan: bundle.depots.find((d) => d.id === t.toDepotId)?.name || t.toDepotId,
            Status: t.status,
            'Surat Jalan': t.shippingRef,
          })),
        ),
    },
    {
      title: 'Riwayat perawatan & biaya',
      desc: 'Jadwal cuci AC, servis kendaraan, perbaikan, vendor, dan estimasi biaya.',
      action: () =>
        exportSingleSheetExcel(
          'Perawatan',
          'Perawatan-Aset',
          bundle.maintenanceLogs.map((m) => ({
            Kode: m.assetCode,
            Aset: m.assetName,
            Jenis: m.serviceType,
            Tanggal: m.scheduledDate,
            Vendor: m.vendor,
            Biaya: m.estimatedCost,
            Status: m.status,
          })),
        ),
    },
    {
      title: 'Riwayat peminjaman',
      desc: 'Log check-out, jatuh tempo, pengembalian, dan kondisi aset.',
      action: () =>
        exportSingleSheetExcel(
          'Peminjaman',
          'Riwayat-Peminjaman',
          bundle.loans.map((l) => ({
            Kode: l.assetCode,
            Aset: l.assetName,
            Peminjam: l.borrowerName,
            Pinjam: l.borrowDate,
            'Jatuh Tempo': l.dueDate,
            Status: l.status,
          })),
        ),
    },
    {
      title: 'Laporan opname aset',
      desc: 'Rekap hasil pemeriksaan fisik aset yang ditemukan dan hilang.',
      action: () =>
        exportSingleSheetExcel(
          'Opname',
          'Laporan-Opname',
          bundle.opnames.map((o) => ({
            Tanggal: o.sessionDate,
            Petugas: o.auditorName,
            Dicek: o.totalChecked,
            Ada: o.foundCount,
            Hilang: o.missingCount,
          })),
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="bg-[#0E4D57] text-white rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">Laporan lengkap dalam satu file Excel (.xlsx)</h2>
          <p className="text-xs text-teal-100/85 mt-1 max-w-xl leading-relaxed">
            Berisi 11 sheet siap diimpor langsung ke Google Sheets atau Microsoft Excel: Ringkasan, 8 Depo, Daftar Aset, Penyusutan, Mutasi, Peminjaman, Perawatan, Opname, Kerusakan, Kehilangan, dan Penghapusan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportFullExcelWorkbook(bundle)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-950 bg-[#F59E0B] hover:bg-amber-400 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Unduh laporan lengkap
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => (
          <div key={c.title} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{c.title}</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">{c.desc}</p>
            </div>
            <button
              type="button"
              onClick={c.action}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#0E4D57] hover:underline cursor-pointer w-fit"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Unduh Excel
            </button>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Rekapitulasi aset aktif per kategori</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <th className="py-2.5 px-5">Kategori</th>
                <th className="py-2.5 px-5 text-right">Entri</th>
                <th className="py-2.5 px-5 text-right">Total Unit</th>
                <th className="py-2.5 px-5 text-right">Nilai Perolehan</th>
                <th className="py-2.5 px-5 text-right">Nilai Buku</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {recaps.map((r) => (
                <tr key={r.category}>
                  <td className="py-3 px-5 font-medium text-slate-900">{r.category}</td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums">{r.count}</td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums">{r.units}</td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums">{formatRupiah(r.purchase)}</td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-slate-900">{formatRupiah(r.book)}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-semibold text-slate-900">
                <td className="py-3 px-5">Total</td>
                <td className="py-3 px-5 text-right font-mono tabular-nums">{totals.count}</td>
                <td className="py-3 px-5 text-right font-mono tabular-nums">{totals.units}</td>
                <td className="py-3 px-5 text-right font-mono tabular-nums">{formatRupiah(totals.purchase)}</td>
                <td className="py-3 px-5 text-right font-mono tabular-nums">{formatRupiah(totals.book)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ==================== 2. GOOGLE SHEETS & GAS BACKEND ==================== */
export function GasIntegrationView({
  settings,
  onSaveSettings,
  syncPayload,
  onToast,
}: {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  syncPayload: GasSyncPayload;
  onToast: (kind: 'ok' | 'err', msg: string) => void;
}) {
  const [url, setUrl] = useState(settings.gasWebAppUrl);
  const [testing, setTesting] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [activeFileId, setActiveFileId] = useState<string>(GAS_WEBAPP_FILES[0].id);

  const activeFile = GAS_WEBAPP_FILES.find((f) => f.id === activeFileId) || GAS_WEBAPP_FILES[0];

  async function handleTest() {
    setTesting(true);
    setStatusMsg('');
    try {
      const res = await testGasConnection(url);
      if (res.ok) {
        onSaveSettings({
          ...settings,
          gasWebAppUrl: url.trim(),
          spreadsheetUrl: res.spreadsheetUrl || settings.spreadsheetUrl,
        });
        setStatusMsg(`Terhubung ke Spreadsheet "${res.spreadsheetName}" (${res.sheets?.length || 0} tab).`);
        onToast('ok', 'Koneksi Google Sheets GAS berhasil!');
      } else {
        setStatusMsg(res.error || 'Gagal terhubung.');
        onToast('err', res.error || 'Gagal terhubung ke GAS.');
      }
    } catch {
      setStatusMsg('Tidak dapat menghubungi URL GAS. Pastikan deployment di-set "Who has access: Anyone".');
      onToast('err', 'Koneksi GAS gagal.');
    } finally {
      setTesting(false);
    }
  }

  async function handlePush() {
    setPushing(true);
    try {
      const res = await pushToGoogleSheets(url, syncPayload);
      if (res.ok) {
        const now = new Date().toLocaleString('id-ID');
        onSaveSettings({
          ...settings,
          gasWebAppUrl: url.trim(),
          spreadsheetUrl: res.spreadsheetUrl || settings.spreadsheetUrl,
          lastSyncedAt: now,
        });
        setStatusMsg(`Sinkronisasi sukses pada ${now} — seluruh 11 tab spreadsheet diperbarui.`);
        onToast('ok', 'Data berhasil dikirim ke Google Sheets!');
      } else {
        onToast('err', res.error || 'Sinkronisasi gagal.');
      }
    } catch {
      onToast('err', 'Gagal mengirim data. Cek URL Web App dan izin deployment GAS.');
    } finally {
      setPushing(false);
    }
  }

  async function copyCode() {
    await navigator.clipboard.writeText(activeFile.code);
    setCopied(true);
    onToast('ok', `Kode ${activeFile.fileName} disalin ke clipboard.`);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Hubungkan Database Google Sheets (GAS)</h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed max-w-2xl">
              Tempel URL deployment Web App Google Apps Script Anda untuk menyinkronkan seluruh 11 tabel database (Depo, Aset, Peminjaman, Perawatan, Mutasi, Opname, Kerusakan, Kehilangan, Penghapusan, Aktivitas, Pengaturan) langsung ke Google Sheets.
            </p>
          </div>
          {settings.spreadsheetUrl && (
            <a
              href={settings.spreadsheetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0E4D57] bg-[#E6F0F2] rounded-lg hover:bg-[#d7e7ea] whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Buka Google Sheets
            </a>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-[#0E4D57]/25"
          />
          <button
            type="button"
            disabled={testing || !url.trim()}
            onClick={handleTest}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
            Tes koneksi
          </button>
          <button
            type="button"
            disabled={pushing || !url.trim()}
            onClick={handlePush}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            {pushing ? 'Menyinkronkan...' : 'Dorong ke Spreadsheet'}
          </button>
        </div>

        {(statusMsg || settings.lastSyncedAt) && (
          <p className="text-xs text-slate-600 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            {statusMsg || `Terakhir disinkronkan: ${settings.lastSyncedAt}`}
          </p>
        )}
      </div>

      {/* 5-file GAS Web App Bundle viewer */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              5 File Google Apps Script (Siap Copy-Paste)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Buat 5 file di editor Apps Script dengan nama persis seperti tab di bawah (tanpa ekstensi).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Tersalin' : `Salin ${activeFile.fileName}`}
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(activeFile.fileName, activeFile.code)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh {activeFile.fileName}
            </button>
          </div>
        </div>

        {/* 5 file tabs */}
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-1.5">
          {GAS_WEBAPP_FILES.map((f) => {
            const selected = f.id === activeFile.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setActiveFileId(f.id);
                  setCopied(false);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                  selected
                    ? 'bg-[#0E4D57] text-white border-[#0E4D57]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span className="font-mono">{f.fileName}</span>
              </button>
            );
          })}
        </div>

        <div className="px-5 py-2.5 bg-[#E6F0F2]/60 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-800">
            <strong>{activeFile.title}</strong> — {activeFile.description}
          </span>
          <span className="font-mono text-[11px] text-[#0E4D57]">
            Buat {activeFile.gasType}: <strong>{activeFile.gasName}</strong>
          </span>
        </div>

        <pre className="p-4 bg-slate-950 text-slate-200 text-xs font-mono overflow-x-auto max-h-[420px] leading-relaxed">
          {activeFile.code}
        </pre>
      </div>
    </div>
  );
}

/* ==================== 3. PETUNJUK PENGGUNAAN ==================== */
export function GuideView() {
  const steps = [
    {
      num: '01',
      title: 'Siapkan Database Google Sheets & GAS (Backend)',
      body: 'Buat Google Sheets kosong baru di sheets.new → klik menu Ekstensi → Apps Script → hapus kode bawaan → tempel seluruh kode Code.gs dari menu "Sheets & GAS" → Simpan. Jalankan fungsi setupDatabase() sekali untuk membuat otomatis 11 tab berwarna (Depo, Aset, Peminjaman, Perawatan, Mutasi, Opname, Kerusakan, Kehilangan, Penghapusan, Aktivitas, Pengaturan).',
    },
    {
      num: '02',
      title: 'Deploy Google Apps Script sebagai Web App',
      body: 'Di editor Apps Script, klik Deploy → Deployment baru → pilih jenis "Aplikasi web". Atur "Jalankan sebagai: Saya" dan "Yang memiliki akses: Siapa saja (Anyone)". Salin URL yang berakhiran /exec, lalu tempel di menu "Sheets & GAS" di aplikasi ini dan klik Tes koneksi.',
    },
    {
      num: '03',
      title: 'Pasang sebagai Aplikasi PWA di HP / Desktop',
      body: 'Aplikasi mendukung mode PWA (offline cache + layar penuh). Di Android/Chrome Desktop klik tombol "Pasang Aplikasi". Di iPhone/iPad (Safari) ketuk ikon Bagikan lalu pilih "Tambahkan ke Layar Utama".',
    },
    {
      num: '04',
      title: 'Kelola 8 Depo & Transfer Stok Antar Depo',
      body: 'Gunakan menu "Master 8 depo" untuk mengelola kapasitas dan penanggung jawab tiap lokasi. Untuk memindahkan AC, kendaraan, atau stok elektronik antar depo, gunakan menu "Mutasi & transfer" (alur: Menunggu Persetujuan → Disetujui → Dalam Pengiriman + Surat Jalan → Diterima, stok berpindah otomatis).',
    },
    {
      num: '05',
      title: 'Peminjaman, Opname Fisik & Label QR',
      body: 'Menu "Peminjaman" melacak siapa peminjam dan jatuh tempo pengembalian. Menu "Opname aset" memverifikasi fisik aset per depo—aset yang ditandai "Tidak ada" otomatis dibuatkan laporan Kehilangan. Atur kolom pada stiker QR di menu "Pengaturan" lalu cetak label massal dari halaman Data aset.',
    },
    {
      num: '06',
      title: 'Perawatan, Penyusutan & Laporan Excel',
      body: 'Setiap aset otomatis menghitung Nilai Buku dengan metode garis lurus (berdasarkan harga perolehan, tanggal beli, umur ekonomis, dan nilai sisa). Unduh file Excel 11 sheet lengkap dari menu "Laporan Excel" kapan saja.',
    },
  ];

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Panduan Penggunaan & Setup DepoAset</h2>
          <p className="text-xs text-slate-500 mt-1">Ikuti 6 langkah singkat berikut untuk operasional penuh di 8 depo.</p>
        </div>
        <PWAInstallButton />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {steps.map((s) => (
          <div key={s.num} className="p-6 flex gap-4">
            <span className="text-sm font-mono font-semibold text-[#0E4D57] shrink-0 pt-0.5">
              {s.num}
            </span>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{s.title}</h3>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">{s.body}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==================== 4. PENGATURAN (QR, PENYUSUTAN, TIM) ==================== */
export function SettingsView({
  settings,
  onSaveSettings,
  profile,
  users,
  depots,
  onUpdateAccess,
}: {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  profile: UserProfile;
  users: UserProfile[];
  depots: Depot[];
  onUpdateAccess: (userId: string, role: UserRole, assignedDepotId: string, displayName: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const isAdmin = profile.role === 'admin';

  const qrToggleList: { key: keyof QRLabelFields; label: string }[] = [
    { key: 'category', label: 'Kategori' },
    { key: 'location', label: 'Depo & Ruangan' },
    { key: 'brand', label: 'Merek' },
    { key: 'model', label: 'Model' },
    { key: 'serial', label: 'Nomor seri / Plat' },
    { key: 'price', label: 'Harga perolehan' },
    { key: 'condition', label: 'Kondisi' },
    { key: 'pic', label: 'Penanggung jawab' },
    { key: 'purchaseDate', label: 'Tanggal perolehan' },
    { key: 'warrantyUntil', label: 'Garansi sampai' },
  ];

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Organisasi & default penyusutan */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Pengaturan Umum & Penyusutan</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama organisasi</label>
            <input
              type="text"
              value={draft.orgName}
              onChange={(e) => setDraft({ ...draft, orgName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Awalan kode aset bawaan</label>
            <input
              type="text"
              value={draft.assetCodePrefix}
              onChange={(e) => setDraft({ ...draft, assetCodePrefix: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Umur ekonomis bawaan (tahun)</label>
            <input
              type="number"
              min={1}
              max={50}
              value={draft.defaultUsefulLifeYears}
              onChange={(e) => setDraft({ ...draft, defaultUsefulLifeYears: Math.max(1, Number(e.target.value)) })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Pengingat perawatan (hari sebelumnya)</label>
            <input
              type="number"
              min={1}
              max={90}
              value={draft.maintenanceReminderDays}
              onChange={(e) => setDraft({ ...draft, maintenanceReminderDays: Math.max(1, Number(e.target.value)) })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Label QR customization (matches reference video) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-8 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Label QR aset</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Kode aset, nama, dan QR code selalu tercetak. Centang informasi tambahan yang ingin ditampilkan di stiker.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {qrToggleList.map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2 text-xs text-slate-700 border border-slate-200 rounded-lg px-3 py-2 cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={draft.qrFields[item.key]}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        qrFields: { ...draft.qrFields, [item.key]: e.target.checked },
                      })
                    }
                    className="rounded border-slate-300 text-[#0E4D57]"
                  />
                  {item.label}
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onSaveSettings(draft)}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg cursor-pointer"
            >
              Simpan pengaturan
            </button>
          </div>

          {/* Live label preview */}
          <div className="md:col-span-4 border border-dashed border-slate-300 rounded-xl p-4 flex flex-col items-center text-center bg-slate-50/50">
            <p className="text-[10px] font-medium text-slate-400 mb-2">Pratinjau Label</p>
            <div className="bg-white border border-slate-300 rounded-lg p-3 w-full max-w-[190px] flex flex-col items-center">
              <QRCodeSVG value="DEPOASET|AST-AC-001" size={76} level="M" />
              <p className="text-xs font-mono font-semibold text-slate-900 mt-2">AST-AC-001</p>
              <p className="text-[11px] font-medium text-slate-800">AC Split Daikin 2 PK</p>
              {draft.qrFields.category && <p className="text-[10px] text-slate-500">AC</p>}
              {draft.qrFields.location && <p className="text-[10px] text-slate-500">Depo Jakarta · Lt. 2</p>}
              {draft.qrFields.serial && <p className="text-[10px] font-mono text-slate-500">DKN-24-88211</p>}
              {draft.qrFields.price && <p className="text-[10px] font-mono text-slate-600">Rp 9.600.000</p>}
              {draft.qrFields.condition && <p className="text-[10px] text-emerald-700 font-medium">Kondisi: Baik</p>}
            </div>
          </div>
        </div>
      </div>

      {/* Team RBAC access (Admin) */}
      {isAdmin && users.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Pengguna & hak akses 8 depo</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-5">Pengguna</th>
                  <th className="py-2.5 px-5">Peran</th>
                  <th className="py-2.5 px-5">Depo Tugas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-5 font-medium text-slate-900">
                      {u.displayName} {u.id === profile.id && <span className="text-slate-400">(Anda)</span>}
                    </td>
                    <td className="py-3 px-5">
                      <select
                        disabled={u.id === profile.id}
                        value={u.role}
                        onChange={(e) => void onUpdateAccess(u.id, e.target.value as UserRole, u.assignedDepotId, u.displayName)}
                        className="border border-slate-200 rounded-md px-2 py-1 bg-white disabled:bg-slate-50"
                      >
                        <option value="admin">Admin Pusat</option>
                        <option value="depot_manager">Manajer Depo</option>
                        <option value="viewer">Peninjau</option>
                      </select>
                    </td>
                    <td className="py-3 px-5">
                      <select
                        value={u.assignedDepotId}
                        onChange={(e) => void onUpdateAccess(u.id, u.role, e.target.value, u.displayName)}
                        className="border border-slate-200 rounded-md px-2 py-1 bg-white"
                      >
                        {depots.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
