import path from 'node:path';
import * as XLSX from 'xlsx';
import {
  SNAPSHOT_COLUMNS,
  type ComparisonDiffRow,
  type InventorySnapshotRow,
} from '../shared/types';
import type { StockTakeExportRow } from './db/stockTakeRepo';

function buildSnapshotWorkbook(rows: InventorySnapshotRow[]): XLSX.WorkBook {
  const data = rows.map((row) => {
    const out: Record<string, string | number | null> = {
      FileName: row.file_name ?? null,
    };
    for (const col of SNAPSHOT_COLUMNS) {
      out[col] = row[col] ?? null;
    }
    return out;
  });

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Snapshot');
  return workbook;
}

function buildComparisonWorkbook(rows: ComparisonDiffRow[]): XLSX.WorkBook {
  const data = rows.map((r) => ({
    Status: r.status,
    Code: r.Code ?? '',
    SKU: r.SKU ?? '',
    BranchName: r.BranchName ?? '',
    Warehouse: r.Warehouse ?? '',
    Qty_A: r.qtyA,
    Qty_B: r.qtyB,
    Qty_Selisih: r.qtyDiff,
    Weight_A: r.weightA,
    Weight_B: r.weightB,
    Weight_Selisih: r.weightDiff,
    MetalWeight_A: r.metalWeightA,
    MetalWeight_B: r.metalWeightB,
    MetalWeight_Selisih: r.metalWeightDiff,
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Perbandingan');
  return workbook;
}

export function exportSnapshotsToFile(rows: InventorySnapshotRow[], destPath: string): void {
  const workbook = buildSnapshotWorkbook(rows);
  const ext = path.extname(destPath).toLowerCase();
  if (ext === '.csv') {
    XLSX.writeFile(workbook, destPath, { bookType: 'csv' });
  } else {
    XLSX.writeFile(workbook, destPath, { bookType: 'xlsx' });
  }
}

export function exportSnapshotsToBuffer(
  rows: InventorySnapshotRow[],
  format: 'xlsx' | 'csv' = 'xlsx',
): Buffer {
  const workbook = buildSnapshotWorkbook(rows);
  return XLSX.write(workbook, { type: 'buffer', bookType: format }) as Buffer;
}

export function exportComparisonToFile(rows: ComparisonDiffRow[], destPath: string): void {
  const workbook = buildComparisonWorkbook(rows);
  const ext = path.extname(destPath).toLowerCase();
  if (ext === '.csv') {
    XLSX.writeFile(workbook, destPath, { bookType: 'csv' });
  } else {
    XLSX.writeFile(workbook, destPath, { bookType: 'xlsx' });
  }
}

export function exportComparisonToBuffer(
  rows: ComparisonDiffRow[],
  format: 'xlsx' | 'csv' = 'xlsx',
): Buffer {
  const workbook = buildComparisonWorkbook(rows);
  return XLSX.write(workbook, { type: 'buffer', bookType: format }) as Buffer;
}

function formatExportTimestamp(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function buildStockTakeWorkbook(rows: StockTakeExportRow[]): XLSX.WorkBook {
  const data = rows.map((r) => {
    const out: Record<string, string | number | null> = {};
    for (const col of SNAPSHOT_COLUMNS) {
      out[col] = r[col] ?? null;
    }
    out['Di-scan Oleh'] = r.scanned_by ?? '';
    out['Waktu Scan'] = formatExportTimestamp(r.scanned_at);
    return out;
  });

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'StockTake');
  return workbook;
}

export function exportStockTakeToFile(rows: StockTakeExportRow[], destPath: string): void {
  const workbook = buildStockTakeWorkbook(rows);
  const ext = path.extname(destPath).toLowerCase();
  XLSX.writeFile(workbook, destPath, { bookType: ext === '.csv' ? 'csv' : 'xlsx' });
}

export function exportStockTakeToBuffer(
  rows: StockTakeExportRow[],
  format: 'xlsx' | 'csv' = 'xlsx',
): Buffer {
  const workbook = buildStockTakeWorkbook(rows);
  return XLSX.write(workbook, { type: 'buffer', bookType: format }) as Buffer;
}
