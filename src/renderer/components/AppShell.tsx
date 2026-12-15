import React from 'react';
import {
  ArrowLeftRight,
  Database,
  FileBarChart2,
  FolderSearch,
  Globe,
  History,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ScanBarcode,
  Settings,
  Tags,
  Users,
} from 'lucide-react';
import type { RuntimeContextInfo, ServerLanStatus, UserRole } from '../../shared/types';

export type TabKey =
  | 'watch'
  | 'snapshots'
  | 'compare'
  | 'stocktake'
  | 'genre'
  | 'report'
  | 'settings'
  | 'users'
  | 'logs';

export interface NavItem {
  key: TabKey;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}

export function buildNavItems(isAdmin: boolean, hasActiveStockTake: boolean): NavItem[] {
  return [
    {
      key: 'watch',
      label: 'Auto-Deteksi & Upload',
      subtitle: 'Pantau folder & import file',
      icon: <FolderSearch className="h-4 w-4 shrink-0" />,
    },
    {
      key: 'snapshots',
      label: 'Data Snapshot & Filter',
      subtitle: 'Cari & export data stok',
      icon: <Database className="h-4 w-4 shrink-0" />,
    },
    {
      key: 'compare',
      label: 'Riwayat & Perbandingan',
      subtitle: 'Selisih antar snapshot',
      icon: <ArrowLeftRight className="h-4 w-4 shrink-0" />,
    },
    ...(isAdmin || hasActiveStockTake
      ? [
          {
            key: 'stocktake' as TabKey,
            label: 'Stock Take',
            subtitle: hasActiveStockTake ? 'Sesi scan barcode aktif' : 'Kelola sesi stock take',
            icon: <ScanBarcode className="h-4 w-4 shrink-0" />,
          },
        ]
      : []),
    {
      key: 'genre',
      label: 'Pendataan Genre',
      subtitle: 'Kelompok & mapping genre',
      icon: <Tags className="h-4 w-4 shrink-0" />,
    },
    {
      key: 'report',
      label: 'Laporan POS',
      subtitle: 'Rekap per genre & cetak',
      icon: <FileBarChart2 className="h-4 w-4 shrink-0" />,
    },
    {
      key: 'settings',
      label: isAdmin ? 'Pengaturan & Backup' : 'Pengaturan',
      subtitle: isAdmin ? 'Database, LAN & backup' : 'Informasi sesi & aplikasi',
      icon: <Settings className="h-4 w-4 shrink-0" />,
    },
    ...(isAdmin
      ? [
          {
            key: 'users' as TabKey,
            label: 'Manajemen Akun',
            subtitle: 'Kelola user admin & operator',
            icon: <Users className="h-4 w-4 shrink-0" />,
          },
          {
            key: 'logs' as TabKey,
            label: 'Logs & Audit',
            subtitle: 'Riwayat file & aktivitas',
            icon: <History className="h-4 w-4 shrink-0" />,
          },
        ]
      : []),
  ];
}

export const AppSidebar: React.FC<{
  navItems: NavItem[];
  activeTab: TabKey;
  sidebarOpen: boolean;
  sidebarModeLabel: string;
  onSelectTab: (tab: TabKey) => void;
  onToggleSidebar: (open: boolean) => void;
}> = ({
  navItems,
  activeTab,
  sidebarOpen,
  sidebarModeLabel,
  onSelectTab,
  onToggleSidebar,
}) => (
  <aside
    className={`no-print flex shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white text-slate-800 transition-[width] duration-300 ease-in-out will-change-[width] ${
      sidebarOpen ? 'w-64' : 'w-[72px]'
    }`}
  >
    <div className="flex h-[69px] shrink-0 items-center justify-between border-b border-slate-200 pl-[18px] pr-3">
      <button
        type="button"
        onClick={!sidebarOpen ? () => onToggleSidebar(true) : undefined}
        title={!sidebarOpen ? 'Perlebar Sidebar' : undefined}
        className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm transition-colors ${
          !sidebarOpen ? 'cursor-pointer hover:bg-blue-700' : 'cursor-default'
        }`}
      >
        <Database
          className={`h-5 w-5 transition-opacity duration-200 ${
            sidebarOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <PanelLeftOpen
          className={`absolute h-4 w-4 transition-opacity duration-200 ${
            sidebarOpen ? 'opacity-0' : 'opacity-100'
          }`}
        />
      </button>

      <div
        aria-hidden={!sidebarOpen}
        className={`ml-2.5 min-w-0 flex-1 overflow-hidden whitespace-nowrap transition-opacity duration-200 ${
          sidebarOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <h1 className="truncate text-sm font-bold tracking-tight text-slate-900">Inventory Report</h1>
        <p className="truncate text-[11px] text-slate-500">{sidebarModeLabel}</p>
      </div>

      <button
        type="button"
        tabIndex={sidebarOpen ? 0 : -1}
        aria-hidden={!sidebarOpen}
        onClick={() => onToggleSidebar(false)}
        title="Kecilkan Sidebar"
        className={`shrink-0 rounded-lg p-1.5 text-slate-400 transition-opacity duration-200 hover:bg-slate-100 hover:text-slate-700 ${
          sidebarOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <PanelLeftClose className="h-4 w-4" />
      </button>
    </div>

    <nav className="flex-1 space-y-1 overflow-x-hidden overflow-y-auto p-3">
      {navItems.map((item) => {
        const active = activeTab === item.key;
        return (
          <button
            key={item.key}
            type="button"
            title={!sidebarOpen ? item.label : undefined}
            onClick={() => onSelectTab(item.key)}
            className={`flex w-full items-center gap-3 overflow-hidden rounded-xl px-4 py-2.5 text-left transition-colors duration-150 ${
              active
                ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {item.icon}
            <div
              aria-hidden={!sidebarOpen}
              className={`min-w-0 flex-1 overflow-hidden whitespace-nowrap transition-opacity duration-200 ${
                sidebarOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              <div className="truncate text-sm font-medium">{item.label}</div>
              <div
                className={`truncate text-[11px] ${active ? 'text-blue-600' : 'text-slate-400'}`}
              >
                {item.subtitle}
              </div>
            </div>
          </button>
        );
      })}
    </nav>
  </aside>
);

export const AppTopBar: React.FC<{
  activeNav?: NavItem;
  runtimeContext: RuntimeContextInfo;
  lanStatus: ServerLanStatus | null;
  user: { username: string; role: UserRole };
  onOpenSettings: () => void;
  onLogout: () => void;
}> = ({ activeNav, runtimeContext, lanStatus, user, onOpenSettings, onLogout }) => (
  <header className="no-print flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3.5">
    <div>
      <h2 className="text-base font-semibold text-slate-900">{activeNav?.label}</h2>
      <p className="text-xs text-slate-500">{activeNav?.subtitle}</p>
    </div>

    <div className="flex items-center gap-2.5 text-xs">
      {runtimeContext.runtime === 'electron-host' && lanStatus?.running && (
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-medium text-emerald-800 hover:bg-emerald-100"
        >
          <Globe className="h-3.5 w-3.5" />
          LAN Aktif :{lanStatus.port} ({lanStatus.connectedClients} client)
        </button>
      )}

      <span className="text-slate-600">
        Masuk sebagai <strong className="text-slate-900">{user.username}</strong> ({user.role})
      </span>
      <button
        type="button"
        onClick={onLogout}
        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
      >
        <LogOut className="h-3.5 w-3.5" />
        Keluar
      </button>
    </div>
  </header>
);
