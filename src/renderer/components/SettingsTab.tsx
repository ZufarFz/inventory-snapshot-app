import React, { useEffect, useState } from 'react';
import {
  Database,
  DownloadCloud,
  FolderOpen,
  FolderPlus,
  HardDrive,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  AppSettings,
  BackupFileInfo,
  DatabaseInfo,
  UpdateStatusEvent,
} from '../../shared/types';
import { formatBytes, formatTimestamp } from '../format';

interface SettingsTabProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  refreshToken: number;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onSaveSettings,
  refreshToken,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [dbInfo, setDbInfo] = useState<DatabaseInfo | null>(null);
  const [backups, setBackups] = useState<BackupFileInfo[]>([]);
  const [appVersion, setAppVersion] = useState<string>('1.0.0');
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusEvent>({ status: 'idle' });
  const [runningBackup, setRunningBackup] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const loadInfo = async () => {
    const [info, backupList, version] = await Promise.all([
      window.electronAPI.getDatabaseInfo(),
      window.electronAPI.listBackups(),
      window.electronAPI.getAppVersion(),
    ]);
    setDbInfo(info);
    setBackups(backupList);
    setAppVersion(version);
  };

  useEffect(() => {
    void loadInfo();
  }, [refreshToken, settings]);

  useEffect(() => {
    const unsub = window.electronAPI.onUpdateStatus((evt) => {
      setUpdateStatus(evt);
    });
    return unsub;
  }, []);

  const handleAddWatchFolder = async () => {
    const picked = await window.electronAPI.pickFolder('Tambah Folder Pantauan Export Toko');
    if (picked && !draft.watchFolders.includes(picked)) {
      const next = { ...draft, watchFolders: [...draft.watchFolders, picked] };
      setDraft(next);
      await onSaveSettings(next);
    }
  };

  const handleRemoveWatchFolder = async (folder: string) => {
    const next = {
      ...draft,
      watchFolders: draft.watchFolders.filter((f) => f !== folder),
    };
    setDraft(next);
    await onSaveSettings(next);
  };

  const handlePickBackupFolder = async () => {
    const picked = await window.electronAPI.pickFolder('Pilih Folder Tujuan Backup Database');
    if (picked) {
      const next = {
        ...draft,
        backup: { ...draft.backup, backupFolder: picked },
      };
      setDraft(next);
      await onSaveSettings(next);
    }
  };

  const handleSaveBackupConfig = async () => {
    await onSaveSettings(draft);
    setNotice('Pengaturan backup berhasil disimpan.');
  };

  const handleBackupNow = async () => {
    setRunningBackup(true);
    setNotice(null);
    try {
      const res = await window.electronAPI.runManualBackup();
      setDraft(res.settings);
      await onSaveSettings(res.settings);
      await loadInfo();
      setNotice(`Backup berhasil dibuat: ${res.backupFile.fileName}`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal membuat backup.');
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

      {/* Database & Watch Folder */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Database SQLite Lokal</h2>
              <p className="text-xs text-slate-500">Penyimpanan lokal per cabang (WAL mode)</p>
            </div>
          </div>
          {dbInfo && (
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Lokasi File DB:</dt>
                <dd className="font-mono text-xs text-slate-800 text-right break-all">{dbInfo.dbPath}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Ukuran Database:</dt>
                <dd className="font-medium text-slate-900">{formatBytes(dbInfo.sizeBytes)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Total File Terupload:</dt>
                <dd className="font-medium text-slate-900">{dbInfo.uploadedFilesCount.toLocaleString('id-ID')}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Total Baris Snapshot:</dt>
                <dd className="font-medium text-slate-900">{dbInfo.totalSnapshotRows.toLocaleString('id-ID')}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Versi Skema (user_version):</dt>
                <dd className="font-medium text-slate-900">v{dbInfo.schemaVersion}</dd>
              </div>
            </dl>
          )}
          <div className="pt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.electronAPI.openDataFolder()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <FolderOpen className="h-4 w-4" />
              Buka Folder Database
            </button>
            <button
              type="button"
              onClick={handleAddWatchFolder}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <FolderPlus className="h-4 w-4" />
              Tambah Folder Pantauan
            </button>
          </div>
          {draft.watchFolders.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">Folder Pantauan Aktif:</p>
              <div className="flex flex-wrap gap-1.5">
                {draft.watchFolders.map((folder) => (
                  <span
                    key={folder}
                    className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-700"
                  >
                    {folder}
                    <button
                      type="button"
                      onClick={() => handleRemoveWatchFolder(folder)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Auto-Update */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <DownloadCloud className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Versi & Auto-Update</h2>
              <p className="text-xs text-slate-500">Pembaruan otomatis via GitHub Releases</p>
            </div>
          </div>
          <p className="text-sm text-slate-600">
            Versi Aplikasi Saat Ini: <span className="font-semibold text-slate-900">v{appVersion}</span>
          </p>
          <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
            <div className="flex items-center gap-1.5 font-medium text-slate-800">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Folder <span className="font-mono">data\</span> aman & tidak tertimpa saat update.
            </div>
            {updateStatus.message && <p className="mt-1.5 text-slate-600">{updateStatus.message}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.electronAPI.checkForUpdates()}
              disabled={updateStatus.status === 'checking' || updateStatus.status === 'downloading'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${updateStatus.status === 'checking' ? 'animate-spin' : ''}`} />
              Cek Update
            </button>
            {updateStatus.status === 'downloaded' && (
              <button
                type="button"
                onClick={() => window.electronAPI.quitAndInstallUpdate()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700"
              >
                Restart & Pasang v{updateStatus.version}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Backup Settings */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <HardDrive className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Backup Database</h2>
              <p className="text-xs text-slate-500">Backup manual 1-klik & jadwal otomatis berkala</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handlePickBackupFolder}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <FolderOpen className="h-4 w-4" />
              Pilih Folder Backup
            </button>
            <button
              type="button"
              onClick={handleBackupNow}
              disabled={runningBackup || !draft.backup.backupFolder}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <HardDrive className="h-4 w-4" />
              {runningBackup ? 'Membackup...' : 'Backup Sekarang'}
            </button>
          </div>
        </div>

        <p className="text-sm text-slate-600">
          Folder Tujuan Backup:{' '}
          {draft.backup.backupFolder ? (
            <span className="font-mono text-xs text-slate-800">{draft.backup.backupFolder}</span>
          ) : (
            <span className="text-amber-700">Belum dipilih</span>
          )}
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={draft.backup.autoBackupEnabled}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  backup: { ...draft.backup, autoBackupEnabled: e.target.checked },
                })
              }
              className="h-4 w-4 rounded border-slate-300"
            />
            Aktifkan Auto-Backup Terjadwal
          </label>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Interval Auto-Backup (Hari)</label>
            <input
              type="number"
              min={1}
              max={365}
              value={draft.backup.intervalDays}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  backup: { ...draft.backup, intervalDays: Math.max(1, Number(e.target.value) || 1) },
                })
              }
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Batas Retensi File Backup</label>
            <input
              type="number"
              min={1}
              max={100}
              value={draft.backup.maxRetentionCount}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  backup: {
                    ...draft.backup,
                    maxRetentionCount: Math.max(1, Number(e.target.value) || 10),
                  },
                })
              }
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={draft.backup.backupAfterUploadIfDue}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  backup: { ...draft.backup, backupAfterUploadIfDue: e.target.checked },
                })
              }
              className="h-4 w-4 rounded border-slate-300"
            />
            Picu auto-backup setelah upload selesai jika jadwal sudah jatuh tempo
          </label>

          <button
            type="button"
            onClick={handleSaveBackupConfig}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Save className="h-4 w-4" />
            Simpan Pengaturan Backup
          </button>
        </div>

        <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Backup Terakhir:{' '}
          <span className="font-medium text-slate-900">
            {draft.backup.lastBackupAt ? formatTimestamp(draft.backup.lastBackupAt) : 'Belum pernah'}
          </span>
          {draft.backup.lastBackupMessage && ` — ${draft.backup.lastBackupMessage}`}
        </div>

        {backups.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Nama File Backup</th>
                  <th className="px-3 py-2">Ukuran</th>
                  <th className="px-3 py-2">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.map((b) => (
                  <tr key={b.filePath}>
                    <td className="px-3 py-2 font-mono">{b.fileName}</td>
                    <td className="px-3 py-2">{formatBytes(b.sizeBytes)}</td>
                    <td className="px-3 py-2">{formatTimestamp(b.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
