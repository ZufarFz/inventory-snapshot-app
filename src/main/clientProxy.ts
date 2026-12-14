import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';
import type {
  AppSettings,
  AuditTrailQueryResult,
  AuthLoginResponse,
  AuthSessionStatus,
  BackupFileInfo,
  ChangeLogQueryResult,
  ComparisonResult,
  DatabaseInfo,
  DataChangedEvent,
  FilterOptionsResult,
  GenreImportPreview,
  GenreImportResult,
  GenreQueryResult,
  GenreReportFilter,
  GenreReportResult,
  ItemHistoryRow,
  LogsAuthStatus,
  ServerLanStatus,
  SnapshotQueryFilters,
  SnapshotQueryResult,
  UploadedFileRecord,
  UploadProgressEvent,
  UserRecord,
  UserRole,
  WatchFolderFile,
} from '../shared/types';
import { normalizeHostUrl } from '../shared/url';

export class RemoteHostClient {
  private hostUrl = '';
  private token: string | null = null;
  private ws: WebSocket | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private closed = false;

  constructor(
    private readonly onProgress: (event: UploadProgressEvent) => void,
    private readonly onDataChanged: (event: DataChangedEvent) => void,
  ) {}

  configure(hostUrl: string, token?: string): void {
    const clean = normalizeHostUrl(hostUrl);
    const changed = clean !== this.hostUrl;
    this.hostUrl = clean;
    if (token !== undefined) {
      this.token = token || null;
    }
    if (changed || !this.ws) {
      this.reconnectWs();
    }
  }

  setToken(token: string | null): void {
    this.token = token;
    this.reconnectWs();
  }

  getToken(): string | null {
    return this.token;
  }

  getHostUrl(): string {
    return this.hostUrl;
  }

  close(): void {
    this.closed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }

  private reconnectWs(): void {
    if (this.closed) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }

    if (!this.hostUrl || !this.token) return;

    try {
      const wsBase = this.hostUrl.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
      const wsUrl = `${wsBase}/api/ws?token=${encodeURIComponent(this.token)}`;
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString('utf-8')) as {
            type?: string;
            payload?: UploadProgressEvent;
            scope?: DataChangedEvent['scope'];
            timestamp?: string;
          };
          if (msg.type === 'upload:progress' && msg.payload) {
            this.onProgress(msg.payload);
          } else if (msg.type === 'data:changed' && msg.scope) {
            this.onDataChanged({
              type: 'data:changed',
              scope: msg.scope,
              timestamp: msg.timestamp ?? new Date().toISOString(),
            });
          }
        } catch {
          // Ignore malformed WS message
        }
      });

      ws.on('close', () => {
        if (!this.closed && this.token && this.hostUrl) {
          this.reconnectTimer = setTimeout(() => {
            this.reconnectWs();
          }, 3000);
        }
      });

      ws.on('error', () => {
        // Handled by close reconnect
      });
    } catch {
      // Ignore WS init error
    }
  }

  private ensureHostUrl(): string {
    if (!this.hostUrl) {
      throw new Error('URL Host belum diatur. Silakan isi alamat Host di Pengaturan.');
    }
    return this.hostUrl;
  }

  private async requestJson<T>(
    endpoint: string,
    init?: RequestInit & { skipAuth?: boolean },
  ): Promise<T> {
    const base = this.ensureHostUrl();
    const headers = new Headers(init?.headers ?? {});
    if (!init?.skipAuth && this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }
    if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(`${base}${endpoint}`, {
      ...init,
      headers,
    });

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body?.error) msg = body.error;
      } catch {
        // Ignore JSON parse failure
      }
      throw new Error(msg);
    }

    return (await res.json()) as T;
  }

  async ping(customUrl?: string): Promise<{ name: string; version: string; mode: string; lanEnabled: boolean }> {
    const target = (customUrl ?? this.ensureHostUrl()).trim().replace(/\/+$/, '');
    const res = await fetch(`${target}/api/ping`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      throw new Error(`Host tidak merespons (HTTP ${res.status})`);
    }
    return (await res.json()) as { name: string; version: string; mode: string; lanEnabled: boolean };
  }

  async getAuthStatus(): Promise<AuthSessionStatus> {
    if (!this.hostUrl) {
      return { hasUsers: true, authenticated: false, user: null, hostUnreachable: true };
    }
    try {
      return await this.requestJson<AuthSessionStatus>('/api/auth/status', {
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      return { hasUsers: true, authenticated: false, user: null, hostUnreachable: true };
    }
  }

  async setupAdmin(username: string, password: string): Promise<AuthLoginResponse> {
    const res = await this.requestJson<AuthLoginResponse>('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
      skipAuth: true,
    });
    this.setToken(res.token);
    return res;
  }

  async login(username: string, password: string): Promise<AuthLoginResponse> {
    const res = await this.requestJson<AuthLoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
      skipAuth: true,
    });
    this.setToken(res.token);
    return res;
  }

  async logout(): Promise<void> {
    if (this.token && this.hostUrl) {
      try {
        await this.requestJson('/api/auth/logout', { method: 'POST' });
      } catch {
        // Ignore network error on logout
      }
    }
    this.setToken(null);
  }

  listUsers(): Promise<UserRecord[]> {
    return this.requestJson<UserRecord[]>('/api/users');
  }

  createUser(username: string, password: string, role: UserRole): Promise<UserRecord> {
    return this.requestJson<UserRecord>('/api/users', {
      method: 'POST',
      body: JSON.stringify({ username, password, role }),
    });
  }

  resetUserPassword(userId: number, newPassword: string): Promise<{ ok: boolean }> {
    return this.requestJson<{ ok: boolean }>(`/api/users/${userId}/password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  }

  deleteUser(userId: number): Promise<{ ok: boolean }> {
    return this.requestJson<{ ok: boolean }>(`/api/users/${userId}`, {
      method: 'DELETE',
    });
  }

  queryAuditTrail(
    search?: string,
    action?: string,
    page = 1,
    pageSize = 50,
  ): Promise<AuditTrailQueryResult> {
    const qs = new URLSearchParams({
      search: search ?? '',
      action: action ?? '',
      page: String(page),
      pageSize: String(pageSize),
    });
    return this.requestJson<AuditTrailQueryResult>(`/api/audit?${qs.toString()}`);
  }

  scanWatchFolder(): Promise<WatchFolderFile[]> {
    return this.requestJson<WatchFolderFile[]>('/api/watch/scan');
  }

  uploadHostFile(filePath: string): Promise<UploadedFileRecord> {
    return this.requestJson<UploadedFileRecord>('/api/watch/upload-from-host', {
      method: 'POST',
      body: JSON.stringify({ filePath }),
    });
  }

  uploadHostBatch(
    filePaths: string[],
  ): Promise<{ uploaded: UploadedFileRecord[]; failed: Array<{ filePath: string; error: string }> }> {
    return this.requestJson('/api/watch/upload-from-host', {
      method: 'POST',
      body: JSON.stringify({ filePaths }),
    });
  }

  async uploadLocalFiles(
    localPaths: string[],
  ): Promise<{ uploaded: UploadedFileRecord[]; failed: Array<{ filePath: string; error: string }> }> {
    const base = this.ensureHostUrl();
    const form = new FormData();
    for (const fp of localPaths) {
      const buf = fs.readFileSync(fp);
      const blob = new Blob([buf]);
      form.append('files', blob, path.basename(fp));
    }

    const headers = new Headers();
    if (this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }

    const res = await fetch(`${base}/api/watch/upload-batch`, {
      method: 'POST',
      headers,
      body: form,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error ?? `Gagal upload file (HTTP ${res.status})`);
    }
    return (await res.json()) as {
      uploaded: UploadedFileRecord[];
      failed: Array<{ filePath: string; error: string }>;
    };
  }

  listUploadedFiles(): Promise<UploadedFileRecord[]> {
    return this.requestJson<UploadedFileRecord[]>('/api/files');
  }

  searchFileDateTags(query: string): Promise<string[]> {
    return this.requestJson<string[]>(`/api/files/date-tags?q=${encodeURIComponent(query)}`);
  }

  querySnapshots(filters: SnapshotQueryFilters): Promise<SnapshotQueryResult> {
    return this.requestJson<SnapshotQueryResult>('/api/snapshots/query', {
      method: 'POST',
      body: JSON.stringify(filters),
    });
  }

  getFilterOptions(): Promise<FilterOptionsResult> {
    return this.requestJson<FilterOptionsResult>('/api/snapshots/filter-options');
  }

  async exportSnapshotsBuffer(
    filters: Omit<SnapshotQueryFilters, 'page' | 'pageSize'>,
    format: 'xlsx' | 'csv',
  ): Promise<{ buffer: Buffer; count: number }> {
    const base = this.ensureHostUrl();
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`);
    const res = await fetch(`${base}/api/snapshots/export`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...filters, format }),
    });
    if (!res.ok) {
      throw new Error(`Gagal export snapshot (HTTP ${res.status})`);
    }
    const count = Number(res.headers.get('X-Export-Count') ?? '0');
    const arrayBuf = await res.arrayBuffer();
    return { buffer: Buffer.from(arrayBuf), count };
  }

  getItemHistory(codeOrSku: string): Promise<ItemHistoryRow[]> {
    return this.requestJson<ItemHistoryRow[]>(`/api/history/item?q=${encodeURIComponent(codeOrSku)}`);
  }

  compareSnapshots(
    fileIdA: number,
    fileIdB: number,
    codeOrSkuFilter?: string,
  ): Promise<ComparisonResult> {
    return this.requestJson<ComparisonResult>('/api/compare', {
      method: 'POST',
      body: JSON.stringify({ fileIdA, fileIdB, codeOrSkuFilter }),
    });
  }

  async exportComparisonBuffer(
    fileIdA: number,
    fileIdB: number,
    codeOrSkuFilter: string | undefined,
    format: 'xlsx' | 'csv',
  ): Promise<{ buffer: Buffer; count: number }> {
    const base = this.ensureHostUrl();
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`);
    const res = await fetch(`${base}/api/compare/export`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ fileIdA, fileIdB, codeOrSkuFilter, format }),
    });
    if (!res.ok) {
      throw new Error(`Gagal export perbandingan (HTTP ${res.status})`);
    }
    const count = Number(res.headers.get('X-Export-Count') ?? '0');
    const arrayBuf = await res.arrayBuffer();
    return { buffer: Buffer.from(arrayBuf), count };
  }

  getRemoteSettings(): Promise<AppSettings> {
    return this.requestJson<AppSettings>('/api/settings');
  }

  saveRemoteSettings(settings: AppSettings): Promise<AppSettings> {
    return this.requestJson<AppSettings>('/api/settings', {
      method: 'POST',
      body: JSON.stringify(settings),
    });
  }

  async getInfo(): Promise<{ dbInfo: DatabaseInfo; version: string; lanStatus: ServerLanStatus }> {
    return this.requestJson('/api/info');
  }

  runManualBackup(): Promise<{ backupFile: BackupFileInfo; settings: AppSettings }> {
    return this.requestJson('/api/backup/run', { method: 'POST' });
  }

  listBackups(): Promise<BackupFileInfo[]> {
    return this.requestJson<BackupFileInfo[]>('/api/backup/list');
  }

  async previewGenreFromLocalFile(localPath: string): Promise<GenreImportPreview> {
    const base = this.ensureHostUrl();
    const form = new FormData();
    const buf = fs.readFileSync(localPath);
    form.append('file', new Blob([buf]), path.basename(localPath));
    const headers = new Headers();
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`);
    const res = await fetch(`${base}/api/genre/preview-import`, {
      method: 'POST',
      headers,
      body: form,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error ?? `Gagal membaca file genre (HTTP ${res.status})`);
    }
    return (await res.json()) as GenreImportPreview;
  }

  confirmGenreImport(filePath: string, fileName?: string): Promise<GenreImportResult> {
    return this.requestJson<GenreImportResult>('/api/genre/confirm-import', {
      method: 'POST',
      body: JSON.stringify({ filePath, fileName }),
    });
  }

  queryGenreMappings(
    search?: string,
    kelompok?: string,
    page = 1,
    pageSize = 50,
  ): Promise<GenreQueryResult> {
    const qs = new URLSearchParams({
      search: search ?? '',
      kelompok: kelompok ?? '',
      page: String(page),
      pageSize: String(pageSize),
    });
    return this.requestJson<GenreQueryResult>(`/api/genre?${qs.toString()}`);
  }

  getGenreReport(filter: GenreReportFilter): Promise<GenreReportResult> {
    return this.requestJson<GenreReportResult>('/api/report/genre', {
      method: 'POST',
      body: JSON.stringify(filter),
    });
  }

  getLogsAuthStatus(): Promise<LogsAuthStatus> {
    return this.requestJson<LogsAuthStatus>('/api/logs/auth-status');
  }

  setupLogsAuth(username: string, password: string): Promise<LogsAuthStatus> {
    return this.requestJson<LogsAuthStatus>('/api/logs/setup', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  }

  loginLogs(username: string, password: string): Promise<LogsAuthStatus> {
    return this.requestJson<LogsAuthStatus>('/api/logs/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  }

  changeLogsPassword(
    currentPassword: string,
    newUsername: string,
    newPassword: string,
  ): Promise<LogsAuthStatus> {
    return this.requestJson<LogsAuthStatus>('/api/logs/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newUsername, newPassword }),
    });
  }

  queryChangeLogs(
    search?: string,
    actionType?: string,
    page = 1,
    pageSize = 50,
  ): Promise<ChangeLogQueryResult> {
    const qs = new URLSearchParams({
      search: search ?? '',
      actionType: actionType ?? '',
      page: String(page),
      pageSize: String(pageSize),
    });
    return this.requestJson<ChangeLogQueryResult>(`/api/logs?${qs.toString()}`);
  }
}
