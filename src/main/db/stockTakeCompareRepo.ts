import type { DatabaseSync } from 'node:sqlite';
import type {
  InventorySnapshotRow,
  StockTakeCompareResult,
  StockTakeCompareRow,
} from '../../shared/types';
import { getStockTakeById } from './stockTakeRepo';
import type { SqlParam } from './types';

export interface StockTakeExportRow extends InventorySnapshotRow {
  scanned_by: string | null;
  scanned_at: string | null;
}

export function compareStockTake(
  db: DatabaseSync,
  stockTakeId: number,
  options?: {
    statusFilter?: 'all' | 'matched' | 'missing' | 'mine';
    search?: string;
    scannedBy?: string | null;
    page?: number;
    pageSize?: number;
  },
): StockTakeCompareResult {
  const session = getStockTakeById(db, stockTakeId);
  if (!session) throw new Error('Sesi Stock Take tidak ditemukan.');

  const statusFilter = options?.statusFilter ?? 'all';
  const search = options?.search?.trim() ?? '';
  const scannedBy = options?.scannedBy?.trim() ?? '';
  const page = Math.max(1, options?.page ?? 1);
  const pageSize = Math.min(500, Math.max(10, options?.pageSize ?? 50));
  const offset = (page - 1) * pageSize;

  const baseWhere = `s.uploaded_file_id = ? AND s.Code IS NOT NULL AND TRIM(s.Code) != ''`;
  const summaryRow = db
    .prepare(
      `SELECT
         COUNT(DISTINCT s.Code) AS totalSnapshotItems,
         COUNT(DISTINCT CASE WHEN sc.id IS NOT NULL THEN s.Code END) AS matchedCount,
         COUNT(DISTINCT CASE WHEN sc.id IS NOT NULL AND sc.scanned_by = ? THEN s.Code END) AS myScannedCount
       FROM inventory_snapshot s
       LEFT JOIN stock_take_scans sc
         ON sc.stock_take_id = ? AND sc.barcode = s.Code
       WHERE ${baseWhere}`,
    )
    .get(scannedBy, stockTakeId, session.uploaded_file_id) as {
      totalSnapshotItems: number;
      matchedCount: number;
      myScannedCount: number;
    };

  const totalSnapshotItems = summaryRow.totalSnapshotItems;
  const matchedCount = summaryRow.matchedCount;
  const myScannedCount = summaryRow.myScannedCount;
  const missingCount = Math.max(0, totalSnapshotItems - matchedCount);
  const progressPercent =
    totalSnapshotItems > 0 ? Math.round((matchedCount / totalSnapshotItems) * 100) : 0;

  const clauses: string[] = [baseWhere];
  const params: SqlParam[] = [stockTakeId, session.uploaded_file_id];

  if (statusFilter === 'matched') {
    clauses.push('sc.id IS NOT NULL');
  } else if (statusFilter === 'missing') {
    clauses.push('sc.id IS NULL');
  } else if (statusFilter === 'mine') {
    clauses.push('sc.id IS NOT NULL AND sc.scanned_by = ?');
    params.push(scannedBy);
  }
  if (search) {
    const q = `%${search}%`;
    clauses.push('(s.Code LIKE ? OR s.SKU LIKE ? OR s.Genre LIKE ?)');
    params.push(q, q, q);
  }

  const whereSql = `WHERE ${clauses.join(' AND ')}`;
  const countRow = db
    .prepare(
      `SELECT COUNT(DISTINCT s.Code) AS total
       FROM inventory_snapshot s
       LEFT JOIN stock_take_scans sc
         ON sc.stock_take_id = ? AND sc.barcode = s.Code
       ${whereSql}`,
    )
    .get(...params) as { total: number };

  const rows = db
    .prepare(
      `SELECT
         s.Code AS Code,
         MAX(s.SKU) AS SKU,
         MAX(s.BranchName) AS BranchName,
         MAX(s.Warehouse) AS Warehouse,
         MAX(s.Genre) AS Genre,
         MAX(s.Metal) AS Metal,
         MAX(s.Category) AS Category,
         SUM(COALESCE(s.Quantity, 0)) AS Quantity,
         SUM(COALESCE(s.Weight, 0)) AS Weight,
         CASE WHEN MAX(sc.id) IS NOT NULL THEN 'matched' ELSE 'missing' END AS status,
         MAX(sc.scanned_by) AS scanned_by,
         MAX(sc.scanned_at) AS scanned_at
       FROM inventory_snapshot s
       LEFT JOIN stock_take_scans sc
         ON sc.stock_take_id = ? AND sc.barcode = s.Code
       ${whereSql}
       GROUP BY s.Code
       ORDER BY CASE WHEN MAX(sc.id) IS NULL THEN 0 ELSE 1 END, s.Code ASC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset) as unknown as StockTakeCompareRow[];

  return {
    session,
    rows,
    total: countRow.total,
    page,
    pageSize,
    summary: {
      totalSnapshotItems,
      matchedCount,
      missingCount,
      myScannedCount,
      progressPercent,
    },
  };
}

export function getStockTakeExportRows(
  db: DatabaseSync,
  stockTakeId: number,
  options?: {
    statusFilter?: 'all' | 'matched' | 'missing' | 'mine';
    search?: string;
    scannedBy?: string | null;
  },
): StockTakeExportRow[] {
  const session = getStockTakeById(db, stockTakeId);
  if (!session) throw new Error('Sesi Stock Take tidak ditemukan.');

  const statusFilter = options?.statusFilter ?? 'all';
  const search = options?.search?.trim() ?? '';
  const scannedBy = options?.scannedBy?.trim() ?? '';

  const clauses: string[] = ['s.uploaded_file_id = ?'];
  const params: SqlParam[] = [stockTakeId, session.uploaded_file_id];

  if (statusFilter === 'matched') {
    clauses.push('sc.id IS NOT NULL');
  } else if (statusFilter === 'missing') {
    clauses.push('sc.id IS NULL');
  } else if (statusFilter === 'mine') {
    clauses.push('sc.id IS NOT NULL AND sc.scanned_by = ?');
    params.push(scannedBy);
  }
  if (search) {
    const q = `%${search}%`;
    clauses.push('(s.Code LIKE ? OR s.SKU LIKE ? OR s.Genre LIKE ?)');
    params.push(q, q, q);
  }

  return db
    .prepare(
      `SELECT
         s.*,
         sc.scanned_by AS scanned_by,
         sc.scanned_at AS scanned_at
       FROM inventory_snapshot s
       LEFT JOIN stock_take_scans sc
         ON sc.stock_take_id = ? AND sc.barcode = s.Code
       WHERE ${clauses.join(' AND ')}
       ORDER BY s.id ASC`,
    )
    .all(...params) as unknown as StockTakeExportRow[];
}
