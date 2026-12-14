import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, shell, Tray } from 'electron';
import type {
  AppMode,
  AppSettings,
  DataChangedEvent,
  DataChangedScope,
  RuntimeContextInfo,
  ServerLanStatus,
  SnapshotQueryFilters,
  UpdateStatusEvent,
  UploadProgressEvent,
  UserRole,
} from '../shared/types';
import { normalizeHostUrl } from '../shared/url';
import { RemoteHostClient } from './clientProxy';
import { SnapshotDatabase } from './database';
import { resolveAppPaths, type AppPaths } from './paths';
import { scanLanHosts } from './server/discovery';
import { LanHttpServer } from './server/httpServer';
import {
  applyInstallerAdminBootstrap,
  createUserAccount,
  deleteUserAccount,
  discardInstallerAdminBootstrap,
  getAuthSessionStatus,
  listUsers,
  loginWithCredentials,
  logoutByToken,
  queryAuditTrail,
  resetUserPassword,
  setupInitialAdminAndLogin,
} from './services/authService';
import { executeManualBackup, listBackups, tryAutoBackupIfDue } from './services/backupService';
import { compareSnapshots, exportComparisonFile } from './services/compareService';
import {
  confirmGenreImportFromFile,
  previewGenreImportFromFile,
  queryGenreMappings,
} from './services/genreService';
import {
  changeLogsPassword,
  getLogsAuthStatus,
  loginLogs,
  queryChangeLogs,
  setupLogsAuth,
} from './services/logsService';
import { getGenreReport } from './services/reportService';
import { getDatabaseInfo, updateSettings } from './services/settingsService';
import {
  exportSnapshotsFile,
  getFilterOptions,
  getItemHistory,
  listUploadedFiles,
  querySnapshots,
  searchFileDateTags,
} from './services/snapshotService';
import {
  processBatchUpload,
  processSingleUpload,
  scanWatchFolders,
} from './services/watchService';
import { loadSettings, saveSettings } from './settings';
import { setupAutoUpdater } from './updater';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let db: SnapshotDatabase | null = null;
let lanServer: LanHttpServer | null = null;
let remoteClient: RemoteHostClient | null = null;
let appPaths: AppPaths;
let currentSettings: AppSettings;
let autoBackupTimer: NodeJS.Timeout | null = null;
let lastUpdateStatus: UpdateStatusEvent = { status: 'idle' };

function isClientMode(): boolean {
  return currentSettings?.server.mode === 'client';
}

function getHostAuthUser(): { id: number; username: string; role: UserRole } | null {
  const status = getAuthSessionStatus(ensureHostDb(), currentSettings.server.authToken);
  return status.authenticated ? status.user : null;
}

function requireHostAdmin(): { id: number; username: string; role: UserRole } {
  const user = getHostAuthUser();
  if (!user || user.role !== 'admin') {
    throw new Error('Akses ditolak: fitur ini hanya untuk akun role admin.');
  }
  return user;
}

function sendProgressToRenderer(event: UploadProgressEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('watch:progress', event);
  }
}

function broadcastProgress(event: UploadProgressEvent): void {
  sendProgressToRenderer(event);
  lanServer?.broadcastProgress(event);
}

function sendDataChangedToRenderer(event: DataChangedEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('data:changed', event);
  }
}

function broadcastDataChanged(scope: DataChangedScope): void {
  sendDataChangedToRenderer({
    type: 'data:changed',
    scope,
    timestamp: new Date().toISOString(),
  });
  lanServer?.broadcastDataChanged(scope);
}

function ensureHostDb(): SnapshotDatabase {
  if (!db) {
    db = new SnapshotDatabase(appPaths.dbPath, appPaths.dataDir);
  }
  return db;
}

async function syncLanServerState(): Promise<ServerLanStatus> {
  if (isClientMode()) {
    if (lanServer) {
      await lanServer.stop();
    }
    return {
      running: false,
      lanEnabled: false,
      port: currentSettings.server.port,
      bindAddress: currentSettings.server.bindAddress,
      urls: [],
      ips: [],
      connectedClients: 0,
    };
  }

  const hostDb = ensureHostDb();
  if (!lanServer) {
    lanServer = new LanHttpServer({
      db: hostDb,
      settingsPath: appPaths.settingsPath,
      distDir: path.join(__dirname, '..', '..', 'dist'),
      getSettings: () => currentSettings,
      onSettingsUpdated: (next) => {
        currentSettings = next;
        if (app.isPackaged) {
          app.setLoginItemSettings({ openAtLogin: Boolean(currentSettings.backup.openAtLogin) });
        }
        void syncLanServerState();
      },
      getAppVersion: () => app.getVersion(),
    });
  }

  if (currentSettings.server.lanEnabled) {
    return lanServer.start();
  }
  return lanServer.stop();
}

function ensureRemoteClient(): RemoteHostClient {
  if (!remoteClient) {
    remoteClient = new RemoteHostClient(sendProgressToRenderer, sendDataChangedToRenderer);
  }
  remoteClient.configure(currentSettings.server.hostUrl, currentSettings.server.authToken);
  return remoteClient;
}

function runAutoBackupTick(): void {
  if (isClientMode() || !db) return;
  currentSettings = tryAutoBackupIfDue(
    db,
    appPaths.settingsPath,
    currentSettings,
    broadcastDataChanged,
  );
}

function getRuntimeContext(): RuntimeContextInfo {
  const mode = currentSettings.server.mode;
  const needsModeSelection = app.isPackaged && mode === null;
  return {
    runtime: mode === 'client' ? 'electron-client' : 'electron-host',
    mode,
    needsModeSelection,
    hostUrl: currentSettings.server.hostUrl,
    isPackaged: app.isPackaged,
  };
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
    if (
      !isQuitting &&
      !isClientMode() &&
      currentSettings?.backup.autoBackupEnabled &&
      currentSettings?.backup.runInBackground
    ) {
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
  const iconDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAH0lEQVQ4T2NkYPj/n4EBCxg1gBQw6gYqGHUDFQw1AwC2vQIRsX9V2QAAAABJRU5ErkJggg==';
  const icon = nativeImage.createFromDataURL(iconDataUrl);
  tray = new Tray(icon);
  tray.setToolTip('Inventory Report (Background Service)');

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
          if (!isClientMode() && db && currentSettings.backup.backupFolder) {
            const res = executeManualBackup(db, appPaths.settingsPath, currentSettings, broadcastDataChanged);
            currentSettings = res.settings;
          }
        } catch {
          // Ignore tray backup errors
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

app.whenReady().then(async () => {
  appPaths = resolveAppPaths({
    isPackaged: app.isPackaged,
    exePath: app.getPath('exe'),
    cwd: process.cwd(),
  });

  currentSettings = loadSettings(appPaths.settingsPath);

  if (isClientMode()) {
    discardInstallerAdminBootstrap(appPaths.dataDir);
    ensureRemoteClient();
  } else {
    const hostDb = ensureHostDb();
    applyInstallerAdminBootstrap(hostDb, appPaths.dataDir);
    await syncLanServerState();
  }

  const updater = setupAutoUpdater(
    () => mainWindow,
    (status) => {
      lastUpdateStatus = status;
    },
  );

  // Runtime & LAN Mode IPC
  ipcMain.handle('app:runtimeContext', () => getRuntimeContext());

  ipcMain.handle('app:setMode', async (_evt, mode: Exclude<AppMode, null>, hostUrl?: string) => {
    if (currentSettings.server.mode !== null && currentSettings.server.mode !== mode) {
      throw new Error('Mode aplikasi sudah dikunci saat instalasi dan tidak dapat diubah.');
    }

    const nextSettings: AppSettings = {
      ...currentSettings,
      server: {
        ...currentSettings.server,
        mode,
        hostUrl: hostUrl !== undefined ? normalizeHostUrl(hostUrl) : currentSettings.server.hostUrl,
      },
    };
    currentSettings = saveSettings(appPaths.settingsPath, nextSettings);

    if (mode === 'client') {
      if (lanServer) {
        await lanServer.stop();
        lanServer = null;
      }
      if (db) {
        db.close();
        db = null;
      }
      ensureRemoteClient();
    } else {
      if (remoteClient) {
        remoteClient.close();
        remoteClient = null;
      }
      ensureHostDb();
      await syncLanServerState();
    }

    return getRuntimeContext();
  });

  ipcMain.handle('server:status', () => {
    if (lanServer) return lanServer.getStatus();
    return {
      running: false,
      lanEnabled: currentSettings.server.lanEnabled,
      port: currentSettings.server.port,
      bindAddress: currentSettings.server.bindAddress,
      urls: [],
      ips: [],
      connectedClients: 0,
    } satisfies ServerLanStatus;
  });

  ipcMain.handle('server:toggleLan', async (_evt, enabled: boolean) => {
    if (isClientMode()) {
      throw new Error('Toggle Akses LAN hanya tersedia pada mode Host.');
    }
    requireHostAdmin();
    currentSettings = saveSettings(appPaths.settingsPath, {
      ...currentSettings,
      server: {
        ...currentSettings.server,
        mode: currentSettings.server.mode ?? 'host',
        lanEnabled: Boolean(enabled),
      },
    });
    return syncLanServerState();
  });

  ipcMain.handle('server:scanHosts', () => scanLanHosts());

  ipcMain.handle('server:pingHost', async (_evt, url: string) => {
    const clean = normalizeHostUrl(url);
    const res = await fetch(`${clean}/api/ping`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) {
      throw new Error(`Host tidak merespons (HTTP ${res.status})`);
    }
    return res.json();
  });

  ipcMain.handle('app:openExternal', async (_evt, url: string) => {
    if (/^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });

  // Auth & User Management IPC
  ipcMain.handle('auth:status', () => {
    if (isClientMode()) {
      return ensureRemoteClient().getAuthStatus();
    }
    return getAuthSessionStatus(ensureHostDb(), currentSettings.server.authToken);
  });

  ipcMain.handle('auth:setupAdmin', async (_evt, username: string, password: string) => {
    if (isClientMode()) {
      const res = await ensureRemoteClient().setupAdmin(username, password);
      currentSettings = saveSettings(appPaths.settingsPath, {
        ...currentSettings,
        server: { ...currentSettings.server, authToken: res.token },
      });
      return res;
    }
    const res = setupInitialAdminAndLogin(ensureHostDb(), username, password, '127.0.0.1');
    currentSettings = saveSettings(appPaths.settingsPath, {
      ...currentSettings,
      server: { ...currentSettings.server, authToken: res.token },
    });
    return res;
  });

  ipcMain.handle('auth:login', async (_evt, username: string, password: string) => {
    if (isClientMode()) {
      const res = await ensureRemoteClient().login(username, password);
      currentSettings = saveSettings(appPaths.settingsPath, {
        ...currentSettings,
        server: { ...currentSettings.server, authToken: res.token },
      });
      return res;
    }
    const res = loginWithCredentials(ensureHostDb(), username, password, '127.0.0.1');
    currentSettings = saveSettings(appPaths.settingsPath, {
      ...currentSettings,
      server: { ...currentSettings.server, authToken: res.token },
    });
    return res;
  });

  ipcMain.handle('auth:logout', async () => {
    if (isClientMode()) {
      await ensureRemoteClient().logout();
    } else if (currentSettings.server.authToken) {
      logoutByToken(ensureHostDb(), currentSettings.server.authToken, '127.0.0.1');
    }
    currentSettings = saveSettings(appPaths.settingsPath, {
      ...currentSettings,
      server: { ...currentSettings.server, authToken: undefined },
    });
  });

  ipcMain.handle('users:list', () => {
    if (isClientMode()) return ensureRemoteClient().listUsers();
    requireHostAdmin();
    return listUsers(ensureHostDb());
  });

  ipcMain.handle('users:create', (_evt, username: string, password: string, role: UserRole) => {
    if (isClientMode()) return ensureRemoteClient().createUser(username, password, role);
    const actor = requireHostAdmin();
    return createUserAccount(ensureHostDb(), username, password, role, {
      userId: actor.id,
      username: actor.username,
      clientIp: '127.0.0.1',
    });
  });

  ipcMain.handle('users:resetPassword', async (_evt, userId: number, newPassword: string) => {
    if (isClientMode()) {
      await ensureRemoteClient().resetUserPassword(userId, newPassword);
      return;
    }
    const actor = requireHostAdmin();
    resetUserPassword(ensureHostDb(), userId, newPassword, {
      userId: actor.id,
      username: actor.username,
      clientIp: '127.0.0.1',
    });
  });

  ipcMain.handle('users:delete', async (_evt, userId: number) => {
    if (isClientMode()) {
      await ensureRemoteClient().deleteUser(userId);
      return;
    }
    const actor = requireHostAdmin();
    if (actor.id === userId) {
      throw new Error('Tidak dapat menghapus akun yang sedang aktif digunakan.');
    }
    deleteUserAccount(ensureHostDb(), userId, {
      userId: actor.id,
      username: actor.username,
      clientIp: '127.0.0.1',
    });
  });

  ipcMain.handle(
    'audit:query',
    (_evt, search?: string, action?: string, page?: number, pageSize?: number) => {
      if (isClientMode()) {
        return ensureRemoteClient().queryAuditTrail(search, action, page, pageSize);
      }
      requireHostAdmin();
      return queryAuditTrail(ensureHostDb(), search, action, page, pageSize);
    },
  );

  // Watch Folder & Upload IPC
  ipcMain.handle('watch:scan', () => {
    if (isClientMode()) return ensureRemoteClient().scanWatchFolder();
    return scanWatchFolders(currentSettings, ensureHostDb());
  });

  ipcMain.handle('watch:uploadFile', (_evt, filePath: string) => {
    if (isClientMode()) return ensureRemoteClient().uploadHostFile(filePath);
    const record = processSingleUpload(ensureHostDb(), filePath, {
      callbacks: {
        onProgress: broadcastProgress,
        onDataChanged: broadcastDataChanged,
      },
    });
    if (currentSettings.backup.backupAfterUploadIfDue) {
      runAutoBackupTick();
    }
    return record;
  });

  ipcMain.handle('watch:uploadBatch', (_evt, filePaths: string[]) => {
    if (isClientMode()) return ensureRemoteClient().uploadHostBatch(filePaths);
    const res = processBatchUpload(
      ensureHostDb(),
      filePaths.map((fp) => ({ filePath: fp })),
      {
        onProgress: broadcastProgress,
        onDataChanged: broadcastDataChanged,
      },
    );
    if (res.uploaded.length > 0 && currentSettings.backup.backupAfterUploadIfDue) {
      runAutoBackupTick();
    }
    return res;
  });

  ipcMain.handle('watch:pickAndUploadFiles', async () => {
    if (!mainWindow) return null;
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Pilih File Snapshot (.xlsx, .xls, .csv, .tsv, .ods)',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Spreadsheet', extensions: ['xlsx', 'xls', 'csv', 'tsv', 'ods'] },
      ],
    });
    if (picked.canceled || picked.filePaths.length === 0) return null;

    if (isClientMode()) {
      return ensureRemoteClient().uploadLocalFiles(picked.filePaths);
    }
    const res = processBatchUpload(
      ensureHostDb(),
      picked.filePaths.map((fp) => ({ filePath: fp })),
      {
        onProgress: broadcastProgress,
        onDataChanged: broadcastDataChanged,
      },
    );
    if (res.uploaded.length > 0 && currentSettings.backup.backupAfterUploadIfDue) {
      runAutoBackupTick();
    }
    return res;
  });

  // Files & Snapshots IPC
  ipcMain.handle('files:list', () => {
    if (isClientMode()) return ensureRemoteClient().listUploadedFiles();
    return listUploadedFiles(ensureHostDb());
  });

  ipcMain.handle('files:searchDateTags', (_evt, query: string) => {
    if (isClientMode()) return ensureRemoteClient().searchFileDateTags(query);
    return searchFileDateTags(ensureHostDb(), query);
  });

  ipcMain.handle('snapshots:query', (_evt, filters: SnapshotQueryFilters) => {
    if (isClientMode()) return ensureRemoteClient().querySnapshots(filters);
    return querySnapshots(ensureHostDb(), filters);
  });

  ipcMain.handle('snapshots:filterOptions', () => {
    if (isClientMode()) return ensureRemoteClient().getFilterOptions();
    return getFilterOptions(ensureHostDb());
  });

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

      if (isClientMode()) {
        const format = path.extname(result.filePath).toLowerCase() === '.csv' ? 'csv' : 'xlsx';
        const out = await ensureRemoteClient().exportSnapshotsBuffer(filters, format);
        fs.writeFileSync(result.filePath, out.buffer);
        return { savedPath: result.filePath, count: out.count };
      }

      return exportSnapshotsFile(ensureHostDb(), filters, result.filePath);
    },
  );

  // History & Comparison IPC
  ipcMain.handle('history:item', (_evt, codeOrSku: string) => {
    if (isClientMode()) return ensureRemoteClient().getItemHistory(codeOrSku);
    return getItemHistory(ensureHostDb(), codeOrSku);
  });

  ipcMain.handle(
    'compare:files',
    (_evt, fileIdA: number, fileIdB: number, codeOrSkuFilter?: string) => {
      if (isClientMode()) {
        return ensureRemoteClient().compareSnapshots(fileIdA, fileIdB, codeOrSkuFilter);
      }
      return compareSnapshots(ensureHostDb(), fileIdA, fileIdB, codeOrSkuFilter);
    },
  );

  ipcMain.handle(
    'compare:export',
    async (_evt, fileIdA: number, fileIdB: number, codeOrSkuFilter?: string) => {
      if (!mainWindow) return null;
      const result = await dialog.showSaveDialog(mainWindow, {
        title: 'Export Hasil Perbandingan Snapshot',
        defaultPath: `perbandingan_snapshot_${new Date().toISOString().slice(0, 10)}.xlsx`,
        filters: [
          { name: 'Excel Workbook', extensions: ['xlsx'] },
          { name: 'CSV (Comma Delimited)', extensions: ['csv'] },
        ],
      });
      if (result.canceled || !result.filePath) return null;

      if (isClientMode()) {
        const format = path.extname(result.filePath).toLowerCase() === '.csv' ? 'csv' : 'xlsx';
        const out = await ensureRemoteClient().exportComparisonBuffer(
          fileIdA,
          fileIdB,
          codeOrSkuFilter,
          format,
        );
        fs.writeFileSync(result.filePath, out.buffer);
        return { savedPath: result.filePath, count: out.count };
      }

      return exportComparisonFile(ensureHostDb(), fileIdA, fileIdB, result.filePath, codeOrSkuFilter);
    },
  );

  // Settings & Database IPC
  ipcMain.handle('settings:get', async () => {
    if (isClientMode()) {
      try {
        const remote = await ensureRemoteClient().getRemoteSettings();
        return {
          ...remote,
          server: {
            ...remote.server,
            mode: 'client',
            hostUrl: currentSettings.server.hostUrl,
          },
        };
      } catch {
        return currentSettings;
      }
    }
    return currentSettings;
  });

  ipcMain.handle('settings:save', async (_evt, next: AppSettings) => {
    if (isClientMode()) {
      // Preserve local client hostUrl/mode while allowing host settings save if admin
      const savedLocal = saveSettings(appPaths.settingsPath, {
        ...currentSettings,
        server: {
          ...currentSettings.server,
          mode: next.server?.mode ?? 'client',
          hostUrl: next.server?.hostUrl ?? currentSettings.server.hostUrl,
        },
      });
      currentSettings = savedLocal;
      return savedLocal;
    }

    requireHostAdmin();
    const prevPort = currentSettings.server.port;
    const prevLan = currentSettings.server.lanEnabled;
    currentSettings = updateSettings(appPaths.settingsPath, next, broadcastDataChanged);
    if (app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: Boolean(currentSettings.backup.openAtLogin) });
    }
    if (
      prevPort !== currentSettings.server.port ||
      prevLan !== currentSettings.server.lanEnabled
    ) {
      await syncLanServerState();
    }
    return currentSettings;
  });

  ipcMain.handle('settings:pickFolder', async (_evt, title?: string) => {
    if (!mainWindow || isClientMode()) return null;
    requireHostAdmin();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: title ?? 'Pilih Folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('db:info', async () => {
    if (isClientMode()) {
      const info = await ensureRemoteClient().getInfo();
      return info.dbInfo;
    }
    return getDatabaseInfo(ensureHostDb());
  });

  ipcMain.handle('db:openFolder', async () => {
    if (!isClientMode()) {
      requireHostAdmin();
      await shell.openPath(appPaths.dataDir);
    }
  });

  // Backup IPC
  ipcMain.handle('backup:runNow', () => {
    if (isClientMode()) return ensureRemoteClient().runManualBackup();
    requireHostAdmin();
    const res = executeManualBackup(
      ensureHostDb(),
      appPaths.settingsPath,
      currentSettings,
      broadcastDataChanged,
    );
    currentSettings = res.settings;
    return res;
  });

  ipcMain.handle('backup:list', () => {
    if (isClientMode()) return ensureRemoteClient().listBackups();
    requireHostAdmin();
    return listBackups(currentSettings.backup.backupFolder);
  });

  // Genre & Report IPC
  ipcMain.handle('genre:previewImport', async () => {
    if (!mainWindow) return null;
    if (!isClientMode()) {
      requireHostAdmin();
    }
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Pilih File Excel Pendataan Genre',
      properties: ['openFile'],
      filters: [
        { name: 'Spreadsheet', extensions: ['xlsx', 'xls', 'csv', 'tsv', 'ods'] },
      ],
    });
    if (picked.canceled || picked.filePaths.length === 0) return null;

    const filePath = picked.filePaths[0];
    if (isClientMode()) {
      return ensureRemoteClient().previewGenreFromLocalFile(filePath);
    }
    return previewGenreImportFromFile(ensureHostDb(), filePath);
  });

  ipcMain.handle('genre:confirmImport', (_evt, filePath: string, fileName?: string) => {
    if (isClientMode()) {
      return ensureRemoteClient().confirmGenreImport(filePath, fileName);
    }
    requireHostAdmin();
    return confirmGenreImportFromFile(ensureHostDb(), filePath, fileName, broadcastDataChanged);
  });

  ipcMain.handle(
    'genre:query',
    (_evt, search?: string, kelompok?: string, page?: number, pageSize?: number) => {
      if (isClientMode()) {
        return ensureRemoteClient().queryGenreMappings(search, kelompok, page, pageSize);
      }
      return queryGenreMappings(ensureHostDb(), search, kelompok, page, pageSize);
    },
  );

  ipcMain.handle('report:genre', (_evt, filter) => {
    if (isClientMode()) return ensureRemoteClient().getGenreReport(filter);
    return getGenreReport(ensureHostDb(), filter);
  });

  // Change Logs IPC (automatically follows active admin session)
  ipcMain.handle('logs:authStatus', () => {
    if (isClientMode()) return ensureRemoteClient().getLogsAuthStatus();
    const user = getHostAuthUser();
    return getLogsAuthStatus(ensureHostDb(), {
      authenticated: Boolean(user && user.role === 'admin'),
      username: user?.username ?? null,
    });
  });

  ipcMain.handle('logs:setupAuth', async (_evt, username: string, password: string) => {
    if (isClientMode()) return ensureRemoteClient().setupLogsAuth(username, password);
    requireHostAdmin();
    return setupLogsAuth(ensureHostDb(), username, password);
  });

  ipcMain.handle('logs:login', async (_evt, username: string, password: string) => {
    if (isClientMode()) return ensureRemoteClient().loginLogs(username, password);
    return loginLogs(ensureHostDb(), username, password);
  });

  ipcMain.handle('logs:logout', () => {
    if (isClientMode()) {
      return ensureRemoteClient().getLogsAuthStatus();
    }
    const user = getHostAuthUser();
    return getLogsAuthStatus(ensureHostDb(), {
      authenticated: Boolean(user && user.role === 'admin'),
      username: user?.username ?? null,
    });
  });

  ipcMain.handle(
    'logs:changePassword',
    (_evt, currentPassword: string, newUsername: string, newPassword: string) => {
      if (isClientMode()) {
        return ensureRemoteClient().changeLogsPassword(currentPassword, newUsername, newPassword);
      }
      requireHostAdmin();
      return changeLogsPassword(
        ensureHostDb(),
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
      if (isClientMode()) {
        return ensureRemoteClient().queryChangeLogs(search, actionType, page, pageSize);
      }
      requireHostAdmin();
      return queryChangeLogs(
        ensureHostDb(),
        true,
        search,
        actionType,
        page,
        pageSize,
      );
    },
  );

  // Auto-Update IPC (Host-only in practice)
  ipcMain.handle('update:check', async () => {
    if (isClientMode()) return;
    await updater.checkForUpdates();
    if (lastUpdateStatus.status !== 'idle' && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update:status', lastUpdateStatus);
    }
  });
  ipcMain.handle('update:quitAndInstall', () => {
    if (!isClientMode()) updater.quitAndInstall();
  });
  ipcMain.handle('app:version', () => app.getVersion());

  createWindow();
  setupTray();

  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: Boolean(currentSettings.backup.openAtLogin) });
  }

  runAutoBackupTick();
  autoBackupTimer = setInterval(() => {
    runAutoBackupTick();
  }, 60 * 1000);

  if (app.isPackaged && !isClientMode()) {
    void updater.checkForUpdates();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', async () => {
  if (
    !isQuitting &&
    !isClientMode() &&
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
  if (remoteClient) {
    remoteClient.close();
    remoteClient = null;
  }
  if (lanServer) {
    await lanServer.stop();
    lanServer = null;
  }
  if (db) {
    db.close();
    db = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
