import fs from 'node:fs';
import path from 'node:path';
import type { RequestHandler, Response } from 'express';
import type multer from 'multer';
import type {
  AppSettings,
  DataChangedScope,
  ServerLanStatus,
  UploadProgressEvent,
} from '../../../shared/types';
import type { SnapshotDatabase } from '../../database';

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

export interface RouteContext extends ApiRouterDeps {
  requireAuth: RequestHandler;
  loginLimiter: RequestHandler;
  uploadSnapshots: multer.Multer;
  uploadGenre: multer.Multer;
  genreTempDir: string;
}

export function isPathInsideDir(targetPath: string, baseDir: string): boolean {
  const resolvedTarget = path.resolve(targetPath);
  const resolvedBase = path.resolve(baseDir);
  return resolvedTarget.startsWith(resolvedBase + path.sep);
}

export function safeUnlink(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export function sendError(res: Response, err: unknown, fallbackStatus = 400): void {
  const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada server.';
  res.status(fallbackStatus).json({ error: message });
}
