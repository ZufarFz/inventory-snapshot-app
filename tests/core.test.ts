import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { isAutoBackupDue, listBackupFiles, runManualBackup } from '../src/main/backup';
import { SnapshotDatabase } from '../src/main/database';
import {
  parseFileNameMeta,
  parseGenreFile,
  parseGenreGroupHeader,
  parseInventoryFile,
} from '../src/main/parser';
import { resolveAppPaths } from '../src/main/paths';
import { getDefaultSettings } from '../src/main/settings';
import { scanWatchFolder } from '../src/main/watchFolder';
import { makeTempDir, registerTempDirCleanup } from './helpers';

registerTempDirCleanup();

describe('Snapshot Stok Harian Core', () => {
  it('resolves database path inside <parent>/App_data/stok.db when packaged', () => {
    const root = makeTempDir();
    const appDir = path.join(root, 'InventoryReport', 'Inventory Report');
    fs.mkdirSync(appDir, { recursive: true });
    const exePath = path.join(appDir, 'Inventory Report.exe');
    const paths = resolveAppPaths({ isPackaged: true, exePath });
    expect(paths.appRootDir).toBe(appDir);
    expect(paths.dataDir).toBe(path.join(root, 'InventoryReport', 'App_data'));
    expect(paths.dbPath).toBe(path.join(root, 'InventoryReport', 'App_data', 'stok.db'));
    expect(fs.existsSync(paths.dataDir)).toBe(true);
  });

  it('parses file name prefix and date tag', () => {
    expect(parseFileNameMeta('E20261201.xlsx')).toEqual({
      file_type_prefix: 'E',
      file_date_tag: '20261201',
    });
    expect(parseFileNameMeta('B20261209.csv')).toEqual({
      file_type_prefix: 'B',
      file_date_tag: '20261209',
    });
  });

  it('preserves leading zeros in Code and raw NewGoodsTime from CSV/XLSX', () => {
    const dir = makeTempDir();
    const csvPath = path.join(dir, 'E20261201.csv');
    fs.writeFileSync(
      csvPath,
      [
        'BranchName,Warehouse,Cargo,Code,Genre,Metal,Category,SKU,Size,Calc. Method,Market Price,UOM,Quantity,Weight,MetalWeight,Certificate,NewGoodsTime,Purity',
        'Cabang A,WH1,C1,0123,Ring,Gold,Jewel,SKU-01,12,Gram,1500000,PCS,1,2.5,2.4,CERT-1,2026-06-08 12:30:28,24K',
        'Cabang A,WH1,C1,123,Ring,Gold,Jewel,SKU-02,14,Gram,1200000,PCS,2,3.0,2.8,CERT-2,2026-06-08 23:59:59,18K',
      ].join('\n'),
      'utf-8',
    );

    const rows = parseInventoryFile(csvPath);
    expect(rows).toHaveLength(2);
    expect(rows[0].Code).toBe('0123');
    expect(rows[1].Code).toBe('123');
    expect(rows[0].NewGoodsTime).toBe('2026-06-08 12:30:28');
    expect(rows[1].NewGoodsTime).toBe('2026-06-08 23:59:59');
    expect(rows[0]['Market Price']).toBe(1500000);
  });

  it('handles watch folder detection, re-upload replacement, filtering, comparison, and backup', () => {
    const root = makeTempDir();
    const watchDir = path.join(root, 'watch');
    const dataDir = path.join(root, 'data');
    const backupDir = path.join(root, 'backups');
    fs.mkdirSync(watchDir, { recursive: true });
    fs.mkdirSync(dataDir, { recursive: true });

    const db = new SnapshotDatabase(path.join(dataDir, 'stok.db'), dataDir);

    const file1 = path.join(watchDir, 'E20261201.xlsx');
    const wb1 = XLSX.utils.book_new();
    const ws1 = XLSX.utils.aoa_to_sheet([
      [
        'BranchName', 'Warehouse', 'Cargo', 'Code', 'Genre', 'Metal', 'Category', 'SKU',
        'Size', 'Calc. Method', 'Market Price', 'UOM', 'Quantity', 'Weight', 'MetalWeight',
        'Certificate', 'NewGoodsTime', 'Purity',
      ],
      [
        'Jakarta', 'Main', 'C1', '0123', 'Ring', 'Gold', 'Cat1', 'SKU-A',
        '10', 'Unit', 1000, 'PCS', 5, 10.5, 9.5, 'CRT1', '2026-06-08 12:30:28', '750',
      ],
    ]);
    XLSX.utils.book_append_sheet(wb1, ws1, 'Sheet1');
    XLSX.writeFile(wb1, file1);

    let scanned = scanWatchFolder(watchDir, db);
    expect(scanned).toHaveLength(1);
    expect(scanned[0].status).toBe('new');

    const rows1 = parseInventoryFile(file1);
    const rec1 = db.upsertSnapshotFile(
      {
        file_name: scanned[0].file_name,
        file_type_prefix: scanned[0].file_type_prefix,
        file_date_tag: scanned[0].file_date_tag,
        file_path: scanned[0].file_path,
        file_ext: scanned[0].file_ext,
        date_modified: scanned[0].date_modified,
      },
      rows1,
    );

    scanned = scanWatchFolder(watchDir, db);
    expect(scanned[0].status).toBe('locked');

    const newerTime = new Date(scanned[0].date_modified + 5000);
    fs.utimesSync(file1, newerTime, newerTime);
    scanned = scanWatchFolder(watchDir, db);
    expect(scanned[0].status).toBe('reupload_recommended');

    const updatedRows = [...rows1, { ...rows1[0], Code: '123', SKU: 'SKU-B', Quantity: 2 }];
    db.upsertSnapshotFile(
      {
        file_name: scanned[0].file_name,
        file_type_prefix: scanned[0].file_type_prefix,
        file_date_tag: scanned[0].file_date_tag,
        file_path: scanned[0].file_path,
        file_ext: scanned[0].file_ext,
        date_modified: scanned[0].date_modified,
      },
      updatedRows,
    );

    const queryRes = db.querySnapshots({ fileTypePrefix: 'E', page: 1, pageSize: 50 });
    expect(queryRes.total).toBe(2);
    expect(queryRes.rows.map((r) => r.Code)).toEqual(['0123', '123']);

    const rec2 = db.upsertSnapshotFile(
      {
        file_name: 'E20261202.csv',
        file_type_prefix: 'E',
        file_date_tag: '20261202',
        file_path: path.join(watchDir, 'E20261202.csv'),
        file_ext: '.csv',
        date_modified: Date.now(),
      },
      [{ ...rows1[0], Quantity: 8 }],
    );

    const cmp = db.compareSnapshots(rec1.id, rec2.id);
    expect(cmp.summary.changed).toBe(1);
    expect(cmp.summary.removed).toBe(1);

    const history = db.getItemHistory('0123');
    expect(history).toHaveLength(2);

    const settings = getDefaultSettings();
    settings.backup.backupFolder = backupDir;
    settings.backup.autoBackupEnabled = true;
    settings.backup.scheduleTime = '00:00';
    expect(isAutoBackupDue(settings)).toBe(true);

    const backupRes = runManualBackup(db, settings);
    expect(fs.existsSync(backupRes.backupFile.filePath)).toBe(true);
    expect(listBackupFiles(backupDir)).toHaveLength(1);
    expect(isAutoBackupDue(backupRes.updatedSettings)).toBe(false);

    expect(db.searchFileDateTags('202612')).toEqual(['20261202', '20261201']);

    db.close();
  });

  it('parses messy 3-row Excel genre files and replaces table on re-upload', () => {
    const dir = makeTempDir();
    const xlsxPath = path.join(dir, 'genre.xlsx');
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['^Zurve(Value:0)'],
      ['URVE'],
      ['EmplWeight:0 | EmplSale:0 | EmplBuyback:0 | UsSale:0 | UsBuyback:0'],
      ['^Member(Value:0)'],
      ['MEMB,CARD,KART'],
      ['EmplWeight:0 | EmplSale:200 | EmplBuyback:0 | UsSale:50 | UsBuyback:0'],
      ['^Italy Liontin(Value:0)'],
      ['LTI,LIP,LIM,'],
      ['EmplWeight:65 | EmplSale:350 | EmplBuyback:200 | UsSale:50 | UsBuyback:70'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    XLSX.writeFile(wb, xlsxPath);

    expect(parseGenreGroupHeader('^Italy Liontin(Value:0)')).toBe('Italy Liontin');

    const parsed = parseGenreFile(xlsxPath);
    expect(parsed).toEqual([
      { genre: 'URVE', kelompok: 'Zurve' },
      { genre: 'MEMB', kelompok: 'Member' },
      { genre: 'CARD', kelompok: 'Member' },
      { genre: 'KART', kelompok: 'Member' },
      { genre: 'LTI', kelompok: 'Italy Liontin' },
      { genre: 'LIP', kelompok: 'Italy Liontin' },
      { genre: 'LIM', kelompok: 'Italy Liontin' },
    ]);

    const dataDir = path.join(dir, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const db = new SnapshotDatabase(path.join(dataDir, 'stok.db'), dataDir);

    const summary1 = db.replaceGenreMappings(parsed);
    expect(summary1.totalGenres).toBe(7);
    expect(summary1.totalGroups).toBe(3);

    const preview = db.previewGenreImport('genre_v2.xlsx', xlsxPath, [
      { genre: 'URVE', kelompok: 'Zurve' },
      { genre: 'MEMB', kelompok: 'Member Baru' },
      { genre: 'NEWG', kelompok: 'Baru' },
    ]);
    expect(preview.isFirstImport).toBe(false);
    expect(preview.added).toEqual([{ genre: 'NEWG', kelompok: 'Baru' }]);
    expect(preview.changed).toEqual([
      { genre: 'MEMB', oldGroup: 'Member', newGroup: 'Member Baru' },
    ]);
    expect(preview.removed.map((r) => r.genre)).toEqual(['LIM', 'LIP', 'LTI', 'CARD', 'KART']);

    const summary2 = db.replaceGenreMappings([{ genre: 'NEWG', kelompok: 'Baru' }]);
    expect(summary2.totalGenres).toBe(1);

    const queried = db.queryGenreMappings();
    expect(queried.total).toBe(1);
    expect(queried.rows[0].genre).toBe('NEWG');
    expect(queried.rows[0].kelompok).toBe('Baru');
    expect(queried.groups).toEqual(['Baru']);

    db.close();
  });
});
