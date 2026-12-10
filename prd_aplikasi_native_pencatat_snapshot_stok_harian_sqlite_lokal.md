# Product Requirements Document (PRD)
## Aplikasi Native Pencatat Snapshot Stok Harian (Lokal 1 PC)

---

## 1. Ringkasan Produk
* **Tujuan:** Menyimpan *snapshot* stok harian hasil *export* sistem toko ke database **SQLite** lokal di satu PC tanpa perlu server atau koneksi internet untuk operasional harian, agar pencarian, filter berdasarkan nama file/jenis/tanggal, serta perbandingan data lintas *snapshot* berjalan cepat dan terstruktur.
* **Target Pengguna:** Admin / operator tutup toko di satu PC lokal per cabang.
* **Gaya Pengembangan:** *Vibe coding* bertahap per modul menggunakan **TypeScript + React + Vite** sebagai antarmuka dan **SQLite** untuk penyimpanan lokal.
* **Skala Data:** Sekitar **50.000–60.000 baris per file/hari** dengan target pemakaian **jangka panjang (bertahun-tahun)**.

---

## 2. Rekomendasi Stack Teknis
* **Desktop Wrapper & Packaging:** **Electron** + `electron-builder` (menghasilkan `.exe` Windows) — memudahkan akses *file system* (memantau folder *export*, membaca `date modified`, mengelola folder `data/` lokal, dan menjalankan proses *backup*) serta akses SQLite dari *main process* Node.js tanpa *bridge* rumit.
* **Frontend:** **React + Vite + TypeScript** (dapat dipadukan dengan Tailwind CSS untuk tabel dan filter yang cepat dibuat saat *vibe coding*).
* **Database:** **SQLite** lokal (satu file `.db`), dengan `PRAGMA journal_mode = WAL;` dan *index* yang tepat sejak awal.
* **Pembaca File:** Mendukung `.xlsx` dan `.xls`, serta `.csv` (dan mudah diperluas ke format lain seperti `.tsv` atau `.ods`).
* **Auto-Update:** `electron-updater` dengan provider **GitHub Releases** (repositori publik agar PC cabang dapat mengecek dan mengunduh pembaruan tanpa perlu login akun GitHub).

---

## 3. Aturan Bisnis & Logika Utama

### A. Auto-Deteksi Folder & Proses Upload
1. Aplikasi memiliki pengaturan **Folder Pantauan (*Watch Folder*)** tempat user menyimpan file hasil *export* dari web utama (contoh penamaan file: `E20261201.xlsx`, `B20261201.xlsx`, di mana huruf depan menandakan jenis dan bagian berikutnya menandakan tanggal).
2. Saat aplikasi dibuka (dan saat tombol *scan ulang* ditekan), aplikasi membaca isi folder dan membandingkannya dengan data pada tabel `uploaded_files` di SQLite.
3. **File baru** (belum tercatat di database):
   * Ditampilkan dengan status **Baru / Siap Diupload**.
   * Dapat diproses melalui tombol **Upload Now** (per file maupun *batch* file baru).
4. **File sudah pernah diupload:**
   * Jika **`date_modified` sama persis** dengan yang tersimpan di database: **tidak bisa diupload ulang** (status *Sudah Sama / Terkunci*).
   * Jika **`date_modified` lebih baru** dari yang tersimpan di database: ditandai **Direkomendasikan Upload Ulang (File Lebih Baru)**.
5. **Alur Upload Ulang:**
   * Hapus seluruh baris di `inventory_snapshot` yang memiliki `uploaded_file_id` terkait di dalam satu transaksi database.
   * Masukkan data baru dari file yang telah diperbarui.
   * Perbarui nilai `date_modified`, `row_count`, dan `updated_at` pada tabel `uploaded_files`.

### B. Integritas Tipe Data & Nama Kolom
* **Nama kolom tabel `inventory_snapshot`:** Harus sama persis dengan judul kolom pada file asal:
  * `BranchName`
  * `Warehouse`
  * `Cargo`
  * `Code`
  * `Genre`
  * `Metal`
  * `Category`
  * `SKU`
  * `Size`
  * `"Calc. Method"`
  * `"Market Price"`
  * `UOM`
  * `Quantity`
  * `Weight`
  * `MetalWeight`
  * `Certificate`
  * `NewGoodsTime`
  * `Purity`
* **Kolom `Code` wajib `TEXT`:** Nilai seperti `"0123"` dan `"123"` harus dibedakan sebagai teks murni agar *leading zero* tidak hilang.
* **Kolom `NewGoodsTime` wajib `TEXT` apa adanya:** Format seperti `"2026-06-08 12:30:28"` harus disimpan sebagai teks mentah tanpa konversi *timezone* agar jam tetap sesuai dengan data aslinya.

### C. Lokasi Database di Folder Aplikasi & Keamanan Saat Auto-Update
1. **Lokasi Penyimpanan Database di Direktori Aplikasi (Ikut Drive Instalasi):**
   * File database SQLite (misalnya `stok.db`) beserta file konfigurasi lokal disimpan di subfolder khusus di dalam direktori instalasi aplikasi, yakni **`<folder-instalasi-aplikasi>\data\stok.db`** (contoh: jika aplikasi di-install di `D:\SnapshotStok\`, maka database berada di `D:\SnapshotStok\data\stok.db`; pada mode *development* berada di `./data/stok.db`).
   * Dengan pola ini, database tetap menyatu di folder aplikasi pada drive yang dipilih saat instalasi (seperti `D:`) tanpa bergantung pada `AppData` di drive `C:`.
   * *Catatan operasional Windows:* Instal aplikasi di folder non-sistem seperti `D:\SnapshotStok\` (hindari `C:\Program Files\` karena pembatasan izin tulis folder di Windows).
2. **Keamanan Data Saat Update Aplikasi:**
   * Proses *update* aplikasi hanya mengganti/memperbarui file program dan aset aplikasi, **tidak menghapus atau menimpa subfolder `data\`**.
   * Inisialisasi tabel/index wajib menggunakan `CREATE TABLE IF NOT EXISTS` dan `CREATE INDEX IF NOT EXISTS` (dilarang melakukan *drop* tabel otomatis saat *startup*).
   * Perubahan struktur skema di versi mendatang dikelola melalui *versioning* skema (`PRAGMA user_version`) secara bertahap.
3. **Alur Rilis & Auto-Update Cabang (GitHub Releases):**
   * Developer menaikkan versi di `package.json`, melakukan *build* `.exe` / paket rilis, dan mempublikasikannya ke **GitHub Releases** (repositori publik, tanpa menyimpan kredensial/data sensitif di dalam kode).
   * Aplikasi di PC cabang otomatis memeriksa rilis terbaru saat dibuka (serta tersedia tombol cek update manual) **tanpa perlu login akun GitHub**, mengunduh pembaruan di latar belakang, dan menerapkannya saat *restart*.
   * Koneksi internet hanya digunakan untuk pengecekan/unduhan update; seluruh fungsi operasional *import* dan *query* tetap berjalan 100% *offline* lokal.

### D. Fitur Backup Database (Manual & Auto-Backup Terjadwal)
1. **Pemilihan Folder Tujuan Backup:**
   * User dapat memilih dan menyimpan folder tujuan *backup* (misalnya ke drive lain, folder sinkronisasi lokal, atau *external drive*/*flashdisk*).
2. **Backup Manual (1 Klik):**
   * Tersedia tombol **Backup Sekarang** yang langsung membuat salinan database SQLite secara konsisten (menggunakan mekanisme *online backup* SQLite / `VACUUM INTO` agar aman walau mode `WAL` aktif) dengan penamaan file bertanggal, misalnya `stok_backup_20261209_213000.db`.
3. **Auto-Backup Terjadwal:**
   * Dapat diaktifkan atau dinonaktifkan (*toggle* On/Off).
   * **Interval jadwal dapat diatur** oleh user (misalnya setiap **1 hari**, **3 hari**, **7 hari**, atau **N hari** sekali, serta opsi memicu *auto-backup* setelah proses *upload* selesai jika jadwalnya sudah jatuh tempo).
   * **Retensi / batas jumlah file backup (opsional):** User dapat mengatur batas maksimum file *backup* yang disimpan (misalnya simpan 10 file *backup* terbaru) agar ruang penyimpanan tidak penuh, serta melihat waktu *backup* terakhir dan status sukses/gagal.

---

## 4. Rancangan Skema Database (SQLite)

### Tabel 1: `uploaded_files`
Menyimpan daftar file yang diupload beserta waktu modifikasi file dan waktu pencatatan di database:
* `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
* `file_name` (`TEXT NOT NULL UNIQUE`)
* `file_type_prefix` (`TEXT` — opsional, hasil ekstrak huruf depan nama file)
* `file_date_tag` (`TEXT` — opsional, hasil ekstrak bagian tanggal pada nama file)
* `file_path` (`TEXT NOT NULL`)
* `file_ext` (`TEXT NOT NULL`)
* `date_modified` (`INTEGER NOT NULL` — *timestamp* waktu modifikasi file asli)
* `row_count` (`INTEGER NOT NULL DEFAULT 0`)
* `created_at` (`TEXT NOT NULL` — waktu saat data file pertama kali disimpan ke DB)
* `updated_at` (`TEXT NOT NULL` — waktu saat data file terakhir diperbarui/diupload ulang)

### Tabel 2: `inventory_snapshot`
Menyimpan data *snapshot* per file dengan kolom persis sesuai file + relasi ke `uploaded_files`:
* `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
* `uploaded_file_id` (`INTEGER NOT NULL REFERENCES uploaded_files(id) ON DELETE CASCADE`)
* `BranchName` (`TEXT`)
* `Warehouse` (`TEXT`)
* `Cargo` (`TEXT`)
* `Code` (`TEXT`)
* `Genre` (`TEXT`)
* `Metal` (`TEXT`)
* `Category` (`TEXT`)
* `SKU` (`TEXT`)
* `Size` (`TEXT`)
* `"Calc. Method"` (`TEXT`)
* `"Market Price"` (`REAL`)
* `UOM` (`TEXT`)
* `Quantity` (`REAL`)
* `Weight` (`REAL`)
* `MetalWeight` (`REAL`)
* `Certificate` (`TEXT`)
* `NewGoodsTime` (`TEXT`)
* `Purity` (`TEXT`)

### Rekomendasi Index Awal
* `CREATE INDEX IF NOT EXISTS idx_snapshot_file_id ON inventory_snapshot(uploaded_file_id);`
* `CREATE INDEX IF NOT EXISTS idx_snapshot_code ON inventory_snapshot(Code);`
* `CREATE INDEX IF NOT EXISTS idx_snapshot_sku ON inventory_snapshot(SKU);`
* `CREATE INDEX IF NOT EXISTS idx_snapshot_branch_warehouse ON inventory_snapshot(BranchName, Warehouse);`
* `CREATE INDEX IF NOT EXISTS idx_uploaded_files_name ON uploaded_files(file_name);`

---

## 5. Fitur & Tab Aplikasi (MVP)
1. **Tab Auto-Deteksi & Upload:**
   * Atur folder pantauan dan tombol *refresh/scan* folder.
   * Tampilkan status tiap file (*Baru*, *Perlu Upload Ulang*, atau *Sudah Sama*) lengkap dengan informasi `date_modified` dan `created_at`.
   * Tombol **Upload Now** dengan indikator *progress* agar UI tetap responsif saat memproses 50.000–60.000 baris.
2. **Tab Data Snapshot & Filter:**
   * **Filter Nama File** (pencarian nama file, filter berdasarkan huruf depan/jenis seperti `E` atau `B`, dan rentang tanggal dari nama file).
   * Filter tambahan (`BranchName`, `Warehouse`, `Cargo`, `Metal`, `Category`), pencarian `Code` / `SKU`, dan **pagination** agar tidak me-render puluhan ribu baris sekaligus.
3. **Tab Riwayat & Perbandingan:**
   * Cek riwayat kemunculan `Code` atau `SKU` di berbagai file (`uploaded_files`).
   * Bandingkan selisih `Quantity`, `Weight`, dan `MetalWeight` antar dua file/tanggal.
4. **Tab Pengaturan, Backup & Update:**
   * Ubah lokasi folder pantauan, info lokasi (`<folder-aplikasi>\data\stok.db`) dan ukuran database, serta tombol buka folder database.
   * **Pengaturan Backup:** Pilih folder tujuan *backup*, tombol **Backup Sekarang**, pengaturan **Auto-Backup** (On/Off, interval berapa hari sekali, batas jumlah simpanan *backup*, dan info waktu *backup* terakhir).
   * Info versi aplikasi & tombol **Cek Update** (terhubung ke GitHub Releases).

---

## 6. Roadmap *Vibe Coding*
1. **Fase 1 — Fondasi Native & DB:** *Setup* Electron + React + Vite + TypeScript + SQLite di `<folder-aplikasi>\data\stok.db`, buat tabel `uploaded_files` dan `inventory_snapshot`, aktifkan `WAL` + *index*, dan pastikan `Code` serta `NewGoodsTime` aman sebagai `TEXT`.
2. **Fase 2 — Watch Folder & Bulk Import:** Bangun pemindaian folder, deteksi `date_modified`, tombol **Upload Now**, dan logika *delete-old-then-insert* saat upload ulang.
3. **Fase 3 — Eksplorasi Data & Filter Nama File:** Bangun tabel *paginated* dengan **filter nama file**, filter atribut barang, dan pencarian `Code`/`SKU`.
4. **Fase 4 — Perbandingan, Backup & Auto-Update:** Tambah fitur komparasi antar file, *export* hasil filter, fitur **Backup Manual & Auto-Backup terjadwal**, serta konfigurasi `electron-builder` + `electron-updater` untuk rilis `.exe` dan *auto-update* via GitHub Releases tanpa menimpa folder `data\`.