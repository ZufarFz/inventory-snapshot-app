import type { DatabaseSync } from 'node:sqlite';
import {
  SNAPSHOT_COLUMNS,
  type FilterOptionsResult,
  type InventorySnapshotRow,
  type ItemHistoryRow,
  type SnapshotQueryFilters,
  type SnapshotQueryResult,
} from '../../shared/types';
import type { SqlParam } from './types';

function buildSnapshotWhere(filters: Omit<SnapshotQueryFilters, 'page' | 'pageSize'>): {
  whereSql: string;
  params: SqlParam[];
} {
  const clauses: string[] = [];
  const params: SqlParam[] = [];

  if (filters.uploadedFileId) {
    clauses.push('s.uploaded_file_id = ?');
    params.push(filters.uploadedFileId);
  }
  if (filters.fileNameSearch?.trim()) {
    clauses.push('f.file_name LIKE ?');
    params.push(`%${filters.fileNameSearch.trim()}%`);
  }
  if (filters.fileTypePrefix?.trim()) {
    clauses.push('f.file_type_prefix = ?');
    params.push(filters.fileTypePrefix.trim());
  }
  if (filters.fileDateTag?.trim()) {
    clauses.push('f.file_date_tag = ?');
    params.push(filters.fileDateTag.trim());
  }
  if (filters.fileDateFrom?.trim()) {
    clauses.push('f.file_date_tag >= ?');
    params.push(filters.fileDateFrom.trim());
  }
  if (filters.fileDateTo?.trim()) {
    clauses.push('f.file_date_tag <= ?');
    params.push(filters.fileDateTo.trim());
  }
  if (filters.branchName?.trim()) {
    clauses.push('s.BranchName = ?');
    params.push(filters.branchName.trim());
  }
  if (filters.warehouse?.trim()) {
    clauses.push('s.Warehouse = ?');
    params.push(filters.warehouse.trim());
  }
  if (filters.cargo?.trim()) {
    clauses.push('s.Cargo = ?');
    params.push(filters.cargo.trim());
  }
  if (filters.metal?.trim()) {
    clauses.push('s.Metal = ?');
    params.push(filters.metal.trim());
  }
  if (filters.category?.trim()) {
    clauses.push('s.Category = ?');
    params.push(filters.category.trim());
  }
  if (filters.codeOrSku?.trim()) {
    const q = `%${filters.codeOrSku.trim()}%`;
    clauses.push('(s.Code LIKE ? OR s.SKU LIKE ?)');
    params.push(q, q);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  return { whereSql, params };
}

export function querySnapshots(
  db: DatabaseSync,
  filters: SnapshotQueryFilters,
): SnapshotQueryResult {
  const { whereSql, params } = buildSnapshotWhere(filters);
  const page = Math.max(1, filters.page);
  const pageSize = Math.min(500, Math.max(10, filters.pageSize));
  const offset = (page - 1) * pageSize;

  const countRow = db
    .prepare(
      `SELECT COUNT(*) as total
       FROM inventory_snapshot s
       JOIN uploaded_files f ON f.id = s.uploaded_file_id
       ${whereSql}`,
    )
    .get(...params) as unknown as { total: number };

  const rows = db
    .prepare(
      `SELECT s.*, f.file_name, f.file_type_prefix, f.file_date_tag
       FROM inventory_snapshot s
       JOIN uploaded_files f ON f.id = s.uploaded_file_id
       ${whereSql}
       ORDER BY f.file_date_tag DESC, s.id ASC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset) as unknown as InventorySnapshotRow[];

  return {
    rows,
    total: countRow.total,
    page,
    pageSize,
  };
}

export function exportFilteredSnapshots(
  db: DatabaseSync,
  filters: Omit<SnapshotQueryFilters, 'page' | 'pageSize'>,
  limit = 200000,
): InventorySnapshotRow[] {
  const { whereSql, params } = buildSnapshotWhere(filters);
  const selectCols = SNAPSHOT_COLUMNS.map((c) =>
    c.includes(' ') || c.includes('.') ? `s."${c}"` : `s.${c}`,
  ).join(', ');

  return db
    .prepare(
      `SELECT s.id, s.uploaded_file_id, f.file_name, f.file_type_prefix, f.file_date_tag, ${selectCols}
       FROM inventory_snapshot s
       JOIN uploaded_files f ON f.id = s.uploaded_file_id
       ${whereSql}
       ORDER BY f.file_date_tag DESC, s.id ASC
       LIMIT ?`,
    )
    .all(...params, limit) as unknown as InventorySnapshotRow[];
}

export function getFilterOptions(db: DatabaseSync): FilterOptionsResult {
  const distinct = (sql: string): string[] => {
    const rows = db.prepare(sql).all() as unknown as Array<{ val: string | null }>;
    return rows.map((r) => r.val).filter((v): v is string => Boolean(v && v.trim() !== ''));
  };

  return {
    fileTypePrefixes: distinct('SELECT DISTINCT file_type_prefix AS val FROM uploaded_files ORDER BY val'),
    fileDateTags: distinct('SELECT DISTINCT file_date_tag AS val FROM uploaded_files ORDER BY val DESC'),
    branchNames: distinct('SELECT DISTINCT BranchName AS val FROM inventory_snapshot ORDER BY val'),
    warehouses: distinct('SELECT DISTINCT Warehouse AS val FROM inventory_snapshot ORDER BY val'),
    cargos: distinct('SELECT DISTINCT Cargo AS val FROM inventory_snapshot ORDER BY val'),
    metals: distinct('SELECT DISTINCT Metal AS val FROM inventory_snapshot ORDER BY val'),
    categories: distinct('SELECT DISTINCT Category AS val FROM inventory_snapshot ORDER BY val'),
  };
}

export function getItemHistory(db: DatabaseSync, codeOrSku: string): ItemHistoryRow[] {
  const q = codeOrSku.trim();
  if (!q) return [];

  return db
    .prepare(
      `SELECT
         s.uploaded_file_id,
         f.file_name,
         f.file_date_tag,
         f.file_type_prefix,
         f.date_modified,
         s.BranchName,
         s.Warehouse,
         s.Code,
         s.SKU,
         s.Quantity,
         s.Weight,
         s.MetalWeight,
         s."Market Price"
       FROM inventory_snapshot s
       JOIN uploaded_files f ON f.id = s.uploaded_file_id
       WHERE s.Code = ? OR s.SKU = ? OR s.Code LIKE ? OR s.SKU LIKE ?
       ORDER BY f.file_date_tag ASC, f.file_name ASC, s.id ASC
       LIMIT 2000`,
    )
    .all(q, q, `%${q}%`, `%${q}%`) as unknown as ItemHistoryRow[];
}
