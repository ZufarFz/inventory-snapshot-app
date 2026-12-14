import type {
  AppSettings,
  BackupFileInfo,
  DataChangedScope,
} from '../../shared/types';
import { isAutoBackupDue, listBackupFiles, runManualBackup } from '../backup';
import type { SnapshotDatabase } from '../database';
import { saveSettings } from '../settings';

export function executeManualBackup(
  db: SnapshotDatabase,
  settingsPath: string,
  currentSettings: AppSettings,
  onDataChanged?: (scope: DataChangedScope) => void,
): { backupFile: BackupFileInfo; settings: AppSettings } {
  const result = runManualBackup(db, currentSettings);
  const updated = saveSettings(settingsPath, result.updatedSettings);
  onDataChanged?.('backup');
  onDataChanged?.('settings');
  return { backupFile: result.backupFile, settings: updated };
}

export function tryAutoBackupIfDue(
  db: SnapshotDatabase,
  settingsPath: string,
  currentSettings: AppSettings,
  onDataChanged?: (scope: DataChangedScope) => void,
): AppSettings {
  if (!isAutoBackupDue(currentSettings)) return currentSettings;
  try {
    const result = runManualBackup(db, currentSettings);
    const updated = saveSettings(settingsPath, result.updatedSettings);
    onDataChanged?.('backup');
    onDataChanged?.('settings');
    return updated;
  } catch (err) {
    const updated = saveSettings(settingsPath, {
      ...currentSettings,
      backup: {
        ...currentSettings.backup,
        lastBackupAt: new Date().toISOString(),
        lastBackupStatus: 'error',
        lastBackupMessage: err instanceof Error ? err.message : 'Auto-backup gagal.',
      },
    });
    onDataChanged?.('backup');
    return updated;
  }
}

export function listBackups(backupFolder: string): BackupFileInfo[] {
  return listBackupFiles(backupFolder);
}
