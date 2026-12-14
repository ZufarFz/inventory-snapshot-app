import type {
  FilterOptionsResult,
  InventorySnapshotRow,
  ItemHistoryRow,
  SnapshotQueryFilters,
  SnapshotQueryResult,
  UploadedFileRecord,
} from '../../shared/types';
import type { SnapshotDatabase } from '../database';
import { exportSnapshotsToBuffer, exportSnapshotsToFile } from '../exporter';

export function listUploadedFiles(db: SnapshotDatabase): UploadedFileRecord[] {
  return db.getUploadedFiles();
}

export function searchFileDateTags(db: SnapshotDatabase, query: string): string[] {
  return db.searchFileDateTags(query);
}

export function querySnapshots(
  db: SnapshotDatabase,
  filters: SnapshotQueryFilters,
): SnapshotQueryResult {
  return db.querySnapshots(filters);
}

export function getFilterOptions(db: SnapshotDatabase): FilterOptionsResult {
  return db.getFilterOptions();
}

export function getItemHistory(db: SnapshotDatabase, codeOrSku: string): ItemHistoryRow[] {
  return db.getItemHistory(codeOrSku);
}

export function exportSnapshotsFile(
  db: SnapshotDatabase,
  filters: Omit<SnapshotQueryFilters, 'page' | 'pageSize'>,
  destPath: string,
): { savedPath: string; count: number } {
  const rows: InventorySnapshotRow[] = db.exportFilteredSnapshots(filters);
  exportSnapshotsToFile(rows, destPath);
  return { savedPath: destPath, count: rows.length };
}

export function exportSnapshotsBuffer(
  db: SnapshotDatabase,
  filters: Omit<SnapshotQueryFilters, 'page' | 'pageSize'>,
  format: 'xlsx' | 'csv' = 'xlsx',
): { buffer: Buffer; count: number; fileName: string } {
  const rows = db.exportFilteredSnapshots(filters);
  const buffer = exportSnapshotsToBuffer(rows, format);
  const dateStr = new Date().toISOString().slice(0, 10);
  return {
    buffer,
    count: rows.length,
    fileName: `snapshot_export_${dateStr}.${format}`,
  };
}
