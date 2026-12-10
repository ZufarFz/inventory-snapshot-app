import React, { useEffect, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Database,
  DownloadCloud,
  FolderOpen,
  FolderPlus,
  HardDrive,
  RefreshCw,
  Save,
  Trash2,
  X,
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
  isAdmin: boolean;
}

const WEEKDAYS = [
  { day: 1, label: 'Sen' },
  { day: 2, label: 'Sel' },
  { day: 3, label: 'Rab' },
  { day: 4, label: 'Kam' },
  { day: 5, label: 'Jum' },
  { day: 6, label: 'Sab' },
  { day: 0, label: 'Min' },
];

function dateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onSaveSettings,
  refreshToken,
  isAdmin,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [dbInfo, setDbInfo] = useState<DatabaseInfo | null>(null);
  const [backups, setBackups] = useState<BackupFileInfo[]>([]);
  const [appVersion, setAppVersion] = useState<string>('1.0.0');
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusEvent>({ status: 'idle' });
  const [runningBackup, setRunningBackup] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Calendar modal state
  const [showCalendar, setShowCalendar] = useState(false);
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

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

  const toggleDayOfWeek = (day: number) => {
    const current = draft.backup.scheduleDaysOfWeek ?? [];
    const nextDays = current.includes(day)
      ? current.filter((d) => d !== day)
      : [...current, day];
    setDraft({
      ...draft,
      backup: { ...draft.backup, scheduleDaysOfWeek: nextDays },
    });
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

  // Build calendar grid & scheduled markers
  const renderCalendarDays = () => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // Monday=0 .. Sunday=6
    const startOffset = (firstDay.getDay() + 6) % 7;

    const today = new Date();
    const todayKey = dateKey(today);
    const lastBackupKey = draft.backup.lastBackupAt
      ? dateKey(new Date(draft.backup.lastBackupAt))
      : null;

    const scheduledKeys = new Set<string>();
    if (draft.backup.autoBackupEnabled) {
      const daysOfWeek = draft.backup.scheduleDaysOfWeek ?? [];
      if (daysOfWeek.length > 0) {
        for (let d = 1; d <= daysInMonth; d++) {
          const dt = new Date(year, month, d);
          if (dt >= new Date(today.getFullYear(), today.getMonth(), today.getDate()) && daysOfWeek.includes(dt.getDay())) {
            scheduledKeys.add(dateKey(dt));
          }
        }
      } else {
        const step = Math.max(1, draft.backup.intervalDays);
        const anchor = draft.backup.lastBackupAt
          ? new Date(draft.backup.lastBackupAt)
          : today;
        let cursor = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
        if (draft.backup.lastBackupAt) {
          cursor.setDate(cursor.getDate() + step);
        }
        const monthEnd = new Date(year, month, daysInMonth);
        let guard = 0;
        while (cursor <= monthEnd && guard < 400) {
          if (cursor.getFullYear() === year && cursor.getMonth() === month) {
            scheduledKeys.add(dateKey(cursor));
          }
          cursor.setDate(cursor.getDate() + step);
          guard++;
        }
      }
    }

    const cells: React.ReactNode[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(<div key={`empty-${i}`} className="h-9" />);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, month, d);
      const key = dateKey(dt);
      const isLastBackup = lastBackupKey === key;
      const isScheduled = scheduledKeys.has(key);
      const isToday = todayKey === key;

      let cellClass = 'text-slate-700 hover:bg-slate-100';
      if (isLastBackup) {
        cellClass = 'bg-emerald-600 font-bold text-white';
      } else if (isScheduled) {
        cellClass = 'bg-blue-100 font-semibold text-blue-800 ring-1 ring-blue-300';
      } else if (isToday) {
        cellClass = 'bg-amber-100 font-semibold text-amber-900 ring-1 ring-amber-300';
      }

      cells.push(
        <div
          key={key}
          title={
            isLastBackup
              ? 'Backup Terakhir'
              : isScheduled
                ? `Jadwal Auto-Backup (${draft.backup.scheduleTime || '21:00'})`
                : isToday
                  ? 'Hari Ini'
                  : undefined
          }
          className={`flex h-9 items-center justify-center rounded-lg text-xs ${cellClass}`}
        >
          {d}
        </div>,
      );
    }

    return cells;
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          {notice}
        </div>
      )}

      {/* Database & Auto-Update (Database & Watch Folder only shown to logged-in admin) */}
      <div className={`grid grid-cols-1 gap-4 ${isAdmin ? 'lg:grid-cols-2' : ''}`}>
        {isAdmin && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <Database className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Database SQLite & Folder Pantauan</h2>
                <p className="text-xs text-slate-500">Penyimpanan lokal per cabang (WAL mode)</p>
              </div>
            </div>

            {dbInfo && (
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Lokasi File DB:</dt>
                  <dd className="text-right font-mono text-xs text-slate-800 break-all">{dbInfo.dbPath}</dd>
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
                  <dt className="text-slate-500">Versi Skema:</dt>
                  <dd className="font-medium text-slate-900">v{dbInfo.schemaVersion}</dd>
                </div>
              </dl>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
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
        )}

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

          {updateStatus.message && (
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
              {updateStatus.message}
            </div>
          )}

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
              <p className="text-xs text-slate-500">Backup manual 1-klik, jadwal spesifik & background service</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowCalendar(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Calendar className="h-4 w-4" />
              Kalender Backup
            </button>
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
            Aktifkan Auto-Backup
          </label>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Jam Backup</label>
            <input
              type="time"
              value={draft.backup.scheduleTime || '21:00'}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  backup: { ...draft.backup, scheduleTime: e.target.value },
                })
              }
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Interval (Hari) — jika hari spesifik kosong
            </label>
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
            <label className="mb-1 block text-xs font-medium text-slate-600">Batas Retensi File</label>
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

        {/* Specific Days of Week */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-600">
            Pilih Hari Spesifik (opsional — kosongkan untuk memakai interval hari)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((w) => {
              const selected = (draft.backup.scheduleDaysOfWeek ?? []).includes(w.day);
              return (
                <button
                  key={w.day}
                  type="button"
                  onClick={() => toggleDayOfWeek(w.day)}
                  className={`rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={draft.backup.runInBackground}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    backup: { ...draft.backup, runInBackground: e.target.checked },
                  })
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              Tetap berjalan di background (System Tray) saat jendela ditutup
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={draft.backup.openAtLogin}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    backup: { ...draft.backup, openAtLogin: e.target.checked },
                  })
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              Jalankan otomatis saat Windows menyala (Startup)
            </label>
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
          </div>

          <button
            type="button"
            onClick={handleSaveBackupConfig}
            className="inline-flex items-center gap-1.5 self-start rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 sm:self-end"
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

      {/* Backup Calendar Modal */}
      {showCalendar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-semibold text-slate-900">Kalender Jadwal Backup</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCalendar(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))
                }
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm font-semibold text-slate-900">
                {calMonth.toLocaleString('id-ID', { month: 'long', year: 'numeric' })}
              </span>
              <button
                type="button"
                onClick={() =>
                  setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))
                }
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500">
              {WEEKDAYS.map((w) => (
                <div key={w.day} className="py-1">
                  {w.label}
                </div>
              ))}
              {renderCalendarDays()}
            </div>

            <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-emerald-600" /> Backup Terakhir
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-blue-100 ring-1 ring-blue-300" /> Jadwal Auto-Backup ({draft.backup.scheduleTime || '21:00'})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-amber-100 ring-1 ring-amber-300" /> Hari Ini
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
