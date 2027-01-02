import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { Menu, QrCode, RefreshCw } from 'lucide-react';
import { auth, db, googleProvider, testConnection } from './firebase';
import {
  approveOrRejectTransfer,
  archiveAsset,
  cleanupDuplicateDepots,
  createAsset,
  createMaintenanceLog,
  createTransferRequest,
  dedupeAndCanonicalizeDepots,
  deleteDepot,
  deleteUserProfile,
  ensureUserProfile,
  fetchAllUsers,
  fetchArchivedAssets,
  fetchAssets,
  fetchDepots,
  fetchMaintenanceLogs,
  fetchTransfers,
  importAssetsBatch,
  permanentlyDeleteArchivedAsset,
  receiveTransferAtomic,
  removeMaintenanceLog,
  removeTransfer,
  restoreArchivedAsset,
  saveDepot,
  seedSampleNetwork,
  shipTransfer,
  syncMasterDepots,
  syncSpreadsheetDatabase,
  updateAsset,
  updateMaintenanceStatus,
  updateUserAccess,
  type ImportAssetRow,
} from './services/firestoreService';
import type {
  ArchivedAsset,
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
import type { FullExportBundle } from './lib/excelExport';
import { parseFriendlyError, parseAssetCodeFromQr } from './lib/format';
import { SEED_DEPOTS } from './lib/seedData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate, PendingApprovalScreen } from './components/AuthGate';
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
  ReportsView,
  SettingsView,
} from './components/ReportsAndIntegrationViews';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ArchiveView } from './components/ArchiveView';
import { QRScannerModal } from './components/QRScannerModal';
import { ScanView } from './components/ScanView';
import { QRAssetBox, type QRAssetActionTab } from './components/QRAssetBox';
import {
  FlyToCardProvider,
  LiquidBackdrop,
  ScrollProgressBar,
  SpotlightCard,
  useFlyToCard,
  useGlobalSpotlightTracker,
  useScrollDrivenMotion,
} from './components/GlassEffects';

const STORAGE_KEYS = {
  assetMeta: 'depoaset_v2_asset_meta',
  loans: 'depoaset_v2_loans',
  opnames: 'depoaset_v2_opnames',
  damages: 'depoaset_v2_damages',
  losses: 'depoaset_v2_losses',
  disposals: 'depoaset_v2_disposals',
  activities: 'depoaset_v2_activities',
  settings: 'depoaset_v2_settings',
  archivedMeta: 'depoaset_v2_archived_meta',
  spreadsheetSyncDone: 'depoaset_spreadsheet_v1_synced',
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

const VALID_QR_ACTIONS: QRAssetActionTab[] = ['overview', 'update', 'mutasi', 'opname', 'riwayat'];

function readInitialQrParams(): { code: string | null; action: QRAssetActionTab } {
  if (typeof window === 'undefined') return { code: null, action: 'overview' };
  const params = new URLSearchParams(window.location.search);
  const rawQr = params.get('qr');
  const code = rawQr ? parseAssetCodeFromQr(rawQr) : null;
  const rawAction = (params.get('action') || '').toLowerCase() as QRAssetActionTab;
  const action = VALID_QR_ACTIONS.includes(rawAction) ? rawAction : 'overview';
  return { code: code || null, action };
}

interface SpreadsheetAssetRow {
  id: string;
  assetCode: string;
  name: string;
  category: AssetCategory;
  brandModel?: string;
  serialOrPlate?: string;
  depotId: string;
  roomOrZone?: string;
  quantity?: number;
  unit?: string;
  condition?: Asset['condition'];
  status?: Asset['status'];
  purchaseDate?: string;
  purchaseValue?: number;
  nextServiceDate?: string;
  notes?: string;
  picName?: string;
}

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: 'Dashboard',
  assets: 'Data Aset & Inventaris',
  scan: 'Scan QR Aset',
  loans: 'Peminjaman Aset',
  maintenance: 'Perawatan & Jadwal Servis',
  opname: 'Opname Aset Fisik',
  transfers: 'Mutasi & Transfer DEPO',
  damages: 'Laporan Kerusakan',
  losses: 'Laporan Kehilangan',
  disposals: 'Penghapusan Aset',
  reports: 'Laporan Excel Multi-Sheet',
  master: 'Master DEPO',
  activity: 'Riwayat Aktivitas',
  archive: 'Arsip Aset (30 Hari)',
  settings: 'Pengaturan & Hak Akses',
};

function WorkspaceApp() {
  useGlobalSpotlightTracker();
  const { fly } = useFlyToCard();
  const [headerScrolled, setHeaderScrolled] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [checkingApproval, setCheckingApproval] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const pendingSignupNameRef = useRef<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [approvedTransition, setApprovedTransition] = useState(false);
  const approvedTimerRef = useRef<number | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useScrollDrivenMotion(activeTab);

  useEffect(() => {
    const onScroll = () => setHeaderScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  // Firestore core collections
  const [depots, setDepots] = useState<Depot[]>([]);
  const [rawDuplicateDepotIds, setRawDuplicateDepotIds] = useState<string[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [archivedAssets, setArchivedAssets] = useState<ArchivedAsset[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [maintenanceLogs, setMaintenanceLogs] = useState<MaintenanceLog[]>([]);
  const [teamUsers, setTeamUsers] = useState<UserProfile[]>([]);

  // Extended modules (localStorage + Google Sheets sync)
  const [assetMeta, setAssetMeta] = useState<Record<string, AssetMetaExtra>>(() =>
    readStorage(STORAGE_KEYS.assetMeta, {}),
  );
  const [archivedMeta, setArchivedMeta] = useState<Record<string, AssetMetaExtra>>(() =>
    readStorage(STORAGE_KEYS.archivedMeta, {}),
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
    const isLegacyDefaultOrg =
      saved.orgName === 'DepoAset Nusantara (DEPO)' ||
      saved.orgName === 'DepoAset Nusantara (8 Depo)';
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      orgName: isLegacyDefaultOrg ? '' : (saved.orgName ?? ''),
      qrFields: { ...DEFAULT_SETTINGS.qrFields, ...(saved.qrFields || {}) },
    };
  });

  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [spreadsheetSyncProgress, setSpreadsheetSyncProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const autoSyncTriggeredRef = useRef(false);
  const depotCleanupTriggeredRef = useRef(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [presetDepotFilter, setPresetDepotFilter] = useState('all');
  const [presetCategoryFilter, setPresetCategoryFilter] = useState('all');
  const [presetStatusFilter, setPresetStatusFilter] = useState('all');
  const [presetTransferAsset, setPresetTransferAsset] = useState<Asset | null>(null);
  const [presetMaintenanceAsset, setPresetMaintenanceAsset] = useState<Asset | null>(null);
  const [openCreateTrigger, setOpenCreateTrigger] = useState(0);
  const [inspectAssetId, setInspectAssetId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  // QR direct-link & public preview state
  const [pendingQrCode, setPendingQrCode] = useState<string | null>(() => readInitialQrParams().code);
  const [pendingQrAction, setPendingQrAction] = useState<QRAssetActionTab>(() => readInitialQrParams().action);
  const [scanInitialCode, setScanInitialCode] = useState<string | null>(null);
  const [scanInitialTab, setScanInitialTab] = useState<QRAssetActionTab>('overview');
  const [publicSnapshotAssets, setPublicSnapshotAssets] = useState<Asset[] | null>(null);
  const [publicSnapshotPicMap, setPublicSnapshotPicMap] = useState<Record<string, string>>({});
  const [publicSnapshotLoading, setPublicSnapshotLoading] = useState(false);
  const [opnamePresetDepot, setOpnamePresetDepot] = useState<string | undefined>(undefined);
  const [opnamePresetQuery, setOpnamePresetQuery] = useState<string | undefined>(undefined);

  // Sync extended state to localStorage
  useEffect(() => writeStorage(STORAGE_KEYS.assetMeta, assetMeta), [assetMeta]);
  useEffect(() => writeStorage(STORAGE_KEYS.archivedMeta, archivedMeta), [archivedMeta]);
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

  // Load non-sensitive public spreadsheet snapshot when an unauthenticated device opens ?qr=CODE
  useEffect(() => {
    if (!pendingQrCode || profile || publicSnapshotAssets !== null) return;
    let active = true;
    setPublicSnapshotLoading(true);
    fetch('/data/spreadsheet_assets.json')
      .then((res) => (res.ok ? res.json() : []))
      .then((rows: SpreadsheetAssetRow[]) => {
        if (!active) return;
        const picMap: Record<string, string> = {};
        const mapped: Asset[] = (Array.isArray(rows) ? rows : []).map((row) => {
          if (row.picName) picMap[row.id] = row.picName;
          return {
            id: row.id,
            assetCode: row.assetCode,
            name: row.name,
            category: row.category,
            brandModel: row.brandModel || '',
            serialOrPlate: row.serialOrPlate || '',
            depotId: row.depotId,
            roomOrZone: row.roomOrZone || '',
            quantity: Number(row.quantity) || 1,
            unit: row.unit || 'Unit',
            condition: row.condition || 'Baik-Digunakan',
            status: row.status || 'Aktif',
            purchaseDate: row.purchaseDate || '',
            purchaseValue: Number(row.purchaseValue) || 0,
            nextServiceDate: row.nextServiceDate || '',
            notes: row.notes || '',
            ownerId: '',
          };
        });
        setPublicSnapshotPicMap(picMap);
        setPublicSnapshotAssets(mapped);
      })
      .catch(() => {
        if (active) setPublicSnapshotAssets([]);
      })
      .finally(() => {
        if (active) setPublicSnapshotLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pendingQrCode, profile, publicSnapshotAssets]);

  // Redirect authenticated user coming from a ?qr= link to Scan view or Opname view
  useEffect(() => {
    if (!authReady || !profile) return;
    if (profile.role === 'pending' || profile.role === 'rejected') return;
    if (!pendingQrCode || dataLoading) return;

    const normalized = pendingQrCode.toUpperCase();
    const matched = assets.find(
      (a) =>
        a.assetCode.toUpperCase() === normalized ||
        a.serialOrPlate.toUpperCase() === normalized,
    );

    if (pendingQrAction === 'opname') {
      setOpnamePresetDepot(matched?.depotId);
      setOpnamePresetQuery(matched?.assetCode || pendingQrCode);
      setActiveTab('opname');
      const url = new URL(window.location.href);
      url.searchParams.delete('qr');
      url.searchParams.delete('action');
      window.history.replaceState(null, '', url.pathname + url.search);
    } else {
      setScanInitialCode(pendingQrCode);
      setScanInitialTab(pendingQrAction || 'overview');
      setActiveTab('scan');
    }

    setPendingQrCode(null);
    setPendingQrAction('overview');
  }, [authReady, profile, pendingQrCode, pendingQrAction, dataLoading, assets]);

  const loadWorkspaceData = useCallback(
    async (userProfile: UserProfile) => {
      setDataLoading(true);
      try {
        const isAdmin = userProfile.role === 'admin';
        const canArchive = isAdmin || userProfile.role === 'depot_manager';
        const [dList, aList, tList, mList, arcRes] = await Promise.all([
          fetchDepots(isAdmin),
          fetchAssets(userProfile),
          fetchTransfers(userProfile),
          fetchMaintenanceLogs(userProfile),
          canArchive
            ? fetchArchivedAssets(userProfile)
            : Promise.resolve({ items: [] as ArchivedAsset[], purgedIds: [] as string[] }),
        ]);
        const { depots: cleanDepots, aliasMap, duplicateIds } = dedupeAndCanonicalizeDepots(dList);
        const remapDepot = (id: string) => aliasMap.get(id) || id;

        setDepots(cleanDepots);
        setRawDuplicateDepotIds(duplicateIds);
        setAssets(
          aliasMap.size > 0
            ? aList.map((a) => ({ ...a, depotId: remapDepot(a.depotId) }))
            : aList,
        );
        setTransfers(
          aliasMap.size > 0
            ? tList.map((t) => ({
                ...t,
                fromDepotId: remapDepot(t.fromDepotId),
                toDepotId: remapDepot(t.toDepotId),
              }))
            : tList,
        );
        setMaintenanceLogs(
          aliasMap.size > 0
            ? mList.map((m) => ({ ...m, depotId: remapDepot(m.depotId) }))
            : mList,
        );
        setArchivedAssets(
          aliasMap.size > 0
            ? arcRes.items.map((a) => ({ ...a, depotId: remapDepot(a.depotId) }))
            : arcRes.items,
        );

        if (arcRes.purgedIds.length > 0) {
          setArchivedMeta((prev) => {
            const next = { ...prev };
            for (const pid of arcRes.purgedIds) {
              delete next[pid];
            }
            return next;
          });
        }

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
        setArchivedAssets([]);
        setTransfers([]);
        setMaintenanceLogs([]);
        setTeamUsers([]);
        setAuthReady(true);
        return;
      }
      try {
        const resolvedName =
          pendingSignupNameRef.current ||
          user.displayName ||
          user.email?.split('@')[0] ||
          'Pengguna';
        pendingSignupNameRef.current = null;
        const p = await ensureUserProfile(
          user.uid,
          resolvedName,
          user.email,
          user.emailVerified,
        );
        setProfile(p);
        setAuthError(null);
        if (p.role !== 'pending' && p.role !== 'rejected') {
          await loadWorkspaceData(p);
        }
      } catch (err) {
        setAuthError(parseFriendlyError(err));
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [loadWorkspaceData]);

  async function handleSignInGoogle(rememberMe: boolean) {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence,
      );
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(parseFriendlyError(error));
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignInEmail(email: string, password: string, rememberMe: boolean) {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence,
      );
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      setAuthError(parseFriendlyError(error));
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleCreateAccount(fullName: string, email: string, password: string) {
    setAuthLoading(true);
    setAuthError(null);
    pendingSignupNameRef.current = fullName.trim();
    try {
      await setPersistence(auth, browserLocalPersistence);
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: fullName.trim() });
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Ignore verification mail throttling/errors so pending registration still completes
      }
      const p = await ensureUserProfile(
        cred.user.uid,
        fullName.trim(),
        cred.user.email,
        false,
      );
      setProfile(p);
      showToast('ok', 'Akun berhasil dibuat. Menunggu persetujuan Admin Pusat.');
    } catch (error) {
      pendingSignupNameRef.current = null;
      setAuthError(parseFriendlyError(error));
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleResendVerification() {
    const user = auth.currentUser;
    if (!user) return;
    try {
      await sendEmailVerification(user);
      showToast('ok', 'Email verifikasi telah dikirim ulang. Cek kotak masuk atau folder spam.');
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  const triggerApprovalCelebration = useCallback(
    async (approvedProfile: UserProfile) => {
      setApprovedTransition(true);
      setProfile(approvedProfile);
      await loadWorkspaceData(approvedProfile);
      showToast('ok', 'Akses Anda telah disetujui oleh Admin Pusat! Selamat datang.');
      if (approvedTimerRef.current) window.clearTimeout(approvedTimerRef.current);
      approvedTimerRef.current = window.setTimeout(() => {
        setApprovedTransition(false);
        approvedTimerRef.current = null;
      }, 3000);
    },
    [loadWorkspaceData, showToast],
  );

  // Real-time listener while waiting for Admin Pusat approval so mascot celebrates immediately!
  useEffect(() => {
    if (!profile || profile.role !== 'pending') return;
    const unsub = onSnapshot(
      doc(db, 'users', profile.id),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Omit<UserProfile, 'id'>;
        if (data.role !== 'pending') {
          const nextProfile: UserProfile = {
            id: snap.id,
            ...data,
            email: profile.email,
          };
          if (data.role !== 'rejected') {
            void triggerApprovalCelebration(nextProfile);
          } else {
            setProfile(nextProfile);
          }
        }
      },
      () => {
        // Ignore transient snapshot permission errors
      },
    );
    return () => unsub();
  }, [profile, triggerApprovalCelebration]);

  useEffect(() => {
    return () => {
      if (approvedTimerRef.current) window.clearTimeout(approvedTimerRef.current);
    };
  }, []);

  async function handleSignOut() {
    if (approvedTimerRef.current) {
      window.clearTimeout(approvedTimerRef.current);
      approvedTimerRef.current = null;
    }
    setApprovedTransition(false);
    await signOut(auth);
  }

  async function handleRefreshAccess() {
    const user = auth.currentUser;
    if (!user) return;
    setCheckingApproval(true);
    try {
      const p = await ensureUserProfile(
        user.uid,
        user.displayName || user.email?.split('@')[0] || 'Pengguna',
        user.email,
        user.emailVerified,
      );
      if (p.role !== 'pending' && p.role !== 'rejected') {
        await triggerApprovalCelebration(p);
      } else {
        setProfile(p);
        showToast('ok', 'Status akun Anda masih menunggu persetujuan Admin Pusat.');
      }
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    } finally {
      setCheckingApproval(false);
    }
  }

  async function handleSeed() {
    if (!profile) return;
    setSeeding(true);
    try {
      await seedSampleNetwork(profile.id);
      await loadWorkspaceData(profile);
      addActivity('memuat data contoh jaringan DEPO', 'Master DEPO', 'Data depo, aset awal, mutasi & jadwal servis');
      showToast('ok', 'Data contoh DEPO beserta aset dan riwayat transfer berhasil dimuat.');
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    } finally {
      setSeeding(false);
    }
  }

  function handleNavigate(
    tab: NavTab,
    preset?: { depotId?: string; category?: AssetCategory; status?: 'Aktif' | 'Nonaktif' },
  ) {
    setPresetDepotFilter(preset?.depotId || 'all');
    setPresetCategoryFilter(preset?.category || 'all');
    setPresetStatusFilter(preset?.status || 'all');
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

  const handleSyncSpreadsheetDatabase = useCallback(
    async (targetProfile?: UserProfile, silentIfComplete = false) => {
      const p = targetProfile || profile;
      if (!p || p.role !== 'admin') return;
      setSpreadsheetSyncProgress({ done: 0, total: 1262 });
      try {
        const res = await syncSpreadsheetDatabase(p.id, (done, total) => {
          setSpreadsheetSyncProgress({ done, total });
        });
        window.localStorage.setItem(STORAGE_KEYS.spreadsheetSyncDone, '1');

        // Hydrate PIC names from spreadsheet into assetMeta without overwriting user edits
        if (Object.keys(res.picMap).length > 0) {
          setAssetMeta((prev) => {
            const next = { ...prev };
            for (const [assetId, picName] of Object.entries(res.picMap)) {
              const current = next[assetId];
              if (!current) {
                next[assetId] = {
                  usefulLifeYears: settings.defaultUsefulLifeYears,
                  salvageValue: 0,
                  picName,
                  warrantyUntil: '',
                };
              } else if (!current.picName) {
                next[assetId] = { ...current, picName };
              }
            }
            return next;
          });
        }

        await loadWorkspaceData(p);

        if (res.imported > 0 || res.createdDepots > 0) {
          addActivity(
            'menyinkronkan database spreadsheet',
            'Data Aset',
            `${res.imported} aset masuk${res.createdDepots > 0 ? `, ${res.createdDepots} depo dibuat` : ''} (total ${res.totalRows} baris)`,
          );
          showToast(
            'ok',
            `${res.imported} aset spreadsheet berhasil dimasukkan ke database (${res.totalRows} total).`,
          );
        } else if (!silentIfComplete) {
          showToast('ok', `Seluruh ${res.totalRows} aset spreadsheet sudah ada di database.`);
        }
      } catch (error) {
        showToast('err', parseFriendlyError(error));
      } finally {
        setSpreadsheetSyncProgress(null);
      }
    },
    [profile, settings.defaultUsefulLifeYears, loadWorkspaceData, addActivity, showToast],
  );

  // Auto-import all 1,262 spreadsheet assets once on first Admin load
  useEffect(() => {
    if (!profile || profile.role !== 'admin' || dataLoading || autoSyncTriggeredRef.current) return;
    const alreadySynced = window.localStorage.getItem(STORAGE_KEYS.spreadsheetSyncDone) === '1';
    if (alreadySynced && assets.length >= 1200) return;
    if (assets.length >= 1262 && depots.length >= 9) {
      window.localStorage.setItem(STORAGE_KEYS.spreadsheetSyncDone, '1');
      return;
    }
    autoSyncTriggeredRef.current = true;
    void handleSyncSpreadsheetDatabase(profile, true);
  }, [profile, dataLoading, assets.length, depots.length, handleSyncSpreadsheetDatabase]);

  // Auto-remove duplicate / non-uppercase depots (keep strictly the 9 uppercase depots)
  useEffect(() => {
    if (!profile || profile.role !== 'admin' || dataLoading) return;
    if (rawDuplicateDepotIds.length === 0) return;
    if (depotCleanupTriggeredRef.current) return;

    depotCleanupTriggeredRef.current = true;
    void (async () => {
      try {
        const res = await cleanupDuplicateDepots(profile.id);
        await loadWorkspaceData(profile);
        if (res.deletedDepots > 0) {
          addActivity(
            'menghapus duplikat depo huruf kecil',
            'Master DEPO',
            `${res.deletedDepots} duplikat dihapus${res.migratedAssets > 0 ? `, ${res.migratedAssets} aset dipindahkan` : ''} — tersisa 9 depo kapital`,
          );
          showToast(
            'ok',
            `${res.deletedDepots} duplikat depo dihapus. Tersisa 9 DEPO kapital.`,
          );
        }
      } catch (error) {
        depotCleanupTriggeredRef.current = false;
        showToast('err', parseFriendlyError(error));
      }
    })();
  }, [profile, dataLoading, rawDuplicateDepotIds.length, loadWorkspaceData, addActivity, showToast]);

  async function handleDeleteDepot(target: Depot) {
    if (!profile || profile.role !== 'admin') return;
    try {
      const cleanup = await cleanupDuplicateDepots(profile.id);
      if (cleanup.deletedDepots === 0) {
        await deleteDepot(target.id);
      }
      await loadWorkspaceData(profile);
      addActivity('menghapus depo duplikat', 'Master DEPO', target.name);
      showToast('ok', `Depo "${target.name}" berhasil dihapus.`);
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  async function handleSyncMasterDepots() {
    if (!profile) return;
    try {
      const { created, updated, deleted } = await syncMasterDepots(depots, profile.id);
      await loadWorkspaceData(profile);
      if (created === 0 && updated === 0 && deleted === 0) {
        showToast('ok', 'Seluruh 9 DEPO kapital sudah sinkron dan bersih.');
      } else {
        addActivity(
          'menerapkan master 9 DEPO spreadsheet',
          'Master DEPO',
          `${created} baru, ${updated} diperbarui, ${deleted} duplikat dihapus`,
        );
        showToast(
          'ok',
          `9 DEPO kapital diterapkan (${created} baru, ${updated} diperbarui, ${deleted} duplikat dihapus).`,
        );
      }
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  async function handleImportAssets(rows: ImportAssetRow[]) {
    if (!profile) return;
    const { imported, createdDepots } = await importAssetsBatch(rows, depots, profile.id);
    await loadWorkspaceData(profile);
    addActivity(
      'mengimpor data aset dari spreadsheet',
      'Data Aset',
      `${imported} aset${createdDepots > 0 ? `, ${createdDepots} depo baru` : ''}`,
    );
    showToast(
      'ok',
      `${imported} aset berhasil diimpor${createdDepots > 0 ? ` (${createdDepots} depo baru dibuat otomatis)` : ''}.`,
    );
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
    fly({ targetId: 'fly-target-assets', label: payload.assetCode });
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
    if (!target) return;
    try {
      const savedMeta = assetMeta[assetId];
      const archiveId = await archiveAsset(target, profile.id, profile.displayName);
      if (savedMeta) {
        setArchivedMeta((prev) => ({ ...prev, [archiveId]: savedMeta }));
      }
      setAssetMeta((prev) => {
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
      await loadWorkspaceData(profile);
      fly({ targetId: 'fly-target-archive', label: target.assetCode });
      addActivity(
        'memindahkan aset ke arsip',
        'Arsip',
        `${target.assetCode} — ${target.name} (otomatis terhapus dalam 30 hari)`,
      );
      showToast('ok', `"${target.name}" dipindahkan ke Arsip (tersimpan 30 hari).`);
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  async function handleRestoreArchivedAsset(item: ArchivedAsset) {
    if (!profile) return;
    try {
      const restoredId = await restoreArchivedAsset(item, profile.id);
      const savedMeta = archivedMeta[item.id];
      if (savedMeta) {
        setAssetMeta((prev) => ({ ...prev, [restoredId]: savedMeta }));
        setArchivedMeta((prev) => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
      }
      await loadWorkspaceData(profile);
      addActivity('memulihkan aset dari arsip', 'Arsip', `${item.assetCode} — ${item.name}`);
      showToast('ok', `"${item.name}" berhasil dipulihkan ke Data Aset.`);
    } catch (error) {
      showToast('err', parseFriendlyError(error));
    }
  }

  async function handleDeleteArchivedPermanent(item: ArchivedAsset) {
    if (!profile) return;
    try {
      await permanentlyDeleteArchivedAsset(item.id);
      setArchivedMeta((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      await loadWorkspaceData(profile);
      addActivity('menghapus permanen aset dari arsip', 'Arsip', `${item.assetCode} — ${item.name}`);
      showToast('ok', `"${item.name}" dihapus permanen.`);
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
    fly({ targetId: 'fly-target-transfers', label: payload.asset.assetCode });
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
      fly({ targetId: 'fly-target-maintenance', label: payload.asset.assetCode });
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

  async function handleDeleteUser(target: UserProfile) {
    if (!profile) return;
    try {
      await deleteUserProfile(target.id);
      await loadWorkspaceData(profile);
      addActivity(
        'menghapus pengguna',
        'Pengaturan',
        target.email ? `${target.displayName} (${target.email})` : target.displayName,
      );
      showToast('ok', `Pengguna "${target.displayName}" berhasil dihapus.`);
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
    fly({ targetId: 'fly-target-loans', label: payload.assetCode });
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
    fly({ targetId: 'fly-target-damages', label: payload.assetCode });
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
    fly({ targetId: 'fly-target-losses', label: payload.assetCode });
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
    fly({ targetId: 'fly-target-disposals', label: asset.assetCode });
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

  const sidebarBadges: Partial<Record<NavTab, number>> = useMemo(
    () => ({
      loans: loans.filter((l) => l.status === 'Dipinjam').length,
      maintenance: maintenanceLogs.filter((m) => m.status !== 'Selesai').length,
      transfers: transfers.filter((t) => t.isOpen).length,
      damages: damages.filter((d) => d.status !== 'Sudah diperbaiki').length,
      losses: losses.filter((l) => l.status !== 'Ditemukan kembali' && l.status !== 'Dihapuskan').length,
      disposals: disposals.filter((d) => d.status === 'Menunggu persetujuan').length,
      archive: archivedAssets.length,
      settings: teamUsers.filter((u) => u.role === 'pending').length,
    }),
    [loans, maintenanceLogs, transfers, damages, losses, disposals, archivedAssets, teamUsers],
  );

  const publicDepots: Depot[] = useMemo(
    () =>
      SEED_DEPOTS.map((d) => ({
        ...d,
        isActive: true,
        ownerId: '',
      })),
    [],
  );

  const matchedPublicAsset = useMemo(() => {
    if (!pendingQrCode || !publicSnapshotAssets) return null;
    const normalized = pendingQrCode.toUpperCase();
    return (
      publicSnapshotAssets.find(
        (a) =>
          a.assetCode.toUpperCase() === normalized ||
          a.serialOrPlate.toUpperCase() === normalized,
      ) || null
    );
  }, [pendingQrCode, publicSnapshotAssets]);

  const handlePublicRequestLogin = useCallback(
    (desiredAction?: QRAssetActionTab) => {
      const nextAction = desiredAction || 'overview';
      setPendingQrAction(nextAction);
      if (pendingQrCode) {
        const url = new URL(window.location.href);
        url.searchParams.set('qr', pendingQrCode);
        if (nextAction !== 'overview') {
          url.searchParams.set('action', nextAction);
        } else {
          url.searchParams.delete('action');
        }
        window.history.replaceState(null, '', url.pathname + url.search);
      }
      void handleSignInGoogle(true);
    },
    [pendingQrCode],
  );

  const handleClosePublicPreview = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('qr');
    url.searchParams.delete('action');
    window.history.replaceState(null, '', url.pathname + url.search);
    setPendingQrCode(null);
    setPendingQrAction('overview');
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden">
        <LiquidBackdrop />
        <SpotlightCard liquid className="px-8 py-7 text-center">
          <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-indigo-950 font-medium">Memuat ruang kerja Inventaris.Aset...</p>
        </SpotlightCard>
      </div>
    );
  }

  if (!profile) {
    if (pendingQrCode) {
      const previewMeta: AssetMetaExtra | undefined = matchedPublicAsset
        ? assetMeta[matchedPublicAsset.id] ||
          (publicSnapshotPicMap[matchedPublicAsset.id]
            ? {
                usefulLifeYears: settings.defaultUsefulLifeYears,
                salvageValue: 0,
                picName: publicSnapshotPicMap[matchedPublicAsset.id],
                warrantyUntil: '',
              }
            : undefined)
        : undefined;

      return (
        <div className="min-h-screen px-4 py-6 sm:py-10 flex flex-col items-center relative overflow-hidden">
          <LiquidBackdrop />
          <div className="w-full max-w-2xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-sm">
                  <QrCode className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 leading-tight">Inventaris.Aset</p>
                  <p className="text-[11px] text-indigo-900/65 leading-tight">Pratinjau Kartu QR Aset</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handlePublicRequestLogin('overview')}
                disabled={authLoading}
                className="px-3.5 py-1.5 text-xs font-medium liquid-btn rounded-xl cursor-pointer disabled:opacity-60"
              >
                {authLoading ? 'Memproses...' : 'Masuk Web'}
              </button>
            </div>

            {publicSnapshotLoading ? (
              <SpotlightCard liquid className="p-10 text-center">
                <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-800">Menghubungkan ke data aset...</p>
                <p className="text-xs text-slate-500 font-mono mt-1">{pendingQrCode}</p>
              </SpotlightCard>
            ) : matchedPublicAsset ? (
              <QRAssetBox
                asset={matchedPublicAsset}
                depots={publicDepots}
                profile={null}
                meta={previewMeta}
                defaultUsefulLifeYears={settings.defaultUsefulLifeYears}
                initialTab={pendingQrAction}
                isPublicPreview={true}
                onRequestLogin={handlePublicRequestLogin}
                onOpenFullApp={handleClosePublicPreview}
              />
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-900">
                  Aset tidak ditemukan di katalog publik
                </p>
                <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
                  Kode QR <span className="font-mono font-medium text-slate-700">{pendingQrCode}</span>{' '}
                  mungkin merupakan aset baru yang tersimpan di database privat. Silakan masuk dengan
                  akun Google untuk melihat detail terbarunya.
                </p>
                {authError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 max-w-md mx-auto">
                    {authError}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handlePublicRequestLogin('overview')}
                    disabled={authLoading}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer"
                  >
                    Masuk dengan Google
                  </button>
                  <button
                    type="button"
                    onClick={handleClosePublicPreview}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    Kembali ke Halaman Login
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <AuthGate
        onSignInGoogle={(remember) => void handleSignInGoogle(remember)}
        onSignInEmail={handleSignInEmail}
        onCreateAccount={handleCreateAccount}
        loading={authLoading}
        error={authError}
        onClearError={() => setAuthError(null)}
      />
    );
  }

  if (profile.role === 'pending' || profile.role === 'rejected' || approvedTransition) {
    return (
      <PendingApprovalScreen
        profile={profile}
        checking={checkingApproval}
        emailVerified={Boolean(auth.currentUser?.emailVerified)}
        approvedTransition={approvedTransition}
        onEnterWorkspace={() => {
          if (approvedTimerRef.current) {
            window.clearTimeout(approvedTimerRef.current);
            approvedTimerRef.current = null;
          }
          setApprovedTransition(false);
        }}
        onResendVerification={handleResendVerification}
        onRefresh={() => void handleRefreshAccess()}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  return (
    <div className="min-h-screen flex relative">
      <LiquidBackdrop />
      <OfflineIndicator />

      <Sidebar
        activeTab={activeTab}
        onSelect={(tab) => {
          if (tab !== 'assets') {
            setPresetDepotFilter('all');
            setPresetCategoryFilter('all');
            setPresetStatusFilter('all');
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
        {/* Sticky Liquid Glass Header */}
        <header
          className={`h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sticky top-0 z-30 no-print liquid-header ${
            headerScrolled ? 'is-scrolled' : ''
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden p-1.5 text-indigo-900 hover:bg-indigo-100/70 rounded-xl cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="liquid-header-title text-base sm:text-lg font-semibold tracking-tight text-indigo-950 truncate">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setActiveTab('scan')}
              title="Scan QR Aset"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-950 bg-white/75 border border-white/80 hover:bg-white rounded-xl cursor-pointer whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md transition-all"
            >
              <QrCode className="w-3.5 h-3.5 text-indigo-700" />
              Scan QR
            </button>
            <button
              type="button"
              onClick={() => loadWorkspaceData(profile)}
              disabled={dataLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-950 bg-white/75 border border-white/80 hover:bg-white rounded-xl transition-all cursor-pointer whitespace-nowrap disabled:opacity-60 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-indigo-700 ${dataLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Segarkan</span>
            </button>
          </div>
          <ScrollProgressBar />
        </header>

        {/* Main viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {spreadsheetSyncProgress && (
            <div className="mb-4 bg-[#E0E7FF] border border-[#3730A3]/20 rounded-xl px-4 py-3 flex items-center justify-between gap-4 no-print">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#3730A3]">
                  Mengimpor database aset spreadsheet ke Firestore...
                </p>
                <p className="text-[11px] text-[#3730A3]/80 font-mono tabular-nums mt-0.5">
                  {spreadsheetSyncProgress.done} / {spreadsheetSyncProgress.total} aset diproses (9 lokasi: 8 DEPO + REGION JATIM 1)
                </p>
              </div>
              <div className="w-36 h-2 bg-white/80 rounded-full overflow-hidden shrink-0">
                <div
                  className="h-full bg-[#3730A3] transition-all duration-300"
                  style={{
                    width: `${
                      spreadsheetSyncProgress.total > 0
                        ? Math.min(100, Math.round((spreadsheetSyncProgress.done / spreadsheetSyncProgress.total) * 100))
                        : 15
                    }%`,
                  }}
                />
              </div>
            </div>
          )}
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
                  onOpenScanner={() => setActiveTab('scan')}
                />
              )}

              {activeTab === 'assets' && (
                <AssetsView
                  key={`${presetDepotFilter}-${presetCategoryFilter}-${presetStatusFilter}`}
                  assets={assets}
                  depots={depots}
                  profile={profile}
                  assetMeta={assetMeta}
                  settings={settings}
                  initialDepotFilter={presetDepotFilter}
                  initialCategoryFilter={presetCategoryFilter}
                  initialStatusFilter={presetStatusFilter}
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
                  onUpdateAssetAction={(assetId, action) => {
                    setAssetMeta((prev) => {
                      const current = prev[assetId] || {
                        usefulLifeYears: settings.defaultUsefulLifeYears,
                        salvageValue: 0,
                        picName: '',
                        warrantyUntil: '',
                      };
                      return { ...prev, [assetId]: { ...current, action } };
                    });
                    const found = assets.find((a) => a.id === assetId);
                    addActivity(
                      `mengubah tindakan aset ke ${action}`,
                      'Data Aset',
                      found ? `${found.assetCode} — ${found.name}` : assetId,
                    );
                    showToast('ok', `Tindakan untuk ${found?.name || 'aset'} diset ke "${action}".`);
                  }}
                  onScheduleMaintenance={(asset) => {
                    setPresetMaintenanceAsset(asset);
                    setActiveTab('maintenance');
                  }}
                  onImportAssets={handleImportAssets}
                  onSyncSpreadsheetDatabase={() => handleSyncSpreadsheetDatabase()}
                  spreadsheetSyncProgress={spreadsheetSyncProgress}
                />
              )}

              {activeTab === 'scan' && (
                <ScanView
                  assets={assets}
                  depots={depots}
                  profile={profile}
                  assetMeta={assetMeta}
                  defaultUsefulLifeYears={settings.defaultUsefulLifeYears}
                  transfers={transfers}
                  maintenanceLogs={maintenanceLogs}
                  damages={damages}
                  loans={loans}
                  activities={activities}
                  initialAssetCode={scanInitialCode}
                  initialActionTab={scanInitialTab}
                  onClearInitialAssetCode={() => {
                    setScanInitialCode(null);
                    setScanInitialTab('overview');
                  }}
                  onUpdateAsset={handleUpdateAsset}
                  onCreateTransfer={handleCreateTransfer}
                  onApproveReject={handleApproveReject}
                  onOpenOpname={(asset) => {
                    setOpnamePresetDepot(asset.depotId);
                    setOpnamePresetQuery(asset.assetCode);
                    setActiveTab('opname');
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
                  presetDepotId={opnamePresetDepot}
                  presetQuery={opnamePresetQuery}
                  onClearPreset={() => {
                    setOpnamePresetDepot(undefined);
                    setOpnamePresetQuery(undefined);
                  }}
                  onSaveOpname={handleSaveOpname}
                  onOpenScanner={() => setActiveTab('scan')}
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
                    setPresetStatusFilter('all');
                    setActiveTab('assets');
                  }}
                  onSaveDepot={handleSaveDepot}
                  onSyncMasterDepots={handleSyncMasterDepots}
                  onDeleteDepot={handleDeleteDepot}
                />
              )}

              {activeTab === 'activity' && <ActivityView logs={activities} />}

              {activeTab === 'archive' && (
                <ArchiveView
                  items={archivedAssets}
                  depots={depots}
                  profile={profile}
                  onRestore={handleRestoreArchivedAsset}
                  onDeletePermanent={handleDeleteArchivedPermanent}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  settings={settings}
                  onSaveSettings={handleSaveSettings}
                  profile={profile}
                  users={teamUsers}
                  depots={depots}
                  onUpdateAccess={handleUpdateAccess}
                  onDeleteUser={handleDeleteUser}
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
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-2xl border text-xs font-medium backdrop-blur-xl shadow-[0_14px_34px_-10px_rgba(49,46,129,0.45)] no-print ${
            toast.kind === 'ok'
              ? 'bg-gradient-to-r from-indigo-900/90 to-blue-800/90 text-white border-white/25'
              : 'bg-red-700/92 text-white border-red-300/40'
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
      <FlyToCardProvider>
        <WorkspaceApp />
      </FlyToCardProvider>
    </ErrorBoundary>
  );
}
