import { app, BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { UpdateStatusEvent } from '../shared/types';

export function setupAutoUpdater(
  getWindow: () => BrowserWindow | null,
  onStatusChange: (status: UpdateStatusEvent) => void,
): {
  checkForUpdates: () => Promise<void>;
  quitAndInstall: () => void;
} {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  const emit = (event: UpdateStatusEvent) => {
    onStatusChange(event);
    const win = getWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('update:status', event);
    }
  };

  autoUpdater.on('checking-for-update', () => {
    emit({ status: 'checking', message: 'Memeriksa pembaruan di GitHub Releases...' });
  });

  autoUpdater.on('update-available', (info) => {
    emit({
      status: 'available',
      version: info.version,
      message: `Versi baru ${info.version} ditemukan. Mengunduh di latar belakang...`,
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    emit({
      status: 'not-available',
      version: info.version,
      message: 'Aplikasi sudah menggunakan versi terbaru.',
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    emit({
      status: 'downloading',
      progressPercent: Math.round(progress.percent),
      message: `Mengunduh pembaruan... ${Math.round(progress.percent)}%`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    emit({
      status: 'downloaded',
      version: info.version,
      message: `Versi ${info.version} siap dipasang. Restart aplikasi untuk menerapkan.`,
    });
  });

  autoUpdater.on('error', (err) => {
    emit({
      status: 'error',
      message: err?.message ?? 'Gagal memeriksa pembaruan.',
    });
  });

  const checkForUpdates = async () => {
    if (!app.isPackaged) {
      emit({
        status: 'not-available',
        version: app.getVersion(),
        message: 'Mode development: cek update hanya aktif pada aplikasi terpaket (.exe).',
      });
      return;
    }

    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      emit({
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal menghubungi server update.',
      });
    }
  };

  const quitAndInstall = () => {
    if (app.isPackaged) {
      autoUpdater.quitAndInstall();
    }
  };

  return { checkForUpdates, quitAndInstall };
}
