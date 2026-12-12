import type {
  AppMode,
  AppSettings,
  AuditTrailQueryResult,
  AuthLoginResponse,
  AuthSessionStatus,
  BackupFileInfo,
  ChangeLogQueryResult,
  ComparisonResult,
  DatabaseInfo,
  DataChangedEvent,
  DiscoveredHost,
  FilterOptionsResult,
  GenreImportPreview,
  GenreImportResult,
  GenreQueryResult,
  GenreReportFilter,
  GenreReportResult,
  ItemHistoryRow,
  LogsAuthStatus,
  RuntimeContextInfo,
  ServerLanStatus,
  SnapshotQueryFilters,
  SnapshotQueryResult,
  UpdateStatusEvent,
  UploadedFileRecord,
  UploadProgressEvent,
  UserRecord,
  UserRole,
  WatchFolderFile,
} from '../../shared/types';
import type { ElectronAPI } from '../../main/preload';

export function createWebApi(): ElectronAPI {
  // Hold session token strictly in memory (never localStorage/sessionStorage)
  let authToken: string | null = null;
  let ws: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempts = 0;

  const progressListeners = new Set<(event: UploadProgressEvent) => void>();
  const dataChangedListeners = new Set<(event: DataChangedEvent) => void>();

  const closeSocket = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) {
      try {
        ws.close();
      } catch {
        // Ignore
      }
      ws = null;
    }
  };

  const connectSocket = () => {
    closeSocket();
    if (!authToken || typeof window === 'undefined') return;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/api/ws?token=${encodeURIComponent(authToken)}`;

    try {
      const socket = new WebSocket(wsUrl);
      ws = socket;

      socket.onopen = () => {
        const wasReconnect = reconnectAttempts > 0;
        reconnectAttempts = 0;
        if (wasReconnect) {
          for (const listener of dataChangedListeners) {
            listener({
              type: 'data:changed',
              scope: 'snapshots',
              timestamp: new Date().toISOString(),
            });
          }
        }
      };

      socket.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as {
            type?: string;
            payload?: UploadProgressEvent;
            scope?: DataChangedEvent['scope'];
            timestamp?: string;
          };
          if (msg.type === 'upload:progress' && msg.payload) {
            for (const listener of progressListeners) {
              listener(msg.payload);
            }
          } else if (msg.type === 'data:changed' && msg.scope) {
            const event: DataChangedEvent = {
              type: 'data:changed',
              scope: msg.scope,
              timestamp: msg.timestamp ?? new Date().toISOString(),
            };
            for (const listener of dataChangedListeners) {
              listener(event);
            }
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      socket.onclose = () => {
        if (!authToken) return;
        reconnectAttempts += 1;
        const delayMs = Math.min(15000, 2000 * Math.pow(1.5, Math.min(reconnectAttempts, 5)));
        reconnectTimer = setTimeout(connectSocket, delayMs);
      };

      socket.onerror = () => {
        // Handled by onclose
      };
    } catch {
      // Ignore WS init failures
    }
  };

  const setToken = (token: string | null) => {
    authToken = token;
    if (token) {
      connectSocket();
    } else {
      closeSocket();
    }
  };

  async function requestJson<T>(
    url: string,
    init?: RequestInit & { skipAuth?: boolean },
  ): Promise<T> {
    const headers = new Headers(init?.headers ?? {});
    if (!init?.skipAuth && authToken) {
      headers.set('Authorization', `Bearer ${authToken}`);
    }
    if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(url, {
      ...init,
      headers,
    });

    if (res.status === 401 && !init?.skipAuth) {
      setToken(null);
    }

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body?.error) msg = body.error;
      } catch {
        // Ignore
      }
      throw new Error(msg);
    }

    return (await res.json()) as T;
  }

  async function downloadBinary(url: string, body: unknown, fallbackFileName: string) {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (authToken) {
      headers.set('Authorization', `Bearer ${authToken}`);
    }
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      let msg = `Gagal export data (HTTP ${res.status})`;
      try {
        const errBody = (await res.json()) as { error?: string };
        if (errBody?.error) msg = errBody.error;
      } catch {
        // Ignore
      }
      throw new Error(msg);
    }
    const count = Number(res.headers.get('X-Export-Count') ?? '0');
    const fileName = res.headers.get('X-Export-Filename') || fallbackFileName;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
    return { savedPath: `Download Browser (${fileName})`, count };
  }

  return {
    getRuntimeContext: async (): Promise<RuntimeContextInfo> => ({
      runtime: 'web',
      mode: 'client',
      needsModeSelection: false,
      hostUrl: typeof window !== 'undefined' ? window.location.origin : '',
      isPackaged: false,
    }),

    setAppMode: async (_mode: Exclude<AppMode, null>) => {
      throw new Error('Pengaturan mode Host/Client hanya tersedia pada aplikasi desktop.');
    },

    getLanStatus: async (): Promise<ServerLanStatus> => {
      const info = await requestJson<{ lanStatus: ServerLanStatus }>('/api/info');
      return info.lanStatus;
    },

    toggleLanServer: async () => {
      throw new Error('Toggle Akses LAN hanya dapat diubah dari aplikasi desktop Host.');
    },

    scanLanHosts: (): Promise<DiscoveredHost[]> => requestJson('/api/discovery/hosts'),

    pingHost: async (url: string) => {
      const clean = url.trim().replace(/\/+$/, '');
      const target = clean || '';
      const res = await fetch(`${target}/api/ping`);
      if (!res.ok) {
        throw new Error(`Host tidak merespons (HTTP ${res.status})`);
      }
      return res.json();
    },

    openExternalUrl: async () => {
      // No window.open in browser adapter per environment guidelines
    },

    onDataChanged: (cb) => {
      dataChangedListeners.add(cb);
      return () => {
        dataChangedListeners.delete(cb);
      };
    },

    getAuthStatus: (): Promise<AuthSessionStatus> => requestJson('/api/auth/status'),

    setupFirstAdmin: async (username: string, password: string): Promise<AuthLoginResponse> => {
      const res = await requestJson<AuthLoginResponse>('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
        skipAuth: true,
      });
      setToken(res.token);
      return res;
    },

    loginUser: async (username: string, password: string): Promise<AuthLoginResponse> => {
      const res = await requestJson<AuthLoginResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
        skipAuth: true,
      });
      setToken(res.token);
      return res;
    },

    logoutUser: async () => {
      if (authToken) {
        try {
          await requestJson('/api/auth/logout', { method: 'POST' });
        } catch {
          // Ignore logout errors
        }
      }
      setToken(null);
    },

    listUsers: (): Promise<UserRecord[]> => requestJson('/api/users'),

    createUser: (username: string, password: string, role: UserRole): Promise<UserRecord> =>
      requestJson('/api/users', {
        method: 'POST',
        body: JSON.stringify({ username, password, role }),
      }),

    resetUserPassword: async (userId: number, newPassword: string): Promise<void> => {
      await requestJson(`/api/users/${userId}/password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
    },

    deleteUser: async (userId: number): Promise<void> => {
      await requestJson(`/api/users/${userId}`, { method: 'DELETE' });
    },

    queryAuditTrail: (
      search?: string,
      action?: string,
      page = 1,
      pageSize = 50,
    ): Promise<AuditTrailQueryResult> => {
      const qs = new URLSearchParams({
        search: search ?? '',
        action: action ?? '',
        page: String(page),
        pageSize: String(pageSize),
      });
      return requestJson(`/api/audit?${qs.toString()}`);
    },

    scanWatchFolder: (): Promise<WatchFolderFile[]> => requestJson('/api/watch/scan'),

    uploadFile: (filePath: string): Promise<UploadedFileRecord> =>
      requestJson('/api/watch/upload-from-host', {
        method: 'POST',
        body: JSON.stringify({ filePath }),
      }),

    uploadBatch: (filePaths: string[]) =>
      requestJson('/api/watch/upload-from-host', {
        method: 'POST',
        body: JSON.stringify({ filePaths }),
      }),

    uploadPickedOrBrowserFiles: async (files?: File[]) => {
      if (!files || files.length === 0) return null;
      const form = new FormData();
      const modifiedList: number[] = [];
      for (const file of files) {
        form.append('files', file, file.name);
        modifiedList.push(file.lastModified || Date.now());
      }
      form.append('dateModifiedList', JSON.stringify(modifiedList));
      return requestJson('/api/watch/upload-batch', {
        method: 'POST',
        body: form,
      });
    },

    onUploadProgress: (cb) => {
      progressListeners.add(cb);
      return () => {
        progressListeners.delete(cb);
      };
    },

    listUploadedFiles: (): Promise<UploadedFileRecord[]> => requestJson('/api/files'),

    searchFileDateTags: (query: string): Promise<string[]> =>
      requestJson(`/api/files/date-tags?q=${encodeURIComponent(query)}`),

    querySnapshots: (filters: SnapshotQueryFilters): Promise<SnapshotQueryResult> =>
      requestJson('/api/snapshots/query', {
        method: 'POST',
        body: JSON.stringify(filters),
      }),

    getFilterOptions: (): Promise<FilterOptionsResult> =>
      requestJson('/api/snapshots/filter-options'),

    exportSnapshots: (filters) =>
      downloadBinary(
        '/api/snapshots/export',
        { ...filters, format: 'xlsx' },
        `snapshot_export_${new Date().toISOString().slice(0, 10)}.xlsx`,
      ),

    getItemHistory: (codeOrSku: string): Promise<ItemHistoryRow[]> =>
      requestJson(`/api/history/item?q=${encodeURIComponent(codeOrSku)}`),

    compareSnapshots: (fileIdA: number, fileIdB: number, codeOrSkuFilter?: string): Promise<ComparisonResult> =>
      requestJson('/api/compare', {
        method: 'POST',
        body: JSON.stringify({ fileIdA, fileIdB, codeOrSkuFilter }),
      }),

    exportComparison: (fileIdA: number, fileIdB: number, codeOrSkuFilter?: string) =>
      downloadBinary(
        '/api/compare/export',
        { fileIdA, fileIdB, codeOrSkuFilter, format: 'xlsx' },
        `perbandingan_snapshot_${new Date().toISOString().slice(0, 10)}.xlsx`,
      ),

    getSettings: (): Promise<AppSettings> => requestJson('/api/settings'),

    saveSettings: (settings: AppSettings): Promise<AppSettings> =>
      requestJson('/api/settings', {
        method: 'POST',
        body: JSON.stringify(settings),
      }),

    pickFolder: async () => null,

    getDatabaseInfo: async (): Promise<DatabaseInfo> => {
      const info = await requestJson<{ dbInfo: DatabaseInfo }>('/api/info');
      return info.dbInfo;
    },

    openDataFolder: async () => {
      // Desktop Host only
    },

    runManualBackup: (): Promise<{ backupFile: BackupFileInfo; settings: AppSettings }> =>
      requestJson('/api/backup/run', { method: 'POST' }),

    listBackups: (): Promise<BackupFileInfo[]> => requestJson('/api/backup/list'),

    previewGenreImport: async (browserFile?: File): Promise<GenreImportPreview | null> => {
      if (!browserFile) return null;
      const form = new FormData();
      form.append('file', browserFile, browserFile.name);
      return requestJson('/api/genre/preview-import', {
        method: 'POST',
        body: form,
      });
    },

    confirmGenreImport: (filePath: string, fileName?: string): Promise<GenreImportResult> =>
      requestJson('/api/genre/confirm-import', {
        method: 'POST',
        body: JSON.stringify({ filePath, fileName }),
      }),

    queryGenreMappings: (
      search?: string,
      kelompok?: string,
      page = 1,
      pageSize = 50,
    ): Promise<GenreQueryResult> => {
      const qs = new URLSearchParams({
        search: search ?? '',
        kelompok: kelompok ?? '',
        page: String(page),
        pageSize: String(pageSize),
      });
      return requestJson(`/api/genre?${qs.toString()}`);
    },

    getGenreReport: (filter: GenreReportFilter): Promise<GenreReportResult> =>
      requestJson('/api/report/genre', {
        method: 'POST',
        body: JSON.stringify(filter),
      }),

    getLogsAuthStatus: (): Promise<LogsAuthStatus> => requestJson('/api/logs/auth-status'),

    setupLogsAuth: (username: string, password: string): Promise<LogsAuthStatus> =>
      requestJson('/api/logs/setup', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }),

    loginLogs: (username: string, password: string): Promise<LogsAuthStatus> =>
      requestJson('/api/logs/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }),

    logoutLogs: (): Promise<LogsAuthStatus> => requestJson('/api/logs/auth-status'),

    changeLogsPassword: (
      currentPassword: string,
      newUsername: string,
      newPassword: string,
    ): Promise<LogsAuthStatus> =>
      requestJson('/api/logs/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newUsername, newPassword }),
      }),

    queryChangeLogs: (
      search?: string,
      actionType?: string,
      page = 1,
      pageSize = 50,
    ): Promise<ChangeLogQueryResult> => {
      const qs = new URLSearchParams({
        search: search ?? '',
        actionType: actionType ?? '',
        page: String(page),
        pageSize: String(pageSize),
      });
      return requestJson(`/api/logs?${qs.toString()}`);
    },

    checkForUpdates: async () => {
      // Desktop only
    },

    quitAndInstallUpdate: async () => {
      // Desktop only
    },

    onUpdateStatus: (_cb: (event: UpdateStatusEvent) => void) => () => {},

    getAppVersion: async (): Promise<string> => {
      const data = await requestJson<{ version: string }>('/api/app/version');
      return data.version;
    },
  };
}
