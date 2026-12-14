export const SNAPSHOT_COLUMNS = [
  'BranchName',
  'Warehouse',
  'Cargo',
  'Code',
  'Genre',
  'Metal',
  'Category',
  'SKU',
  'Size',
  'Calc. Method',
  'Market Price',
  'UOM',
  'Quantity',
  'Weight',
  'MetalWeight',
  'Certificate',
  'NewGoodsTime',
  'Purity',
] as const;

export type SnapshotColumn = (typeof SNAPSHOT_COLUMNS)[number];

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
  | 'logs';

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

export interface UploadedFileRecord {
  id: number;
  file_name: string;
  file_type_prefix: string | null;
  file_date_tag: string | null;
  file_path: string;
  file_ext: string;
  date_modified: number;
  row_count: number;
  created_at: string;
  updated_at: string;
}

export type WatchFileStatus = 'new' | 'reupload_recommended' | 'locked';

export interface WatchFolderFile {
  file_name: string;
  file_path: string;
  file_ext: string;
  file_type_prefix: string | null;
  file_date_tag: string | null;
  date_modified: number;
  size_bytes: number;
  status: WatchFileStatus;
  existing?: UploadedFileRecord;
}

export interface InventorySnapshotRow {
  id: number;
  uploaded_file_id: number;
  file_name?: string;
  file_type_prefix?: string | null;
  file_date_tag?: string | null;
  BranchName: string | null;
  Warehouse: string | null;
  Cargo: string | null;
  Code: string | null;
  Genre: string | null;
  Metal: string | null;
  Category: string | null;
  SKU: string | null;
  Size: string | null;
  'Calc. Method': string | null;
  'Market Price': number | null;
  UOM: string | null;
  Quantity: number | null;
  Weight: number | null;
  MetalWeight: number | null;
  Certificate: string | null;
  NewGoodsTime: string | null;
  Purity: string | null;
}

export interface SnapshotQueryFilters {
  fileNameSearch?: string;
  fileTypePrefix?: string;
  fileDateTag?: string;
  fileDateFrom?: string;
  fileDateTo?: string;
  uploadedFileId?: number;
  branchName?: string;
  warehouse?: string;
  cargo?: string;
  metal?: string;
  category?: string;
  codeOrSku?: string;
  page: number;
  pageSize: number;
}

export interface SnapshotQueryResult {
  rows: InventorySnapshotRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface FilterOptionsResult {
  fileTypePrefixes: string[];
  fileDateTags: string[];
  branchNames: string[];
  warehouses: string[];
  cargos: string[];
  metals: string[];
  categories: string[];
}

export interface ItemHistoryRow {
  uploaded_file_id: number;
  file_name: string;
  file_date_tag: string | null;
  file_type_prefix: string | null;
  date_modified: number;
  BranchName: string | null;
  Warehouse: string | null;
  Code: string | null;
  SKU: string | null;
  Quantity: number | null;
  Weight: number | null;
  MetalWeight: number | null;
  'Market Price': number | null;
}

export interface ComparisonDiffRow {
  key: string;
  Code: string | null;
  SKU: string | null;
  BranchName: string | null;
  Warehouse: string | null;
  qtyA: number;
  qtyB: number;
  qtyDiff: number;
  weightA: number;
  weightB: number;
  weightDiff: number;
  metalWeightA: number;
  metalWeightB: number;
  metalWeightDiff: number;
  status: 'added' | 'removed' | 'changed' | 'unchanged';
}

export interface ComparisonResult {
  fileA: UploadedFileRecord;
  fileB: UploadedFileRecord;
  rows: ComparisonDiffRow[];
  summary: {
    totalCompared: number;
    added: number;
    removed: number;
    changed: number;
    unchanged: number;
  };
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

export interface UploadProgressEvent {
  fileName: string;
  stage: 'reading' | 'inserting' | 'done' | 'error';
  processedRows: number;
  totalRows: number;
  message?: string;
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

export interface GenreMappingRecord {
  id: number;
  genre: string;
  kelompok: string;
  updated_at: string;
}

export interface GenreQueryResult {
  rows: GenreMappingRecord[];
  total: number;
  page: number;
  pageSize: number;
  groups: string[];
  totalGroups: number;
}

export interface GenreReportFilter {
  fileDateTag: string;
  fileTypePrefix?: string;
  branchName?: string;
  warehouse?: string;
  kelompok?: string;
}

export interface GenrePreviewChangedItem {
  genre: string;
  oldGroup: string;
  newGroup: string;
}

export interface GenreImportPreview {
  fileName: string;
  filePath: string;
  isFirstImport: boolean;
  totalIncomingGenres: number;
  totalIncomingGroups: number;
  added: Array<{ genre: string; kelompok: string }>;
  removed: Array<{ genre: string; kelompok: string }>;
  changed: GenrePreviewChangedItem[];
}

export interface GenreReportRow {
  genre: string;
  brcd: number;
  qty: number;
  weight: number;
}

export interface GenreReportGroup {
  kelompok: string;
  rows: GenreReportRow[];
  subtotalBrcd: number;
  subtotalQty: number;
  subtotalWeight: number;
}

export interface GenreReportResult {
  branchLabel: string;
  warehouseLabel: string;
  stockDateLabel: string;
  fileLabel: string;
  generatedAt: string;
  groups: GenreReportGroup[];
  grandTotalBrcd: number;
  grandTotalQty: number;
  grandTotalWeight: number;
}

export type ChangeLogActionType = 'UPLOAD_BARU' | 'UPDATE_DATA';

export interface ChangeLogRecord {
  id: number;
  action_type: ChangeLogActionType;
  file_name: string;
  file_path: string;
  previous_date_modified: number | null;
  new_date_modified: number;
  previous_row_count: number | null;
  new_row_count: number;
  created_at: string;
}

export interface ChangeLogQueryResult {
  rows: ChangeLogRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface LogsAuthStatus {
  isConfigured: boolean;
  isAuthenticated: boolean;
  username: string | null;
}

export interface GenreImportResult {
  fileName: string;
  totalGenres: number;
  totalGroups: number;
  updatedAt: string;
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
