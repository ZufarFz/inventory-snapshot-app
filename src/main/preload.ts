import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  BackupFileInfo,
  ChangeLogQueryResult,
  ComparisonResult,
  DatabaseInfo,
  FilterOptionsResult,
  GenreImportPreview,
  GenreImportResult,
  GenreQueryResult,
  GenreReportFilter,
  GenreReportResult,
  ItemHistoryRow,
  LogsAuthStatus,
  SnapshotQueryFilters,
  SnapshotQueryResult,
  UpdateStatusEvent,
  UploadedFileRecord,
  UploadProgressEvent,
  WatchFolderFile,
} from '../shared/types';

export interface ElectronAPI {
  scanWatchFolder: () => Promise<WatchFolderFile[]>;
  uploadFile: (filePath: string) => Promise<UploadedFileRecord>;
  uploadBatch: (
    filePaths: string[],
  ) => Promise<{ uploaded: UploadedFileRecord[]; failed: Array<{ filePath: string; error: string }> }>;
  onUploadProgress: (cb: (event: UploadProgressEvent) => void) => () => void;

  listUploadedFiles: () => Promise<UploadedFileRecord[]>;
  searchFileDateTags: (query: string) => Promise<string[]>;
  querySnapshots: (filters: SnapshotQueryFilters) => Promise<SnapshotQueryResult>;
  getFilterOptions: () => Promise<FilterOptionsResult>;
  exportSnapshots: (
    filters: Omit<SnapshotQueryFilters, 'page' | 'pageSize'>,
  ) => Promise<{ savedPath: string; count: number } | null>;

  getItemHistory: (codeOrSku: string) => Promise<ItemHistoryRow[]>;
  compareSnapshots: (
    fileIdA: number,
    fileIdB: number,
    codeOrSkuFilter?: string,
  ) => Promise<ComparisonResult>;
  exportComparison: (
    fileIdA: number,
    fileIdB: number,
    codeOrSkuFilter?: string,
  ) => Promise<{ savedPath: string; count: number } | null>;

  getSettings: () => Promise<AppSettings>;
  saveSettings: (settings: AppSettings) => Promise<AppSettings>;
  pickFolder: (title?: string) => Promise<string | null>;

  getDatabaseInfo: () => Promise<DatabaseInfo>;
  openDataFolder: () => Promise<void>;

  runManualBackup: () => Promise<{ backupFile: BackupFileInfo; settings: AppSettings }>;
  listBackups: () => Promise<BackupFileInfo[]>;

  previewGenreImport: () => Promise<GenreImportPreview | null>;
  confirmGenreImport: (filePath: string) => Promise<GenreImportResult>;
  queryGenreMappings: (
    search?: string,
    kelompok?: string,
    page?: number,
    pageSize?: number,
  ) => Promise<GenreQueryResult>;
  getGenreReport: (filter: GenreReportFilter) => Promise<GenreReportResult>;

  getLogsAuthStatus: () => Promise<LogsAuthStatus>;
  setupLogsAuth: (username: string, password: string) => Promise<LogsAuthStatus>;
  loginLogs: (username: string, password: string) => Promise<LogsAuthStatus>;
  logoutLogs: () => Promise<LogsAuthStatus>;
  changeLogsPassword: (
    currentPassword: string,
    newUsername: string,
    newPassword: string,
  ) => Promise<LogsAuthStatus>;
  queryChangeLogs: (
    search?: string,
    actionType?: string,
    page?: number,
    pageSize?: number,
  ) => Promise<ChangeLogQueryResult>;

  checkForUpdates: () => Promise<void>;
  quitAndInstallUpdate: () => Promise<void>;
  onUpdateStatus: (cb: (event: UpdateStatusEvent) => void) => () => void;
  getAppVersion: () => Promise<string>;
}

const api: ElectronAPI = {
  scanWatchFolder: () => ipcRenderer.invoke('watch:scan'),
  uploadFile: (filePath) => ipcRenderer.invoke('watch:uploadFile', filePath),
  uploadBatch: (filePaths) => ipcRenderer.invoke('watch:uploadBatch', filePaths),
  onUploadProgress: (cb) => {
    const handler = (_: unknown, payload: UploadProgressEvent) => cb(payload);
    ipcRenderer.on('watch:progress', handler);
    return () => ipcRenderer.removeListener('watch:progress', handler);
  },

  listUploadedFiles: () => ipcRenderer.invoke('files:list'),
  searchFileDateTags: (query) => ipcRenderer.invoke('files:searchDateTags', query),
  querySnapshots: (filters) => ipcRenderer.invoke('snapshots:query', filters),
  getFilterOptions: () => ipcRenderer.invoke('snapshots:filterOptions'),
  exportSnapshots: (filters) => ipcRenderer.invoke('snapshots:export', filters),

  getItemHistory: (codeOrSku) => ipcRenderer.invoke('history:item', codeOrSku),
  compareSnapshots: (fileIdA, fileIdB, codeOrSkuFilter) =>
    ipcRenderer.invoke('compare:files', fileIdA, fileIdB, codeOrSkuFilter),
  exportComparison: (fileIdA, fileIdB, codeOrSkuFilter) =>
    ipcRenderer.invoke('compare:export', fileIdA, fileIdB, codeOrSkuFilter),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  pickFolder: (title) => ipcRenderer.invoke('settings:pickFolder', title),

  getDatabaseInfo: () => ipcRenderer.invoke('db:info'),
  openDataFolder: () => ipcRenderer.invoke('db:openFolder'),

  runManualBackup: () => ipcRenderer.invoke('backup:runNow'),
  listBackups: () => ipcRenderer.invoke('backup:list'),

  previewGenreImport: () => ipcRenderer.invoke('genre:previewImport'),
  confirmGenreImport: (filePath) => ipcRenderer.invoke('genre:confirmImport', filePath),
  queryGenreMappings: (search, kelompok, page, pageSize) =>
    ipcRenderer.invoke('genre:query', search, kelompok, page, pageSize),
  getGenreReport: (filter) => ipcRenderer.invoke('report:genre', filter),

  getLogsAuthStatus: () => ipcRenderer.invoke('logs:authStatus'),
  setupLogsAuth: (username, password) => ipcRenderer.invoke('logs:setupAuth', username, password),
  loginLogs: (username, password) => ipcRenderer.invoke('logs:login', username, password),
  logoutLogs: () => ipcRenderer.invoke('logs:logout'),
  changeLogsPassword: (currentPassword, newUsername, newPassword) =>
    ipcRenderer.invoke('logs:changePassword', currentPassword, newUsername, newPassword),
  queryChangeLogs: (search, actionType, page, pageSize) =>
    ipcRenderer.invoke('logs:query', search, actionType, page, pageSize),

  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  quitAndInstallUpdate: () => ipcRenderer.invoke('update:quitAndInstall'),
  onUpdateStatus: (cb) => {
    const handler = (_: unknown, payload: UpdateStatusEvent) => cb(payload);
    ipcRenderer.on('update:status', handler);
    return () => ipcRenderer.removeListener('update:status', handler);
  },
  getAppVersion: () => ipcRenderer.invoke('app:version'),
};

contextBridge.exposeInMainWorld('electronAPI', api);
