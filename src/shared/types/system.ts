export type AppMode = 'host' | 'client' | null;
export type UserRole = 'admin' | 'operator';
export type RuntimeKind = 'electron-host' | 'electron-client' | 'web';

export type DataChangedScope =
  | 'snapshots'
  | 'compare'
  | 'genre'
  | 'report'
  | 'settings'
  | 'backup'
  | 'logs'
  | 'stocktake'
  | 'lan';

export interface DataChangedEvent {
  type: 'data:changed';
  scope: DataChangedScope;
  timestamp: string;
}

export interface ServerTlsSettings {
  enabled: boolean;
  certPath?: string;
  keyPath?: string;
}

export interface ServerSettings {
  mode: AppMode;
  lanEnabled: boolean;
  port: number;
  bindAddress: string;
  enableWebUI: boolean;
  allowedCidrs: string[];
  tls: ServerTlsSettings;
  hostUrl: string;
  authToken?: string;
}

export interface BackupSettings {
  backupFolder: string;
  autoBackupEnabled: boolean;
  intervalDays: number;
  scheduleTime: string; // HH:mm
  scheduleDaysOfWeek: number[]; // 0=Min..6=Sab; empty = use intervalDays
  runInBackground: boolean;
  openAtLogin: boolean;
  backupAfterUploadIfDue: boolean;
  maxRetentionCount: number;
  lastBackupAt: string | null;
  lastBackupStatus: 'success' | 'error' | null;
  lastBackupMessage: string | null;
}

export interface AppSettings {
  watchFolders: string[];
  backup: BackupSettings;
  server: ServerSettings;
}

export interface DatabaseInfo {
  dbPath: string;
  dataDir: string;
  sizeBytes: number;
  uploadedFilesCount: number;
  totalSnapshotRows: number;
  schemaVersion: number;
}

export interface UpdateStatusEvent {
  status: 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
  version?: string;
  progressPercent?: number;
  message?: string;
}

export interface BackupFileInfo {
  fileName: string;
  filePath: string;
  sizeBytes: number;
  createdAt: string;
}

export interface UserRecord {
  id: number;
  username: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface AuthSessionStatus {
  hasUsers: boolean;
  authenticated: boolean;
  user: {
    id: number;
    username: string;
    role: UserRole;
  } | null;
  expiresAt?: number;
  hostUnreachable?: boolean;
}

export interface AuthLoginResponse {
  token: string;
  expiresAt: number;
  user: {
    id: number;
    username: string;
    role: UserRole;
  };
}

export interface ServerLanStatus {
  running: boolean;
  lanEnabled: boolean;
  port: number;
  bindAddress: string;
  urls: string[];
  ips: string[];
  connectedClients: number;
  error?: string | null;
}

export interface FirewallStatusInfo {
  supported: boolean;
  blocked: boolean;
  allowed: boolean;
  exePath: string;
  message?: string;
}

export interface DiscoveredHost {
  name: string;
  ip: string;
  port: number;
  url: string;
  version: string;
}

export interface RuntimeContextInfo {
  runtime: RuntimeKind;
  mode: AppMode;
  needsModeSelection: boolean;
  hostUrl: string;
  isPackaged: boolean;
}

export interface AuditTrailRecord {
  id: number;
  user_id: number | null;
  username: string | null;
  action: string;
  detail: string | null;
  client_ip: string | null;
  created_at: string;
}

export interface AuditTrailQueryResult {
  rows: AuditTrailRecord[];
  total: number;
  page: number;
  pageSize: number;
}
