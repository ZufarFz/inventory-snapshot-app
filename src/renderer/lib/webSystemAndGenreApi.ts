import type { ElectronAPI } from '../../main/preload';
import type {
  AppSettings,
  BackupFileInfo,
  ChangeLogQueryResult,
  DatabaseInfo,
  GenreImportPreview,
  GenreImportResult,
  GenreQueryResult,
  GenreReportFilter,
  GenreReportResult,
  LogsAuthStatus,
  UpdateStatusEvent,
} from '../../shared/types';
import type { WebTransport } from './webTransport';

export function createWebSystemAndGenreApi(
  requestJson: WebTransport['requestJson'],
): Pick<
  ElectronAPI,
  | 'getSettings'
  | 'saveSettings'
  | 'pickFolder'
  | 'getDatabaseInfo'
  | 'openDataFolder'
  | 'runManualBackup'
  | 'listBackups'
  | 'previewGenreImport'
  | 'confirmGenreImport'
  | 'queryGenreMappings'
  | 'getGenreReport'
  | 'getLogsAuthStatus'
  | 'setupLogsAuth'
  | 'loginLogs'
  | 'logoutLogs'
  | 'changeLogsPassword'
  | 'queryChangeLogs'
  | 'checkForUpdates'
  | 'quitAndInstallUpdate'
  | 'onUpdateStatus'
  | 'getAppVersion'
> {
  return {
    getSettings: (): Promise<AppSettings> => requestJson('/api/settings'),

    saveSettings: (settings: AppSettings): Promise<AppSettings> =>
      requestJson('/api/settings', {
        method: 'POST',
        body: JSON.stringify(settings),
      }),

    pickFolder: async () => null,

    getDatabaseInfo: async (): Promise<DatabaseInfo> => {
      const info = await requestJson<{ dbInfo: DatabaseInfo }>('/api/info');
      return info.dbInfo;
    },

    openDataFolder: async () => {},

    runManualBackup: (): Promise<{ backupFile: BackupFileInfo; settings: AppSettings }> =>
      requestJson('/api/backup/run', { method: 'POST' }),

    listBackups: (): Promise<BackupFileInfo[]> => requestJson('/api/backup/list'),

    previewGenreImport: async (browserFile?: File): Promise<GenreImportPreview | null> => {
      if (!browserFile) return null;
      const form = new FormData();
      form.append('file', browserFile, browserFile.name);
      return requestJson('/api/genre/preview-import', { method: 'POST', body: form });
    },

    confirmGenreImport: (filePath: string, fileName?: string): Promise<GenreImportResult> =>
      requestJson('/api/genre/confirm-import', {
        method: 'POST',
        body: JSON.stringify({ filePath, fileName }),
      }),

    queryGenreMappings: (
      search?: string,
      kelompok?: string,
      page = 1,
      pageSize = 50,
    ): Promise<GenreQueryResult> => {
      const qs = new URLSearchParams({
        search: search ?? '',
        kelompok: kelompok ?? '',
        page: String(page),
        pageSize: String(pageSize),
      });
      return requestJson(`/api/genre?${qs.toString()}`);
    },

    getGenreReport: (filter: GenreReportFilter): Promise<GenreReportResult> =>
      requestJson('/api/report/genre', {
        method: 'POST',
        body: JSON.stringify(filter),
      }),

    getLogsAuthStatus: (): Promise<LogsAuthStatus> => requestJson('/api/logs/auth-status'),

    setupLogsAuth: (username: string, password: string): Promise<LogsAuthStatus> =>
      requestJson('/api/logs/setup', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }),

    loginLogs: (username: string, password: string): Promise<LogsAuthStatus> =>
      requestJson('/api/logs/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }),

    logoutLogs: (): Promise<LogsAuthStatus> => requestJson('/api/logs/auth-status'),

    changeLogsPassword: (
      currentPassword: string,
      newUsername: string,
      newPassword: string,
    ): Promise<LogsAuthStatus> =>
      requestJson('/api/logs/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newUsername, newPassword }),
      }),

    queryChangeLogs: (
      search?: string,
      actionType?: string,
      page = 1,
      pageSize = 50,
    ): Promise<ChangeLogQueryResult> => {
      const qs = new URLSearchParams({
        search: search ?? '',
        actionType: actionType ?? '',
        page: String(page),
        pageSize: String(pageSize),
      });
      return requestJson(`/api/logs?${qs.toString()}`);
    },

    checkForUpdates: async () => {},
    quitAndInstallUpdate: async () => {},
    onUpdateStatus: (_cb: (event: UpdateStatusEvent) => void) => () => {},

    getAppVersion: async (): Promise<string> => {
      const data = await requestJson<{ version: string }>('/api/app/version');
      return data.version;
    },
  };
}
