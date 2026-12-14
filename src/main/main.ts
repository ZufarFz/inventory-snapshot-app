import { app } from 'electron';
import { MainAppContext } from './appContext';
import { registerAuthAndModeIpc } from './ipc/authAndModeIpc';
import { registerInventoryIpc } from './ipc/inventoryIpc';
import { registerStockTakeIpc } from './ipc/stockTakeIpc';
import { registerSystemAndGenreIpc } from './ipc/systemAndGenreIpc';
import { resolveAppPaths } from './paths';
import {
  applyInstallerAdminBootstrap,
  discardInstallerAdminBootstrap,
} from './services/authService';
import { loadSettings } from './settings';
import { setupAutoUpdater } from './updater';
import { createMainWindow, setupSystemTray } from './windowAndTray';

let ctx: MainAppContext | null = null;

app.whenReady().then(async () => {
  const appPaths = resolveAppPaths({
    isPackaged: app.isPackaged,
    exePath: app.getPath('exe'),
    cwd: process.cwd(),
  });

  const currentSettings = loadSettings(appPaths.settingsPath);
  ctx = new MainAppContext(appPaths, currentSettings);

  if (ctx.isClientMode()) {
    discardInstallerAdminBootstrap(appPaths.dataDir);
    ctx.ensureRemoteClient();
  } else {
    const hostDb = ctx.ensureHostDb();
    applyInstallerAdminBootstrap(hostDb, appPaths.dataDir);
    await ctx.syncLanServerState();
  }

  const updater = setupAutoUpdater(
    () => ctx?.mainWindow ?? null,
    (status) => {
      if (ctx) ctx.lastUpdateStatus = status;
    },
  );

  registerAuthAndModeIpc(ctx);
  registerInventoryIpc(ctx);
  registerStockTakeIpc(ctx);
  registerSystemAndGenreIpc(ctx, updater);

  createMainWindow(ctx);
  setupSystemTray(ctx);

  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: Boolean(ctx.currentSettings.backup.openAtLogin) });
  }

  ctx.runAutoBackupTick();
  ctx.autoBackupTimer = setInterval(() => {
    ctx?.runAutoBackupTick();
  }, 60 * 1000);

  if (app.isPackaged && !ctx.isClientMode()) {
    void updater.checkForUpdates();
  }
});

app.on('before-quit', () => {
  if (ctx) ctx.isQuitting = true;
});

app.on('window-all-closed', async () => {
  if (
    ctx &&
    !ctx.isQuitting &&
    !ctx.isClientMode() &&
    ctx.currentSettings?.backup.autoBackupEnabled &&
    ctx.currentSettings?.backup.runInBackground
  ) {
    return;
  }
  if (ctx) {
    await ctx.shutdown();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
