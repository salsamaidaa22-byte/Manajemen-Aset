import { useMemo, useState } from 'react';
import { ArrowRight, Edit3, MapPin, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import type { Asset, Depot } from '../types';
import { formatCompactRupiah, formatNumber } from '../lib/format';
import { SEED_DEPOTS } from '../lib/seedData';
import { ScrollReveal, SpotlightCard } from './GlassEffects';

interface DepotsViewProps {
  depots: Depot[];
  assets: Asset[];
  isAdmin: boolean;
  onInspectDepot: (depotId: string) => void;
  onSaveDepot: (
    depotId: string | null,
    payload: {
      code: string;
      name: string;
      region: string;
      city: string;
      managerName: string;
      address: string;
      capacityTarget: number;
      isActive: boolean;
    },
  ) => Promise<void>;
  onSyncMasterDepots?: () => Promise<void>;
  onDeleteDepot?: (depot: Depot) => Promise<void>;
}

const EMPTY_FORM = {
  code: '',
  name: '',
  region: '',
  city: '',
  managerName: '',
  address: '',
  capacityTarget: 80,
  isActive: true,
};

export function DepotsView({
  depots,
  assets,
  isAdmin,
  onInspectDepot,
  onSaveDepot,
  onSyncMasterDepots,
  onDeleteDepot,
}: DepotsViewProps) {
  const canonicalIds = useMemo(() => new Set(SEED_DEPOTS.map((d) => d.id)), []);
  const [editing, setEditing] = useState<Depot | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [formError, setFormError] = useState('');

  const depotStats = useMemo(() => {
    const map = new Map<
      string,
      { units: number; value: number; entries: number; byCat: Record<string, number> }
    >();
    for (const d of depots) {
      map.set(d.id, { units: 0, value: 0, entries: 0, byCat: {} });
    }
    for (const a of assets) {
      const bucket = map.get(a.depotId);
      if (!bucket) continue;
      bucket.entries += 1;
      bucket.units += a.quantity;
      bucket.value += a.purchaseValue;
      bucket.byCat[a.category] = (bucket.byCat[a.category] || 0) + a.quantity;
    }
    return map;
  }, [depots, assets]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setShowModal(true);
  }

  function openEdit(d: Depot) {
    setEditing(d);
    setForm({
      code: d.code,
      name: d.name,
      region: d.region,
      city: d.city,
      managerName: d.managerName,
      address: d.address,
      capacityTarget: d.capacityTarget,
      isActive: d.isActive,
    });
    setFormError('');
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim() || !form.city.trim()) {
      setFormError('Kode, nama depo, dan kota wajib diisi.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await onSaveDepot(editing?.id || null, form);
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data depo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">
            Pantau kapasitas penyimpanan, nilai inventaris, dan penanggung jawab di setiap lokasi depo.
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onSyncMasterDepots && (
              <button
                type="button"
                disabled={syncing}
                onClick={async () => {
                  setSyncing(true);
                  try {
                    await onSyncMasterDepots();
                  } finally {
                    setSyncing(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-indigo-800 bg-white/75 backdrop-blur-md border border-indigo-200/70 hover:bg-white disabled:opacity-60 rounded-xl transition-all cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Menyinkronkan...' : 'Terapkan 9 DEPO Spreadsheet'}
              </button>
            )}
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium liquid-btn rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Depo
            </button>
          </div>
        )}
      </div>

      {depots.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <MapPin className="w-7 h-7 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800">Belum ada lokasi depo terdaftar</p>
          <p className="text-xs text-slate-500 mt-1">Tambahkan lokasi depo pertama atau muat data contoh dari Ringkasan.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {depots.map((d, idx) => {
            const st = depotStats.get(d.id) || { units: 0, value: 0, entries: 0, byCat: {} };
            const pct = Math.min(100, Math.round((st.units / Math.max(1, d.capacityTarget)) * 100));
            const delay = (idx % 5) as 0 | 1 | 2 | 3 | 4;
            return (
              <ScrollReveal key={d.id} delay={delay}>
                <SpotlightCard
                  liquid
                  className="p-5 flex flex-col justify-between h-full transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-slate-500">
                        {d.code} · {d.isActive ? 'Aktif' : 'Nonaktif'}
                      </p>
                      <h3 className="text-base font-semibold text-slate-900 mt-0.5 truncate">
                        {d.name}
                      </h3>
                    </div>
                    {isAdmin && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(d)}
                          title="Edit depo"
                          className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {onDeleteDepot && !canonicalIds.has(d.id) && (
                          <button
                            type="button"
                            onClick={() => void onDeleteDepot(d)}
                            title="Hapus depo duplikat"
                            className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 min-h-[2.25rem]">
                    {d.address || `${d.city}, ${d.region}`}
                  </p>

                  <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-slate-500">Unit Aset</p>
                      <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                        {formatNumber(st.units)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Estimasi Nilai</p>
                      <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                        {formatCompactRupiah(st.value)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3.5">
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                      <span>Kapasitas</span>
                      <span className="font-mono tabular-nums">
                        {st.units}/{d.capacityTarget} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 bg-indigo-100/80 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-600 to-blue-500 rounded-full transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3.5 text-xs text-slate-600 space-y-0.5">
                    <p className="truncate">PJ: {d.managerName}</p>
                    <p className="truncate">
                      {Object.entries(st.byCat).length > 0
                        ? Object.entries(st.byCat)
                            .slice(0, 3)
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(' · ')
                        : 'Belum ada aset'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onInspectDepot(d.id)}
                  className="mt-4 pt-3 border-t border-indigo-200/50 w-full flex items-center justify-between text-xs font-medium text-indigo-800 hover:text-indigo-950 cursor-pointer"
                >
                  <span>Lihat inventaris depo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </SpotlightCard>
              </ScrollReveal>
            );
          })}
        </div>
      )}

      {/* Create / Edit Depot Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? 'Ubah Lokasi Depo' : 'Tambah Lokasi Depo Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kode Depo</label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    placeholder="DPO-YGY"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25 focus:border-[#3730A3]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nama Depo</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    placeholder="Depo Yogyakarta"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25 focus:border-[#3730A3]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kota</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25 focus:border-[#3730A3]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Wilayah / Provinsi</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={form.region}
                    onChange={(e) => setForm({ ...form, region: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25 focus:border-[#3730A3]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Penanggung Jawab</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.managerName}
                    onChange={(e) => setForm({ ...form, managerName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25 focus:border-[#3730A3]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Target Kapasitas (Unit)</label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    required
                    value={form.capacityTarget}
                    onChange={(e) => setForm({ ...form, capacityTarget: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25 focus:border-[#3730A3]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Lengkap</label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25 focus:border-[#3730A3]"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="rounded border-slate-300 text-[#3730A3]"
                />
                Depo beroperasi aktif
              </label>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#3730A3] hover:bg-[#312E81] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Depo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
