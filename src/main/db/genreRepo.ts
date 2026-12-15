import type { DatabaseSync } from 'node:sqlite';
import type {
  GenreImportPreview,
  GenreMappingRecord,
  GenrePreviewChangedItem,
  GenreQueryResult,
  GenreReportFilter,
  GenreReportGroup,
  GenreReportResult,
} from '../../shared/types';
import type { SqlParam } from './types';

export function previewGenreImport(
  db: DatabaseSync,
  fileName: string,
  filePath: string,
  incomingItems: Array<{ genre: string; kelompok: string }>,
): GenreImportPreview {
  const existingRows = db
    .prepare('SELECT genre, kelompok FROM genre_mappings ORDER BY kelompok ASC, genre ASC')
    .all() as unknown as Array<{ genre: string; kelompok: string }>;

  const isFirstImport = existingRows.length === 0;
  const existingMap = new Map(existingRows.map((r) => [r.genre, r.kelompok]));
  const incomingMap = new Map(incomingItems.map((r) => [r.genre, r.kelompok]));

  const added: Array<{ genre: string; kelompok: string }> = [];
  const removed: Array<{ genre: string; kelompok: string }> = [];
  const changed: GenrePreviewChangedItem[] = [];

  for (const [genre, kelompok] of incomingMap.entries()) {
    const oldGroup = existingMap.get(genre);
    if (oldGroup === undefined) {
      added.push({ genre, kelompok });
    } else if (oldGroup !== kelompok) {
      changed.push({ genre, oldGroup, newGroup: kelompok });
    }
  }

  for (const [genre, kelompok] of existingMap.entries()) {
    if (!incomingMap.has(genre)) {
      removed.push({ genre, kelompok });
    }
  }

  const incomingGroups = new Set(incomingItems.map((i) => i.kelompok));

  return {
    fileName,
    filePath,
    isFirstImport,
    totalIncomingGenres: incomingItems.length,
    totalIncomingGroups: incomingGroups.size,
    added,
    removed,
    changed,
  };
}

export function replaceGenreMappings(
  db: DatabaseSync,
  items: Array<{ genre: string; kelompok: string }>,
): {
  totalGenres: number;
  totalGroups: number;
  updatedAt: string;
} {
  const updatedAt = new Date().toISOString();
  const insertStmt = db.prepare(
    'INSERT OR REPLACE INTO genre_mappings (genre, kelompok, updated_at) VALUES (?, ?, ?)',
  );

  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec('DELETE FROM genre_mappings');
    for (const item of items) {
      insertStmt.run(item.genre, item.kelompok, updatedAt);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const groupSet = new Set(items.map((i) => i.kelompok));
  return {
    totalGenres: items.length,
    totalGroups: groupSet.size,
    updatedAt,
  };
}

export function queryGenreMappings(
  db: DatabaseSync,
  search?: string,
  kelompok?: string,
  page = 1,
  pageSize = 50,
): GenreQueryResult {
  const clauses: string[] = [];
  const params: SqlParam[] = [];

  if (search?.trim()) {
    const q = `%${search.trim()}%`;
    clauses.push('(genre LIKE ? OR kelompok LIKE ?)');
    params.push(q, q);
  }
  if (kelompok?.trim()) {
    clauses.push('kelompok = ?');
    params.push(kelompok.trim());
  }

  const safePage = Math.max(1, page);
  const safePageSize = Math.min(200, Math.max(10, pageSize));
  const offset = (safePage - 1) * safePageSize;

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM genre_mappings ${whereSql}`)
    .get(...params) as unknown as { total: number };

  const rows = db
    .prepare(
      `SELECT id, genre, kelompok, updated_at
       FROM genre_mappings
       ${whereSql}
       ORDER BY kelompok ASC, genre ASC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, safePageSize, offset) as unknown as GenreMappingRecord[];

  const groupsRows = db
    .prepare('SELECT DISTINCT kelompok FROM genre_mappings ORDER BY kelompok ASC')
    .all() as unknown as Array<{ kelompok: string }>;

  return {
    rows,
    total: countRow.total,
    page: safePage,
    pageSize: safePageSize,
    groups: groupsRows.map((g) => g.kelompok),
    totalGroups: groupsRows.length,
  };
}

export function getGenreReport(db: DatabaseSync, filter: GenreReportFilter): GenreReportResult {
  const snapshotClauses: string[] = [];
  const params: SqlParam[] = [];

  if (filter.fileDateTag?.trim()) {
    snapshotClauses.push('f.file_date_tag = ?');
    params.push(filter.fileDateTag.trim());
  }
  if (filter.fileTypePrefix?.trim()) {
    snapshotClauses.push('UPPER(TRIM(f.file_type_prefix)) = UPPER(TRIM(?))');
    params.push(filter.fileTypePrefix.trim());
  }
  if (filter.branchName?.trim()) {
    snapshotClauses.push('UPPER(TRIM(s.BranchName)) = UPPER(TRIM(?))');
    params.push(filter.branchName.trim());
  }
  if (filter.warehouse?.trim()) {
    snapshotClauses.push('UPPER(TRIM(s.Warehouse)) = UPPER(TRIM(?))');
    params.push(filter.warehouse.trim());
  }

  const snapshotWhereSql = snapshotClauses.length > 0 ? `WHERE ${snapshotClauses.join(' AND ')}` : '';
  const kelompokFilter = filter.kelompok?.trim() ?? '';
  const kelompokWhereSql = kelompokFilter
    ? "WHERE UPPER(TRIM(COALESCE(g.kelompok, 'Tanpa Kelompok'))) = UPPER(TRIM(?))"
    : '';
  if (kelompokFilter) {
    params.push(kelompokFilter);
  }

  const rawRows = db
    .prepare(
      `WITH agg AS (
         SELECT
           COALESCE(NULLIF(TRIM(s.Genre), ''), '(Kosong)') AS genre,
           UPPER(TRIM(COALESCE(s.Genre, ''))) AS genre_key,
           COUNT(s.Code) AS brcd,
           SUM(COALESCE(s.Quantity, 0)) AS qty,
           SUM(COALESCE(s.Weight, 0)) AS weight
         FROM uploaded_files f
         JOIN inventory_snapshot s ON s.uploaded_file_id = f.id
         ${snapshotWhereSql}
         GROUP BY COALESCE(NULLIF(TRIM(s.Genre), ''), '(Kosong)'), UPPER(TRIM(COALESCE(s.Genre, '')))
       )
       SELECT
         agg.genre AS genre,
         COALESCE(g.kelompok, 'Tanpa Kelompok') AS kelompok,
         agg.brcd AS brcd,
         agg.qty AS qty,
         agg.weight AS weight
       FROM agg
       LEFT JOIN genre_mappings g ON UPPER(TRIM(g.genre)) = agg.genre_key
       ${kelompokWhereSql}
       ORDER BY kelompok ASC, agg.genre ASC`,
    )
    .all(...params) as unknown as Array<{
      genre: string;
      kelompok: string;
      brcd: number;
      qty: number;
      weight: number;
    }>;

  const groupMap = new Map<string, GenreReportGroup>();
  let grandTotalBrcd = 0;
  let grandTotalQty = 0;
  let grandTotalWeight = 0;

  for (const r of rawRows) {
    let grp = groupMap.get(r.kelompok);
    if (!grp) {
      grp = {
        kelompok: r.kelompok,
        rows: [],
        subtotalBrcd: 0,
        subtotalQty: 0,
        subtotalWeight: 0,
      };
      groupMap.set(r.kelompok, grp);
    }

    const brcd = Number(r.brcd) || 0;
    const qty = Number(r.qty) || 0;
    const weight = Number(r.weight) || 0;

    grp.rows.push({ genre: r.genre, brcd, qty, weight });
    grp.subtotalBrcd += brcd;
    grp.subtotalQty += qty;
    grp.subtotalWeight += weight;

    grandTotalBrcd += brcd;
    grandTotalQty += qty;
    grandTotalWeight += weight;
  }

  const rawTag = filter.fileDateTag?.trim() ?? '';
  const stockDateLabel = /^\d{8}$/.test(rawTag)
    ? `${rawTag.slice(0, 4)}-${rawTag.slice(4, 6)}-${rawTag.slice(6, 8)}`
    : rawTag || '-';

  return {
    branchLabel: filter.branchName?.trim() || 'Semua Cabang',
    warehouseLabel: filter.warehouse?.trim() || 'Semua Warehouse',
    stockDateLabel,
    fileLabel: filter.fileTypePrefix?.trim()
      ? `${filter.fileTypePrefix.trim()} - ${stockDateLabel}`
      : stockDateLabel,
    generatedAt: new Date().toISOString(),
    groups: Array.from(groupMap.values()),
    grandTotalBrcd,
    grandTotalQty,
    grandTotalWeight,
  };
}
