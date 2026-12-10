# Aturan Arsitektur & Update — Inventory Report

Dokumen ini adalah panduan wajib bagi developer dan AI agent yang mengerjakan proyek **Inventory Report**.

## 1. Struktur Folder Instalasi & Data (WAJIB DIPATUHI)

Pada PC cabang (mode terpaket `.exe`), struktur folder instalasi **selalu terpisah menjadi 2 folder**:

```text
D:\InventoryReport\
├── Inventory Report\   <- File program Electron & aset aplikasi (di-update/ditimpa oleh installer)
└── App_data\           <- Database SQLite (stok.db) & konfigurasi (settings.json)
```

* **Aturan Utama:**
  * Proses update atau *reinstall* **HANYA boleh mengganti isi folder `Inventory Report\`**.
  * Folder **`App_data\` DILARANG KERAS dihapus, di-reset, atau ditimpa** saat update aplikasi maupun saat instalasi ulang.
  * Di mode *development* (`!app.isPackaged`), database tetap berada di `./data/stok.db`.

## 2. Keamanan Skema SQLite Saat Update

* Inisialisasi tabel dan index **wajib** selalu memakai `CREATE TABLE IF NOT EXISTS` dan `CREATE INDEX IF NOT EXISTS`.
* **Dilarang keras** melakukan `DROP TABLE` atau menghapus data saat *startup*.
* Perubahan struktur tabel atau penambahan kolom pada versi baru **wajib** dilakukan secara inkremental menggunakan `PRAGMA user_version` (migrasi aman tanpa menghilangkan data lama).

## 3. Pengaturan Watch Folder (Folder Pantauan)

* Folder pantauan awal dipilih oleh operator/teknisi saat proses instalasi NSIS (`settings.json` dibuat di `App_data\` hanya jika belum ada).
* Di dalam aplikasi, daftar folder pantauan dan tombol tambah/ubah folder **disembunyikan** dari pengguna biasa; pengelolaan folder pantauan di tab Pengaturan hanya muncul setelah admin login melalui shortcut rahasia (`Ctrl + Shift + L`).
