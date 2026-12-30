import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  PackageCheck,
  Plus,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type {
  Asset,
  Depot,
  Transfer,
  TransferRequestType,
  UserProfile,
} from '../types';
import { formatTimestampID, transferStatusTextClass } from '../lib/format';

interface TransfersViewProps {
  transfers: Transfer[];
  assets: Asset[];
  depots: Depot[];
  profile: UserProfile;
  presetAsset?: Asset | null;
  onClearPresetAsset: () => void;
  onCreateTransfer: (payload: {
    requestType: TransferRequestType;
    asset: Asset;
    quantity: number;
    toDepotId: string;
    reason: string;
  }) => Promise<void>;
  onApproveReject: (transfer: Transfer, decision: 'Disetujui' | 'Ditolak', note: string) => Promise<void>;
  onShip: (transfer: Transfer, shippingRef: string, asset?: Asset) => Promise<void>;
  onReceive: (transfer: Transfer, note: string, asset?: Asset) => Promise<void>;
  onDelete: (transferId: string) => Promise<void>;
}

type FilterKey = 'all' | 'pending' | 'active' | 'done';

export function TransfersView({
  transfers,
  assets,
  depots,
  profile,
  presetAsset,
  onClearPresetAsset,
  onCreateTransfer,
  onApproveReject,
  onShip,
  onReceive,
  onDelete,
}: TransfersViewProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [showCreate, setShowCreate] = useState(Boolean(presetAsset));
  const [requestType, setRequestType] = useState<TransferRequestType>('Permintaan Stok');
  const [selectedAssetId, setSelectedAssetId] = useState(presetAsset?.id || '');
  const [quantity, setQuantity] = useState(1);
  const [toDepotId, setToDepotId] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Workflow action modal
  const [actionState, setActionState] = useState<{
    transfer: Transfer;
    mode: 'approve' | 'reject' | 'ship' | 'receive';
  } | null>(null);
  const [actionInput, setActionInput] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const isAdmin = profile.role === 'admin';
  const canCreate = isAdmin || profile.role === 'depot_manager';

  const depotMap = useMemo(() => new Map(depots.map((d) => [d.id, d])), [depots]);
  const assetMap = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets]);

  const transferableAssets = useMemo(
    () => assets.filter((a) => a.status === 'Aktif' && a.quantity >= 1),
    [assets],
  );

  const chosenAsset = assetMap.get(selectedAssetId || presetAsset?.id || '');

  const filteredTransfers = useMemo(() => {
    return transfers.filter((t) => {
      if (filter === 'pending') return t.status === 'Menunggu Persetujuan';
      if (filter === 'active') return t.status === 'Disetujui' || t.status === 'Dalam Pengiriman';
      if (filter === 'done') return t.status === 'Diterima' || t.status === 'Ditolak';
      return true;
    });
  }, [transfers, filter]);

  useEffect(() => {
    if (!presetAsset) return;
    setSelectedAssetId(presetAsset.id);
    setQuantity(1);
    const defaultDest =
      !isAdmin && presetAsset.depotId !== profile.assignedDepotId
        ? profile.assignedDepotId
        : depots.find((d) => d.id !== presetAsset.depotId)?.id || '';
    setToDepotId(defaultDest);
    setReason('');
    setFormError('');
    setRequestType('Permintaan Stok');
    setShowCreate(true);
  }, [presetAsset, depots, isAdmin, profile.assignedDepotId]);

  const counts = useMemo(
    () => ({
      all: transfers.length,
      pending: transfers.filter((t) => t.status === 'Menunggu Persetujuan').length,
      active: transfers.filter((t) => t.status === 'Disetujui' || t.status === 'Dalam Pengiriman').length,
      done: transfers.filter((t) => t.status === 'Diterima' || t.status === 'Ditolak').length,
    }),
    [transfers],
  );

  function openNewModal(asset?: Asset) {
    const initialAsset = asset || transferableAssets[0];
    setSelectedAssetId(initialAsset?.id || '');
    setQuantity(1);
    const defaultDest =
      !isAdmin && initialAsset && initialAsset.depotId !== profile.assignedDepotId
        ? profile.assignedDepotId
        : depots.find((d) => d.id !== initialAsset?.depotId)?.id || '';
    setToDepotId(defaultDest);
    setReason('');
    setFormError('');
    setRequestType('Permintaan Stok');
    setShowCreate(true);
  }

  function closeCreate() {
    setShowCreate(false);
    onClearPresetAsset();
  }

  function canApproveOrShip(t: Transfer): boolean {
    if (isAdmin) return true;
    return profile.role === 'depot_manager' && t.fromDepotId === profile.assignedDepotId;
  }

  function canReceive(t: Transfer): boolean {
    if (isAdmin) return true;
    return profile.role === 'depot_manager' && t.toDepotId === profile.assignedDepotId;
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    const asset = assetMap.get(selectedAssetId || presetAsset?.id || '');
    if (!asset) {
      setFormError('Pilih aset yang akan ditransfer terlebih dahulu.');
      return;
    }
    if (!toDepotId || toDepotId === asset.depotId) {
      setFormError('Depo tujuan harus berbeda dengan depo asal aset.');
      return;
    }
    if (quantity < 1 || quantity > asset.quantity) {
      setFormError(`Jumlah harus antara 1 sampai ${asset.quantity} ${asset.unit}.`);
      return;
    }
    if (reason.trim().length < 3) {
      setFormError('Tuliskan alasan permintaan/transfer minimal 3 karakter.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      await onCreateTransfer({
        requestType,
        asset,
        quantity,
        toDepotId,
        reason,
      });
      closeCreate();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal membuat pengajuan.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleActionConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!actionState) return;
    setActionBusy(true);
    try {
      const { transfer, mode } = actionState;
      const sourceAsset = assetMap.get(transfer.assetId);
      if (mode === 'approve') {
        await onApproveReject(transfer, 'Disetujui', actionInput || 'Disetujui untuk dikirim.');
      } else if (mode === 'reject') {
        await onApproveReject(transfer, 'Ditolak', actionInput || 'Stok belum dapat dipindahkan.');
      } else if (mode === 'ship') {
        await onShip(transfer, actionInput || `SJ-${transfer.transferCode}`, sourceAsset);
      } else if (mode === 'receive') {
        await onReceive(transfer, actionInput || 'Diterima dalam kondisi baik.', sourceAsset);
      }
      setActionState(null);
      setActionInput('');
    } finally {
      setActionBusy(false);
    }
  }

  const effectiveShowCreate = showCreate || Boolean(presetAsset);

  return (
    <div className="space-y-4">
      {/* Header controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
          {(
            [
              { key: 'all', label: `Semua (${counts.all})` },
              { key: 'pending', label: `Menunggu (${counts.pending})` },
              { key: 'active', label: `Proses / Kirim (${counts.active})` },
              { key: 'done', label: `Selesai / Ditolak (${counts.done})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {canCreate && transferableAssets.length > 0 && depots.length >= 2 && (
          <button
            type="button"
            onClick={() => openNewModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Ajukan Permintaan / Transfer
          </button>
        )}
      </div>

      {/* Transfers List */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
        {filteredTransfers.length === 0 ? (
          <div className="p-12 text-center">
            <Truck className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">Belum ada riwayat transfer pada filter ini</p>
            <p className="text-xs text-slate-500 mt-1">
              Ajukan permintaan stok dari depo lain atau kirim transfer langsung antar 8 depo.
            </p>
          </div>
        ) : (
          filteredTransfers.map((t) => {
            const fromDepot = depotMap.get(t.fromDepotId);
            const toDepot = depotMap.get(t.toDepotId);
            return (
              <div key={t.id} className="p-5 hover:bg-slate-50/50 transition-colors">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="font-mono font-medium text-slate-700">{t.transferCode}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500">{t.requestType}</span>
                      <span className="text-slate-300">·</span>
                      <span className={`font-semibold ${transferStatusTextClass(t.status)}`}>
                        {t.status}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-slate-900">
                      {t.assetName}{' '}
                      <span className="font-mono font-normal text-slate-500 text-xs">
                        ({t.quantity} {t.unit} · {t.assetCode})
                      </span>
                    </h3>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                      <span className="font-medium">{fromDepot?.name || t.fromDepotId}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-medium">{toDepot?.name || t.toDepotId}</span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      Alasan: {t.reason}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>Pengaju: {t.requesterName}</span>
                      <span>Dibuat: {formatTimestampID(t.createdAt)}</span>
                      {t.shippingRef && (
                        <span className="font-mono text-slate-700">Surat Jalan: {t.shippingRef}</span>
                      )}
                      {t.approverNote && <span>Catatan Persetujuan: {t.approverNote}</span>}
                      {t.receivedNote && <span className="text-emerald-700">Penerimaan: {t.receivedNote}</span>}
                    </div>
                  </div>

                  {/* Role-aware workflow actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {t.status === 'Menunggu Persetujuan' && canApproveOrShip(t) && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActionInput('');
                            setActionState({ transfer: t, mode: 'approve' });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionInput('');
                            setActionState({ transfer: t, mode: 'reject' });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Tolak
                        </button>
                      </>
                    )}

                    {t.status === 'Disetujui' && canApproveOrShip(t) && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionInput('');
                          setActionState({ transfer: t, mode: 'ship' });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        Kirim Barang
                      </button>
                    )}

                    {t.status === 'Dalam Pengiriman' && canReceive(t) && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionInput('');
                          setActionState({ transfer: t, mode: 'receive' });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        Konfirmasi Terima
                      </button>
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onDelete(t.id)}
                        title="Hapus riwayat transfer"
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create Transfer Modal */}
      {effectiveShowCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Ajukan Permintaan / Transfer Antar Depo
              </h3>
              <button
                type="button"
                onClick={closeCreate}
                className="p-1 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Jenis Pengajuan</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Permintaan Stok', 'Transfer Langsung'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setRequestType(type)}
                      className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        requestType === type
                          ? 'bg-[#E6F0F2] border-[#0E4D57] text-[#0E4D57]'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Pilih Aset / Stok Sumber</label>
                <select
                  required
                  value={selectedAssetId || presetAsset?.id || ''}
                  onChange={(e) => {
                    setSelectedAssetId(e.target.value);
                    setQuantity(1);
                    const nextAsset = assetMap.get(e.target.value);
                    if (nextAsset && toDepotId === nextAsset.depotId) {
                      setToDepotId(depots.find((d) => d.id !== nextAsset.depotId)?.id || '');
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">— Pilih aset aktif —</option>
                  {transferableAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      [{depotMap.get(a.depotId)?.city || a.depotId}] {a.name} — tersedia {a.quantity} {a.unit}
                    </option>
                  ))}
                </select>
              </div>

              {chosenAsset && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  Depo Asal:{' '}
                  <span className="font-semibold text-slate-900">
                    {depotMap.get(chosenAsset.depotId)?.name || chosenAsset.depotId}
                  </span>{' '}
                  · Stok Tersedia:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {chosenAsset.quantity} {chosenAsset.unit}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Jumlah Kirim</label>
                  <input
                    type="number"
                    min={1}
                    max={chosenAsset?.quantity || 1}
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Depo Tujuan</label>
                  <select
                    required
                    value={toDepotId}
                    onChange={(e) => setToDepotId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">— Pilih depo tujuan —</option>
                    {depots
                      .filter((d) => d.id !== chosenAsset?.depotId)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.city})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Alasan / Kebutuhan</label>
                <textarea
                  rows={3}
                  required
                  maxLength={300}
                  placeholder="Contoh: Penambahan staf baru di depo tujuan atau penggantian unit rusak."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeCreate}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {submitting ? 'Mengirim...' : 'Kirim Pengajuan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Action Modal (Approve / Reject / Ship / Receive) */}
      {actionState && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-1">
              {actionState.mode === 'approve' && 'Setujui Transfer Stok'}
              {actionState.mode === 'reject' && 'Tolak Permintaan Transfer'}
              {actionState.mode === 'ship' && 'Catat Pengiriman & Surat Jalan'}
              {actionState.mode === 'receive' && 'Konfirmasi Penerimaan Aset'}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {actionState.transfer.transferCode} · {actionState.transfer.assetName} ({actionState.transfer.quantity} {actionState.transfer.unit})
            </p>
            <form onSubmit={handleActionConfirm} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {actionState.mode === 'ship' ? 'Nomor Surat Jalan / Referensi Kurir' : 'Catatan'}
                </label>
                <input
                  type="text"
                  maxLength={actionState.mode === 'ship' ? 100 : 300}
                  placeholder={
                    actionState.mode === 'ship'
                      ? 'Contoh: SJ-JKT-PLB-091 / JNE Trucking'
                      : actionState.mode === 'receive'
                        ? 'Kondisi barang lengkap dan baik'
                        : 'Tambahkan catatan singkat...'
                  }
                  value={actionInput}
                  onChange={(e) => setActionInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D57]/25"
                />
              </div>
              {actionState.mode === 'receive' && (
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3 leading-relaxed">
                  Konfirmasi penerimaan akan otomatis memindahkan atau memecah stok aset ke depo tujuan di inventaris.
                </p>
              )}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActionState(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className={`px-4 py-2 text-xs font-medium text-white rounded-lg cursor-pointer disabled:opacity-60 ${
                    actionState.mode === 'reject'
                      ? 'bg-red-700 hover:bg-red-800'
                      : actionState.mode === 'receive'
                        ? 'bg-emerald-700 hover:bg-emerald-800'
                        : 'bg-[#0E4D57] hover:bg-[#0A3A42]'
                  }`}
                >
                  {actionBusy ? 'Memproses...' : 'Konfirmasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
