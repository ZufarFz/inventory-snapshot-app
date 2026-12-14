# Panduan Arsitektur & Penggunaan Mode Host dan Client

Dokumen ini menjadi referensi bersama bagi **pengguna (admin/operator)** maupun **AI agent di sesi chat baru** mengenai cara kerja instalasi, penguncian peran, koneksi jaringan LAN, serta penanganan perubahan IP pada aplikasi **Inventory Report**.

---

## 1. Ringkasan Peran: PC Host vs PC Client vs Web Client

| Aspek | PC Host (Desktop `.exe`) | PC Client (Desktop `.exe`) | Web Client (Browser LAN) |
| :--- | :--- | :--- | :--- |
| Penyimpanan Database (`stok.db`) | Ya, tersimpan lokal di `App_data\` | Tidak ada database lokal | Tidak ada database lokal |
| Folder Pantauan (`watchFolders`) | Memantau folder export lokal di PC Host | Tidak memantau folder lokal; dapat memicu scan folder Host atau upload file lokal ke Host | Sama seperti Client (upload via browser ke Host) |
| Server HTTP & WebSocket | Menjalankan server LAN di port `3005` jika **Akses LAN** diaktifkan | Menghubungi server Host via HTTP REST + WebSocket (`/api/ws`) | Dilayani langsung oleh server Host via `http://<ip-host>:3005` |
| Akun Pengguna (`users`) | Menyimpan & memverifikasi seluruh akun di SQLite Host | Login memakai akun yang terdaftar di PC Host | Login memakai akun yang terdaftar di PC Host |
| Penguncian Mode | Dikunci sebagai `host` setelah dipilih | Dikunci sebagai `client` setelah dipilih | Otomatis berjalan sebagai Web Client |

**Kebijakan Penguncian Mode:**
- Setelah PC ditetapkan sebagai **Host** atau **Client**, aplikasi **mengunci mode tersebut** secara permanen (tidak ada tombol pindah mode di UI, dan IPC `app:setMode` di backend menolak perpindahan antara `host` dan `client`).
- Tujuannya mencegah error database atau hilangnya koneksi karena perpindahan mode yang tidak disengaja.
- Jika suatu PC benar-benar harus diganti perannya (misalnya bekas Client ingin dijadikan Host), lakukan uninstall atau hapus `App_data\settings.json` terlebih dahulu lalu jalankan installer ulang.

---

## 2. Alur Installer Windows (NSIS)

Skrip installer berada pada `build/installer.nsh` (dengan `allowToChangeInstallationDirectory: false` di `package.json` agar halaman kustom berjalan terintegrasi).

### 2.1 Pemilihan Lokasi Instalasi & Pemisahan Folder Data
1. **Default Instalasi Baru:** Mengarah ke lokasi standar aplikasi Windows (`C:\Users\<NamaUser>\AppData\Local\Programs\InventoryReport\` untuk instalasi per-user, atau `C:\Program Files\InventoryReport\` jika mode semua pengguna).
2. **Normalisasi Drive / Folder Tujuan:** Saat pengguna memilih drive atau folder lain melalui tombol **Browse...** (misalnya `D:\` atau `E:\Aplikasi`), kotak tujuan otomatis dinormalisasi menjadi `D:\InventoryReport\` atau `E:\Aplikasi\InventoryReport\`.
3. **Struktur Wajib Dua Folder:**
   - `...\InventoryReport\Inventory Report\` -> file program Electron & aset aplikasi (aman ditimpa saat update).
   - `...\InventoryReport\App_data\` -> file `stok.db` dan `settings.json` (tidak pernah dihapus atau ditimpa saat update/uninstall).
4. **Deteksi Otomatis Instalasi Lama:**
   - Installer memeriksa registry `InstallLocation` serta folder umum `App_data\` (`stok.db` atau `settings.json`).
   - Jika `App_data\` sudah ada (proses update atau install ulang), wizard otomatis melewati langkah pemilihan mode, folder pantauan, URL Host, dan pembuatan admin, lalu langsung menampilkan halaman **Ringkasan** dengan data lama tetap utuh.

### 2.2 Alur Wizard Instalasi Baru
- **Jika Memilih Mode PC Host:**
  1. Memilih **Folder Pantauan** file export `.xlsx`/`.csv` (wajib diisi).
  2. Opsi centang **Aktifkan Akses LAN otomatis setelah terpasang (Port 3005)** (default **tidak dicentang / OFF**).
  3. Mengisi form **Akun Admin Awal** (username min. 3 karakter, password min. 4 karakter + konfirmasi).
     - Installer menulis kredensial sementara ke `App_data\installer-bootstrap.json`.
     - Saat aplikasi Host pertama kali menyala, `applyInstallerAdminBootstrap()` di `src/main/services/authService.ts` langsung mengenkripsinya dengan `scrypt` ke tabel `users` SQLite dan **langsung menghapus** `installer-bootstrap.json`.
  4. Halaman **Ringkasan Pengaturan Instalasi** sebelum tombol **Install**.
- **Jika Memilih Mode PC Client:**
  1. Mengisi **Alamat Server Host** — cukup ketik IP dan port (misal `192.168.1.10:3005`, atau cukup `192.168.1.10`) tanpa perlu mengetik `http://` atau `https://`; awalan `http://` dan port default `:3005` (jika port dikosongkan) akan ditambahkan otomatis. Langkah Folder Pantauan dan pembuatan Admin otomatis dilewati.
  2. Halaman **Ringkasan Pengaturan Instalasi** sebelum tombol **Install**.

### 2.3 Konfigurasi Firewall Otomatis
Saat instalasi berjalan, NSIS menambahkan dua rule Windows Firewall pada profil `private,domain`:
- `Inventory Report LAN` (Inbound **TCP** port `3005`) untuk akses HTTP API, WebSocket, dan Web UI.
- `Inventory Report LAN Discovery` (Inbound **UDP** port `41234`) agar fitur **Scan LAN** bisa menemukan PC Host aktif di jaringan.

---

## 3. Cara Menangani IP Host Dinamis (DHCP) di Sisi Client

Karena IP lokal PC Host bisa berubah saat router restart (DHCP), aplikasi **Client tetap diizinkan mengubah alamat Host secara fleksibel** meski mode-nya terkunci sebagai Client:

1. **Mekanisme Scan LAN (`src/main/server/discovery.ts`):**
   - PC Host yang mengaktifkan **Akses LAN** menjalankan UDP responder di port `41234`.
   - PC Client mengirim broadcast `INVENTORY_REPORT_DISCOVER_V1` ke seluruh subnet aktif; setiap Host yang online dan mengaktifkan LAN membalas beserta port HTTP dan versi aplikasinya.
   - Syarat agar Scan LAN berhasil: Host dan Client berada pada segmen LAN/Wi-Fi yang sama, Akses LAN Host dalam kondisi **Aktif**, dan router tidak memblokir broadcast UDP (tidak mengaktifkan *AP/Client Isolation*).
2. **Deteksi Host Tidak Terjangkau Saat Client Dibuka:**
   - `clientProxy.ts` memakai batas waktu `4000 ms` saat mengecek status login ke Host.
   - Jika Host mati, Akses LAN belum dinyalakan, atau IP Host berubah, aplikasi tidak macet di layar memuat: `getAuthStatus()` mengembalikan `hostUnreachable: true`.
   - `LoginScreen` otomatis membuka panel **Alamat Host Server**, menampilkan banner peringatan bahwa IP lama tidak terjangkau, dan **otomatis menjalankan Scan LAN**.
   - Pengguna cukup mengklik alamat Host aktif yang terdeteksi (atau mengetik IP baru secara manual lalu klik **Hubungkan**), tanpa perlu menginstall ulang aplikasi Client.
3. **Pembaruan URL Host Setelah Login:**
   - Admin juga dapat mengganti atau menguji alamat IP Host kapan saja lewat tab **Pengaturan** -> **Mode Client — Koneksi ke PC Host** (`Scan Host LAN`, `Uji Koneksi`, `Simpan & Hubungkan`).

---

## 4. Peta File Penting & Batasan Teknis (Untuk AI Agent)

Jika melanjutkan pengembangan di sesi chat baru, periksa komponen berikut sebelum mengubah alur Host/Client:

- `build/installer.nsh`: Wizard NSIS multi-halaman (lokasi install, mode, konfigurasi Host/Client, admin awal, ringkasan, firewall, dan proteksi `App_data\`).
- `src/main/paths.ts`: Penentuan path `App_data\stok.db` & `settings.json` pada build terpaket vs `./data/` saat development.
- `src/main/main.ts`: Inisialisasi Host vs Client, penguncian `app:setMode`, lifecycle LAN server (`lanEnabled`), dan konsumsi `installer-bootstrap.json`.
- `src/main/clientProxy.ts`: Adapter HTTP + WebSocket Client (`timeout` 4 detik pada `ping` dan `getAuthStatus`, fallback `hostUnreachable`).
- `src/main/server/`:
  - `httpServer.ts` & `api.ts`: Endpoint REST API Host (memakai service layer yang sama dengan IPC).
  - `auth.ts`: Validasi token sesi & middleware `requireAdmin` + CIDR allowlist (`allowedCidrs`).
  - `ws.ts`: Siaran event `upload:progress` dan `data:changed` ke semua client terhubung.
  - `discovery.ts`: UDP broadcast scanner & responder pada port `41234`.
- `src/renderer/components/LoginScreen.tsx`: Login terpadu, auto-open pemilih Host & auto-Scan LAN saat `hostUnreachable`, tanpa tombol pindah ke Host.
- `src/renderer/components/SettingsTab.tsx` & `HostInfoCard.tsx`: Toggle Akses LAN Host, allowlist CIDR, serta pengubah alamat Host untuk Client (tanpa tombol pindah mode).

**Pantangan Arsitektur:**
1. Jangan menambah tombol pindah antara mode `host` dan `client` di UI maupun melonggarkan validasi di `app:setMode`.
2. Jangan pernah membuka atau membuat file `stok.db` ketika `settings.server.mode === 'client'`.
3. Jangan menghapus, memindahkan, atau menimpa `App_data\` pada alur installer maupun auto-update.
4. Seluruh hak akses `admin` wajib divalidasi di backend (`requireHostAdmin` / `requireAdmin`), bukan hanya di UI React.
