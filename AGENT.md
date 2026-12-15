# Aturan Arsitektur, Keamanan & Git Workflow - Inventory Report

Dokumen ini adalah panduan wajib bagi developer dan AI agent yang mengerjakan proyek **Inventory Report**.

## 1. Struktur Folder Instalasi & Data (WAJIB DIPATUHI)

Pada PC cabang (mode terpaket `.exe`), struktur folder instalasi **selalu terpisah menjadi 2 folder**:

```text
D:\InventoryReport\
  Inventory Report\   <- File program Electron & aset aplikasi (di-update/ditimpa oleh installer)
  App_data\           <- Database SQLite (stok.db) & konfigurasi (settings.json)
```

* **Aturan Utama:**
  * Proses update atau *reinstall* **HANYA boleh mengganti isi folder `Inventory Report\`**.
  * Folder **`App_data\` DILARANG KERAS dihapus, di-reset, atau ditimpa** saat update aplikasi maupun saat instalasi ulang.
  * Di mode *development* (`!app.isPackaged`), database tetap berada di `./data/stok.db`.

## 2. Keamanan Skema SQLite Saat Update

* Inisialisasi tabel dan index **wajib** selalu memakai `CREATE TABLE IF NOT EXISTS` dan `CREATE INDEX IF NOT EXISTS`.
* **Dilarang keras** melakukan `DROP TABLE` atau menghapus data saat *startup*.
* Perubahan struktur tabel atau penambahan kolom pada versi baru **wajib** dilakukan secara inkremental menggunakan `PRAGMA user_version` (migrasi aman tanpa menghilangkan data lama). Saat ini skema berada pada `user_version = 6`.
* **Aturan Indexing & Query Case-Insensitive:**
  * Semua query filter atau `JOIN` teks yang bersifat case-insensitive **wajib** memakai ekspresi yang sama persis dengan expression index di `src/main/db/schema.ts`, yaitu `UPPER(TRIM(kolom))`, agar SQLite selalu dapat memanfaatkan index dan tidak melakukan *full table scan*.
  * Untuk query agregasi besar (seperti Laporan POS pada `inventory_snapshot`), lakukan filter dan `GROUP BY` pada tabel snapshot terlebih dahulu sebelum `LEFT JOIN` ke tabel mapping (`genre_mappings`).

## 3. Pengaturan Watch Folder & Kontrol Akses Berbasis Role

* Folder pantauan awal dapat dipilih saat proses instalasi NSIS (`settings.json` dibuat di `App_data\` hanya jika belum ada).
* Aplikasi menggunakan layar autentikasi terpadu (`LoginScreen`) dengan dua role pada tabel `users`:
  * **`admin`**: memiliki akses ke Pengaturan Server LAN, Manajemen Akun & Audit Trail, Database & Watch Folders, Backup Database, Import Genre, dan tab Logs Perubahan.
  * **`operator`**: hanya memiliki akses operasional (Auto-Deteksi & Upload, Data Snapshot & Filter, Riwayat & Perbandingan, Laporan POS, dan ringkasan sesi di Pengaturan).
* Validasi role `admin` **wajib** ditegakkan di backend — baik pada IPC Electron Host (`requireHostAdmin()`) maupun middleware HTTP API (`requireAdmin`), bukan hanya di UI renderer.

## 4. Arsitektur Mode Server LAN & Service Layer

* Seluruh logika bisnis utama harus berada di `src/main/services/*` sebagai *single source of truth* yang dipakai bersama oleh IPC Host (`src/main/main.ts`) dan route HTTP (`src/main/server/api.ts`). Jangan menduplikasi logika bisnis antara IPC dan HTTP.
* Pada PC Host desktop, akses LAN (`settings.server.lanEnabled`) **default OFF** (`false`) dan hanya mulai listen di `bindAddress:port` saat diaktifkan oleh Admin.
* Pada mode Client (`settings.server.mode === 'client'`), aplikasi tidak boleh membuka atau membuat `stok.db` lokal; seluruh operasi diteruskan ke Host melalui HTTP API dan WebSocket (`/api/ws`).

## 5. Modularitas & Batas Maksimal Ukuran File (WAJIB <= 300 Baris)

* Setiap file kode sumber, skrip installer/build, dan unit test (`src/**`, `tests/**`, `build/**`, `installer/**`, `server.ts`) **wajib memiliki maksimal 300 baris fisik per file** (termasuk baris kosong).
* Pengecualian hanya berlaku untuk artifak hasil build, lockfile, dan aset statis arsip (`node_modules/`, `dist/`, `dist-electron/`, `release/`, `package-lock.json`, `bun.lock`, `public/assets/`).
* **Wajib Split:** Jika penambahan fitur atau perubahan kode membuat suatu file melampaui **300 baris**, developer dan AI agent **wajib langsung memecahnya (split)** menjadi modul/komponen/route/repository yang lebih kecil dan fokus dengan tanggung jawab tunggal (*single responsibility*), tanpa mengubah perilaku publik atau melanggar batas arsitektur layer.

## 6. Aturan Git & Alur Commit Lokal (Untuk Download & Push Manual)

* **Remote Repository:** `https://github.com/ZufarFz/inventory-snapshot-app.git` (`origin`, branch `main`).
* **Kebijakan Eksekusi Commit:**
  * AI agent **hanya boleh membuat `git commit` lokal** ketika diminta secara eksplisit oleh user (atau saat instruksi user mencakup penyimpanan commit).
  * Jangan pernah meminta, mencatat, atau menyimpan Personal Access Token (PAT), SSH private key, atau password GitHub di dalam file repo maupun percakapan.
  * Karena AI Studio sandbox tidak terhubung langsung dengan autentikasi tulis GitHub, proses commit dilakukan secara lokal di workspace ini agar user dapat mengunduh hasil repo dan menjalankan `git push origin main` dari komputer lokal.
* **Checklist Wajib Sebelum Commit:**
  1. Pastikan `.gitignore` aktif dan tidak ada file sensitif atau artifak yang ikut ter-stage (`node_modules/`, `dist/`, `dist-electron/`, `release/`, `data/`, `*.db*`, `.env*`, `.aistudio/`, `bun.lock`).
  2. Pastikan **tidak ada satu pun file kode/skrip/test yang melebihi 300 baris** (split terlebih dahulu jika ada yang lewat batas).
  3. Jalankan pemeriksaan kualitas kode: `npm run typecheck`, `npm run lint`, dan `npm test` (semua wajib lulus sebelum commit dibuat).
  4. Periksa `git status` dan `git diff --cached --stat` agar perubahan bersih dan tidak mengandung perubahan line-ending masal yang tidak disengaja.
  5. Gunakan pesan commit yang jelas dan konvensional (`feat: ...`, `fix: ...`, `docs: ...`, `chore: ...`, `refactor: ...`) dengan ringkasan singkat yang akurat terhadap isi perubahan.
