import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SnapshotDatabase } from '../src/main/database';
import { parseInventoryFile } from '../src/main/parser';
import { isIpAllowed, isIpInCidr } from '../src/main/server/auth';
import {
  applyInstallerAdminBootstrap,
  createUserAccount,
  deleteUserAccount,
  getAuthSessionStatus,
  loginWithCredentials,
  logoutByToken,
  queryAuditTrail,
  resetUserPassword,
  setupInitialAdminAndLogin,
} from '../src/main/services/authService';
import { scanWatchFolder } from '../src/main/watchFolder';
import { normalizeHostUrl } from '../src/shared/url';
import { makeTempDir, registerTempDirCleanup } from './helpers';

registerTempDirCleanup();

describe('POS Report, Multi-User Auth, Bootstrap & LAN Security', () => {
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

    expect(db.hasAnyUsers()).toBe(false);
    db.setupFirstAdminUser('superadmin', 'rahasia123');
    expect(db.hasAnyUsers()).toBe(true);
    expect(db.verifyUserCredentials('superadmin', 'rahasia123')?.role).toBe('admin');
    expect(db.verifyUserCredentials('superadmin', 'salah')).toBeNull();
    expect(db.verifyUserCredentials('userlain', 'rahasia123')).toBeNull();

    expect(db.changeAdminPassword('salah', 'superadmin', 'baru1234')).toBe(false);
    expect(db.changeAdminPassword('rahasia123', 'admin2', 'baru1234')).toBe(true);
    expect(db.verifyUserCredentials('admin2', 'baru1234')?.role).toBe('admin');

    db.close();
  });

  it('manages users, sessions, audit trail, and CIDR allowlist', () => {
    const root = makeTempDir();
    const dataDir = path.join(root, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const db = new SnapshotDatabase(path.join(dataDir, 'stok.db'), dataDir);

    expect(db.hasAnyUsers()).toBe(false);
    const adminLogin = setupInitialAdminAndLogin(db, 'admin_utama', 'sandi1234', '127.0.0.1');
    expect(adminLogin.user.username).toBe('admin_utama');
    expect(adminLogin.user.role).toBe('admin');

    const status = getAuthSessionStatus(db, adminLogin.token);
    expect(status.authenticated).toBe(true);
    expect(status.user?.role).toBe('admin');

    const op = createUserAccount(db, 'kasir_cabang', 'kasir123', 'operator', {
      userId: adminLogin.user.id,
      username: adminLogin.user.username,
      clientIp: '192.168.1.50',
    });
    expect(op.role).toBe('operator');

    const opLogin = loginWithCredentials(db, 'kasir_cabang', 'kasir123', '192.168.1.50');
    expect(opLogin.user.role).toBe('operator');
    const opLoginUpper = loginWithCredentials(db, 'KASIR_CABANG', 'kasir123', '192.168.1.50');
    expect(opLoginUpper.user.username).toBe('kasir_cabang');
    const opLoginMixed = loginWithCredentials(db, '  Kasir_Cabang  ', 'kasir123', '192.168.1.50');
    expect(opLoginMixed.user.username).toBe('kasir_cabang');
    expect(() => loginWithCredentials(db, 'kasir_cabang', 'Kasir123', '192.168.1.50')).toThrow();
    expect(() => loginWithCredentials(db, 'kasir_cabang', 'salah', '192.168.1.50')).toThrow();
    expect(() => createUserAccount(db, 'KASIR_CABANG', 'pass1234', 'operator')).toThrow();

    resetUserPassword(db, op.id, 'kasir999', {
      userId: adminLogin.user.id,
      username: adminLogin.user.username,
    });
    const opLogin2 = loginWithCredentials(db, 'kasir_cabang', 'kasir999', '192.168.1.50');
    expect(opLogin2.user.username).toBe('kasir_cabang');

    expect(() => deleteUserAccount(db, adminLogin.user.id)).toThrow();

    deleteUserAccount(db, op.id, {
      userId: adminLogin.user.id,
      username: adminLogin.user.username,
    });
    expect(db.listUsers()).toHaveLength(1);

    logoutByToken(db, adminLogin.token, '127.0.0.1');
    expect(getAuthSessionStatus(db, adminLogin.token).authenticated).toBe(false);

    const audit = queryAuditTrail(db);
    expect(audit.total).toBeGreaterThanOrEqual(5);

    db.close();
    const db2 = new SnapshotDatabase(path.join(dataDir, 'stok.db'), dataDir);
    expect(db2.hasAnyUsers()).toBe(true);
    expect(db2.listUsers().map((u) => u.username)).toEqual(['admin_utama']);
    db2.close();

    expect(isIpInCidr('192.168.1.45', '192.168.1.0/24')).toBe(true);
    expect(isIpInCidr('192.168.2.45', '192.168.1.0/24')).toBe(false);
    expect(isIpAllowed('127.0.0.1', ['192.168.1.0/24'])).toBe(true);
    expect(isIpAllowed('10.0.0.5', ['192.168.1.0/24'])).toBe(false);
    expect(isIpAllowed('10.0.0.5', [])).toBe(true);
  });

  it('consumes installer-bootstrap.json once, hashes admin into SQLite, and preserves existing users', () => {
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

  it('normalizes shorthand Host IP and port inputs into clean origin URLs', () => {
    expect(normalizeHostUrl('192.168.1.10:3005')).toBe('http://192.168.1.10:3005');
    expect(normalizeHostUrl('192.168.1.10:3010/')).toBe('http://192.168.1.10:3010');
    expect(normalizeHostUrl('192.168.1.10')).toBe('http://192.168.1.10:3005');
    expect(normalizeHostUrl('  localhost:3005  ')).toBe('http://localhost:3005');
    expect(normalizeHostUrl('http://192.168.1.10:3005/')).toBe('http://192.168.1.10:3005');
    expect(normalizeHostUrl('https://toko.local/')).toBe('https://toko.local');
    expect(normalizeHostUrl('   ')).toBe('');
  });
});
