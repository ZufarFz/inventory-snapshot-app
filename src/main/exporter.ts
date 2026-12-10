import path from 'node:path';
import * as XLSX from 'xlsx';
import {
  SNAPSHOT_COLUMNS,
  type ComparisonDiffRow,
  type InventorySnapshotRow,
} from '../shared/types';

export function exportSnapshotsToFile(rows: InventorySnapshotRow[], destPath: string): void {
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

  const ext = path.extname(destPath).toLowerCase();
  if (ext === '.csv') {
    XLSX.writeFile(workbook, destPath, { bookType: 'csv' });
  } else {
    XLSX.writeFile(workbook, destPath, { bookType: 'xlsx' });
  }
}

export function exportComparisonToFile(rows: ComparisonDiffRow[], destPath: string): void {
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

  const ext = path.extname(destPath).toLowerCase();
  if (ext === '.csv') {
    XLSX.writeFile(workbook, destPath, { bookType: 'csv' });
  } else {
    XLSX.writeFile(workbook, destPath, { bookType: 'xlsx' });
  }
}
