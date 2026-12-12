import type { ComparisonResult } from '../../shared/types';
import type { SnapshotDatabase } from '../database';
import { exportComparisonToBuffer, exportComparisonToFile } from '../exporter';

export function compareSnapshots(
  db: SnapshotDatabase,
  fileIdA: number,
  fileIdB: number,
  codeOrSkuFilter?: string,
): ComparisonResult {
  return db.compareSnapshots(fileIdA, fileIdB, codeOrSkuFilter);
}

export function exportComparisonFile(
  db: SnapshotDatabase,
  fileIdA: number,
  fileIdB: number,
  destPath: string,
  codeOrSkuFilter?: string,
): { savedPath: string; count: number } {
  const comparison = db.compareSnapshots(fileIdA, fileIdB, codeOrSkuFilter);
  exportComparisonToFile(comparison.rows, destPath);
  return { savedPath: destPath, count: comparison.rows.length };
}

export function exportComparisonBuffer(
  db: SnapshotDatabase,
  fileIdA: number,
  fileIdB: number,
  codeOrSkuFilter?: string,
  format: 'xlsx' | 'csv' = 'xlsx',
): { buffer: Buffer; count: number; fileName: string } {
  const comparison = db.compareSnapshots(fileIdA, fileIdB, codeOrSkuFilter);
  const buffer = exportComparisonToBuffer(comparison.rows, format);
  return {
    buffer,
    count: comparison.rows.length,
    fileName: `perbandingan_${comparison.fileA.file_name}_vs_${comparison.fileB.file_name}.${format}`,
  };
}
