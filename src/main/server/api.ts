import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type Express, type Response } from 'express';
import multer from 'multer';
import type {
  AppSettings,
  DataChangedScope,
  GenreReportFilter,
  ServerLanStatus,
  SnapshotQueryFilters,
  UploadProgressEvent,
  UserRole,
} from '../../shared/types';
import type { SnapshotDatabase } from '../database';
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
} from '../services/authService';
import { executeManualBackup, listBackups, tryAutoBackupIfDue } from '../services/backupService';
import { compareSnapshots, exportComparisonBuffer } from '../services/compareService';
import {
  confirmGenreImportFromFile,
  previewGenreImportFromFile,
  queryGenreMappings,
} from '../services/genreService';
import {
  changeLogsPassword,
  getLogsAuthStatus,
  loginLogs,
  queryChangeLogs,
  setupLogsAuth,
} from '../services/logsService';
import { getGenreReport } from '../services/reportService';
import { getDatabaseInfo, updateSettings } from '../services/settingsService';
import {
  exportSnapshotsBuffer,
  getFilterOptions,
  getItemHistory,
  listUploadedFiles,
  querySnapshots,
  searchFileDateTags,
} from '../services/snapshotService';
import {
  processBatchUpload,
  processSingleUpload,
  scanWatchFolders,
} from '../services/watchService';
import {
  createCidrMiddleware,
  createLoginRateLimiter,
  createRequireAuth,
  extractBearerToken,
  requireAdmin,
  type AuthenticatedRequest,
} from './auth';
import { scanLanHosts } from './discovery';

export interface ApiRouterDeps {
  db: SnapshotDatabase;
  settingsPath: string;
  getSettings: () => AppSettings;
  onSettingsUpdated: (next: AppSettings) => void;
  getAppVersion: () => string;
  getLanStatus: () => ServerLanStatus;
  broadcastProgress: (event: UploadProgressEvent) => void;
  broadcastDataChanged: (scope: DataChangedScope) => void;
}

function isPathInsideDir(targetPath: string, baseDir: string): boolean {
  const resolvedTarget = path.resolve(targetPath);
  const resolvedBase = path.resolve(baseDir);
  return resolvedTarget.startsWith(resolvedBase + path.sep);
}

function safeUnlink(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

function sendError(res: Response, err: unknown, fallbackStatus = 400): void {
  const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada server.';
  res.status(fallbackStatus).json({ error: message });
}

export function mountApiRoutes(app: Express, deps: ApiRouterDeps): void {
  const {
    db,
    settingsPath,
    getSettings,
    onSettingsUpdated,
    getAppVersion,
    getLanStatus,
    broadcastProgress,
    broadcastDataChanged,
  } = deps;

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

  const cidrGuard = createCidrMiddleware(getSettings);
  const loginLimiter = createLoginRateLimiter({ windowMs: 60_000, maxAttempts: 10 });
  const requireAuth = createRequireAuth(db);

  // Restrict CORS only to local Vite dev origins when needed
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

  // Public system ping & auth status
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

  // User management & audit (Admin only)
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

  app.post('/api/users/:id/password', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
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
  });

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

  // Info & Settings
  app.get('/api/info', requireAuth, (_req, res) => {
    res.json({
      dbInfo: getDatabaseInfo(db),
      version: getAppVersion(),
      lanStatus: getLanStatus(),
    });
  });

  app.get('/api/app/version', requireAuth, (_req, res) => {
    res.json({ version: getAppVersion() });
  });

  app.get('/api/settings', requireAuth, (_req, res) => {
    const s = getSettings();
    // Never expose stored client authToken over LAN API
    res.json({
      ...s,
      server: {
        ...s.server,
        authToken: undefined,
      },
    });
  });

  app.post('/api/settings', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const next = req.body as AppSettings;
      const saved = updateSettings(settingsPath, next, broadcastDataChanged);
      onSettingsUpdated(saved);
      db.recordAudit({
        userId: req.authUser?.userId,
        username: req.authUser?.username,
        action: 'SETTINGS_UPDATE',
        detail: 'Memperbarui pengaturan aplikasi',
        clientIp: req.clientIp,
      });
      res.json({
        ...saved,
        server: { ...saved.server, authToken: undefined },
      });
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.get('/api/discovery/hosts', requireAuth, async (_req, res) => {
    const hosts = await scanLanHosts();
    res.json(hosts);
  });

  // Watch & Upload
  app.get('/api/watch/scan', requireAuth, (_req, res) => {
    res.json(scanWatchFolders(getSettings(), db));
  });

  app.post('/api/watch/upload-from-host', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const { filePath, filePaths } = (req.body ?? {}) as {
        filePath?: string;
        filePaths?: string[];
      };
      const watchFolders = getSettings().watchFolders;
      const isAllowedWatchFile = (fp: string) =>
        watchFolders.some((dir) => isPathInsideDir(fp, dir));

      if (Array.isArray(filePaths)) {
        for (const fp of filePaths) {
          if (!isAllowedWatchFile(fp)) {
            res.status(403).json({ error: 'Path file berada di luar folder pantauan yang diizinkan.' });
            return;
          }
        }
        const batchResult = processBatchUpload(
          db,
          filePaths.map((fp) => ({ filePath: fp })),
          {
            onProgress: broadcastProgress,
            onDataChanged: broadcastDataChanged,
          },
        );
        if (batchResult.uploaded.length > 0 && getSettings().backup.backupAfterUploadIfDue) {
          const updated = tryAutoBackupIfDue(db, settingsPath, getSettings(), broadcastDataChanged);
          onSettingsUpdated(updated);
        }
        db.recordAudit({
          userId: req.authUser?.userId,
          username: req.authUser?.username,
          action: 'UPLOAD_HOST_BATCH',
          detail: `${batchResult.uploaded.length} file berhasil`,
          clientIp: req.clientIp,
        });
        res.json(batchResult);
        return;
      }

      if (!filePath || !isAllowedWatchFile(filePath)) {
        res.status(403).json({ error: 'Path file berada di luar folder pantauan yang diizinkan.' });
        return;
      }

      const record = processSingleUpload(db, filePath, {
        callbacks: {
          onProgress: broadcastProgress,
          onDataChanged: broadcastDataChanged,
        },
      });

      if (getSettings().backup.backupAfterUploadIfDue) {
        const updated = tryAutoBackupIfDue(db, settingsPath, getSettings(), broadcastDataChanged);
        onSettingsUpdated(updated);
      }

      db.recordAudit({
        userId: req.authUser?.userId,
        username: req.authUser?.username,
        action: 'UPLOAD_HOST_FILE',
        detail: `${record.file_name} (${record.row_count} baris)`,
        clientIp: req.clientIp,
      });
      res.json(record);
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.post(
    '/api/watch/upload',
    requireAuth,
    uploadSnapshots.single('file'),
    (req: AuthenticatedRequest, res) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'File tidak ditemukan dalam permintaan upload.' });
        return;
      }
      try {
        const dateModifiedRaw = Number(req.body?.dateModified);
        const dateModifiedMs =
          Number.isFinite(dateModifiedRaw) && dateModifiedRaw > 0
            ? Math.floor(dateModifiedRaw)
            : Date.now();

        const record = processSingleUpload(db, file.path, {
          displayName: file.originalname,
          recordedPath: `remote:${req.authUser?.username ?? 'client'}/${file.originalname}`,
          dateModifiedMs,
          callbacks: {
            onProgress: broadcastProgress,
            onDataChanged: broadcastDataChanged,
          },
        });

        if (getSettings().backup.backupAfterUploadIfDue) {
          const updated = tryAutoBackupIfDue(db, settingsPath, getSettings(), broadcastDataChanged);
          onSettingsUpdated(updated);
        }

        db.recordAudit({
          userId: req.authUser?.userId,
          username: req.authUser?.username,
          action: 'UPLOAD_REMOTE_FILE',
          detail: `${record.file_name} (${record.row_count} baris)`,
          clientIp: req.clientIp,
        });

        res.json(record);
      } catch (err) {
        sendError(res, err, 400);
      } finally {
        safeUnlink(file.path);
      }
    },
  );

  app.post(
    '/api/watch/upload-batch',
    requireAuth,
    uploadSnapshots.array('files', 30),
    (req: AuthenticatedRequest, res) => {
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (files.length === 0) {
        res.status(400).json({ error: 'Tidak ada file yang diunggah.' });
        return;
      }
      try {
        let modifiedTimes: number[] = [];
        if (typeof req.body?.dateModifiedList === 'string') {
          try {
            const parsed = JSON.parse(req.body.dateModifiedList) as unknown;
            if (Array.isArray(parsed)) {
              modifiedTimes = parsed.map((n) => (Number.isFinite(Number(n)) && Number(n) > 0 ? Math.floor(Number(n)) : Date.now()));
            }
          } catch {
            modifiedTimes = [];
          }
        }
        const result = processBatchUpload(
          db,
          files.map((f, idx) => ({
            filePath: f.path,
            displayName: f.originalname,
            recordedPath: `remote:${req.authUser?.username ?? 'client'}/${f.originalname}`,
            dateModifiedMs: modifiedTimes[idx] ?? Date.now(),
          })),
          {
            onProgress: broadcastProgress,
            onDataChanged: broadcastDataChanged,
          },
        );

        if (result.uploaded.length > 0 && getSettings().backup.backupAfterUploadIfDue) {
          const updated = tryAutoBackupIfDue(db, settingsPath, getSettings(), broadcastDataChanged);
          onSettingsUpdated(updated);
        }

        db.recordAudit({
          userId: req.authUser?.userId,
          username: req.authUser?.username,
          action: 'UPLOAD_REMOTE_BATCH',
          detail: `${result.uploaded.length} berhasil, ${result.failed.length} gagal`,
          clientIp: req.clientIp,
        });

        res.json(result);
      } catch (err) {
        sendError(res, err, 400);
      } finally {
        for (const f of files) {
          safeUnlink(f.path);
        }
      }
    },
  );

  // Snapshots & History
  app.get('/api/files', requireAuth, (_req, res) => {
    res.json(listUploadedFiles(db));
  });

  app.get('/api/files/date-tags', requireAuth, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json(searchFileDateTags(db, q));
  });

  app.post('/api/snapshots/query', requireAuth, (req, res) => {
    try {
      const filters = req.body as SnapshotQueryFilters;
      res.json(querySnapshots(db, filters));
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.get('/api/snapshots/filter-options', requireAuth, (_req, res) => {
    res.json(getFilterOptions(db));
  });

  app.post('/api/snapshots/export', requireAuth, (req, res) => {
    try {
      const { format, ...filters } = (req.body ?? {}) as Omit<
        SnapshotQueryFilters,
        'page' | 'pageSize'
      > & { format?: 'xlsx' | 'csv' };
      const fmt = format === 'csv' ? 'csv' : 'xlsx';
      const out = exportSnapshotsBuffer(db, filters, fmt);
      res.setHeader(
        'Content-Type',
        fmt === 'csv'
          ? 'text/csv; charset=utf-8'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', `attachment; filename="${out.fileName}"`);
      res.setHeader('X-Export-Count', String(out.count));
      res.setHeader('X-Export-Filename', out.fileName);
      res.send(out.buffer);
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.get('/api/history/item', requireAuth, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json(getItemHistory(db, q));
  });

  // Comparison
  app.post('/api/compare', requireAuth, (req, res) => {
    try {
      const { fileIdA, fileIdB, codeOrSkuFilter } = (req.body ?? {}) as {
        fileIdA?: number;
        fileIdB?: number;
        codeOrSkuFilter?: string;
      };
      if (!fileIdA || !fileIdB) {
        res.status(400).json({ error: 'fileIdA dan fileIdB wajib diisi.' });
        return;
      }
      res.json(compareSnapshots(db, Number(fileIdA), Number(fileIdB), codeOrSkuFilter));
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.post('/api/compare/export', requireAuth, (req, res) => {
    try {
      const { fileIdA, fileIdB, codeOrSkuFilter, format } = (req.body ?? {}) as {
        fileIdA?: number;
        fileIdB?: number;
        codeOrSkuFilter?: string;
        format?: 'xlsx' | 'csv';
      };
      if (!fileIdA || !fileIdB) {
        res.status(400).json({ error: 'fileIdA dan fileIdB wajib diisi.' });
        return;
      }
      const fmt = format === 'csv' ? 'csv' : 'xlsx';
      const out = exportComparisonBuffer(db, Number(fileIdA), Number(fileIdB), codeOrSkuFilter, fmt);
      res.setHeader(
        'Content-Type',
        fmt === 'csv'
          ? 'text/csv; charset=utf-8'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', `attachment; filename="${out.fileName}"`);
      res.setHeader('X-Export-Count', String(out.count));
      res.setHeader('X-Export-Filename', out.fileName);
      res.send(out.buffer);
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  // Genre & Report
  app.post(
    '/api/genre/preview-import',
    requireAuth,
    requireAdmin,
    uploadGenre.single('file'),
    (req, res) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'File Excel genre belum dipilih.' });
        return;
      }
      try {
        const preview = previewGenreImportFromFile(db, file.path, file.originalname);
        res.json(preview);
      } catch (err) {
        safeUnlink(file.path);
        sendError(res, err, 400);
      }
    },
  );

  app.post('/api/genre/confirm-import', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { filePath, fileName } = (req.body ?? {}) as { filePath?: string; fileName?: string };
    if (!filePath || !isPathInsideDir(filePath, genreTempDir)) {
      res.status(400).json({ error: 'Path file preview genre tidak valid atau sudah kedaluwarsa.' });
      return;
    }
    try {
      const summary = confirmGenreImportFromFile(db, filePath, fileName, broadcastDataChanged);
      db.recordAudit({
        userId: req.authUser?.userId,
        username: req.authUser?.username,
        action: 'GENRE_IMPORT',
        detail: `${summary.fileName} (${summary.totalGenres} genre)`,
        clientIp: req.clientIp,
      });
      res.json(summary);
    } catch (err) {
      sendError(res, err, 400);
    } finally {
      safeUnlink(filePath);
    }
  });

  app.get('/api/genre', requireAuth, (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const kelompok = typeof req.query.kelompok === 'string' ? req.query.kelompok : undefined;
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 50;
    res.json(queryGenreMappings(db, search, kelompok, page, pageSize));
  });

  app.post('/api/report/genre', requireAuth, (req, res) => {
    try {
      const filter = req.body as GenreReportFilter;
      res.json(getGenreReport(db, filter));
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  // Backup (Admin only)
  app.post('/api/backup/run', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const result = executeManualBackup(db, settingsPath, getSettings(), broadcastDataChanged);
      onSettingsUpdated(result.settings);
      db.recordAudit({
        userId: req.authUser?.userId,
        username: req.authUser?.username,
        action: 'BACKUP_MANUAL',
        detail: result.backupFile.fileName,
        clientIp: req.clientIp,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.get('/api/backup/list', requireAuth, requireAdmin, (_req, res) => {
    res.json(listBackups(getSettings().backup.backupFolder));
  });

  // Change logs (Protected by user auth + admin role or logs auth)
  app.get('/api/logs/auth-status', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role === 'admin') {
      res.json({
        isConfigured: true,
        isAuthenticated: true,
        username: req.authUser.username,
      });
      return;
    }
    res.json(getLogsAuthStatus(db, { authenticated: false, username: null }));
  });

  app.post('/api/logs/setup', requireAuth, (req, res) => {
    try {
      const { username, password } = (req.body ?? {}) as { username?: string; password?: string };
      res.json(setupLogsAuth(db, username ?? '', password ?? ''));
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.post('/api/logs/login', requireAuth, (req, res) => {
    try {
      const { username, password } = (req.body ?? {}) as { username?: string; password?: string };
      res.json(loginLogs(db, username ?? '', password ?? ''));
    } catch (err) {
      sendError(res, err, 401);
    }
  });

  app.post('/api/logs/change-password', requireAuth, requireAdmin, (req, res) => {
    try {
      const { currentPassword, newUsername, newPassword } = (req.body ?? {}) as {
        currentPassword?: string;
        newUsername?: string;
        newPassword?: string;
      };
      res.json(
        changeLogsPassword(
          db,
          true,
          currentPassword ?? '',
          newUsername ?? '',
          newPassword ?? '',
        ),
      );
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.get('/api/logs', requireAuth, requireAdmin, (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const actionType = typeof req.query.actionType === 'string' ? req.query.actionType : undefined;
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 50;
    res.json(queryChangeLogs(db, true, search, actionType, page, pageSize));
  });
}
