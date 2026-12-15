# LAPORAN PENGUJIAN AKHIR, REGRESI, DAN KESIAPAN SISTEM SPKP KAI
**Sistem Penanganan Keluhan Pelanggan (SPKP) — PT Kereta Api Indonesia (Persero)**  
**Standar Pengendalian Mutu Internal: `FR.SM/TI/033.001`**

> **Tanggal Pembaruan Dokumen:** 15 Desember 2026 (Tahap 8.4 — Sinkronisasi Dokumentasi)  
> **Branch Git:** `feat/revisi-kai`  
> **Status Verifikasi Akhir Tahap 8:** **Menunggu eksekusi Verifikasi Final pada Tahap 3** *(lihat bagian 2 & 3 di bawah)*

---

## 1. Ringkasan Implementasi yang Diuji (R1–R7 & Tahap 8.1–8.3)

Aplikasi SPKP telah melewati seluruh tahap implementasi revisi mentor KAI pada branch `feat/revisi-kai`:

1. **R1 — Autentikasi NIPP & Keamanan Akun:** Login berbasis NIPP angka (`8–18` digit), lockout `5x` gagal = `15 menit`, dan pengecekan `isActive` & `mustChangePassword` per request di `getCurrentUser()`.
2. **R2 & Tahap 5 — Manajemen User & Impor/Ekspor Excel:** CRUD akun, nonaktif tanpa hapus permanen, reset password dari konfigurasi server (`.env`), wajib ganti password saat login pertama (`/ganti-password`), serta impor/ekspor Excel user (kolom NIPP dibaca sebagai teks) dan master data.
3. **R3 — Master Data Dinamis:** CRUD Wilayah Operasional, Kategori Keluhan (beserta target SLA; kategori default dikunci), Sumber Keluhan, dan Hari Libur, tersambung ke dropdown, filter, dan grafik dashboard.
4. **R4 — SLA Hari Kerja & Perpanjangan Penolakan:** Snapshot SLA saat buat keluhan, hitung ulang saat ganti kategori, serta perpanjangan wajib `1–30` hari kerja (`SlaExtension`) saat Verifikator menolak penanganan PIC; keterangan SLA tidak ikut tercetak pada dokumen resmi `FR.SM/TI/033.001`.
5. **R5 & R6 — Laporan PIC & Laporan Periodik:** Laporan PIC per status milik sendiri (dipaksa di server) dengan penanda keterlambatan SLA, arsip laporan bulanan otomatis akhir bulan `23.59 WIB` (*read-only* semua role), serta laporan harian/mingguan manual oleh Admin.
6. **R7 — Kop Dokumen Paten:** Nomor dokumen kop `FR.SM/TI/033.001/10-2020`, tanggal `12 Oktober 2020`, dan versi `002-2020` bersifat tetap/paten dengan kolom pelaksana dan *Management Representative*.
7. **Tahap 8.1–8.3 — Keamanan, Backup, & Pembersihan Skema:** Pembatasan *quick-fill* login hanya untuk mode `development`, backup penuh seluruh 13 tabel MySQL (`scripts/backup-db.ts` & `scripts/backup-mysql.ps1`), serta penghapusan kode dan tabel usang (`Document`, `DocumentCounter`, `DocumentStatus`, `ComplaintCategory`, `Complaint.category`, `Complaint.documentId`).

---

## 2. Daftar Pemeriksaan Verifikasi Akhir (Tahap 3)

Seluruh pemeriksaan di bawah ini disiapkan untuk dijalankan pada langkah **Verifikasi Final** setelah sinkronisasi dokumentasi dan rapikan commit selesai:

| Kategori Pengujian / Pemeriksaan | Perintah / Langkah Uji | Target / Lingkup | Status Saat Ini |
|:---|:---|:---|:---|
| **Status Migrasi Database MySQL** | `npx prisma migrate status` | Database `spkp_kai` & skema 13 model | **Menunggu verifikasi** *(jalankan setelah MySQL XAMPP aktif)* |
| **Pemeriksaan Tipe TypeScript** | `.\node_modules\.bin\tsc --noEmit` | Seluruh modul proyek (`strict: true`) | **Menunggu verifikasi final** |
| **Pemeriksaan Kualitas Kode (ESLint)** | `npm run lint` | Seluruh direktori `src/` | **Menunggu verifikasi final** |
| **Unit & Integration Tests (Vitest)** | `npx vitest run` | **37 file test** di direktori `tests/` | **Menunggu verifikasi final** |
| **Kompilasi Bundel Produksi** | `npm run build` | Seluruh rute App Router & Middleware | **Menunggu verifikasi final** |
| **Uji Manual 3 Role di Browser** | Skenario Admin, PIC, dan Verifikator | Alur R1–R7 + cetak/unduh PDF & Excel | **Menunggu verifikasi final** |

---

## 3. Inventaris File Test Suites (`tests/` — 37 File)

Pengujian otomatis di folder `tests/` dikelompokkan ke dalam cakupan modul berikut:

1. **Autentikasi, RBAC & Manajemen User (7 file):**
   - `tests/auth_rbac.test.ts` — Matriks hak akses RBAC lintas role.
   - `tests/auth_must_change_password.test.ts` — Pemblokiran akses sebelum ganti password awal.
   - `tests/change_password.test.ts` — Validasi & aksi ganti password mandiri.
   - `tests/userRules.test.ts` — Validasi NIPP, aturan password, dan *self-protection* Admin.
   - `tests/users_actions.test.ts` — Server Actions manajemen user & reset password.
   - `tests/security_login_backup.test.ts` — Pengamanan *quick-fill* mode dev dan cakupan tabel `scripts/backup-db.ts` terhadap `prisma/schema.prisma`.
   - `tests/e2e_security_release.test.ts` — Penegakan guard sesi, RBAC, penguncian hapus keluhan `TERVERIFIKASI`, dan penomoran keluhan.

2. **State Machine, Validasi, & Reopen (5 file):**
   - `tests/backend_state_machine.test.ts` — Transisi status sah, larangan lompatan status, dan validasi input.
   - `tests/fase4_rbac_reopen.test.ts` — *Ownership isolation* PIC, *Separation of Duties*, serta pencegahan *self-approval* dan konkurensi *reopen*.
   - `tests/validation.test.ts` — Validasi input keluhan, penanganan PIC, verifikasi, dan reopen.
   - `tests/complaintNumber.test.ts` — Penomoran tahunan atomik `CMP-YYYY-XXX`.
   - `tests/verifikasi_menu_locking.test.ts` — Aturan penguncian edit/hapus setelah `TERVERIFIKASI`.

3. **Master Data, Hari Libur, & Perhitungan SLA Hari Kerja (12 file):**
   - `tests/masterDataRules.test.ts`, `tests/masterData_actions.test.ts`, `tests/masterLookup.test.ts` — Aturan & CRUD Master Data serta penguncian kategori default.
   - `tests/holidayRules.test.ts`, `tests/holidayLookup.test.ts`, `tests/holidays_actions.test.ts` — Manajemen daftar hari libur.
   - `tests/workingTime.test.ts`, `tests/slaSnapshot.test.ts`, `tests/slaExtension.test.ts`, `tests/slaStatus.test.ts`, `tests/verifyComplaint_sla.test.ts` — Perhitungan hari kerja (WIB, melewati akhir pekan & libur), snapshot SLA, perpanjangan penolakan Verifikator, dan status keterlambatan.
   - `tests/complaint_source_and_counter_audit.test.ts` — Sinkronisasi sumber keluhan ke Master Data dan audit counter.

4. **Impor/Ekspor Excel, Laporan, Kop Paten, Upload & UI (13 file):**
   - `tests/import_user_excel.test.ts`, `tests/import_master_excel.test.ts`, `tests/masterData_import.test.ts` — Parsing, pratinjau, dan validasi impor Excel user & master data.
   - `tests/export_admin_excel.test.ts`, `tests/export_excel_kai.test.ts` — Format spreadsheet resmi KAI dan pencegahan kebocoran data/SLA.
   - `tests/documentTemplate.test.ts`, `tests/kai_header_constant.test.ts`, `tests/kai_document_print_pdf.test.ts` — Kop paten `FR.SM/TI/033.001/10-2020` (`002-2020`), cetak/PDF laporan, dan absennya SLA di dokumen resmi.
   - `tests/pic_report.test.ts`, `tests/periodic_reports.test.ts` — Laporan PIC per status serta laporan bulanan/harian/mingguan.
   - `tests/sourceGrouping.test.ts`, `tests/ui_dashboard_phase6.test.ts`, `tests/upload_proof_image.test.ts` — Grafik sumber dinamis, filter dashboard, dan validasi unggah foto bukti.

---

## 4. Sinkronisasi Dokumentasi Proyek (Tahap 8.4)

1. `PRD.md` — Disinkronkan dengan implementasi R1–R7, MySQL, NextAuth NIPP, serta penghapusan fitur penerbitan dokumen lama.
2. `TODO.md` — Diperbarui dengan status penyelesaian Tahap 1–7 serta sub-tahap 8.1–8.4.
3. `README.md` — Diselaraskan stack, struktur direktori, panduan `.env`, migrasi/backup MySQL, dan akun seed NIPP.
4. `docs/audit-awal.md` — Dipertahankan utuh sebagai catatan historis awal proyek dengan catatan pengantar pembaruan.
5. `docs/arsitektur-skema-database.md`, `docs/aturan-bisnis.md`, `docs/matriks-hak-akses.md`, `docs/state-machine.md`, dan `docs/laporan-pengujian-akhir.md` — Disinkronkan ke arsitektur 13 model Prisma, RBAC final, SLA hari kerja, dan laporan R5–R7.

---

## 5. Risiko Operasional & Mitigasi Produksi

| Item Operasional | Risiko Potensial | Rekomendasi Mitigasi |
|:---|:---|:---|
| **Konektivitas Cloudinary CDN** | Gagal unggah foto bukti jika koneksi internet ke Cloudinary terganggu. | Pastikan koneksi jaringan stabil saat PIC mengunggah foto bukti sebelum submit verifikasi. |
| **Penjadwalan Backup & Laporan Bulanan** | Backup atau arsip bulanan tidak berjalan bila *Windows Task Scheduler* belum dikonfigurasi. | Pastikan tugas terjadwal memanggil `scripts/backup-mysql.ps1` / `npm run db:backup` dan endpoint `/api/cron/monthly-reports` berjalan rutin; sistem juga memiliki *catch-up* arsip bulanan otomatis. |
| **Rotasi Admin Peninjau Reopen** | Jika hanya ada 1 akun Admin aktif, pengajuan *reopen* oleh Admin tersebut tidak dapat disetujui sendiri. | Sediakan minimal 2 akun Admin aktif agar mekanisme *Four-Eyes Principle* tetap berjalan. |

---

## 6. Hasil Eksekusi Verifikasi Final *(Diisi Setelah Tahap 3)*

*Belum diisi — akan dilengkapi dengan hasil aktual `npx prisma migrate status`, `.\node_modules\.bin\tsc --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, dan checklist uji manual 3 role setelah Anda menjalankannya pada Tahap 3.*
