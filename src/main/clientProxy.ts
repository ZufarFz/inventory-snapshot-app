import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  BackupFileInfo,
  ChangeLogQueryResult,
  ComparisonResult,
  DatabaseInfo,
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
  StockTakeCompareResult,
  StockTakeScanRecord,
  StockTakeScanResult,
  StockTakeSession,
  UploadedFileRecord,
  WatchFolderFile,
} from '../shared/types';
import { AuthClientProxy } from './client/authClientProxy';

export class RemoteHostClient extends AuthClientProxy {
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

  uploadLocalFiles(
    localPaths: string[],
  ): Promise<{ uploaded: UploadedFileRecord[]; failed: Array<{ filePath: string; error: string }> }> {
    const form = new FormData();
    for (const fp of localPaths) {
      form.append('files', new Blob([fs.readFileSync(fp)]), path.basename(fp));
    }
    return this.uploadForm('/api/watch/upload-batch', form, 'Gagal upload file');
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

  exportSnapshotsBuffer(
    filters: Omit<SnapshotQueryFilters, 'page' | 'pageSize'>,
    format: 'xlsx' | 'csv',
  ): Promise<{ buffer: Buffer; count: number }> {
    return this.fetchBinaryExport(
      '/api/snapshots/export',
      { ...filters, format },
      'Gagal export snapshot',
    );
  }

  getItemHistory(codeOrSku: string): Promise<ItemHistoryRow[]> {
    return this.requestJson<ItemHistoryRow[]>(
      `/api/history/item?q=${encodeURIComponent(codeOrSku)}`,
    );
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

  exportComparisonBuffer(
    fileIdA: number,
    fileIdB: number,
    codeOrSkuFilter: string | undefined,
    format: 'xlsx' | 'csv',
  ): Promise<{ buffer: Buffer; count: number }> {
    return this.fetchBinaryExport(
      '/api/compare/export',
      { fileIdA, fileIdB, codeOrSkuFilter, format },
      'Gagal export perbandingan',
    );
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

  getInfo(): Promise<{ dbInfo: DatabaseInfo; version: string; lanStatus: ServerLanStatus }> {
    return this.requestJson('/api/info');
  }

  runManualBackup(): Promise<{ backupFile: BackupFileInfo; settings: AppSettings }> {
    return this.requestJson('/api/backup/run', { method: 'POST' });
  }

  listBackups(): Promise<BackupFileInfo[]> {
    return this.requestJson<BackupFileInfo[]>('/api/backup/list');
  }

  previewGenreFromLocalFile(localPath: string): Promise<GenreImportPreview> {
    const form = new FormData();
    form.append('file', new Blob([fs.readFileSync(localPath)]), path.basename(localPath));
    return this.uploadForm('/api/genre/preview-import', form, 'Gagal membaca file genre');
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

  getActiveStockTake(): Promise<StockTakeSession | null> {
    return this.requestJson<StockTakeSession | null>('/api/stock-take/active');
  }

  listStockTakes(): Promise<StockTakeSession[]> {
    return this.requestJson<StockTakeSession[]>('/api/stock-take');
  }

  createStockTake(uploadedFileId: number, title?: string): Promise<StockTakeSession> {
    return this.requestJson<StockTakeSession>('/api/stock-take', {
      method: 'POST',
      body: JSON.stringify({ uploadedFileId, title }),
    });
  }

  closeStockTake(stockTakeId: number): Promise<StockTakeSession> {
    return this.requestJson<StockTakeSession>(`/api/stock-take/${stockTakeId}/close`, {
      method: 'POST',
    });
  }

  reopenStockTake(stockTakeId: number): Promise<StockTakeSession> {
    return this.requestJson<StockTakeSession>(`/api/stock-take/${stockTakeId}/reopen`, {
      method: 'POST',
    });
  }

  scanStockTakeBarcode(stockTakeId: number, barcode: string): Promise<StockTakeScanResult> {
    return this.requestJson<StockTakeScanResult>(`/api/stock-take/${stockTakeId}/scan`, {
      method: 'POST',
      body: JSON.stringify({ barcode }),
    });
  }

  listStockTakeScans(stockTakeId: number, limit = 100): Promise<StockTakeScanRecord[]> {
    return this.requestJson<StockTakeScanRecord[]>(
      `/api/stock-take/${stockTakeId}/scans?limit=${limit}`,
    );
  }

  deleteStockTakeScan(scanId: number): Promise<StockTakeSession> {
    return this.requestJson<StockTakeSession>(`/api/stock-take/scans/${scanId}`, {
      method: 'DELETE',
    });
  }

  compareStockTake(
    stockTakeId: number,
    options?: {
      statusFilter?: 'all' | 'matched' | 'missing' | 'mine';
      search?: string;
      page?: number;
      pageSize?: number;
    },
  ): Promise<StockTakeCompareResult> {
    return this.requestJson<StockTakeCompareResult>(`/api/stock-take/${stockTakeId}/compare`, {
      method: 'POST',
      body: JSON.stringify(options ?? {}),
    });
  }

  exportStockTakeBuffer(
    stockTakeId: number,
    statusFilter: 'all' | 'matched' | 'missing' | 'mine',
    search: string | undefined,
    format: 'xlsx' | 'csv',
  ): Promise<{ buffer: Buffer; count: number }> {
    return this.fetchBinaryExport(
      `/api/stock-take/${stockTakeId}/export`,
      { statusFilter, search, format },
      'Gagal export hasil stock take',
    );
  }
}
