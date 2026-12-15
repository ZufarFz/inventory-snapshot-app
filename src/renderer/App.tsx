import React, { useCallback, useEffect, useState } from 'react';
import type {
  AppSettings,
  AuthSessionStatus,
  RuntimeContextInfo,
  ServerLanStatus,
} from '../shared/types';
import { AppSidebar, AppTopBar, buildNavItems, type TabKey } from './components/AppShell';
import { CompareTab } from './components/CompareTab';
import { FirstRunModeScreen } from './components/FirstRunModeScreen';
import { GenreTab, type GenreCacheState } from './components/GenreTab';
import { LoginScreen } from './components/LoginScreen';
import { LogsTab } from './components/LogsTab';
import { ReportTab } from './components/ReportTab';
import { SettingsTab } from './components/SettingsTab';
import { SnapshotsTab } from './components/SnapshotsTab';
import { StockTakeTab } from './components/StockTakeTab';
import { UserManagementCard } from './components/UserManagementCard';
import { WatchTab } from './components/WatchTab';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('watch');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [runtimeContext, setRuntimeContext] = useState<RuntimeContextInfo | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthSessionStatus | null>(null);
  const [lanStatus, setLanStatus] = useState<ServerLanStatus | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [hasActiveStockTake, setHasActiveStockTake] = useState(false);
  const [genreCache, setGenreCache] = useState<GenreCacheState | null>(null);
  const [genreCacheVersion, setGenreCacheVersion] = useState(0);

  const refreshActiveStockTake = useCallback(async () => {
    try {
      const active = await window.electronAPI.getActiveStockTake();
      setHasActiveStockTake(Boolean(active));
    } catch {
      setHasActiveStockTake(false);
    }
  }, []);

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
        const [loadedSettings, loadedLan, activeStockTake] = await Promise.all([
          window.electronAPI.getSettings(),
          window.electronAPI.getLanStatus().catch(() => null),
          window.electronAPI.getActiveStockTake().catch(() => null),
        ]);
        setSettings(loadedSettings);
        setLanStatus(loadedLan);
        setHasActiveStockTake(Boolean(activeStockTake));
      } catch {
        setSettings(null);
        setLanStatus(null);
        setHasActiveStockTake(false);
      }
    } else {
      setSettings(null);
      setLanStatus(null);
      setHasActiveStockTake(false);
    }
  }, []);

  useEffect(() => {
    void loadAppState();
  }, [loadAppState]);

  useEffect(() => {
    const unsub = window.electronAPI.onDataChanged((evt) => {
      if (evt.scope === 'lan') {
        void window.electronAPI.getLanStatus().then(setLanStatus).catch(() => {});
        return;
      }
      setRefreshToken((n) => n + 1);
      if (evt.scope === 'genre') {
        setGenreCache(null);
        setGenreCacheVersion((v) => v + 1);
      }
      if (evt.scope === 'settings' || evt.scope === 'backup') {
        void window.electronAPI.getSettings().then(setSettings).catch(() => {});
        void window.electronAPI.getLanStatus().then(setLanStatus).catch(() => {});
      }
      if (evt.scope === 'stocktake' || evt.scope === 'snapshots') {
        void refreshActiveStockTake();
      }
    });
    return unsub;
  }, [refreshActiveStockTake]);

  const isAdmin = authStatus?.user?.role === 'admin';

  useEffect(() => {
    if ((activeTab === 'logs' || activeTab === 'users') && !isAdmin) {
      setActiveTab('watch');
    }
    if (activeTab === 'stocktake' && !isAdmin && !hasActiveStockTake) {
      setActiveTab('watch');
    }
  }, [activeTab, isAdmin, hasActiveStockTake]);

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

  const navItems = buildNavItems(isAdmin, hasActiveStockTake);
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
      <AppSidebar
        navItems={navItems}
        activeTab={activeTab}
        sidebarOpen={sidebarOpen}
        sidebarModeLabel={sidebarModeLabel}
        onSelectTab={setActiveTab}
        onToggleSidebar={setSidebarOpen}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden print:overflow-visible">
        <AppTopBar
          activeNav={activeNav}
          runtimeContext={runtimeContext}
          lanStatus={lanStatus}
          user={authStatus.user}
          onOpenSettings={() => setActiveTab('settings')}
          onLogout={handleLogout}
        />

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
              {activeTab === 'stocktake' && (isAdmin || hasActiveStockTake) && (
                <StockTakeTab
                  isAdmin={isAdmin}
                  refreshToken={refreshToken}
                  onSessionChanged={refreshActiveStockTake}
                />
              )}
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
                />
              )}
              {activeTab === 'users' && isAdmin && (
                <UserManagementCard
                  authStatus={authStatus}
                  refreshToken={refreshToken}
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
