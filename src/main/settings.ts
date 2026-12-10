import fs from 'node:fs';
import type { AppSettings } from '../shared/types';

export function getDefaultSettings(): AppSettings {
  return {
    watchFolders: [],
    backup: {
      backupFolder: '',
      autoBackupEnabled: false,
      intervalDays: 1,
      scheduleTime: '21:00',
      scheduleDaysOfWeek: [],
      runInBackground: true,
      openAtLogin: false,
      backupAfterUploadIfDue: true,
      maxRetentionCount: 10,
      lastBackupAt: null,
      lastBackupStatus: null,
      lastBackupMessage: null,
    },
  };
}

export function loadSettings(settingsPath: string): AppSettings {
  const defaults = getDefaultSettings();
  if (!fs.existsSync(settingsPath)) {
    return defaults;
  }

  try {
    const raw = fs.readFileSync(settingsPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppSettings> & { watchFolder?: string };

    let watchFolders: string[] = [];
    if (Array.isArray(parsed.watchFolders)) {
      watchFolders = parsed.watchFolders.filter((f): f is string => typeof f === 'string' && f.trim() !== '');
    } else if (typeof parsed.watchFolder === 'string' && parsed.watchFolder.trim() !== '') {
      watchFolders = [parsed.watchFolder.trim()];
    }

    return {
      watchFolders: Array.from(new Set(watchFolders)),
      backup: {
        ...defaults.backup,
        ...(parsed.backup ?? {}),
      },
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settingsPath: string, settings: AppSettings): AppSettings {
  const normalized: AppSettings = {
    ...settings,
    watchFolders: Array.from(
      new Set(settings.watchFolders.map((f) => f.trim()).filter((f) => f !== '')),
    ),
  };
  fs.writeFileSync(settingsPath, JSON.stringify(normalized, null, 2), 'utf-8');
  return normalized;
}
