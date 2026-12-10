# Panduan Lengkap Build `.exe`, Release ke GitHub, dan Auto-Update

Dokumen ini menjelaskan langkah demi langkah dari awal sampai akhir untuk:
1. Menyiapkan repositori GitHub publik untuk **Inventory Report**.
2. Mengonfigurasi `package.json` agar terhubung ke GitHub Releases.
3. Melakukan *build* installer Windows (`.exe`).
4. Mempublikasikan rilis pertama (`v1.0.0`) ke GitHub Releases.
5. Meng-install di PC cabang dengan aman (agar folder `data\stok.db` tidak hilang).
6. Merilis versi update berikutnya (`v1.0.1`, `v1.1.0`, dst.) dan cara PC cabang menerima *auto-update*.

---

## 1. Persiapan Repositori GitHub (Sekali di Awal)

`electron-updater` mengambil pembaruan dari **GitHub Releases** pada repositori **publik** (agar PC cabang tidak perlu login akun GitHub saat mengecek/mengunduh update).

> **Penting:** Pastikan tidak pernah menyimpan password, API key, atau data toko sensitif ke dalam kode sumber karena repositori bersifat publik.

1. Buat repositori baru di GitHub (visibility: **Public**), misalnya:
   * Owner / Username GitHub: `tokoku` (ganti dengan username/organisasi GitHub Anda)
   * Nama Repo: `inventory-report`
2. Hubungkan folder proyek lokal ke GitHub (jika belum):
   ```bash
   git init
   git add .
   git commit -m "Initial commit Inventory Report v1.0.0"
   git branch -M main
   git remote add origin https://github.com/OWNER_ANDA/NAMA_REPO_ANDA.git
   git push -u origin main
   ```

---

## 2. Konfigurasi `package.json`

Buka file `package.json` dan cari bagian `build.publish`:

```json
  "build": {
    "appId": "com.inventory.snapshotstok",
    "productName": "Inventory Report",
    "directories": {
      "output": "release"
    },
    "files": [
      "dist/**/*",
      "dist-electron/**/*",
      "package.json"
    ],
    "win": {
      "target": [
        {
          "target": "nsis",
          "arch": ["x64"]
        }
      ]
    },
    "nsis": {
      "oneClick": false,
      "allowToChangeInstallationDirectory": true,
      "perMachine": false,
      "deleteAppDataOnUninstall": false
    },
    "publish": [
      {
        "provider": "github",
        "owner": "OWNER_PLACEHOLDER",
        "repo": "REPO_PLACEHOLDER"
      }
    ]
  }
```

Ganti `OWNER_PLACEHOLDER` dan `REPO_PLACEHOLDER` dengan username/organisasi dan nama repositori GitHub Anda, misalnya:
```json
    "publish": [
      {
        "provider": "github",
        "owner": "tokoku",
        "repo": "inventory-report"
      }
    ]
```

> Catatan konfigurasi NSIS di atas:
> * `oneClick: false` dan `allowToChangeInstallationDirectory: true`: Memungkinkan operator cabang memilih folder instalasi di drive `D:` (misal `D:\InventoryReport\`) sehingga tidak terblokir izin tulis folder sistem Windows `C:\Program Files\`.
> * `deleteAppDataOnUninstall: false`: Menjaga data tetap aman saat proses *update* atau *reinstall*.

---

## 3. Build File Installer `.exe`

Pastikan semua tes lulus dan build bersih sebelum membuat `.exe`:

```bash
npm run typecheck
npm test
npm run dist
```

Perintah `npm run dist` akan menjalankan `npm run build` (`vite build` + `tsc -p tsconfig.electron.json`) lalu menjalankan `electron-builder --win`.

Setelah selesai, cek folder `release/`. Anda akan menemukan file-file penting berikut:
1. `Inventory Report Setup 1.0.0.exe` → File installer untuk PC cabang.
2. `Inventory Report Setup 1.0.0.exe.blockmap` → File peta blok untuk *delta update* yang lebih hemat kuota.
3. `latest.yml` → **WAJIB ADA!** File manifest berisi nomor versi terbaru dan hash SHA512 yang dibaca oleh `electron-updater`.

---

## 4. Publikasi Rilis ke GitHub Releases

Ada 2 cara untuk mempublikasikan ke GitHub Releases: **Manual lewat Browser** atau **Otomatis lewat CLI**.

### Cara A: Upload Manual lewat Website GitHub (Paling Mudah)
1. Buka repositori Anda di GitHub → klik menu **Releases** (di sisi kanan) → klik **Draft a new release**.
2. Pada **Choose a tag**, ketik `v1.0.0` (harus diawali huruf `v` + nomor versi sesuai `package.json`) → pilih **Create new tag: v1.0.0 on publish**.
3. Isi **Release title**, misalnya `Inventory Report v1.0.0`.
4. Isi catatan rilis (opsional).
5. Pada kotak **Attach binaries by dropping them here or selecting them**, seret dan unggah **ketiga file** dari folder `release/`:
   * `Inventory Report Setup 1.0.0.exe`
   * `Inventory Report Setup 1.0.0.exe.blockmap`
   * `latest.yml`
6. Pastikan opsi **Set as the latest release** tercentang, lalu klik **Publish release**.

### Cara B: Upload Otomatis dengan `GH_TOKEN`
Jika ingin langsung build dan publish dari terminal:
1. Buat **Personal Access Token (Classic)** di GitHub (`Settings` → `Developer settings` → `Personal access tokens` → `Tokens (classic)`) dengan izin `repo`.
2. Set environment variable di PowerShell/CMD:
   ```powershell
   $env:GH_TOKEN="ghp_token_github_anda"
   npm run build
   npx electron-builder --win --publish always
   ```
3. `electron-builder` akan membuat draft release di GitHub dan mengunggah `.exe`, `.blockmap`, serta `latest.yml`. Buka GitHub Releases jika statusnya masih *Draft* dan klik **Publish release**.

---

## 5. Instalasi Pertama di PC Cabang

1. Unduh `Inventory Report Setup 1.0.0.exe` dari halaman GitHub Releases.
2. Jalankan installer `.exe` di PC cabang.
3. Saat diminta memilih folder instalasi, **arahkan ke folder non-sistem di drive D** (atau drive lain selain `C:\Program Files\`), misalnya:
   ```text
   D:\InventoryReport\
   ```
4. Setelah aplikasi dibuka, database SQLite dan konfigurasi otomatis dibuat di:
   ```text
   D:\InventoryReport\data\stok.db
   D:\InventoryReport\data\settings.json
   ```
5. Seluruh operasional harian (scan folder, upload Excel/CSV, filter, laporan POS, dan backup) berjalan **100% offline**.

---

## 6. Langkah-Langkah Jika Ada Update Aplikasi (Misal ke `v1.0.1`)

Setiap kali Anda memperbaiki bug atau menambah fitur baru:

### Langkah 1: Naikkan Versi di `package.json`
Ubah field `"version"` di `package.json`:
```json
  "name": "snapshot-stok-harian",
  "version": "1.0.1",
```
*(Gunakan format Semantic Versioning: `MAJOR.MINOR.PATCH`, misalnya `1.0.0` → `1.0.1` atau `1.1.0`.)*

### Langkah 2: Commit & Push Perubahan Kode
```bash
git add .
git commit -m "Release v1.0.1: perbaikan & fitur baru"
git push
```

### Langkah 3: Build Ulang Installer `.exe`
```bash
npm run typecheck
npm test
npm run dist
```
Di folder `release/` akan muncul:
* `Inventory Report Setup 1.0.1.exe`
* `Inventory Report Setup 1.0.1.exe.blockmap`
* `latest.yml` (berisi info versi `1.0.1`)

### Langkah 4: Publish Release Baru di GitHub
1. Buka GitHub → **Releases** → **Draft a new release**.
2. Buat tag baru `v1.0.1`.
3. Unggah **ketiga file baru** (`Inventory Report Setup 1.0.1.exe`, `Inventory Report Setup 1.0.1.exe.blockmap`, dan `latest.yml`).
   > **Jangan lupa `latest.yml`!** Tanpa file `latest.yml` yang baru, aplikasi di PC cabang tidak akan tahu ada versi `1.0.1`.
4. Klik **Publish release**.

---

## 7. Bagaimana Proses Auto-Update Berjalan di PC Cabang?

1. Ketika PC cabang terhubung internet dan aplikasi **Inventory Report** dibuka (atau operator menekan tombol **Cek Update** di tab **Pengaturan & Backup**):
   * `electron-updater` membaca `latest.yml` dari GitHub Releases publik (tanpa perlu login).
2. Jika versi di GitHub lebih baru dari versi terpasang:
   * Aplikasi mengunduh file pembaruan di latar belakang sambil menampilkan persentase progres di tab **Pengaturan & Backup**.
3. Setelah unduhan selesai:
   * Muncul tombol **Restart & Pasang v1.0.1** (atau otomatis terpasang saat aplikasi ditutup dan dibuka kembali).
4. **Keamanan Database Saat Update:**
   * Installer NSIS hanya mengganti file program aplikasi di `D:\InventoryReport\`.
   * Subfolder `D:\InventoryReport\data\` (berisi `stok.db` dan `settings.json`) **tidak disentuh atau dihapus**.
   * Saat versi baru pertama kali dijalankan, skema SQLite diperbarui secara bertahap menggunakan `PRAGMA user_version` dan `CREATE TABLE/INDEX IF NOT EXISTS` tanpa menghapus data lama.

---

## Troubleshooting Umum

* **Tombol "Cek Update" mengatakan mode development:**
  Auto-update hanya berjalan pada aplikasi yang sudah di-build menjadi `.exe` (`app.isPackaged === true`), bukan saat menjalankan `npm run dev:electron`.
* **Error izin tulis / database gagal dibuat di Windows:**
  Pastikan aplikasi di-install di folder seperti `D:\InventoryReport\`, bukan di `C:\Program Files\`.
* **Update tidak terdeteksi di PC cabang:**
  1. Pastikan `build.publish.owner` dan `build.publish.repo` di `package.json` sudah benar dan repo GitHub berstatus **Public**.
  2. Pastikan nomor `version` di `package.json` sudah dinaikkan sebelum `npm run dist`.
  3. Pastikan file `latest.yml` ikut diunggah ke GitHub Release terbaru dan release sudah di-**Publish** (bukan Draft/Pre-release).
