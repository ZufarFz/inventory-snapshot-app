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

export interface GenreImportResult {
  fileName: string;
  totalGenres: number;
  totalGroups: number;
  updatedAt: string;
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
