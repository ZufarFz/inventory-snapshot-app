import React, { useEffect, useState } from 'react';
import type {
  AppSettings,
  AuthSessionStatus,
  BackupFileInfo,
  DatabaseInfo,
  RuntimeContextInfo,
  ServerLanStatus,
  UpdateStatusEvent,
} from '../../shared/types';
import { HostInfoCard } from './HostInfoCard';
import { BackupCalendarModal } from './settings/BackupCalendarModal';
import { BackupSettingsCard } from './settings/BackupSettingsCard';
import { AppUpdateCard, DatabaseWatchCard } from './settings/DatabaseAndUpdateCards';
import { ClientHostConnectionCard, LanSecurityCard } from './settings/LanAndClientCards';

interface SettingsTabProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  refreshToken: number;
  isAdmin: boolean;
  runtimeContext: RuntimeContextInfo;
  authStatus: AuthSessionStatus;
  lanStatus: ServerLanStatus | null;
  onToggleLan: (enabled: boolean) => Promise<void>;
  onUpdateClientHost: (hostUrl: string) => Promise<void>;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onSaveSettings,
  refreshToken,
  isAdmin,
  runtimeContext,
  authStatus,
  lanStatus,
  onToggleLan,
  onUpdateClientHost,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [cidrsText, setCidrsText] = useState((settings.server?.allowedCidrs ?? []).join(', '));
  const [dbInfo, setDbInfo] = useState<DatabaseInfo | null>(null);
  const [backups, setBackups] = useState<BackupFileInfo[]>([]);
  const [appVersion, setAppVersion] = useState<string>('1.0.3');
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusEvent>({ status: 'idle' });
  const [runningBackup, setRunningBackup] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [showCalendar, setShowCalendar] = useState(false);

  const isHostDesktop = runtimeContext.runtime === 'electron-host';
  const isClientDesktop = runtimeContext.runtime === 'electron-client';
  const isWeb = runtimeContext.runtime === 'web';
  const canManageServer = isAdmin;

  useEffect(() => {
    setDraft(settings);
    setCidrsText((settings.server?.allowedCidrs ?? []).join(', '));
  }, [settings]);

  const loadInfo = async () => {
    try {
      const [info, version] = await Promise.all([
        window.electronAPI.getDatabaseInfo(),
        window.electronAPI.getAppVersion(),
      ]);
      setDbInfo(info);
      setAppVersion(version);
      if (canManageServer) {
        setBackups(await window.electronAPI.listBackups().catch(() => []));
      } else {
        setBackups([]);
      }
    } catch {
      // Ignore network load errors when Host offline
    }
  };

  useEffect(() => {
    void loadInfo();
  }, [refreshToken, settings, canManageServer]);

  useEffect(() => {
    return window.electronAPI.onUpdateStatus(setUpdateStatus);
  }, []);

  const handleAddWatchFolder = async () => {
    if (!isHostDesktop) return;
    const picked = await window.electronAPI.pickFolder('Tambah Folder Pantauan Export Toko');
    if (picked && !draft.watchFolders.includes(picked)) {
      const next = { ...draft, watchFolders: [...draft.watchFolders, picked] };
      setDraft(next);
      await onSaveSettings(next);
    }
  };

  const handleRemoveWatchFolder = async (folder: string) => {
    if (!isHostDesktop) return;
    const next = { ...draft, watchFolders: draft.watchFolders.filter((f) => f !== folder) };
    setDraft(next);
    await onSaveSettings(next);
  };

  const handlePickBackupFolder = async () => {
    if (!isHostDesktop) return;
    const picked = await window.electronAPI.pickFolder('Pilih Folder Tujuan Backup Database');
    if (picked) {
      const next = { ...draft, backup: { ...draft.backup, backupFolder: picked } };
      setDraft(next);
      await onSaveSettings(next);
    }
  };

  const handleSaveBackupConfig = async () => {
    setErrorNotice(null);
    try {
      await onSaveSettings(draft);
      setNotice('Pengaturan backup berhasil disimpan.');
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan backup.');
    }
  };

  const handleSaveLanSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setErrorNotice(null);
    try {
      const parsedCidrs = cidrsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const next: AppSettings = {
        ...draft,
        server: {
          ...draft.server,
          port: Math.max(1024, Math.min(65535, Number(draft.server.port) || 3005)),
          allowedCidrs: parsedCidrs,
        },
      };
      await onSaveSettings(next);
      setNotice('Pengaturan server & keamanan LAN berhasil disimpan.');
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi LAN.');
    }
  };

  const handleBackupNow = async () => {
    setRunningBackup(true);
    setNotice(null);
    setErrorNotice(null);
    try {
      const res = await window.electronAPI.runManualBackup();
      setDraft(res.settings);
      await loadInfo();
      setNotice(`Backup berhasil dibuat: ${res.backupFile.fileName}`);
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Gagal membuat backup.');
    } finally {
      setRunningBackup(false);
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          {notice}
        </div>
      )}
      {errorNotice && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-900">
          {errorNotice}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-slate-500">
              Akun Aktif:{' '}
              <strong className="text-slate-900">{authStatus.user?.username ?? '-'}</strong>
            </span>
            <span
              className={`rounded px-2 py-0.5 font-semibold uppercase ${
                isAdmin ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {authStatus.user?.role ?? 'operator'}
            </span>
            <span className="text-slate-500">
              Mode:{' '}
              <strong className="text-slate-800">
                {isHostDesktop ? 'PC Host (Lokal)' : isClientDesktop ? 'PC Client LAN' : 'Web Client'}
              </strong>
            </span>
          </div>
          {!isAdmin && (
            <span className="text-slate-500">
              Pengaturan server, database, watch folder, dan backup khusus akun Admin.
            </span>
          )}
        </div>
      </div>

      {isAdmin && (isHostDesktop || (isWeb && lanStatus)) && lanStatus && (
        <HostInfoCard lanStatus={lanStatus} canToggle={isHostDesktop} onToggleLan={onToggleLan} />
      )}

      {isAdmin && isHostDesktop && (
        <LanSecurityCard
          draft={draft}
          cidrsText={cidrsText}
          onChangeDraft={setDraft}
          onChangeCidrsText={setCidrsText}
          onSubmit={handleSaveLanSecurity}
        />
      )}

      {isAdmin && isClientDesktop && (
        <ClientHostConnectionCard
          initialHostUrl={runtimeContext.hostUrl || settings.server?.hostUrl || ''}
          onUpdateClientHost={onUpdateClientHost}
          onNotice={setNotice}
          onError={setErrorNotice}
        />
      )}

      <div className={`grid grid-cols-1 gap-4 ${isAdmin ? 'lg:grid-cols-2' : ''}`}>
        {isAdmin && (
          <DatabaseWatchCard
            dbInfo={dbInfo}
            watchFolders={draft.watchFolders}
            isHostDesktop={isHostDesktop}
            onAddWatchFolder={handleAddWatchFolder}
            onRemoveWatchFolder={handleRemoveWatchFolder}
          />
        )}

        <AppUpdateCard
          appVersion={appVersion}
          updateStatus={updateStatus}
          isAdmin={isAdmin}
          isHostDesktop={isHostDesktop}
        />
      </div>

      {canManageServer && (
        <BackupSettingsCard
          draft={draft}
          backups={backups}
          isHostDesktop={isHostDesktop}
          runningBackup={runningBackup}
          onChangeDraft={setDraft}
          onOpenCalendar={() => setShowCalendar(true)}
          onPickBackupFolder={handlePickBackupFolder}
          onBackupNow={handleBackupNow}
          onSaveBackupConfig={handleSaveBackupConfig}
        />
      )}

      {showCalendar && (
        <BackupCalendarModal backup={draft.backup} onClose={() => setShowCalendar(false)} />
      )}
    </div>
  );
};
