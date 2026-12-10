# Inventory Report

Aplikasi desktop native Windows (berbasis **Electron + React + Vite + TypeScript + SQLite lokal**) untuk mencatat, memfilter, membandingkan, dan mencetak laporan *snapshot* stok harian secara **100% offline** di satu PC cabang.

---

## Fitur Utama

1. **Auto-Deteksi & Upload (Multi-Folder Pantauan)**
   * Memantau satu atau lebih folder *export* secara bersamaan (`watchFolders`).
   * Mendukung format `.xlsx`, `.xls`, `.csv`, `.tsv`, dan `.ods`.
   * Deteksi otomatis status file berdasarkan `date_modified`:
     * **Baru / Siap Diupload** → tombol `Upload Now` & `Upload Semua File Baru`.
     * **File Lebih Baru (Perlu Upload Ulang)** → tombol `Upload Ulang` & `Update Semua` (muncul otomatis saat ada file yang diperbarui), menjalankan *delete-old-then-insert* dalam satu transaksi SQLite.
     * **Sudah Sama / Terkunci** → mencegah duplikasi upload.
   * Integritas tipe data terjaga: `Code` (menjaga *leading zero* seperti `"0123"`) dan `NewGoodsTime` (format waktu asli tanpa konversi *timezone*) disimpan sebagai `TEXT`.

2. **Data Snapshot & Filter**
   * Tidak langsung memuat data berat saat tab dibuka; tekan tombol **Go** setelah mengatur filter.
   * Filter berdasarkan nama file, jenis prefix (`E`, `B`, dll.), rentang tanggal file, `BranchName`, `Warehouse`, `Cargo`, `Metal`, `Category`, serta pencarian `Code`/`SKU`.
   * *Pagination* cepat dan fitur **Export Hasil Filter** ke `.xlsx` atau `.csv`.

3. **Riwayat & Perbandingan**
   * Melacak riwayat kemunculan `Code` atau `SKU` di berbagai tanggal *snapshot*.
   * Membandingkan selisih `Quantity`, `Weight`, dan `MetalWeight` antara dua file/tanggal, lengkap dengan export hasil perbandingan.

4. **Pendataan Genre**
   * Import file Excel berpola 3 baris (`^Kelompok(Value:0)`, daftar genre dipisah koma, dan baris `EmplWeight` diabaikan otomatis).
   * Upload ulang Excel otomatis mengganti isi tabel `genre_mappings` dengan data terbaru.
   * Dilengkapi pencarian dan *pagination* 50 baris per halaman.

5. **Laporan POS**
   * Kotak filter inline (memilih file *snapshot* — wajib pilih salah satu dengan default file terbaru — `BranchName`, `Warehouse`, dan `Kelompok`).
   * Menghitung `Brcd = COUNT(Code)`, `Qty = SUM(Quantity)`, `Weight = SUM(Weight)` per `Genre` dan per `Kelompok`.
   * Desain struk hitam-putih `font-mono` dan dukungan **Print Format Kertas POS** (`80mm`).

6. **Pengaturan, Backup & Auto-Update**
   * **Lokasi Database:** `<folder-instalasi>\data\stok.db` (atau `./data/stok.db` saat mode *development*).
   * **Backup Manual & Auto-Backup:** Menggunakan SQLite `VACUUM INTO` (aman saat mode `WAL` aktif), lengkap dengan jadwal interval N hari dan retensi jumlah file backup.
   * **Auto-Update:** Terhubung ke **GitHub Releases** publik melalui `electron-updater` tanpa menimpa folder `data\`.

---

## Struktur Proyek

```text
├── src/
│   ├── main/               # Proses utama Electron & SQLite (node:sqlite)
│   │   ├── main.ts         # Entry point Electron, IPC handlers, auto-backup timer
│   │   ├── preload.ts      # Bridge aman ke renderer (window.electronAPI)
│   │   ├── database.ts     # Skema SQLite, migrasi user_version, query & laporan
│   │   ├── parser.ts       # Parser Excel/CSV snapshot & pendataan genre
│   │   ├── watchFolder.ts  # Pemindai multi-folder pantauan
│   │   ├── backup.ts       # Backup manual & terjadwal (VACUUM INTO)
│   │   ├── exporter.ts     # Export hasil filter & perbandingan ke XLSX/CSV
│   │   ├── settings.ts     # Baca/simpan settings.json
│   │   ├── paths.ts        # Resolusi path <app-dir>\data\stok.db
│   │   └── updater.ts      # Integrasi electron-updater (GitHub Releases)
│   ├── renderer/           # Antarmuka React + Vite + Tailwind CSS
│   │   ├── App.tsx         # Layout sidebar putih (collapsible) & routing tab
│   │   └── components/     # WatchTab, SnapshotsTab, CompareTab, GenreTab, ReportTab, SettingsTab
│   └── shared/
│       └── types.ts        # Tipe TypeScript bersama main & renderer
├── tests/
│   └── core.test.ts        # Unit test Vitest
├── package.json
├── RELEASE_GUIDE.md        # Panduan lengkap build .exe & release/update via GitHub
└── README.md
```

---

## Cara Menjalankan (Development)

Prasyarat: **Node.js v22+** (disarankan Node 22/24 karena menggunakan modul bawaan `node:sqlite`).

1. Install dependensi:
   ```bash
   npm install
   ```
2. Jalankan mode *development* (Vite + Electron):
   ```bash
   npm run dev:electron
   ```
3. Jalankan pengecekan tipe TypeScript & unit test:
   ```bash
   npm run typecheck
   npm test
   ```
4. Build produksi:
   ```bash
   npm run build
   ```
5. Build installer Windows (`.exe`):
   ```bash
   npm run dist
   ```
   Untuk langkah lengkap publikasi ke GitHub Releases dan mekanisme *auto-update*, lihat [RELEASE_GUIDE.md](RELEASE_GUIDE.md).
