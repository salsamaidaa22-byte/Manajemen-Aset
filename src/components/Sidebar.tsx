import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  Box,
  ClipboardCheck,
  Clock,
  Database,
  FileBarChart2,
  HandCoins,
  LayoutDashboard,
  LogOut,
  MapPinOff,
  Package,
  ScanLine,
  Settings,
  Wrench,
  X,
} from 'lucide-react';
import { ROLE_LABELS, type Depot, type UserProfile } from '../types';

export type NavTab =
  | 'dashboard'
  | 'scan'
  | 'assets'
  | 'loans'
  | 'maintenance'
  | 'opname'
  | 'transfers'
  | 'damages'
  | 'losses'
  | 'disposals'
  | 'reports'
  | 'master'
  | 'activity'
  | 'archive'
  | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  profile: UserProfile;
  depots: Depot[];
  badges: Partial<Record<NavTab, number>>;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_GROUPS: {
  title?: string;
  items: { id: NavTab; label: string; icon: typeof LayoutDashboard }[];
}[] = [
  {
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'assets', label: 'Data aset', icon: Package },
      { id: 'scan', label: 'Scan', icon: ScanLine },
      { id: 'loans', label: 'Peminjaman', icon: HandCoins },
      { id: 'maintenance', label: 'Perawatan', icon: Wrench },
      { id: 'opname', label: 'Opname aset', icon: ClipboardCheck },
    ],
  },
  {
    title: 'Operasional',
    items: [
      { id: 'transfers', label: 'Mutasi & transfer', icon: ArrowLeftRight },
      { id: 'damages', label: 'Kerusakan', icon: AlertTriangle },
      { id: 'losses', label: 'Kehilangan', icon: MapPinOff },
      { id: 'disposals', label: 'Penghapusan', icon: Archive },
      { id: 'archive', label: 'Arsip', icon: ArchiveRestore },
    ],
  },
  {
    title: 'Analitik & Master',
    items: [
      { id: 'reports', label: 'Laporan Excel', icon: FileBarChart2 },
      { id: 'master', label: 'Master DEPO', icon: Database },
      { id: 'activity', label: 'Riwayat aktivitas', icon: Clock },
    ],
  },
  {
    title: 'Sistem',
    items: [
      { id: 'settings', label: 'Pengaturan', icon: Settings },
    ],
  },
];

export function Sidebar({
  activeTab,
  onSelect,
  profile,
  depots,
  badges,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const assignedDepot = depots.find((d) => d.id === profile.assignedDepotId);

  const navContent = (
    <div className="flex flex-col h-full liquid-glass-dark text-white relative overflow-hidden">
      {/* Subtle internal liquid highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -left-16 w-56 h-56 rounded-full bg-blue-400/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-12 -right-14 w-48 h-48 rounded-full bg-indigo-400/20 blur-3xl"
      />

      {/* Brand header */}
      <div className="relative h-16 px-4 flex items-center justify-between border-b border-white/12 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-300 via-blue-400 to-indigo-500 text-indigo-950 flex items-center justify-center shrink-0 shadow-[0_6px_16px_-4px_rgba(96,165,250,0.65)] ring-1 ring-white/40">
            <Box className="w-4 h-4 stroke-[2.25]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight leading-none truncate">
              Inventaris.Aset
            </p>
            <p className="text-[11px] text-indigo-200/80 truncate mt-1">
              DEPO Terintegrasi
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu"
          className="lg:hidden p-1.5 text-indigo-100 hover:text-white rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation items */}
      <nav className="relative flex-1 px-2.5 py-3 overflow-y-auto space-y-3">
        {NAV_GROUPS.map((group, gIdx) => (
          <div key={gIdx} className={gIdx > 0 ? 'pt-2 border-t border-white/12' : ''}>
            {group.title && (
              <p className="px-3 mb-1.5 text-[10px] font-medium tracking-wide text-indigo-200/65">
                {group.title}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items
                .filter(
                  (item) =>
                    item.id !== 'archive' ||
                    profile.role === 'admin' ||
                    profile.role === 'depot_manager',
                )
                .map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const count = badges[item.id] || 0;
                return (
                  <button
                    key={item.id}
                    id={`fly-target-${item.id}`}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-[13px] rounded-xl transition-all duration-200 cursor-pointer whitespace-nowrap border ${
                      active
                        ? 'bg-gradient-to-r from-white/22 via-indigo-400/20 to-blue-400/18 text-white font-semibold border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_8px_20px_-10px_rgba(37,99,235,0.75)] backdrop-blur-md'
                        : 'border-transparent text-indigo-100/80 hover:text-white hover:bg-white/[0.10] hover:border-white/12 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-300' : 'text-indigo-200/80'}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {count > 0 && (
                      <span
                        className={`text-[11px] font-mono tabular-nums shrink-0 ${
                          active ? 'text-sky-200 font-semibold' : 'text-indigo-200/75'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Account footer */}
      <div className="p-3.5 border-t border-white/10 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">{profile.displayName}</p>
            <p className="text-[11px] text-indigo-200/75 truncate mt-0.5">
              {ROLE_LABELS[profile.role]}
              {profile.role !== 'admin' && assignedDepot ? ` · ${assignedDepot.city}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Keluar akun"
            className="p-2 text-indigo-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[236px] shrink-0 h-screen sticky top-0 no-print">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="absolute inset-0 bg-slate-900/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="absolute left-0 top-0 bottom-0 w-[260px] max-w-[85vw]">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
