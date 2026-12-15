import { DatabaseSync } from 'node:sqlite';
import type {
  AuditTrailQueryResult,
  ChangeLogQueryResult,
  ComparisonResult,
  DatabaseInfo,
  FilterOptionsResult,
  GenreImportPreview,
  GenreQueryResult,
  GenreReportFilter,
  GenreReportResult,
  InventorySnapshotRow,
  ItemHistoryRow,
  SnapshotQueryFilters,
  SnapshotQueryResult,
  StockTakeCompareResult,
  StockTakeScanRecord,
  StockTakeScanResult,
  StockTakeSession,
  UploadedFileRecord,
  UserRecord,
  UserRole,
} from '../shared/types';
import * as authRepo from './db/authRepo';
import * as compareRepo from './db/compareRepo';
import * as filesRepo from './db/filesRepo';
import * as genreRepo from './db/genreRepo';
import * as logsRepo from './db/logsRepo';
import { backupDatabaseToFile, getDatabaseInfo, initializeDatabaseSchema } from './db/schema';
import * as sessionsRepo from './db/sessionsRepo';
import * as snapshotsRepo from './db/snapshotsRepo';
import * as stockTakeRepo from './db/stockTakeRepo';
import type { SnapshotInsertRow, UpsertFileInput } from './db/types';

export type { SnapshotInsertRow, UpsertFileInput };

export class SnapshotDatabase {
  public readonly db: DatabaseSync;
  public readonly dbPath: string;
  public readonly dataDir: string;

  constructor(dbPath: string, dataDir: string) {
    this.dbPath = dbPath;
    this.dataDir = dataDir;
    this.db = new DatabaseSync(dbPath);
    initializeDatabaseSchema(this.db);
  }

  close(): void {
    this.db.close();
  }

  getUploadedFiles(): UploadedFileRecord[] {
    return filesRepo.getUploadedFiles(this.db);
  }

  searchFileDateTags(query: string): string[] {
    return filesRepo.searchFileDateTags(this.db, query);
  }

  getUploadedFileById(id: number): UploadedFileRecord | undefined {
    return filesRepo.getUploadedFileById(this.db, id);
  }

  getUploadedFileByName(fileName: string): UploadedFileRecord | undefined {
    return filesRepo.getUploadedFileByName(this.db, fileName);
  }

  upsertSnapshotFile(
    fileMeta: UpsertFileInput,
    rows: SnapshotInsertRow[],
    onProgress?: (processed: number, total: number) => void,
  ): UploadedFileRecord {
    return filesRepo.upsertSnapshotFile(this.db, fileMeta, rows, onProgress);
  }

  querySnapshots(filters: SnapshotQueryFilters): SnapshotQueryResult {
    return snapshotsRepo.querySnapshots(this.db, filters);
  }

  exportFilteredSnapshots(
    filters: Omit<SnapshotQueryFilters, 'page' | 'pageSize'>,
    limit = 200000,
  ): InventorySnapshotRow[] {
    return snapshotsRepo.exportFilteredSnapshots(this.db, filters, limit);
  }

  getFilterOptions(): FilterOptionsResult {
    return snapshotsRepo.getFilterOptions(this.db);
  }

  getItemHistory(codeOrSku: string): ItemHistoryRow[] {
    return snapshotsRepo.getItemHistory(this.db, codeOrSku);
  }

  compareSnapshots(fileIdA: number, fileIdB: number, codeOrSkuFilter?: string): ComparisonResult {
    return compareRepo.compareSnapshots(this.db, fileIdA, fileIdB, codeOrSkuFilter);
  }

  getDatabaseInfo(): DatabaseInfo {
    return getDatabaseInfo(this.db, this.dbPath, this.dataDir);
  }

  backupToFile(destFilePath: string): void {
    backupDatabaseToFile(this.db, destFilePath);
  }

  previewGenreImport(
    fileName: string,
    filePath: string,
    incomingItems: Array<{ genre: string; kelompok: string }>,
  ): GenreImportPreview {
    return genreRepo.previewGenreImport(this.db, fileName, filePath, incomingItems);
  }

  replaceGenreMappings(items: Array<{ genre: string; kelompok: string }>): {
    totalGenres: number;
    totalGroups: number;
    updatedAt: string;
  } {
    return genreRepo.replaceGenreMappings(this.db, items);
  }

  queryGenreMappings(
    search?: string,
    kelompok?: string,
    page = 1,
    pageSize = 50,
  ): GenreQueryResult {
    return genreRepo.queryGenreMappings(this.db, search, kelompok, page, pageSize);
  }

  getGenreReport(filter: GenreReportFilter): GenreReportResult {
    return genreRepo.getGenreReport(this.db, filter);
  }

  changeAdminPassword(currentPassword: string, newUsername: string, newPassword: string): boolean {
    return authRepo.changeAdminPassword(this.db, currentPassword, newUsername, newPassword);
  }

  hasAnyUsers(): boolean {
    return authRepo.hasAnyUsers(this.db);
  }

  setupFirstAdminUser(username: string, password: string): UserRecord {
    return authRepo.setupFirstAdminUser(this.db, username, password);
  }

  createUser(username: string, password: string, role: UserRole = 'operator'): UserRecord {
    return authRepo.createUser(this.db, username, password, role);
  }

  getUserById(id: number): UserRecord | undefined {
    return authRepo.getUserById(this.db, id);
  }

  listUsers(): UserRecord[] {
    return authRepo.listUsers(this.db);
  }

  updateUserPassword(userId: number, newPassword: string): void {
    authRepo.updateUserPassword(this.db, userId, newPassword);
  }

  deleteUser(userId: number): void {
    authRepo.deleteUser(this.db, userId);
  }

  verifyUserCredentials(
    username: string,
    password: string,
  ): { id: number; username: string; role: UserRole } | null {
    return authRepo.verifyUserCredentials(this.db, username, password);
  }

  createSession(userId: number, ttlMs = 12 * 60 * 60 * 1000): { token: string; expiresAt: number } {
    return sessionsRepo.createSession(this.db, userId, ttlMs);
  }

  getSessionByToken(rawToken: string): {
    userId: number;
    username: string;
    role: UserRole;
    expiresAt: number;
  } | null {
    return sessionsRepo.getSessionByToken(this.db, rawToken);
  }

  deleteSession(rawToken: string): void {
    sessionsRepo.deleteSession(this.db, rawToken);
  }

  pruneExpiredSessions(): void {
    sessionsRepo.pruneExpiredSessions(this.db);
  }

  recordAudit(entry: {
    userId?: number | null;
    username?: string | null;
    action: string;
    detail?: string | null;
    clientIp?: string | null;
  }): void {
    logsRepo.recordAudit(this.db, entry);
  }

  queryAuditTrail(
    search?: string,
    action?: string,
    page = 1,
    pageSize = 50,
  ): AuditTrailQueryResult {
    return logsRepo.queryAuditTrail(this.db, search, action, page, pageSize);
  }

  queryChangeLogs(
    search?: string,
    actionType?: string,
    page = 1,
    pageSize = 50,
  ): ChangeLogQueryResult {
    return logsRepo.queryChangeLogs(this.db, search, actionType, page, pageSize);
  }

  getActiveStockTake(): StockTakeSession | null {
    return stockTakeRepo.getActiveStockTake(this.db);
  }

  listStockTakes(): StockTakeSession[] {
    return stockTakeRepo.listStockTakes(this.db);
  }

  createStockTake(
    uploadedFileId: number,
    title?: string | null,
    createdBy?: string | null,
  ): StockTakeSession {
    return stockTakeRepo.createStockTake(this.db, uploadedFileId, title, createdBy);
  }

  closeStockTake(id: number): StockTakeSession {
    return stockTakeRepo.closeStockTake(this.db, id);
  }

  reopenStockTake(id: number): StockTakeSession {
    return stockTakeRepo.reopenStockTake(this.db, id);
  }

  recordStockTakeScan(
    stockTakeId: number,
    barcode: string,
    scannedBy?: string | null,
  ): StockTakeScanResult {
    return stockTakeRepo.recordStockTakeScan(this.db, stockTakeId, barcode, scannedBy);
  }

  listStockTakeScans(stockTakeId: number, limit = 100): StockTakeScanRecord[] {
    return stockTakeRepo.listStockTakeScans(this.db, stockTakeId, limit);
  }

  deleteStockTakeScan(scanId: number): StockTakeSession {
    return stockTakeRepo.deleteStockTakeScan(this.db, scanId);
  }

  compareStockTake(
    stockTakeId: number,
    options?: {
      statusFilter?: 'all' | 'matched' | 'missing' | 'mine';
      search?: string;
      scannedBy?: string | null;
      page?: number;
      pageSize?: number;
    },
  ): StockTakeCompareResult {
    return stockTakeRepo.compareStockTake(this.db, stockTakeId, options);
  }

  getStockTakeExportRows(
    stockTakeId: number,
    options?: {
      statusFilter?: 'all' | 'matched' | 'missing' | 'mine';
      search?: string;
      scannedBy?: string | null;
    },
  ): stockTakeRepo.StockTakeExportRow[] {
    return stockTakeRepo.getStockTakeExportRows(this.db, stockTakeId, options);
  }
}
