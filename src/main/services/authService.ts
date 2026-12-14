import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditTrailQueryResult,
  AuthLoginResponse,
  AuthSessionStatus,
  UserRecord,
  UserRole,
} from '../../shared/types';
import type { SnapshotDatabase } from '../database';

export function getAuthSessionStatus(
  db: SnapshotDatabase,
  token?: string | null,
): AuthSessionStatus {
  const hasUsers = db.hasAnyUsers();
  if (!token) {
    return { hasUsers, authenticated: false, user: null };
  }
  const session = db.getSessionByToken(token);
  if (!session) {
    return { hasUsers, authenticated: false, user: null };
  }
  return {
    hasUsers,
    authenticated: true,
    user: {
      id: session.userId,
      username: session.username,
      role: session.role,
    },
    expiresAt: session.expiresAt,
  };
}

export function setupInitialAdminAndLogin(
  db: SnapshotDatabase,
  username: string,
  password: string,
  clientIp?: string | null,
): AuthLoginResponse {
  const user = db.setupFirstAdminUser(username, password);
  const session = db.createSession(user.id);
  db.recordAudit({
    userId: user.id,
    username: user.username,
    action: 'SETUP_ADMIN',
    detail: 'Membuat akun admin awal',
    clientIp: clientIp ?? null,
  });
  return {
    token: session.token,
    expiresAt: session.expiresAt,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
    },
  };
}

export function loginWithCredentials(
  db: SnapshotDatabase,
  username: string,
  password: string,
  clientIp?: string | null,
): AuthLoginResponse {
  const verified = db.verifyUserCredentials(username, password);
  if (!verified) {
    db.recordAudit({
      username: username.trim(),
      action: 'LOGIN_FAILED',
      detail: 'Username atau password salah',
      clientIp: clientIp ?? null,
    });
    throw new Error('Username atau password salah.');
  }
  const session = db.createSession(verified.id);
  db.recordAudit({
    userId: verified.id,
    username: verified.username,
    action: 'LOGIN_SUCCESS',
    detail: `Role: ${verified.role}`,
    clientIp: clientIp ?? null,
  });
  return {
    token: session.token,
    expiresAt: session.expiresAt,
    user: verified,
  };
}

export function logoutByToken(
  db: SnapshotDatabase,
  token: string,
  clientIp?: string | null,
): void {
  const session = db.getSessionByToken(token);
  db.deleteSession(token);
  if (session) {
    db.recordAudit({
      userId: session.userId,
      username: session.username,
      action: 'LOGOUT',
      clientIp: clientIp ?? null,
    });
  }
}

export function listUsers(db: SnapshotDatabase): UserRecord[] {
  return db.listUsers();
}

export function createUserAccount(
  db: SnapshotDatabase,
  username: string,
  password: string,
  role: UserRole,
  actor?: { userId?: number; username?: string; clientIp?: string | null },
): UserRecord {
  const created = db.createUser(username, password, role);
  db.recordAudit({
    userId: actor?.userId ?? null,
    username: actor?.username ?? null,
    action: 'USER_CREATE',
    detail: `Membuat user ${created.username} (${created.role})`,
    clientIp: actor?.clientIp ?? null,
  });
  return created;
}

export function resetUserPassword(
  db: SnapshotDatabase,
  userId: number,
  newPassword: string,
  actor?: { userId?: number; username?: string; clientIp?: string | null },
): void {
  const target = db.getUserById(userId);
  if (!target) {
    throw new Error('User tidak ditemukan.');
  }
  db.updateUserPassword(userId, newPassword);
  db.recordAudit({
    userId: actor?.userId ?? null,
    username: actor?.username ?? null,
    action: 'USER_RESET_PASSWORD',
    detail: `Reset password user ${target.username}`,
    clientIp: actor?.clientIp ?? null,
  });
}

export function deleteUserAccount(
  db: SnapshotDatabase,
  userId: number,
  actor?: { userId?: number; username?: string; clientIp?: string | null },
): void {
  const target = db.getUserById(userId);
  db.deleteUser(userId);
  if (target) {
    db.recordAudit({
      userId: actor?.userId ?? null,
      username: actor?.username ?? null,
      action: 'USER_DELETE',
      detail: `Menghapus user ${target.username}`,
      clientIp: actor?.clientIp ?? null,
    });
  }
}

export function queryAuditTrail(
  db: SnapshotDatabase,
  search?: string,
  action?: string,
  page?: number,
  pageSize?: number,
): AuditTrailQueryResult {
  return db.queryAuditTrail(search, action, page, pageSize);
}

const BOOTSTRAP_FILE_NAME = 'installer-bootstrap.json';

export function discardInstallerAdminBootstrap(dataDir: string): void {
  const bootstrapPath = path.join(dataDir, BOOTSTRAP_FILE_NAME);
  try {
    if (fs.existsSync(bootstrapPath)) {
      fs.unlinkSync(bootstrapPath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export function applyInstallerAdminBootstrap(
  db: SnapshotDatabase,
  dataDir: string,
): boolean {
  const bootstrapPath = path.join(dataDir, BOOTSTRAP_FILE_NAME);
  if (!fs.existsSync(bootstrapPath)) {
    return false;
  }

  try {
    if (db.hasAnyUsers()) {
      return false;
    }

    const raw = fs.readFileSync(bootstrapPath, 'utf-8');
    const parsed = JSON.parse(raw) as { username?: unknown; password?: unknown };
    const username = typeof parsed.username === 'string' ? parsed.username.trim() : '';
    const password = typeof parsed.password === 'string' ? parsed.password : '';

    if (username.length < 3 || password.length < 4) {
      return false;
    }

    const user = db.setupFirstAdminUser(username, password);
    db.recordAudit({
      userId: user.id,
      username: user.username,
      action: 'SETUP_ADMIN',
      detail: 'Membuat akun admin awal dari installer',
      clientIp: '127.0.0.1',
    });
    return true;
  } catch {
    return false;
  } finally {
    discardInstallerAdminBootstrap(dataDir);
  }
}

