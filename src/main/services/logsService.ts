import type { ChangeLogQueryResult, LogsAuthStatus } from '../../shared/types';
import type { SnapshotDatabase } from '../database';

export interface LogsSessionState {
  authenticated: boolean;
  username: string | null;
}

export function getLogsAuthStatus(
  db: SnapshotDatabase,
  session: LogsSessionState,
): LogsAuthStatus {
  return {
    isConfigured: db.hasAdminAuth() || db.hasAnyUsers(),
    isAuthenticated: session.authenticated,
    username: session.username,
  };
}

export function setupLogsAuth(
  db: SnapshotDatabase,
  username: string,
  password: string,
): LogsAuthStatus {
  db.setupAdminAuth(username, password);
  return {
    isConfigured: true,
    isAuthenticated: true,
    username: username.trim(),
  };
}

export function loginLogs(
  db: SnapshotDatabase,
  username: string,
  password: string,
): LogsAuthStatus {
  const ok = db.verifyAdminAuth(username, password);
  if (!ok) {
    throw new Error('Username atau password salah.');
  }
  return {
    isConfigured: true,
    isAuthenticated: true,
    username: username.trim(),
  };
}

export function changeLogsPassword(
  db: SnapshotDatabase,
  authenticated: boolean,
  currentPassword: string,
  newUsername: string,
  newPassword: string,
): LogsAuthStatus {
  if (!authenticated) {
    throw new Error('Akses ditolak.');
  }
  const ok = db.changeAdminPassword(currentPassword, newUsername, newPassword);
  if (!ok) {
    throw new Error('Password saat ini salah.');
  }
  return {
    isConfigured: true,
    isAuthenticated: true,
    username: newUsername.trim(),
  };
}

export function queryChangeLogs(
  db: SnapshotDatabase,
  authenticated: boolean,
  search?: string,
  actionType?: string,
  page?: number,
  pageSize?: number,
): ChangeLogQueryResult {
  if (!authenticated) {
    throw new Error('Akses ditolak: silakan login terlebih dahulu.');
  }
  return db.queryChangeLogs(search, actionType, page, pageSize);
}
