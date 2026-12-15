import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, Menu, nativeImage, Tray } from 'electron';
import type { MainAppContext } from './appContext';
import { executeManualBackup } from './services/backupService';

const FALLBACK_TRAY_ICON_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAH0lEQVQ4T2NkYPj/n4EBCxg1gBQw6gYqGHUDFQw1AwC2vQIRsX9V2QAAAABJRU5ErkJggg==';

function resolveAppIconPath(): string | undefined {
  const candidates = app.isPackaged
    ? [
        path.join(__dirname, '..', '..', 'dist', 'icon.ico'),
        path.join(__dirname, '..', '..', 'dist', 'icon.png'),
      ]
    : [
        path.join(__dirname, '..', '..', 'public', 'icon.ico'),
        path.join(__dirname, '..', '..', 'public', 'icon.png'),
        path.join(__dirname, '..', '..', 'dist', 'icon.ico'),
        path.join(__dirname, '..', '..', 'dist', 'icon.png'),
      ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function resolveAppIcon(): Electron.NativeImage | undefined {
  const iconPath = resolveAppIconPath();
  if (!iconPath) return undefined;
  const img = nativeImage.createFromPath(iconPath);
  return img.isEmpty() ? undefined : img;
}

export function createMainWindow(ctx: MainAppContext): void {
  const appIcon = resolveAppIconPath() ?? resolveAppIcon();
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    title: 'Inventory Report',
    icon: appIcon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  ctx.mainWindow = win;
  Menu.setApplicationMenu(null);

  if (!app.isPackaged && process.env.VITE_DEV_SERVER_URL !== 'false') {
    void win.loadURL('http://localhost:5173');
  } else {
    void win.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }

  win.on('close', (e) => {
    if (
      !ctx.isQuitting &&
      !ctx.isClientMode() &&
      ctx.currentSettings?.backup.autoBackupEnabled &&
      ctx.currentSettings?.backup.runInBackground
    ) {
      e.preventDefault();
      ctx.mainWindow?.hide();
    }
  });

  win.on('closed', () => {
    ctx.mainWindow = null;
  });
}

export function setupSystemTray(ctx: MainAppContext): void {
  if (ctx.tray) return;
  const iconPath = resolveAppIconPath();
  const icon = iconPath ?? nativeImage.createFromDataURL(FALLBACK_TRAY_ICON_URL);
  const tray = new Tray(icon);
  ctx.tray = tray;
  tray.setToolTip('Inventory Report (Background Service)');

  const showOrCreateWindow = () => {
    if (ctx.mainWindow) {
      ctx.mainWindow.show();
      ctx.mainWindow.focus();
    } else {
      createMainWindow(ctx);
    }
  };

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Buka Inventory Report',
      click: showOrCreateWindow,
    },
    {
      label: 'Backup Sekarang',
      click: () => {
        try {
          if (!ctx.isClientMode() && ctx.db && ctx.currentSettings.backup.backupFolder) {
            const res = executeManualBackup(
              ctx.db,
              ctx.appPaths.settingsPath,
              ctx.currentSettings,
              ctx.broadcastDataChanged,
            );
            ctx.currentSettings = res.settings;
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
        ctx.isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('double-click', showOrCreateWindow);
}
