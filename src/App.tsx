import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { Menu, QrCode, RefreshCw } from 'lucide-react';
import { auth, googleProvider, testConnection } from './firebase';
import {
  approveOrRejectTransfer,
  createAsset,
  createMaintenanceLog,
  createTransferRequest,
  ensureUserProfile,
  fetchAllUsers,
  fetchAssets,
  fetchDepots,
  fetchMaintenanceLogs,
  fetchTransfers,
  receiveTransferAtomic,
  removeAsset,
  removeMaintenanceLog,
  removeTransfer,
  saveDepot,
  seedSampleNetwork,
  shipTransfer,
  updateAsset,
  updateMaintenanceStatus,
  updateUserAccess,
} from './services/firestoreService';
import type {
  Asset,
  AssetCategory,
  Depot,
  MaintenanceLog,
  MaintenanceStatus,
  ServiceType,
  Transfer,
  TransferRequestType,
  UserProfile,
  UserRole,
} from './types';
import {
  calculateBookValue,
  DEFAULT_SETTINGS,
  type ActivityLog,
  type AppSettings,
  type AssetMetaExtra,
  type DamageReport,
  type DisposalRequest,
  type LoanRecord,
  type LossReport,
  type OpnameSession,
} from './types/extended';
import type { GasSyncPayload } from './lib/gasTemplate';
import type { FullExportBundle } from './lib/excelExport';
import { parseFriendlyError } from './lib/format';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { Sidebar, type NavTab } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { DepotsView } from './components/DepotsView';
import { AssetsView } from './components/AssetsView';
import { TransfersView } from './components/TransfersView';
import { MaintenanceView } from './components/MaintenanceView';
import {
  ActivityView,
  DamagesView,
  DisposalsView,
  LoansView,
  LossesView,
  OpnameView,
} from './components/OperationsViews';
import {
  GasIntegrationView,
  GuideView,
  ReportsView,
  SettingsView,
} from './components/ReportsAndIntegrationViews';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { QRScannerModal } from './components/QRScannerModal';

const STORAGE_KEYS = {
  assetMeta: 'depoaset_v2_asset_meta',
  loans: 'depoaset_v2_loans',
  opnames: 'depoaset_v2_opnames',
  damages: 'depoaset_v2_damages',
  losses: 'depoaset_v2_losses',
  disposals: 'depoaset_v2_disposals',
  activities: 'depoaset_v2_activities',
  settings: 'depoaset_v2_settings',
} as const;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: 'Dashboard',
  assets: 'Data Aset & Inventaris',
  loans: 'Peminjaman Aset',
  maintenance: 'Perawatan & Jadwal Servis',
  opname: 'Opname Aset Fisik',
  transfers: 'Mutasi & Transfer 8 Depo',
  damages: 'Laporan Kerusakan',
  losses: 'Laporan Kehilangan',
  disposals: 'Penghapusan Aset',
  reports: 'Laporan Excel Multi-Sheet',
  master: 'Master 8 Depo',
  activity: 'Riwayat Aktivitas',
  gas: 'Google Sheets & GAS Backend',
  guide: 'Petunjuk Penggunaan',
  settings: 'Pengaturan & Hak Akses',
};

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firestore core collections
  const [depots, setDepots] = useState<Depot[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [maintenanceLogs, setMaintenanceLogs] = useState<MaintenanceLog[]>([]);
  const [teamUsers, setTeamUsers] = useState<UserProfile[]>([]);

  // Extended modules (localStorage + Google Sheets sync)
  const [assetMeta, setAssetMeta] = useState<Record<string, AssetMetaExtra>>(() =>
    readStorage(STORAGE_KEYS.assetMeta, {}),
  );
  const [loans, setLoans] = useState<LoanRecord[]>(() =>
    readStorage(STORAGE_KEYS.loans, []),
  );
  const [opnames, setOpnames] = useState<OpnameSession[]>(() =>
    readStorage(STORAGE_KEYS.opnames, []),
  );
  const [damages, setDamages] = useState<DamageReport[]>(() =>
    readStorage(STORAGE_KEYS.damages, []),
  );
  const [losses, setLosses] = useState<LossReport[]>(() =>
    readStorage(STORAGE_KEYS.losses, []),
  );
  const [disposals, setDisposals] = useState<DisposalRequest[]>(() =>
    readStorage(STORAGE_KEYS.disposals, []),
  );
  const [activities, setActivities] = useState<ActivityLog[]>(() =>
    readStorage(STORAGE_KEYS.activities, []),
  );
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = readStorage<Partial<AppSettings>>(STORAGE_KEYS.settings, {});
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      qrFields: { ...DEFAULT_SETTINGS.qrFields, ...(saved.qrFields || {}) },
    };
  });

  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [presetDepotFilter, setPresetDepotFilter] = useState('all');
  const [presetCategoryFilter, setPresetCategoryFilter] = useState('all');
  const [presetTransferAsset, setPresetTransferAsset] = useState<Asset | null>(null);
  const [presetMaintenanceAsset, setPresetMaintenanceAsset] = useState<Asset | null>(null);
  const [openCreateTrigger, setOpenCreateTrigger] = useState(0);
  const [inspectAssetId, setInspectAssetId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  // Sync extended state to localStorage
  useEffect(() => writeStorage(STORAGE_KEYS.assetMeta, assetMeta), [assetMeta]);
  useEffect(() => writeStorage(STORAGE_KEYS.loans, loans), [loans]);
  useEffect(() => writeStorage(STORAGE_KEYS.opnames, opnames), [opnames]);
  useEffect(() => writeStorage(STORAGE_KEYS.damages, damages), [damages]);
  useEffect(() => writeStorage(STORAGE_KEYS.losses, losses), [losses]);
  useEffect(() => writeStorage(STORAGE_KEYS.disposals, disposals), [disposals]);
  useEffect(() => writeStorage(STORAGE_KEYS.activities, activities), [activities]);
  useEffect(() => writeStorage(STORAGE_KEYS.settings, settings), [settings]);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  }, []);

  const addActivity = useCallback(
    (action: string, module: string, detail: string) => {
      const actor = profile?.displayName || 'Sistem';
      const entry: ActivityLog = {
        id: makeId('act'),
        timestamp: new Date().toLocaleString('id-ID'),
        actor,
        action,
        module,
        detail,
      };
      setActivities((prev) => [entry, ...prev].slice(0, 100));
    },
    [profile?.displayName],
  );

  useEffect(() => {
    void testConnection();
  }, []);

  const loadWorkspaceData = useCallback(
    async (userProfile: UserProfile) => {
      setDataLoading(true);
      try {
        const isAdmin = userProfile.role === 'admin';
        const [dList, aList, tList, mList] = await Promise.all([
          fetchDepots(isAdmin),
          fetchAssets(userProfile),
          fetchTransfers(userProfile),
          fetchMaintenanceLogs(userProfile),
        ]);
        setDepots(dList);
        setAssets(aList);
        setTransfers(tList);
        setMaintenanceLogs(mList);

        if (isAdmin) {
          const users = await fetchAllUsers();
          setTeamUsers(users);
        } else {
          setTeamUsers([]);
        }
      } catch (error) {
        showToast('err', parseFriendlyError(error));
      } finally {
        setDataLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setProfile(null);
        setDepots([]);
        setAssets([]);
        setTransfers([]);
        setMaintenanceLogs([]);
        setTeamUsers([]);
        setAuthReady(true);
        return;
      }
      try {
        const p = await ensureUserProfile(
          user.uid,
          user.displayName || user.email?.split('@')[0] || 'Pengguna',
          user.email,
          user.emailVerified,
        );
        setProfile(p);
        setAuthError(null);
        await loadWorkspaceData(p);
      } catch (err) {
        setAuthError(parseFriendlyError(err));
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [loadWorkspaceData]);

  async function handleSignIn() {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(parseFriendlyError(error));
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  async function handleSeed() {
    if (!profile) return;
    setSeeding(true);
    try {
      await seedSampleNetwork(profile.id);
      await loadWorkspaceData(profile);
      addActivity('memuat data contoh jaringan 8 depo', 'Master Depo', '8 depo, aset awal, mutasi & jadwal servis');
      showToast('ok', 'Data contoh 8 depo beserta aset dan riwayat transfer berhasil dimuat.');
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    } finally {
      setSeeding(false);
    }
  }

  function handleNavigate(tab: NavTab, preset?: { depotId?: string; category?: AssetCategory }) {
    setPresetDepotFilter(preset?.depotId || 'all');
    setPresetCategoryFilter(preset?.category || 'all');
    setActiveTab(tab);
  }

  // Core Firestore mutations
  async function handleSaveDepot(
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
  ) {
    if (!profile) return;
    await saveDepot(depotId, payload, profile.id);
    await loadWorkspaceData(profile);
    addActivity(depotId ? 'memperbarui depo' : 'menambahkan depo baru', 'Master Depo', payload.name);
    showToast('ok', depotId ? 'Data depo diperbarui.' : 'Lokasi depo baru ditambahkan.');
  }

  async function handleCreateAsset(
    payload: Omit<Asset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    extra: AssetMetaExtra,
  ) {
    if (!profile) return;
    const createdId = await createAsset(payload, profile.id);
    if (createdId) {
      setAssetMeta((prev) => ({ ...prev, [createdId]: extra }));
    }
    await loadWorkspaceData(profile);
    addActivity('mencatat aset baru', 'Data Aset', `${payload.assetCode} — ${payload.name}`);
    showToast('ok', 'Aset baru berhasil dicatat.');
  }

  async function handleUpdateAsset(
    assetId: string,
    payload: Omit<Asset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    extra: AssetMetaExtra,
  ) {
    if (!profile) return;
    await updateAsset(assetId, payload, profile.role === 'admin');
    setAssetMeta((prev) => ({ ...prev, [assetId]: extra }));
    await loadWorkspaceData(profile);
    addActivity('memperbarui data aset', 'Data Aset', `${payload.assetCode} — ${payload.name}`);
    showToast('ok', 'Perubahan aset disimpan.');
  }

  async function handleDeleteAsset(assetId: string) {
    if (!profile) return;
    const target = assets.find((a) => a.id === assetId);
    try {
      await removeAsset(assetId);
      setAssetMeta((prev) => {
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
      await loadWorkspaceData(profile);
      addActivity('menghapus aset', 'Data Aset', target ? `${target.assetCode} — ${target.name}` : assetId);
      showToast('ok', 'Aset dihapus.');
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  async function handleCreateTransfer(payload: {
    requestType: TransferRequestType;
    asset: Asset;
    quantity: number;
    toDepotId: string;
    reason: string;
  }) {
    if (!profile) return;
    await createTransferRequest({
      ...payload,
      requesterId: profile.id,
      requesterName: profile.displayName,
    });
    await loadWorkspaceData(profile);
    addActivity(
      'mengajukan mutasi antar depo',
      'Mutasi',
      `${payload.asset.name} (${payload.quantity} ${payload.asset.unit})`,
    );
    showToast('ok', 'Pengajuan transfer antar depo berhasil dikirim.');
  }

  async function handleApproveReject(transfer: Transfer, decision: 'Disetujui' | 'Ditolak', note: string) {
    if (!profile) return;
    try {
      await approveOrRejectTransfer(transfer, decision, note);
      await loadWorkspaceData(profile);
      addActivity(`${decision.toLowerCase()} mutasi`, 'Mutasi', `${transfer.transferCode} — ${transfer.assetName}`);
      showToast('ok', decision === 'Disetujui' ? 'Transfer disetujui.' : 'Permintaan ditolak.');
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  async function handleShip(transfer: Transfer, shippingRef: string, asset?: Asset) {
    if (!profile) return;
    try {
      await shipTransfer(transfer, shippingRef, asset);
      await loadWorkspaceData(profile);
      addActivity('mengirim aset mutasi', 'Mutasi', `${transfer.transferCode} · SJ: ${shippingRef}`);
      showToast('ok', 'Status diperbarui menjadi Dalam Pengiriman.');
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  async function handleReceive(transfer: Transfer, note: string, asset?: Asset) {
    if (!profile) return;
    try {
      await receiveTransferAtomic(transfer, note, asset, profile.id, profile.role === 'admin');
      await loadWorkspaceData(profile);
      addActivity('menerima aset mutasi', 'Mutasi', `${transfer.transferCode} — ${transfer.assetName}`);
      showToast('ok', 'Transfer diterima dan stok aset telah diperbarui di depo tujuan.');
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  async function handleDeleteTransfer(transferId: string) {
    if (!profile) return;
    try {
      await removeTransfer(transferId);
      await loadWorkspaceData(profile);
      showToast('ok', 'Riwayat transfer dihapus.');
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  async function handleCreateMaintenance(payload: {
    asset: Asset;
    serviceType: ServiceType;
    scheduledDate: string;
    vendor: string;
    estimatedCost: number;
    status: MaintenanceStatus;
    notes: string;
  }) {
    if (!profile) return;
    try {
      await createMaintenanceLog(payload, profile.id);
      await loadWorkspaceData(profile);
      addActivity('menjadwalkan perawatan', 'Perawatan', `${payload.asset.assetCode} — ${payload.serviceType}`);
      showToast('ok', 'Jadwal perawatan ditambahkan.');
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  async function handleUpdateMaintenanceStatus(logId: string, status: MaintenanceStatus) {
    if (!profile) return;
    try {
      await updateMaintenanceStatus(logId, status);
      await loadWorkspaceData(profile);
      addActivity(`mengubah status perawatan ke ${status}`, 'Perawatan', logId);
      showToast('ok', 'Status perawatan diperbarui.');
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  async function handleDeleteMaintenance(logId: string) {
    if (!profile) return;
    try {
      await removeMaintenanceLog(logId);
      await loadWorkspaceData(profile);
      showToast('ok', 'Jadwal perawatan dihapus.');
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  async function handleUpdateAccess(
    userId: string,
    role: UserRole,
    assignedDepotId: string,
    displayName: string,
  ) {
    if (!profile) return;
    try {
      await updateUserAccess(userId, role, assignedDepotId, displayName, profile.id);
      await loadWorkspaceData(profile);
      addActivity('memperbarui hak akses pengguna', 'Pengaturan', `${displayName} → ${role}`);
      showToast('ok', 'Hak akses pengguna diperbarui.');
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  // Extended local + Sheets handlers
  function handleCreateLoan(payload: Omit<LoanRecord, 'id' | 'returnDate' | 'returnCondition' | 'status'>) {
    const item: LoanRecord = {
      ...payload,
      id: makeId('ln'),
      returnDate: '',
      returnCondition: '',
      status: 'Dipinjam',
    };
    setLoans((prev) => [item, ...prev]);
    addActivity('meminjamkan aset', 'Peminjaman', `${payload.assetCode} kepada ${payload.borrowerName}`);
    showToast('ok', `Peminjaman ${payload.assetName} dicatat.`);
  }

  function handleReturnLoan(
    loanId: string,
    condition: 'Baik' | 'Rusak Ringan' | 'Rusak Berat',
    notes: string,
  ) {
    const today = new Date().toISOString().slice(0, 10);
    setLoans((prev) =>
      prev.map((l) =>
        l.id === loanId
          ? {
              ...l,
              status: 'Dikembalikan',
              returnDate: today,
              returnCondition: condition,
              notes: notes ? `${l.notes ? `${l.notes} · ` : ''}${notes}` : l.notes,
            }
          : l,
      ),
    );
    const loan = loans.find((l) => l.id === loanId);
    addActivity('menerima pengembalian aset', 'Peminjaman', `${loan?.assetCode || loanId} (${condition})`);
    showToast('ok', 'Pengembalian aset berhasil dicatat.');
  }

  function handleSaveOpname(session: Omit<OpnameSession, 'id'>) {
    const record: OpnameSession = { ...session, id: makeId('opn') };
    setOpnames((prev) => [record, ...prev]);

    // Auto-create loss reports for missing assets (matches reference video)
    const missing = session.items.filter((i) => i.result === 'Tidak ada');
    if (missing.length > 0) {
      const autoLosses: LossReport[] = missing.map((m) => ({
        id: makeId('los'),
        assetId: m.assetId,
        assetCode: m.assetCode,
        assetName: m.assetName,
        depotId: m.depotId,
        reportDate: session.sessionDate,
        source: 'Dari opname',
        lastLocation: depots.find((d) => d.id === m.depotId)?.name || m.depotId,
        status: 'Sedang ditangani',
        investigationNotes: `Tidak ditemukan saat opname oleh ${session.auditorName}.`,
        foundDate: '',
      }));
      setLosses((prev) => [...autoLosses, ...prev]);
    }

    addActivity(
      'menyimpan hasil opname fisik',
      'Opname',
      `${session.foundCount} ada, ${session.missingCount} tidak ada`,
    );
    showToast(
      'ok',
      missing.length > 0
        ? `Opname disimpan. ${missing.length} aset hilang otomatis dilaporkan ke menu Kehilangan.`
        : 'Hasil opname berhasil disimpan.',
    );
  }

  function handleCreateDamage(payload: Omit<DamageReport, 'id' | 'status' | 'resolutionNotes'>) {
    const record: DamageReport = {
      ...payload,
      id: makeId('dmg'),
      status: 'Perlu ditangani',
      resolutionNotes: '',
    };
    setDamages((prev) => [record, ...prev]);
    addActivity('melaporkan kerusakan aset', 'Kerusakan', `${payload.assetCode} — ${payload.severity}`);
    showToast('ok', 'Laporan kerusakan berhasil dikirim.');
  }

  function handleUpdateDamageStatus(id: string, status: DamageReport['status'], note: string) {
    setDamages((prev) =>
      prev.map((d) => (d.id === id ? { ...d, status, resolutionNotes: note || d.resolutionNotes } : d)),
    );
    addActivity(`memperbarui status kerusakan ke ${status}`, 'Kerusakan', id);
    showToast('ok', 'Status kerusakan diperbarui.');
  }

  function handleCreateLoss(payload: Omit<LossReport, 'id' | 'status' | 'foundDate'>) {
    const record: LossReport = {
      ...payload,
      id: makeId('los'),
      status: 'Sedang ditangani',
      foundDate: '',
    };
    setLosses((prev) => [record, ...prev]);
    addActivity('melaporkan kehilangan aset', 'Kehilangan', `${payload.assetCode} — ${payload.assetName}`);
    showToast('ok', 'Laporan kehilangan dicatat.');
  }

  function handleUpdateLoss(id: string, status: LossReport['status'], note: string) {
    const today = new Date().toISOString().slice(0, 10);
    setLosses((prev) =>
      prev.map((l) =>
        l.id === id
          ? {
              ...l,
              status,
              investigationNotes: note || l.investigationNotes,
              foundDate: status === 'Ditemukan kembali' ? today : l.foundDate,
            }
          : l,
      ),
    );
    addActivity(`memperbarui laporan kehilangan ke ${status}`, 'Kehilangan', id);
    showToast('ok', `Status kehilangan diperbarui menjadi ${status}.`);
  }

  function handleProposeDisposalFromLoss(loss: LossReport) {
    const asset = assets.find((a) => a.id === loss.assetId);
    const meta = asset ? assetMeta[asset.id] : undefined;
    const bookVal = asset
      ? calculateBookValue(
          asset.purchaseValue,
          asset.purchaseDate,
          meta?.usefulLifeYears ?? settings.defaultUsefulLifeYears,
          meta?.salvageValue ?? 0,
        ).bookValue
      : 0;
    const req: DisposalRequest = {
      id: makeId('dsp'),
      assetId: loss.assetId,
      assetCode: loss.assetCode,
      assetName: loss.assetName,
      depotId: loss.depotId,
      requestDate: new Date().toISOString().slice(0, 10),
      reason: `Aset hilang (${loss.source}) — tidak ditemukan di ${loss.lastLocation}`,
      bookValueAtRequest: bookVal,
      status: 'Menunggu persetujuan',
      decisionNote: '',
    };
    setDisposals((prev) => [req, ...prev]);
    setLosses((prev) => prev.map((l) => (l.id === loss.id ? { ...l, status: 'Dihapuskan' } : l)));
    addActivity('mengusulkan penghapusan dari laporan hilang', 'Penghapusan', loss.assetCode);
    showToast('ok', 'Usulan penghapusan dikirim ke menu Penghapusan.');
  }

  function handleCreateDisposal(assetId: string, reason: string) {
    const asset = assets.find((a) => a.id === assetId);
    if (!asset) return;
    const meta = assetMeta[asset.id];
    const dep = calculateBookValue(
      asset.purchaseValue,
      asset.purchaseDate,
      meta?.usefulLifeYears ?? settings.defaultUsefulLifeYears,
      meta?.salvageValue ?? 0,
    );
    const req: DisposalRequest = {
      id: makeId('dsp'),
      assetId: asset.id,
      assetCode: asset.assetCode,
      assetName: asset.name,
      depotId: asset.depotId,
      requestDate: new Date().toISOString().slice(0, 10),
      reason,
      bookValueAtRequest: dep.bookValue,
      status: 'Menunggu persetujuan',
      decisionNote: '',
    };
    setDisposals((prev) => [req, ...prev]);
    addActivity('mengusulkan penghapusan aset', 'Penghapusan', `${asset.assetCode} — ${reason}`);
    showToast('ok', 'Usulan penghapusan berhasil diajukan.');
  }

  function handleDecideDisposal(id: string, decision: 'Disetujui' | 'Ditolak', note: string) {
    setDisposals((prev) =>
      prev.map((d) => (d.id === id ? { ...d, status: decision, decisionNote: note } : d)),
    );
    addActivity(`${decision.toLowerCase()} penghapusan aset`, 'Penghapusan', id);
    showToast('ok', `Usulan penghapusan ${decision.toLowerCase()}.`);
  }

  function handleSaveSettings(next: AppSettings) {
    setSettings(next);
    addActivity('memperbarui pengaturan aplikasi', 'Pengaturan', next.orgName);
    showToast('ok', 'Pengaturan berhasil disimpan.');
  }

  // Export & GAS Sync payloads
  const exportBundle: FullExportBundle = useMemo(
    () => ({
      depots,
      assets,
      transfers,
      maintenanceLogs,
      assetMeta,
      loans,
      opnames,
      damages,
      losses,
      disposals,
      activities,
      defaultUsefulLifeYears: settings.defaultUsefulLifeYears,
    }),
    [depots, assets, transfers, maintenanceLogs, assetMeta, loans, opnames, damages, losses, disposals, activities, settings.defaultUsefulLifeYears],
  );

  const gasSyncPayload: GasSyncPayload = useMemo(
    () => ({
      Depo: depots.map((d) => ({
        id: d.id,
        code: d.code,
        name: d.name,
        region: d.region,
        city: d.city,
        managerName: d.managerName,
        address: d.address,
        capacityTarget: d.capacityTarget,
        isActive: d.isActive,
      })),
      Aset: assets.map((a) => {
        const meta = assetMeta[a.id];
        const dep = calculateBookValue(
          a.purchaseValue,
          a.purchaseDate,
          meta?.usefulLifeYears ?? settings.defaultUsefulLifeYears,
          meta?.salvageValue ?? 0,
        );
        return {
          id: a.id,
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
          usefulLifeYears: dep.usefulLifeYears,
          salvageValue: dep.salvageValue,
          bookValue: dep.bookValue,
          picName: meta?.picName || '',
          warrantyUntil: meta?.warrantyUntil || '',
          nextServiceDate: a.nextServiceDate,
          notes: a.notes,
        };
      }),
      Peminjaman: loans.map((l) => ({ ...l })),
      Perawatan: maintenanceLogs.map((m) => ({
        id: m.id,
        assetId: m.assetId,
        assetCode: m.assetCode,
        assetName: m.assetName,
        depotId: m.depotId,
        serviceType: m.serviceType,
        scheduledDate: m.scheduledDate,
        vendor: m.vendor,
        estimatedCost: m.estimatedCost,
        status: m.status,
        notes: m.notes,
      })),
      Mutasi: transfers.map((t) => ({
        id: t.id,
        transferCode: t.transferCode,
        requestType: t.requestType,
        assetId: t.assetId,
        assetCode: t.assetCode,
        assetName: t.assetName,
        quantity: t.quantity,
        unit: t.unit,
        fromDepotId: t.fromDepotId,
        toDepotId: t.toDepotId,
        reason: t.reason,
        status: t.status,
        requesterName: t.requesterName,
        approverNote: t.approverNote,
        shippingRef: t.shippingRef,
        receivedNote: t.receivedNote,
      })),
      Opname: opnames.map((o) => ({
        id: o.id,
        sessionDate: o.sessionDate,
        auditorName: o.auditorName,
        depotFilter: o.depotFilter,
        totalChecked: o.totalChecked,
        foundCount: o.foundCount,
        missingCount: o.missingCount,
        notes: o.notes,
        summaryJson: JSON.stringify(o.items),
      })),
      Kerusakan: damages.map((d) => ({ ...d })),
      Kehilangan: losses.map((l) => ({ ...l })),
      Penghapusan: disposals.map((d) => ({ ...d })),
      Aktivitas: activities.map((act) => ({ ...act })),
      Pengaturan: [
        { key: 'orgName', value: settings.orgName },
        { key: 'assetCodePrefix', value: settings.assetCodePrefix },
        { key: 'defaultUsefulLifeYears', value: settings.defaultUsefulLifeYears },
        { key: 'maintenanceReminderDays', value: settings.maintenanceReminderDays },
        { key: 'qrFields', value: JSON.stringify(settings.qrFields) },
      ],
    }),
    [depots, assets, assetMeta, loans, maintenanceLogs, transfers, opnames, damages, losses, disposals, activities, settings],
  );

  const sidebarBadges: Partial<Record<NavTab, number>> = useMemo(
    () => ({
      loans: loans.filter((l) => l.status === 'Dipinjam').length,
      maintenance: maintenanceLogs.filter((m) => m.status !== 'Selesai').length,
      transfers: transfers.filter((t) => t.isOpen).length,
      damages: damages.filter((d) => d.status !== 'Sudah diperbaiki').length,
      losses: losses.filter((l) => l.status !== 'Ditemukan kembali' && l.status !== 'Dihapuskan').length,
      disposals: disposals.filter((d) => d.status === 'Menunggu persetujuan').length,
    }),
    [loans, maintenanceLogs, transfers, damages, losses, disposals],
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-6">
        <div className="text-center">
          <div className="w-6 h-6 border-2 border-[#0E4D57] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-slate-600">Memuat ruang kerja Inventaris.Aset...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return <AuthGate onSignIn={handleSignIn} loading={authLoading} error={authError} />;
  }

  return (
    <div className="min-h-screen bg-[#F4F6F8] flex">
      <OfflineIndicator />

      <Sidebar
        activeTab={activeTab}
        onSelect={(tab) => {
          if (tab !== 'assets') {
            setPresetDepotFilter('all');
            setPresetCategoryFilter('all');
          }
          setActiveTab(tab);
        }}
        profile={profile}
        depots={depots}
        badges={sidebarBadges}
        onSignOut={handleSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 truncate">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              title="Pindai QR Aset"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 text-[#0E4D57]" />
              Pindai QR
            </button>
            <button
              type="button"
              onClick={() => loadWorkspaceData(profile)}
              disabled={dataLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Segarkan</span>
            </button>
          </div>
        </header>

        {/* Main viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {dataLoading && depots.length === 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  depots={depots}
                  assets={assets}
                  assetMeta={assetMeta}
                  defaultUsefulLifeYears={settings.defaultUsefulLifeYears}
                  transfers={transfers}
                  maintenanceLogs={maintenanceLogs}
                  loans={loans}
                  damages={damages}
                  losses={losses}
                  disposals={disposals}
                  isAdmin={profile.role === 'admin'}
                  seeding={seeding}
                  onSeed={handleSeed}
                  onNavigate={handleNavigate}
                  onQuickAddAsset={() => {
                    setActiveTab('assets');
                    setOpenCreateTrigger((n) => n + 1);
                  }}
                  onOpenScanner={() => setScannerOpen(true)}
                />
              )}

              {activeTab === 'assets' && (
                <AssetsView
                  key={`${presetDepotFilter}-${presetCategoryFilter}`}
                  assets={assets}
                  depots={depots}
                  profile={profile}
                  assetMeta={assetMeta}
                  settings={settings}
                  initialDepotFilter={presetDepotFilter}
                  initialCategoryFilter={presetCategoryFilter}
                  openCreateTrigger={openCreateTrigger}
                  inspectAssetId={inspectAssetId}
                  onClearInspectAsset={() => setInspectAssetId(null)}
                  onCreateAsset={handleCreateAsset}
                  onUpdateAsset={handleUpdateAsset}
                  onDeleteAsset={handleDeleteAsset}
                  onStartTransfer={(asset) => {
                    setPresetTransferAsset(asset);
                    setActiveTab('transfers');
                  }}
                  onQuickNavigate={(tab) => setActiveTab(tab)}
                  onSaveAssetPhoto={(assetId, photoDataUrl) => {
                    setAssetMeta((prev) => {
                      const current = prev[assetId] || {
                        usefulLifeYears: settings.defaultUsefulLifeYears,
                        salvageValue: 0,
                        picName: '',
                        warrantyUntil: '',
                      };
                      return { ...prev, [assetId]: { ...current, photoDataUrl } };
                    });
                    const found = assets.find((a) => a.id === assetId);
                    addActivity(
                      photoDataUrl ? 'memperbarui foto aset' : 'menghapus foto aset',
                      'Data Aset',
                      found ? `${found.assetCode} — ${found.name}` : assetId,
                    );
                    showToast('ok', photoDataUrl ? 'Foto aset berhasil disimpan.' : 'Foto aset dihapus.');
                  }}
                  onScheduleMaintenance={(asset) => {
                    setPresetMaintenanceAsset(asset);
                    setActiveTab('maintenance');
                  }}
                />
              )}

              {activeTab === 'loans' && (
                <LoansView
                  loans={loans}
                  assets={assets}
                  depots={depots}
                  onCreateLoan={handleCreateLoan}
                  onReturnLoan={handleReturnLoan}
                />
              )}

              {activeTab === 'maintenance' && (
                <MaintenanceView
                  logs={maintenanceLogs}
                  assets={assets}
                  depots={depots}
                  profile={profile}
                  presetAsset={presetMaintenanceAsset}
                  onClearPresetAsset={() => setPresetMaintenanceAsset(null)}
                  onCreateLog={handleCreateMaintenance}
                  onUpdateStatus={handleUpdateMaintenanceStatus}
                  onDeleteLog={handleDeleteMaintenance}
                />
              )}

              {activeTab === 'opname' && (
                <OpnameView
                  assets={assets}
                  depots={depots}
                  opnames={opnames}
                  defaultAuditor={profile.displayName}
                  onSaveOpname={handleSaveOpname}
                  onOpenScanner={() => setScannerOpen(true)}
                />
              )}

              {activeTab === 'transfers' && (
                <TransfersView
                  transfers={transfers}
                  assets={assets}
                  depots={depots}
                  profile={profile}
                  presetAsset={presetTransferAsset}
                  onClearPresetAsset={() => setPresetTransferAsset(null)}
                  onCreateTransfer={handleCreateTransfer}
                  onApproveReject={handleApproveReject}
                  onShip={handleShip}
                  onReceive={handleReceive}
                  onDelete={handleDeleteTransfer}
                />
              )}

              {activeTab === 'damages' && (
                <DamagesView
                  damages={damages}
                  assets={assets}
                  depots={depots}
                  defaultReporter={profile.displayName}
                  onCreateDamage={handleCreateDamage}
                  onUpdateStatus={handleUpdateDamageStatus}
                />
              )}

              {activeTab === 'losses' && (
                <LossesView
                  losses={losses}
                  assets={assets}
                  depots={depots}
                  onCreateLoss={handleCreateLoss}
                  onUpdateLoss={handleUpdateLoss}
                  onProposeDisposal={handleProposeDisposalFromLoss}
                />
              )}

              {activeTab === 'disposals' && (
                <DisposalsView
                  disposals={disposals}
                  assets={assets}
                  depots={depots}
                  isAdmin={profile.role === 'admin'}
                  onCreateDisposal={handleCreateDisposal}
                  onDecideDisposal={handleDecideDisposal}
                />
              )}

              {activeTab === 'reports' && <ReportsView bundle={exportBundle} />}

              {activeTab === 'master' && (
                <DepotsView
                  depots={depots}
                  assets={assets}
                  isAdmin={profile.role === 'admin'}
                  onInspectDepot={(depotId) => {
                    setPresetDepotFilter(depotId);
                    setPresetCategoryFilter('all');
                    setActiveTab('assets');
                  }}
                  onSaveDepot={handleSaveDepot}
                />
              )}

              {activeTab === 'activity' && <ActivityView logs={activities} />}

              {activeTab === 'gas' && (
                <GasIntegrationView
                  settings={settings}
                  onSaveSettings={handleSaveSettings}
                  syncPayload={gasSyncPayload}
                  onToast={showToast}
                />
              )}

              {activeTab === 'guide' && <GuideView />}

              {activeTab === 'settings' && (
                <SettingsView
                  settings={settings}
                  onSaveSettings={handleSaveSettings}
                  profile={profile}
                  users={teamUsers}
                  depots={depots}
                  onUpdateAccess={handleUpdateAccess}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* QR Scanner Modal */}
      <QRScannerModal
        open={scannerOpen}
        assets={assets}
        depots={depots}
        onClose={() => setScannerOpen(false)}
        onSelectAsset={(asset) => {
          setActiveTab('assets');
          setInspectAssetId(asset.id);
        }}
      />

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-lg border text-xs font-medium shadow-md no-print ${
            toast.kind === 'ok'
              ? 'bg-[#0E4D57] text-white border-[#0A3A42]'
              : 'bg-red-700 text-white border-red-800'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
