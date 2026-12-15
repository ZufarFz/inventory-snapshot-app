import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import type { Socket } from 'node:net';
import express from 'express';
import type {
  AppSettings,
  DataChangedScope,
  ServerLanStatus,
  UploadProgressEvent,
} from '../../shared/types';
import type { SnapshotDatabase } from '../database';
import { mountApiRoutes } from './api';
import { getLocalLanIps, startUdpDiscoveryResponder } from './discovery';
import { mountStaticWebUI } from './static';
import { LanWebSocketHub } from './ws';

export interface LanHttpServerOptions {
  db: SnapshotDatabase;
  settingsPath: string;
  distDir: string;
  getSettings: () => AppSettings;
  onSettingsUpdated: (next: AppSettings) => void;
  getAppVersion: () => string;
  onProgress?: (event: UploadProgressEvent) => void;
  onDataChanged?: (scope: DataChangedScope) => void;
}

export class LanHttpServer {
  private server: http.Server | https.Server | null = null;
  private wsHub: LanWebSocketHub | null = null;
  private discoveryResponder: { stop: () => void } | null = null;
  private sockets = new Set<Socket>();
  private running = false;
  private lastError: string | null = null;
  private activePort = 3005;
  private activeBind = '0.0.0.0';

  constructor(private readonly options: LanHttpServerOptions) {}

  async start(): Promise<ServerLanStatus> {
    const settings = this.options.getSettings();
    const { port, bindAddress, enableWebUI, tls } = settings.server;

    if (this.running) {
      if (this.activePort === port && this.activeBind === bindAddress) {
        return this.getStatus();
      }
      await this.stop();
    }

    const app = express();
    const wsHub = new LanWebSocketHub(this.options.db, () => {
      this.options.onDataChanged?.('lan');
    });
    this.wsHub = wsHub;

    mountApiRoutes(app, {
      db: this.options.db,
      settingsPath: this.options.settingsPath,
      getSettings: this.options.getSettings,
      onSettingsUpdated: this.options.onSettingsUpdated,
      getAppVersion: this.options.getAppVersion,
      getLanStatus: () => this.getStatus(),
      broadcastProgress: (evt) => {
        this.wsHub?.broadcastProgress(evt);
        this.options.onProgress?.(evt);
      },
      broadcastDataChanged: (scope) => {
        this.wsHub?.broadcastDataChanged(scope);
        this.options.onDataChanged?.(scope);
      },
    });

    if (enableWebUI) {
      mountStaticWebUI(app, this.options.distDir);
    }

    let createdServer: http.Server | https.Server;
    if (tls.enabled && tls.certPath && tls.keyPath && fs.existsSync(tls.certPath) && fs.existsSync(tls.keyPath)) {
      createdServer = https.createServer(
        {
          cert: fs.readFileSync(tls.certPath),
          key: fs.readFileSync(tls.keyPath),
        },
        app,
      );
    } else {
      createdServer = http.createServer(app);
    }

    createdServer.on('connection', (socket: Socket) => {
      this.sockets.add(socket);
      socket.on('close', () => {
        this.sockets.delete(socket);
      });
    });

    createdServer.on('upgrade', (req, socket, head) => {
      wsHub.handleUpgrade(req, socket, head);
    });

    await new Promise<void>((resolve, reject) => {
      createdServer.once('error', (err) => {
        this.lastError = err.message;
        reject(err);
      });
      createdServer.listen(port, bindAddress, () => {
        this.server = createdServer;
        this.running = true;
        this.lastError = null;
        this.activePort = port;
        this.activeBind = bindAddress;
        resolve();
      });
    });

    this.discoveryResponder = startUdpDiscoveryResponder(() => {
      const current = this.options.getSettings();
      return {
        name: 'Inventory Report',
        version: this.options.getAppVersion(),
        port: current.server.port,
        lanEnabled: this.running && current.server.lanEnabled,
      };
    });

    return this.getStatus();
  }

  async stop(): Promise<ServerLanStatus> {
    if (this.discoveryResponder) {
      this.discoveryResponder.stop();
      this.discoveryResponder = null;
    }

    if (this.wsHub) {
      this.wsHub.close();
      this.wsHub = null;
    }

    if (this.server) {
      const srv = this.server;
      this.server = null;
      for (const socket of this.sockets) {
        socket.destroy();
      }
      this.sockets.clear();

      await new Promise<void>((resolve) => {
        srv.close(() => resolve());
      });
    }

    this.running = false;
    return this.getStatus();
  }

  broadcastProgress(event: UploadProgressEvent): void {
    this.wsHub?.broadcastProgress(event);
  }

  broadcastDataChanged(scope: DataChangedScope): void {
    this.wsHub?.broadcastDataChanged(scope);
  }

  getStatus(): ServerLanStatus {
    const settings = this.options.getSettings();
    const port = this.running ? this.activePort : settings.server.port;
    const protocol = settings.server.tls.enabled ? 'https' : 'http';
    const ips = getLocalLanIps();
    const urls = ips.map((ip) => `${protocol}://${ip}:${port}`);

    return {
      running: this.running,
      lanEnabled: settings.server.lanEnabled,
      port,
      bindAddress: this.running ? this.activeBind : settings.server.bindAddress,
      urls,
      ips,
      connectedClients: this.wsHub?.getConnectedCount() ?? 0,
      error: this.lastError,
    };
  }
}
