import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { UserRecord, UserRole } from '../../shared/types';

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

export function hasAnyUsers(db: DatabaseSync): boolean {
  const row = db
    .prepare('SELECT COUNT(*) AS c FROM users')
    .get() as unknown as { c: number };
  return row.c > 0;
}

export function verifyUserCredentials(
  db: DatabaseSync,
  username: string,
  password: string,
): { id: number; username: string; role: UserRole } | null {
  const row = db
    .prepare(
      'SELECT id, username, password_hash, password_salt, role FROM users WHERE UPPER(TRIM(username)) = UPPER(TRIM(?))',
    )
    .get(username.trim()) as unknown as
    | { id: number; username: string; password_hash: string; password_salt: string; role: UserRole }
    | undefined;

  if (!row) return null;

  const candidateHex = hashPassword(password, row.password_salt);
  const bufA = Buffer.from(candidateHex, 'hex');
  const bufB = Buffer.from(row.password_hash, 'hex');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    role: row.role,
  };
}

export function changeAdminPassword(
  db: DatabaseSync,
  currentPassword: string,
  newUsername: string,
  newPassword: string,
): boolean {
  const admins = db
    .prepare("SELECT id, username, password_hash, password_salt FROM users WHERE role = 'admin' ORDER BY id ASC")
    .all() as unknown as Array<{
      id: number;
      username: string;
      password_hash: string;
      password_salt: string;
    }>;

  const matchedAdmin = admins.find((row) => {
    const currentHex = hashPassword(currentPassword, row.password_salt);
    const bufA = Buffer.from(currentHex, 'hex');
    const bufB = Buffer.from(row.password_hash, 'hex');
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
  });

  if (!matchedAdmin) return false;

  const cleanUser = newUsername.trim();
  if (!cleanUser || newPassword.length < 4) {
    throw new Error('Username baru wajib diisi dan password minimal 4 karakter.');
  }

  const conflict = db
    .prepare('SELECT id FROM users WHERE UPPER(TRIM(username)) = UPPER(TRIM(?)) AND id != ?')
    .get(cleanUser, matchedAdmin.id) as { id: number } | undefined;
  if (conflict) {
    throw new Error(`Username "${cleanUser}" sudah digunakan.`);
  }

  const nextSalt = crypto.randomBytes(16).toString('hex');
  const nextHash = hashPassword(newPassword, nextSalt);
  const nowIso = new Date().toISOString();

  db
    .prepare(
      'UPDATE users SET username = ?, password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?',
    )
    .run(cleanUser, nextHash, nextSalt, nowIso, matchedAdmin.id);
  return true;
}

export function getUserById(db: DatabaseSync, id: number): UserRecord | undefined {
  return db
    .prepare('SELECT id, username, role, created_at, updated_at FROM users WHERE id = ?')
    .get(id) as unknown as UserRecord | undefined;
}

export function createUser(
  db: DatabaseSync,
  username: string,
  password: string,
  role: UserRole = 'operator',
): UserRecord {
  const cleanUser = username.trim();
  if (!cleanUser || password.length < 4) {
    throw new Error('Username wajib diisi dan password minimal 4 karakter.');
  }
  if (role !== 'admin' && role !== 'operator') {
    throw new Error('Role tidak valid.');
  }

  const existing = db
    .prepare('SELECT id FROM users WHERE UPPER(TRIM(username)) = UPPER(TRIM(?))')
    .get(cleanUser) as { id: number } | undefined;
  if (existing) {
    throw new Error(`Username "${cleanUser}" sudah digunakan.`);
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password, salt);
  const nowIso = new Date().toISOString();

  const result = db
    .prepare(
      `INSERT INTO users (username, password_hash, password_salt, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(cleanUser, hash, salt, role, nowIso, nowIso);

  const id = Number(result.lastInsertRowid);
  const user = getUserById(db, id);
  if (!user) {
    throw new Error('Gagal membaca user yang baru dibuat.');
  }
  return user;
}

export function setupFirstAdminUser(
  db: DatabaseSync,
  username: string,
  password: string,
): UserRecord {
  if (hasAnyUsers(db)) {
    throw new Error('Akun admin awal sudah terdaftar.');
  }
  return createUser(db, username, password, 'admin');
}

export function listUsers(db: DatabaseSync): UserRecord[] {
  return db
    .prepare('SELECT id, username, role, created_at, updated_at FROM users ORDER BY id ASC')
    .all() as unknown as UserRecord[];
}

export function updateUserPassword(db: DatabaseSync, userId: number, newPassword: string): void {
  if (newPassword.length < 4) {
    throw new Error('Password minimal 4 karakter.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(newPassword, salt);
  const nowIso = new Date().toISOString();
  db
    .prepare('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?')
    .run(hash, salt, nowIso, userId);
}

export function deleteUser(db: DatabaseSync, userId: number): void {
  const target = getUserById(db, userId);
  if (!target) return;
  if (target.role === 'admin') {
    const admins = (
      db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'").get() as unknown as {
        c: number;
      }
    ).c;
    if (admins <= 1) {
      throw new Error('Tidak dapat menghapus satu-satunya akun admin.');
    }
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}
