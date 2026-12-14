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

export interface UploadProgressEvent {
  fileName: string;
  stage: 'reading' | 'inserting' | 'done' | 'error';
  processedRows: number;
  totalRows: number;
  message?: string;
}
