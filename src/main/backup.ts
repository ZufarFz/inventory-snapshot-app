import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings, BackupFileInfo } from '../shared/types';
import type { SnapshotDatabase } from './database';

function formatBackupTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${y}${m}${d}_${hh}${mm}${ss}`;
}

export function listBackupFiles(backupFolder: string): BackupFileInfo[] {
  if (!backupFolder || !fs.existsSync(backupFolder)) {
    return [];
  }

  const entries = fs.readdirSync(backupFolder, { withFileTypes: true });
  const files: BackupFileInfo[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!entry.name.startsWith('stok_backup_') || !entry.name.endsWith('.db')) continue;
    const fullPath = path.join(backupFolder, entry.name);
    const stat = fs.statSync(fullPath);
    files.push({
      fileName: entry.name,
      filePath: fullPath,
      sizeBytes: stat.size,
      createdAt: stat.mtime.toISOString(),
    });
  }

  files.sort((a, b) => b.fileName.localeCompare(a.fileName));
  return files;
}

export function applyBackupRetention(backupFolder: string, maxRetentionCount: number): number {
  if (maxRetentionCount <= 0) return 0;
  const files = listBackupFiles(backupFolder);
  if (files.length <= maxRetentionCount) return 0;

  let deleted = 0;
  const toDelete = files.slice(maxRetentionCount);
  for (const file of toDelete) {
    try {
      fs.unlinkSync(file.filePath);
      deleted++;
    } catch {
      // Ignore individual unlink failures
    }
  }
  return deleted;
}

export function runManualBackup(
  db: SnapshotDatabase,
  settings: AppSettings,
): { backupFile: BackupFileInfo; updatedSettings: AppSettings } {
  const backupFolder = settings.backup.backupFolder;
  if (!backupFolder) {
    throw new Error('Folder tujuan backup belum dipilih.');
  }

  fs.mkdirSync(backupFolder, { recursive: true });
  const fileName = `stok_backup_${formatBackupTimestamp()}.db`;
  const destPath = path.join(backupFolder, fileName);

  db.backupToFile(destPath);
  applyBackupRetention(backupFolder, settings.backup.maxRetentionCount);

  const stat = fs.statSync(destPath);
  const nowIso = new Date().toISOString();

  const updatedSettings: AppSettings = {
    ...settings,
    backup: {
      ...settings.backup,
      lastBackupAt: nowIso,
      lastBackupStatus: 'success',
      lastBackupMessage: `Backup berhasil: ${fileName}`,
    },
  };

  return {
    backupFile: {
      fileName,
      filePath: destPath,
      sizeBytes: stat.size,
      createdAt: nowIso,
    },
    updatedSettings,
  };
}

export function isAutoBackupDue(settings: AppSettings, now = new Date()): boolean {
  const { autoBackupEnabled, backupFolder, intervalDays, lastBackupAt } = settings.backup;
  if (!autoBackupEnabled || !backupFolder) return false;
  if (!lastBackupAt) return true;

  const lastMs = Date.parse(lastBackupAt);
  if (Number.isNaN(lastMs)) return true;

  const intervalMs = Math.max(1, intervalDays) * 24 * 60 * 60 * 1000;
  return now.getTime() - lastMs >= intervalMs;
}
