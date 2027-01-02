import { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, Play, Plus, Trash2, Wrench, X } from 'lucide-react';
import {
  MAINTENANCE_STATUSES,
  SERVICE_TYPES,
  type Asset,
  type Depot,
  type MaintenanceLog,
  type MaintenanceStatus,
  type ServiceType,
  type UserProfile,
} from '../types';
import {
  formatDateID,
  formatRupiah,
  isDateUpcomingOrOverdue,
  maintenanceStatusTextClass,
} from '../lib/format';

interface MaintenanceViewProps {
  logs: MaintenanceLog[];
  assets: Asset[];
  depots: Depot[];
  profile: UserProfile;
  presetAsset?: Asset | null;
  onClearPresetAsset?: () => void;
  onCreateLog: (payload: {
    asset: Asset;
    serviceType: ServiceType;
    scheduledDate: string;
    vendor: string;
    estimatedCost: number;
    status: MaintenanceStatus;
    notes: string;
  }) => Promise<void>;
  onUpdateStatus: (logId: string, status: MaintenanceStatus) => Promise<void>;
  onDeleteLog: (logId: string) => Promise<void>;
}

type FilterKey = 'all' | 'upcoming' | 'overdue' | 'Proses' | 'Selesai';

function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function suggestServiceType(asset?: Asset): ServiceType {
  if (!asset) return 'Servis Rutin';
  const cat = String(asset.category).toLowerCase();
  if (cat === 'ac') return 'Cuci AC';
  if (cat.includes('kendaraan')) return 'Servis Rutin';
  return 'Inspeksi';
}

export function MaintenanceView({
  logs,
  assets,
  depots,
  profile,
  presetAsset,
  onClearPresetAsset,
  onCreateLog,
  onUpdateStatus,
  onDeleteLog,
}: MaintenanceViewProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [showModal, setShowModal] = useState(false);
  const [selectedDepotId, setSelectedDepotId] = useState('all');
  const [assetId, setAssetId] = useState('');
  const [serviceType, setServiceType] = useState<ServiceType>('Cuci AC');
  const [scheduledDate, setScheduledDate] = useState(() => addDaysISO(7));
  const [vendor, setVendor] = useState('');
  const [estimatedCost, setEstimatedCost] = useState(0);
  const [initialStatus, setInitialStatus] = useState<MaintenanceStatus>('Terjadwal');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const isAdmin = profile.role === 'admin';
  const canWrite = isAdmin || profile.role === 'depot_manager';

  const depotMap = useMemo(() => new Map(depots.map((d) => [d.id, d])), [depots]);
  const writableAssets = useMemo(() => {
    if (isAdmin) return assets;
    return assets.filter((a) => a.depotId === profile.assignedDepotId);
  }, [assets, isAdmin, profile.assignedDepotId]);

  const modalAssets = useMemo(() => {
    if (!selectedDepotId || selectedDepotId === 'all') return writableAssets;
    return writableAssets.filter((a) => a.depotId === selectedDepotId);
  }, [writableAssets, selectedDepotId]);

  useEffect(() => {
    if (!presetAsset || !canWrite) return;
    setSelectedDepotId(presetAsset.depotId);
    setAssetId(presetAsset.id);
    setServiceType(suggestServiceType(presetAsset));
    setScheduledDate(presetAsset.nextServiceDate || addDaysISO(7));
    setVendor('');
    setEstimatedCost(0);
    setInitialStatus('Terjadwal');
    setNotes('');
    setShowModal(true);
  }, [presetAsset, canWrite]);

  const counts = useMemo(() => {
    const overdue = logs.filter(
      (l) => l.status !== 'Selesai' && isDateUpcomingOrOverdue(l.scheduledDate) === 'overdue',
    ).length;
    const upcoming = logs.filter(
      (l) => l.status === 'Terjadwal' && isDateUpcomingOrOverdue(l.scheduledDate) !== 'overdue',
    ).length;
    const inProgress = logs.filter((l) => l.status === 'Proses').length;
    const done = logs.filter((l) => l.status === 'Selesai').length;
    return { all: logs.length, upcoming, overdue, inProgress, done };
  }, [logs]);

  const filtered = useMemo(() => {
    return logs.filter((l) => {
      if (filter === 'all') return true;
      if (filter === 'overdue') {
        return l.status !== 'Selesai' && isDateUpcomingOrOverdue(l.scheduledDate) === 'overdue';
      }
      if (filter === 'upcoming') {
        return l.status === 'Terjadwal' && isDateUpcomingOrOverdue(l.scheduledDate) !== 'overdue';
      }
      return l.status === filter;
    });
  }, [logs, filter]);

  const totalCost = useMemo(
    () => filtered.reduce((sum, l) => sum + (l.estimatedCost || 0), 0),
    [filtered],
  );

  function openScheduleModal() {
    const defaultDepot = isAdmin ? 'all' : profile.assignedDepotId;
    const first =
      defaultDepot === 'all'
        ? writableAssets[0]
        : writableAssets.find((a) => a.depotId === defaultDepot);
    setSelectedDepotId(defaultDepot);
    setAssetId(first?.id || '');
    setServiceType(suggestServiceType(first));
    setScheduledDate(addDaysISO(7));
    setVendor('');
    setEstimatedCost(0);
    setInitialStatus('Terjadwal');
    setNotes('');
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    onClearPresetAsset?.();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const asset = writableAssets.find((a) => a.id === assetId);
    if (!asset) return;
    setSaving(true);
    try {
      await onCreateLog({
        asset,
        serviceType,
        scheduledDate,
        vendor,
        estimatedCost,
        status: initialStatus,
        notes,
      });
      closeModal();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* KPI summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
        <div className="p-4">
          <p className="text-xs text-slate-500">Mendatang</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-[#3730A3] mt-1">
            {counts.upcoming}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Terlewat</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-red-700 mt-1">
            {counts.overdue}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Sedang dikerjakan</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-amber-700 mt-1">
            {counts.inProgress}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Estimasi biaya (filter)</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {formatRupiah(totalCost)}
          </p>
        </div>
      </div>

      {/* Filter tabs + +Jadwalkan button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
          {(
            [
              { key: 'all', label: `Semua (${counts.all})` },
              { key: 'upcoming', label: `Mendatang (${counts.upcoming})` },
              { key: 'overdue', label: `Terlewat (${counts.overdue})` },
              { key: 'Proses', label: `Proses (${counts.inProgress})` },
              { key: 'Selesai', label: `Selesai (${counts.done})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                filter === tab.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {canWrite && (
          <button
            type="button"
            disabled={writableAssets.length === 0}
            onClick={openScheduleModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Jadwalkan
          </button>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto px-1 pb-2">
        <table className="glossy-bubble-table text-left">
          <thead>
            <tr className="glossy-bubble-head text-[11px] font-semibold uppercase tracking-wide text-indigo-900/75">
              <th className="py-3 px-4 whitespace-nowrap">Aset & Depo</th>
              <th className="py-3 px-4 whitespace-nowrap">Jenis Pekerjaan</th>
              <th className="py-3 px-4 whitespace-nowrap">Jadwal</th>
              <th className="py-3 px-4 whitespace-nowrap">Vendor / Bengkel</th>
              <th className="py-3 px-4 whitespace-nowrap text-right">Estimasi Biaya</th>
              <th className="py-3 px-4 whitespace-nowrap">Status</th>
              <th className="py-3 px-4 whitespace-nowrap text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="text-sm">
            {filtered.length === 0 ? (
              <tr className="glossy-bubble-row">
                <td colSpan={7} className="py-12 px-4 text-center text-slate-500">
                  <Wrench className="w-6 h-6 text-indigo-300 mx-auto mb-2" />
                  <p className="text-sm">Belum ada jadwal perawatan pada tab ini.</p>
                  {canWrite && writableAssets.length > 0 && (
                    <button
                      type="button"
                      onClick={openScheduleModal}
                      className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#3730A3] bg-[#E0E7FF] hover:bg-[#C7D2FE] rounded-xl cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Jadwalkan perawatan pertama
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              filtered.map((log) => {
                const flag =
                  log.status !== 'Selesai'
                    ? isDateUpcomingOrOverdue(log.scheduledDate)
                    : 'ok';
                const canEdit =
                  isAdmin ||
                  (profile.role === 'depot_manager' &&
                    log.depotId === profile.assignedDepotId &&
                    log.status !== 'Selesai');
                return (
                  <tr key={log.id} className="glossy-bubble-row">
                    <td className="py-3.5 px-4 min-w-[200px]">
                      <p className="font-semibold text-slate-900">{log.assetName}</p>
                      <p className="text-xs text-indigo-700/80 font-mono">
                        {log.assetCode} · {depotMap.get(log.depotId)?.city || log.depotId}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {log.serviceType}
                      {log.notes && (
                        <span className="block text-slate-400 truncate max-w-[190px]">
                          {log.notes}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          flag === 'overdue'
                            ? 'text-red-700 font-semibold'
                            : flag === 'soon'
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-700'
                        }
                      >
                        {formatDateID(log.scheduledDate)}
                      </span>
                      {flag === 'overdue' && (
                        <span className="block text-[10px] font-sans text-red-600">
                          Terlewat
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {log.vendor || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-indigo-950 font-medium text-right whitespace-nowrap">
                      {formatRupiah(log.estimatedCost)}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      {canEdit ? (
                        <select
                          value={log.status}
                          onChange={(e) =>
                            onUpdateStatus(log.id, e.target.value as MaintenanceStatus)
                          }
                          className={`text-xs font-medium bg-white/80 backdrop-blur-md border border-white/90 rounded-xl px-2.5 py-1 shadow-[inset_0_1px_2px_rgba(49,46,129,0.06)] ${maintenanceStatusTextClass(log.status)}`}
                        >
                          {MAINTENANCE_STATUSES.map((s) => (
                            <option key={s} value={s} className="text-slate-900">
                              {s}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span
                          className={`font-medium ${maintenanceStatusTextClass(log.status)}`}
                        >
                          {log.status}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {canEdit && log.status === 'Terjadwal' && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(log.id, 'Proses')}
                            title="Mulai kerjakan"
                            className="glossy-action-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-amber-800 rounded-xl cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            Mulai
                          </button>
                        )}
                        {canEdit && log.status !== 'Selesai' && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(log.id, 'Selesai')}
                            title="Tandai selesai"
                            className="glossy-action-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-800 rounded-xl cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            Selesai
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => onDeleteLog(log.id)}
                            title="Hapus jadwal"
                            className="glossy-action-btn p-1.5 text-slate-500 hover:text-red-700 rounded-xl cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* + Jadwalkan Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#3730A3]" />
                <h3 className="text-base font-semibold text-slate-900">
                  Jadwalkan Perawatan
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Tutup"
                className="p-1 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Depo</label>
                <select
                  value={selectedDepotId}
                  disabled={!isAdmin}
                  onChange={(e) => {
                    const nextDepot = e.target.value;
                    setSelectedDepotId(nextDepot);
                    const nextList =
                      nextDepot === 'all'
                        ? writableAssets
                        : writableAssets.filter((a) => a.depotId === nextDepot);
                    const first = nextList[0];
                    setAssetId(first?.id || '');
                    if (first) setServiceType(suggestServiceType(first));
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25"
                >
                  {isAdmin && (
                    <option value="all">Semua DEPO ({writableAssets.length} aset)</option>
                  )}
                  {(isAdmin ? depots : depots.filter((d) => d.id === profile.assignedDepotId)).map(
                    (d) => {
                      const count = writableAssets.filter((a) => a.depotId === d.id).length;
                      return (
                        <option key={d.id} value={d.id}>
                          {d.name} ({count} aset)
                        </option>
                      );
                    },
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Aset</label>
                <select
                  required
                  disabled={modalAssets.length === 0}
                  value={assetId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setAssetId(nextId);
                    const found = modalAssets.find((a) => a.id === nextId);
                    if (found) setServiceType(suggestServiceType(found));
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25"
                >
                  {modalAssets.length === 0 ? (
                    <option value="">Belum ada aset di depo ini</option>
                  ) : (
                    modalAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.assetCode} — {a.name} ({depotMap.get(a.depotId)?.name || a.depotId})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jenis Perawatan
                  </label>
                  <select
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value as ServiceType)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {SERVICE_TYPES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status Awal
                  </label>
                  <select
                    value={initialStatus}
                    onChange={(e) => setInitialStatus(e.target.value as MaintenanceStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Terjadwal">Terjadwal</option>
                    <option value="Proses">Proses (dikerjakan sekarang)</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-medium text-slate-700">Tanggal Jadwal</label>
                  <div className="flex flex-wrap items-center gap-1">
                    {[
                      { label: 'Besok', days: 1 },
                      { label: '+7 hr', days: 7 },
                      { label: '+1 bln', days: 30 },
                      { label: '+3 bln', days: 90 },
                    ].map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => setScheduledDate(addDaysISO(s.days))}
                        className="px-2 py-0.5 text-[11px] font-medium text-[#3730A3] bg-[#E0E7FF] hover:bg-[#C7D2FE] rounded cursor-pointer"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="date"
                  required
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Vendor / Teknisi
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    placeholder="Nama bengkel / teknisi AC"
                    value={vendor}
                    onChange={(e) => setVendor(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Estimasi Biaya (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={estimatedCost}
                    onChange={(e) => setEstimatedCost(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Catatan Pekerjaan
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  placeholder="Contoh: Cuci unit indoor/outdoor, cek freon, atau ganti oli mesin."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || modalAssets.length === 0 || !assetId}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
