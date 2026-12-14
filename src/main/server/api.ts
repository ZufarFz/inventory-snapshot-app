import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type Express } from 'express';
import multer from 'multer';
import { createCidrMiddleware, createLoginRateLimiter, createRequireAuth } from './auth';
import { registerAuthAndUsersRoutes } from './routes/authAndUsersRoutes';
import { registerGenreAndSystemRoutes } from './routes/genreAndSystemRoutes';
import type { ApiRouterDeps, RouteContext } from './routes/helpers';
import { registerInventoryRoutes } from './routes/inventoryRoutes';
import { registerStockTakeRoutes } from './routes/stockTakeRoutes';
import { registerWatchRoutes } from './routes/watchRoutes';

export type { ApiRouterDeps };

export function mountApiRoutes(app: Express, deps: ApiRouterDeps): void {
  const uploadTempDir = path.join(os.tmpdir(), 'inventory-report-uploads');
  const genreTempDir = path.join(os.tmpdir(), 'inventory-report-genre-preview');
  fs.mkdirSync(uploadTempDir, { recursive: true });
  fs.mkdirSync(genreTempDir, { recursive: true });

  const uploadSnapshots = multer({
    dest: uploadTempDir,
    limits: { fileSize: 120 * 1024 * 1024, files: 30 },
  });

  const uploadGenre = multer({
    dest: genreTempDir,
    limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  });

  const cidrGuard = createCidrMiddleware(deps.getSettings);
  const loginLimiter = createLoginRateLimiter({ windowMs: 60_000, maxAttempts: 10 });
  const requireAuth = createRequireAuth(deps.db);

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (
      origin === 'http://localhost:5173' ||
      origin === 'http://127.0.0.1:5173' ||
      origin === 'http://localhost:3000' ||
      origin === 'http://127.0.0.1:3000'
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Expose-Headers', 'X-Export-Count, X-Export-Filename');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use('/api', cidrGuard);
  app.use('/api', express.json({ limit: '4mb' }));

  const ctx: RouteContext = {
    ...deps,
    requireAuth,
    loginLimiter,
    uploadSnapshots,
    uploadGenre,
    genreTempDir,
  };

  registerAuthAndUsersRoutes(app, ctx);
  registerWatchRoutes(app, ctx);
  registerInventoryRoutes(app, ctx);
  registerStockTakeRoutes(app, ctx);
  registerGenreAndSystemRoutes(app, ctx);
}
