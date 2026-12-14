import type { Express } from 'express';
import type { UserRole } from '../../../shared/types';
import {
  createUserAccount,
  deleteUserAccount,
  getAuthSessionStatus,
  listUsers,
  loginWithCredentials,
  logoutByToken,
  queryAuditTrail,
  resetUserPassword,
  setupInitialAdminAndLogin,
} from '../../services/authService';
import { extractBearerToken, requireAdmin, type AuthenticatedRequest } from '../auth';
import { sendError, type RouteContext } from './helpers';

export function registerAuthAndUsersRoutes(app: Express, ctx: RouteContext): void {
  const { db, getSettings, getAppVersion, loginLimiter, requireAuth } = ctx;

  app.get('/api/ping', (_req, res) => {
    const settings = getSettings();
    res.json({
      name: 'Inventory Report',
      version: getAppVersion(),
      mode: settings.server.mode ?? 'host',
      lanEnabled: settings.server.lanEnabled,
    });
  });

  app.get('/api/auth/status', (req, res) => {
    const token = extractBearerToken(req);
    res.json(getAuthSessionStatus(db, token));
  });

  app.post('/api/auth/setup-admin', loginLimiter, (req: AuthenticatedRequest, res) => {
    try {
      const { username, password } = (req.body ?? {}) as { username?: string; password?: string };
      if (!username || !password) {
        res.status(400).json({ error: 'Username dan password wajib diisi.' });
        return;
      }
      const result = setupInitialAdminAndLogin(db, username, password, req.clientIp);
      res.json(result);
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.post('/api/auth/login', loginLimiter, (req: AuthenticatedRequest, res) => {
    try {
      const { username, password } = (req.body ?? {}) as { username?: string; password?: string };
      if (!username || !password) {
        res.status(400).json({ error: 'Username dan password wajib diisi.' });
        return;
      }
      const result = loginWithCredentials(db, username, password, req.clientIp);
      res.json(result);
    } catch (err) {
      sendError(res, err, 401);
    }
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.token) {
      logoutByToken(db, req.authUser.token, req.clientIp);
    }
    res.json({ ok: true });
  });

  app.get('/api/users', requireAuth, requireAdmin, (_req, res) => {
    res.json(listUsers(db));
  });

  app.post('/api/users', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const { username, password, role } = (req.body ?? {}) as {
        username?: string;
        password?: string;
        role?: UserRole;
      };
      if (!username || !password) {
        res.status(400).json({ error: 'Username dan password wajib diisi.' });
        return;
      }
      const user = createUserAccount(db, username, password, role ?? 'operator', {
        userId: req.authUser?.userId,
        username: req.authUser?.username,
        clientIp: req.clientIp,
      });
      res.json(user);
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.post(
    '/api/users/:id/password',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      try {
        const userId = Number(req.params.id);
        const { newPassword } = (req.body ?? {}) as { newPassword?: string };
        if (!Number.isInteger(userId) || !newPassword) {
          res.status(400).json({ error: 'Parameter userId dan newPassword tidak valid.' });
          return;
        }
        resetUserPassword(db, userId, newPassword, {
          userId: req.authUser?.userId,
          username: req.authUser?.username,
          clientIp: req.clientIp,
        });
        res.json({ ok: true });
      } catch (err) {
        sendError(res, err, 400);
      }
    },
  );

  app.delete('/api/users/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId)) {
        res.status(400).json({ error: 'Parameter userId tidak valid.' });
        return;
      }
      if (req.authUser?.userId === userId) {
        res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang aktif digunakan.' });
        return;
      }
      deleteUserAccount(db, userId, {
        userId: req.authUser?.userId,
        username: req.authUser?.username,
        clientIp: req.clientIp,
      });
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.get('/api/audit', requireAuth, requireAdmin, (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const action = typeof req.query.action === 'string' ? req.query.action : undefined;
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 50;
    res.json(queryAuditTrail(db, search, action, page, pageSize));
  });
}
