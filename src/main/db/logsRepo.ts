import type { DatabaseSync } from 'node:sqlite';
import type {
  AuditTrailQueryResult,
  AuditTrailRecord,
  ChangeLogQueryResult,
  ChangeLogRecord,
} from '../../shared/types';
import type { SqlParam } from './types';

export function recordAudit(
  db: DatabaseSync,
  entry: {
    userId?: number | null;
    username?: string | null;
    action: string;
    detail?: string | null;
    clientIp?: string | null;
  },
): void {
  db
    .prepare(
      `INSERT INTO audit_trail (user_id, username, action, detail, client_ip, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      entry.userId ?? null,
      entry.username ?? null,
      entry.action,
      entry.detail ?? null,
      entry.clientIp ?? null,
      new Date().toISOString(),
    );
}

export function queryAuditTrail(
  db: DatabaseSync,
  search?: string,
  action?: string,
  page = 1,
  pageSize = 50,
): AuditTrailQueryResult {
  const clauses: string[] = [];
  const params: SqlParam[] = [];

  if (search?.trim()) {
    const q = `%${search.trim()}%`;
    clauses.push('(username LIKE ? OR action LIKE ? OR detail LIKE ? OR client_ip LIKE ?)');
    params.push(q, q, q, q);
  }
  if (action?.trim()) {
    clauses.push('action = ?');
    params.push(action.trim());
  }

  const safePage = Math.max(1, page);
  const safePageSize = Math.min(200, Math.max(10, pageSize));
  const offset = (safePage - 1) * safePageSize;

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM audit_trail ${whereSql}`)
    .get(...params) as unknown as { total: number };

  const rows = db
    .prepare(
      `SELECT *
       FROM audit_trail
       ${whereSql}
       ORDER BY id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, safePageSize, offset) as unknown as AuditTrailRecord[];

  return {
    rows,
    total: countRow.total,
    page: safePage,
    pageSize: safePageSize,
  };
}

export function queryChangeLogs(
  db: DatabaseSync,
  search?: string,
  actionType?: string,
  page = 1,
  pageSize = 50,
): ChangeLogQueryResult {
  const clauses: string[] = [];
  const params: SqlParam[] = [];

  if (search?.trim()) {
    clauses.push('(file_name LIKE ? OR file_path LIKE ?)');
    const q = `%${search.trim()}%`;
    params.push(q, q);
  }
  if (actionType?.trim()) {
    clauses.push('action_type = ?');
    params.push(actionType.trim());
  }

  const safePage = Math.max(1, page);
  const safePageSize = Math.min(200, Math.max(10, pageSize));
  const offset = (safePage - 1) * safePageSize;

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM change_logs ${whereSql}`)
    .get(...params) as unknown as { total: number };

  const rows = db
    .prepare(
      `SELECT *
       FROM change_logs
       ${whereSql}
       ORDER BY id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, safePageSize, offset) as unknown as ChangeLogRecord[];

  return {
    rows,
    total: countRow.total,
    page: safePage,
    pageSize: safePageSize,
  };
}
