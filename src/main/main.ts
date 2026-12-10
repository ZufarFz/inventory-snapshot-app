import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, shell, Tray } from 'electron';
import type {
  AppSettings,
  SnapshotQueryFilters,
  UpdateStatusEvent,
  UploadedFileRecord,
  UploadProgressEvent,
} from '../shared/types';
import { isAutoBackupDue, listBackupFiles, runManualBackup } from './backup';
import { SnapshotDatabase } from './database';
import { exportComparisonToFile, exportSnapshotsToFile } from './exporter';
import { parseFileNameMeta, parseGenreFile, parseInventoryFile } from './parser';
import { resolveAppPaths } from './paths';
import { loadSettings, saveSettings } from './settings';
import { setupAutoUpdater } from './updater';
import { scanWatchFolder } from './watchFolder';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let db: SnapshotDatabase;
let settingsPath: string;
let currentSettings: AppSettings;
let autoBackupTimer: NodeJS.Timeout | null = null;
let lastUpdateStatus: UpdateStatusEvent = { status: 'idle' };
let logsSession: { authenticated: boolean; username: string | null } = {
  authenticated: false,
  username: null,
};

function sendProgress(event: UploadProgressEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('watch:progress', event);
  }
}

function tryAutoBackupIfDue(): void {
  if (!isAutoBackupDue(currentSettings)) return;
  try {
    const result = runManualBackup(db, currentSettings);
    currentSettings = saveSettings(settingsPath, result.updatedSettings);
  } catch (err) {
    currentSettings = saveSettings(settingsPath, {
      ...currentSettings,
      backup: {
        ...currentSettings.backup,
        lastBackupAt: new Date().toISOString(),
        lastBackupStatus: 'error',
        lastBackupMessage: err instanceof Error ? err.message : 'Auto-backup gagal.',
      },
    });
  }
}

function processSingleUpload(filePath: string): UploadedFileRecord {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File tidak ditemukan: ${filePath}`);
  }

  const fileName = path.basename(filePath);
  const fileExt = path.extname(fileName).toLowerCase();
  const stat = fs.statSync(filePath);
  const dateModified = Math.floor(stat.mtimeMs);
  const meta = parseFileNameMeta(fileName);

  sendProgress({
    fileName,
    stage: 'reading',
    processedRows: 0,
    totalRows: 0,
    message: `Membaca ${fileName}...`,
  });

  const rows = parseInventoryFile(filePath);

  sendProgress({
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
      file_path: filePath,
      file_ext: fileExt,
      date_modified: dateModified,
    },
    rows,
    (processed, total) => {
      sendProgress({
        fileName,
        stage: 'inserting',
        processedRows: processed,
        totalRows: total,
      });
    },
  );

  sendProgress({
    fileName,
    stage: 'done',
    processedRows: rows.length,
    totalRows: rows.length,
    message: `Selesai: ${fileName} (${rows.length.toLocaleString('id-ID')} baris)`,
  });

  return record;
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    title: 'Inventory Report',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  Menu.setApplicationMenu(null);

  if (!app.isPackaged && process.env.VITE_DEV_SERVER_URL !== 'false') {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }

  mainWindow.on('close', (e) => {
    if (!isQuitting && currentSettings?.backup.autoBackupEnabled && currentSettings?.backup.runInBackground) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setupTray(): void {
  if (tray) return;
  // 16x16 solid blue PNG data URL for system tray icon
  const iconDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAH0lEQVQ4T2NkYPj/n4EBCxg1gBQw6gYqGHUDFQw1AwC2vQIRsX9V2QAAAABJRU5ErkJggg==';
  const icon = nativeImage.createFromDataURL(iconDataUrl);
  tray = new Tray(icon);
  tray.setToolTip('Inventory Report (Background Auto-Backup)');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Buka Inventory Report',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        } else {
          createWindow();
        }
      },
    },
    {
      label: 'Backup Sekarang',
      click: () => {
        try {
          if (currentSettings.backup.backupFolder) {
            const result = runManualBackup(db, currentSettings);
            currentSettings = saveSettings(settingsPath, result.updatedSettings);
          }
        } catch {
          // Ignore tray manual backup error if folder missing
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Keluar Sepenuhnya',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    } else {
      createWindow();
    }
  });
}

app.whenReady().then(() => {
  const paths = resolveAppPaths({
    isPackaged: app.isPackaged,
    exePath: app.getPath('exe'),
    cwd: process.cwd(),
  });

  settingsPath = paths.settingsPath;
  currentSettings = loadSettings(settingsPath);
  db = new SnapshotDatabase(paths.dbPath, paths.dataDir);

  const updater = setupAutoUpdater(
    () => mainWindow,
    (status) => {
      lastUpdateStatus = status;
    },
  );

  // IPC: Watch Folder & Upload
  ipcMain.handle('watch:scan', () => {
    return scanWatchFolder(currentSettings.watchFolders, db);
  });

  ipcMain.handle('watch:uploadFile', (_evt, filePath: string) => {
    const record = processSingleUpload(filePath);
    if (currentSettings.backup.backupAfterUploadIfDue) {
      tryAutoBackupIfDue();
    }
    return record;
  });

  ipcMain.handle('watch:uploadBatch', (_evt, filePaths: string[]) => {
    const uploaded: UploadedFileRecord[] = [];
    const failed: Array<{ filePath: string; error: string }> = [];

    for (const fp of filePaths) {
      try {
        uploaded.push(processSingleUpload(fp));
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal upload file.';
        failed.push({ filePath: fp, error: message });
        sendProgress({
          fileName: path.basename(fp),
          stage: 'error',
          processedRows: 0,
          totalRows: 0,
          message,
        });
      }
    }

    if (uploaded.length > 0 && currentSettings.backup.backupAfterUploadIfDue) {
      tryAutoBackupIfDue();
    }

    return { uploaded, failed };
  });

  // IPC: Files & Snapshots
  ipcMain.handle('files:list', () => db.getUploadedFiles());
  ipcMain.handle('files:searchDateTags', (_evt, query: string) => db.searchFileDateTags(query));
  ipcMain.handle('snapshots:query', (_evt, filters: SnapshotQueryFilters) => db.querySnapshots(filters));
  ipcMain.handle('snapshots:filterOptions', () => db.getFilterOptions());

  ipcMain.handle(
    'snapshots:export',
    async (_evt, filters: Omit<SnapshotQueryFilters, 'page' | 'pageSize'>) => {
      if (!mainWindow) return null;
      const result = await dialog.showSaveDialog(mainWindow, {
        title: 'Export Hasil Filter Snapshot',
        defaultPath: `snapshot_export_${new Date().toISOString().slice(0, 10)}.xlsx`,
        filters: [
          { name: 'Excel Workbook', extensions: ['xlsx'] },
          { name: 'CSV (Comma Delimited)', extensions: ['csv'] },
        ],
      });
      if (result.canceled || !result.filePath) return null;

      const rows = db.exportFilteredSnapshots(filters);
      exportSnapshotsToFile(rows, result.filePath);
      return { savedPath: result.filePath, count: rows.length };
    },
  );

  // IPC: History & Comparison
  ipcMain.handle('history:item', (_evt, codeOrSku: string) => db.getItemHistory(codeOrSku));
  ipcMain.handle(
    'compare:files',
    (_evt, fileIdA: number, fileIdB: number, codeOrSkuFilter?: string) =>
      db.compareSnapshots(fileIdA, fileIdB, codeOrSkuFilter),
  );
  ipcMain.handle(
    'compare:export',
    async (_evt, fileIdA: number, fileIdB: number, codeOrSkuFilter?: string) => {
      if (!mainWindow) return null;
      const comparison = db.compareSnapshots(fileIdA, fileIdB, codeOrSkuFilter);
      const result = await dialog.showSaveDialog(mainWindow, {
        title: 'Export Hasil Perbandingan Snapshot',
        defaultPath: `perbandingan_${comparison.fileA.file_name}_vs_${comparison.fileB.file_name}.xlsx`,
        filters: [
          { name: 'Excel Workbook', extensions: ['xlsx'] },
          { name: 'CSV (Comma Delimited)', extensions: ['csv'] },
        ],
      });
      if (result.canceled || !result.filePath) return null;

      exportComparisonToFile(comparison.rows, result.filePath);
      return { savedPath: result.filePath, count: comparison.rows.length };
    },
  );

  // IPC: Settings & Database
  ipcMain.handle('settings:get', () => currentSettings);
  ipcMain.handle('settings:save', (_evt, next: AppSettings) => {
    currentSettings = saveSettings(settingsPath, next);
    if (app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: Boolean(currentSettings.backup.openAtLogin) });
    }
    return currentSettings;
  });
  ipcMain.handle('settings:pickFolder', async (_evt, title?: string) => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: title ?? 'Pilih Folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('db:info', () => db.getDatabaseInfo());
  ipcMain.handle('db:openFolder', async () => {
    await shell.openPath(paths.dataDir);
  });

  // IPC: Backup
  ipcMain.handle('backup:runNow', () => {
    const result = runManualBackup(db, currentSettings);
    currentSettings = saveSettings(settingsPath, result.updatedSettings);
    return { backupFile: result.backupFile, settings: currentSettings };
  });
  ipcMain.handle('backup:list', () => listBackupFiles(currentSettings.backup.backupFolder));

  // IPC: Pendataan Genre
  ipcMain.handle('genre:previewImport', async () => {
    if (!mainWindow) return null;
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Pilih File Excel Pendataan Genre',
      properties: ['openFile'],
      filters: [
        { name: 'Spreadsheet', extensions: ['xlsx', 'xls', 'csv', 'tsv', 'ods'] },
      ],
    });
    if (picked.canceled || picked.filePaths.length === 0) return null;

    const filePath = picked.filePaths[0];
    const items = parseGenreFile(filePath);
    if (items.length === 0) {
      throw new Error('Tidak ditemukan data genre yang valid pada file tersebut.');
    }

    return db.previewGenreImport(path.basename(filePath), filePath, items);
  });

  ipcMain.handle('genre:confirmImport', (_evt, filePath: string) => {
    if (!fs.existsSync(filePath)) {
      throw new Error('File Excel genre tidak ditemukan.');
    }
    const items = parseGenreFile(filePath);
    if (items.length === 0) {
      throw new Error('Tidak ditemukan data genre yang valid pada file tersebut.');
    }
    const summary = db.replaceGenreMappings(items);
    return {
      fileName: path.basename(filePath),
      totalGenres: summary.totalGenres,
      totalGroups: summary.totalGroups,
      updatedAt: summary.updatedAt,
    };
  });

  ipcMain.handle(
    'genre:query',
    (_evt, search?: string, kelompok?: string, page?: number, pageSize?: number) =>
      db.queryGenreMappings(search, kelompok, page, pageSize),
  );

  // IPC: Laporan
  ipcMain.handle('report:genre', (_evt, filter) => db.getGenreReport(filter));

  // IPC: Secret Change Logs (session-protected in main process)
  ipcMain.handle('logs:authStatus', () => ({
    isConfigured: db.hasAdminAuth(),
    isAuthenticated: logsSession.authenticated,
    username: logsSession.username,
  }));

  ipcMain.handle('logs:setupAuth', (_evt, username: string, password: string) => {
    db.setupAdminAuth(username, password);
    logsSession = { authenticated: true, username: username.trim() };
    return {
      isConfigured: true,
      isAuthenticated: true,
      username: logsSession.username,
    };
  });

  ipcMain.handle('logs:login', (_evt, username: string, password: string) => {
    const ok = db.verifyAdminAuth(username, password);
    if (!ok) {
      logsSession = { authenticated: false, username: null };
      throw new Error('Username atau password salah.');
    }
    logsSession = { authenticated: true, username: username.trim() };
    return {
      isConfigured: true,
      isAuthenticated: true,
      username: logsSession.username,
    };
  });

  ipcMain.handle('logs:logout', () => {
    logsSession = { authenticated: false, username: null };
    return {
      isConfigured: db.hasAdminAuth(),
      isAuthenticated: false,
      username: null,
    };
  });

  ipcMain.handle(
    'logs:changePassword',
    (_evt, currentPassword: string, newUsername: string, newPassword: string) => {
      if (!logsSession.authenticated) {
        throw new Error('Akses ditolak.');
      }
      const ok = db.changeAdminPassword(currentPassword, newUsername, newPassword);
      if (!ok) {
        throw new Error('Password saat ini salah.');
      }
      logsSession = { authenticated: true, username: newUsername.trim() };
      return {
        isConfigured: true,
        isAuthenticated: true,
        username: logsSession.username,
      };
    },
  );

  ipcMain.handle(
    'logs:query',
    (_evt, search?: string, actionType?: string, page?: number, pageSize?: number) => {
      if (!logsSession.authenticated) {
        throw new Error('Akses ditolak: silakan login terlebih dahulu.');
      }
      return db.queryChangeLogs(search, actionType, page, pageSize);
    },
  );

  // IPC: Auto-Update
  ipcMain.handle('update:check', async () => {
    await updater.checkForUpdates();
    if (lastUpdateStatus.status !== 'idle' && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update:status', lastUpdateStatus);
    }
  });
  ipcMain.handle('update:quitAndInstall', () => updater.quitAndInstall());
  ipcMain.handle('app:version', () => app.getVersion());

  createWindow();
  setupTray();

  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: Boolean(currentSettings.backup.openAtLogin) });
  }

  // Check auto-backup on startup and every 1 minute to match scheduleTime (HH:mm)
  tryAutoBackupIfDue();
  autoBackupTimer = setInterval(() => {
    tryAutoBackupIfDue();
  }, 60 * 1000);

  // Check for updates automatically on startup when packaged
  if (app.isPackaged) {
    void updater.checkForUpdates();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (
    !isQuitting &&
    currentSettings?.backup.autoBackupEnabled &&
    currentSettings?.backup.runInBackground
  ) {
    return;
  }
  if (autoBackupTimer) {
    clearInterval(autoBackupTimer);
    autoBackupTimer = null;
  }
  if (tray) {
    tray.destroy();
    tray = null;
  }
  if (db) {
    db.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
