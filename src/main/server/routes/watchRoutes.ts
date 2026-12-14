import type { Express } from 'express';
import { tryAutoBackupIfDue } from '../../services/backupService';
import {
  processBatchUpload,
  processSingleUpload,
  scanWatchFolders,
} from '../../services/watchService';
import type { AuthenticatedRequest } from '../auth';
import { isPathInsideDir, safeUnlink, sendError, type RouteContext } from './helpers';

export function registerWatchRoutes(app: Express, ctx: RouteContext): void {
  const {
    db,
    settingsPath,
    getSettings,
    onSettingsUpdated,
    broadcastProgress,
    broadcastDataChanged,
    requireAuth,
    uploadSnapshots,
  } = ctx;

  const runPostUploadAutoBackup = () => {
    if (getSettings().backup.backupAfterUploadIfDue) {
      const updated = tryAutoBackupIfDue(db, settingsPath, getSettings(), broadcastDataChanged);
      onSettingsUpdated(updated);
    }
  };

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
            res
              .status(403)
              .json({ error: 'Path file berada di luar folder pantauan yang diizinkan.' });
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
        if (batchResult.uploaded.length > 0) {
          runPostUploadAutoBackup();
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

      runPostUploadAutoBackup();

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

        runPostUploadAutoBackup();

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
              modifiedTimes = parsed.map((n) =>
                Number.isFinite(Number(n)) && Number(n) > 0 ? Math.floor(Number(n)) : Date.now(),
              );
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

        if (result.uploaded.length > 0) {
          runPostUploadAutoBackup();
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
}
