import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  Download,
  Edit3,
  HandCoins,
  MapPinOff,
  Package,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ASSET_CATEGORIES,
  ASSET_CONDITIONS,
  ASSET_STATUSES,
  CATEGORY_IMAGES,
  type Asset,
  type AssetCategory,
  type AssetCondition,
  type AssetStatus,
  type Depot,
  type UserProfile,
} from '../types';
import {
  calculateBookValue,
  type AppSettings,
  type AssetMetaExtra,
} from '../types/extended';
import {
  conditionTextClass,
  exportAssetsToCsv,
  formatDateID,
  formatRupiah,
  generateCode,
  isDateUpcomingOrOverdue,
  statusTextClass,
} from '../lib/format';
import type { NavTab } from './Sidebar';
import { AssetPhotoCapture } from './AssetPhotoCapture';

interface AssetsViewProps {
  assets: Asset[];
  depots: Depot[];
  profile: UserProfile;
  assetMeta: Record<string, AssetMetaExtra>;
  settings: AppSettings;
  initialDepotFilter?: string;
  initialCategoryFilter?: string;
  openCreateTrigger?: number;
  inspectAssetId?: string | null;
  onClearInspectAsset?: () => void;
  onCreateAsset: (
    payload: Omit<Asset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    extra: AssetMetaExtra,
  ) => Promise<void>;
  onUpdateAsset: (
    assetId: string,
    payload: Omit<Asset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    extra: AssetMetaExtra,
  ) => Promise<void>;
  onDeleteAsset: (assetId: string) => Promise<void>;
  onStartTransfer: (asset: Asset) => void;
  onQuickNavigate?: (tab: NavTab) => void;
  onSaveAssetPhoto?: (assetId: string, photoDataUrl: string | undefined) => void;
  onScheduleMaintenance?: (asset: Asset) => void;
}

function emptyAssetForm(defaultDepotId: string, prefix: string, defaultLifeYears: number) {
  return {
    assetCode: generateCode(prefix || 'AST'),
    name: '',
    category: 'AC' as AssetCategory,
    brandModel: '',
    serialOrPlate: '',
    depotId: defaultDepotId,
    roomOrZone: '',
    quantity: 1,
    unit: 'Unit',
    condition: 'Baik' as AssetCondition,
    status: 'Aktif' as AssetStatus,
    purchaseDate: new Date().toISOString().slice(0, 10),
    purchaseValue: 0,
    nextServiceDate: '',
    notes: '',
    usefulLifeYears: defaultLifeYears,
    salvageValue: 0,
    picName: '',
    warrantyUntil: '',
    photoDataUrl: undefined as string | undefined,
  };
}

function QRLabelCard({
  asset,
  depot,
  meta,
  settings,
  qrSize = 112,
}: {
  asset: Asset;
  depot?: Depot;
  meta?: AssetMetaExtra;
  settings: AppSettings;
  qrSize?: number;
}) {
  const f = settings.qrFields;
  return (
    <div className="border border-slate-300 rounded-lg p-3.5 inline-flex flex-col items-center bg-white text-center break-inside-avoid">
      <p className="text-[10px] font-semibold tracking-wide text-[#0E4D57] mb-2">
        {settings.orgName.split(' ')[0].toUpperCase()} · {depot?.code || asset.depotId}
      </p>
      <QRCodeSVG
        value={`DEPOASET|${asset.assetCode}|${asset.depotId}|${asset.name}`}
        size={qrSize}
        level="M"
      />
      <p className="text-xs font-mono font-semibold text-slate-900 mt-2">
        {asset.assetCode}
      </p>
      <p className="text-[11px] font-medium text-slate-800 max-w-[180px] leading-snug mt-0.5">
        {asset.name}
      </p>
      {f.category && (
        <p className="text-[10px] text-slate-500 mt-0.5">{asset.category}</p>
      )}
      {f.location && (
        <p className="text-[10px] text-slate-500">
          {depot?.city || asset.depotId}
          {asset.roomOrZone ? ` · ${asset.roomOrZone}` : ''}
        </p>
      )}
      {(f.brand || f.model) && asset.brandModel && (
        <p className="text-[10px] text-slate-500 truncate max-w-[180px]">{asset.brandModel}</p>
      )}
      {f.serial && asset.serialOrPlate && (
        <p className="text-[10px] font-mono text-slate-600">{asset.serialOrPlate}</p>
      )}
      {f.price && (
        <p className="text-[10px] font-mono text-slate-700">{formatRupiah(asset.purchaseValue)}</p>
      )}
      {f.condition && (
        <p className="text-[10px] font-medium text-slate-700">Kondisi: {asset.condition}</p>
      )}
      {f.pic && meta?.picName && (
        <p className="text-[10px] text-slate-500">PJ: {meta.picName}</p>
      )}
      {f.purchaseDate && asset.purchaseDate && (
        <p className="text-[10px] font-mono text-slate-500">Beli: {formatDateID(asset.purchaseDate)}</p>
      )}
      {f.warrantyUntil && meta?.warrantyUntil && (
        <p className="text-[10px] font-mono text-slate-500">Garansi: {formatDateID(meta.warrantyUntil)}</p>
      )}
    </div>
  );
}

export function AssetsView({
  assets,
  depots,
  profile,
  assetMeta,
  settings,
  initialDepotFilter = 'all',
  initialCategoryFilter = 'all',
  openCreateTrigger = 0,
  inspectAssetId = null,
  onClearInspectAsset,
  onCreateAsset,
  onUpdateAsset,
  onDeleteAsset,
  onStartTransfer,
  onQuickNavigate,
  onSaveAssetPhoto,
  onScheduleMaintenance,
}: AssetsViewProps) {
  const [search, setSearch] = useState('');
  const [depotFilter, setDepotFilter] = useState(initialDepotFilter);
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryFilter);
  const [conditionFilter, setConditionFilter] = useState('all');

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [form, setForm] = useState(() =>
    emptyAssetForm(
      depots[0]?.id || profile.assignedDepotId || 'depo-jkt',
      settings.assetCodePrefix,
      settings.defaultUsefulLifeYears,
    ),
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [detailAsset, setDetailAsset] = useState<Asset | null>(null);
  const [qrAsset, setQrAsset] = useState<Asset | null>(null);
  const [showBulkQr, setShowBulkQr] = useState(false);
  const [deletingAsset, setDeletingAsset] = useState<Asset | null>(null);

  const isAdmin = profile.role === 'admin';
  const canCreate = isAdmin || profile.role === 'depot_manager';

  const depotMap = useMemo(() => new Map(depots.map((d) => [d.id, d])), [depots]);

  useEffect(() => {
    if (openCreateTrigger > 0 && canCreate && depots.length > 0) {
      setEditing(null);
      const defaultDepot = isAdmin
        ? (depotFilter !== 'all' ? depotFilter : depots[0]?.id || 'depo-jkt')
        : profile.assignedDepotId;
      setForm(emptyAssetForm(defaultDepot, settings.assetCodePrefix, settings.defaultUsefulLifeYears));
      setFormError('');
      setShowModal(true);
    }
  }, [openCreateTrigger, canCreate, depots, isAdmin, depotFilter, profile.assignedDepotId, settings.assetCodePrefix, settings.defaultUsefulLifeYears]);

  useEffect(() => {
    if (inspectAssetId) {
      const target = assets.find((a) => a.id === inspectAssetId);
      if (target) {
        setDetailAsset(target);
      }
      onClearInspectAsset?.();
    }
  }, [inspectAssetId, assets, onClearInspectAsset]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (depotFilter !== 'all' && a.depotId !== depotFilter) return false;
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (conditionFilter !== 'all' && a.condition !== conditionFilter) return false;
      if (!q) return true;
      return (
        a.assetCode.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.brandModel.toLowerCase().includes(q) ||
        a.serialOrPlate.toLowerCase().includes(q) ||
        a.roomOrZone.toLowerCase().includes(q)
      );
    });
  }, [assets, search, depotFilter, categoryFilter, conditionFilter]);

  function canEditAsset(a: Asset): boolean {
    if (isAdmin) return true;
    return profile.role === 'depot_manager' && a.depotId === profile.assignedDepotId;
  }

  function openCreate() {
    setEditing(null);
    const defaultDepot = isAdmin
      ? (depotFilter !== 'all' ? depotFilter : depots[0]?.id || 'depo-jkt')
      : profile.assignedDepotId;
    setForm(emptyAssetForm(defaultDepot, settings.assetCodePrefix, settings.defaultUsefulLifeYears));
    setFormError('');
    setShowModal(true);
  }

  function openEdit(a: Asset) {
    const meta = assetMeta[a.id];
    setDetailAsset(null);
    setEditing(a);
    setForm({
      assetCode: a.assetCode,
      name: a.name,
      category: a.category,
      brandModel: a.brandModel,
      serialOrPlate: a.serialOrPlate,
      depotId: a.depotId,
      roomOrZone: a.roomOrZone,
      quantity: a.quantity,
      unit: a.unit,
      condition: a.condition,
      status: a.status,
      purchaseDate: a.purchaseDate,
      purchaseValue: a.purchaseValue,
      nextServiceDate: a.nextServiceDate,
      notes: a.notes,
      usefulLifeYears: meta?.usefulLifeYears ?? settings.defaultUsefulLifeYears,
      salvageValue: meta?.salvageValue ?? 0,
      picName: meta?.picName ?? '',
      warrantyUntil: meta?.warrantyUntil ?? '',
      photoDataUrl: meta?.photoDataUrl,
    });
    setFormError('');
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.depotId) {
      setFormError('Nama aset dan lokasi depo wajib diisi.');
      return;
    }
    setSaving(true);
    setFormError('');
    const corePayload: Omit<Asset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
      assetCode: form.assetCode,
      name: form.name,
      category: form.category,
      brandModel: form.brandModel,
      serialOrPlate: form.serialOrPlate,
      depotId: form.depotId,
      roomOrZone: form.roomOrZone,
      quantity: form.quantity,
      unit: form.unit,
      condition: form.condition,
      status: form.status,
      purchaseDate: form.purchaseDate,
      purchaseValue: form.purchaseValue,
      nextServiceDate: form.nextServiceDate,
      notes: form.notes,
    };
    const extra: AssetMetaExtra = {
      usefulLifeYears: Math.max(1, Number(form.usefulLifeYears) || settings.defaultUsefulLifeYears),
      salvageValue: Math.max(0, Number(form.salvageValue) || 0),
      picName: form.picName.trim(),
      warrantyUntil: form.warrantyUntil,
      photoDataUrl: form.photoDataUrl,
    };
    try {
      if (editing) {
        await onUpdateAsset(editing.id, corePayload, extra);
      } else {
        await onCreateAsset(corePayload, extra);
      }
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan aset.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deletingAsset) return;
    await onDeleteAsset(deletingAsset.id);
    setDeletingAsset(null);
    setDetailAsset(null);
  }

  const detailMeta = detailAsset ? assetMeta[detailAsset.id] : undefined;
  const detailDep = detailAsset
    ? calculateBookValue(
        detailAsset.purchaseValue,
        detailAsset.purchaseDate,
        detailMeta?.usefulLifeYears ?? settings.defaultUsefulLifeYears,
        detailMeta?.salvageValue ?? 0,
      )
    : null;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode aset, nama, merek, SN, atau plat nomor..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D57]/25 focus:border-[#0E4D57]"
            />
          </div>

          <select
            value={depotFilter}
            onChange={(e) => setDepotFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0E4D57]/25"
          >
            <option value="all">Semua Depo ({depots.length})</option>
            {depots.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0E4D57]/25"
          >
            <option value="all">Semua Kategori</option>
            {ASSET_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={conditionFilter}
            onChange={(e) => setConditionFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0E4D57]/25"
          >
            <option value="all">Semua Kondisi</option>
            {ASSET_CONDITIONS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Menampilkan {filtered.length} dari {assets.length} entri aset · klik baris untuk detail & penyusutan
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => setShowBulkQr(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak label ({filtered.length})
            </button>
            <button
              type="button"
              onClick={() => exportAssetsToCsv(filtered, depots)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>
            {canCreate && depots.length > 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Catat Aset Baru
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Data Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">Kode & Aset</th>
                <th className="py-3 px-4 whitespace-nowrap">Kategori</th>
                <th className="py-3 px-4 whitespace-nowrap">Depo & Ruangan</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Stok</th>
                <th className="py-3 px-4 whitespace-nowrap">Kondisi / Status</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Nilai Buku</th>
                <th className="py-3 px-4 whitespace-nowrap">Servis Berikut</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center text-slate-500">
                    Tidak ada aset yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filtered.map((a) => {
                  const depot = depotMap.get(a.depotId);
                  const serviceFlag = isDateUpcomingOrOverdue(a.nextServiceDate);
                  const meta = assetMeta[a.id];
                  const dep = calculateBookValue(
                    a.purchaseValue,
                    a.purchaseDate,
                    meta?.usefulLifeYears ?? settings.defaultUsefulLifeYears,
                    meta?.salvageValue ?? 0,
                  );
                  return (
                    <tr
                      key={a.id}
                      onClick={() => setDetailAsset(a)}
                      className="hover:bg-[#E6F0F2]/35 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 min-w-[230px]">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center">
                            {meta?.photoDataUrl || CATEGORY_IMAGES[a.category] ? (
                              <img
                                src={meta?.photoDataUrl || CATEGORY_IMAGES[a.category]}
                                alt={a.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 leading-snug truncate">{a.name}</p>
                            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                              {a.assetCode}
                              {a.serialOrPlate ? ` · ${a.serialOrPlate}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700 text-xs">
                        {a.category}
                        {a.brandModel && (
                          <span className="block text-slate-400 truncate max-w-[140px]">
                            {a.brandModel}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        <span className="font-medium text-slate-800">{depot?.city || a.depotId}</span>
                        <span className="block text-slate-500 truncate max-w-[160px]">
                          {a.roomOrZone || '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right font-mono tabular-nums text-xs text-slate-900">
                        {a.quantity} <span className="font-sans text-slate-500">{a.unit}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        <span className={`font-medium ${conditionTextClass(a.condition)}`}>
                          {a.condition}
                        </span>
                        <span className="text-slate-300 mx-1">·</span>
                        <span className={statusTextClass(a.status)}>{a.status}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right text-xs">
                        <span className="font-mono tabular-nums font-medium text-slate-900">
                          {formatRupiah(dep.bookValue)}
                        </span>
                        <span className="block font-mono tabular-nums text-[10px] text-slate-400">
                          {dep.percentRemaining}% dari perolehan
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums text-xs">
                        <span
                          className={
                            serviceFlag === 'overdue'
                              ? 'text-red-700 font-medium'
                              : serviceFlag === 'soon'
                                ? 'text-amber-700 font-medium'
                                : 'text-slate-500'
                          }
                        >
                          {formatDateID(a.nextServiceDate)}
                        </span>
                      </td>
                      <td
                        className="py-3 px-4 whitespace-nowrap text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setQrAsset(a)}
                            title="Lihat / Cetak Label QR"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                          {canCreate && a.status === 'Aktif' && (
                            <button
                              type="button"
                              onClick={() => onStartTransfer(a)}
                              title="Ajukan Transfer / Permintaan Stok"
                              className="p-1.5 text-slate-500 hover:text-[#0E4D57] hover:bg-[#E6F0F2] rounded-md cursor-pointer"
                            >
                              <ArrowLeftRight className="w-4 h-4" />
                            </button>
                          )}
                          {canEditAsset(a) && (
                            <button
                              type="button"
                              onClick={() => openEdit(a)}
                              title="Edit Aset"
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeletingAsset(a)}
                              title="Hapus Aset"
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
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
      </div>

      {/* Asset Detail Modal (Matches Reference Video) */}
      {detailAsset && detailDep && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <div className="min-w-0">
                <p className="text-xs font-mono text-[#0E4D57] font-semibold">
                  {detailAsset.assetCode}
                </p>
                <h3 className="text-base font-semibold text-slate-900 truncate">
                  {detailAsset.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailAsset(null)}
                className="p-1 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Top overview */}
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="w-full sm:w-44 shrink-0 space-y-2">
                  <div className="w-full h-32 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                    {detailMeta?.photoDataUrl || CATEGORY_IMAGES[detailAsset.category] ? (
                      <img
                        src={detailMeta?.photoDataUrl || CATEGORY_IMAGES[detailAsset.category]}
                        alt={detailAsset.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-8 h-8 text-slate-400" />
                    )}
                  </div>
                  {canEditAsset(detailAsset) && onSaveAssetPhoto && (
                    <AssetPhotoCapture
                      compact
                      value={detailMeta?.photoDataUrl}
                      fallbackImage={CATEGORY_IMAGES[detailAsset.category]}
                      onChange={(dataUrl) => onSaveAssetPhoto(detailAsset.id, dataUrl)}
                    />
                  )}
                </div>
                <div className="flex-1 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                  <div>
                    <p className="text-slate-400">Kategori</p>
                    <p className="font-medium text-slate-900 mt-0.5">{detailAsset.category}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Depo & Ruangan</p>
                    <p className="font-medium text-slate-900 mt-0.5">
                      {depotMap.get(detailAsset.depotId)?.city || detailAsset.depotId}
                      {detailAsset.roomOrZone ? ` · ${detailAsset.roomOrZone}` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Kondisi / Status</p>
                    <p className="mt-0.5">
                      <span className={`font-semibold ${conditionTextClass(detailAsset.condition)}`}>
                        {detailAsset.condition}
                      </span>
                      <span className="text-slate-300 mx-1">·</span>
                      <span className={statusTextClass(detailAsset.status)}>{detailAsset.status}</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Stok / Merek</p>
                    <p className="font-medium text-slate-900 mt-0.5 font-mono tabular-nums">
                      {detailAsset.quantity} {detailAsset.unit}
                      {detailAsset.brandModel ? ` · ${detailAsset.brandModel}` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">No. Seri / Plat</p>
                    <p className="font-mono text-slate-800 mt-0.5">{detailAsset.serialOrPlate || '—'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Penanggung Jawab</p>
                    <p className="font-medium text-slate-800 mt-0.5">
                      {detailMeta?.picName || depotMap.get(detailAsset.depotId)?.managerName || '—'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Quick lifecycle actions */}
              <div className="flex flex-wrap gap-2">
                {canCreate && detailAsset.status === 'Aktif' && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailAsset;
                      setDetailAsset(null);
                      onStartTransfer(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Mutasi
                  </button>
                )}
                {onQuickNavigate && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setDetailAsset(null);
                        onQuickNavigate('loans');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      <HandCoins className="w-3.5 h-3.5" />
                      Pinjamkan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailAsset;
                        setDetailAsset(null);
                        if (onScheduleMaintenance) {
                          onScheduleMaintenance(target);
                        } else {
                          onQuickNavigate('maintenance');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      + Jadwalkan perawatan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDetailAsset(null);
                        onQuickNavigate('damages');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100 rounded-lg cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Lapor kerusakan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDetailAsset(null);
                        onQuickNavigate('losses');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer"
                    >
                      <MapPinOff className="w-3.5 h-3.5" />
                      Lapor kehilangan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDetailAsset(null);
                        onQuickNavigate('disposals');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      Usulkan penghapusan
                    </button>
                  </>
                )}
              </div>

              {/* Straight-line Depreciation Progress Card */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500">Nilai buku saat ini (garis lurus)</p>
                    <p className="text-xl font-semibold font-mono tabular-nums text-[#0E4D57] mt-0.5">
                      {formatRupiah(detailDep.bookValue)}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="text-slate-500">Harga perolehan</p>
                    <p className="font-mono tabular-nums font-medium text-slate-900">
                      {formatRupiah(detailDep.purchaseValue)}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0E4D57] rounded-full transition-all"
                      style={{ width: `${detailDep.percentRemaining}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 mt-1.5 font-mono tabular-nums">
                    <span>Sisa nilai {detailDep.percentRemaining}%</span>
                    <span>
                      Susut {formatRupiah(detailDep.monthlyDepreciation)}/bln · {detailDep.elapsedMonths}/{detailDep.totalMonths} bln
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div>
                    <p className="text-slate-400">Tgl beli</p>
                    <p className="font-mono text-slate-800">{formatDateID(detailAsset.purchaseDate)}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Umur ekonomis</p>
                    <p className="font-mono text-slate-800">{detailDep.usefulLifeYears} tahun</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Nilai sisa</p>
                    <p className="font-mono text-slate-800">{formatRupiah(detailDep.salvageValue)}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Garansi sampai</p>
                    <p className="font-mono text-slate-800">
                      {detailMeta?.warrantyUntil ? formatDateID(detailMeta.warrantyUntil) : '—'}
                    </p>
                  </div>
                </div>
              </div>

              {detailAsset.notes && (
                <div className="text-xs text-slate-600">
                  <p className="font-medium text-slate-800 mb-0.5">Catatan</p>
                  <p className="leading-relaxed">{detailAsset.notes}</p>
                </div>
              )}

              {/* Bottom footer buttons */}
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailAsset;
                      setDetailAsset(null);
                      setQrAsset(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Label QR
                  </button>
                  {canEditAsset(detailAsset) && (
                    <button
                      type="button"
                      onClick={() => openEdit(detailAsset)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Ubah data
                    </button>
                  )}
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setDeletingAsset(detailAsset)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus permanen
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Asset Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? 'Ubah Data Aset' : 'Catat Aset Baru'}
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

              <AssetPhotoCapture
                label="Foto / Gambar Aset"
                value={form.photoDataUrl}
                fallbackImage={CATEGORY_IMAGES[form.category]}
                onChange={(dataUrl) => setForm({ ...form, photoDataUrl: dataUrl })}
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kode Aset</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editing && !isAdmin)}
                    maxLength={32}
                    value={form.assetCode}
                    onChange={(e) => setForm({ ...form, assetCode: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0E4D57]/25"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nama Aset</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="Contoh: AC Split Inverter 2 PK"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D57]/25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kategori</label>
                  <select
                    disabled={Boolean(editing && !isAdmin)}
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as AssetCategory })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
                  >
                    {ASSET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Merek / Model</label>
                  <input
                    type="text"
                    maxLength={100}
                    placeholder="Daikin / Isuzu / Lenovo"
                    value={form.brandModel}
                    onChange={(e) => setForm({ ...form, brandModel: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D57]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {form.category === 'Kendaraan' ? 'Plat Nomor' : 'No. Seri / Batch'}
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    placeholder={form.category === 'Kendaraan' ? 'B 1234 XYZ' : 'SN-2026-001'}
                    value={form.serialOrPlate}
                    onChange={(e) => setForm({ ...form, serialOrPlate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-[#0E4D57]/25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lokasi Depo</label>
                  <select
                    disabled={!isAdmin}
                    value={form.depotId}
                    onChange={(e) => setForm({ ...form, depotId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
                  >
                    {depots.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Ruangan / Zona</label>
                  <input
                    type="text"
                    maxLength={80}
                    placeholder="Ruang Admin Lt. 2 / Bay 1"
                    value={form.roomOrZone}
                    onChange={(e) => setForm({ ...form, roomOrZone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D57]/25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Jumlah</label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    required
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Satuan</label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    placeholder="Unit / Set"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kondisi</label>
                  <select
                    value={form.condition}
                    onChange={(e) => setForm({ ...form, condition: e.target.value as AssetCondition })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {ASSET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as AssetStatus })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {ASSET_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Beli</label>
                  <input
                    type="date"
                    disabled={Boolean(editing && !isAdmin)}
                    value={form.purchaseDate}
                    onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nilai Perolehan (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    disabled={Boolean(editing && !isAdmin)}
                    value={form.purchaseValue}
                    onChange={(e) => setForm({ ...form, purchaseValue: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Jadwal Servis Berikut</label>
                  <input
                    type="date"
                    value={form.nextServiceDate}
                    onChange={(e) => setForm({ ...form, nextServiceDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              {/* Extended fields: Depreciation, PIC, Warranty */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Umur Ekonomis (thn)</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={form.usefulLifeYears}
                    onChange={(e) => setForm({ ...form, usefulLifeYears: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nilai Sisa (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.salvageValue}
                    onChange={(e) => setForm({ ...form, salvageValue: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Penanggung Jawab</label>
                  <input
                    type="text"
                    maxLength={80}
                    placeholder="Nama PIC"
                    value={form.picName}
                    onChange={(e) => setForm({ ...form, picName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Garansi Sampai</label>
                  <input
                    type="date"
                    value={form.warrantyUntil}
                    onChange={(e) => setForm({ ...form, warrantyUntil: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Catatan</label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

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
                  className="px-4 py-2 text-sm font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Tambahkan Aset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single QR Label Modal */}
      {qrAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6 text-center">
            <div className="flex items-center justify-between mb-4 no-print">
              <h3 className="text-sm font-semibold text-slate-900">Label QR Aset</h3>
              <button
                type="button"
                onClick={() => setQrAsset(null)}
                className="p-1 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <QRLabelCard
              asset={qrAsset}
              depot={depotMap.get(qrAsset.depotId)}
              meta={assetMeta[qrAsset.id]}
              settings={settings}
              qrSize={156}
            />
            <div className="mt-5 flex items-center justify-center gap-2 no-print">
              <button
                type="button"
                onClick={() => setQrAsset(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Label
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Print QR Labels Modal */}
      {showBulkQr && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4 no-print sticky top-0 bg-white pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Cetak Label QR Massal ({filtered.length} aset)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kolom yang dicetak mengikuti pengaturan di menu Pengaturan → Label QR aset.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Sekarang
                </button>
                <button
                  type="button"
                  onClick={() => setShowBulkQr(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 justify-items-center">
              {filtered.map((a) => (
                <QRLabelCard
                  key={a.id}
                  asset={a}
                  depot={depotMap.get(a.depotId)}
                  meta={assetMeta[a.id]}
                  settings={settings}
                  qrSize={96}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deletingAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-2">Hapus Aset?</h3>
            <p className="text-sm text-slate-600 mb-5">
              Entri <span className="font-medium text-slate-900">{deletingAsset.name}</span> ({deletingAsset.assetCode}) akan dihapus permanen dari sistem.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingAsset(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
              >
                Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
