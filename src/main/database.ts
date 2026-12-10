import crypto from 'node:crypto';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  SNAPSHOT_COLUMNS,
  type ChangeLogQueryResult,
  type ChangeLogRecord,
  type ComparisonDiffRow,
  type ComparisonResult,
  type DatabaseInfo,
  type FilterOptionsResult,
  type GenreImportPreview,
  type GenreMappingRecord,
  type GenrePreviewChangedItem,
  type GenreQueryResult,
  type GenreReportFilter,
  type GenreReportGroup,
  type GenreReportResult,
  type InventorySnapshotRow,
  type ItemHistoryRow,
  type SnapshotQueryFilters,
  type SnapshotQueryResult,
  type UploadedFileRecord,
} from '../shared/types';

export type SnapshotInsertRow = {
  BranchName: string | null;
  Warehouse: string | null;
  Cargo: string | null;
  Code: string | null;
  Genre: string | null;
  Metal: string | null;
  Category: string | null;
  SKU: string | null;
  Size: string | null;
  'Calc. Method': string | null;
  'Market Price': number | null;
  UOM: string | null;
  Quantity: number | null;
  Weight: number | null;
  MetalWeight: number | null;
  Certificate: string | null;
  NewGoodsTime: string | null;
  Purity: string | null;
};

export interface UpsertFileInput {
  file_name: string;
  file_type_prefix: string | null;
  file_date_tag: string | null;
  file_path: string;
  file_ext: string;
  date_modified: number;
}

type SqlParam = string | number | bigint | Uint8Array | null;

const CURRENT_SCHEMA_VERSION = 3;

export class SnapshotDatabase {
  public readonly db: DatabaseSync;
  public readonly dbPath: string;
  public readonly dataDir: string;

  constructor(dbPath: string, dataDir: string) {
    this.dbPath = dbPath;
    this.dataDir = dataDir;
    this.db = new DatabaseSync(dbPath);
    this.initialize();
  }

  private initialize(): void {
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA synchronous = NORMAL;');

    const versionRow = this.db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined;
    const currentVersion = versionRow?.user_version ?? 0;

    // Never drop tables automatically on startup; always use IF NOT EXISTS.
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS uploaded_files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        file_name TEXT NOT NULL UNIQUE,
        file_type_prefix TEXT,
        file_date_tag TEXT,
        file_path TEXT NOT NULL,
        file_ext TEXT NOT NULL,
        date_modified INTEGER NOT NULL,
        row_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inventory_snapshot (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uploaded_file_id INTEGER NOT NULL REFERENCES uploaded_files(id) ON DELETE CASCADE,
        BranchName TEXT,
        Warehouse TEXT,
        Cargo TEXT,
        Code TEXT,
        Genre TEXT,
        Metal TEXT,
        Category TEXT,
        SKU TEXT,
        Size TEXT,
        "Calc. Method" TEXT,
        "Market Price" REAL,
        UOM TEXT,
        Quantity REAL,
        Weight REAL,
        MetalWeight REAL,
        Certificate TEXT,
        NewGoodsTime TEXT,
        Purity TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_snapshot_file_id ON inventory_snapshot(uploaded_file_id);
      CREATE INDEX IF NOT EXISTS idx_snapshot_code ON inventory_snapshot(Code);
      CREATE INDEX IF NOT EXISTS idx_snapshot_sku ON inventory_snapshot(SKU);
      CREATE INDEX IF NOT EXISTS idx_snapshot_branch_warehouse ON inventory_snapshot(BranchName, Warehouse);
      CREATE INDEX IF NOT EXISTS idx_uploaded_files_name ON uploaded_files(file_name);

      CREATE TABLE IF NOT EXISTS genre_mappings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        genre TEXT NOT NULL UNIQUE,
        kelompok TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_genre_mappings_kelompok ON genre_mappings(kelompok);

      CREATE TABLE IF NOT EXISTS change_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action_type TEXT NOT NULL,
        file_name TEXT NOT NULL,
        file_path TEXT NOT NULL,
        previous_date_modified INTEGER,
        new_date_modified INTEGER NOT NULL,
        previous_row_count INTEGER,
        new_row_count INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_change_logs_created_at ON change_logs(created_at DESC);

      CREATE TABLE IF NOT EXISTS admin_auth (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        username TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    if (currentVersion < CURRENT_SCHEMA_VERSION) {
      this.db.exec(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
    }
  }

  close(): void {
    this.db.close();
  }

  getUploadedFiles(): UploadedFileRecord[] {
    return this.db
      .prepare('SELECT * FROM uploaded_files ORDER BY file_date_tag DESC, file_name ASC')
      .all() as unknown as UploadedFileRecord[];
  }

  searchFileDateTags(query: string): string[] {
    const clean = query.trim();
    const rows = (
      clean
        ? this.db
            .prepare(
              `SELECT DISTINCT file_date_tag AS val
               FROM uploaded_files
               WHERE file_date_tag IS NOT NULL AND file_date_tag LIKE ?
               ORDER BY file_date_tag DESC
               LIMIT 15`,
            )
            .all(`%${clean}%`)
        : this.db
            .prepare(
              `SELECT DISTINCT file_date_tag AS val
               FROM uploaded_files
               WHERE file_date_tag IS NOT NULL
               ORDER BY file_date_tag DESC
               LIMIT 15`,
            )
            .all()
    ) as unknown as Array<{ val: string }>;
    return rows.map((r) => r.val);
  }

  getUploadedFileById(id: number): UploadedFileRecord | undefined {
    return this.db
      .prepare('SELECT * FROM uploaded_files WHERE id = ?')
      .get(id) as unknown as UploadedFileRecord | undefined;
  }

  getUploadedFileByName(fileName: string): UploadedFileRecord | undefined {
    return this.db
      .prepare('SELECT * FROM uploaded_files WHERE file_name = ?')
      .get(fileName) as unknown as UploadedFileRecord | undefined;
  }

  upsertSnapshotFile(
    fileMeta: UpsertFileInput,
    rows: SnapshotInsertRow[],
    onProgress?: (processed: number, total: number) => void,
  ): UploadedFileRecord {
    const nowIso = new Date().toISOString();

    const insertSql = `
      INSERT INTO inventory_snapshot (
        uploaded_file_id,
        BranchName, Warehouse, Cargo, Code, Genre, Metal, Category, SKU, Size,
        "Calc. Method", "Market Price", UOM, Quantity, Weight, MetalWeight,
        Certificate, NewGoodsTime, Purity
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const insertStmt = this.db.prepare(insertSql);

    let uploadedFileId: number;

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const existing = this.getUploadedFileByName(fileMeta.file_name);

      if (existing) {
        this.db
          .prepare('DELETE FROM inventory_snapshot WHERE uploaded_file_id = ?')
          .run(existing.id);

        this.db
          .prepare(
            `UPDATE uploaded_files
             SET file_type_prefix = ?,
                 file_date_tag = ?,
                 file_path = ?,
                 file_ext = ?,
                 date_modified = ?,
                 row_count = ?,
                 updated_at = ?
             WHERE id = ?`,
          )
          .run(
            fileMeta.file_type_prefix,
            fileMeta.file_date_tag,
            fileMeta.file_path,
            fileMeta.file_ext,
            fileMeta.date_modified,
            rows.length,
            nowIso,
            existing.id,
          );
        uploadedFileId = existing.id;
      } else {
        const result = this.db
          .prepare(
            `INSERT INTO uploaded_files (
               file_name, file_type_prefix, file_date_tag, file_path, file_ext,
               date_modified, row_count, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            fileMeta.file_name,
            fileMeta.file_type_prefix,
            fileMeta.file_date_tag,
            fileMeta.file_path,
            fileMeta.file_ext,
            fileMeta.date_modified,
            rows.length,
            nowIso,
            nowIso,
          );
        uploadedFileId = Number(result.lastInsertRowid);
      }

      const total = rows.length;
      for (let i = 0; i < total; i++) {
        const r = rows[i];
        insertStmt.run(
          uploadedFileId,
          r.BranchName,
          r.Warehouse,
          r.Cargo,
          r.Code,
          r.Genre,
          r.Metal,
          r.Category,
          r.SKU,
          r.Size,
          r['Calc. Method'],
          r['Market Price'],
          r.UOM,
          r.Quantity,
          r.Weight,
          r.MetalWeight,
          r.Certificate,
          r.NewGoodsTime,
          r.Purity,
        );

        if (onProgress && ((i + 1) % 5000 === 0 || i + 1 === total)) {
          onProgress(i + 1, total);
        }
      }

      this.db
        .prepare(
          `INSERT INTO change_logs (
             action_type, file_name, file_path,
             previous_date_modified, new_date_modified,
             previous_row_count, new_row_count, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          existing ? 'UPDATE_DATA' : 'UPLOAD_BARU',
          fileMeta.file_name,
          fileMeta.file_path,
          existing ? existing.date_modified : null,
          fileMeta.date_modified,
          existing ? existing.row_count : null,
          rows.length,
          nowIso,
        );

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    const record = this.getUploadedFileById(uploadedFileId);
    if (!record) {
      throw new Error('Gagal membaca kembali metadata file yang disimpan.');
    }
    return record;
  }

  private buildSnapshotWhere(filters: Omit<SnapshotQueryFilters, 'page' | 'pageSize'>): {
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

  querySnapshots(filters: SnapshotQueryFilters): SnapshotQueryResult {
    const { whereSql, params } = this.buildSnapshotWhere(filters);
    const page = Math.max(1, filters.page);
    const pageSize = Math.min(500, Math.max(10, filters.pageSize));
    const offset = (page - 1) * pageSize;

    const countRow = this.db
      .prepare(
        `SELECT COUNT(*) as total
         FROM inventory_snapshot s
         JOIN uploaded_files f ON f.id = s.uploaded_file_id
         ${whereSql}`,
      )
      .get(...params) as unknown as { total: number };

    const rows = this.db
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

  exportFilteredSnapshots(
    filters: Omit<SnapshotQueryFilters, 'page' | 'pageSize'>,
    limit = 200000,
  ): InventorySnapshotRow[] {
    const { whereSql, params } = this.buildSnapshotWhere(filters);
    const selectCols = SNAPSHOT_COLUMNS.map((c) =>
      c.includes(' ') || c.includes('.') ? `s."${c}"` : `s.${c}`,
    ).join(', ');

    return this.db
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

  getFilterOptions(): FilterOptionsResult {
    const distinct = (sql: string): string[] => {
      const rows = this.db.prepare(sql).all() as unknown as Array<{ val: string | null }>;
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

  getItemHistory(codeOrSku: string): ItemHistoryRow[] {
    const q = codeOrSku.trim();
    if (!q) return [];

    return this.db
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

  compareSnapshots(fileIdA: number, fileIdB: number, codeOrSkuFilter?: string): ComparisonResult {
    const fileA = this.getUploadedFileById(fileIdA);
    const fileB = this.getUploadedFileById(fileIdB);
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

      const rows = this.db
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

  getDatabaseInfo(): DatabaseInfo {
    const stat = fs.existsSync(this.dbPath) ? fs.statSync(this.dbPath) : null;
    const filesCount = (
      this.db.prepare('SELECT COUNT(*) as c FROM uploaded_files').get() as unknown as { c: number }
    ).c;
    const rowsCount = (
      this.db.prepare('SELECT COUNT(*) as c FROM inventory_snapshot').get() as unknown as { c: number }
    ).c;
    const versionRow = this.db.prepare('PRAGMA user_version').get() as unknown as { user_version: number };

    return {
      dbPath: this.dbPath,
      dataDir: this.dataDir,
      sizeBytes: stat?.size ?? 0,
      uploadedFilesCount: filesCount,
      totalSnapshotRows: rowsCount,
      schemaVersion: versionRow?.user_version ?? 0,
    };
  }

  backupToFile(destFilePath: string): void {
    const escaped = destFilePath.replace(/'/g, "''");
    this.db.exec(`VACUUM INTO '${escaped}'`);
  }

  previewGenreImport(
    fileName: string,
    filePath: string,
    incomingItems: Array<{ genre: string; kelompok: string }>,
  ): GenreImportPreview {
    const existingRows = this.db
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

  replaceGenreMappings(items: Array<{ genre: string; kelompok: string }>): {
    totalGenres: number;
    totalGroups: number;
    updatedAt: string;
  } {
    const updatedAt = new Date().toISOString();
    const insertStmt = this.db.prepare(
      'INSERT OR REPLACE INTO genre_mappings (genre, kelompok, updated_at) VALUES (?, ?, ?)',
    );

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.exec('DELETE FROM genre_mappings');
      for (const item of items) {
        insertStmt.run(item.genre, item.kelompok, updatedAt);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    const groupSet = new Set(items.map((i) => i.kelompok));
    return {
      totalGenres: items.length,
      totalGroups: groupSet.size,
      updatedAt,
    };
  }

  queryGenreMappings(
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
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS total FROM genre_mappings ${whereSql}`)
      .get(...params) as unknown as { total: number };

    const rows = this.db
      .prepare(
        `SELECT id, genre, kelompok, updated_at
         FROM genre_mappings
         ${whereSql}
         ORDER BY kelompok ASC, genre ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, safePageSize, offset) as unknown as GenreMappingRecord[];

    const groupsRows = this.db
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

  getGenreReport(filter: GenreReportFilter): GenreReportResult {
    const clauses: string[] = [];
    const params: SqlParam[] = [];

    if (filter.fileDateTag?.trim()) {
      clauses.push('f.file_date_tag = ?');
      params.push(filter.fileDateTag.trim());
    }
    if (filter.fileTypePrefix?.trim()) {
      clauses.push('f.file_type_prefix = ?');
      params.push(filter.fileTypePrefix.trim());
    }
    if (filter.branchName?.trim()) {
      clauses.push('s.BranchName = ?');
      params.push(filter.branchName.trim());
    }
    if (filter.warehouse?.trim()) {
      clauses.push('s.Warehouse = ?');
      params.push(filter.warehouse.trim());
    }
    if (filter.kelompok?.trim()) {
      clauses.push("COALESCE(g.kelompok, 'Tanpa Kelompok') = ?");
      params.push(filter.kelompok.trim());
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

    const rawRows = this.db
      .prepare(
        `SELECT
           COALESCE(NULLIF(TRIM(s.Genre), ''), '(Kosong)') AS genre,
           COALESCE(g.kelompok, 'Tanpa Kelompok') AS kelompok,
           COUNT(s.Code) AS brcd,
           SUM(COALESCE(s.Quantity, 0)) AS qty,
           SUM(COALESCE(s.Weight, 0)) AS weight
         FROM inventory_snapshot s
         JOIN uploaded_files f ON f.id = s.uploaded_file_id
         LEFT JOIN genre_mappings g ON UPPER(TRIM(s.Genre)) = UPPER(TRIM(g.genre))
         ${whereSql}
         GROUP BY COALESCE(NULLIF(TRIM(s.Genre), ''), '(Kosong)'), COALESCE(g.kelompok, 'Tanpa Kelompok')
         ORDER BY kelompok ASC, genre ASC`,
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

      grp.rows.push({
        genre: r.genre,
        brcd,
        qty,
        weight,
      });
      grp.subtotalBrcd += brcd;
      grp.subtotalQty += qty;
      grp.subtotalWeight += weight;

      grandTotalBrcd += brcd;
      grandTotalQty += qty;
      grandTotalWeight += weight;
    }

    const rawTag = filter.fileDateTag?.trim() ?? '';
    const stockDateLabel =
      /^\d{8}$/.test(rawTag)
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

  private hashPassword(password: string, salt: string): string {
    return crypto.scryptSync(password, salt, 64).toString('hex');
  }

  hasAdminAuth(): boolean {
    const row = this.db
      .prepare('SELECT COUNT(*) AS c FROM admin_auth')
      .get() as unknown as { c: number };
    return row.c > 0;
  }

  setupAdminAuth(username: string, password: string): void {
    const cleanUser = username.trim();
    if (!cleanUser || password.length < 4) {
      throw new Error('Username wajib diisi dan password minimal 4 karakter.');
    }
    if (this.hasAdminAuth()) {
      throw new Error('Akun admin logs sudah dikonfigurasi.');
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = this.hashPassword(password, salt);
    this.db
      .prepare(
        `INSERT INTO admin_auth (id, username, password_hash, password_salt, updated_at)
         VALUES (1, ?, ?, ?, ?)`,
      )
      .run(cleanUser, hash, salt, new Date().toISOString());
  }

  verifyAdminAuth(username: string, password: string): boolean {
    const row = this.db
      .prepare('SELECT username, password_hash, password_salt FROM admin_auth WHERE id = 1')
      .get() as unknown as
      | { username: string; password_hash: string; password_salt: string }
      | undefined;

    if (!row) return false;
    if (row.username !== username.trim()) return false;

    const candidateHex = this.hashPassword(password, row.password_salt);
    const bufA = Buffer.from(candidateHex, 'hex');
    const bufB = Buffer.from(row.password_hash, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  changeAdminPassword(currentPassword: string, newUsername: string, newPassword: string): boolean {
    const row = this.db
      .prepare('SELECT username, password_hash, password_salt FROM admin_auth WHERE id = 1')
      .get() as unknown as
      | { username: string; password_hash: string; password_salt: string }
      | undefined;

    if (!row) return false;
    const currentHex = this.hashPassword(currentPassword, row.password_salt);
    const bufA = Buffer.from(currentHex, 'hex');
    const bufB = Buffer.from(row.password_hash, 'hex');
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return false;
    }

    const cleanUser = newUsername.trim();
    if (!cleanUser || newPassword.length < 4) {
      throw new Error('Username baru wajib diisi dan password minimal 4 karakter.');
    }

    const nextSalt = crypto.randomBytes(16).toString('hex');
    const nextHash = this.hashPassword(newPassword, nextSalt);
    this.db
      .prepare(
        'UPDATE admin_auth SET username = ?, password_hash = ?, password_salt = ?, updated_at = ? WHERE id = 1',
      )
      .run(cleanUser, nextHash, nextSalt, new Date().toISOString());
    return true;
  }

  queryChangeLogs(
    search?: string,
    actionType?: string,
    page = 1,
    pageSize = 50,
  ): ChangeLogQueryResult {
    const clauses: string[] = [];
    const params: SqlParam[] = [];

    if (search?.trim()) {
      clauses.push('(file_name LIKE ? OR file_path LIKE ?)');
      const q = `%${search.trim()}%`;
      params.push(q, q);
    }
    if (actionType?.trim()) {
      clauses.push('action_type = ?');
      params.push(actionType.trim());
    }

    const safePage = Math.max(1, page);
    const safePageSize = Math.min(200, Math.max(10, pageSize));
    const offset = (safePage - 1) * safePageSize;

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS total FROM change_logs ${whereSql}`)
      .get(...params) as unknown as { total: number };

    const rows = this.db
      .prepare(
        `SELECT *
         FROM change_logs
         ${whereSql}
         ORDER BY id DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, safePageSize, offset) as unknown as ChangeLogRecord[];

    return {
      rows,
      total: countRow.total,
      page: safePage,
      pageSize: safePageSize,
    };
  }
}
