import type { Express } from 'express';
import type { AppSettings, GenreReportFilter } from '../../../shared/types';
import { executeManualBackup, listBackups } from '../../services/backupService';
import {
  confirmGenreImportFromFile,
  previewGenreImportFromFile,
  queryGenreMappings,
} from '../../services/genreService';
import {
  changeLogsPassword,
  getLogsAuthStatus,
  loginLogs,
  queryChangeLogs,
  setupLogsAuth,
} from '../../services/logsService';
import { getGenreReport } from '../../services/reportService';
import { getDatabaseInfo, updateSettings } from '../../services/settingsService';
import { requireAdmin, type AuthenticatedRequest } from '../auth';
import { scanLanHosts } from '../discovery';
import { isPathInsideDir, safeUnlink, sendError, type RouteContext } from './helpers';

export function registerGenreAndSystemRoutes(app: Express, ctx: RouteContext): void {
  const {
    db,
    settingsPath,
    getSettings,
    onSettingsUpdated,
    getAppVersion,
    getLanStatus,
    broadcastDataChanged,
    requireAuth,
    uploadGenre,
    genreTempDir,
  } = ctx;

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

  app.post(
    '/api/genre/confirm-import',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const { filePath, fileName } = (req.body ?? {}) as { filePath?: string; fileName?: string };
      if (!filePath || !isPathInsideDir(filePath, genreTempDir)) {
        res
          .status(400)
          .json({ error: 'Path file preview genre tidak valid atau sudah kedaluwarsa.' });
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
    },
  );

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
