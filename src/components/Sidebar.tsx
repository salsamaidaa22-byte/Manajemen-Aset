import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  BookOpen,
  Box,
  ClipboardCheck,
  Clock,
  Database,
  FileBarChart2,
  FileSpreadsheet,
  HandCoins,
  LayoutDashboard,
  LogOut,
  MapPinOff,
  Package,
  Settings,
  Wrench,
  X,
} from 'lucide-react';
import { ROLE_LABELS, type Depot, type UserProfile } from '../types';

export type NavTab =
  | 'dashboard'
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
  | 'gas'
  | 'guide'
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
    ],
  },
  {
    title: 'Analitik & Master',
    items: [
      { id: 'reports', label: 'Laporan Excel', icon: FileBarChart2 },
      { id: 'master', label: 'Master 8 depo', icon: Database },
      { id: 'activity', label: 'Riwayat aktivitas', icon: Clock },
    ],
  },
  {
    title: 'Integrasi & Bantuan',
    items: [
      { id: 'gas', label: 'Sheets & GAS', icon: FileSpreadsheet },
      { id: 'guide', label: 'Petunjuk pakai', icon: BookOpen },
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
    <div className="flex flex-col h-full bg-[#0E4D57] text-white">
      {/* Brand header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#F59E0B] text-slate-950 flex items-center justify-center shrink-0">
            <Box className="w-4 h-4 stroke-[2.25]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight leading-none truncate">
              Inventaris.Aset
            </p>
            <p className="text-[11px] text-teal-200/75 truncate mt-1">
              8 Depo Terintegrasi
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu"
          className="lg:hidden p-1.5 text-teal-100 hover:text-white rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation items */}
      <nav className="flex-1 px-2.5 py-3 overflow-y-auto space-y-3">
        {NAV_GROUPS.map((group, gIdx) => (
          <div key={gIdx} className={gIdx > 0 ? 'pt-2 border-t border-white/10' : ''}>
            {group.title && (
              <p className="px-3 mb-1.5 text-[10px] font-medium tracking-wide text-teal-200/60">
                {group.title}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const count = badges[item.id] || 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-[13px] rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white/15 text-white font-semibold'
                        : 'text-teal-100/80 hover:text-white hover:bg-white/[0.07] font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#F59E0B]' : 'text-teal-200/75'}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {count > 0 && (
                      <span
                        className={`text-[11px] font-mono tabular-nums shrink-0 ${
                          active ? 'text-[#F59E0B] font-semibold' : 'text-teal-200/70'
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
            <p className="text-[11px] text-teal-200/75 truncate mt-0.5">
              {ROLE_LABELS[profile.role]}
              {profile.role !== 'admin' && assignedDepot ? ` · ${assignedDepot.city}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Keluar akun"
            className="p-2 text-teal-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0"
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
