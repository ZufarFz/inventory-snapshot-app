import React, { useCallback, useEffect, useState } from 'react';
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
  Settings,
  Tags,
} from 'lucide-react';
import type {
  AppSettings,
  AuthSessionStatus,
  RuntimeContextInfo,
  ServerLanStatus,
} from '../shared/types';
import { CompareTab } from './components/CompareTab';
import { FirstRunModeScreen } from './components/FirstRunModeScreen';
import { GenreTab, type GenreCacheState } from './components/GenreTab';
import { LoginScreen } from './components/LoginScreen';
import { LogsTab } from './components/LogsTab';
import { ReportTab } from './components/ReportTab';
import { SettingsTab } from './components/SettingsTab';
import { SnapshotsTab } from './components/SnapshotsTab';
import { WatchTab } from './components/WatchTab';

type TabKey = 'watch' | 'snapshots' | 'compare' | 'genre' | 'report' | 'settings' | 'logs';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('watch');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [runtimeContext, setRuntimeContext] = useState<RuntimeContextInfo | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthSessionStatus | null>(null);
  const [lanStatus, setLanStatus] = useState<ServerLanStatus | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [genreCache, setGenreCache] = useState<GenreCacheState | null>(null);
  const [genreCacheVersion, setGenreCacheVersion] = useState(0);

  const loadAppState = useCallback(async () => {
    const [ctx, auth] = await Promise.all([
      window.electronAPI.getRuntimeContext(),
      window.electronAPI.getAuthStatus(),
    ]);
    setRuntimeContext(ctx);
    setAuthStatus(auth);

    const canLoadWorkspace = !ctx.needsModeSelection && auth.authenticated;

    if (canLoadWorkspace) {
      try {
        const [loadedSettings, loadedLan] = await Promise.all([
          window.electronAPI.getSettings(),
          window.electronAPI.getLanStatus().catch(() => null),
        ]);
        setSettings(loadedSettings);
        setLanStatus(loadedLan);
      } catch {
        setSettings(null);
        setLanStatus(null);
      }
    } else {
      setSettings(null);
      setLanStatus(null);
    }
  }, []);

  useEffect(() => {
    void loadAppState();
  }, [loadAppState]);

  useEffect(() => {
    const unsub = window.electronAPI.onDataChanged((evt) => {
      setRefreshToken((n) => n + 1);
      if (evt.scope === 'genre') {
        setGenreCache(null);
        setGenreCacheVersion((v) => v + 1);
      }
      if (evt.scope === 'settings' || evt.scope === 'backup') {
        void window.electronAPI.getSettings().then(setSettings).catch(() => {});
        void window.electronAPI.getLanStatus().then(setLanStatus).catch(() => {});
      }
    });
    return unsub;
  }, []);

  const isAdmin = authStatus?.user?.role === 'admin';

  useEffect(() => {
    if (activeTab === 'logs' && !isAdmin) {
      setActiveTab('watch');
    }
  }, [activeTab, isAdmin]);

  const handleSaveSettings = async (next: AppSettings) => {
    const saved = await window.electronAPI.saveSettings(next);
    setSettings(saved);
    const updatedLan = await window.electronAPI.getLanStatus().catch(() => null);
    setLanStatus(updatedLan);
  };

  const handleToggleLan = async (enabled: boolean) => {
    const updated = await window.electronAPI.toggleLanServer(enabled);
    setLanStatus(updated);
    const latestSettings = await window.electronAPI.getSettings();
    setSettings(latestSettings);
  };

  const handleUpdateClientHost = async (hostUrl: string) => {
    await window.electronAPI.setAppMode('client', hostUrl);
    setActiveTab('watch');
    await loadAppState();
  };

  const handleUploadComplete = async () => {
    const latestSettings = await window.electronAPI.getSettings();
    setSettings(latestSettings);
    setRefreshToken((n) => n + 1);
  };

  const handleLogout = async () => {
    await window.electronAPI.logoutUser();
    setActiveTab('watch');
    await loadAppState();
  };

  if (!runtimeContext || !authStatus) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-100 p-6 text-sm text-slate-600">
        Memuat konfigurasi aplikasi...
      </div>
    );
  }

  if (runtimeContext.needsModeSelection) {
    return (
      <FirstRunModeScreen
        initialHostUrl={runtimeContext.hostUrl}
        onModeSelected={loadAppState}
      />
    );
  }

  if (!authStatus.authenticated || !authStatus.user) {
    return (
      <LoginScreen
        runtimeContext={runtimeContext}
        authStatus={authStatus}
        onAuthenticated={async () => {
          await loadAppState();
        }}
        onHostChanged={loadAppState}
      />
    );
  }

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
      label: isAdmin ? 'Pengaturan & Backup' : 'Pengaturan',
      subtitle: isAdmin ? 'Database, LAN, akun & backup' : 'Informasi sesi & aplikasi',
      icon: <Settings className="h-4 w-4 shrink-0" />,
    },
    ...(isAdmin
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

  const sidebarModeLabel =
    runtimeContext.runtime === 'electron-host'
      ? lanStatus?.running
        ? `Host LAN :${lanStatus.port}`
        : 'Host SQLite Lokal'
      : runtimeContext.runtime === 'electron-client'
        ? 'Client Terhubung Host'
        : 'Web Client LAN';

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
                  <p className="text-[11px] text-slate-500">{sidebarModeLabel}</p>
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
        <header className="no-print flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{activeNav?.label}</h2>
            <p className="text-xs text-slate-500">{activeNav?.subtitle}</p>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            {runtimeContext.runtime === 'electron-host' && lanStatus?.running && (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-medium text-emerald-800 hover:bg-emerald-100"
              >
                <Globe className="h-3.5 w-3.5" />
                LAN Aktif :{lanStatus.port} ({lanStatus.connectedClients} client)
              </button>
            )}

            <span className="text-slate-600">
              Masuk sebagai <strong className="text-slate-900">{authStatus.user.username}</strong>{' '}
              ({authStatus.user.role})
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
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
                  runtimeContext={runtimeContext}
                  refreshToken={refreshToken}
                  onUploadComplete={handleUploadComplete}
                />
              )}
              {activeTab === 'snapshots' && <SnapshotsTab refreshToken={refreshToken} />}
              {activeTab === 'compare' && <CompareTab refreshToken={refreshToken} />}
              {activeTab === 'genre' && (
                <GenreTab
                  cache={genreCache}
                  cacheVersion={genreCacheVersion}
                  runtimeContext={runtimeContext}
                  canImport={isAdmin}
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
                  isAdmin={isAdmin}
                  runtimeContext={runtimeContext}
                  authStatus={authStatus}
                  lanStatus={lanStatus}
                  onToggleLan={handleToggleLan}
                  onUpdateClientHost={handleUpdateClientHost}
                  onAuthUpdated={loadAppState}
                />
              )}
              {activeTab === 'logs' && isAdmin && (
                <LogsTab currentUser={authStatus.user} refreshToken={refreshToken} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};
