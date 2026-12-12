import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  DataChangedScope,
  UploadedFileRecord,
  UploadProgressEvent,
  WatchFolderFile,
} from '../../shared/types';
import type { SnapshotDatabase } from '../database';
import { parseFileNameMeta, parseInventoryFile, SUPPORTED_EXTENSIONS } from '../parser';
import { scanWatchFolder } from '../watchFolder';

export interface WatchServiceCallbacks {
  onProgress?: (event: UploadProgressEvent) => void;
  onDataChanged?: (scope: DataChangedScope) => void;
}

export function scanWatchFolders(settings: AppSettings, db: SnapshotDatabase): WatchFolderFile[] {
  return scanWatchFolder(settings.watchFolders, db);
}

export function processSingleUpload(
  db: SnapshotDatabase,
  filePath: string,
  options?: {
    displayName?: string;
    recordedPath?: string;
    dateModifiedMs?: number;
    callbacks?: WatchServiceCallbacks;
  },
): UploadedFileRecord {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File tidak ditemukan: ${filePath}`);
  }

  const fileName = options?.displayName ? path.basename(options.displayName) : path.basename(filePath);
  const fileExt = path.extname(fileName).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(fileExt)) {
    throw new Error(`Format file tidak didukung: ${fileExt || '(tanpa ekstensi)'}`);
  }

  const stat = fs.statSync(filePath);
  const dateModified = options?.dateModifiedMs ?? Math.floor(stat.mtimeMs);
  const meta = parseFileNameMeta(fileName);
  const sendProgress = options?.callbacks?.onProgress;

  sendProgress?.({
    fileName,
    stage: 'reading',
    processedRows: 0,
    totalRows: 0,
    message: `Membaca ${fileName}...`,
  });

  const rows = parseInventoryFile(filePath);

  sendProgress?.({
    fileName,
    stage: 'inserting',
    processedRows: 0,
    totalRows: rows.length,
    message: `Menyimpan ${rows.length.toLocaleString('id-ID')} baris ke SQLite...`,
  });

  const record = db.upsertSnapshotFile(
    {
      file_name: fileName,
      file_type_prefix: meta.file_type_prefix,
      file_date_tag: meta.file_date_tag,
      file_path: options?.recordedPath ?? filePath,
      file_ext: fileExt,
      date_modified: dateModified,
    },
    rows,
    (processed, total) => {
      sendProgress?.({
        fileName,
        stage: 'inserting',
        processedRows: processed,
        totalRows: total,
      });
    },
  );

  sendProgress?.({
    fileName,
    stage: 'done',
    processedRows: rows.length,
    totalRows: rows.length,
    message: `Selesai: ${fileName} (${rows.length.toLocaleString('id-ID')} baris)`,
  });

  options?.callbacks?.onDataChanged?.('snapshots');
  options?.callbacks?.onDataChanged?.('compare');
  options?.callbacks?.onDataChanged?.('report');
  options?.callbacks?.onDataChanged?.('logs');

  return record;
}

export function processBatchUpload(
  db: SnapshotDatabase,
  items: Array<{ filePath: string; displayName?: string; recordedPath?: string; dateModifiedMs?: number }>,
  callbacks?: WatchServiceCallbacks,
): { uploaded: UploadedFileRecord[]; failed: Array<{ filePath: string; error: string }> } {
  const uploaded: UploadedFileRecord[] = [];
  const failed: Array<{ filePath: string; error: string }> = [];

  for (const item of items) {
    try {
      uploaded.push(
        processSingleUpload(db, item.filePath, {
          displayName: item.displayName,
          recordedPath: item.recordedPath,
          dateModifiedMs: item.dateModifiedMs,
          callbacks,
        }),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal upload file.';
      const label = item.displayName ?? item.filePath;
      failed.push({ filePath: label, error: message });
      callbacks?.onProgress?.({
        fileName: path.basename(label),
        stage: 'error',
        processedRows: 0,
        totalRows: 0,
        message,
      });
    }
  }

  return { uploaded, failed };
}
