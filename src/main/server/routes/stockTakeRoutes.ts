import type { Express } from 'express';
import {
  closeStockTakeSession,
  compareStockTakeSession,
  exportStockTakeBuffer,
  getActiveStockTakeSession,
  listStockTakeScans,
  listStockTakeSessions,
  removeStockTakeScan,
  reopenStockTakeSession,
  scanStockTakeBarcode,
  startStockTakeSession,
} from '../../services/stockTakeService';
import { requireAdmin, type AuthenticatedRequest } from '../auth';
import { sendError, type RouteContext } from './helpers';

export function registerStockTakeRoutes(app: Express, ctx: RouteContext): void {
  const { db, requireAuth, broadcastDataChanged } = ctx;

  app.get('/api/stock-take/active', requireAuth, (_req, res) => {
    res.json(getActiveStockTakeSession(db));
  });

  app.get('/api/stock-take', requireAuth, requireAdmin, (_req, res) => {
    res.json(listStockTakeSessions(db));
  });

  app.post('/api/stock-take', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const { uploadedFileId, title } = (req.body ?? {}) as {
        uploadedFileId?: number;
        title?: string;
      };
      if (!uploadedFileId) {
        res.status(400).json({ error: 'uploadedFileId wajib diisi.' });
        return;
      }
      const created = startStockTakeSession(
        db,
        Number(uploadedFileId),
        title,
        {
          userId: req.authUser?.userId,
          username: req.authUser?.username,
          clientIp: req.clientIp,
        },
        broadcastDataChanged,
      );
      res.json(created);
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.post(
    '/api/stock-take/:id/close',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) {
          res.status(400).json({ error: 'ID sesi tidak valid.' });
          return;
        }
        const closed = closeStockTakeSession(
          db,
          id,
          {
            userId: req.authUser?.userId,
            username: req.authUser?.username,
            clientIp: req.clientIp,
          },
          broadcastDataChanged,
        );
        res.json(closed);
      } catch (err) {
        sendError(res, err, 400);
      }
    },
  );

  app.post(
    '/api/stock-take/:id/reopen',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) {
          res.status(400).json({ error: 'ID sesi tidak valid.' });
          return;
        }
        const reopened = reopenStockTakeSession(
          db,
          id,
          {
            userId: req.authUser?.userId,
            username: req.authUser?.username,
            clientIp: req.clientIp,
          },
          broadcastDataChanged,
        );
        res.json(reopened);
      } catch (err) {
        sendError(res, err, 400);
      }
    },
  );

  app.post('/api/stock-take/:id/scan', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { barcode } = (req.body ?? {}) as { barcode?: string };
      if (!Number.isInteger(id) || typeof barcode !== 'string') {
        res.status(400).json({ error: 'ID sesi dan barcode wajib diisi.' });
        return;
      }
      const result = scanStockTakeBarcode(
        db,
        id,
        barcode,
        {
          userId: req.authUser?.userId,
          username: req.authUser?.username,
          clientIp: req.clientIp,
        },
        broadcastDataChanged,
      );
      res.json(result);
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.get('/api/stock-take/:id/scans', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const limit = req.query.limit ? Number(req.query.limit) : 100;
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'ID sesi tidak valid.' });
      return;
    }
    res.json(listStockTakeScans(db, id, limit));
  });

  app.delete('/api/stock-take/scans/:scanId', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const scanId = Number(req.params.scanId);
      if (!Number.isInteger(scanId)) {
        res.status(400).json({ error: 'scanId tidak valid.' });
        return;
      }
      const session = removeStockTakeScan(
        db,
        scanId,
        {
          userId: req.authUser?.userId,
          username: req.authUser?.username,
          clientIp: req.clientIp,
        },
        broadcastDataChanged,
      );
      res.json(session);
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.post('/api/stock-take/:id/compare', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'ID sesi tidak valid.' });
        return;
      }
      const options = (req.body ?? {}) as {
        statusFilter?: 'all' | 'matched' | 'missing' | 'mine';
        search?: string;
        page?: number;
        pageSize?: number;
      };
      res.json(
        compareStockTakeSession(db, id, {
          ...options,
          scannedBy: req.authUser?.username ?? null,
        }),
      );
    } catch (err) {
      sendError(res, err, 400);
    }
  });

  app.post('/api/stock-take/:id/export', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'ID sesi tidak valid.' });
        return;
      }
      const { statusFilter, search, format } = (req.body ?? {}) as {
        statusFilter?: 'all' | 'matched' | 'missing' | 'mine';
        search?: string;
        format?: 'xlsx' | 'csv';
      };
      const fmt = format === 'csv' ? 'csv' : 'xlsx';
      const out = exportStockTakeBuffer(
        db,
        id,
        statusFilter ?? 'all',
        search,
        fmt,
        req.authUser?.username ?? null,
      );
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
}
