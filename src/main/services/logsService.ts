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
    isConfigured: db.hasAnyUsers(),
    isAuthenticated: session.authenticated,
    username: session.username,
  };
}

export function setupLogsAuth(
  db: SnapshotDatabase,
  username: string,
  password: string,
): LogsAuthStatus {
  const created = db.setupFirstAdminUser(username, password);
  return {
    isConfigured: true,
    isAuthenticated: true,
    username: created.username,
  };
}

export function loginLogs(
  db: SnapshotDatabase,
  username: string,
  password: string,
): LogsAuthStatus {
  const user = db.verifyUserCredentials(username, password);
  if (!user || user.role !== 'admin') {
    throw new Error('Username atau password salah.');
  }
  return {
    isConfigured: true,
    isAuthenticated: true,
    username: user.username,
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
