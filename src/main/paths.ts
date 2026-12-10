import fs from 'node:fs';
import path from 'node:path';

export interface AppPaths {
  appRootDir: string;
  dataDir: string;
  dbPath: string;
  settingsPath: string;
}

function migrateLegacyDataDirIfNeeded(legacyDir: string, targetDir: string): void {
  if (legacyDir === targetDir || !fs.existsSync(legacyDir)) return;
  const legacyDb = path.join(legacyDir, 'stok.db');
  const targetDb = path.join(targetDir, 'stok.db');
  if (fs.existsSync(legacyDb) && !fs.existsSync(targetDb)) {
    for (const fileName of fs.readdirSync(legacyDir)) {
      const src = path.join(legacyDir, fileName);
      const dst = path.join(targetDir, fileName);
      if (!fs.existsSync(dst) && fs.statSync(src).isFile()) {
        fs.copyFileSync(src, dst);
      }
    }
  }
}

export function resolveAppPaths(options?: {
  isPackaged?: boolean;
  exePath?: string;
  cwd?: string;
  customDataDir?: string;
}): AppPaths {
  if (options?.customDataDir) {
    const dataDir = path.resolve(options.customDataDir);
    fs.mkdirSync(dataDir, { recursive: true });
    return {
      appRootDir: path.dirname(dataDir),
      dataDir,
      dbPath: path.join(dataDir, 'stok.db'),
      settingsPath: path.join(dataDir, 'settings.json'),
    };
  }

  const isPackaged = options?.isPackaged ?? false;
  if (isPackaged) {
    // Installed structure: <Base>\InventoryReport\Inventory Report\Inventory Report.exe
    // Data folder sits outside app folder: <Base>\InventoryReport\App_data\
    const appRootDir = path.dirname(options?.exePath ?? process.execPath);
    const parentDir = path.dirname(appRootDir);
    const dataDir = path.join(parentDir, 'App_data');
    fs.mkdirSync(dataDir, { recursive: true });

    // Migrate legacy <App>\data if present and App_data\stok.db doesn't exist yet
    migrateLegacyDataDirIfNeeded(path.join(appRootDir, 'data'), dataDir);

    return {
      appRootDir,
      dataDir,
      dbPath: path.join(dataDir, 'stok.db'),
      settingsPath: path.join(dataDir, 'settings.json'),
    };
  }

  const appRootDir = options?.cwd ?? process.cwd();
  const dataDir = path.join(appRootDir, 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  return {
    appRootDir,
    dataDir,
    dbPath: path.join(dataDir, 'stok.db'),
    settingsPath: path.join(dataDir, 'settings.json'),
  };
}
