import type { Express, Response } from 'express';
import type { SnapshotQueryFilters } from '../../../shared/types';
import { compareSnapshots, exportComparisonBuffer } from '../../services/compareService';
import {
  exportSnapshotsBuffer,
  getFilterOptions,
  getItemHistory,
  listUploadedFiles,
  querySnapshots,
  searchFileDateTags,
} from '../../services/snapshotService';
import { sendError, type RouteContext } from './helpers';

function sendExportBuffer(
  res: Response,
  fmt: 'xlsx' | 'csv',
  out: { buffer: Buffer; fileName: string; count: number },
): void {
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
}

export function registerInventoryRoutes(app: Express, ctx: RouteContext): void {
  const { db, requireAuth } = ctx;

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
      sendExportBuffer(res, fmt, out);
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.get('/api/history/item', requireAuth, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json(getItemHistory(db, q));
  });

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
      sendExportBuffer(res, fmt, out);
    } catch (err) {
      sendError(res, err, 400);
    }
  });
}
