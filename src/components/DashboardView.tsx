import { useMemo, useState } from 'react';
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
import { ScrollReveal, SpotlightCard, useFlyToCard } from './GlassEffects';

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
  onNavigate: (
    tab: NavTab,
    preset?: { depotId?: string; category?: AssetCategory; status?: 'Aktif' | 'Nonaktif' },
  ) => void;
  onQuickAddAsset: () => void;
  onOpenScanner: () => void;
}

const CONDITION_COLORS: Record<string, string> = {
  'Baik-Digunakan': '#16A34A',
  'Baik - Jarang digunakan': '#0284C7',
  'Rusak-Perbaiki': '#D97706',
  'Tidak Layak': '#DC2626',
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
  const { fly } = useFlyToCard();
  const [selectedDepotId, setSelectedDepotId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<'all' | AssetCategory>('all');

  const scopedAssets = useMemo(
    () => (selectedDepotId === 'all' ? assets : assets.filter((a) => a.depotId === selectedDepotId)),
    [assets, selectedDepotId],
  );
  const scopedTransfers = useMemo(
    () =>
      selectedDepotId === 'all'
        ? transfers
        : transfers.filter((t) => t.fromDepotId === selectedDepotId || t.toDepotId === selectedDepotId),
    [transfers, selectedDepotId],
  );
  const scopedMaintenance = useMemo(
    () =>
      selectedDepotId === 'all'
        ? maintenanceLogs
        : maintenanceLogs.filter((m) => m.depotId === selectedDepotId),
    [maintenanceLogs, selectedDepotId],
  );
  const scopedLoans = useMemo(
    () => (selectedDepotId === 'all' ? loans : loans.filter((l) => l.depotId === selectedDepotId)),
    [loans, selectedDepotId],
  );
  const scopedDamages = useMemo(
    () => (selectedDepotId === 'all' ? damages : damages.filter((d) => d.depotId === selectedDepotId)),
    [damages, selectedDepotId],
  );
  const scopedLosses = useMemo(
    () => (selectedDepotId === 'all' ? losses : losses.filter((l) => l.depotId === selectedDepotId)),
    [losses, selectedDepotId],
  );
  const scopedDisposals = useMemo(
    () =>
      selectedDepotId === 'all'
        ? disposals
        : disposals.filter((d) => d.depotId === selectedDepotId),
    [disposals, selectedDepotId],
  );
  const scopedDepots = useMemo(
    () => (selectedDepotId === 'all' ? depots : depots.filter((d) => d.id === selectedDepotId)),
    [depots, selectedDepotId],
  );

  const selectedDepotName =
    selectedDepotId === 'all'
      ? `${depots.length} DEPO`
      : depots.find((d) => d.id === selectedDepotId)?.name || 'DEPO';

  const stats = useMemo(() => {
    const activeAssets = scopedAssets.filter((a) => a.status !== 'Nonaktif');
    const inactiveAssets = scopedAssets.filter((a) => a.status === 'Nonaktif');
    const totalUnits = activeAssets.reduce((s, a) => s + a.quantity, 0);
    const inactiveUnits = inactiveAssets.reduce((s, a) => s + a.quantity, 0);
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
    const activeLoans = scopedLoans.filter((l) => l.status === 'Dipinjam').length;
    const overdueMaint = scopedMaintenance.filter(
      (m) => m.status !== 'Selesai' && isDateUpcomingOrOverdue(m.scheduledDate) === 'overdue',
    ).length;
    const soonMaint = scopedMaintenance.filter(
      (m) => m.status !== 'Selesai' && isDateUpcomingOrOverdue(m.scheduledDate, 7) === 'soon',
    ).length;
    const openTransfers = scopedTransfers.filter((t) => t.isOpen).length;
    const openDamages = scopedDamages.filter((d) => d.status !== 'Sudah diperbaiki').length;
    const openLosses = scopedLosses.filter(
      (l) => l.status !== 'Ditemukan kembali' && l.status !== 'Dihapuskan',
    ).length;
    const pendingDisposals = scopedDisposals.filter((d) => d.status === 'Menunggu persetujuan').length;

    const attentionCount =
      overdueMaint + soonMaint + openTransfers + openDamages + openLosses + pendingDisposals;

    const statusTersedia = scopedAssets.filter((a) => a.status === 'Aktif').length;
    const statusPerbaikan = scopedAssets.filter((a) => a.status === 'Perbaikan').length;
    const statusTransfer = scopedAssets.filter((a) => a.status === 'Dalam Transfer').length;
    const statusNonaktif = inactiveAssets.length;

    return {
      totalAll: scopedAssets.length,
      totalRecords: activeAssets.length,
      totalUnits,
      inactiveUnits,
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
  }, [scopedAssets, assetMeta, defaultUsefulLifeYears, scopedLoans, scopedMaintenance, scopedTransfers, scopedDamages, scopedLosses, scopedDisposals]);

  const conditionData = useMemo(() => {
    const counts: Record<string, number> = {
      'Baik-Digunakan': 0,
      'Baik - Jarang digunakan': 0,
      'Rusak-Perbaiki': 0,
      'Tidak Layak': 0,
    };
    scopedAssets.forEach((a) => {
      counts[a.condition] = (counts[a.condition] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, value]) => ({
        name,
        value,
        color: CONDITION_COLORS[name] || '#64748B',
      }))
      .filter((x) => x.value > 0);
  }, [scopedAssets]);

  const depotChartData = useMemo(() => {
    return scopedDepots.map((d) => {
      const list = scopedAssets.filter((a) => a.depotId === d.id);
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
        label:
          d.id === 'depo-rj1' || d.name.toUpperCase().includes('REGION')
            ? 'Region 1'
            : d.city.replace('Jakarta Utara', 'Jakarta'),
        fullName: d.name,
        units: list.reduce((s, a) => s + a.quantity, 0),
        bookValueJt: Math.round(bookVal / 1_000_000),
      };
    });
  }, [scopedDepots, scopedAssets, assetMeta, defaultUsefulLifeYears]);

  if (depots.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-8">
        <div className="w-12 h-12 rounded-xl bg-[#E0E7FF] text-[#3730A3] flex items-center justify-center mx-auto mb-4">
          <Building2 className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-semibold text-slate-900 mb-2">
          Jaringan DEPO belum memiliki data
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6 leading-relaxed">
          {isAdmin
            ? 'Muat data lokasi depo contoh lengkap dengan contoh aset, riwayat mutasi, dan jadwal servis.'
            : 'Hubungi Admin Pusat untuk menyiapkan data lokasi depo dan inventaris awal.'}
        </p>
        {isAdmin && (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#3730A3] hover:bg-[#312E81] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Memuat Data DEPO...' : 'Muat Data Contoh DEPO'}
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
      tone: 'text-[#3730A3] bg-[#E0E7FF]',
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
      {/* Quick Action Bar + Depot Filter Dropdown */}
      <ScrollReveal>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                fly({ sourceEl: e.currentTarget, targetId: 'fly-target-assets', label: 'Aset Baru' });
                onQuickAddAsset();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium liquid-btn rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah aset
            </button>
            <button
              type="button"
              onClick={(e) => {
                fly({ sourceEl: e.currentTarget, targetId: 'fly-target-scan', label: 'Scan QR' });
                onOpenScanner();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-950 bg-white/75 backdrop-blur-md border border-white/80 hover:bg-white rounded-xl cursor-pointer whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] transition-all"
            >
              <QrCode className="w-3.5 h-3.5 text-indigo-700" />
              Pindai QR
            </button>
            <button
              type="button"
              onClick={(e) => {
                fly({ sourceEl: e.currentTarget, targetId: 'fly-target-loans', label: 'Pinjam' });
                onNavigate('loans');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-950 bg-white/75 backdrop-blur-md border border-white/80 hover:bg-white rounded-xl cursor-pointer whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] transition-all"
            >
              <HandCoins className="w-3.5 h-3.5 text-indigo-700" />
              Pinjamkan
            </button>
            <button
              type="button"
              onClick={(e) => {
                fly({ sourceEl: e.currentTarget, targetId: 'fly-target-opname', label: 'Opname' });
                onNavigate('opname');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-950 bg-white/75 backdrop-blur-md border border-white/80 hover:bg-white rounded-xl cursor-pointer whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] transition-all"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-indigo-700" />
              Opname
            </button>
            <button
              type="button"
              onClick={(e) => {
                fly({ sourceEl: e.currentTarget, targetId: 'fly-target-maintenance', label: 'Servis' });
                onNavigate('maintenance');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-950 bg-white/75 backdrop-blur-md border border-white/80 hover:bg-white rounded-xl cursor-pointer whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] transition-all"
            >
              <Wrench className="w-3.5 h-3.5 text-indigo-700" />
              + Jadwalkan
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Building2 className="w-4 h-4 text-indigo-700" />
            <label htmlFor="dashboard-depot-filter" className="sr-only">
              Pilih Depo
            </label>
            <select
              id="dashboard-depot-filter"
              value={selectedDepotId}
              onChange={(e) => setSelectedDepotId(e.target.value)}
              className="px-3 py-2 text-xs font-medium border border-white/80 rounded-xl bg-white/80 backdrop-blur-md text-indigo-950 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 min-w-[190px] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
            >
              <option value="all">Semua DEPO ({depots.length})</option>
              {depots.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </ScrollReveal>

      {/* 5 Primary KPI Cards inside Liquid Glass Spotlight Container */}
      <ScrollReveal delay={1}>
      <SpotlightCard liquid>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-indigo-200/45">
          <button
            type="button"
            onClick={() =>
              onNavigate('assets', {
                depotId: selectedDepotId === 'all' ? undefined : selectedDepotId,
                status: 'Aktif',
              })
            }
            className="p-5 text-left hover:bg-emerald-50/40 transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-emerald-700">Aset aktif</p>
            <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
              {formatNumber(stats.statusTersedia)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
              {formatNumber(stats.totalUnits)} unit · {selectedDepotName}
            </p>
          </button>
          <button
            type="button"
            onClick={() =>
              onNavigate('assets', {
                depotId: selectedDepotId === 'all' ? undefined : selectedDepotId,
                status: 'Nonaktif',
              })
            }
            className="p-5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-slate-500">Aset nonaktif</p>
            <p className="text-2xl font-semibold text-slate-700 font-mono tabular-nums mt-1.5">
              {formatNumber(stats.statusNonaktif)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
              {formatNumber(stats.inactiveUnits)} unit · nonaktif/scrap
            </p>
          </button>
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
            <p className="text-2xl font-semibold text-[#3730A3] font-mono tabular-nums mt-1.5">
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
        <div className="px-5 py-2.5 bg-indigo-50/45 border-t border-indigo-200/45 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-700">
          <span>
            Total semua <strong className="font-mono tabular-nums text-indigo-950">{formatNumber(stats.totalAll)}</strong>
          </span>
          <span>
            Aktif <strong className="font-mono tabular-nums text-emerald-700">{formatNumber(stats.statusTersedia)}</strong>
          </span>
          <span>
            Nonaktif <strong className="font-mono tabular-nums text-slate-700">{formatNumber(stats.statusNonaktif)}</strong>
          </span>
          <span>
            Dipinjam <strong className="font-mono tabular-nums text-indigo-700">{formatNumber(stats.activeLoans)}</strong>
          </span>
          <span>
            Dalam transfer <strong className="font-mono tabular-nums text-blue-700">{formatNumber(stats.statusTransfer)}</strong>
          </span>
          <span>
            Perawatan <strong className="font-mono tabular-nums text-amber-700">{formatNumber(stats.statusPerbaikan)}</strong>
          </span>
        </div>
      </SpotlightCard>
      </ScrollReveal>

      {/* 2-Column: Perlu ditindaklanjuti + Kondisi aset donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ScrollReveal delay={2} className="lg:col-span-7">
        <SpotlightCard as="section" className="h-full overflow-hidden">
          <div className="px-5 py-4 border-b border-indigo-200/40 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-indigo-950">Perlu ditindaklanjuti</h2>
            <ShieldAlert className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="divide-y divide-indigo-100/70">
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
                  <span className="text-xs font-medium text-[#3730A3] whitespace-nowrap shrink-0">
                    Lihat
                  </span>
                </button>
              );
            })}
          </div>
        </SpotlightCard>
        </ScrollReveal>

        <ScrollReveal delay={3} className="lg:col-span-5">
        <SpotlightCard as="section" className="h-full p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-indigo-950 mb-3">Kondisi aset</h2>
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
                  {scopedAssets.length}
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
        </SpotlightCard>
        </ScrollReveal>
      </div>

      {/* Bottom 2-Column Charts: Jumlah aset & Nilai buku per DEPO */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ScrollReveal delay={2}>
        <SpotlightCard as="section" className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-indigo-950">Jumlah unit per DEPO</h2>
            <button
              type="button"
              onClick={() => onNavigate('master')}
              className="text-xs font-medium text-indigo-700 hover:underline cursor-pointer"
            >
              Kelola depo
            </button>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={depotChartData} margin={{ top: 4, right: 8, left: -16, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#C7D2FE" strokeOpacity={0.55} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#312E81' }} axisLine={{ stroke: '#C7D2FE' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#4338CA' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  formatter={(v) => [`${v} unit`, 'Total Unit']}
                  labelFormatter={(_, p) => p?.[0]?.payload?.fullName || ''}
                  contentStyle={{ fontSize: '12px', borderRadius: '12px', border: '1px solid #C7D2FE', backgroundColor: 'rgba(255,255,255,0.92)' }}
                />
                <Bar dataKey="units" fill="#4F46E5" radius={[6, 6, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SpotlightCard>
        </ScrollReveal>

        <ScrollReveal delay={3}>
        <SpotlightCard as="section" className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-indigo-950">Nilai buku per depo (Juta Rp)</h2>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-indigo-700 hover:underline cursor-pointer"
            >
              Lihat laporan
            </button>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={depotChartData} margin={{ top: 4, right: 8, left: -12, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#C7D2FE" strokeOpacity={0.55} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#312E81' }} axisLine={{ stroke: '#C7D2FE' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#2563EB' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [`Rp ${v} Jt`, 'Nilai Buku']}
                  labelFormatter={(_, p) => p?.[0]?.payload?.fullName || ''}
                  contentStyle={{ fontSize: '12px', borderRadius: '12px', border: '1px solid #C7D2FE', backgroundColor: 'rgba(255,255,255,0.92)' }}
                />
                <Bar dataKey="bookValueJt" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SpotlightCard>
        </ScrollReveal>
      </div>

      {/* Category summary dropdown */}
      <ScrollReveal delay={2}>
      <SpotlightCard as="section" liquid className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-indigo-950">Ringkasan per Kategori</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih kategori untuk melihat ringkasan aset pada {selectedDepotName}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label htmlFor="dashboard-category-filter" className="sr-only">
              Pilih Kategori
            </label>
            <select
              id="dashboard-category-filter"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as 'all' | AssetCategory)}
              className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25 focus:border-[#3730A3] min-w-[230px]"
            >
              <option value="all">Semua Kategori ({ASSET_CATEGORIES.length})</option>
              {ASSET_CATEGORIES.map((cat) => {
                const count = scopedAssets.filter((a) => a.category === cat).length;
                return (
                  <option key={cat} value={cat}>
                    {cat} ({formatNumber(count)})
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() =>
                onNavigate('assets', {
                  category: selectedCategory === 'all' ? undefined : selectedCategory,
                  depotId: selectedDepotId === 'all' ? undefined : selectedDepotId,
                })
              }
              className="px-3.5 py-2 text-xs font-medium text-[#3730A3] bg-[#E0E7FF] hover:bg-[#C7D2FE] rounded-lg cursor-pointer whitespace-nowrap"
            >
              Lihat di Data Aset
            </button>
          </div>
        </div>

        {(() => {
          const catAssets =
            selectedCategory === 'all'
              ? scopedAssets
              : scopedAssets.filter((a) => a.category === selectedCategory);
          const catUnits = catAssets.reduce((s, a) => s + a.quantity, 0);
          const catCost = catAssets.reduce((s, a) => s + a.purchaseValue, 0);
          const catBookValue = catAssets.reduce((s, a) => {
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
          const catGood = catAssets.filter((a) => a.condition === 'Baik-Digunakan').length;
          const catAttention = catAssets.filter(
            (a) => a.condition === 'Rusak-Perbaiki' || a.condition === 'Tidak Layak',
          ).length;
          const catActive = catAssets.filter((a) => a.status === 'Aktif').length;
          const catInactive = catAssets.filter((a) => a.status === 'Nonaktif').length;

          return (
            <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <p className="text-[11px] font-medium text-slate-500">Total Entri</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatNumber(catAssets.length)}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-slate-500">
                  <span className="text-emerald-700">{formatNumber(catActive)}</span> aktif ·{' '}
                  <span className="text-slate-600">{formatNumber(catInactive)}</span> nonaktif
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Total Unit</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-[#3730A3] mt-0.5">
                  {formatNumber(catUnits)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Nilai Buku</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatCompactRupiah(catBookValue)}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  Perolehan {formatCompactRupiah(catCost)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Ringkasan Kondisi</p>
                <p className="text-xs font-mono tabular-nums text-slate-700 mt-1.5">
                  <span className="text-emerald-700 font-semibold">{formatNumber(catGood)}</span> baik ·{' '}
                  <span className="text-amber-700 font-semibold">{formatNumber(catAttention)}</span>{' '}
                  rusak/tidak layak
                </p>
              </div>
            </div>
          );
        })()}
      </SpotlightCard>
      </ScrollReveal>
    </div>
  );
}
