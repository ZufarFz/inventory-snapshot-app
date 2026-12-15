import path from 'node:path';
import { app, type BrowserWindow, type Tray } from 'electron';
import type {
  AppSettings,
  DataChangedEvent,
  DataChangedScope,
  RuntimeContextInfo,
  ServerLanStatus,
  UpdateStatusEvent,
  UploadProgressEvent,
  UserRole,
} from '../shared/types';
import { RemoteHostClient } from './clientProxy';
import { SnapshotDatabase } from './database';
import type { AppPaths } from './paths';
import { LanHttpServer } from './server/httpServer';
import { getAuthSessionStatus } from './services/authService';
import { tryAutoBackupIfDue } from './services/backupService';

export class MainAppContext {
  public mainWindow: BrowserWindow | null = null;
  public tray: Tray | null = null;
  public isQuitting = false;
  public db: SnapshotDatabase | null = null;
  public lanServer: LanHttpServer | null = null;
  public remoteClient: RemoteHostClient | null = null;
  public autoBackupTimer: NodeJS.Timeout | null = null;
  public lastUpdateStatus: UpdateStatusEvent = { status: 'idle' };

  constructor(
    public readonly appPaths: AppPaths,
    public currentSettings: AppSettings,
  ) {}

  isClientMode(): boolean {
    return this.currentSettings?.server.mode === 'client';
  }

  ensureHostDb(): SnapshotDatabase {
    if (!this.db) {
      this.db = new SnapshotDatabase(this.appPaths.dbPath, this.appPaths.dataDir);
    }
    return this.db;
  }

  getHostAuthUser(): { id: number; username: string; role: UserRole } | null {
    const status = getAuthSessionStatus(this.ensureHostDb(), this.currentSettings.server.authToken);
    return status.authenticated ? status.user : null;
  }

  requireHostAdmin(): { id: number; username: string; role: UserRole } {
    const user = this.getHostAuthUser();
    if (!user || user.role !== 'admin') {
      throw new Error('Akses ditolak: fitur ini hanya untuk akun role admin.');
    }
    return user;
  }

  sendProgressToRenderer = (event: UploadProgressEvent): void => {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('watch:progress', event);
    }
  };

  broadcastProgress = (event: UploadProgressEvent): void => {
    this.sendProgressToRenderer(event);
    this.lanServer?.broadcastProgress(event);
  };

  sendDataChangedToRenderer = (event: DataChangedEvent): void => {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('data:changed', event);
    }
  };

  broadcastDataChanged = (scope: DataChangedScope): void => {
    this.sendDataChangedToRenderer({
      type: 'data:changed',
      scope,
      timestamp: new Date().toISOString(),
    });
    this.lanServer?.broadcastDataChanged(scope);
  };

  async syncLanServerState(): Promise<ServerLanStatus> {
    if (this.isClientMode()) {
      if (this.lanServer) {
        await this.lanServer.stop();
      }
      return {
        running: false,
        lanEnabled: false,
        port: this.currentSettings.server.port,
        bindAddress: this.currentSettings.server.bindAddress,
        urls: [],
        ips: [],
        connectedClients: 0,
      };
    }

    const hostDb = this.ensureHostDb();
    if (!this.lanServer) {
      this.lanServer = new LanHttpServer({
        db: hostDb,
        settingsPath: this.appPaths.settingsPath,
        distDir: path.join(__dirname, '..', '..', 'dist'),
        getSettings: () => this.currentSettings,
        onSettingsUpdated: (next) => {
          this.currentSettings = next;
          if (app.isPackaged) {
            app.setLoginItemSettings({ openAtLogin: Boolean(this.currentSettings.backup.openAtLogin) });
          }
          void this.syncLanServerState();
        },
        getAppVersion: () => app.getVersion(),
        onProgress: (event) => this.sendProgressToRenderer(event),
        onDataChanged: (scope) =>
          this.sendDataChangedToRenderer({
            type: 'data:changed',
            scope,
            timestamp: new Date().toISOString(),
          }),
      });
    }

    if (this.currentSettings.server.lanEnabled) {
      return this.lanServer.start();
    }
    return this.lanServer.stop();
  }

  ensureRemoteClient(): RemoteHostClient {
    if (!this.remoteClient) {
      this.remoteClient = new RemoteHostClient(
        this.sendProgressToRenderer,
        this.sendDataChangedToRenderer,
      );
    }
    this.remoteClient.configure(
      this.currentSettings.server.hostUrl,
      this.currentSettings.server.authToken,
    );
    return this.remoteClient;
  }

  runAutoBackupTick(): void {
    if (this.isClientMode() || !this.db) return;
    this.currentSettings = tryAutoBackupIfDue(
      this.db,
      this.appPaths.settingsPath,
      this.currentSettings,
      this.broadcastDataChanged,
    );
  }

  getRuntimeContext(): RuntimeContextInfo {
    const mode = this.currentSettings.server.mode;
    const needsModeSelection = app.isPackaged && mode === null;
    return {
      runtime: mode === 'client' ? 'electron-client' : 'electron-host',
      mode,
      needsModeSelection,
      hostUrl: this.currentSettings.server.hostUrl,
      isPackaged: app.isPackaged,
    };
  }

  async shutdown(): Promise<void> {
    if (this.autoBackupTimer) {
      clearInterval(this.autoBackupTimer);
      this.autoBackupTimer = null;
    }
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
    if (this.remoteClient) {
      this.remoteClient.close();
      this.remoteClient = null;
    }
    if (this.lanServer) {
      await this.lanServer.stop();
      this.lanServer = null;
    }
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}
