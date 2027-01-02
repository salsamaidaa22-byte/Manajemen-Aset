import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Database,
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
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ASSET_ACTIONS,
  ASSET_CATEGORIES,
  ASSET_CONDITIONS,
  ASSET_STATUSES,
  CATEGORY_IMAGES,
  type Asset,
  type AssetAction,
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
  actionSelectClass,
  buildAssetQrUrl,
  conditionTextClass,
  exportAssetsToCsv,
  extractPicFromNotes,
  formatDateID,
  formatRupiah,
  generateCode,
  isDateUpcomingOrOverdue,
  statusTextClass,
} from '../lib/format';
import type { NavTab } from './Sidebar';
import { AssetPhotoCapture } from './AssetPhotoCapture';
import { ImportAssetsModal } from './ImportAssetsModal';
import type { ImportAssetRow } from '../services/firestoreService';
import { useFlyToCard } from './GlassEffects';

interface AssetsViewProps {
  assets: Asset[];
  depots: Depot[];
  profile: UserProfile;
  assetMeta: Record<string, AssetMetaExtra>;
  settings: AppSettings;
  initialDepotFilter?: string;
  initialCategoryFilter?: string;
  initialStatusFilter?: string;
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
  onUpdateAssetAction?: (assetId: string, action: AssetAction) => void;
  onScheduleMaintenance?: (asset: Asset) => void;
  onImportAssets?: (rows: ImportAssetRow[]) => Promise<void>;
  onSyncSpreadsheetDatabase?: () => Promise<void>;
  spreadsheetSyncProgress?: { done: number; total: number } | null;
}

function emptyAssetForm(defaultDepotId: string, prefix: string, defaultLifeYears: number) {
  return {
    assetCode: generateCode(prefix || 'AST'),
    name: '',
    category: 'Peralatan IT' as AssetCategory,
    brandModel: '',
    serialOrPlate: '',
    depotId: defaultDepotId,
    roomOrZone: '',
    quantity: 1,
    unit: 'Unit',
    condition: 'Baik-Digunakan' as AssetCondition,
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
    action: 'None' as AssetAction,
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
      <p className="text-[10px] font-semibold tracking-wide text-[#3730A3] mb-2">
        {settings.orgName.trim()
          ? `${settings.orgName.trim().split(' ')[0].toUpperCase()} · ${depot?.code || asset.depotId}`
          : depot?.code || asset.depotId}
      </p>
      <QRCodeSVG
        value={buildAssetQrUrl(asset.assetCode)}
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
      {f.pic && (meta?.picName || extractPicFromNotes(asset.notes)) && (
        <p className="text-[10px] text-slate-500">
          PIC: {meta?.picName || extractPicFromNotes(asset.notes)}
        </p>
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
  initialStatusFilter = 'all',
  openCreateTrigger = 0,
  inspectAssetId = null,
  onClearInspectAsset,
  onCreateAsset,
  onUpdateAsset,
  onDeleteAsset,
  onStartTransfer,
  onQuickNavigate,
  onSaveAssetPhoto,
  onUpdateAssetAction,
  onScheduleMaintenance,
  onImportAssets,
  onSyncSpreadsheetDatabase,
  spreadsheetSyncProgress,
}: AssetsViewProps) {
  const { fly } = useFlyToCard();
  const [search, setSearch] = useState('');
  const [depotFilter, setDepotFilter] = useState(initialDepotFilter);
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryFilter);
  const [conditionFilter, setConditionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 50;

  const [showModal, setShowModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [form, setForm] = useState(() =>
    emptyAssetForm(
      depots[0]?.id || profile.assignedDepotId || 'depo-sby',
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
        ? (depotFilter !== 'all' ? depotFilter : depots[0]?.id || 'depo-sby')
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
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      const picText = (assetMeta[a.id]?.picName || extractPicFromNotes(a.notes)).toLowerCase();
      return (
        a.assetCode.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.brandModel.toLowerCase().includes(q) ||
        a.serialOrPlate.toLowerCase().includes(q) ||
        a.roomOrZone.toLowerCase().includes(q) ||
        picText.includes(q)
      );
    });
  }, [assets, assetMeta, search, depotFilter, categoryFilter, conditionFilter, statusFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, depotFilter, categoryFilter, conditionFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const paginatedRows = useMemo(
    () => filtered.slice(pageStart, pageStart + PAGE_SIZE),
    [filtered, pageStart],
  );

  function canEditAsset(a: Asset): boolean {
    if (isAdmin) return true;
    return profile.role === 'depot_manager' && a.depotId === profile.assignedDepotId;
  }

  function openCreate() {
    setEditing(null);
    const defaultDepot = isAdmin
      ? (depotFilter !== 'all' ? depotFilter : depots[0]?.id || 'depo-sby')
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
      picName: meta?.picName || extractPicFromNotes(a.notes),
      warrantyUntil: meta?.warrantyUntil ?? '',
      photoDataUrl: meta?.photoDataUrl,
      action: meta?.action ?? 'None',
    });
    setFormError('');
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const missing: string[] = [];
    if (!form.assetCode.trim()) missing.push('Kode aset');
    if (!form.name.trim()) missing.push('Nama aset');
    if (!form.category) missing.push('Kategori');
    if (!form.depotId) missing.push('Depo');
    if (!form.roomOrZone.trim()) missing.push('Ruangan');
    if (!Number.isFinite(Number(form.quantity)) || Number(form.quantity) < 1) {
      missing.push('Jumlah (minimal 1)');
    }
    if (!form.status) missing.push('Status');
    if (!form.condition) missing.push('Kondisi');
    if (!form.picName.trim()) missing.push('PIC');

    if (missing.length > 0) {
      setFormError(`Kolom wajib belum lengkap: ${missing.join(', ')}.`);
      return;
    }

    setSaving(true);
    setFormError('');
    const corePayload: Omit<Asset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
      assetCode: form.assetCode.trim(),
      name: form.name.trim(),
      category: form.category,
      brandModel: form.brandModel,
      serialOrPlate: form.serialOrPlate,
      depotId: form.depotId,
      roomOrZone: form.roomOrZone.trim(),
      quantity: Math.max(1, Number(form.quantity)),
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
      action: form.action,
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
      <div className="liquid-glass spotlight-card rounded-2xl p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode aset, nama, merek, SN/plat, ruangan, atau PIC..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-white/85 rounded-xl bg-white/80 backdrop-blur-md focus:outline-none focus:ring-2 focus:ring-indigo-500/30 shadow-[inset_0_1px_2px_rgba(49,46,129,0.06)]"
            />
          </div>

          <select
            value={depotFilter}
            onChange={(e) => setDepotFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-white/85 rounded-xl bg-white/80 backdrop-blur-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 shadow-[inset_0_1px_2px_rgba(49,46,129,0.06)]"
          >
            <option value="all">Semua Depo ({depots.length})</option>
            {depots.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-white/85 rounded-xl bg-white/80 backdrop-blur-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 shadow-[inset_0_1px_2px_rgba(49,46,129,0.06)]"
          >
            <option value="all">Semua Kategori</option>
            {ASSET_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={conditionFilter}
            onChange={(e) => setConditionFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-white/85 rounded-xl bg-white/80 backdrop-blur-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 shadow-[inset_0_1px_2px_rgba(49,46,129,0.06)]"
          >
            <option value="all">Semua Kondisi</option>
            {ASSET_CONDITIONS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-white/85 rounded-xl bg-white/80 backdrop-blur-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 shadow-[inset_0_1px_2px_rgba(49,46,129,0.06)]"
          >
            <option value="all">Semua Status</option>
            {ASSET_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Menampilkan {filtered.length === 0 ? 0 : pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, filtered.length)} dari {filtered.length} aset
            {filtered.length !== assets.length ? ` (total ${assets.length})` : ''} · klik baris untuk detail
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
              onClick={() => exportAssetsToCsv(filtered, depots, assetMeta)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>
            {isAdmin && onSyncSpreadsheetDatabase && (
              <button
                type="button"
                disabled={Boolean(spreadsheetSyncProgress)}
                onClick={() => void onSyncSpreadsheetDatabase()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#3730A3] bg-[#E0E7FF] hover:bg-[#C7D2FE] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                {spreadsheetSyncProgress
                  ? `Menyinkronkan ${spreadsheetSyncProgress.done}/${spreadsheetSyncProgress.total}...`
                  : 'Sinkronkan 1.262 Aset'}
              </button>
            )}
            {isAdmin && onImportAssets && (
              <button
                type="button"
                onClick={() => setShowImport(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Excel / CSV
              </button>
            )}
            {canCreate && depots.length > 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium liquid-btn rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Catat Aset Baru
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Glossy Bubble Data Grid */}
      <div className="no-print">
        <div className="overflow-x-auto pb-2 px-0.5">
          <table className="glossy-bubble-table text-left">
            <thead>
              <tr className="glossy-bubble-head text-xs font-semibold text-indigo-950/85">
                <th className="py-3 px-4 whitespace-nowrap">Kode & Aset</th>
                <th className="py-3 px-4 whitespace-nowrap">Kategori</th>
                <th className="py-3 px-4 whitespace-nowrap">Depo & Ruangan</th>
                <th className="py-3 px-4 whitespace-nowrap">PIC</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Stok</th>
                <th className="py-3 px-4 whitespace-nowrap">Kondisi / Status</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Nilai Buku</th>
                <th className="py-3 px-4 whitespace-nowrap">Servis Berikut</th>
                <th className="py-3 px-4 whitespace-nowrap">Tindakan</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {filtered.length === 0 ? (
                <tr className="glossy-bubble-row">
                  <td colSpan={10} className="py-12 px-4 text-center text-indigo-900/60">
                    Tidak ada aset yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((a) => {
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
                      className="glossy-bubble-row cursor-pointer"
                    >
                      <td className="py-3.5 px-4 min-w-[235px]">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-2xl overflow-hidden border border-white/95 bg-gradient-to-br from-indigo-100 to-white shrink-0 flex items-center justify-center glossy-thumb">
                            {meta?.photoDataUrl || CATEGORY_IMAGES[a.category] ? (
                              <img
                                src={meta?.photoDataUrl || CATEGORY_IMAGES[a.category]}
                                alt={a.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package className="w-4 h-4 text-indigo-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-indigo-950 leading-snug truncate">{a.name}</p>
                            <p className="text-xs text-indigo-700/80 mt-0.5 font-mono tabular-nums">
                              {a.assetCode}
                              {a.serialOrPlate ? ` · ${a.serialOrPlate}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                        <span className="font-medium text-indigo-950">{a.category}</span>
                        {a.brandModel && (
                          <span className="block text-slate-500 truncate max-w-[140px]">
                            {a.brandModel}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                        <span className="font-semibold text-indigo-950">{depot?.name || depot?.city || a.depotId}</span>
                        <span className="block text-slate-500 truncate max-w-[160px]">
                          {a.roomOrZone || '—'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 max-w-[175px]">
                        {(() => {
                          const pic = meta?.picName || extractPicFromNotes(a.notes);
                          return pic ? (
                            <span className="block truncate font-medium text-slate-800" title={pic}>
                              {pic}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right font-mono tabular-nums text-xs text-indigo-950 font-semibold">
                        {a.quantity} <span className="font-sans font-normal text-slate-500">{a.unit}</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-semibold ${conditionTextClass(a.condition)}`}>
                            {a.condition}
                          </span>
                          <span className="text-indigo-300">·</span>
                          <span className={statusTextClass(a.status)}>{a.status}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right text-xs">
                        <span className="font-mono tabular-nums font-semibold text-indigo-950">
                          {formatRupiah(dep.bookValue)}
                        </span>
                        <span className="block font-mono tabular-nums text-[10px] text-indigo-600/75">
                          {dep.percentRemaining}% dari perolehan
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums text-xs">
                        <span
                          className={
                            serviceFlag === 'overdue'
                              ? 'text-red-700 font-semibold'
                              : serviceFlag === 'soon'
                                ? 'text-amber-700 font-semibold'
                                : 'text-slate-500'
                          }
                        >
                          {formatDateID(a.nextServiceDate)}
                        </span>
                      </td>
                      <td
                        className="py-3.5 px-4 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          aria-label={`Tindakan untuk ${a.name}`}
                          value={meta?.action || 'None'}
                          onChange={(e) =>
                            onUpdateAssetAction?.(a.id, e.target.value as AssetAction)
                          }
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-xl border focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] ${actionSelectClass(
                            meta?.action || 'None',
                          )}`}
                        >
                          {ASSET_ACTIONS.map((act) => (
                            <option key={act} value={act} className="bg-white text-slate-800">
                              {act}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td
                        className="py-3.5 px-4 whitespace-nowrap text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setQrAsset(a)}
                            title="Lihat / Cetak Label QR"
                            className="p-2 text-indigo-700 hover:text-indigo-950 rounded-xl cursor-pointer glossy-action-btn"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                          {canCreate && a.status === 'Aktif' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                fly({
                                  sourceEl: e.currentTarget,
                                  targetId: 'fly-target-transfers',
                                  label: a.assetCode,
                                });
                                onStartTransfer(a);
                              }}
                              title="Ajukan Transfer / Permintaan Stok"
                              className="p-2 text-indigo-700 hover:text-blue-700 rounded-xl cursor-pointer glossy-action-btn"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canEditAsset(a) && (
                            <button
                              type="button"
                              onClick={() => openEdit(a)}
                              title="Edit Aset"
                              className="p-2 text-slate-600 hover:text-indigo-950 rounded-xl cursor-pointer glossy-action-btn"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canEditAsset(a) && (
                            <button
                              type="button"
                              onClick={() => setDeletingAsset(a)}
                              title="Pindahkan ke Arsip"
                              className="p-2 text-red-500 hover:text-red-700 rounded-xl cursor-pointer glossy-action-btn"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
        {totalPages > 1 && (
          <div className="mt-2 liquid-glass rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-indigo-950/75 font-mono tabular-nums">
              Halaman {safePage} dari {totalPages} ({filtered.length} aset)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl glossy-action-btn text-indigo-950 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl glossy-action-btn text-indigo-950 disabled:opacity-40 cursor-pointer"
              >
                Berikutnya
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Asset Detail Modal (Matches Reference Video) */}
      {detailAsset && detailDep && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <div className="min-w-0">
                <p className="text-xs font-mono text-[#3730A3] font-semibold">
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
                      {depotMap.get(detailAsset.depotId)?.name || depotMap.get(detailAsset.depotId)?.city || detailAsset.depotId}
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
                    <p className="text-slate-400">PIC / Penanggung Jawab</p>
                    <p className="font-medium text-slate-800 mt-0.5">
                      {detailMeta?.picName || extractPicFromNotes(detailAsset.notes) || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Tindakan</p>
                    <select
                      value={detailMeta?.action || 'None'}
                      onChange={(e) =>
                        onUpdateAssetAction?.(detailAsset.id, e.target.value as AssetAction)
                      }
                      className={`mt-0.5 px-2.5 py-1 text-xs font-medium rounded-lg border focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25 cursor-pointer ${actionSelectClass(
                        detailMeta?.action || 'None',
                      )}`}
                    >
                      {ASSET_ACTIONS.map((act) => (
                        <option key={act} value={act} className="bg-white text-slate-800">
                          {act}
                        </option>
                      ))}
                    </select>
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer"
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
                    <p className="text-xl font-semibold font-mono tabular-nums text-[#3730A3] mt-0.5">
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
                      className="h-full bg-[#3730A3] rounded-full transition-all"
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
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Ubah data
                    </button>
                  )}
                </div>
                {canEditAsset(detailAsset) && (
                  <button
                    type="button"
                    onClick={() => setDeletingAsset(detailAsset)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Pindahkan ke Arsip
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

              <p className="text-[11px] text-slate-500">
                Kolom bertanda <span className="text-red-600 font-semibold">*</span> wajib diisi.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kode Aset <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editing && !isAdmin)}
                    maxLength={32}
                    value={form.assetCode}
                    onChange={(e) => setForm({ ...form, assetCode: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Aset <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="Contoh: AC Split Inverter 2 PK"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kategori <span className="text-red-600">*</span>
                  </label>
                  <select
                    required
                    disabled={Boolean(editing && !isAdmin)}
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as AssetCategory })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
                  >
                    {!ASSET_CATEGORIES.includes(form.category) && (
                      <option value={form.category}>{form.category}</option>
                    )}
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
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {String(form.category).toLowerCase().includes('kendaraan') ? 'Plat Nomor' : 'No. Seri / Batch'}
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    placeholder={String(form.category).toLowerCase().includes('kendaraan') ? 'B 1234 XYZ' : 'SN-2026-001'}
                    value={form.serialOrPlate}
                    onChange={(e) => setForm({ ...form, serialOrPlate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Lokasi Depo <span className="text-red-600">*</span>
                  </label>
                  <select
                    required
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Ruangan / Zona <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    placeholder="Ruang Admin Lt. 2 / Bay 1"
                    value={form.roomOrZone}
                    onChange={(e) => setForm({ ...form, roomOrZone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jumlah <span className="text-red-600">*</span>
                  </label>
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kondisi <span className="text-red-600">*</span>
                  </label>
                  <select
                    required
                    value={form.condition}
                    onChange={(e) => setForm({ ...form, condition: e.target.value as AssetCondition })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {!ASSET_CONDITIONS.includes(form.condition) && (
                      <option value={form.condition}>{form.condition}</option>
                    )}
                    {ASSET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status <span className="text-red-600">*</span>
                  </label>
                  <select
                    required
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    PIC / Penanggung Jawab <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    placeholder="Contoh: EM00915417 - SAFROJI"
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
                  className="px-4 py-2 text-sm font-medium text-white bg-[#3730A3] hover:bg-[#312E81] disabled:opacity-60 rounded-lg cursor-pointer"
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
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer"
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
            <h3 className="text-base font-semibold text-slate-900 mb-2">Pindahkan ke Arsip?</h3>
            <p className="text-sm text-slate-600 mb-5">
              Entri <span className="font-medium text-slate-900">{deletingAsset.name}</span> ({deletingAsset.assetCode}) akan dipindahkan ke menu <span className="font-medium text-slate-900">Arsip</span>. Data masih bisa dipulihkan dalam <span className="font-medium text-slate-900">30 hari</span> sebelum terhapus permanen otomatis.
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
                Pindahkan ke Arsip
              </button>
            </div>
          </div>
        </div>
      )}
      {onImportAssets && (
        <ImportAssetsModal
          open={showImport}
          depots={depots}
          onClose={() => setShowImport(false)}
          onImport={onImportAssets}
        />
      )}
    </div>
  );
}
