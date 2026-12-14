import fs from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import type { DatabaseInfo } from '../../shared/types';
import { CURRENT_SCHEMA_VERSION } from './types';

function migrateAdminAuthToUsers(db: DatabaseSync): void {
  const usersCount = (
    db.prepare('SELECT COUNT(*) AS c FROM users').get() as unknown as { c: number }
  ).c;
  if (usersCount > 0) return;

  const adminRow = db
    .prepare('SELECT username, password_hash, password_salt, updated_at FROM admin_auth WHERE id = 1')
    .get() as unknown as
    | { username: string; password_hash: string; password_salt: string; updated_at: string }
    | undefined;

  if (adminRow) {
    const nowIso = new Date().toISOString();
    db
      .prepare(
        `INSERT OR IGNORE INTO users (username, password_hash, password_salt, role, created_at, updated_at)
         VALUES (?, ?, ?, 'admin', ?, ?)`,
      )
      .run(
        adminRow.username,
        adminRow.password_hash,
        adminRow.password_salt,
        adminRow.updated_at || nowIso,
        adminRow.updated_at || nowIso,
      );
  }
}

export function initializeDatabaseSchema(db: DatabaseSync): void {
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA synchronous = NORMAL;');

  const versionRow = db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined;
  const currentVersion = versionRow?.user_version ?? 0;

  // Never drop tables automatically on startup; always use IF NOT EXISTS.
  db.exec(`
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

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'operator',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS audit_trail (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      username TEXT,
      action TEXT NOT NULL,
      detail TEXT,
      client_ip TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_trail_created_at ON audit_trail(created_at DESC);

    CREATE TABLE IF NOT EXISTS stock_takes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uploaded_file_id INTEGER NOT NULL REFERENCES uploaded_files(id) ON DELETE CASCADE,
      title TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_by TEXT,
      created_at TEXT NOT NULL,
      closed_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_stock_takes_status ON stock_takes(status);
    CREATE INDEX IF NOT EXISTS idx_stock_takes_file_id ON stock_takes(uploaded_file_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_takes_single_active
      ON stock_takes(status) WHERE status = 'active';

    CREATE TABLE IF NOT EXISTS stock_take_scans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stock_take_id INTEGER NOT NULL REFERENCES stock_takes(id) ON DELETE CASCADE,
      barcode TEXT NOT NULL,
      scanned_by TEXT,
      scanned_at TEXT NOT NULL,
      UNIQUE(stock_take_id, barcode)
    );

    CREATE INDEX IF NOT EXISTS idx_stock_take_scans_session
      ON stock_take_scans(stock_take_id, barcode);
  `);

  migrateAdminAuthToUsers(db);

  if (currentVersion < CURRENT_SCHEMA_VERSION) {
    db.exec(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
  }
}

export function getDatabaseInfo(db: DatabaseSync, dbPath: string, dataDir: string): DatabaseInfo {
  const stat = fs.existsSync(dbPath) ? fs.statSync(dbPath) : null;
  const filesCount = (
    db.prepare('SELECT COUNT(*) as c FROM uploaded_files').get() as unknown as { c: number }
  ).c;
  const rowsCount = (
    db.prepare('SELECT COUNT(*) as c FROM inventory_snapshot').get() as unknown as { c: number }
  ).c;
  const versionRow = db.prepare('PRAGMA user_version').get() as unknown as { user_version: number };

  return {
    dbPath,
    dataDir,
    sizeBytes: stat?.size ?? 0,
    uploadedFilesCount: filesCount,
    totalSnapshotRows: rowsCount,
    schemaVersion: versionRow?.user_version ?? 0,
  };
}

export function backupDatabaseToFile(db: DatabaseSync, destFilePath: string): void {
  const escaped = destFilePath.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}'`);
}
