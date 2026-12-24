# Roadmap & Checklist Pengembangan SIDOKPP

> **Daftar Tugas dan Rencana Pengembangan Sistem Dokumentasi Penanganan dan Pengelolaan Keluhan Pelanggan**  
> **PT Kereta Api Indonesia (Persero)**  
> Terakhir diperbarui: 16 Desember 2026 &bull; Status: **Tahap 8 Selesai ✅ (Seluruh verifikasi akhir lulus)**

**Stack final:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Prisma + MySQL (`spkp_kai`, XAMPP), NextAuth (login NIPP), `@react-pdf/renderer`, SheetJS.

---

## Ringkasan Status

| Bagian | Status |
| :--- | :--- |
| Fondasi awal, alur tiga peran, ekspor PDF/Excel (Fase 1–3 lama) | Selesai ✅ |
| Migrasi Supabase &rarr; MySQL + NextAuth (Fase 5 lama) | Selesai ✅ |
| Penguatan hak akses PIC dan reopen | Selesai ✅ |
| Revisi mentor R1–R7 (Tahap 1–7) | Selesai ✅ |
| Tahap 8.1 – 8.3 (keamanan, backup, pembersihan) | Selesai ✅ |
| Tahap 8.4 (sinkronisasi dokumentasi) | Selesai ✅ |

---

## 🎯 Tahap 8: Finalisasi, Keamanan, Backup, Pembersihan & Dokumentasi

- [x] **8.1 Keamanan & Quick-Fill Login**
  - [x] Tombol *quick-fill* akun uji di halaman login hanya tampil pada mode development.
  - [x] Audit akhir route handler dan Server Action: validasi sesi, pembatasan role (RBAC), tidak ada kebocoran password/hash, kelengkapan `.env.example`.
- [x] **8.2 Backup MySQL**
  - [x] `scripts/backup-db.ts` (`npm run db:backup`) mencadangkan **seluruh tabel**.
  - [x] Panduan penjadwalan backup dan laporan bulanan lewat Windows Task Scheduler.
- [x] **8.3 Pembersihan Deprecated (Opsi B, sampai skema database)**
  - [x] Hapus Server Action penerbitan dokumen lama (`generateDocumentNumber`, `createDocumentBatch`, `getPublishedDocument`, `getPublishedDocumentsList`).
  - [x] Hapus tabel `Document` dan `DocumentCounter` serta kolom enum lama `Complaint.category` (diganti `categoryId` &rarr; `ComplaintCategoryMaster`) melalui migrasi Prisma.
  - [x] Test lama yang merujuk `ComplaintCategory` / `Document` disesuaikan.
- [x] **8.4 Sinkronisasi Dokumentasi**
  - [x] 8.4a `PRD.md`
  - [x] 8.4b `TODO.md` (berkas ini)
  - [x] 8.4c `README.md`
  - [x] 8.4d folder `docs/` (arsitektur skema, aturan bisnis, matriks hak akses, state machine, laporan pengujian; `audit-awal.md` hanya diberi catatan historis)
  - [x] 8.4e Verifikasi akhir: cari sisa kata usang, lalu commit
- [x] **Pengujian Akhir Menyeluruh**
  - [x] `npx tsc --noEmit` / `.\node_modules\.bin\tsc --noEmit` (0 error)
  - [x] `npm run lint` (0 ESLint warnings/errors)
  - [x] `npx vitest run` (37 file test, 359 skenario lulus — 18.05s)
  - [x] `npm run build` (Next.js 14.2.15, kompilasi produksi & 9/9 static pages berhasil)
  - [x] Uji manual akhir tiga role (Admin, PIC, Verifikator) — berfungsi dengan benar

---

## 🛠️ Revisi Mentor (R1–R7)

Dikerjakan di branch `feat/revisi-kai`.

- [x] **Kop dokumen paten (R7):** nomor dokumen kop `FR.SM/TI/033.001/10-2020` beserta versinya tetap, tidak dapat diubah.
- [x] **Login NIPP (R1):** login memakai NIPP (hanya angka), kolom email dihapus dari tabel user. Akun seed: Admin `9987459001`, PIC `9987459002`, Verifikator `9987459003`.
- [x] **Master data (R3):** CRUD wilayah operasional, kategori keluhan (7 kategori lama dipertahankan, SLA per kategori), dan sumber keluhan oleh Admin; dropdown form bersifat dinamis; wilayah, sumber, dan kategori wajib diisi.
- [x] **Hari libur dan SLA hari kerja:** tenggat dihitung dalam hari kerja; ganti kategori menghitung ulang SLA.
- [x] **Penolakan Verifikator:** wajib mengisi feedback dan tambahan waktu perbaikan (hari kerja), tercatat sebagai perpanjangan SLA.
- [x] **Tahap 4.5a–4.5d:** hitung ulang tenggat keluhan lama; filter dan grafik sumber keluhan mengikuti Master Data.
- [x] **Manajemen user (Tahap 5):** tambah, nonaktifkan (tanpa hapus permanen), reset password, ganti password saat login pertama, impor/ekspor Excel untuk user dan master data; password awal dari konfigurasi server.
- [x] **Laporan:** laporan bulanan otomatis tiap akhir bulan pukul 23.59 sebagai arsip resmi yang dapat diunduh semua role; laporan harian/mingguan manual tanpa arsip; PIC dapat mencetak laporan per status.
- [x] **Log audit:** audit keluhan (`ComplaintAuditLog`) dan audit sistem (`AuditLog`); permintaan reopen (`ReopenRequest`).
- [x] **SLA tidak tampil di dokumen resmi:** keterangan SLA hanya di tabel dan detail keluhan, bukan di PDF/Excel/cetak `FR.SM/TI/033.001`.

---

## 🔐 Hak Akses & Reopen (Penguatan, Selesai ✅)

- [x] Admin tidak dapat mengeksekusi atau menyimpan progres atas nama PIC (*Separation of Duties*); hanya PIC yang ditugaskan yang dapat mengeksekusi keluhan.
- [x] Penetapan/penggantian PIC hanya oleh Admin.
- [x] Pemohon reopen tidak dapat menyetujui permohonannya sendiri (*Four-Eyes Principle*); status PENDING dicek dalam transaksi agar aman dari proses ganda.
- [x] Reopen disetujui: status kembali `DALAM_PENANGANAN`, PIC tetap, `completedAt` dikosongkan. Reopen ditolak: status `TERVERIFIKASI` tetap dan riwayat tersimpan.

| Aksi | Admin | PIC (Ditugaskan) | PIC (Lain) | Verifikator |
|------|:---:|:---:|:---:|:---:|
| Buat keluhan | ✅ | ❌ | ❌ | ❌ |
| Tetapkan/ganti PIC | ✅ | ❌ | ❌ | ❌ |
| Simpan progres | ❌ | ✅ | ❌ | ❌ |
| Ajukan verifikasi | ❌ | ✅ | ❌ | ❌ |
| Setujui / Tolak verifikasi | ❌ | ❌ | ❌ | ✅ |
| Hapus keluhan | ✅ | ❌ | ❌ | ❌ |
| Ajukan reopen | ✅ | ❌ | ❌ | ✅ |
| Setujui/tolak reopen (bukan pemohon sendiri) | ✅ | ❌ | ❌ | ❌ |
| Kelola master data & pengguna | ✅ | ❌ | ❌ | ❌ |

---

## 📜 Riwayat Pengembangan

### Fase 1–3: Fondasi, Ekspor PDF, dan Fitur Pendukung (Selesai ✅)
- [x] Inisialisasi Next.js 14, React 18, Tailwind CSS, TypeScript, dan Prisma.
- [x] Alur tiga peran: Admin (catat & tugaskan), PIC (tindakan perbaikan/pencegahan, ajukan verifikasi), Verifikator (setujui/tolak dengan catatan wajib saat ditolak).
- [x] Cetak dan PDF format `FR.SM/TI/033.001` (A4 Landscape) dengan `@react-pdf/renderer` dan Print CSS.
- [x] PIC dapat melihat semua keluhan tetapi hanya mengeksekusi yang ditugaskan; filter "Tugas Saya".
- [x] Foto bukti hasil perbaikan wajib sebelum pengajuan verifikasi.
- [x] Field kontak pelapor, wilayah operasional, dan ekspor Excel (`xlsx`) dengan layout resmi KAI.
- [x] Unit test dengan Vitest (validasi form, RBAC, penomoran keluhan).

### Riwayat: Migrasi Supabase &rarr; MySQL + NextAuth (Selesai ✅)
Arsitektur awal memakai Supabase Cloud (PostgreSQL, Supabase Auth, Storage, RLS). Atas ketentuan mentor, database dialihkan ke MySQL.
- [x] Uninstall `@supabase/ssr`, `@supabase/supabase-js`, dan Supabase CLI; hapus `src/lib/supabase/` dan `supabase/migrations/`.
- [x] Autentikasi diganti ke NextAuth v4 (Credentials + bcrypt) dengan middleware proteksi rute.
- [x] Prisma dikonfigurasi ke provider `mysql`; seluruh query Server Action dan dashboard dikonversi ke Prisma Client.
- [x] Upload foto bukti melalui endpoint `/api/upload` (`src/lib/cloudinary.ts`).
- [x] Database `spkp_kai` dibuat di XAMPP, migrasi dan seeding dijalankan, backup diadaptasi ke Prisma.
- [x] QA end-to-end: login, redirect dashboard, tampilan data keluhan dari MySQL.

### Riwayat: Fitur yang Kemudian Dihapus atau Diganti
- **SLA versi awal (target tetap 24 jam)** dihapus menyeluruh pada tahap pembersihan awal, lalu **diperkenalkan ulang** pada revisi mentor dengan model baru (hari kerja, SLA per kategori).
- **Penerbitan dokumen berbundel** (snapshot kebal ubah, rantai revisi, `DocumentCounter`) dihapus dari UI pada commit `07c2b41`, dan kode serta tabelnya dibersihkan pada Tahap 8.3. Cetak dan ekspor kini dilakukan langsung dari data keluhan.
- **Kategori enum lama** (`Complaint.category`) diganti Master Data kategori (`categoryId`).

### Hasil Pengujian Regresi Terbaru (Tahap 8 — 15–16 Desember 2026)
- `npx prisma migrate status`: 9 migrasi ditemukan, skema `spkp_kai` mutakhir (*up to date*).
- `npx tsc --noEmit`: lulus (0 error).
- `npm run lint`: lulus (*No ESLint warnings or errors*).
- `npx vitest run`: **37 file test (359 skenario) lulus** dalam 18.05 detik.
- `npm run build`: **berhasil** (`Next.js 14.2.15`, *Generating static pages (9/9)*, Middleware `50.3 kB`, 0 error).
- Uji manual 3 role (Admin, PIC, Verifikator): berfungsi dengan benar.
