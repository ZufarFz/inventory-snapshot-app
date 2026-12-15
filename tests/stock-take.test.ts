import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SnapshotDatabase } from '../src/main/database';
import {
  closeStockTakeSession,
  compareStockTakeSession,
  getActiveStockTakeSession,
  listStockTakeScans,
  removeStockTakeScan,
  reopenStockTakeSession,
  scanStockTakeBarcode,
  startStockTakeSession,
} from '../src/main/services/stockTakeService';
import { makeTempDir, registerTempDirCleanup } from './helpers';

registerTempDirCleanup();

describe('Stock Take Feature', () => {
  it('enforces single active session, rejects unlisted/duplicate barcodes, and compares matched vs missing', () => {
    const root = makeTempDir();
    const dataDir = path.join(root, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const db = new SnapshotDatabase(path.join(dataDir, 'stok.db'), dataDir);

    const baseRow = {
      BranchName: 'Pusat',
      Warehouse: 'WH1',
      Cargo: 'C1',
      Genre: 'AC',
      Metal: 'Gold',
      Category: 'Anting',
      Size: '10',
      'Calc. Method': 'G',
      'Market Price': 1000,
      UOM: 'PCS',
      Quantity: 1,
      Weight: 2.5,
      MetalWeight: 2.4,
      Certificate: 'CRT',
      NewGoodsTime: '2026-12-10 09:00:00',
      Purity: '24K',
    };

    const file1 = db.upsertSnapshotFile(
      {
        file_name: 'E20261210.csv',
        file_type_prefix: 'E',
        file_date_tag: '20261210',
        file_path: 'D:\\watch\\E20261210.csv',
        file_ext: '.csv',
        date_modified: 1000,
      },
      [
        { ...baseRow, Code: '0123', SKU: 'SKU-1' },
        { ...baseRow, Code: '0456', SKU: 'SKU-2' },
        { ...baseRow, Code: '0789', SKU: 'SKU-3' },
      ],
    );

    expect(getActiveStockTakeSession(db)).toBeNull();

    const session = startStockTakeSession(db, file1.id, 'Stock Take Pagi', {
      username: 'admin1',
    });
    expect(session.status).toBe('active');
    expect(session.total_items).toBe(3);
    expect(session.scanned_count).toBe(0);
    expect(getActiveStockTakeSession(db)?.id).toBe(session.id);

    // Only 1 active session allowed on 1 Host
    expect(() => startStockTakeSession(db, file1.id, 'Sesi Kedua', { username: 'admin1' })).toThrow();

    // Reject barcode not in uploaded file
    expect(() =>
      scanStockTakeBarcode(db, session.id, '9999', { username: 'kasir1' }),
    ).toThrow(/tidak ditemukan/i);

    // Valid scan preserving leading zero & item details
    const scan1 = scanStockTakeBarcode(db, session.id, '0123', { username: 'kasir1' });
    expect(scan1.scan.barcode).toBe('0123');
    expect(scan1.scan.SKU).toBe('SKU-1');
    expect(scan1.scan.Category).toBe('Anting');
    expect(scan1.scan.Metal).toBe('Gold');
    expect(scan1.session.scanned_count).toBe(1);

    // Reject duplicate barcode (1 barcode = 1 item)
    expect(() =>
      scanStockTakeBarcode(db, session.id, '0123', { username: 'kasir2' }),
    ).toThrow(/sudah pernah di-scan/i);

    // Scan second item
    scanStockTakeBarcode(db, session.id, '0456', { username: 'kasir1' });
    expect(listStockTakeScans(db, session.id)).toHaveLength(2);

    // Compare summary & filters
    const cmpAll = compareStockTakeSession(db, session.id, {
      statusFilter: 'all',
      scannedBy: 'kasir1',
    });
    expect(cmpAll.summary).toEqual({
      totalSnapshotItems: 3,
      matchedCount: 2,
      missingCount: 1,
      myScannedCount: 2,
      progressPercent: 67,
    });

    const cmpMineOther = compareStockTakeSession(db, session.id, {
      statusFilter: 'mine',
      scannedBy: 'kasir2',
    });
    expect(cmpMineOther.summary.myScannedCount).toBe(0);
    expect(cmpMineOther.rows).toHaveLength(0);

    const cmpMissing = compareStockTakeSession(db, session.id, { statusFilter: 'missing' });
    expect(cmpMissing.rows.map((r) => r.Code)).toEqual(['0789']);

    // Delete scan works while active
    const firstScanId = listStockTakeScans(db, session.id)[0].id;
    const afterDelete = removeStockTakeScan(db, firstScanId, { username: 'admin1' });
    expect(afterDelete.scanned_count).toBe(1);

    // Close session
    const closed = closeStockTakeSession(db, session.id, { username: 'admin1' });
    expect(closed.status).toBe('closed');
    expect(getActiveStockTakeSession(db)).toBeNull();

    // Scanning closed session is rejected
    expect(() =>
      scanStockTakeBarcode(db, session.id, '0789', { username: 'kasir1' }),
    ).toThrow();

    // Reopen closed session to continue scanning
    const reopened = reopenStockTakeSession(db, session.id, { username: 'admin1' });
    expect(reopened.status).toBe('active');
    expect(getActiveStockTakeSession(db)?.id).toBe(session.id);

    const scanAfterReopen = scanStockTakeBarcode(db, session.id, '0789', { username: 'kasir1' });
    expect(scanAfterReopen.session.scanned_count).toBe(2);

    // Close again and start a new session
    closeStockTakeSession(db, session.id, { username: 'admin1' });
    const session2 = startStockTakeSession(db, file1.id, 'Sesi Sore', { username: 'admin1' });
    expect(session2.status).toBe('active');

    db.close();
  });
});
