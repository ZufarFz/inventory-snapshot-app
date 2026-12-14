import { app, dialog, ipcMain, shell } from 'electron';
import type { AppSettings } from '../../shared/types';
import type { MainAppContext } from '../appContext';
import { executeManualBackup, listBackups } from '../services/backupService';
import {
  confirmGenreImportFromFile,
  previewGenreImportFromFile,
  queryGenreMappings,
} from '../services/genreService';
import {
  changeLogsPassword,
  getLogsAuthStatus,
  loginLogs,
  queryChangeLogs,
  setupLogsAuth,
} from '../services/logsService';
import { getGenreReport } from '../services/reportService';
import { getDatabaseInfo, updateSettings } from '../services/settingsService';
import { saveSettings } from '../settings';

export function registerSystemAndGenreIpc(
  ctx: MainAppContext,
  updater: { checkForUpdates: () => Promise<void>; quitAndInstall: () => void },
): void {
  ipcMain.handle('settings:get', async () => {
    if (ctx.isClientMode()) {
      try {
        const remote = await ctx.ensureRemoteClient().getRemoteSettings();
        return {
          ...remote,
          server: {
            ...remote.server,
            mode: 'client',
            hostUrl: ctx.currentSettings.server.hostUrl,
          },
        };
      } catch {
        return ctx.currentSettings;
      }
    }
    return ctx.currentSettings;
  });

  ipcMain.handle('settings:save', async (_evt, next: AppSettings) => {
    if (ctx.isClientMode()) {
      const savedLocal = saveSettings(ctx.appPaths.settingsPath, {
        ...ctx.currentSettings,
        server: {
          ...ctx.currentSettings.server,
          mode: next.server?.mode ?? 'client',
          hostUrl: next.server?.hostUrl ?? ctx.currentSettings.server.hostUrl,
        },
      });
      ctx.currentSettings = savedLocal;
      return savedLocal;
    }

    ctx.requireHostAdmin();
    const prevPort = ctx.currentSettings.server.port;
    const prevLan = ctx.currentSettings.server.lanEnabled;
    ctx.currentSettings = updateSettings(
      ctx.appPaths.settingsPath,
      next,
      ctx.broadcastDataChanged,
    );
    if (app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: Boolean(ctx.currentSettings.backup.openAtLogin) });
    }
    if (
      prevPort !== ctx.currentSettings.server.port ||
      prevLan !== ctx.currentSettings.server.lanEnabled
    ) {
      await ctx.syncLanServerState();
    }
    return ctx.currentSettings;
  });

  ipcMain.handle('settings:pickFolder', async (_evt, title?: string) => {
    if (!ctx.mainWindow || ctx.isClientMode()) return null;
    ctx.requireHostAdmin();
    const result = await dialog.showOpenDialog(ctx.mainWindow, {
      title: title ?? 'Pilih Folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('db:info', async () => {
    if (ctx.isClientMode()) {
      const info = await ctx.ensureRemoteClient().getInfo();
      return info.dbInfo;
    }
    return getDatabaseInfo(ctx.ensureHostDb());
  });

  ipcMain.handle('db:openFolder', async () => {
    if (!ctx.isClientMode()) {
      ctx.requireHostAdmin();
      await shell.openPath(ctx.appPaths.dataDir);
    }
  });

  ipcMain.handle('backup:runNow', () => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().runManualBackup();
    ctx.requireHostAdmin();
    const res = executeManualBackup(
      ctx.ensureHostDb(),
      ctx.appPaths.settingsPath,
      ctx.currentSettings,
      ctx.broadcastDataChanged,
    );
    ctx.currentSettings = res.settings;
    return res;
  });

  ipcMain.handle('backup:list', () => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().listBackups();
    ctx.requireHostAdmin();
    return listBackups(ctx.currentSettings.backup.backupFolder);
  });

  ipcMain.handle('genre:previewImport', async () => {
    if (!ctx.mainWindow) return null;
    if (!ctx.isClientMode()) {
      ctx.requireHostAdmin();
    }
    const picked = await dialog.showOpenDialog(ctx.mainWindow, {
      title: 'Pilih File Excel Pendataan Genre',
      properties: ['openFile'],
      filters: [{ name: 'Spreadsheet', extensions: ['xlsx', 'xls', 'csv', 'tsv', 'ods'] }],
    });
    if (picked.canceled || picked.filePaths.length === 0) return null;

    const filePath = picked.filePaths[0];
    if (ctx.isClientMode()) {
      return ctx.ensureRemoteClient().previewGenreFromLocalFile(filePath);
    }
    return previewGenreImportFromFile(ctx.ensureHostDb(), filePath);
  });

  ipcMain.handle('genre:confirmImport', (_evt, filePath: string, fileName?: string) => {
    if (ctx.isClientMode()) {
      return ctx.ensureRemoteClient().confirmGenreImport(filePath, fileName);
    }
    ctx.requireHostAdmin();
    return confirmGenreImportFromFile(
      ctx.ensureHostDb(),
      filePath,
      fileName,
      ctx.broadcastDataChanged,
    );
  });

  ipcMain.handle(
    'genre:query',
    (_evt, search?: string, kelompok?: string, page?: number, pageSize?: number) => {
      if (ctx.isClientMode()) {
        return ctx.ensureRemoteClient().queryGenreMappings(search, kelompok, page, pageSize);
      }
      return queryGenreMappings(ctx.ensureHostDb(), search, kelompok, page, pageSize);
    },
  );

  ipcMain.handle('report:genre', (_evt, filter) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().getGenreReport(filter);
    return getGenreReport(ctx.ensureHostDb(), filter);
  });

  ipcMain.handle('logs:authStatus', () => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().getLogsAuthStatus();
    const user = ctx.getHostAuthUser();
    return getLogsAuthStatus(ctx.ensureHostDb(), {
      authenticated: Boolean(user && user.role === 'admin'),
      username: user?.username ?? null,
    });
  });

  ipcMain.handle('logs:setupAuth', async (_evt, username: string, password: string) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().setupLogsAuth(username, password);
    ctx.requireHostAdmin();
    return setupLogsAuth(ctx.ensureHostDb(), username, password);
  });

  ipcMain.handle('logs:login', async (_evt, username: string, password: string) => {
    if (ctx.isClientMode()) return ctx.ensureRemoteClient().loginLogs(username, password);
    return loginLogs(ctx.ensureHostDb(), username, password);
  });

  ipcMain.handle('logs:logout', () => {
    if (ctx.isClientMode()) {
      return ctx.ensureRemoteClient().getLogsAuthStatus();
    }
    const user = ctx.getHostAuthUser();
    return getLogsAuthStatus(ctx.ensureHostDb(), {
      authenticated: Boolean(user && user.role === 'admin'),
      username: user?.username ?? null,
    });
  });

  ipcMain.handle(
    'logs:changePassword',
    (_evt, currentPassword: string, newUsername: string, newPassword: string) => {
      if (ctx.isClientMode()) {
        return ctx.ensureRemoteClient().changeLogsPassword(
          currentPassword,
          newUsername,
          newPassword,
        );
      }
      ctx.requireHostAdmin();
      return changeLogsPassword(
        ctx.ensureHostDb(),
        true,
        currentPassword,
        newUsername,
        newPassword,
      );
    },
  );

  ipcMain.handle(
    'logs:query',
    (_evt, search?: string, actionType?: string, page?: number, pageSize?: number) => {
      if (ctx.isClientMode()) {
        return ctx.ensureRemoteClient().queryChangeLogs(search, actionType, page, pageSize);
      }
      ctx.requireHostAdmin();
      return queryChangeLogs(ctx.ensureHostDb(), true, search, actionType, page, pageSize);
    },
  );

  ipcMain.handle('update:check', async () => {
    if (ctx.isClientMode()) return;
    await updater.checkForUpdates();
    if (
      ctx.lastUpdateStatus.status !== 'idle' &&
      ctx.mainWindow &&
      !ctx.mainWindow.isDestroyed()
    ) {
      ctx.mainWindow.webContents.send('update:status', ctx.lastUpdateStatus);
    }
  });

  ipcMain.handle('update:quitAndInstall', () => {
    if (!ctx.isClientMode()) updater.quitAndInstall();
  });

  ipcMain.handle('app:version', () => app.getVersion());
}
