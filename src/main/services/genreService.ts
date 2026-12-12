import fs from 'node:fs';
import path from 'node:path';
import type {
  DataChangedScope,
  GenreImportPreview,
  GenreImportResult,
  GenreQueryResult,
} from '../../shared/types';
import type { SnapshotDatabase } from '../database';
import { parseGenreFile } from '../parser';

export function previewGenreImportFromFile(
  db: SnapshotDatabase,
  filePath: string,
  displayName?: string,
): GenreImportPreview {
  if (!fs.existsSync(filePath)) {
    throw new Error('File Excel genre tidak ditemukan.');
  }
  const items = parseGenreFile(filePath);
  if (items.length === 0) {
    throw new Error('Tidak ditemukan data genre yang valid pada file tersebut.');
  }
  const fileName = displayName ? path.basename(displayName) : path.basename(filePath);
  return db.previewGenreImport(fileName, filePath, items);
}

export function confirmGenreImportFromFile(
  db: SnapshotDatabase,
  filePath: string,
  displayName?: string,
  onDataChanged?: (scope: DataChangedScope) => void,
): GenreImportResult {
  if (!fs.existsSync(filePath)) {
    throw new Error('File Excel genre tidak ditemukan.');
  }
  const items = parseGenreFile(filePath);
  if (items.length === 0) {
    throw new Error('Tidak ditemukan data genre yang valid pada file tersebut.');
  }
  const summary = db.replaceGenreMappings(items);
  onDataChanged?.('genre');
  onDataChanged?.('report');
  return {
    fileName: displayName ? path.basename(displayName) : path.basename(filePath),
    totalGenres: summary.totalGenres,
    totalGroups: summary.totalGroups,
    updatedAt: summary.updatedAt,
  };
}

export function queryGenreMappings(
  db: SnapshotDatabase,
  search?: string,
  kelompok?: string,
  page?: number,
  pageSize?: number,
): GenreQueryResult {
  return db.queryGenreMappings(search, kelompok, page, pageSize);
}
