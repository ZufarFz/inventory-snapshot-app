# Inventory Report

Aplikasi desktop Windows (berbasis **Electron + React + Vite + TypeScript + SQLite lokal**) untuk mencatat, memfilter, membandingkan, dan mencetak laporan *snapshot* stok harian. Mendukung mode **100% offline di satu PC** maupun **Mode Server LAN (Multi-Komputer)** tanpa install Docker atau database server terpisah.

---

## Fitur Utama

1. **Mode Host & Client (Server LAN Opsional)**
   - **First-Run Mode Selector (`FirstRunModeScreen`):** Pada aplikasi desktop terpaket, pemilihan awal menanyakan apakah komputer berfungsi sebagai **PC Host** (penyimpan database `stok.db`) atau **PC Client** (terhubung ke Host melalui jaringan LAN).
   - **Toggle "Aktifkan Akses LAN" (Default OFF):** Di tab Pengaturan Host, admin dapat menyalakan atau mematikan server HTTP + WebSocket (default port `3005`) secara langsung tanpa restart aplikasi.
   - **Akses Multi-Perangkat:** Komputer lain di jaringan LAN yang sama dapat mengakses data lewat **browser** (`http://<ip-host>:3005`) tanpa install apa pun, atau melalui aplikasi **Inventory Report** dalam mode Client.
   - **Auto-Discovery & Live Sync:** Dilengkapi pemindaian Host LAN via UDP broadcast (port `41234`), whitelist IP/subnet (`allowedCidrs`), dukungan opsional HTTPS/TLS di `settings.json`, aturan Windows Firewall otomatis (`Inventory Report LAN` TCP `3005`, profil `private,domain`) di installer NSIS, serta **WebSocket Live Sync** (`/api/ws`) untuk progres upload dan pembaruan layar otomatis antar pengguna.

2. **Autentikasi Multi-User & Kontrol Akses Berbasis Role**
   - Halaman login terpadu (`LoginScreen`) dengan setup akun Admin pertama kali saat database baru dibuat.
   - Mendukung dua role:
     - **`admin`**: akses penuh ke Pengaturan Host/LAN, Manajemen Akun & Audit Trail (`UserManagementCard`), Database & Watch Folders, Import Genre, Backup Database, dan Logs Perubahan.
     - **`operator`**: akses operasional untuk Auto-Deteksi & Upload, Data Snapshot & Filter, Riwayat & Perbandingan, Laporan POS, dan informasi sesi di Pengaturan.
   - Kata sandi di-hash menggunakan `scrypt` + salt dengan verifikasi `timingSafeEqual`, token sesi Bearer disimpan pada tabel `sessions`, dan login dilindungi rate limiter.

3. **Auto-Deteksi & Upload (Multi-Folder Pantauan & Upload Web/Client)**
   - Pada PC Host, memantau satu atau lebih folder *export* secara bersamaan (`watchFolders`) dengan format `.xlsx`, `.xls`, `.csv`, `.tsv`, dan `.ods`.
   - Deteksi otomatis status file berdasarkan `date_modified` (**Baru / Siap Diupload**, **File Lebih Baru**, **Sudah Sama / Terkunci**), menjalankan *delete-old-then-insert* dalam satu transaksi SQLite.
   - Pada mode Client/Browser, mendukung upload langsung dari file lokal melalui `multipart/form-data` ke server Host.
   - Integritas tipe data terjaga: `Code` (menjaga *leading zero* seperti `"0123"`) dan `NewGoodsTime` (format waktu asli tanpa konversi *timezone*) disimpan sebagai `TEXT`.

4. **Data Snapshot & Filter**
   - Tidak langsung memuat data berat saat tab dibuka; tekan tombol **Go** setelah mengatur filter.
   - Filter berdasarkan nama file, jenis prefix (`E`, `B`, dll.), rentang tanggal file, `BranchName`, `Warehouse`, `Cargo`, `Metal`, `Category`, serta pencarian `Code`/`SKU`.
   - *Pagination* cepat dan fitur **Export Hasil Filter** ke `.xlsx` atau `.csv` (di browser langsung terunduh sebagai file download).

5. **Riwayat & Perbandingan**
   - Melacak riwayat kemunculan `Code` atau `SKU` di berbagai tanggal *snapshot*.
   - Membandingkan selisih `Quantity`, `Weight`, dan `MetalWeight` antara dua file/tanggal, lengkap dengan export hasil perbandingan.

6. **Pendataan Genre**
   - Import file Excel berpola 3 baris (`^Kelompok(Value:0)`, daftar genre dipisah koma, dan baris `EmplWeight` diabaikan otomatis).
   - Upload ulang Excel otomatis mengganti isi tabel `genre_mappings` dengan data terbaru (Admin).
   - Dilengkapi pencarian dan *pagination* 50 baris per halaman.

7. **Laporan POS**
   - Filter inline (`snapshot`, `BranchName`, `Warehouse`, dan `Kelompok`) dengan rekap `Brcd = COUNT(Code)`, `Qty = SUM(Quantity)`, `Weight = SUM(Weight)` per `Genre` dan per `Kelompok`.
   - Desain struk hitam-putih `font-mono` dan dukungan **Print Format Kertas POS** (`80mm`).

8. **Database, Backup, Logs & Auto-Update**
   - **Lokasi Database Host:** `<folder-induk>\App_data\stok.db` (mode terpaket `.exe`) atau `./data/stok.db` (mode *development*).
   - **Skema SQLite `user_version = 4`:** Migrasi inkremental aman tanpa `DROP TABLE` (`users`, `sessions`, `audit_trail`, serta kompatibel mundur dengan `admin_auth`).
   - **Backup Manual & Terjadwal:** Menggunakan SQLite `VACUUM INTO` (aman saat `WAL` aktif), kalender jadwal backup, dan retensi otomatis.
   - **Auto-Update Desktop:** Terhubung ke GitHub Releases melalui `electron-updater` tanpa menimpa folder `App_data\`.

---

## Struktur Proyek

```text
server.ts                     # Web server standalone + Vite middleware (preview / web mode)
build/
  installer.nsh               # Script NSIS: layout App_data, settings awal, rule firewall LAN :3005
installer/
  OnlineInstaller.cs          # Stub online installer Windows
src/
  main/
    main.ts                   # Entry point Electron Host/Client, IPC, tray, auto-backup, sync LAN server
    preload.ts                # Bridge aman window.electronAPI (IPC lokal vs proxy Client)
    clientProxy.ts            # Adapter HTTP + WebSocket saat Electron berjalan di mode Client
    database.ts               # Skema SQLite v4 (node:sqlite), migrasi aman, query & audit trail
    parser.ts                 # Parser Excel/CSV snapshot & pendataan genre
    watchFolder.ts            # Pemindai multi-folder pantauan
    backup.ts                 # Backup manual & terjadwal (VACUUM INTO)
    exporter.ts               # Export hasil filter & perbandingan ke XLSX/CSV & buffer download
    settings.ts               # Baca/simpan settings.json (termasuk konfigurasi server LAN)
    paths.ts                  # Resolusi path App_data\stok.db dan ./data/stok.db
    updater.ts                # Integrasi electron-updater (GitHub Releases)
    services/                 # Lapisan service bersama (dipakai IPC Host & HTTP API)
      authService.ts
      watchService.ts
      snapshotService.ts
      compareService.ts
      genreService.ts
      reportService.ts
      backupService.ts
      settingsService.ts
      logsService.ts
    server/                   # HTTP API, WebSocket, Static UI & LAN Discovery
      httpServer.ts
      api.ts
      auth.ts
      ws.ts
      static.ts
      discovery.ts
  renderer/
    App.tsx                   # Routing tab, role guard, listener live sync WebSocket
    main.tsx                  # Bootstrap React + polyfill window.electronAPI untuk browser
    lib/
      api.ts                  # Adapter fetch + WebSocket untuk mode browser/web
    components/
      FirstRunModeScreen.tsx  # Pemilihan mode awal Host atau Client
      LoginScreen.tsx         # Login & setup admin pertama kali
      WatchTab.tsx
      SnapshotsTab.tsx
      CompareTab.tsx
      GenreTab.tsx
      ReportTab.tsx
      SettingsTab.tsx         # Pengaturan Host/LAN, Client, Database, Backup & User
      HostInfoCard.tsx        # Toggle Akses LAN, daftar IP/URL Host, jumlah client live
      UserManagementCard.tsx  # Manajemen akun admin/operator & riwayat audit trail
      LogsTab.tsx             # Riwayat perubahan & log upload (khusus Admin)
  shared/
    types.ts                  # Tipe TypeScript bersama main, server, dan renderer
tests/
  core.test.ts                # Unit test Vitest (core, migrasi v4, authService, CIDR, backup)
```

---

## Cara Menjalankan (Development & Build)

Prasyarat: **Node.js v22+** (menggunakan modul bawaan `node:sqlite`).

1. Install dependensi:
   ```bash
   npm install
   ```
2. Jalankan mode web server + Vite preview (port `3000`):
   ```bash
   npm run dev
   ```
3. Jalankan mode *development* desktop (Vite + Electron):
   ```bash
   npm run dev:electron
   ```
4. Jalankan pengecekan tipe TypeScript, lint, dan unit test:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```
5. Build produksi (renderer + main process):
   ```bash
   npm run build
   ```
6. Build installer Windows (`.exe`):
   ```bash
   npm run dist
   ```
   Untuk langkah rilis ke GitHub Releases dan mekanisme *auto-update*, lihat [RELEASE_GUIDE.md](RELEASE_GUIDE.md).

---

## Panduan Singkat Penggunaan Mode LAN & Firewall

1. **Di PC Host:** Buka aplikasi sebagai **PC Host**, masuk sebagai akun **admin**, lalu buka tab **Pengaturan & Backup** dan klik **Aktifkan Akses LAN**. URL seperti `http://192.168.x.x:3005` akan ditampilkan.
2. **Di PC Client:**
   - **Via Browser:** Buka alamat `http://<ip-host>:3005` lalu login menggunakan akun yang dibuat oleh Admin.
   - **Via Aplikasi Desktop Client:** Pilih mode **PC Client**, klik **Scan Host LAN** atau ketik URL Host, uji koneksi, lalu login.
3. **Firewall Manual (Jika Mengubah Port Default `3005`):**
   Installer NSIS otomatis membuka port `3005` TCP pada profil jaringan `private,domain`. Jika Anda mengganti port di Pengaturan LAN (misalnya ke `3010`), buka PowerShell/CMD sebagai Administrator di PC Host lalu jalankan:
   ```powershell
   netsh advfirewall firewall add rule name="Inventory Report LAN Custom" dir=in action=allow protocol=TCP localport=3010 profile=private,domain
   ```
