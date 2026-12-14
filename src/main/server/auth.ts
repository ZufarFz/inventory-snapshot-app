import type { NextFunction, Request, Response } from 'express';
import type { AppSettings, UserRole } from '../../shared/types';
import type { SnapshotDatabase } from '../database';

export interface AuthenticatedRequest extends Request {
  authUser?: {
    userId: number;
    username: string;
    role: UserRole;
    token: string;
  };
  clientIp?: string;
}

export function extractClientIp(req: Request): string {
  const raw = req.socket?.remoteAddress || '';
  if (raw.startsWith('::ffff:')) {
    return raw.slice(7);
  }
  return raw;
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    num = (num << 8) | octet;
  }
  return num >>> 0;
}

export function isIpInCidr(ip: string, cidr: string): boolean {
  const [netStr, prefixStr] = cidr.split('/');
  const ipInt = ipv4ToInt(ip);
  const netInt = ipv4ToInt(netStr);
  if (ipInt === null || netInt === null) return false;
  const prefix = prefixStr === undefined ? 32 : Number(prefixStr);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (ipInt & mask) === (netInt & mask);
}

export function isIpAllowed(clientIp: string, allowedCidrs: string[]): boolean {
  const clean = clientIp.trim();
  if (
    clean === '' ||
    clean === '127.0.0.1' ||
    clean === '::1' ||
    clean === 'localhost'
  ) {
    return true;
  }
  if (!allowedCidrs || allowedCidrs.length === 0) {
    return true;
  }
  for (const cidr of allowedCidrs) {
    if (isIpInCidr(clean, cidr)) {
      return true;
    }
  }
  return false;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function createCidrMiddleware(getSettings: () => AppSettings) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const clientIp = extractClientIp(req);
    req.clientIp = clientIp;
    const allowedCidrs = getSettings().server.allowedCidrs;
    if (!isIpAllowed(clientIp, allowedCidrs)) {
      res.status(403).json({ error: 'Akses ditolak: alamat IP tidak termasuk rentang LAN yang diizinkan.' });
      return;
    }
    next();
  };
}

export function createLoginRateLimiter(options?: { windowMs?: number; maxAttempts?: number }) {
  const windowMs = options?.windowMs ?? 60_000;
  const maxAttempts = options?.maxAttempts ?? 10;
  const attempts = new Map<string, number[]>();

  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const ip = req.clientIp ?? extractClientIp(req) ?? 'unknown';
    const now = Date.now();
    const history = (attempts.get(ip) ?? []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxAttempts) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan login. Silakan tunggu 1 menit lalu coba lagi.',
      });
      return;
    }
    history.push(now);
    attempts.set(ip, history);
    next();
  };
}

export function createRequireAuth(db: SnapshotDatabase) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Autentikasi diperlukan. Silakan login terlebih dahulu.' });
      return;
    }
    const session = db.getSessionByToken(token);
    if (!session) {
      res.status(401).json({ error: 'Sesi tidak valid atau sudah kedaluwarsa. Silakan login ulang.' });
      return;
    }
    req.authUser = {
      userId: session.userId,
      username: session.username,
      role: session.role,
      token,
    };
    next();
  };
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Akses ditolak: fitur ini hanya untuk role admin.' });
    return;
  }
  next();
}
