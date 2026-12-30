import { useMemo } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  Building2,
  ClipboardCheck,
  Database,
  HandCoins,
  Plus,
  QrCode,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ASSET_CATEGORIES,
  CATEGORY_IMAGES,
  type Asset,
  type AssetCategory,
  type Depot,
  type MaintenanceLog,
  type Transfer,
} from '../types';
import {
  calculateBookValue,
  type AssetMetaExtra,
  type DamageReport,
  type DisposalRequest,
  type LoanRecord,
  type LossReport,
} from '../types/extended';
import { formatCompactRupiah, formatNumber, isDateUpcomingOrOverdue } from '../lib/format';
import type { NavTab } from './Sidebar';

interface DashboardViewProps {
  depots: Depot[];
  assets: Asset[];
  assetMeta: Record<string, AssetMetaExtra>;
  defaultUsefulLifeYears: number;
  transfers: Transfer[];
  maintenanceLogs: MaintenanceLog[];
  loans: LoanRecord[];
  damages: DamageReport[];
  losses: LossReport[];
  disposals: DisposalRequest[];
  isAdmin: boolean;
  seeding: boolean;
  onSeed: () => void;
  onNavigate: (tab: NavTab, preset?: { depotId?: string; category?: AssetCategory }) => void;
  onQuickAddAsset: () => void;
  onOpenScanner: () => void;
}

const CONDITION_COLORS = {
  Baik: '#16A34A',
  'Perlu Servis': '#D97706',
  'Rusak Ringan': '#EA580C',
  'Rusak Berat': '#DC2626',
};

export function DashboardView({
  depots,
  assets,
  assetMeta,
  defaultUsefulLifeYears,
  transfers,
  maintenanceLogs,
  loans,
  damages,
  losses,
  disposals,
  isAdmin,
  seeding,
  onSeed,
  onNavigate,
  onQuickAddAsset,
  onOpenScanner,
}: DashboardViewProps) {
  const stats = useMemo(() => {
    const activeAssets = assets.filter((a) => a.status !== 'Nonaktif');
    const totalUnits = activeAssets.reduce((s, a) => s + a.quantity, 0);
    const totalCost = activeAssets.reduce((s, a) => s + a.purchaseValue, 0);
    const totalBookValue = activeAssets.reduce((s, a) => {
      const meta = assetMeta[a.id];
      const dep = calculateBookValue(
        a.purchaseValue,
        a.purchaseDate,
        meta?.usefulLifeYears ?? defaultUsefulLifeYears,
        meta?.salvageValue ?? 0,
      );
      return s + dep.bookValue;
    }, 0);
    const activeLoans = loans.filter((l) => l.status === 'Dipinjam').length;
    const overdueMaint = maintenanceLogs.filter(
      (m) => m.status !== 'Selesai' && isDateUpcomingOrOverdue(m.scheduledDate) === 'overdue',
    ).length;
    const soonMaint = maintenanceLogs.filter(
      (m) => m.status !== 'Selesai' && isDateUpcomingOrOverdue(m.scheduledDate, 7) === 'soon',
    ).length;
    const openTransfers = transfers.filter((t) => t.isOpen).length;
    const openDamages = damages.filter((d) => d.status !== 'Sudah diperbaiki').length;
    const openLosses = losses.filter(
      (l) => l.status !== 'Ditemukan kembali' && l.status !== 'Dihapuskan',
    ).length;
    const pendingDisposals = disposals.filter((d) => d.status === 'Menunggu persetujuan').length;

    const attentionCount =
      overdueMaint + soonMaint + openTransfers + openDamages + openLosses + pendingDisposals;

    const statusTersedia = assets.filter((a) => a.status === 'Aktif').length;
    const statusPerbaikan = assets.filter((a) => a.status === 'Perbaikan').length;
    const statusTransfer = assets.filter((a) => a.status === 'Dalam Transfer').length;
    const statusNonaktif = assets.filter((a) => a.status === 'Nonaktif').length;

    return {
      totalRecords: activeAssets.length,
      totalUnits,
      totalCost,
      totalBookValue,
      activeLoans,
      overdueMaint,
      soonMaint,
      openTransfers,
      openDamages,
      openLosses,
      pendingDisposals,
      attentionCount,
      statusTersedia,
      statusPerbaikan,
      statusTransfer,
      statusNonaktif,
    };
  }, [assets, assetMeta, defaultUsefulLifeYears, loans, maintenanceLogs, transfers, damages, losses, disposals]);

  const conditionData = useMemo(() => {
    const counts = {
      Baik: 0,
      'Perlu Servis': 0,
      'Rusak Ringan': 0,
      'Rusak Berat': 0,
    };
    assets.forEach((a) => {
      counts[a.condition] = (counts[a.condition] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, value]) => ({
        name,
        value,
        color: CONDITION_COLORS[name as keyof typeof CONDITION_COLORS],
      }))
      .filter((x) => x.value > 0);
  }, [assets]);

  const depotChartData = useMemo(() => {
    return depots.map((d) => {
      const list = assets.filter((a) => a.depotId === d.id);
      const bookVal = list.reduce((s, a) => {
        const meta = assetMeta[a.id];
        return (
          s +
          calculateBookValue(
            a.purchaseValue,
            a.purchaseDate,
            meta?.usefulLifeYears ?? defaultUsefulLifeYears,
            meta?.salvageValue ?? 0,
          ).bookValue
        );
      }, 0);
      return {
        label: d.city.replace('Jakarta Utara', 'Jakarta'),
        fullName: d.name,
        units: list.reduce((s, a) => s + a.quantity, 0),
        bookValueJt: Math.round(bookVal / 1_000_000),
      };
    });
  }, [depots, assets, assetMeta, defaultUsefulLifeYears]);

  if (depots.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-8">
        <div className="w-12 h-12 rounded-xl bg-[#E6F0F2] text-[#0E4D57] flex items-center justify-center mx-auto mb-4">
          <Building2 className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-semibold text-slate-900 mb-2">
          Jaringan 8 depo belum memiliki data
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6 leading-relaxed">
          {isAdmin
            ? 'Muat 8 lokasi depo contoh lengkap dengan contoh aset AC, Kendaraan, Elektronik, Alat Gudang, serta riwayat mutasi dan jadwal servis.'
            : 'Hubungi Admin Pusat untuk menyiapkan data lokasi depo dan inventaris awal.'}
        </p>
        {isAdmin && (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Memuat Data 8 Depo...' : 'Muat Data Contoh 8 Depo'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('master')}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Tambah Manual
            </button>
          </div>
        )}
      </div>
    );
  }

  const todoItems = [
    {
      label: 'Jadwal perawatan terlewat',
      count: stats.overdueMaint,
      tone: 'text-red-700 bg-red-50',
      icon: Wrench,
      tab: 'maintenance' as NavTab,
    },
    {
      label: 'Perawatan dalam 7 hari ke depan',
      count: stats.soonMaint,
      tone: 'text-amber-700 bg-amber-50',
      icon: Wrench,
      tab: 'maintenance' as NavTab,
    },
    {
      label: 'Mutasi & transfer antar depo berjalan',
      count: stats.openTransfers,
      tone: 'text-[#0E4D57] bg-[#E6F0F2]',
      icon: ArrowLeftRight,
      tab: 'transfers' as NavTab,
    },
    {
      label: 'Laporan kerusakan belum ditangani',
      count: stats.openDamages,
      tone: 'text-orange-700 bg-orange-50',
      icon: AlertTriangle,
      tab: 'damages' as NavTab,
    },
    {
      label: 'Usulan penghapusan menunggu persetujuan',
      count: stats.pendingDisposals,
      tone: 'text-slate-700 bg-slate-100',
      icon: Archive,
      tab: 'disposals' as NavTab,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Quick Action Bar (matches reference video) */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onQuickAddAsset}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Tambah aset
        </button>
        <button
          type="button"
          onClick={onOpenScanner}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
        >
          <QrCode className="w-3.5 h-3.5 text-[#0E4D57]" />
          Pindai QR
        </button>
        <button
          type="button"
          onClick={() => onNavigate('loans')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
        >
          <HandCoins className="w-3.5 h-3.5 text-[#0E4D57]" />
          Pinjamkan
        </button>
        <button
          type="button"
          onClick={() => onNavigate('opname')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
        >
          <ClipboardCheck className="w-3.5 h-3.5 text-[#0E4D57]" />
          Opname
        </button>
        <button
          type="button"
          onClick={() => onNavigate('maintenance')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
        >
          <Wrench className="w-3.5 h-3.5 text-[#0E4D57]" />
          + Jadwalkan
        </button>
      </div>

      {/* 4 Primary KPI Cards */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Total aset aktif</p>
            <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
              {formatNumber(stats.totalRecords)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
              {formatNumber(stats.totalUnits)} unit · {depots.length} depo
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Nilai buku saat ini</p>
            <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
              {formatCompactRupiah(stats.totalBookValue)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
              Perolehan {formatCompactRupiah(stats.totalCost)}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Sedang dipinjam</p>
            <p className="text-2xl font-semibold text-[#0E4D57] font-mono tabular-nums mt-1.5">
              {formatNumber(stats.activeLoans)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {stats.activeLoans === 0 ? 'Tidak ada yang terlambat' : 'Pantau di menu Peminjaman'}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Butuh perhatian</p>
            <p className="text-2xl font-semibold text-amber-700 font-mono tabular-nums mt-1.5">
              {formatNumber(stats.attentionCount)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Perawatan, transfer, &amp; laporan
            </p>
          </div>
        </div>
        <div className="px-5 py-2.5 bg-slate-50/80 border-t border-slate-200 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
          <span>
            Tersedia <strong className="font-mono tabular-nums text-emerald-700">{stats.statusTersedia}</strong>
          </span>
          <span>
            Dipinjam <strong className="font-mono tabular-nums text-[#0E4D57]">{stats.activeLoans}</strong>
          </span>
          <span>
            Dalam transfer <strong className="font-mono tabular-nums text-sky-700">{stats.statusTransfer}</strong>
          </span>
          <span>
            Perawatan <strong className="font-mono tabular-nums text-amber-700">{stats.statusPerbaikan}</strong>
          </span>
          <span>
            Nonaktif / Dihapus <strong className="font-mono tabular-nums text-slate-500">{stats.statusNonaktif}</strong>
          </span>
        </div>
      </div>

      {/* 2-Column: Perlu ditindaklanjuti + Kondisi aset donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Perlu ditindaklanjuti</h2>
            <ShieldAlert className="w-4 h-4 text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100">
            {todoItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigate(item.tab)}
                  className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${item.tone}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-sm text-slate-700 truncate">
                      <strong className="font-mono tabular-nums text-slate-900 mr-1.5">{item.count}</strong>
                      {item.label}
                    </span>
                  </span>
                  <span className="text-xs font-medium text-[#0E4D57] whitespace-nowrap shrink-0">
                    Lihat
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Kondisi aset</h2>
          <div className="flex-1 flex flex-col sm:flex-row items-center justify-center gap-6">
            <div className="relative w-44 h-44 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={conditionData.length ? conditionData : [{ name: 'Kosong', value: 1, color: '#E2E8F0' }]}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={54}
                    outerRadius={76}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {(conditionData.length ? conditionData : [{ name: 'Kosong', value: 1, color: '#E2E8F0' }]).map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => [`${val} aset`, 'Jumlah']}
                    contentStyle={{ fontSize: '12px', borderRadius: '8px', border: '1px solid #E2E8F0' }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                  {assets.length}
                </span>
                <span className="text-[11px] text-slate-500">entri aset</span>
              </div>
            </div>
            <div className="space-y-2.5 w-full sm:w-auto min-w-[140px]">
              {conditionData.map((entry) => (
                <div key={entry.name} className="flex items-center justify-between gap-4 text-xs">
                  <span className="flex items-center gap-2 text-slate-700">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: entry.color }}
                    />
                    {entry.name}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {entry.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Bottom 2-Column Charts: Jumlah aset & Nilai buku per 8 Depo */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Jumlah unit per depo (8 Depo)</h2>
            <button
              type="button"
              onClick={() => onNavigate('master')}
              className="text-xs font-medium text-[#0E4D57] hover:underline cursor-pointer"
            >
              Kelola depo
            </button>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={depotChartData} margin={{ top: 4, right: 8, left: -16, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  formatter={(v) => [`${v} unit`, 'Total Unit']}
                  labelFormatter={(_, p) => p?.[0]?.payload?.fullName || ''}
                  contentStyle={{ fontSize: '12px', borderRadius: '8px', border: '1px solid #E2E8F0' }}
                />
                <Bar dataKey="units" fill="#0E4D57" radius={[5, 5, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Nilai buku per depo (Juta Rp)</h2>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-[#0E4D57] hover:underline cursor-pointer"
            >
              Lihat laporan
            </button>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={depotChartData} margin={{ top: 4, right: 8, left: -12, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [`Rp ${v} Jt`, 'Nilai Buku']}
                  labelFormatter={(_, p) => p?.[0]?.payload?.fullName || ''}
                  contentStyle={{ fontSize: '12px', borderRadius: '8px', border: '1px solid #E2E8F0' }}
                />
                <Bar dataKey="bookValueJt" fill="#F59E0B" radius={[5, 5, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Category visual quick-filter cards */}
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {ASSET_CATEGORIES.map((cat) => {
          const items = assets.filter((a) => a.category === cat);
          const units = items.reduce((s, a) => s + a.quantity, 0);
          return (
            <button
              key={cat}
              type="button"
              onClick={() => onNavigate('assets', { category: cat })}
              className="text-left bg-white border border-slate-200 hover:border-[#0E4D57]/50 rounded-xl overflow-hidden transition-colors cursor-pointer"
            >
              {CATEGORY_IMAGES[cat] && (
                <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
                  <img
                    src={CATEGORY_IMAGES[cat]}
                    alt={`Aset ${cat}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-3">
                <p className="text-xs font-semibold text-slate-900 truncate">{cat}</p>
                <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                  {items.length} entri · {units} unit
                </p>
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
