import { useMemo, useState } from 'react';
import { ArchiveRestore, Clock, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  ASSET_CATEGORIES,
  type ArchivedAsset,
  type Depot,
  type UserProfile,
} from '../types';
import { formatNumber, formatRupiah } from '../lib/format';
import { ARCHIVE_RETENTION_DAYS } from '../services/firestoreService';

interface ArchiveViewProps {
  items: ArchivedAsset[];
  depots: Depot[];
  profile: UserProfile;
  onRestore: (item: ArchivedAsset) => Promise<void>;
  onDeletePermanent: (item: ArchivedAsset) => Promise<void>;
}

function getRemainingInfo(expiresAt?: ArchivedAsset['expiresAt']): {
  label: string;
  dateStr: string;
  urgent: 'critical' | 'soon' | 'normal';
} {
  const now = Date.now();
  const expMs = expiresAt?.toMillis?.();
  if (!expMs) {
    return { label: `${ARCHIVE_RETENTION_DAYS} hari lagi`, dateStr: '—', urgent: 'normal' };
  }
  const diffMs = Math.max(0, expMs - now);
  const daysLeft = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  const dateStr = new Date(expMs).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  if (daysLeft <= 1) {
    return { label: 'Kurang dari 1 hari', dateStr, urgent: 'critical' };
  }
  if (daysLeft <= 3) {
    return { label: `${daysLeft} hari lagi`, dateStr, urgent: 'critical' };
  }
  if (daysLeft <= 7) {
    return { label: `${daysLeft} hari lagi`, dateStr, urgent: 'soon' };
  }
  return { label: `${daysLeft} hari lagi`, dateStr, urgent: 'normal' };
}

function formatDeletedAt(ts?: ArchivedAsset['deletedAt']): string {
  const ms = ts?.toMillis?.();
  if (!ms) return 'Baru saja';
  return new Date(ms).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ArchiveView({
  items,
  depots,
  profile,
  onRestore,
  onDeletePermanent,
}: ArchiveViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [depotFilter, setDepotFilter] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const isAdmin = profile.role === 'admin';
  const depotMap = useMemo(() => new Map(depots.map((d) => [d.id, d])), [depots]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (isAdmin && depotFilter !== 'all' && item.depotId !== depotFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.assetCode.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.deletedByName.toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter, depotFilter, isAdmin]);

  const expiringSoonCount = useMemo(
    () =>
      items.filter((item) => {
        const expMs = item.expiresAt?.toMillis?.();
        if (!expMs) return false;
        const days = Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000));
        return days <= 7;
      }).length,
    [items],
  );

  if (!isAdmin && profile.role !== 'depot_manager') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto mt-8">
        <ArchiveRestore className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h2 className="text-base font-semibold text-slate-900">Akses Terbatas</h2>
        <p className="text-sm text-slate-600 mt-1">
          Menu Arsip hanya dapat diakses oleh Admin Pusat dan Manajer Depo.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Info banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E0E7FF] text-[#3730A3] flex items-center justify-center shrink-0">
            <ArchiveRestore className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Arsip Aset Dihapus (Retensi {ARCHIVE_RETENTION_DAYS} Hari)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Setiap aset yang dihapus disimpan di sini selama {ARCHIVE_RETENTION_DAYS} hari sebelum terhapus permanen secara otomatis.
              {!isAdmin && ' Anda hanya melihat arsip dari depo tugas Anda.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-5 shrink-0 font-mono tabular-nums text-xs">
          <div>
            <p className="text-slate-500 font-sans text-[11px]">Di arsip</p>
            <p className="text-lg font-semibold text-slate-900 leading-tight">
              {formatNumber(items.length)}
            </p>
          </div>
          <div className="h-8 w-px bg-slate-200" />
          <div>
            <p className="text-slate-500 font-sans text-[11px]">≤ 7 hari lagi</p>
            <p
              className={`text-lg font-semibold leading-tight ${
                expiringSoonCount > 0 ? 'text-amber-700' : 'text-slate-400'
              }`}
            >
              {formatNumber(expiringSoonCount)}
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode, nama aset, atau penghapus..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25 focus:border-[#3730A3]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
        >
          <option value="all">Semua Kategori</option>
          {ASSET_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        {isAdmin && (
          <select
            value={depotFilter}
            onChange={(e) => setDepotFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="all">Semua DEPO</option>
            {depots.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto px-1 pb-2">
        <table className="glossy-bubble-table text-left text-xs">
          <thead>
            <tr className="glossy-bubble-head text-[11px] font-semibold uppercase tracking-wide text-indigo-900/75">
              <th className="py-3 px-4 font-semibold">Aset</th>
              <th className="py-3 px-4 font-semibold">Depo</th>
              <th className="py-3 px-4 font-semibold">Nilai &amp; Jumlah</th>
              <th className="py-3 px-4 font-semibold">Dihapus oleh</th>
              <th className="py-3 px-4 font-semibold">Hapus otomatis</th>
              <th className="py-3 px-4 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr className="glossy-bubble-row">
                <td colSpan={6} className="py-12 px-4 text-center text-slate-500">
                  {items.length === 0
                    ? 'Arsip kosong. Aset yang dihapus akan muncul di sini dan disimpan selama 30 hari.'
                    : 'Tidak ada aset di arsip yang cocok dengan filter.'}
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const depot = depotMap.get(item.depotId);
                const remain = getRemainingInfo(item.expiresAt);
                const isBusy = busyId === item.id;
                const isConfirming = confirmDeleteId === item.id;

                return (
                  <tr key={item.id} className="glossy-bubble-row">
                    <td className="py-3.5 px-4">
                      <p className="font-mono text-[11px] font-semibold text-[#3730A3]">
                        {item.assetCode}
                      </p>
                      <p className="font-semibold text-slate-900 mt-0.5">{item.name}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{item.category}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-800">{depot?.name || item.depotId}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{item.roomOrZone || '—'}</p>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums">
                      <p className="font-semibold text-indigo-950">{formatRupiah(item.purchaseValue)}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {formatNumber(item.quantity)} {item.unit}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-800">{item.deletedByName}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {formatDeletedAt(item.deletedAt)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p
                        className={`inline-flex items-center gap-1 font-medium ${
                          remain.urgent === 'critical'
                            ? 'text-red-700'
                            : remain.urgent === 'soon'
                            ? 'text-amber-700'
                            : 'text-slate-700'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        {remain.label}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Batas: {remain.dateStr}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyId(item.id);
                              try {
                                await onDeletePermanent(item);
                                setConfirmDeleteId(null);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="px-2.5 py-1.5 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-xl cursor-pointer"
                          >
                            {isBusy ? 'Menghapus...' : 'Ya, hapus'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 text-[11px] font-medium text-slate-600 bg-white/85 hover:bg-white border border-slate-200/80 rounded-xl cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyId(item.id);
                              try {
                                await onRestore(item);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="glossy-action-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#3730A3] disabled:opacity-60 rounded-xl cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Pulihkan
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(item.id)}
                            title="Hapus permanen sekarang"
                            className="glossy-action-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-red-700 disabled:opacity-60 rounded-xl cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
