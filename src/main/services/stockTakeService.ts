import type {
  DataChangedScope,
  StockTakeCompareResult,
  StockTakeScanRecord,
  StockTakeScanResult,
  StockTakeSession,
} from '../../shared/types';
import type { SnapshotDatabase } from '../database';
import { exportStockTakeToBuffer, exportStockTakeToFile } from '../exporter';

export interface StockTakeActor {
  userId?: number | null;
  username?: string | null;
  clientIp?: string | null;
}

export function getActiveStockTakeSession(db: SnapshotDatabase): StockTakeSession | null {
  return db.getActiveStockTake();
}

export function listStockTakeSessions(db: SnapshotDatabase): StockTakeSession[] {
  return db.listStockTakes();
}

export function startStockTakeSession(
  db: SnapshotDatabase,
  uploadedFileId: number,
  title?: string | null,
  actor?: StockTakeActor,
  onDataChanged?: (scope: DataChangedScope) => void,
): StockTakeSession {
  const created = db.createStockTake(uploadedFileId, title, actor?.username ?? null);
  db.recordAudit({
    userId: actor?.userId,
    username: actor?.username,
    action: 'STOCK_TAKE_START',
    detail: `Mulai Stock Take #${created.id} untuk file ${created.file_name}`,
    clientIp: actor?.clientIp,
  });
  onDataChanged?.('stocktake');
  return created;
}

export function closeStockTakeSession(
  db: SnapshotDatabase,
  stockTakeId: number,
  actor?: StockTakeActor,
  onDataChanged?: (scope: DataChangedScope) => void,
): StockTakeSession {
  const closed = db.closeStockTake(stockTakeId);
  db.recordAudit({
    userId: actor?.userId,
    username: actor?.username,
    action: 'STOCK_TAKE_CLOSE',
    detail: `Tutup Stock Take #${closed.id} (${closed.scanned_count}/${closed.total_items} item)`,
    clientIp: actor?.clientIp,
  });
  onDataChanged?.('stocktake');
  return closed;
}

export function reopenStockTakeSession(
  db: SnapshotDatabase,
  stockTakeId: number,
  actor?: StockTakeActor,
  onDataChanged?: (scope: DataChangedScope) => void,
): StockTakeSession {
  const reopened = db.reopenStockTake(stockTakeId);
  db.recordAudit({
    userId: actor?.userId,
    username: actor?.username,
    action: 'STOCK_TAKE_REOPEN',
    detail: `Lanjutkan Stock Take #${reopened.id} (${reopened.file_name})`,
    clientIp: actor?.clientIp,
  });
  onDataChanged?.('stocktake');
  return reopened;
}

export function scanStockTakeBarcode(
  db: SnapshotDatabase,
  stockTakeId: number,
  barcode: string,
  actor?: StockTakeActor,
  onDataChanged?: (scope: DataChangedScope) => void,
): StockTakeScanResult {
  const result = db.recordStockTakeScan(stockTakeId, barcode, actor?.username ?? null);
  onDataChanged?.('stocktake');
  return result;
}

export function listStockTakeScans(
  db: SnapshotDatabase,
  stockTakeId: number,
  limit = 100,
): StockTakeScanRecord[] {
  return db.listStockTakeScans(stockTakeId, limit);
}

export function removeStockTakeScan(
  db: SnapshotDatabase,
  scanId: number,
  actor?: StockTakeActor,
  onDataChanged?: (scope: DataChangedScope) => void,
): StockTakeSession {
  const updated = db.deleteStockTakeScan(scanId);
  db.recordAudit({
    userId: actor?.userId,
    username: actor?.username,
    action: 'STOCK_TAKE_DELETE_SCAN',
    detail: `Hapus scan #${scanId} pada sesi #${updated.id}`,
    clientIp: actor?.clientIp,
  });
  onDataChanged?.('stocktake');
  return updated;
}

export function compareStockTakeSession(
  db: SnapshotDatabase,
  stockTakeId: number,
  options?: {
    statusFilter?: 'all' | 'matched' | 'missing' | 'mine';
    search?: string;
    scannedBy?: string | null;
    page?: number;
    pageSize?: number;
  },
): StockTakeCompareResult {
  return db.compareStockTake(stockTakeId, options);
}

export function exportStockTakeFile(
  db: SnapshotDatabase,
  stockTakeId: number,
  destPath: string,
  statusFilter: 'all' | 'matched' | 'missing' | 'mine' = 'all',
  search?: string,
  scannedBy?: string | null,
): { savedPath: string; count: number } {
  const res = db.compareStockTake(stockTakeId, {
    statusFilter,
    search,
    scannedBy,
    page: 1,
    pageSize: 200000,
  });
  exportStockTakeToFile(res.rows, destPath);
  return { savedPath: destPath, count: res.rows.length };
}

export function exportStockTakeBuffer(
  db: SnapshotDatabase,
  stockTakeId: number,
  statusFilter: 'all' | 'matched' | 'missing' | 'mine' = 'all',
  search?: string,
  format: 'xlsx' | 'csv' = 'xlsx',
  scannedBy?: string | null,
): { buffer: Buffer; fileName: string; count: number } {
  const res = db.compareStockTake(stockTakeId, {
    statusFilter,
    search,
    scannedBy,
    page: 1,
    pageSize: 200000,
  });
  const buffer = exportStockTakeToBuffer(res.rows, format);
  const datePart = new Date().toISOString().slice(0, 10);
  return {
    buffer,
    fileName: `stock_take_${stockTakeId}_${datePart}.${format}`,
    count: res.rows.length,
  };
}
