import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Database,
  FileBarChart2,
  FolderSearch,
  History,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Tags,
} from 'lucide-react';
import type { AppSettings, LogsAuthStatus } from '../shared/types';
import { ChangeLogsModal } from './components/ChangeLogsModal';
import { CompareTab } from './components/CompareTab';
import { GenreTab, type GenreCacheState } from './components/GenreTab';
import { LogsTab } from './components/LogsTab';
import { ReportTab } from './components/ReportTab';
import { SettingsTab } from './components/SettingsTab';
import { SnapshotsTab } from './components/SnapshotsTab';
import { WatchTab } from './components/WatchTab';

type TabKey = 'watch' | 'snapshots' | 'compare' | 'genre' | 'report' | 'settings' | 'logs';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('watch');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showLogsAuthModal, setShowLogsAuthModal] = useState(false);
  const [logsAuth, setLogsAuth] = useState<{ authenticated: boolean; username: string | null }>({
    authenticated: false,
    username: null,
  });
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [genreCache, setGenreCache] = useState<GenreCacheState | null>(null);
  const [genreCacheVersion, setGenreCacheVersion] = useState(0);

  useEffect(() => {
    void window.electronAPI.getSettings().then(setSettings);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        if (logsAuth.authenticated) {
          setActiveTab('logs');
        } else {
          setShowLogsAuthModal(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [logsAuth.authenticated]);

  const handleSaveSettings = async (next: AppSettings) => {
    const saved = await window.electronAPI.saveSettings(next);
    setSettings(saved);
  };

  const handleAddWatchFolder = async () => {
    if (!settings) return;
    const picked = await window.electronAPI.pickFolder('Tambah Folder Pantauan Export Toko');
    if (picked && !settings.watchFolders.includes(picked)) {
      await handleSaveSettings({
        ...settings,
        watchFolders: [...settings.watchFolders, picked],
      });
    }
  };

  const handleRemoveWatchFolder = async (folder: string) => {
    if (!settings) return;
    await handleSaveSettings({
      ...settings,
      watchFolders: settings.watchFolders.filter((f) => f !== folder),
    });
  };

  const handleUploadComplete = async () => {
    const latestSettings = await window.electronAPI.getSettings();
    setSettings(latestSettings);
    setRefreshToken((n) => n + 1);
  };

  const navItems: Array<{
    key: TabKey;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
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
      label: 'Pengaturan & Backup',
      subtitle: 'Database, backup & update',
      icon: <Settings className="h-4 w-4 shrink-0" />,
    },
    ...(logsAuth.authenticated
      ? [
          {
            key: 'logs' as TabKey,
            label: 'Logs Perubahan',
            subtitle: 'Riwayat upload & update',
            icon: <History className="h-4 w-4 shrink-0" />,
          },
        ]
      : []),
  ];

  const activeNav = navItems.find((item) => item.key === activeTab);

  return (
    <div className="flex h-screen overflow-hidden bg-slate-100 text-slate-900 print:h-auto print:overflow-visible">
      {/* Sidebar */}
      <aside
        className={`no-print flex shrink-0 flex-col border-r border-slate-200 bg-white text-slate-800 transition-all duration-200 ${
          sidebarOpen ? 'w-64' : 'w-[72px]'
        }`}
      >
        <div
          className={`flex items-center border-b border-slate-200 py-4 ${
            sidebarOpen ? 'justify-between px-4' : 'justify-center px-2'
          }`}
        >
          {sidebarOpen ? (
            <>
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                  <Database className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="text-sm font-bold tracking-tight text-slate-900">
                    Inventory Report
                  </h1>
                  <p className="text-[11px] text-slate-500">SQLite Lokal</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Kecilkan Sidebar"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              title="Perlebar Sidebar"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm hover:bg-blue-700"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                title={!sidebarOpen ? item.label : undefined}
                onClick={() => setActiveTab(item.key)}
                className={`flex w-full items-center rounded-xl transition-all ${
                  sidebarOpen ? 'gap-3 px-3 py-2.5 text-left' : 'justify-center px-2 py-3'
                } ${
                  active
                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                {sidebarOpen && (
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{item.label}</div>
                    <div
                      className={`truncate text-[11px] ${
                        active ? 'text-blue-600' : 'text-slate-400'
                      }`}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden print:overflow-visible">
        <header className="no-print flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-6 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{activeNav?.label}</h2>
            <p className="text-xs text-slate-500">{activeNav?.subtitle}</p>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-5 print:overflow-visible print:p-0">
          {!settings ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Memuat konfigurasi aplikasi...
            </div>
          ) : (
            <>
              {activeTab === 'watch' && (
                <WatchTab
                  watchFolders={settings.watchFolders}
                  onAddWatchFolder={handleAddWatchFolder}
                  onRemoveWatchFolder={handleRemoveWatchFolder}
                  onUploadComplete={handleUploadComplete}
                />
              )}
              {activeTab === 'snapshots' && <SnapshotsTab refreshToken={refreshToken} />}
              {activeTab === 'compare' && <CompareTab refreshToken={refreshToken} />}
              {activeTab === 'genre' && (
                <GenreTab
                  cache={genreCache}
                  cacheVersion={genreCacheVersion}
                  onUpdateCache={setGenreCache}
                  onGenreDataChanged={() => {
                    setGenreCache(null);
                    setGenreCacheVersion((v) => v + 1);
                  }}
                />
              )}
              {activeTab === 'report' && <ReportTab refreshToken={refreshToken} />}
              {activeTab === 'settings' && (
                <SettingsTab
                  settings={settings}
                  onSaveSettings={handleSaveSettings}
                  refreshToken={refreshToken}
                />
              )}
              {activeTab === 'logs' && logsAuth.authenticated && (
                <LogsTab
                  username={logsAuth.username}
                  onUsernameUpdated={(nextUser) =>
                    setLogsAuth((prev) => ({ ...prev, username: nextUser }))
                  }
                  onLockAndClose={async () => {
                    await window.electronAPI.logoutLogs();
                    setLogsAuth({ authenticated: false, username: null });
                    setActiveTab('watch');
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      <ChangeLogsModal
        open={showLogsAuthModal}
        onClose={() => setShowLogsAuthModal(false)}
        onAuthenticated={(status: LogsAuthStatus) => {
          setShowLogsAuthModal(false);
          setLogsAuth({ authenticated: true, username: status.username });
          setActiveTab('logs');
        }}
      />
    </div>
  );
};
