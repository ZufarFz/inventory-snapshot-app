import type { ElectronAPI } from '../../main/preload';
import type {
  AppMode,
  AuditTrailQueryResult,
  AuthLoginResponse,
  AuthSessionStatus,
  ComparisonResult,
  DiscoveredHost,
  FilterOptionsResult,
  ItemHistoryRow,
  RuntimeContextInfo,
  ServerLanStatus,
  SnapshotQueryFilters,
  SnapshotQueryResult,
  UploadedFileRecord,
  UserRecord,
  UserRole,
  WatchFolderFile,
} from '../../shared/types';
import { createWebStockTakeApi } from './webStockTakeApi';
import { createWebSystemAndGenreApi } from './webSystemAndGenreApi';
import { createWebTransport } from './webTransport';

export function createWebApi(): ElectronAPI {
  const {
    getToken,
    setToken,
    requestJson,
    downloadBinary,
    onDataChanged,
    onUploadProgress,
  } = createWebTransport();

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

    getFirewallStatus: async () => ({
      supported: false,
      blocked: false,
      allowed: true,
      exePath: '',
    }),

    repairFirewall: async () => {
      throw new Error('Perbaikan firewall hanya dapat dilakukan dari aplikasi desktop Host.');
    },

    pingHost: async (url: string) => {
      const clean = url.trim().replace(/\/+$/, '');
      const res = await fetch(`${clean}/api/ping`);
      if (!res.ok) {
        throw new Error(`Host tidak merespons (HTTP ${res.status})`);
      }
      return res.json();
    },

    openExternalUrl: async () => {},
    onDataChanged,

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
      if (getToken()) {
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
      return requestJson('/api/watch/upload-batch', { method: 'POST', body: form });
    },

    onUploadProgress,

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

    compareSnapshots: (
      fileIdA: number,
      fileIdB: number,
      codeOrSkuFilter?: string,
    ): Promise<ComparisonResult> =>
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

    ...createWebSystemAndGenreApi(requestJson),
    ...createWebStockTakeApi(requestJson, downloadBinary),
  };
}
