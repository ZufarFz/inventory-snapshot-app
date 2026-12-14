import type { DatabaseSync } from 'node:sqlite';
import type { ComparisonDiffRow, ComparisonResult } from '../../shared/types';
import { getUploadedFileById } from './filesRepo';
import type { SqlParam } from './types';

export function compareSnapshots(
  db: DatabaseSync,
  fileIdA: number,
  fileIdB: number,
  codeOrSkuFilter?: string,
): ComparisonResult {
  const fileA = getUploadedFileById(db, fileIdA);
  const fileB = getUploadedFileById(db, fileIdB);
  if (!fileA || !fileB) {
    throw new Error('File pembanding tidak ditemukan di database.');
  }

  const fetchAgg = (fileId: number) => {
    const whereExtra = codeOrSkuFilter?.trim() ? 'AND (Code LIKE ? OR SKU LIKE ?)' : '';
    const params: SqlParam[] = [fileId];
    if (codeOrSkuFilter?.trim()) {
      const q = `%${codeOrSkuFilter.trim()}%`;
      params.push(q, q);
    }

    const rows = db
      .prepare(
        `SELECT
           COALESCE(Code, '') AS Code,
           COALESCE(SKU, '') AS SKU,
           COALESCE(BranchName, '') AS BranchName,
           COALESCE(Warehouse, '') AS Warehouse,
           SUM(COALESCE(Quantity, 0)) AS qty,
           SUM(COALESCE(Weight, 0)) AS weight,
           SUM(COALESCE(MetalWeight, 0)) AS metalWeight
         FROM inventory_snapshot
         WHERE uploaded_file_id = ? ${whereExtra}
         GROUP BY COALESCE(Code, ''), COALESCE(SKU, ''), COALESCE(BranchName, ''), COALESCE(Warehouse, '')`,
      )
      .all(...params) as unknown as Array<{
        Code: string;
        SKU: string;
        BranchName: string;
        Warehouse: string;
        qty: number;
        weight: number;
        metalWeight: number;
      }>;

    const map = new Map<string, (typeof rows)[number]>();
    for (const r of rows) {
      const key = `${r.Code}||${r.SKU}||${r.BranchName}||${r.Warehouse}`;
      map.set(key, r);
    }
    return map;
  };

  const mapA = fetchAgg(fileIdA);
  const mapB = fetchAgg(fileIdB);
  const allKeys = new Set<string>([...mapA.keys(), ...mapB.keys()]);

  const diffRows: ComparisonDiffRow[] = [];
  let added = 0;
  let removed = 0;
  let changed = 0;
  let unchanged = 0;

  for (const key of allKeys) {
    const a = mapA.get(key);
    const b = mapB.get(key);

    const qtyA = a?.qty ?? 0;
    const qtyB = b?.qty ?? 0;
    const weightA = a?.weight ?? 0;
    const weightB = b?.weight ?? 0;
    const metalWeightA = a?.metalWeight ?? 0;
    const metalWeightB = b?.metalWeight ?? 0;

    const qtyDiff = Number((qtyB - qtyA).toFixed(4));
    const weightDiff = Number((weightB - weightA).toFixed(4));
    const metalWeightDiff = Number((metalWeightB - metalWeightA).toFixed(4));

    let status: ComparisonDiffRow['status'] = 'unchanged';
    if (!a && b) {
      status = 'added';
      added++;
    } else if (a && !b) {
      status = 'removed';
      removed++;
    } else if (qtyDiff !== 0 || weightDiff !== 0 || metalWeightDiff !== 0) {
      status = 'changed';
      changed++;
    } else {
      unchanged++;
    }

    diffRows.push({
      key,
      Code: (b?.Code ?? a?.Code) || null,
      SKU: (b?.SKU ?? a?.SKU) || null,
      BranchName: (b?.BranchName ?? a?.BranchName) || null,
      Warehouse: (b?.Warehouse ?? a?.Warehouse) || null,
      qtyA,
      qtyB,
      qtyDiff,
      weightA,
      weightB,
      weightDiff,
      metalWeightA,
      metalWeightB,
      metalWeightDiff,
      status,
    });
  }

  const orderWeight: Record<ComparisonDiffRow['status'], number> = {
    changed: 0,
    added: 1,
    removed: 2,
    unchanged: 3,
  };
  diffRows.sort((x, y) => orderWeight[x.status] - orderWeight[y.status]);

  return {
    fileA,
    fileB,
    rows: diffRows,
    summary: {
      totalCompared: diffRows.length,
      added,
      removed,
      changed,
      unchanged,
    },
  };
}
