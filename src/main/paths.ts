import fs from 'node:fs';
import path from 'node:path';

export interface AppPaths {
  appRootDir: string;
  dataDir: string;
  dbPath: string;
  settingsPath: string;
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
  const appRootDir = isPackaged
    ? path.dirname(options?.exePath ?? process.execPath)
    : (options?.cwd ?? process.cwd());

  const dataDir = path.join(appRootDir, 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  return {
    appRootDir,
    dataDir,
    dbPath: path.join(dataDir, 'stok.db'),
    settingsPath: path.join(dataDir, 'settings.json'),
  };
}
