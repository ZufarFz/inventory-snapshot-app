import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { UserRole } from '../../shared/types';

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function pruneExpiredSessions(db: DatabaseSync): void {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
}

export function createSession(
  db: DatabaseSync,
  userId: number,
  ttlMs = 12 * 60 * 60 * 1000,
): { token: string; expiresAt: number } {
  pruneExpiredSessions(db);
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = Date.now() + ttlMs;
  const nowIso = new Date().toISOString();

  db
    .prepare(
      'INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    )
    .run(tokenHash, userId, expiresAt, nowIso);

  return { token: rawToken, expiresAt };
}

export function getSessionByToken(
  db: DatabaseSync,
  rawToken: string,
): {
  userId: number;
  username: string;
  role: UserRole;
  expiresAt: number;
} | null {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.user_id AS userId, s.expires_at AS expiresAt, u.username, u.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
    )
    .get(tokenHash) as unknown as
    | { userId: number; expiresAt: number; username: string; role: UserRole }
    | undefined;

  if (!row) return null;
  if (row.expiresAt <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(tokenHash);
    return null;
  }
  return row;
}

export function deleteSession(db: DatabaseSync, rawToken: string): void {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  db.prepare('DELETE FROM sessions WHERE token = ?').run(tokenHash);
}
