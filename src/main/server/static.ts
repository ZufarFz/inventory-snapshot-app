import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';

export function mountStaticWebUI(app: Express, distDir: string): void {
  const resolvedDist = path.resolve(distDir);
  if (!fs.existsSync(resolvedDist)) {
    return;
  }

  app.use(express.static(resolvedDist, { index: false }));

  app.get('*', (req: Request, res: Response, next) => {
    if (req.path.startsWith('/api')) {
      next();
      return;
    }

    const indexPath = path.resolve(resolvedDist, 'index.html');
    if (!indexPath.startsWith(resolvedDist + path.sep) || !fs.existsSync(indexPath)) {
      res.status(404).send('Web UI belum dibuild (dist/index.html tidak ditemukan).');
      return;
    }

    res.sendFile(indexPath);
  });
}
