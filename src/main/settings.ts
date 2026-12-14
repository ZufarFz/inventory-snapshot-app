import fs from 'node:fs';
import type { AppSettings, ServerSettings } from '../shared/types';
import { normalizeHostUrl } from '../shared/url';

export function getDefaultServerSettings(): ServerSettings {
  return {
    mode: null,
    lanEnabled: false,
    port: 3005,
    bindAddress: '0.0.0.0',
    enableWebUI: true,
    allowedCidrs: ['192.168.0.0/16', '10.0.0.0/8', '172.16.0.0/12'],
    tls: {
      enabled: false,
    },
    hostUrl: '',
  };
}

export function getDefaultSettings(): AppSettings {
  return {
    watchFolders: [],
    backup: {
      backupFolder: '',
      autoBackupEnabled: false,
      intervalDays: 1,
      scheduleTime: '21:00',
      scheduleDaysOfWeek: [],
      runInBackground: true,
      openAtLogin: false,
      backupAfterUploadIfDue: true,
      maxRetentionCount: 10,
      lastBackupAt: null,
      lastBackupStatus: null,
      lastBackupMessage: null,
    },
    server: getDefaultServerSettings(),
  };
}

function normalizeServerSettings(
  raw: Partial<ServerSettings> | undefined,
  defaults: ServerSettings,
): ServerSettings {
  const portCandidate = Number(raw?.port);
  const port =
    Number.isInteger(portCandidate) && portCandidate >= 1 && portCandidate <= 65535
      ? portCandidate
      : defaults.port;

  const mode =
    raw?.mode === 'host' || raw?.mode === 'client' ? raw.mode : null;

  const allowedCidrs = Array.isArray(raw?.allowedCidrs)
    ? Array.from(
        new Set(
          raw.allowedCidrs
            .filter((c): c is string => typeof c === 'string')
            .map((c) => c.trim())
            .filter((c) => c !== ''),
        ),
      )
    : defaults.allowedCidrs;

  return {
    mode,
    lanEnabled: typeof raw?.lanEnabled === 'boolean' ? raw.lanEnabled : defaults.lanEnabled,
    port,
    bindAddress:
      typeof raw?.bindAddress === 'string' && raw.bindAddress.trim() !== ''
        ? raw.bindAddress.trim()
        : defaults.bindAddress,
    enableWebUI: typeof raw?.enableWebUI === 'boolean' ? raw.enableWebUI : defaults.enableWebUI,
    allowedCidrs,
    tls: {
      enabled: typeof raw?.tls?.enabled === 'boolean' ? raw.tls.enabled : defaults.tls.enabled,
      certPath: typeof raw?.tls?.certPath === 'string' ? raw.tls.certPath.trim() : undefined,
      keyPath: typeof raw?.tls?.keyPath === 'string' ? raw.tls.keyPath.trim() : undefined,
    },
    hostUrl: typeof raw?.hostUrl === 'string' ? normalizeHostUrl(raw.hostUrl) : '',
    authToken: typeof raw?.authToken === 'string' && raw.authToken.trim() !== '' ? raw.authToken.trim() : undefined,
  };
}

export function loadSettings(settingsPath: string): AppSettings {
  const defaults = getDefaultSettings();
  if (!fs.existsSync(settingsPath)) {
    return defaults;
  }

  try {
    const raw = fs.readFileSync(settingsPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppSettings> & { watchFolder?: string };

    let watchFolders: string[] = [];
    if (Array.isArray(parsed.watchFolders)) {
      watchFolders = parsed.watchFolders.filter((f): f is string => typeof f === 'string' && f.trim() !== '');
    } else if (typeof parsed.watchFolder === 'string' && parsed.watchFolder.trim() !== '') {
      watchFolders = [parsed.watchFolder.trim()];
    }

    return {
      watchFolders: Array.from(new Set(watchFolders)),
      backup: {
        ...defaults.backup,
        ...(parsed.backup ?? {}),
      },
      server: normalizeServerSettings(parsed.server, defaults.server),
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settingsPath: string, settings: AppSettings): AppSettings {
  const defaults = getDefaultSettings();
  const normalized: AppSettings = {
    ...settings,
    watchFolders: Array.from(
      new Set(settings.watchFolders.map((f) => f.trim()).filter((f) => f !== '')),
    ),
    backup: {
      ...defaults.backup,
      ...settings.backup,
    },
    server: normalizeServerSettings(settings.server, defaults.server),
  };
  fs.writeFileSync(settingsPath, JSON.stringify(normalized, null, 2), 'utf-8');
  return normalized;
}
