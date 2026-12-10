import fs from 'node:fs';
import path from 'node:path';
import type { WatchFileStatus, WatchFolderFile } from '../shared/types';
import type { SnapshotDatabase } from './database';
import { parseFileNameMeta, SUPPORTED_EXTENSIONS } from './parser';

export function scanWatchFolder(watchFolders: string[] | string, db: SnapshotDatabase): WatchFolderFile[] {
  const folders = Array.isArray(watchFolders) ? watchFolders : [watchFolders];
  const validFolders = Array.from(new Set(folders.map((f) => f.trim()).filter((f) => f && fs.existsSync(f))));
  if (validFolders.length === 0) {
    return [];
  }

  const uploadedFiles = db.getUploadedFiles();
  const byName = new Map(uploadedFiles.map((f) => [f.file_name, f]));

  const result: WatchFolderFile[] = [];

  for (const folder of validFolders) {
    const entries = fs.readdirSync(folder, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (entry.name.startsWith('~$')) continue;

      const ext = path.extname(entry.name).toLowerCase();
      if (!SUPPORTED_EXTENSIONS.has(ext)) continue;

      const fullPath = path.join(folder, entry.name);
      const stat = fs.statSync(fullPath);
      const dateModified = Math.floor(stat.mtimeMs);
      const meta = parseFileNameMeta(entry.name);
      const existing = byName.get(entry.name);

      let status: WatchFileStatus = 'new';
      if (existing) {
        if (dateModified === existing.date_modified) {
          status = 'locked';
        } else if (dateModified > existing.date_modified) {
          status = 'reupload_recommended';
        } else {
          status = 'locked';
        }
      }

      result.push({
        file_name: entry.name,
        file_path: fullPath,
        file_ext: ext,
        file_type_prefix: meta.file_type_prefix,
        file_date_tag: meta.file_date_tag,
        date_modified: dateModified,
        size_bytes: stat.size,
        status,
        existing,
      });
    }
  }

  const statusOrder: Record<WatchFileStatus, number> = {
    new: 0,
    reupload_recommended: 1,
    locked: 2,
  };

  result.sort((a, b) => {
    const orderDiff = statusOrder[a.status] - statusOrder[b.status];
    if (orderDiff !== 0) return orderDiff;
    return b.date_modified - a.date_modified;
  });

  return result;
}
