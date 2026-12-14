import React from 'react';
import { Calendar, FolderOpen, HardDrive, Save } from 'lucide-react';
import type { AppSettings, BackupFileInfo } from '../../../shared/types';
import { formatBytes, formatTimestamp } from '../../format';
import { WEEKDAYS } from './BackupCalendarModal';

export const BackupSettingsCard: React.FC<{
  draft: AppSettings;
  backups: BackupFileInfo[];
  isHostDesktop: boolean;
  runningBackup: boolean;
  onChangeDraft: (next: AppSettings) => void;
  onOpenCalendar: () => void;
  onPickBackupFolder: () => void;
  onBackupNow: () => void;
  onSaveBackupConfig: () => void;
}> = ({
  draft,
  backups,
  isHostDesktop,
  runningBackup,
  onChangeDraft,
  onOpenCalendar,
  onPickBackupFolder,
  onBackupNow,
  onSaveBackupConfig,
}) => {
  const toggleDayOfWeek = (day: number) => {
    const current = draft.backup.scheduleDaysOfWeek ?? [];
    const nextDays = current.includes(day)
      ? current.filter((d) => d !== day)
      : [...current, day];
    onChangeDraft({
      ...draft,
      backup: { ...draft.backup, scheduleDaysOfWeek: nextDays },
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <HardDrive className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Backup Database</h2>
            <p className="text-xs text-slate-500">
              Backup manual 1-klik, jadwal spesifik & background service Host
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenCalendar}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Calendar className="h-4 w-4" />
            Kalender Backup
          </button>
          {isHostDesktop && (
            <button
              type="button"
              onClick={onPickBackupFolder}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <FolderOpen className="h-4 w-4" />
              Pilih Folder Backup
            </button>
          )}
          <button
            type="button"
            onClick={onBackupNow}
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
          <span className="text-amber-700">
            {isHostDesktop ? 'Belum dipilih' : 'Belum dipilih di pengaturan PC Host'}
          </span>
        )}
      </p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={draft.backup.autoBackupEnabled}
            onChange={(e) =>
              onChangeDraft({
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
              onChangeDraft({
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
              onChangeDraft({
                ...draft,
                backup: {
                  ...draft.backup,
                  intervalDays: Math.max(1, Number(e.target.value) || 1),
                },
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
              onChangeDraft({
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
          {isHostDesktop && (
            <>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={draft.backup.runInBackground}
                  onChange={(e) =>
                    onChangeDraft({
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
                    onChangeDraft({
                      ...draft,
                      backup: { ...draft.backup, openAtLogin: e.target.checked },
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Jalankan otomatis saat Windows menyala (Startup)
              </label>
            </>
          )}
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={draft.backup.backupAfterUploadIfDue}
              onChange={(e) =>
                onChangeDraft({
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
          onClick={onSaveBackupConfig}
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
                  <td className="px-3 py-2 tabular-nums">{formatBytes(b.sizeBytes)}</td>
                  <td className="px-3 py-2 tabular-nums">{formatTimestamp(b.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
