import fs from 'node:fs';
import path from 'node:path';
import { dialog, ipcMain } from 'electron';
import type { MainAppContext } from '../appContext';
import {
  closeStockTakeSession,
  compareStockTakeSession,
  exportStockTakeFile,
  getActiveStockTakeSession,
  listStockTakeScans,
  listStockTakeSessions,
  removeStockTakeScan,
  reopenStockTakeSession,
  scanStockTakeBarcode,
  startStockTakeSession,
} from '../services/stockTakeService';

export function registerStockTakeIpc(ctx: MainAppContext): void {
  ipcMain.handle('stocktake:active', () => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().getActiveStockTake();
    return getActiveStockTakeSession(ctx.ensureHostDb());
  });

  ipcMain.handle('stocktake:list', () => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().listStockTakes();
    ctx.requireHostAdmin();
    return listStockTakeSessions(ctx.ensureHostDb());
  });

  ipcMain.handle('stocktake:create', (_evt, uploadedFileId: number, title?: string) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().createStockTake(uploadedFileId, title);
    const actor = ctx.requireHostAdmin();
    return startStockTakeSession(
      ctx.ensureHostDb(),
      uploadedFileId,
      title,
      { userId: actor.id, username: actor.username, clientIp: '127.0.0.1' },
      ctx.broadcastDataChanged,
    );
  });

  ipcMain.handle('stocktake:close', (_evt, stockTakeId: number) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().closeStockTake(stockTakeId);
    const actor = ctx.requireHostAdmin();
    return closeStockTakeSession(
      ctx.ensureHostDb(),
      stockTakeId,
      { userId: actor.id, username: actor.username, clientIp: '127.0.0.1' },
      ctx.broadcastDataChanged,
    );
  });

  ipcMain.handle('stocktake:reopen', (_evt, stockTakeId: number) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().reopenStockTake(stockTakeId);
    const actor = ctx.requireHostAdmin();
    return reopenStockTakeSession(
      ctx.ensureHostDb(),
      stockTakeId,
      { userId: actor.id, username: actor.username, clientIp: '127.0.0.1' },
      ctx.broadcastDataChanged,
    );
  });

  ipcMain.handle('stocktake:scan', (_evt, stockTakeId: number, barcode: string) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().scanStockTakeBarcode(stockTakeId, barcode);
    const actor = ctx.getHostAuthUser();
    if (!actor) throw new Error('Autentikasi diperlukan.');
    return scanStockTakeBarcode(
      ctx.ensureHostDb(),
      stockTakeId,
      barcode,
      { userId: actor.id, username: actor.username, clientIp: '127.0.0.1' },
      ctx.broadcastDataChanged,
    );
  });

  ipcMain.handle('stocktake:scans', (_evt, stockTakeId: number, limit?: number) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().listStockTakeScans(stockTakeId, limit);
    return listStockTakeScans(ctx.ensureHostDb(), stockTakeId, limit);
  });

  ipcMain.handle('stocktake:deleteScan', (_evt, scanId: number) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().deleteStockTakeScan(scanId);
    const actor = ctx.getHostAuthUser();
    if (!actor) throw new Error('Autentikasi diperlukan.');
    return removeStockTakeScan(
      ctx.ensureHostDb(),
      scanId,
      { userId: actor.id, username: actor.username, clientIp: '127.0.0.1' },
      ctx.broadcastDataChanged,
    );
  });

  ipcMain.handle(
    'stocktake:compare',
    (
      _evt,
      stockTakeId: number,
      options?: {
        statusFilter?: 'all' | 'matched' | 'missing' | 'mine';
        search?: string;
        page?: number;
        pageSize?: number;
      },
    ) => {
      if (ctx.isClientMode()) {
        return ctx.ensureRemoteClient().compareStockTake(stockTakeId, options);
      }
      const actor = ctx.getHostAuthUser();
      return compareStockTakeSession(ctx.ensureHostDb(), stockTakeId, {
        ...options,
        scannedBy: actor?.username ?? null,
      });
    },
  );

  ipcMain.handle(
    'stocktake:export',
    async (
      _evt,
      stockTakeId: number,
      statusFilter: 'all' | 'matched' | 'missing' | 'mine' = 'all',
      search?: string,
    ) => {
      if (!ctx.mainWindow) return null;
      const result = await dialog.showSaveDialog(ctx.mainWindow, {
        title: 'Export Hasil Compare Stock Take',
        defaultPath: `stock_take_${stockTakeId}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        filters: [
          { name: 'Excel Workbook', extensions: ['xlsx'] },
          { name: 'CSV (Comma Delimited)', extensions: ['csv'] },
        ],
      });
      if (result.canceled || !result.filePath) return null;

      if (ctx.isClientMode()) {
        const format = path.extname(result.filePath).toLowerCase() === '.csv' ? 'csv' : 'xlsx';
        const out = await ctx.ensureRemoteClient().exportStockTakeBuffer(
          stockTakeId,
          statusFilter,
          search,
          format,
        );
        fs.writeFileSync(result.filePath, out.buffer);
        return { savedPath: result.filePath, count: out.count };
      }

      const actor = ctx.getHostAuthUser();
      return exportStockTakeFile(
        ctx.ensureHostDb(),
        stockTakeId,
        result.filePath,
        statusFilter,
        search,
        actor?.username ?? null,
      );
    },
  );
}
