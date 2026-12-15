import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppMode,
  AppSettings,
  AuditTrailQueryResult,
  AuthLoginResponse,
  AuthSessionStatus,
  BackupFileInfo,
  ChangeLogQueryResult,
  ComparisonResult,
  DatabaseInfo,
  DataChangedEvent,
  DiscoveredHost,
  FilterOptionsResult,
  FirewallStatusInfo,
  GenreImportPreview,
  GenreImportResult,
  GenreQueryResult,
  GenreReportFilter,
  GenreReportResult,
  ItemHistoryRow,
  LogsAuthStatus,
  RuntimeContextInfo,
  ServerLanStatus,
  SnapshotQueryFilters,
  SnapshotQueryResult,
  StockTakeCompareResult,
  StockTakeScanRecord,
  StockTakeScanResult,
  StockTakeSession,
  UpdateStatusEvent,
  UploadedFileRecord,
  UploadProgressEvent,
  UserRecord,
  UserRole,
  WatchFolderFile,
} from '../shared/types';

export interface ElectronAPI {
  // Runtime & LAN Mode
  getRuntimeContext: () => Promise<RuntimeContextInfo>;
  setAppMode: (mode: Exclude<AppMode, null>, hostUrl?: string) => Promise<RuntimeContextInfo>;
  getLanStatus: () => Promise<ServerLanStatus>;
  toggleLanServer: (enabled: boolean) => Promise<ServerLanStatus>;
  scanLanHosts: () => Promise<DiscoveredHost[]>;
  getFirewallStatus: () => Promise<FirewallStatusInfo>;
  repairFirewall: () => Promise<FirewallStatusInfo>;
  pingHost: (url: string) => Promise<{ name: string; version: string; mode: string; lanEnabled: boolean }>;
  openExternalUrl: (url: string) => Promise<void>;
  onDataChanged: (cb: (event: DataChangedEvent) => void) => () => void;

  // Auth & User Management
  getAuthStatus: () => Promise<AuthSessionStatus>;
  setupFirstAdmin: (username: string, password: string) => Promise<AuthLoginResponse>;
  loginUser: (username: string, password: string) => Promise<AuthLoginResponse>;
  logoutUser: () => Promise<void>;
  listUsers: () => Promise<UserRecord[]>;
  createUser: (username: string, password: string, role: UserRole) => Promise<UserRecord>;
  resetUserPassword: (userId: number, newPassword: string) => Promise<void>;
  deleteUser: (userId: number) => Promise<void>;
  queryAuditTrail: (
    search?: string,
    action?: string,
    page?: number,
    pageSize?: number,
  ) => Promise<AuditTrailQueryResult>;

  // Watch & Upload
  scanWatchFolder: () => Promise<WatchFolderFile[]>;
  uploadFile: (filePath: string) => Promise<UploadedFileRecord>;
  uploadBatch: (
    filePaths: string[],
  ) => Promise<{ uploaded: UploadedFileRecord[]; failed: Array<{ filePath: string; error: string }> }>;
  uploadPickedOrBrowserFiles: (
    files?: File[],
  ) => Promise<{ uploaded: UploadedFileRecord[]; failed: Array<{ filePath: string; error: string }> } | null>;
  onUploadProgress: (cb: (event: UploadProgressEvent) => void) => () => void;

  // Snapshots & History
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

  // Settings & Database
  getSettings: () => Promise<AppSettings>;
  saveSettings: (settings: AppSettings) => Promise<AppSettings>;
  pickFolder: (title?: string) => Promise<string | null>;

  getDatabaseInfo: () => Promise<DatabaseInfo>;
  openDataFolder: () => Promise<void>;

  runManualBackup: () => Promise<{ backupFile: BackupFileInfo; settings: AppSettings }>;
  listBackups: () => Promise<BackupFileInfo[]>;

  // Genre & Report
  previewGenreImport: (browserFile?: File) => Promise<GenreImportPreview | null>;
  confirmGenreImport: (filePath: string, fileName?: string) => Promise<GenreImportResult>;
  queryGenreMappings: (
    search?: string,
    kelompok?: string,
    page?: number,
    pageSize?: number,
  ) => Promise<GenreQueryResult>;
  getGenreReport: (filter: GenreReportFilter) => Promise<GenreReportResult>;

  // Logs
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

  // Stock Take
  getActiveStockTake: () => Promise<StockTakeSession | null>;
  listStockTakes: () => Promise<StockTakeSession[]>;
  createStockTake: (uploadedFileId: number, title?: string) => Promise<StockTakeSession>;
  closeStockTake: (stockTakeId: number) => Promise<StockTakeSession>;
  reopenStockTake: (stockTakeId: number) => Promise<StockTakeSession>;
  scanStockTakeBarcode: (stockTakeId: number, barcode: string) => Promise<StockTakeScanResult>;
  listStockTakeScans: (stockTakeId: number, limit?: number) => Promise<StockTakeScanRecord[]>;
  deleteStockTakeScan: (scanId: number) => Promise<StockTakeSession>;
  compareStockTake: (
    stockTakeId: number,
    options?: {
      statusFilter?: 'all' | 'matched' | 'missing' | 'mine';
      search?: string;
      page?: number;
      pageSize?: number;
    },
  ) => Promise<StockTakeCompareResult>;
  exportStockTake: (
    stockTakeId: number,
    statusFilter?: 'all' | 'matched' | 'missing' | 'mine',
    search?: string,
  ) => Promise<{ savedPath: string; count: number } | null>;

  // Updater & App
  checkForUpdates: () => Promise<void>;
  quitAndInstallUpdate: () => Promise<void>;
  onUpdateStatus: (cb: (event: UpdateStatusEvent) => void) => () => void;
  getAppVersion: () => Promise<string>;
}

const api: ElectronAPI = {
  getRuntimeContext: () => ipcRenderer.invoke('app:runtimeContext'),
  setAppMode: (mode, hostUrl) => ipcRenderer.invoke('app:setMode', mode, hostUrl),
  getLanStatus: () => ipcRenderer.invoke('server:status'),
  toggleLanServer: (enabled) => ipcRenderer.invoke('server:toggleLan', enabled),
  scanLanHosts: () => ipcRenderer.invoke('server:scanHosts'),
  getFirewallStatus: () => ipcRenderer.invoke('server:firewallStatus'),
  repairFirewall: () => ipcRenderer.invoke('server:repairFirewall'),
  pingHost: (url) => ipcRenderer.invoke('server:pingHost', url),
  openExternalUrl: (url) => ipcRenderer.invoke('app:openExternal', url),
  onDataChanged: (cb) => {
    const handler = (_: unknown, payload: DataChangedEvent) => cb(payload);
    ipcRenderer.on('data:changed', handler);
    return () => ipcRenderer.removeListener('data:changed', handler);
  },

  getAuthStatus: () => ipcRenderer.invoke('auth:status'),
  setupFirstAdmin: (username, password) => ipcRenderer.invoke('auth:setupAdmin', username, password),
  loginUser: (username, password) => ipcRenderer.invoke('auth:login', username, password),
  logoutUser: () => ipcRenderer.invoke('auth:logout'),
  listUsers: () => ipcRenderer.invoke('users:list'),
  createUser: (username, password, role) => ipcRenderer.invoke('users:create', username, password, role),
  resetUserPassword: (userId, newPassword) =>
    ipcRenderer.invoke('users:resetPassword', userId, newPassword),
  deleteUser: (userId) => ipcRenderer.invoke('users:delete', userId),
  queryAuditTrail: (search, action, page, pageSize) =>
    ipcRenderer.invoke('audit:query', search, action, page, pageSize),

  scanWatchFolder: () => ipcRenderer.invoke('watch:scan'),
  uploadFile: (filePath) => ipcRenderer.invoke('watch:uploadFile', filePath),
  uploadBatch: (filePaths) => ipcRenderer.invoke('watch:uploadBatch', filePaths),
  uploadPickedOrBrowserFiles: () => ipcRenderer.invoke('watch:pickAndUploadFiles'),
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
  confirmGenreImport: (filePath, fileName) =>
    ipcRenderer.invoke('genre:confirmImport', filePath, fileName),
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

  getActiveStockTake: () => ipcRenderer.invoke('stocktake:active'),
  listStockTakes: () => ipcRenderer.invoke('stocktake:list'),
  createStockTake: (uploadedFileId, title) =>
    ipcRenderer.invoke('stocktake:create', uploadedFileId, title),
  closeStockTake: (stockTakeId) => ipcRenderer.invoke('stocktake:close', stockTakeId),
  reopenStockTake: (stockTakeId) => ipcRenderer.invoke('stocktake:reopen', stockTakeId),
  scanStockTakeBarcode: (stockTakeId, barcode) =>
    ipcRenderer.invoke('stocktake:scan', stockTakeId, barcode),
  listStockTakeScans: (stockTakeId, limit) =>
    ipcRenderer.invoke('stocktake:scans', stockTakeId, limit),
  deleteStockTakeScan: (scanId) => ipcRenderer.invoke('stocktake:deleteScan', scanId),
  compareStockTake: (stockTakeId, options) =>
    ipcRenderer.invoke('stocktake:compare', stockTakeId, options),
  exportStockTake: (stockTakeId, statusFilter, search) =>
    ipcRenderer.invoke('stocktake:export', stockTakeId, statusFilter, search),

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
