# Inventory Report

Aplikasi desktop Windows (berbasis **Electron + React + Vite + TypeScript + SQLite lokal**) untuk mencatat, memfilter, membandingkan, dan mencetak laporan *snapshot* stok harian. Mendukung mode **100% offline di satu PC** maupun **Mode Server LAN (Multi-Komputer)** tanpa install Docker atau database server terpisah.

Untuk penjelasan mendalam mengenai cara kerja Host, Client, wizard installer, serta alur penanganan IP dinamis, baca **[HOST_CLIENT_GUIDE.md](HOST_CLIENT_GUIDE.md)**. Untuk aturan struktur data dan Git workflow, lihat **[AGENT.md](AGENT.md)**.

---

## Fitur Utama

1. **Installer Wizard Terpadu & Mode Host / Client**
   - **Konfigurasi Langsung Saat Install (`.exe`):** Melalui skrip NSIS (`build/installer.nsh`), pengguna memilih peran **PC Host** atau **PC Client** saat instalasi berlangsung, lengkap dengan halaman **Ringkasan Pengaturan** sebelum proses install dimulai.
   - **Lokasi Instalasi Fleksibel & Proteksi Data Lama:** Default instalasi baru mengarah ke folder standar Windows (`%LOCALAPPDATA%\Programs\InventoryReport\` untuk per-user, atau `C:\Program Files\InventoryReport\` untuk semua pengguna) dengan normalisasi otomatis saat memilih drive/folder lain (misalnya `D:\` otomatis menjadi `D:\InventoryReport\`). Folder program (`Inventory Report\`) dan data (`App_data\`) selalu dipisah; saat update atau install ulang, instalasi lama terdeteksi otomatis sehingga `stok.db` dan `settings.json` tidak ditimpa.
   - **Pengaturan Awal Host & Client di Installer:**
     - **PC Host:** Memilih **Folder Pantauan** wajib, opsi centang **Aktifkan Akses LAN (Port 3005)** (default OFF), dan pembuatan **Akun Admin Awal** (di-hash `scrypt` pada startup Host pertama lalu file bootstrap dihapus otomatis).
     - **PC Client:** Memasukkan alamat Host saja (cukup IP & port seperti `192.168.1.10:3005` atau `192.168.1.10` tanpa perlu `http://`; otomatis dilengkapi seperti browser) dan melewati Folder Pantauan serta pembuatan Admin.
   - **Mode Terkunci & IP Host Client Fleksibel:** Peran Host dan Client dikunci setelah ditetapkan agar konfigurasi database tidak rancu. Khusus pada **PC Client**, jika IP Host berubah (DHCP) atau belum terjangkau, layar login otomatis membuka panel **Alamat Host Server** dan menjalankan **Scan LAN** agar pengguna dapat langsung memilih Host aktif yang terdeteksi.
   - **Akses Multi-Perangkat & Live Sync:** Mendukung akses via **aplikasi desktop Client** maupun **browser LAN** (`http://<ip-host>:3005`), dilengkapi pemindaian Host LAN via UDP broadcast (port `41234`), whitelist IP/subnet (`allowedCidrs`), aturan Windows Firewall otomatis (`Inventory Report LAN` TCP `3005` dan `Inventory Report LAN Discovery` UDP `41234` pada profil `private,domain`), serta **WebSocket Live Sync** (`/api/ws`).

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
   - **Lokasi Database Host:** `<folder-induk>\InventoryReport\App_data\stok.db` (mode terpaket `.exe`) atau `./data/stok.db` (mode *development*).
   - **Skema SQLite `user_version = 4`:** Migrasi inkremental aman tanpa `DROP TABLE` (`users`, `sessions`, `audit_trail`, serta kompatibel mundur dengan `admin_auth`).
   - **Backup Manual & Terjadwal:** Menggunakan SQLite `VACUUM INTO` (aman saat `WAL` aktif), kalender jadwal backup, dan retensi otomatis.
   - **Auto-Update Desktop:** Terhubung ke GitHub Releases melalui `electron-updater` tanpa menimpa folder `App_data\`.

---

## Struktur Proyek

```text
AGENT.md                      # Aturan arsitektur folder, keamanan SQLite & workflow Git
HOST_CLIENT_GUIDE.md          # Pengetahuan lengkap mekanisme Host, Client, Installer & Scan LAN
RELEASE_GUIDE.md              # Panduan build rilis & auto-update GitHub Releases
server.ts                     # Web server standalone + Vite middleware (preview / web mode)
build/
  installer.nsh               # Script NSIS: wizard pilih lokasi, mode Host/Client, admin awal, firewall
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
      FirstRunModeScreen.tsx  # Fallback pemilihan mode awal jika dijalankan tanpa setup installer
      LoginScreen.tsx         # Login, setup admin & Scan LAN otomatis saat Host tidak terjangkau
      WatchTab.tsx
      SnapshotsTab.tsx
      CompareTab.tsx
      GenreTab.tsx
      ReportTab.tsx
      SettingsTab.tsx         # Pengaturan Host/LAN, Client Host URL, Database, Backup & User
      HostInfoCard.tsx        # Toggle Akses LAN, daftar IP/URL Host, jumlah client live
      UserManagementCard.tsx  # Manajemen akun admin/operator & riwayat audit trail
      LogsTab.tsx             # Riwayat perubahan & log upload (khusus Admin)
  shared/
    types.ts                  # Tipe TypeScript bersama main, server, dan renderer
    url.ts                    # Normalisasi alamat IP/port Host otomatis (http:// & :3005)
tests/
  core.test.ts                # Unit test Vitest (core, migrasi v4, authService, bootstrap, CIDR, backup)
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

1. **Di PC Host:** Install aplikasi dalam mode **PC Host**, atau buka tab **Pengaturan & Backup** setelah login sebagai **admin** lalu klik **Aktifkan Akses LAN**. Alamat seperti `http://192.168.x.x:3005` akan ditampilkan.
2. **Di PC Client:**
   - **Via Aplikasi Desktop Client:** Install dalam mode **PC Client**. Jika IP Host berubah atau belum terhubung saat login, panel **Alamat Host Server** terbuka otomatis dan menjalankan **Scan LAN** — klik Host yang terdeteksi untuk langsung terhubung.
   - **Via Browser:** Buka alamat `http://<ip-host>:3005` lalu login menggunakan akun yang dibuat oleh Admin.
3. **Firewall Manual (Jika Mengubah Port Default `3005`):**
   Installer NSIS otomatis membuka TCP `3005` (`Inventory Report LAN`) dan UDP `41234` (`Inventory Report LAN Discovery`) pada profil `private,domain`. Jika Anda mengganti port server di Pengaturan LAN (misalnya ke `3010`), buka PowerShell/CMD sebagai Administrator di PC Host lalu jalankan:
   ```powershell
   netsh advfirewall firewall add rule name="Inventory Report LAN Custom" dir=in action=allow protocol=TCP localport=3010 profile=private,domain
   ```
