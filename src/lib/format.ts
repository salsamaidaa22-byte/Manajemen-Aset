import type { Timestamp } from 'firebase/firestore';
import type {
  Asset,
  AssetAction,
  AssetStatus,
  Depot,
  MaintenanceStatus,
  TransferStatus,
} from '../types';

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value || 0);
}

export function formatCompactRupiah(value: number): string {
  if (value >= 1_000_000_000) {
    return `Rp ${(value / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (value >= 1_000_000) {
    return `Rp ${(value / 1_000_000).toFixed(0)} Jt`;
  }
  return formatRupiah(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('id-ID').format(value || 0);
}

export function formatDateID(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function formatTimestampID(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts.toDate());
}

export function isDateUpcomingOrOverdue(dateStr: string, withinDays = 30): 'overdue' | 'soon' | 'ok' | 'none' {
  if (!dateStr) return 'none';
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  if (Number.isNaN(target)) return 'none';
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.ceil((target - today) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'overdue';
  if (diffDays <= withinDays) return 'soon';
  return 'ok';
}

export function conditionTextClass(condition: string): string {
  switch (condition) {
    case 'Baik-Digunakan':
    case 'Baik':
      return 'text-emerald-700';
    case 'Baik - Jarang digunakan':
      return 'text-sky-700';
    case 'Rusak-Perbaiki':
    case 'Perlu Servis':
    case 'Rusak Ringan':
      return 'text-amber-700';
    case 'Tidak Layak':
    case 'Rusak Berat':
      return 'text-red-700';
    default:
      return 'text-slate-600';
  }
}

export function actionSelectClass(action: AssetAction | string): string {
  switch (action) {
    case 'Perbaiki':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'Jual':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'Scraping':
      return 'border-red-200 bg-red-50 text-red-800';
    case 'Mutasi':
      return 'border-[#3730A3]/30 bg-[#E0E7FF] text-[#3730A3]';
    default:
      return 'border-slate-200 bg-white text-slate-600';
  }
}

export function statusTextClass(status: AssetStatus): string {
  switch (status) {
    case 'Aktif':
      return 'text-emerald-700';
    case 'Dalam Transfer':
      return 'text-[#0F4C81]';
    case 'Perbaikan':
      return 'text-amber-700';
    case 'Nonaktif':
      return 'text-slate-500';
  }
}

export function transferStatusTextClass(status: TransferStatus): string {
  switch (status) {
    case 'Menunggu Persetujuan':
      return 'text-amber-700';
    case 'Disetujui':
      return 'text-sky-700';
    case 'Dalam Pengiriman':
      return 'text-[#0F4C81]';
    case 'Diterima':
      return 'text-emerald-700';
    case 'Ditolak':
      return 'text-red-700';
  }
}

export function maintenanceStatusTextClass(status: MaintenanceStatus): string {
  switch (status) {
    case 'Terjadwal':
      return 'text-slate-700';
    case 'Proses':
      return 'text-amber-700';
    case 'Selesai':
      return 'text-emerald-700';
  }
}

export function sanitizeId(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64);
}

export function sanitizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 32);
}

export function generateCode(prefix: string): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  const stamp = new Date().getFullYear().toString().slice(-2);
  return `${prefix}-${stamp}${num}`;
}

export function parseFriendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    const msg = parsed.error || raw;
    if (msg.includes('Missing or insufficient permissions')) {
      return 'Akses ditolak oleh aturan keamanan Firestore. Pastikan peran akun Anda memiliki izin untuk tindakan ini.';
    }
    if (msg.includes('Quota exceeded')) {
      return 'Kuota harian Firestore tercapai. Silakan coba lagi besok.';
    }
    return msg;
  } catch {
    if (raw.includes('Missing or insufficient permissions')) {
      return 'Akses ditolak oleh aturan keamanan Firestore. Pastikan peran akun Anda memiliki izin untuk tindakan ini.';
    }
    if (raw.includes('popup-closed-by-user')) {
      return 'Jendela masuk Google ditutup sebelum selesai.';
    }
    if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
      return 'Email atau password tidak sesuai. Periksa kembali atau pilih Create Account jika belum punya akun.';
    }
    if (raw.includes('auth/email-already-in-use')) {
      return 'Email ini sudah terdaftar. Silakan masuk melalui tab Masuk.';
    }
    if (raw.includes('auth/weak-password')) {
      return 'Password terlalu lemah. Gunakan minimal 6 karakter.';
    }
    if (raw.includes('auth/invalid-email')) {
      return 'Format alamat email tidak valid.';
    }
    if (raw.includes('auth/too-many-requests')) {
      return 'Terlalu banyak percobaan gagal. Mohon tunggu sebentar lalu coba lagi.';
    }
    if (raw.includes('auth/operation-not-allowed')) {
      return 'Login Email/Password belum diaktifkan di Firebase Authentication. Aktifkan provider Email/Password di konsol Firebase atau gunakan Masuk dengan Google.';
    }
    if (raw.includes('auth/network-request-failed')) {
      return 'Koneksi jaringan terputus. Periksa internet Anda lalu coba lagi.';
    }
    return raw;
  }
}

export function extractPicFromNotes(notes?: string): string {
  if (!notes) return '';
  const match = notes.match(/(?:^|\|\s*)PIC:\s*([^|]+)/i);
  return match ? match[1].trim() : '';
}

export function buildAssetQrUrl(assetCode: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://ais-pre-loccuzsjyl5nw6w5ymk2qo-945010732688.asia-southeast1.run.app';
  return `${origin}/?qr=${encodeURIComponent(assetCode.trim())}`;
}

export function parseAssetCodeFromQr(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  // URL format: https://.../?qr=30000371
  try {
    if (/^https?:\/\//i.test(trimmed) || trimmed.includes('?qr=') || trimmed.includes('&qr=')) {
      const normalized = trimmed.startsWith('http')
        ? trimmed
        : `https://local.invalid/${trimmed.replace(/^\/+/, '')}`;
      const u = new URL(normalized);
      const qrParam = u.searchParams.get('qr');
      if (qrParam) return qrParam.trim().toUpperCase();
    }
  } catch {
    // Fallback to non-URL parsing below
  }
  // Legacy pipe format: DEPOASET|AST-001|depo-sby|Nama
  if (trimmed.toUpperCase().startsWith('DEPOASET|')) {
    const parts = trimmed.split('|');
    return (parts[1] || '').trim().toUpperCase();
  }
  return trimmed.toUpperCase();
}

export function exportAssetsToCsv(
  assets: Asset[],
  depots: Depot[],
  assetMeta?: Record<string, { picName?: string }>,
): void {
  const depotMap = new Map(depots.map((d) => [d.id, d.name]));
  const headers = [
    'Kode Aset',
    'Nama Aset',
    'Kategori',
    'Merek/Model',
    'SN/Plat Nomor',
    'Depo',
    'PIC',
    'Ruangan/Zona',
    'Jumlah',
    'Satuan',
    'Kondisi',
    'Status',
    'Tanggal Beli',
    'Nilai Perolehan (IDR)',
    'Jadwal Servis Berikutnya',
    'Catatan',
  ];
  const escapeCell = (v: string | number) => {
    const s = String(v ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const rows = assets.map((a) =>
    [
      a.assetCode,
      a.name,
      a.category,
      a.brandModel,
      a.serialOrPlate,
      depotMap.get(a.depotId) || a.depotId,
      assetMeta?.[a.id]?.picName || extractPicFromNotes(a.notes),
      a.roomOrZone,
      a.quantity,
      a.unit,
      a.condition,
      a.status,
      a.purchaseDate,
      a.purchaseValue,
      a.nextServiceDate,
      a.notes,
    ]
      .map(escapeCell)
      .join(','),
  );
  const csv = [headers.map(escapeCell).join(','), ...rows].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `inventaris-depo-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
