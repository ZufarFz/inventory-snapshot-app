import type {
  AppSettings,
  DatabaseInfo,
  DataChangedScope,
} from '../../shared/types';
import type { SnapshotDatabase } from '../database';
import { saveSettings } from '../settings';

export function getDatabaseInfo(db: SnapshotDatabase): DatabaseInfo {
  return db.getDatabaseInfo();
}

export function updateSettings(
  settingsPath: string,
  nextSettings: AppSettings,
  onDataChanged?: (scope: DataChangedScope) => void,
): AppSettings {
  const saved = saveSettings(settingsPath, nextSettings);
  onDataChanged?.('settings');
  return saved;
}
