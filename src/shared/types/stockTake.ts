export type StockTakeStatus = 'active' | 'closed';

export interface StockTakeSession {
  id: number;
  uploaded_file_id: number;
  file_name: string;
  file_type_prefix: string | null;
  file_date_tag: string | null;
  title: string | null;
  status: StockTakeStatus;
  created_by: string | null;
  created_at: string;
  closed_at: string | null;
  total_items: number;
  scanned_count: number;
}

export interface StockTakeScanRecord {
  id: number;
  stock_take_id: number;
  barcode: string;
  scanned_by: string | null;
  scanned_at: string;
  BranchName?: string | null;
  Warehouse?: string | null;
  Genre?: string | null;
  Category?: string | null;
  Metal?: string | null;
  SKU?: string | null;
  Quantity?: number | null;
  Weight?: number | null;
}

export interface StockTakeScanResult {
  scan: StockTakeScanRecord;
  session: StockTakeSession;
}

export type StockTakeCompareStatus = 'matched' | 'missing';

export interface StockTakeCompareRow {
  Code: string;
  SKU: string | null;
  BranchName: string | null;
  Warehouse: string | null;
  Genre: string | null;
  Metal: string | null;
  Category: string | null;
  Quantity: number | null;
  Weight: number | null;
  status: StockTakeCompareStatus;
  scanned_by: string | null;
  scanned_at: string | null;
}

export interface StockTakeCompareResult {
  session: StockTakeSession;
  rows: StockTakeCompareRow[];
  total: number;
  page: number;
  pageSize: number;
  summary: {
    totalSnapshotItems: number;
    matchedCount: number;
    missingCount: number;
    myScannedCount: number;
    progressPercent: number;
  };
}
