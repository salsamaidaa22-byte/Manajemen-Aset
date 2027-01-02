import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Building2,
  Check,
  ClipboardCheck,
  Clock,
  Edit3,
  ExternalLink,
  HandCoins,
  History,
  Lock,
  LogIn,
  MapPin,
  Package,
  QrCode,
  ShieldCheck,
  User,
  Wrench,
  X,
} from 'lucide-react';
import {
  ASSET_CONDITIONS,
  ASSET_STATUSES,
  CATEGORY_IMAGES,
  type Asset,
  type AssetCondition,
  type AssetStatus,
  type Depot,
  type MaintenanceLog,
  type Transfer,
  type TransferRequestType,
  type UserProfile,
} from '../types';
import type {
  ActivityLog,
  AssetMetaExtra,
  DamageReport,
  LoanRecord,
} from '../types/extended';
import {
  buildAssetQrUrl,
  conditionTextClass,
  extractPicFromNotes,
  formatDateID,
  formatTimestampID,
  statusTextClass,
  transferStatusTextClass,
} from '../lib/format';
import { AssetPhotoCapture } from './AssetPhotoCapture';

export type QRAssetActionTab = 'overview' | 'update' | 'mutasi' | 'opname' | 'riwayat';

interface QRAssetBoxProps {
  asset: Asset;
  depots: Depot[];
  profile: UserProfile | null;
  meta?: AssetMetaExtra;
  defaultUsefulLifeYears?: number;
  transfers?: Transfer[];
  maintenanceLogs?: MaintenanceLog[];
  damages?: DamageReport[];
  loans?: LoanRecord[];
  activities?: ActivityLog[];
  initialTab?: QRAssetActionTab;
  isPublicPreview?: boolean;
  onScanAnother?: () => void;
  onClose?: () => void;
  onRequestLogin?: (desiredAction?: QRAssetActionTab) => void;
  onUpdateAsset?: (
    assetId: string,
    payload: Omit<Asset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    extra: AssetMetaExtra,
  ) => Promise<void>;
  onCreateTransfer?: (payload: {
    requestType: TransferRequestType;
    asset: Asset;
    quantity: number;
    toDepotId: string;
    reason: string;
  }) => Promise<void>;
  onApproveReject?: (
    transfer: Transfer,
    decision: 'Disetujui' | 'Ditolak',
    note: string,
  ) => Promise<void>;
  onOpenOpname?: (asset: Asset) => void;
  onOpenFullApp?: () => void;
}

export function QRAssetBox({
  asset,
  depots,
  profile,
  meta,
  defaultUsefulLifeYears = 5,
  transfers = [],
  maintenanceLogs = [],
  damages = [],
  loans = [],
  activities = [],
  initialTab = 'overview',
  isPublicPreview = false,
  onScanAnother,
  onClose,
  onRequestLogin,
  onUpdateAsset,
  onCreateTransfer,
  onApproveReject,
  onOpenOpname,
  onOpenFullApp,
}: QRAssetBoxProps) {
  const [activeAction, setActiveAction] = useState<QRAssetActionTab>(initialTab);

  // Role permissions
  const isSignedInApproved =
    Boolean(profile) && profile?.role !== 'pending' && profile?.role !== 'rejected';
  const isAdmin = isSignedInApproved && profile?.role === 'admin';
  const isDepotManager = isSignedInApproved && profile?.role === 'depot_manager';
  const canUpdateAsset =
    !isPublicPreview &&
    (isAdmin || (isDepotManager && profile?.assignedDepotId === asset.depotId));
  const canSubmitMutation = !isPublicPreview && (isAdmin || isDepotManager);

  const depotMap = useMemo(() => new Map(depots.map((d) => [d.id, d])), [depots]);
  const depot = depotMap.get(asset.depotId);
  const pic = meta?.picName || extractPicFromNotes(asset.notes) || '';

  // Update form state
  const [editName, setEditName] = useState(asset.name);
  const [editRoom, setEditRoom] = useState(asset.roomOrZone);
  const [editCondition, setEditCondition] = useState<AssetCondition>(asset.condition);
  const [editStatus, setEditStatus] = useState<AssetStatus>(asset.status);
  const [editPic, setEditPic] = useState(pic);
  const [editNotes, setEditNotes] = useState(asset.notes);
  const [editPhoto, setEditPhoto] = useState<string | undefined>(meta?.photoDataUrl);
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Mutation form state
  const otherDepots = useMemo(
    () => depots.filter((d) => d.id !== asset.depotId),
    [depots, asset.depotId],
  );
  const [mutType, setMutType] = useState<TransferRequestType>('Permintaan Stok');
  const [mutToDepotId, setMutToDepotId] = useState(() => {
    if (isDepotManager && profile?.assignedDepotId && profile.assignedDepotId !== asset.depotId) {
      return profile.assignedDepotId;
    }
    return otherDepots[0]?.id || '';
  });
  const [mutQty, setMutQty] = useState(1);
  const [mutReason, setMutReason] = useState('');
  const [savingMut, setSavingMut] = useState(false);
  const [mutMsg, setMutMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [accBusyId, setAccBusyId] = useState<string | null>(null);

  // Related history records
  const relatedTransfers = useMemo(
    () =>
      transfers.filter(
        (t) =>
          t.assetId === asset.id ||
          t.assetCode.toUpperCase() === asset.assetCode.toUpperCase(),
      ),
    [transfers, asset.id, asset.assetCode],
  );
  const relatedMaintenance = useMemo(
    () =>
      maintenanceLogs.filter(
        (m) =>
          m.assetId === asset.id ||
          m.assetCode.toUpperCase() === asset.assetCode.toUpperCase(),
      ),
    [maintenanceLogs, asset.id, asset.assetCode],
  );
  const relatedDamages = useMemo(
    () =>
      damages.filter(
        (d) =>
          d.assetId === asset.id ||
          d.assetCode.toUpperCase() === asset.assetCode.toUpperCase(),
      ),
    [damages, asset.id, asset.assetCode],
  );
  const relatedLoans = useMemo(
    () =>
      loans.filter(
        (l) =>
          l.assetId === asset.id ||
          l.assetCode.toUpperCase() === asset.assetCode.toUpperCase(),
      ),
    [loans, asset.id, asset.assetCode],
  );
  const relatedActivities = useMemo(
    () =>
      activities.filter((act) =>
        act.detail.toUpperCase().includes(asset.assetCode.toUpperCase()),
      ),
    [activities, asset.assetCode],
  );

  const openTransfersForAsset = useMemo(
    () => relatedTransfers.filter((t) => t.status === 'Menunggu Persetujuan'),
    [relatedTransfers],
  );

  const directUrl = buildAssetQrUrl(asset.assetCode);

  async function handleSaveUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!onUpdateAsset || !canUpdateAsset) return;
    if (!editName.trim()) {
      setUpdateMsg({ kind: 'err', text: 'Nama aset tidak boleh kosong.' });
      return;
    }
    setSavingUpdate(true);
    setUpdateMsg(null);
    try {
      await onUpdateAsset(
        asset.id,
        {
          assetCode: asset.assetCode,
          name: editName.trim(),
          category: asset.category,
          brandModel: asset.brandModel,
          serialOrPlate: asset.serialOrPlate,
          depotId: asset.depotId,
          roomOrZone: editRoom.trim(),
          quantity: asset.quantity,
          unit: asset.unit,
          condition: editCondition,
          status: editStatus,
          purchaseDate: asset.purchaseDate,
          purchaseValue: asset.purchaseValue,
          nextServiceDate: asset.nextServiceDate,
          notes: editNotes.trim(),
        },
        {
          usefulLifeYears: meta?.usefulLifeYears ?? defaultUsefulLifeYears,
          salvageValue: meta?.salvageValue ?? 0,
          picName: editPic.trim(),
          warrantyUntil: meta?.warrantyUntil ?? '',
          photoDataUrl: editPhoto,
          action: meta?.action ?? 'None',
        },
      );
      setUpdateMsg({ kind: 'ok', text: 'Perubahan aset berhasil disimpan ke database.' });
    } catch (err) {
      setUpdateMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pembaruan aset.',
      });
    } finally {
      setSavingUpdate(false);
    }
  }

  async function handleSubmitMutation(e: React.FormEvent) {
    e.preventDefault();
    if (!onCreateTransfer || !canSubmitMutation) return;
    if (!mutToDepotId || mutToDepotId === asset.depotId) {
      setMutMsg({ kind: 'err', text: 'Pilih depo tujuan yang berbeda dari depo awal.' });
      return;
    }
    if (mutReason.trim().length < 3) {
      setMutMsg({ kind: 'err', text: 'Tuliskan alasan mutasi minimal 3 karakter.' });
      return;
    }
    setSavingMut(true);
    setMutMsg(null);
    try {
      await onCreateTransfer({
        requestType: mutType,
        asset,
        quantity: Math.max(1, Math.min(asset.quantity, mutQty)),
        toDepotId: mutToDepotId,
        reason: mutReason.trim(),
      });
      setMutReason('');
      setMutQty(1);
      setMutMsg({
        kind: 'ok',
        text: 'Pengajuan mutasi terkirim ke menu Mutasi & transfer dan menunggu ACC Admin Pusat / Manajer Depo.',
      });
    } catch (err) {
      setMutMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengajukan mutasi.',
      });
    } finally {
      setSavingMut(false);
    }
  }

  async function handleDecision(trf: Transfer, decision: 'Disetujui' | 'Ditolak') {
    if (!onApproveReject) return;
    setAccBusyId(trf.id);
    try {
      await onApproveReject(
        trf,
        decision,
        decision === 'Disetujui' ? 'Disetujui melalui Scan QR' : 'Ditolak melalui Scan QR',
      );
    } finally {
      setAccBusyId(null);
    }
  }

  const timelineItems = useMemo(() => {
    const list: Array<{
      id: string;
      sortKey: string;
      dateLabel: string;
      type: 'mutasi' | 'servis' | 'kerusakan' | 'pinjam' | 'aktivitas' | 'perolehan';
      title: string;
      detail: string;
      badge?: string;
    }> = [];

    for (const t of relatedTransfers) {
      const fromName = depotMap.get(t.fromDepotId)?.name || t.fromDepotId;
      const toName = depotMap.get(t.toDepotId)?.name || t.toDepotId;
      const ts = t.createdAt?.toDate?.();
      list.push({
        id: `trf-${t.id}`,
        sortKey: ts ? ts.toISOString() : '0000',
        dateLabel: formatTimestampID(t.createdAt),
        type: 'mutasi',
        title: `Mutasi ${t.transferCode}`,
        detail: `${fromName} → ${toName} (${t.quantity} ${t.unit}) · ${t.reason}`,
        badge: t.status,
      });
    }

    for (const m of relatedMaintenance) {
      list.push({
        id: `mnt-${m.id}`,
        sortKey: `${m.scheduledDate || '0000-00-00'}T12:00:00Z`,
        dateLabel: formatDateID(m.scheduledDate),
        type: 'servis',
        title: `${m.serviceType} · ${m.status}`,
        detail: [m.vendor ? `Vendor: ${m.vendor}` : '', m.notes].filter(Boolean).join(' · ') || 'Perawatan terjadwal',
        badge: m.status,
      });
    }

    for (const d of relatedDamages) {
      list.push({
        id: `dmg-${d.id}`,
        sortKey: `${d.reportDate || '0000-00-00'}T10:00:00Z`,
        dateLabel: formatDateID(d.reportDate),
        type: 'kerusakan',
        title: `Kerusakan (${d.severity})`,
        detail: d.description || d.resolutionNotes || 'Laporan kerusakan aset',
        badge: d.status,
      });
    }

    for (const l of relatedLoans) {
      list.push({
        id: `ln-${l.id}`,
        sortKey: `${l.borrowDate || '0000-00-00'}T09:00:00Z`,
        dateLabel: formatDateID(l.borrowDate),
        type: 'pinjam',
        title: `Peminjaman oleh ${l.borrowerName}`,
        detail: l.returnDate
          ? `Dikembalikan ${formatDateID(l.returnDate)} (${l.returnCondition})`
          : `Jatuh tempo ${formatDateID(l.dueDate)}`,
        badge: l.status,
      });
    }

    for (const act of relatedActivities.slice(0, 10)) {
      list.push({
        id: `act-${act.id}`,
        sortKey: '1999-01-01',
        dateLabel: act.timestamp,
        type: 'aktivitas',
        title: `${act.actor} ${act.action}`,
        detail: act.detail,
        badge: act.module,
      });
    }

    if (asset.purchaseDate) {
      list.push({
        id: 'purchase',
        sortKey: `${asset.purchaseDate}T00:00:00Z`,
        dateLabel: formatDateID(asset.purchaseDate),
        type: 'perolehan',
        title: 'Aset tercatat / perolehan awal',
        detail: `Lokasi awal: ${depot?.name || asset.depotId}${asset.roomOrZone ? ` · ${asset.roomOrZone}` : ''}`,
      });
    }

    return list.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  }, [relatedTransfers, relatedMaintenance, relatedDamages, relatedLoans, relatedActivities, asset.purchaseDate, asset.depotId, asset.roomOrZone, depot?.name, depotMap]);

  return (
    <div className="liquid-glass spotlight-card rounded-2xl overflow-hidden max-w-2xl w-full mx-auto">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-indigo-950 via-indigo-800 to-blue-700 text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-white/20">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-300 to-blue-400 text-indigo-950 flex items-center justify-center shrink-0 shadow-sm ring-1 ring-white/40">
            <QrCode className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-mono text-indigo-200 tracking-wide">
              QR TERDETEKSI · {asset.assetCode}
            </p>
            <h2 className="text-sm sm:text-base font-semibold truncate">{asset.name}</h2>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onScanAnother && (
            <button
              type="button"
              onClick={onScanAnother}
              className="px-3 py-1.5 text-[11px] font-medium bg-white/15 hover:bg-white/25 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Scan Lagi
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="p-1.5 text-indigo-100 hover:text-white rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Asset Card Box */}
      <div className="p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-4">
          {/* Optional Photo */}
          <div className="w-full sm:w-40 h-36 sm:h-36 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center">
            {meta?.photoDataUrl || CATEGORY_IMAGES[asset.category] ? (
              <img
                src={meta?.photoDataUrl || CATEGORY_IMAGES[asset.category]}
                alt={asset.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center text-slate-400">
                <Package className="w-8 h-8 mx-auto mb-1" />
                <span className="text-[10px]">Foto opsional</span>
              </div>
            )}
          </div>

          {/* Core Identity Fields requested by user */}
          <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
            <div className="sm:col-span-2">
              <p className="text-slate-400 text-[11px]">Nama Aset</p>
              <p className="text-sm font-semibold text-slate-900 mt-0.5 leading-snug">
                {asset.name}
              </p>
            </div>
            <div>
              <p className="text-slate-400 text-[11px]">Nomor Aset</p>
              <p className="font-mono font-semibold text-[#3730A3] mt-0.5">
                {asset.assetCode}
              </p>
            </div>
            <div>
              <p className="text-slate-400 text-[11px] flex items-center gap-1">
                <Building2 className="w-3 h-3" /> Depo
              </p>
              <p className="font-medium text-slate-900 mt-0.5">
                {depot?.name || asset.depotId}
              </p>
            </div>
            <div>
              <p className="text-slate-400 text-[11px] flex items-center gap-1">
                <MapPin className="w-3 h-3" /> Lokasi / Ruangan
              </p>
              <p className="font-medium text-slate-800 mt-0.5">
                {asset.roomOrZone || '—'}
              </p>
            </div>
            <div>
              <p className="text-slate-400 text-[11px] flex items-center gap-1">
                <User className="w-3 h-3" /> PIC
              </p>
              <p className="font-medium text-slate-800 mt-0.5 truncate" title={pic || '—'}>
                {pic || '—'}
              </p>
            </div>
            <div>
              <p className="text-slate-400 text-[11px]">Kondisi / Status</p>
              <p className="mt-0.5">
                <span className={`font-semibold ${conditionTextClass(asset.condition)}`}>
                  {asset.condition}
                </span>
                <span className="text-slate-300 mx-1">·</span>
                <span className={statusTextClass(asset.status)}>{asset.status}</span>
              </p>
            </div>
            <div>
              <p className="text-slate-400 text-[11px]">Kategori / Jumlah</p>
              <p className="text-slate-800 mt-0.5 font-medium">
                {asset.category} · <span className="font-mono">{asset.quantity} {asset.unit}</span>
              </p>
            </div>
            <div className="sm:col-span-2 pt-2 border-t border-slate-100">
              <p className="text-slate-400 text-[11px]">Deskripsi Aset</p>
              <p className="text-slate-700 mt-0.5 leading-relaxed">
                {[
                  asset.brandModel ? `Tipe/Merek: ${asset.brandModel}` : '',
                  asset.serialOrPlate ? `SN/Plat: ${asset.serialOrPlate}` : '',
                  asset.notes || '',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Tidak ada deskripsi tambahan.'}
              </p>
            </div>
          </div>
        </div>

        {/* Direct Link indicator */}
        <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-500 truncate font-mono">{directUrl}</span>
          <a
            href={directUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[#3730A3] font-medium hover:underline shrink-0"
          >
            Link <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        {/* 4 Action Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          {[
            { id: 'update' as const, label: 'Update aset', icon: Edit3 },
            { id: 'mutasi' as const, label: 'Mutasi', icon: ArrowLeftRight },
            { id: 'opname' as const, label: 'Opname', icon: ClipboardCheck },
            { id: 'riwayat' as const, label: 'Riwayat Aset', icon: History },
          ].map((btn) => {
            const Icon = btn.icon;
            const active = activeAction === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setActiveAction(btn.id)}
                className={`flex flex-col items-center justify-center gap-1.5 px-3 py-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#3730A3] text-white border-[#3730A3]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-[#3730A3]/40'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#F59E0B]' : 'text-[#3730A3]'}`} />
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>

        {/* Dynamic Action Panel */}
        {activeAction === 'update' && (
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5 text-[#3730A3]" />
                Update Aset
              </h3>
              {!canUpdateAsset && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                  <Lock className="w-3 h-3" /> View Only
                </span>
              )}
            </div>

            {isPublicPreview || !isSignedInApproved ? (
              <div className="p-4 rounded-lg bg-white border border-slate-200 text-center space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Mode <strong>lihat saja</strong>. Hanya <strong>Admin Pusat</strong> dan{' '}
                  <strong>Manajer Depo</strong> yang dapat memperbarui data aset.
                </p>
                {onRequestLogin && (
                  <button
                    type="button"
                    onClick={() => onRequestLogin('update')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Masuk dengan Google
                  </button>
                )}
              </div>
            ) : !canUpdateAsset ? (
              <div className="p-4 rounded-lg bg-white border border-slate-200 text-xs text-slate-600 leading-relaxed">
                Akun Anda hanya memiliki akses <strong>View Only</strong> untuk aset ini.
                Perubahan data hanya dapat dilakukan oleh <strong>Admin Pusat</strong> atau{' '}
                <strong>Manajer Depo</strong> asal aset ({depot?.name || asset.depotId}).
              </div>
            ) : (
              <form onSubmit={handleSaveUpdate} className="space-y-3">
                {updateMsg && (
                  <div
                    className={`p-2.5 rounded-lg text-xs border ${
                      updateMsg.kind === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {updateMsg.text}
                  </div>
                )}

                <AssetPhotoCapture
                  compact
                  label="Foto Aset (opsional)"
                  value={editPhoto}
                  fallbackImage={CATEGORY_IMAGES[asset.category]}
                  onChange={(url) => setEditPhoto(url)}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Nama Aset
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Lokasi / Ruangan
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={editRoom}
                      onChange={(e) => setEditRoom(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      PIC / Penanggung Jawab
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={editPic}
                      onChange={(e) => setEditPic(e.target.value)}
                      placeholder="Contoh: EM00915417 - SAFROJI"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Kondisi
                    </label>
                    <select
                      value={editCondition}
                      onChange={(e) => setEditCondition(e.target.value as AssetCondition)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {ASSET_CONDITIONS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as AssetStatus)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {ASSET_STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Deskripsi / Catatan
                    </label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingUpdate}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    {savingUpdate ? 'Menyimpan...' : 'Simpan Perubahan Aset'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {activeAction === 'mutasi' && (
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-4">
            <div>
              <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#3730A3]" />
                Mutasi Aset Antar DEPO
              </h3>
              <p className="text-[11px] text-slate-500 mt-1">
                Pengajuan otomatis masuk ke menu <strong>Mutasi & transfer</strong>. Aset hanya berpindah setelah mendapat <strong>ACC / persetujuan</strong> dari Admin Pusat atau Manajer Depo.
              </p>
            </div>

            {/* Source Depo & Location */}
            <div className="p-3 rounded-lg bg-white border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[11px] text-slate-400">Depo Awal</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {depot?.name || asset.depotId}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Lokasi Awal</p>
                <p className="font-semibold text-slate-800 mt-0.5">
                  {asset.roomOrZone || '—'}
                </p>
              </div>
            </div>

            {/* Pending Mutation Approvals for this asset */}
            {openTransfersForAsset.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-amber-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Menunggu ACC Persetujuan ({openTransfersForAsset.length})
                </p>
                {openTransfersForAsset.map((trf) => {
                  const canApprove =
                    isAdmin ||
                    (isDepotManager && profile?.assignedDepotId === trf.fromDepotId);
                  return (
                    <div
                      key={trf.id}
                      className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-900">
                          {trf.transferCode}
                        </span>
                        <span className={`font-medium ${transferStatusTextClass(trf.status)}`}>
                          {trf.status}
                        </span>
                      </div>
                      <p className="text-slate-700 flex items-center gap-1.5 flex-wrap">
                        <span>{depotMap.get(trf.fromDepotId)?.name || trf.fromDepotId}</span>
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        <span className="font-semibold">
                          {depotMap.get(trf.toDepotId)?.name || trf.toDepotId}
                        </span>
                        <span className="text-slate-500">({trf.quantity} {trf.unit})</span>
                      </p>
                      <p className="text-[11px] text-slate-600">{trf.reason}</p>
                      {canApprove && onApproveReject && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={accBusyId === trf.id}
                            onClick={() => void handleDecision(trf, 'Disetujui')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3 h-3" /> ACC Mutasi
                          </button>
                          <button
                            type="button"
                            disabled={accBusyId === trf.id}
                            onClick={() => void handleDecision(trf, 'Ditolak')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3 h-3" /> Tolak
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {isPublicPreview || !isSignedInApproved ? (
              <div className="p-4 rounded-lg bg-white border border-slate-200 text-center space-y-3">
                <p className="text-xs text-slate-600">
                  Silakan masuk terlebih dahulu untuk mengajukan atau menyetujui (ACC) mutasi aset.
                </p>
                {onRequestLogin && (
                  <button
                    type="button"
                    onClick={() => onRequestLogin('mutasi')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Masuk dengan Google
                  </button>
                )}
              </div>
            ) : !canSubmitMutation ? (
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-600">
                Pengajuan dan ACC mutasi hanya dapat dilakukan oleh <strong>Admin Pusat</strong> atau{' '}
                <strong>Manajer Depo</strong>.
              </div>
            ) : asset.status !== 'Aktif' ? (
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                Aset saat ini berstatus <strong>{asset.status}</strong> dan belum dapat dimutasi.
              </div>
            ) : (
              <form onSubmit={handleSubmitMutation} className="space-y-3">
                {mutMsg && (
                  <div
                    className={`p-2.5 rounded-lg text-xs border ${
                      mutMsg.kind === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {mutMsg.text}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Depo Tujuan
                    </label>
                    <select
                      required
                      value={mutToDepotId}
                      onChange={(e) => setMutToDepotId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {otherDepots.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Jumlah
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={asset.quantity}
                        value={mutQty}
                        onChange={(e) => setMutQty(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Jenis
                      </label>
                      <select
                        value={mutType}
                        onChange={(e) => setMutType(e.target.value as TransferRequestType)}
                        className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="Permintaan Stok">Permintaan</option>
                        <option value="Transfer Langsung">Transfer</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Alasan / Tujuan Pemindahan
                  </label>
                  <textarea
                    rows={2}
                    required
                    minLength={3}
                    maxLength={300}
                    value={mutReason}
                    onChange={(e) => setMutReason(e.target.value)}
                    placeholder="Contoh: Kebutuhan operasional lapangan di depo tujuan"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingMut}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    {savingMut ? 'Mengirim...' : 'Ajukan Mutasi (Perlu ACC)'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {activeAction === 'opname' && (
          <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/60 text-center space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#E0E7FF] text-[#3730A3] flex items-center justify-center mx-auto">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Opname Aset Fisik</h3>
              <p className="text-xs text-slate-600 mt-1 max-w-md mx-auto leading-relaxed">
                {isPublicPreview || !isSignedInApproved
                  ? 'Menu Opname mengharuskan Anda login terlebih dahulu. Setelah masuk, Anda akan langsung terhubung ke halaman Opname Aset.'
                  : `Catat hasil pengecekan fisik aset ${asset.assetCode} langsung di halaman Opname Aset (depo & kode aset akan dipilih otomatis).`}
              </p>
            </div>
            {isPublicPreview || !isSignedInApproved ? (
              onRequestLogin && (
                <button
                  type="button"
                  onClick={() => onRequestLogin('opname')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  Masuk dengan Google untuk Opname
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => onOpenOpname?.(asset)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4" />
                Lanjut ke Opname Aset
              </button>
            )}
          </div>
        )}

        {activeAction === 'riwayat' && (
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-[#3730A3]" />
                Riwayat Aset (Mutasi, Servis, Perbaikan)
              </h3>
              <span className="text-[11px] font-mono text-slate-500">
                {timelineItems.length} catatan
              </span>
            </div>

            {isPublicPreview && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex flex-wrap items-center justify-between gap-2">
                <span>Masuk untuk memuat riwayat mutasi, servis, dan perbaikan real-time dari server.</span>
                {onRequestLogin && (
                  <button
                    type="button"
                    onClick={() => onRequestLogin('riwayat')}
                    className="font-semibold underline cursor-pointer"
                  >
                    Masuk
                  </button>
                )}
              </div>
            )}

            {timelineItems.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">
                Belum ada riwayat mutasi, servis, atau perbaikan tercatat untuk aset ini.
              </p>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {timelineItems.map((item) => {
                  const iconMap = {
                    mutasi: { Icon: ArrowLeftRight, cls: 'bg-[#E0E7FF] text-[#3730A3]' },
                    servis: { Icon: Wrench, cls: 'bg-amber-50 text-amber-700' },
                    kerusakan: { Icon: AlertTriangle, cls: 'bg-orange-50 text-orange-700' },
                    pinjam: { Icon: HandCoins, cls: 'bg-sky-50 text-sky-700' },
                    aktivitas: { Icon: Clock, cls: 'bg-slate-100 text-slate-600' },
                    perolehan: { Icon: Package, cls: 'bg-emerald-50 text-emerald-700' },
                  }[item.type];
                  const ItemIcon = iconMap.Icon;
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-lg bg-white border border-slate-200 flex items-start gap-3"
                    >
                      <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${iconMap.cls}`}>
                        <ItemIcon className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                          <span className="text-[10px] font-mono text-slate-400">
                            {item.dateLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                          {item.detail}
                        </p>
                        {item.badge && (
                          <span className="inline-block mt-1 text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            {item.badge}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {isPublicPreview && onOpenFullApp && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">Inventaris.Aset · DEPO Terintegrasi</span>
            <button
              type="button"
              onClick={onOpenFullApp}
              className="font-semibold text-[#3730A3] hover:underline cursor-pointer"
            >
              Buka Aplikasi Utama →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
