import fs from 'node:fs';
import path from 'node:path';
import { dialog, ipcMain } from 'electron';
import type { SnapshotQueryFilters } from '../../shared/types';
import type { MainAppContext } from '../appContext';
import { compareSnapshots, exportComparisonFile } from '../services/compareService';
import {
  exportSnapshotsFile,
  getFilterOptions,
  getItemHistory,
  listUploadedFiles,
  querySnapshots,
  searchFileDateTags,
} from '../services/snapshotService';
import {
  processBatchUpload,
  processSingleUpload,
  scanWatchFolders,
} from '../services/watchService';

export function registerInventoryIpc(ctx: MainAppContext): void {
  ipcMain.handle('watch:scan', () => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().scanWatchFolder();
    return scanWatchFolders(ctx.currentSettings, ctx.ensureHostDb());
  });

  ipcMain.handle('watch:uploadFile', (_evt, filePath: string) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().uploadHostFile(filePath);
    const record = processSingleUpload(ctx.ensureHostDb(), filePath, {
      callbacks: {
        onProgress: ctx.broadcastProgress,
        onDataChanged: ctx.broadcastDataChanged,
      },
    });
    if (ctx.currentSettings.backup.backupAfterUploadIfDue) {
      ctx.runAutoBackupTick();
    }
    return record;
  });

  ipcMain.handle('watch:uploadBatch', (_evt, filePaths: string[]) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().uploadHostBatch(filePaths);
    const res = processBatchUpload(
      ctx.ensureHostDb(),
      filePaths.map((fp) => ({ filePath: fp })),
      {
        onProgress: ctx.broadcastProgress,
        onDataChanged: ctx.broadcastDataChanged,
      },
    );
    if (res.uploaded.length > 0 && ctx.currentSettings.backup.backupAfterUploadIfDue) {
      ctx.runAutoBackupTick();
    }
    return res;
  });

  ipcMain.handle('watch:pickAndUploadFiles', async () => {
    if (!ctx.mainWindow) return null;
    const picked = await dialog.showOpenDialog(ctx.mainWindow, {
      title: 'Pilih File Snapshot (.xlsx, .xls, .csv, .tsv, .ods)',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Spreadsheet', extensions: ['xlsx', 'xls', 'csv', 'tsv', 'ods'] }],
    });
    if (picked.canceled || picked.filePaths.length === 0) return null;

    if (ctx.isClientMode()) {
      return ctx.ensureRemoteClient().uploadLocalFiles(picked.filePaths);
    }
    const res = processBatchUpload(
      ctx.ensureHostDb(),
      picked.filePaths.map((fp) => ({ filePath: fp })),
      {
        onProgress: ctx.broadcastProgress,
        onDataChanged: ctx.broadcastDataChanged,
      },
    );
    if (res.uploaded.length > 0 && ctx.currentSettings.backup.backupAfterUploadIfDue) {
      ctx.runAutoBackupTick();
    }
    return res;
  });

  ipcMain.handle('files:list', () => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().listUploadedFiles();
    return listUploadedFiles(ctx.ensureHostDb());
  });

  ipcMain.handle('files:searchDateTags', (_evt, query: string) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().searchFileDateTags(query);
    return searchFileDateTags(ctx.ensureHostDb(), query);
  });

  ipcMain.handle('snapshots:query', (_evt, filters: SnapshotQueryFilters) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().querySnapshots(filters);
    return querySnapshots(ctx.ensureHostDb(), filters);
  });

  ipcMain.handle('snapshots:filterOptions', () => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().getFilterOptions();
    return getFilterOptions(ctx.ensureHostDb());
  });

  ipcMain.handle(
    'snapshots:export',
    async (_evt, filters: Omit<SnapshotQueryFilters, 'page' | 'pageSize'>) => {
      if (!ctx.mainWindow) return null;
      const result = await dialog.showSaveDialog(ctx.mainWindow, {
        title: 'Export Hasil Filter Snapshot',
        defaultPath: `snapshot_export_${new Date().toISOString().slice(0, 10)}.xlsx`,
        filters: [
          { name: 'Excel Workbook', extensions: ['xlsx'] },
          { name: 'CSV (Comma Delimited)', extensions: ['csv'] },
        ],
      });
      if (result.canceled || !result.filePath) return null;

      if (ctx.isClientMode()) {
        const format = path.extname(result.filePath).toLowerCase() === '.csv' ? 'csv' : 'xlsx';
        const out = await ctx.ensureRemoteClient().exportSnapshotsBuffer(filters, format);
        fs.writeFileSync(result.filePath, out.buffer);
        return { savedPath: result.filePath, count: out.count };
      }

      return exportSnapshotsFile(ctx.ensureHostDb(), filters, result.filePath);
    },
  );

  ipcMain.handle('history:item', (_evt, codeOrSku: string) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().getItemHistory(codeOrSku);
    return getItemHistory(ctx.ensureHostDb(), codeOrSku);
  });

  ipcMain.handle(
    'compare:files',
    (_evt, fileIdA: number, fileIdB: number, codeOrSkuFilter?: string) => {
      if (ctx.isClientMode()) {
        return ctx.ensureRemoteClient().compareSnapshots(fileIdA, fileIdB, codeOrSkuFilter);
      }
      return compareSnapshots(ctx.ensureHostDb(), fileIdA, fileIdB, codeOrSkuFilter);
    },
  );

  ipcMain.handle(
    'compare:export',
    async (_evt, fileIdA: number, fileIdB: number, codeOrSkuFilter?: string) => {
      if (!ctx.mainWindow) return null;
      const result = await dialog.showSaveDialog(ctx.mainWindow, {
        title: 'Export Hasil Perbandingan Snapshot',
        defaultPath: `perbandingan_snapshot_${new Date().toISOString().slice(0, 10)}.xlsx`,
        filters: [
          { name: 'Excel Workbook', extensions: ['xlsx'] },
          { name: 'CSV (Comma Delimited)', extensions: ['csv'] },
        ],
      });
      if (result.canceled || !result.filePath) return null;

      if (ctx.isClientMode()) {
        const format = path.extname(result.filePath).toLowerCase() === '.csv' ? 'csv' : 'xlsx';
        const out = await ctx.ensureRemoteClient().exportComparisonBuffer(
          fileIdA,
          fileIdB,
          codeOrSkuFilter,
          format,
        );
        fs.writeFileSync(result.filePath, out.buffer);
        return { savedPath: result.filePath, count: out.count };
      }

      return exportComparisonFile(
        ctx.ensureHostDb(),
        fileIdA,
        fileIdB,
        result.filePath,
        codeOrSkuFilter,
      );
    },
  );
}
