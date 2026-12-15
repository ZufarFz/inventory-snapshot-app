import type { DatabaseSync } from 'node:sqlite';
import type {
  StockTakeScanRecord,
  StockTakeScanResult,
  StockTakeSession,
} from '../../shared/types';
export { compareStockTake, getStockTakeExportRows, type StockTakeExportRow } from './stockTakeCompareRepo';

const SESSION_SELECT_SQL = `
  SELECT
    st.id,
    st.uploaded_file_id,
    uf.file_name,
    uf.file_type_prefix,
    uf.file_date_tag,
    st.title,
    st.status,
    st.created_by,
    st.created_at,
    st.closed_at,
    (SELECT COUNT(DISTINCT Code) FROM inventory_snapshot WHERE uploaded_file_id = st.uploaded_file_id AND Code IS NOT NULL AND TRIM(Code) != '') AS total_items,
    (SELECT COUNT(*) FROM stock_take_scans WHERE stock_take_id = st.id) AS scanned_count
  FROM stock_takes st
  JOIN uploaded_files uf ON uf.id = st.uploaded_file_id
`;

export function getStockTakeById(db: DatabaseSync, id: number): StockTakeSession | null {
  const row = db.prepare(`${SESSION_SELECT_SQL} WHERE st.id = ?`).get(id) as
    | StockTakeSession
    | undefined;
  return row ?? null;
}

export function getActiveStockTake(db: DatabaseSync): StockTakeSession | null {
  const row = db
    .prepare(`${SESSION_SELECT_SQL} WHERE st.status = 'active' ORDER BY st.id DESC LIMIT 1`)
    .get() as StockTakeSession | undefined;
  return row ?? null;
}

export function listStockTakes(db: DatabaseSync): StockTakeSession[] {
  return db
    .prepare(
      `${SESSION_SELECT_SQL} ORDER BY CASE WHEN st.status = 'active' THEN 0 ELSE 1 END, st.id DESC`,
    )
    .all() as unknown as StockTakeSession[];
}

export function createStockTake(
  db: DatabaseSync,
  uploadedFileId: number,
  title?: string | null,
  createdBy?: string | null,
): StockTakeSession {
  const existingActive = getActiveStockTake(db);
  if (existingActive) {
    throw new Error(
      `Masih ada sesi Stock Take aktif ("${existingActive.file_name}"). Tutup sesi aktif terlebih dahulu.`,
    );
  }

  const file = db
    .prepare('SELECT id, file_name FROM uploaded_files WHERE id = ?')
    .get(uploadedFileId) as { id: number; file_name: string } | undefined;
  if (!file) {
    throw new Error('File snapshot tidak ditemukan di database.');
  }

  const nowIso = new Date().toISOString();
  const cleanTitle = title?.trim() || file.file_name.replace(/\.(xlsx|xls|csv)$/i, '');
  const res = db
    .prepare(
      `INSERT INTO stock_takes (uploaded_file_id, title, status, created_by, created_at)
       VALUES (?, ?, 'active', ?, ?)`,
    )
    .run(uploadedFileId, cleanTitle, createdBy ?? null, nowIso);

  const created = getStockTakeById(db, Number(res.lastInsertRowid));
  if (!created) throw new Error('Gagal membaca sesi Stock Take yang baru dibuat.');
  return created;
}

export function closeStockTake(db: DatabaseSync, id: number): StockTakeSession {
  const session = getStockTakeById(db, id);
  if (!session) throw new Error('Sesi Stock Take tidak ditemukan.');
  if (session.status !== 'active') throw new Error('Sesi Stock Take ini sudah ditutup.');

  const nowIso = new Date().toISOString();
  db.prepare(`UPDATE stock_takes SET status = 'closed', closed_at = ? WHERE id = ?`).run(
    nowIso,
    id,
  );
  return getStockTakeById(db, id)!;
}

export function reopenStockTake(db: DatabaseSync, id: number): StockTakeSession {
  const session = getStockTakeById(db, id);
  if (!session) throw new Error('Sesi Stock Take tidak ditemukan.');
  if (session.status === 'active') return session;

  const existingActive = getActiveStockTake(db);
  if (existingActive) {
    throw new Error(
      `Masih ada sesi Stock Take aktif ("${existingActive.file_name}"). Tutup sesi aktif terlebih dahulu.`,
    );
  }

  db.prepare(`UPDATE stock_takes SET status = 'active', closed_at = NULL WHERE id = ?`).run(id);
  return getStockTakeById(db, id)!;
}

export function recordStockTakeScan(
  db: DatabaseSync,
  stockTakeId: number,
  rawBarcode: string,
  scannedBy?: string | null,
): StockTakeScanResult {
  const barcode = rawBarcode.trim();
  if (!barcode) {
    throw new Error('Barcode tidak boleh kosong.');
  }

  const session = getStockTakeById(db, stockTakeId);
  if (!session || session.status !== 'active') {
    throw new Error('Tidak ada sesi Stock Take aktif atau sesi sudah ditutup.');
  }

  const snapshotMatch = db
    .prepare(
      `SELECT Code FROM inventory_snapshot
       WHERE uploaded_file_id = ? AND Code = ?
       LIMIT 1`,
    )
    .get(session.uploaded_file_id, barcode) as { Code: string } | undefined;

  if (!snapshotMatch) {
    throw new Error(
      `Barcode "${barcode}" tidak ditemukan di file snapshot ${session.file_name}. Scan ditolak.`,
    );
  }

  const duplicate = db
    .prepare(
      `SELECT id FROM stock_take_scans
       WHERE stock_take_id = ? AND barcode = ?
       LIMIT 1`,
    )
    .get(stockTakeId, barcode) as { id: number } | undefined;

  if (duplicate) {
    throw new Error(
      `Barcode "${barcode}" sudah pernah di-scan pada sesi ini (1 barcode hanya untuk 1 barang).`,
    );
  }

  const nowIso = new Date().toISOString();
  const insertRes = db
    .prepare(
      `INSERT INTO stock_take_scans (stock_take_id, barcode, scanned_by, scanned_at)
       VALUES (?, ?, ?, ?)`,
    )
    .run(stockTakeId, barcode, scannedBy ?? null, nowIso);

  const scan = db
    .prepare(
      `SELECT sc.*, s.BranchName, s.Warehouse, s.Genre, s.Category, s.Metal, s.SKU, s.Quantity, s.Weight
       FROM stock_take_scans sc
       LEFT JOIN inventory_snapshot s
         ON s.uploaded_file_id = ? AND s.Code = sc.barcode
       WHERE sc.id = ?
       LIMIT 1`,
    )
    .get(
      session.uploaded_file_id,
      Number(insertRes.lastInsertRowid),
    ) as unknown as StockTakeScanRecord;

  const updatedSession = getStockTakeById(db, stockTakeId)!;
  return { scan, session: updatedSession };
}

export function listStockTakeScans(
  db: DatabaseSync,
  stockTakeId: number,
  limit = 100,
): StockTakeScanRecord[] {
  const session = getStockTakeById(db, stockTakeId);
  if (!session) return [];
  const safeLimit = Math.min(500, Math.max(10, limit));

  return db
    .prepare(
      `SELECT sc.*,
         MAX(s.BranchName) AS BranchName,
         MAX(s.Warehouse) AS Warehouse,
         MAX(s.Genre) AS Genre,
         MAX(s.SKU) AS SKU,
         MAX(s.Weight) AS Weight
       FROM stock_take_scans sc
       LEFT JOIN inventory_snapshot s
         ON s.uploaded_file_id = ? AND s.Code = sc.barcode
       WHERE sc.stock_take_id = ?
       GROUP BY sc.id
       ORDER BY sc.id DESC
       LIMIT ?`,
    )
    .all(session.uploaded_file_id, stockTakeId, safeLimit) as unknown as StockTakeScanRecord[];
}

export function deleteStockTakeScan(db: DatabaseSync, scanId: number): StockTakeSession {
  const row = db
    .prepare('SELECT stock_take_id FROM stock_take_scans WHERE id = ?')
    .get(scanId) as { stock_take_id: number } | undefined;
  if (!row) throw new Error('Data scan tidak ditemukan.');

  const session = getStockTakeById(db, row.stock_take_id);
  if (!session || session.status !== 'active') {
    throw new Error('Tidak dapat menghapus scan dari sesi yang sudah ditutup.');
  }

  db.prepare('DELETE FROM stock_take_scans WHERE id = ?').run(scanId);
  return getStockTakeById(db, row.stock_take_id)!;
}
