import type { Timestamp } from 'firebase/firestore';
import type {
  Asset,
  AssetCondition,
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

export function conditionTextClass(condition: AssetCondition): string {
  switch (condition) {
    case 'Baik':
      return 'text-emerald-700';
    case 'Perlu Servis':
      return 'text-amber-700';
    case 'Rusak Ringan':
      return 'text-orange-700';
    case 'Rusak Berat':
      return 'text-red-700';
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
    return raw;
  }
}

export function exportAssetsToCsv(assets: Asset[], depots: Depot[]): void {
  const depotMap = new Map(depots.map((d) => [d.id, d.name]));
  const headers = [
    'Kode Aset',
    'Nama Aset',
    'Kategori',
    'Merek/Model',
    'SN/Plat Nomor',
    'Depo',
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
  link.download = `inventaris-8-depo-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
