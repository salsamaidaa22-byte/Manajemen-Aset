import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  ClipboardCheck,
  Clock,
  HandCoins,
  MapPinOff,
  Plus,
  QrCode,
  Search,
  X,
} from 'lucide-react';
import { ASSET_CONDITIONS, type Asset, type AssetCondition, type Depot } from '../types';
import type {
  ActivityLog,
  DamageReport,
  DisposalRequest,
  LoanRecord,
  LossReport,
  OpnameItemResult,
  OpnameSession,
} from '../types/extended';
import { conditionTextClass, formatDateID, formatRupiah } from '../lib/format';

function getDepotCity(depots: Depot[], id: string): string {
  return depots.find((d) => d.id === id)?.city || id;
}

/* ==================== 1. PEMINJAMAN ==================== */
export function LoansView({
  loans,
  assets,
  depots,
  onCreateLoan,
  onReturnLoan,
}: {
  loans: LoanRecord[];
  assets: Asset[];
  depots: Depot[];
  onCreateLoan: (payload: Omit<LoanRecord, 'id' | 'returnDate' | 'returnCondition' | 'status'>) => void;
  onReturnLoan: (loanId: string, condition: 'Baik' | 'Rusak Ringan' | 'Rusak Berat', notes: string) => void;
}) {
  const [tab, setTab] = useState<'active' | 'overdue' | 'history'>('active');
  const [showCreate, setShowCreate] = useState(false);
  const [returning, setReturning] = useState<LoanRecord | null>(null);
  const [returnCond, setReturnCond] = useState<'Baik' | 'Rusak Ringan' | 'Rusak Berat'>('Baik');
  const [returnNotes, setReturnNotes] = useState('');

  const [assetId, setAssetId] = useState('');
  const [borrowerName, setBorrowerName] = useState('');
  const [contact, setContact] = useState('');
  const [borrowDate, setBorrowDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  );
  const [notes, setNotes] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const activeLoans = useMemo(() => loans.filter((l) => l.status === 'Dipinjam'), [loans]);
  const overdueLoans = useMemo(
    () => activeLoans.filter((l) => l.dueDate && l.dueDate < today),
    [activeLoans, today],
  );
  const historyLoans = useMemo(() => loans.filter((l) => l.status === 'Dikembalikan'), [loans]);
  const list = tab === 'active' ? activeLoans : tab === 'overdue' ? overdueLoans : historyLoans;

  const availableAssets = useMemo(() => assets.filter((a) => a.status === 'Aktif'), [assets]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const asset = availableAssets.find((a) => a.id === assetId);
    if (!asset || !borrowerName.trim()) return;
    onCreateLoan({
      assetId: asset.id,
      assetCode: asset.assetCode,
      assetName: asset.name,
      depotId: asset.depotId,
      borrowerName: borrowerName.trim(),
      contact: contact.trim(),
      borrowDate,
      dueDate,
      notes: notes.trim(),
    });
    setShowCreate(false);
    setBorrowerName('');
    setContact('');
    setNotes('');
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {[
            { k: 'active', label: `Sedang dipinjam (${activeLoans.length})` },
            { k: 'overdue', label: `Terlambat (${overdueLoans.length})` },
            { k: 'history', label: `Riwayat (${historyLoans.length})` },
          ].map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setTab(t.k as typeof tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                tab === t.k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setAssetId(availableAssets[0]?.id || '');
            setShowCreate(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Pinjamkan aset
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {list.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            <HandCoins className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            Tidak ada data peminjaman pada tab ini.
          </div>
        ) : (
          list.map((l) => {
            const isOverdue = l.status === 'Dipinjam' && l.dueDate < today;
            return (
              <div key={l.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 text-sm">{l.assetName}</span>
                    <span className="font-mono text-slate-500">{l.assetCode}</span>
                    {isOverdue && (
                      <span className="text-red-700 font-semibold">· Terlambat</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">
                    Dipinjam oleh <strong className="text-slate-900">{l.borrowerName}</strong>
                    {l.contact ? ` (${l.contact})` : ''} · {getDepotCity(depots, l.depotId)}
                  </p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    Pinjam {formatDateID(l.borrowDate)} · Jatuh tempo {formatDateID(l.dueDate)}
                    {l.returnDate ? ` · Kembali ${formatDateID(l.returnDate)} (${l.returnCondition})` : ''}
                  </p>
                </div>
                {l.status === 'Dipinjam' && (
                  <button
                    type="button"
                    onClick={() => {
                      setReturnCond('Baik');
                      setReturnNotes('');
                      setReturning(l);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap self-start sm:self-center"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Kembalikan
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-slate-900">Pinjamkan aset</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Pilih aset</label>
                <select required value={assetId} onChange={(e) => setAssetId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                  {availableAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      [{getDepotCity(depots, a.depotId)}] {a.assetCode} — {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Peminjam</label>
                  <input required type="text" placeholder="Nama staf" value={borrowerName} onChange={(e) => setBorrowerName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kontak</label>
                  <input type="text" placeholder="No. HP / email" value={contact} onChange={(e) => setContact(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal pinjam</label>
                  <input type="date" required value={borrowDate} onChange={(e) => setBorrowDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Jatuh tempo</label>
                  <input type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Catatan</label>
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Harap dikembalikan setelah selesai" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg cursor-pointer">Batal</button>
                <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer">Simpan peminjaman</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {returning && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-1">Kembalikan aset</h3>
            <p className="text-xs text-slate-500 mb-4">{returning.assetName} · {returning.borrowerName}</p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kondisi saat kembali</label>
                <select value={returnCond} onChange={(e) => setReturnCond(e.target.value as typeof returnCond)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                  <option value="Baik">Baik</option>
                  <option value="Rusak Ringan">Rusak Ringan</option>
                  <option value="Rusak Berat">Rusak Berat</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Catatan</label>
                <input type="text" value={returnNotes} onChange={(e) => setReturnNotes(e.target.value)} placeholder="Opsional" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setReturning(null)} className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg cursor-pointer">Batal</button>
                <button
                  type="button"
                  onClick={() => {
                    onReturnLoan(returning.id, returnCond, returnNotes);
                    setReturning(null);
                  }}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  Simpan pengembalian
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 2. OPNAME ASET ==================== */
export function OpnameView({
  assets,
  depots,
  opnames,
  defaultAuditor,
  presetDepotId,
  presetQuery,
  onClearPreset,
  onSaveOpname,
  onOpenScanner,
}: {
  assets: Asset[];
  depots: Depot[];
  opnames: OpnameSession[];
  defaultAuditor: string;
  presetDepotId?: string;
  presetQuery?: string;
  onClearPreset?: () => void;
  onSaveOpname: (session: Omit<OpnameSession, 'id'>) => void;
  onOpenScanner: () => void;
}) {
  const [subTab, setSubTab] = useState<'check' | 'history'>('check');
  const [auditor, setAuditor] = useState(defaultAuditor);
  const [sessionDate, setSessionDate] = useState(new Date().toISOString().slice(0, 10));
  const [depotFilter, setDepotFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [notes, setNotes] = useState('');
  const [results, setResults] = useState<Record<string, 'Ada' | 'Tidak ada'>>({});
  const [conditions, setConditions] = useState<Record<string, AssetCondition>>({});
  const [confirmSave, setConfirmSave] = useState(false);

  useEffect(() => {
    if (presetDepotId || presetQuery) {
      if (presetDepotId) setDepotFilter(presetDepotId);
      if (presetQuery) setQuery(presetQuery);
      setSubTab('check');
      onClearPreset?.();
    }
  }, [presetDepotId, presetQuery, onClearPreset]);

  function resolveDefaultCondition(a: Asset): AssetCondition {
    return ASSET_CONDITIONS.includes(a.condition) ? a.condition : 'Baik-Digunakan';
  }

  const visibleAssets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((a) => {
      if (depotFilter !== 'all' && a.depotId !== depotFilter) return false;
      if (!q) return true;
      return a.name.toLowerCase().includes(q) || a.assetCode.toLowerCase().includes(q);
    });
  }, [assets, depotFilter, query]);

  const checkedCount = visibleAssets.filter((a) => results[a.id]).length;
  const missingCount = visibleAssets.filter((a) => results[a.id] === 'Tidak ada').length;
  const progressPct = visibleAssets.length ? Math.round((checkedCount / visibleAssets.length) * 100) : 0;

  function markAllPresent() {
    const nextRes = { ...results };
    const nextCond = { ...conditions };
    visibleAssets.forEach((a) => {
      nextRes[a.id] = 'Ada';
      if (!nextCond[a.id]) {
        nextCond[a.id] = resolveDefaultCondition(a);
      }
    });
    setResults(nextRes);
    setConditions(nextCond);
  }

  function commitSession() {
    const items: OpnameItemResult[] = visibleAssets
      .filter((a) => results[a.id])
      .map((a) => ({
        assetId: a.id,
        assetCode: a.assetCode,
        assetName: a.name,
        depotId: a.depotId,
        result: results[a.id],
        ...(results[a.id] === 'Ada'
          ? { condition: conditions[a.id] || resolveDefaultCondition(a) }
          : {}),
      }));
    const foundCount = items.filter((i) => i.result === 'Ada').length;
    const missCount = items.filter((i) => i.result === 'Tidak ada').length;
    onSaveOpname({
      sessionDate,
      auditorName: auditor.trim() || defaultAuditor,
      depotFilter,
      totalChecked: items.length,
      foundCount,
      missingCount: missCount,
      notes: notes.trim(),
      items,
    });
    setResults({});
    setConditions({});
    setNotes('');
    setConfirmSave(false);
    setSubTab('history');
  }

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        <button
          type="button"
          onClick={() => setSubTab('check')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            subTab === 'check' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Pemeriksaan
        </button>
        <button
          type="button"
          onClick={() => setSubTab('history')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            subTab === 'history' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Riwayat opname ({opnames.length})
        </button>
      </div>

      {subTab === 'check' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Petugas opname</label>
              <input type="text" value={auditor} onChange={(e) => setAuditor(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal opname</label>
              <input type="date" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Filter depo</label>
              <select value={depotFilter} onChange={(e) => setDepotFilter(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                <option value="all">Semua DEPO</option>
                {depots.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari kode atau nama aset..." className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <button type="button" onClick={onOpenScanner} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
              <QrCode className="w-3.5 h-3.5" />
              Pindai QR
            </button>
            <button type="button" onClick={markAllPresent} className="px-3 py-2 text-xs font-medium text-[#3730A3] bg-[#E0E7FF] rounded-lg hover:bg-[#C7D2FE] cursor-pointer">
              Tandai semua ada
            </button>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden max-h-[420px] overflow-y-auto">
            {visibleAssets.map((a) => {
              const state = results[a.id];
              const chosenCond = conditions[a.id] || resolveDefaultCondition(a);
              return (
                <div key={a.id} className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-white hover:bg-slate-50/70">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{a.name}</p>
                    <p className="text-xs text-slate-500 font-mono">
                      {a.assetCode} · {getDepotCity(depots, a.depotId)} · {a.quantity} {a.unit}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setResults((p) => ({ ...p, [a.id]: 'Ada' }));
                        setConditions((p) => ({
                          ...p,
                          [a.id]: p[a.id] || resolveDefaultCondition(a),
                        }));
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                        state === 'Ada'
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Ada
                    </button>
                    <button
                      type="button"
                      onClick={() => setResults((p) => ({ ...p, [a.id]: 'Tidak ada' }))}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                        state === 'Tidak ada'
                          ? 'bg-red-700 text-white border-red-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Tidak ada
                    </button>
                    <select
                      aria-label={`Kondisi opname ${a.name}`}
                      disabled={state === 'Tidak ada'}
                      value={chosenCond}
                      onChange={(e) => {
                        const nextCond = e.target.value as AssetCondition;
                        setConditions((p) => ({ ...p, [a.id]: nextCond }));
                        if (!state) {
                          setResults((p) => ({ ...p, [a.id]: 'Ada' }));
                        }
                      }}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border bg-white disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25 cursor-pointer ${
                        state === 'Tidak ada' ? 'border-slate-200' : `border-slate-200 ${conditionTextClass(chosenCond)}`
                      }`}
                    >
                      {ASSET_CONDITIONS.map((c) => (
                        <option key={c} value={c} className="text-slate-800">
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-[200px]">
              <div className="flex items-center justify-between text-xs text-slate-600 mb-1 font-mono tabular-nums">
                <span>{checkedCount} dari {visibleAssets.length} dicek ({progressPct}%)</span>
                {missingCount > 0 && <span className="text-red-700">{missingCount} tidak ada</span>}
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-[#3730A3] rounded-full transition-all" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
            <button
              type="button"
              disabled={checkedCount === 0}
              onClick={() => setConfirmSave(true)}
              className="px-4 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] disabled:opacity-50 rounded-lg cursor-pointer"
            >
              Simpan hasil opname
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {opnames.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              <ClipboardCheck className="w-7 h-7 text-slate-300 mx-auto mb-2" />
              Belum ada riwayat sesi opname.
            </div>
          ) : (
            opnames.map((o) => {
              const condSummary = o.items
                .filter((i) => i.result === 'Ada' && i.condition)
                .reduce<Record<string, number>>((acc, item) => {
                  const key = item.condition as string;
                  acc[key] = (acc[key] || 0) + 1;
                  return acc;
                }, {});
              const condEntries = Object.entries(condSummary);
              return (
                <div key={o.id} className="p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        Opname {formatDateID(o.sessionDate)} · {o.depotFilter === 'all' ? 'Semua DEPO' : getDepotCity(depots, o.depotFilter)}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Petugas: {o.auditorName} {o.notes ? `· ${o.notes}` : ''}
                      </p>
                    </div>
                    <div className="text-xs font-mono tabular-nums flex items-center gap-3">
                      <span className="text-emerald-700 font-semibold">{o.foundCount} ada</span>
                      <span className="text-red-700 font-semibold">{o.missingCount} tidak ada</span>
                    </div>
                  </div>
                  {condEntries.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] pt-1">
                      {condEntries.map(([cond, cnt]) => (
                        <span key={cond} className={`font-medium ${conditionTextClass(cond)}`}>
                          {cond}: <strong className="font-mono tabular-nums">{cnt}</strong>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {confirmSave && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-2">Simpan hasil opname?</h3>
            <p className="text-sm text-slate-600 mb-4 leading-relaxed">
              {missingCount > 0
                ? `${missingCount} aset ditandai tidak ada. Aset tersebut akan otomatis dicatat ke menu Kehilangan.`
                : `Semua ${checkedCount} aset yang diperiksa ditemukan di lokasi.`}
            </p>
            <input
              type="text"
              placeholder="Catatan sesi opname (opsional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg mb-4"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmSave(false)} className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg cursor-pointer">Batal</button>
              <button type="button" onClick={commitSession} className="px-4 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer">
                {missingCount > 0 ? 'Simpan & laporkan' : 'Simpan hasil'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 3. KERUSAKAN ==================== */
export function DamagesView({
  damages,
  assets,
  depots,
  defaultReporter,
  onCreateDamage,
  onUpdateStatus,
}: {
  damages: DamageReport[];
  assets: Asset[];
  depots: Depot[];
  defaultReporter: string;
  onCreateDamage: (payload: Omit<DamageReport, 'id' | 'status' | 'resolutionNotes'>) => void;
  onUpdateStatus: (id: string, status: DamageReport['status'], note: string) => void;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [assetId, setAssetId] = useState('');
  const [severity, setSeverity] = useState<'Rusak Ringan' | 'Rusak Berat'>('Rusak Ringan');
  const [description, setDescription] = useState('');

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const asset = assets.find((a) => a.id === assetId);
    if (!asset || !description.trim()) return;
    onCreateDamage({
      assetId: asset.id,
      assetCode: asset.assetCode,
      assetName: asset.name,
      depotId: asset.depotId,
      severity,
      reportDate: new Date().toISOString().slice(0, 10),
      reporter: defaultReporter,
      description: description.trim(),
    });
    setShowCreate(false);
    setDescription('');
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center gap-3">
        <p className="text-sm text-slate-600">Lapor dan pantau perbaikan aset rusak di DEPO.</p>
        <button type="button" onClick={() => { setAssetId(assets[0]?.id || ''); setShowCreate(true); }} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer whitespace-nowrap">
          <Plus className="w-3.5 h-3.5" />
          Lapor kerusakan
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {damages.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            <AlertTriangle className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            Tidak ada laporan kerusakan.
          </div>
        ) : (
          damages.map((d) => (
            <div key={d.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-sm font-semibold text-slate-900">{d.assetName}</span>
                  <span className="font-mono text-slate-500">{d.assetCode}</span>
                  <span className={d.severity === 'Rusak Berat' ? 'text-red-700 font-semibold' : 'text-amber-700 font-semibold'}>
                    · {d.severity}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{d.description}</p>
                <p className="text-[11px] text-slate-400 mt-1 font-mono">
                  {getDepotCity(depots, d.depotId)} · {formatDateID(d.reportDate)} · Pelapor: {d.reporter}
                </p>
              </div>
              <select
                value={d.status}
                onChange={(e) => onUpdateStatus(d.id, e.target.value as DamageReport['status'], '')}
                className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white shrink-0"
              >
                <option value="Perlu ditangani">Perlu ditangani</option>
                <option value="Dalam perbaikan">Dalam perbaikan</option>
                <option value="Sudah diperbaiki">Sudah diperbaiki</option>
              </select>
            </div>
          ))
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-4">Lapor kerusakan aset</h3>
            <form onSubmit={submit} className="space-y-3">
              <select required value={assetId} onChange={(e) => setAssetId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>[{getDepotCity(depots, a.depotId)}] {a.assetCode} — {a.name}</option>
                ))}
              </select>
              <select value={severity} onChange={(e) => setSeverity(e.target.value as typeof severity)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                <option value="Rusak Ringan">Rusak Ringan</option>
                <option value="Rusak Berat">Rusak Berat</option>
              </select>
              <textarea required rows={3} placeholder="Jelaskan kerusakan yang terjadi..." value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg cursor-pointer">Batal</button>
                <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer">Simpan laporan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 4. KEHILANGAN ==================== */
export function LossesView({
  losses,
  assets,
  depots,
  onCreateLoss,
  onUpdateLoss,
  onProposeDisposal,
}: {
  losses: LossReport[];
  assets: Asset[];
  depots: Depot[];
  onCreateLoss: (payload: Omit<LossReport, 'id' | 'status' | 'foundDate'>) => void;
  onUpdateLoss: (id: string, status: LossReport['status'], note: string) => void;
  onProposeDisposal: (loss: LossReport) => void;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [assetId, setAssetId] = useState('');
  const [lastLoc, setLastLoc] = useState('');
  const [note, setNote] = useState('');

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const asset = assets.find((a) => a.id === assetId);
    if (!asset) return;
    onCreateLoss({
      assetId: asset.id,
      assetCode: asset.assetCode,
      assetName: asset.name,
      depotId: asset.depotId,
      reportDate: new Date().toISOString().slice(0, 10),
      source: 'Laporan manual',
      lastLocation: lastLoc.trim() || asset.roomOrZone || getDepotCity(depots, asset.depotId),
      investigationNotes: note.trim(),
    });
    setShowCreate(false);
    setLastLoc('');
    setNote('');
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center gap-3">
        <p className="text-sm text-slate-600">Lacak investigasi aset yang hilang dari opname atau laporan lapangan.</p>
        <button type="button" onClick={() => { setAssetId(assets[0]?.id || ''); setShowCreate(true); }} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer whitespace-nowrap">
          <Plus className="w-3.5 h-3.5" />
          Lapor kehilangan
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {losses.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            <MapPinOff className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            Tidak ada laporan kehilangan.
          </div>
        ) : (
          losses.map((l) => (
            <div key={l.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-sm font-semibold text-slate-900">{l.assetName}</span>
                  <span className="font-mono text-slate-500">{l.assetCode}</span>
                  <span className={l.status === 'Ditemukan kembali' ? 'text-emerald-700 font-semibold' : l.status === 'Dihapuskan' ? 'text-slate-500' : 'text-red-700 font-semibold'}>
                    · {l.status}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {l.source} · Terakhir di {l.lastLocation} · {getDepotCity(depots, l.depotId)} · {formatDateID(l.reportDate)}
                </p>
                {l.investigationNotes && <p className="text-xs text-slate-500 mt-0.5">{l.investigationNotes}</p>}
              </div>
              {l.status !== 'Ditemukan kembali' && l.status !== 'Dihapuskan' && (
                <div className="flex flex-wrap gap-2 shrink-0">
                  {l.status === 'Sedang ditangani' && (
                    <button type="button" onClick={() => onUpdateLoss(l.id, 'Pencarian', 'Pengecekan CCTV dan log depo')} className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg cursor-pointer">
                      Mulai pencarian
                    </button>
                  )}
                  <button type="button" onClick={() => onUpdateLoss(l.id, 'Ditemukan kembali', 'Aset telah ditemukan kembali')} className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer">
                    Tandai ditemukan
                  </button>
                  <button type="button" onClick={() => onProposeDisposal(l)} className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer">
                    Usulkan penghapusan
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-4">Lapor kehilangan aset</h3>
            <form onSubmit={submit} className="space-y-3">
              <select required value={assetId} onChange={(e) => setAssetId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>[{getDepotCity(depots, a.depotId)}] {a.assetCode} — {a.name}</option>
                ))}
              </select>
              <input type="text" placeholder="Lokasi terakhir diketahui" value={lastLoc} onChange={(e) => setLastLoc(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
              <textarea rows={2} placeholder="Kronologi / catatan awal" value={note} onChange={(e) => setNote(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg cursor-pointer">Batal</button>
                <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer">Simpan laporan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 5. PENGHAPUSAN ==================== */
export function DisposalsView({
  disposals,
  assets,
  depots,
  isAdmin,
  onCreateDisposal,
  onDecideDisposal,
}: {
  disposals: DisposalRequest[];
  assets: Asset[];
  depots: Depot[];
  isAdmin: boolean;
  onCreateDisposal: (assetId: string, reason: string) => void;
  onDecideDisposal: (id: string, decision: 'Disetujui' | 'Ditolak', note: string) => void;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [assetId, setAssetId] = useState('');
  const [reason, setReason] = useState('');

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center gap-3">
        <p className="text-sm text-slate-600">Usulan penghapusan buku aset rusak berat, tua, atau hilang.</p>
        <button type="button" onClick={() => { setAssetId(assets[0]?.id || ''); setShowCreate(true); }} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer whitespace-nowrap">
          <Plus className="w-3.5 h-3.5" />
          Usulkan penghapusan
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {disposals.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            <Archive className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            Belum ada usulan penghapusan aset.
          </div>
        ) : (
          disposals.map((d) => (
            <div key={d.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-sm font-semibold text-slate-900">{d.assetName}</span>
                  <span className="font-mono text-slate-500">{d.assetCode}</span>
                  <span className={d.status === 'Disetujui' ? 'text-emerald-700 font-semibold' : d.status === 'Ditolak' ? 'text-red-700 font-semibold' : 'text-amber-700 font-semibold'}>
                    · {d.status}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {d.reason} · {getDepotCity(depots, d.depotId)} · Nilai buku {formatRupiah(d.bookValueAtRequest)}
                </p>
              </div>
              {isAdmin && d.status === 'Menunggu persetujuan' && (
                <div className="flex gap-2 shrink-0">
                  <button type="button" onClick={() => onDecideDisposal(d.id, 'Disetujui', 'Disetujui penghapusan buku')} className="px-3 py-1.5 text-xs font-medium text-white bg-[#3730A3] rounded-lg cursor-pointer">
                    Setujui
                  </button>
                  <button type="button" onClick={() => onDecideDisposal(d.id, 'Ditolak', 'Ditolak, aset masih dapat digunakan')} className="px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg cursor-pointer">
                    Tolak
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-4">Usulkan penghapusan aset</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!assetId || !reason.trim()) return;
                onCreateDisposal(assetId, reason.trim());
                setShowCreate(false);
                setReason('');
              }}
              className="space-y-3"
            >
              <select required value={assetId} onChange={(e) => setAssetId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>[{getDepotCity(depots, a.depotId)}] {a.assetCode} — {a.name}</option>
                ))}
              </select>
              <textarea required rows={3} placeholder="Alasan penghapusan (mis. rusak berat tak ekonomis diperbaiki)" value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg cursor-pointer">Batal</button>
                <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#3730A3] rounded-lg cursor-pointer">Kirim usulan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 6. RIWAYAT AKTIVITAS ==================== */
export function ActivityView({ logs }: { logs: ActivityLog[] }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
      {logs.length === 0 ? (
        <div className="p-12 text-center text-sm text-slate-500">
          <Clock className="w-7 h-7 text-slate-300 mx-auto mb-2" />
          Aktivitas terbaru akan tercatat otomatis di sini.
        </div>
      ) : (
        logs.map((log) => (
          <div key={log.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-sm text-slate-900">
                <span className="font-semibold">{log.actor}</span> {log.action}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{log.detail}</p>
            </div>
            <div className="text-xs text-slate-400 font-mono whitespace-nowrap">
              {log.module} · {log.timestamp}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
