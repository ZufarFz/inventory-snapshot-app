import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { SnapshotDatabase } from './src/main/database';
import { resolveAppPaths } from './src/main/paths';
import { mountApiRoutes } from './src/main/server/api';
import { getLocalLanIps } from './src/main/server/discovery';
import { mountStaticWebUI } from './src/main/server/static';
import { LanWebSocketHub } from './src/main/server/ws';
import { loadSettings } from './src/main/settings';
import type { AppSettings, ServerLanStatus } from './src/shared/types';

function readPackageVersion(): string {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const raw = fs.readFileSync(pkgPath, 'utf-8');
    const parsed = JSON.parse(raw) as { version?: string };
    return parsed.version ?? '1.0.2';
  } catch {
    return '1.0.2';
  }
}

async function startWebServer(): Promise<void> {
  const port = Number(process.env.PORT ?? 3000);
  const host = '0.0.0.0';
  const isProd = process.env.NODE_ENV === 'production';

  const appPaths = resolveAppPaths({
    isPackaged: false,
    cwd: process.cwd(),
  });
  let currentSettings: AppSettings = loadSettings(appPaths.settingsPath);
  const db = new SnapshotDatabase(appPaths.dbPath, appPaths.dataDir);
  const app = express();
  const wsHub = new LanWebSocketHub(db);
  const version = readPackageVersion();

  const getLanStatus = (): ServerLanStatus => {
    const ips = getLocalLanIps();
    return {
      running: true,
      lanEnabled: true,
      port,
      bindAddress: host,
      ips,
      urls: ips.map((ip) => `http://${ip}:${port}`),
      connectedClients: wsHub.getConnectedCount(),
    };
  };

  mountApiRoutes(app, {
    db,
    settingsPath: appPaths.settingsPath,
    getSettings: () => currentSettings,
    onSettingsUpdated: (next) => {
      currentSettings = next;
    },
    getAppVersion: () => version,
    getLanStatus,
    broadcastProgress: (evt) => wsHub.broadcastProgress(evt),
    broadcastDataChanged: (scope) => wsHub.broadcastDataChanged(scope),
  });

  if (isProd) {
    mountStaticWebUI(app, path.resolve(process.cwd(), 'dist'));
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (url.pathname === '/api/ws') {
      wsHub.handleUpgrade(req, socket, head);
    }
  });

  server.listen(port, host, () => {
    console.log(`Inventory Report web server berjalan di http://localhost:${port}`);
  });

  const shutdown = () => {
    wsHub.close();
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

void startWebServer().catch((err) => {
  console.error('Gagal menjalankan web server:', err);
  process.exit(1);
});
