import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { isAutoBackupDue, listBackupFiles, runManualBackup } from '../src/main/backup';
import { SnapshotDatabase } from '../src/main/database';
import { parseFileNameMeta, parseGenreFile, parseGenreGroupHeader, parseInventoryFile } from '../src/main/parser';
import { resolveAppPaths } from '../src/main/paths';
import { getDefaultSettings } from '../src/main/settings';
import { scanWatchFolder } from '../src/main/watchFolder';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-stok-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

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

    // Create E20261201.xlsx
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

    // Upload file1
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

    // Rescan: should be locked
    scanned = scanWatchFolder(watchDir, db);
    expect(scanned[0].status).toBe('locked');

    // Touch file1 with newer mtime -> reupload_recommended
    const newerTime = new Date(scanned[0].date_modified + 5000);
    fs.utimesSync(file1, newerTime, newerTime);
    scanned = scanWatchFolder(watchDir, db);
    expect(scanned[0].status).toBe('reupload_recommended');

    // Re-upload file1 with updated rows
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

    // Upload second file E20261202.csv for comparison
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

    // Backup test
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

    // Preview diff before re-upload
    const preview = db.previewGenreImport('genre_v2.xlsx', xlsxPath, [
      { genre: 'URVE', kelompok: 'Zurve' },       // unchanged
      { genre: 'MEMB', kelompok: 'Member Baru' }, // changed group
      { genre: 'NEWG', kelompok: 'Baru' },        // added
    ]);
    expect(preview.isFirstImport).toBe(false);
    expect(preview.added).toEqual([{ genre: 'NEWG', kelompok: 'Baru' }]);
    expect(preview.changed).toEqual([
      { genre: 'MEMB', oldGroup: 'Member', newGroup: 'Member Baru' },
    ]);
    expect(preview.removed.map((r) => r.genre)).toEqual(['LIM', 'LIP', 'LTI', 'CARD', 'KART']);

    // Re-upload replaces old data completely
    const summary2 = db.replaceGenreMappings([{ genre: 'NEWG', kelompok: 'Baru' }]);
    expect(summary2.totalGenres).toBe(1);

    const queried = db.queryGenreMappings();
    expect(queried.total).toBe(1);
    expect(queried.rows[0].genre).toBe('NEWG');
    expect(queried.rows[0].kelompok).toBe('Baru');
    expect(queried.groups).toEqual(['Baru']);

    db.close();
  });

  it('supports multiple watch folders and generates genre POS report', () => {
    const root = makeTempDir();
    const watchA = path.join(root, 'watchA');
    const watchB = path.join(root, 'watchB');
    const dataDir = path.join(root, 'data');
    fs.mkdirSync(watchA, { recursive: true });
    fs.mkdirSync(watchB, { recursive: true });
    fs.mkdirSync(dataDir, { recursive: true });

    const csvA = path.join(watchA, 'E20261201.csv');
    const csvB = path.join(watchB, 'B20261201.csv');
    const header =
      'BranchName,Warehouse,Cargo,Code,Genre,Metal,Category,SKU,Size,Calc. Method,Market Price,UOM,Quantity,Weight,MetalWeight,Certificate,NewGoodsTime,Purity';

    fs.writeFileSync(
      csvA,
      [
        header,
        'Semar Pusat,StokBanyak,C1,001,AC,Gold,Anting,SKU1,10,G,100,PCS,1,2.5,2.4,C,2026-12-09 10:00:00,24K',
        'Semar Pusat,StokBanyak,C1,002,AC,Gold,Anting,SKU1,10,G,100,PCS,2,3.5,3.4,C,2026-12-09 10:00:00,24K',
        'Semar Pusat,StokBanyak,C1,003,AS,Gold,Anting,SKU2,10,G,100,PCS,1,4.0,3.9,C,2026-12-09 10:00:00,24K',
      ].join('\n'),
      'utf-8',
    );
    fs.writeFileSync(
      csvB,
      [
        header,
        'Semar Pusat,StokBanyak,C1,004,TC,Gold,Cincin,SKU3,12,G,100,PCS,1,5.2,5.0,C,2026-12-09 10:00:00,24K',
      ].join('\n'),
      'utf-8',
    );

    const db = new SnapshotDatabase(path.join(dataDir, 'stok.db'), dataDir);
    const scanned = scanWatchFolder([watchA, watchB], db);
    expect(scanned).toHaveLength(2);

    for (const f of scanned) {
      const rows = parseInventoryFile(f.file_path);
      db.upsertSnapshotFile(
        {
          file_name: f.file_name,
          file_type_prefix: f.file_type_prefix,
          file_date_tag: f.file_date_tag,
          file_path: f.file_path,
          file_ext: f.file_ext,
          date_modified: f.date_modified,
        },
        rows,
      );
    }

    db.replaceGenreMappings([
      { genre: 'AC', kelompok: 'Biasa Anting' },
      { genre: 'AS', kelompok: 'Biasa Anting' },
      { genre: 'TC', kelompok: 'Biasa Cincin' },
    ]);

    const allReport = db.getGenreReport({
      fileDateTag: '20261201',
      branchName: 'Semar Pusat',
      warehouse: 'StokBanyak',
    });
    expect(allReport.groups).toHaveLength(2);
    expect(allReport.groups[0].kelompok).toBe('Biasa Anting');
    expect(allReport.groups[0].subtotalBrcd).toBe(3);
    expect(allReport.groups[0].subtotalQty).toBe(4);
    expect(allReport.groups[0].subtotalWeight).toBeCloseTo(10.0, 2);

    const filteredReport = db.getGenreReport({
      fileDateTag: '20261201',
      fileTypePrefix: 'B',
      kelompok: 'Biasa Cincin',
    });
    expect(filteredReport.groups).toHaveLength(1);
    expect(filteredReport.groups[0].subtotalBrcd).toBe(1);
    expect(filteredReport.groups[0].subtotalWeight).toBeCloseTo(5.2, 2);

    db.close();
  });

  it('records change_logs on upload/update and secures access with scrypt auth', () => {
    const root = makeTempDir();
    const dataDir = path.join(root, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const db = new SnapshotDatabase(path.join(dataDir, 'stok.db'), dataDir);

    const sampleRow = {
      BranchName: 'Cabang',
      Warehouse: 'WH',
      Cargo: 'C1',
      Code: '001',
      Genre: 'AC',
      Metal: 'Gold',
      Category: 'Cat',
      SKU: 'SKU1',
      Size: '10',
      'Calc. Method': 'G',
      'Market Price': 100,
      UOM: 'PCS',
      Quantity: 1,
      Weight: 1.5,
      MetalWeight: 1.4,
      Certificate: 'CRT',
      NewGoodsTime: '2026-12-10 09:00:00',
      Purity: '24K',
    };

    db.upsertSnapshotFile(
      {
        file_name: 'E20261210.csv',
        file_type_prefix: 'E',
        file_date_tag: '20261210',
        file_path: 'D:\\watch\\E20261210.csv',
        file_ext: '.csv',
        date_modified: 1000,
      },
      [sampleRow],
    );

    db.upsertSnapshotFile(
      {
        file_name: 'E20261210.csv',
        file_type_prefix: 'E',
        file_date_tag: '20261210',
        file_path: 'D:\\watch\\E20261210.csv',
        file_ext: '.csv',
        date_modified: 2000,
      },
      [sampleRow, { ...sampleRow, Code: '002' }],
    );

    const logs = db.queryChangeLogs();
    expect(logs.total).toBe(2);
    expect(logs.rows[0].action_type).toBe('UPDATE_DATA');
    expect(logs.rows[0].previous_date_modified).toBe(1000);
    expect(logs.rows[0].new_date_modified).toBe(2000);
    expect(logs.rows[0].previous_row_count).toBe(1);
    expect(logs.rows[0].new_row_count).toBe(2);
    expect(logs.rows[1].action_type).toBe('UPLOAD_BARU');

    expect(db.hasAdminAuth()).toBe(false);
    db.setupAdminAuth('superadmin', 'rahasia123');
    expect(db.hasAdminAuth()).toBe(true);
    expect(db.verifyAdminAuth('superadmin', 'rahasia123')).toBe(true);
    expect(db.verifyAdminAuth('superadmin', 'salah')).toBe(false);
    expect(db.verifyAdminAuth('userlain', 'rahasia123')).toBe(false);

    expect(db.changeAdminPassword('salah', 'superadmin', 'baru1234')).toBe(false);
    expect(db.changeAdminPassword('rahasia123', 'admin2', 'baru1234')).toBe(true);
    expect(db.verifyAdminAuth('admin2', 'baru1234')).toBe(true);

    db.close();
  });

  it('migrates legacy admin_auth into users v4, manages sessions, audit trail, and CIDR allowlist', async () => {
    const {
      createUserAccount,
      deleteUserAccount,
      getAuthSessionStatus,
      loginWithCredentials,
      logoutByToken,
      queryAuditTrail,
      resetUserPassword,
      setupInitialAdminAndLogin,
    } = await import('../src/main/services/authService');
    const { isIpAllowed, isIpInCidr } = await import('../src/main/server/auth');

    const root = makeTempDir();
    const dataDir = path.join(root, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const db = new SnapshotDatabase(path.join(dataDir, 'stok.db'), dataDir);

    // Setup initial admin via multi-user auth service
    expect(db.hasAnyUsers()).toBe(false);
    const adminLogin = setupInitialAdminAndLogin(db, 'admin_utama', 'sandi1234', '127.0.0.1');
    expect(adminLogin.user.username).toBe('admin_utama');
    expect(adminLogin.user.role).toBe('admin');

    const status = getAuthSessionStatus(db, adminLogin.token);
    expect(status.authenticated).toBe(true);
    expect(status.user?.role).toBe('admin');

    // Create operator & verify login
    const op = createUserAccount(db, 'kasir_cabang', 'kasir123', 'operator', {
      userId: adminLogin.user.id,
      username: adminLogin.user.username,
      clientIp: '192.168.1.50',
    });
    expect(op.role).toBe('operator');

    const opLogin = loginWithCredentials(db, 'kasir_cabang', 'kasir123', '192.168.1.50');
    expect(opLogin.user.role).toBe('operator');

    expect(() => loginWithCredentials(db, 'kasir_cabang', 'salah', '192.168.1.50')).toThrow();

    // Reset password and verify new login works
    resetUserPassword(db, op.id, 'kasir999', {
      userId: adminLogin.user.id,
      username: adminLogin.user.username,
    });
    const opLogin2 = loginWithCredentials(db, 'kasir_cabang', 'kasir999', '192.168.1.50');
    expect(opLogin2.user.username).toBe('kasir_cabang');

    // Cannot delete last remaining admin
    expect(() => deleteUserAccount(db, adminLogin.user.id)).toThrow();

    // Can delete operator
    deleteUserAccount(db, op.id, { userId: adminLogin.user.id, username: adminLogin.user.username });
    expect(db.listUsers()).toHaveLength(1);

    // Logout revokes token
    logoutByToken(db, adminLogin.token, '127.0.0.1');
    expect(getAuthSessionStatus(db, adminLogin.token).authenticated).toBe(false);

    const audit = queryAuditTrail(db);
    expect(audit.total).toBeGreaterThanOrEqual(5);

    // Re-opening DB preserves users and does not overwrite
    db.close();
    const db2 = new SnapshotDatabase(path.join(dataDir, 'stok.db'), dataDir);
    expect(db2.hasAnyUsers()).toBe(true);
    expect(db2.listUsers().map((u) => u.username)).toEqual(['admin_utama']);
    db2.close();

    // CIDR validation
    expect(isIpInCidr('192.168.1.45', '192.168.1.0/24')).toBe(true);
    expect(isIpInCidr('192.168.2.45', '192.168.1.0/24')).toBe(false);
    expect(isIpAllowed('127.0.0.1', ['192.168.1.0/24'])).toBe(true);
    expect(isIpAllowed('10.0.0.5', ['192.168.1.0/24'])).toBe(false);
    expect(isIpAllowed('10.0.0.5', [])).toBe(true);
  });

  it('consumes installer-bootstrap.json once, hashes admin into SQLite, and preserves existing users', async () => {
    const {
      applyInstallerAdminBootstrap,
      loginWithCredentials,
    } = await import('../src/main/services/authService');

    const root = makeTempDir();
    const dataDir = path.join(root, 'App_data');
    fs.mkdirSync(dataDir, { recursive: true });
    const db = new SnapshotDatabase(path.join(dataDir, 'stok.db'), dataDir);

    const bootstrapPath = path.join(dataDir, 'installer-bootstrap.json');
    fs.writeFileSync(
      bootstrapPath,
      JSON.stringify({ username: 'admin_toko', password: 'Pass\\123"Toko' }),
      'utf-8',
    );

    const applied = applyInstallerAdminBootstrap(db, dataDir);
    expect(applied).toBe(true);
    expect(fs.existsSync(bootstrapPath)).toBe(false);

    const logged = loginWithCredentials(db, 'admin_toko', 'Pass\\123"Toko', '127.0.0.1');
    expect(logged.user.role).toBe('admin');

    // Second bootstrap attempt when users already exist must NOT overwrite and must delete file
    fs.writeFileSync(
      bootstrapPath,
      JSON.stringify({ username: 'hacker_admin', password: 'otherpass' }),
      'utf-8',
    );
    const appliedSecond = applyInstallerAdminBootstrap(db, dataDir);
    expect(appliedSecond).toBe(false);
    expect(fs.existsSync(bootstrapPath)).toBe(false);
    expect(db.listUsers().map((u) => u.username)).toEqual(['admin_toko']);

    db.close();
  });

  it('normalizes shorthand Host IP and port inputs into clean origin URLs', async () => {
    const { normalizeHostUrl } = await import('../src/shared/url');

    expect(normalizeHostUrl('192.168.1.10:3005')).toBe('http://192.168.1.10:3005');
    expect(normalizeHostUrl('192.168.1.10:3010/')).toBe('http://192.168.1.10:3010');
    expect(normalizeHostUrl('192.168.1.10')).toBe('http://192.168.1.10:3005');
    expect(normalizeHostUrl('  localhost:3005  ')).toBe('http://localhost:3005');
    expect(normalizeHostUrl('http://192.168.1.10:3005/')).toBe('http://192.168.1.10:3005');
    expect(normalizeHostUrl('https://toko.local/')).toBe('https://toko.local');
    expect(normalizeHostUrl('   ')).toBe('');
  });
});

