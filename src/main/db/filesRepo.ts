import type { DatabaseSync } from 'node:sqlite';
import type { UploadedFileRecord } from '../../shared/types';
import type { SnapshotInsertRow, UpsertFileInput } from './types';

export function getUploadedFiles(db: DatabaseSync): UploadedFileRecord[] {
  return db
    .prepare('SELECT * FROM uploaded_files ORDER BY file_date_tag DESC, file_name ASC')
    .all() as unknown as UploadedFileRecord[];
}

export function searchFileDateTags(db: DatabaseSync, query: string): string[] {
  const clean = query.trim();
  const rows = (
    clean
      ? db
          .prepare(
            `SELECT DISTINCT file_date_tag AS val
             FROM uploaded_files
             WHERE file_date_tag IS NOT NULL AND file_date_tag LIKE ?
             ORDER BY file_date_tag DESC
             LIMIT 15`,
          )
          .all(`%${clean}%`)
      : db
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

export function getUploadedFileById(db: DatabaseSync, id: number): UploadedFileRecord | undefined {
  return db
    .prepare('SELECT * FROM uploaded_files WHERE id = ?')
    .get(id) as unknown as UploadedFileRecord | undefined;
}

export function getUploadedFileByName(
  db: DatabaseSync,
  fileName: string,
): UploadedFileRecord | undefined {
  return db
    .prepare('SELECT * FROM uploaded_files WHERE file_name = ?')
    .get(fileName) as unknown as UploadedFileRecord | undefined;
}

export function upsertSnapshotFile(
  db: DatabaseSync,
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

  const insertStmt = db.prepare(insertSql);
  let uploadedFileId: number;

  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = getUploadedFileByName(db, fileMeta.file_name);

    if (existing) {
      db.prepare('DELETE FROM inventory_snapshot WHERE uploaded_file_id = ?').run(existing.id);

      db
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
      const result = db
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

    db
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

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const record = getUploadedFileById(db, uploadedFileId);
  if (!record) {
    throw new Error('Gagal membaca kembali metadata file yang disimpan.');
  }
  return record;
}
