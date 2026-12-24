# Product Requirements Document (PRD)

## Sistem Dokumentasi Penanganan dan Pengelolaan Keluhan Pelanggan (SIDOKPP)
**Dokumen Standar Pengendalian Mutu Layanan: `FR.SM/TI/033.001`**  
**Versi Dokumen:** 2.0.0 &bull; **Tanggal:** 14 Desember 2026 &bull; **Status:** Aktif (disinkronkan dengan implementasi final)

---

## 1. Pendahuluan & Latar Belakang

PT Kereta Api Indonesia (Persero) senantiasa berkomitmen menjaga mutu dan kepuasan pengguna jasa transportasi perkeretaapian. Selama operasional harian, keluhan pelanggan diterima dari beragam saluran (telepon layanan pelanggan, email resmi, survei kepuasan, hingga laporan tatap muka di stasiun).

Untuk menjamin setiap keluhan tercatat, ditindaklanjuti secara nyata di lapangan, serta diverifikasi mutunya sebelum dilaporkan kepada manajemen, diperlukan **Sistem Dokumentasi Penanganan dan Pengelolaan Keluhan Pelanggan (SIDOKPP)** berbasis web yang terpusat dan akuntabel.

### 1.1 Tujuan Proyek (*Goals*)
1. **Dokumentasi Terstruktur:** Menyediakan satu portal tunggal terstandardisasi untuk mendokumentasikan keluhan pelanggan dari berbagai sumber.
2. **Pemisahan Peran yang Jelas (*Three-tier Role Governance*):**
   - **Admin (Customer Service):** Menginput keluhan, mendistribusikan penugasan, serta mengelola master data dan pengguna.
   - **PIC (Pelaksana Teknis):** Mengeksekusi tindakan perbaikan & pencegahan di lapangan lalu mengajukan verifikasi.
   - **Verifikator (Kendali Mutu):** Menguji dan memvalidasi mutu hasil eksekusi (Approve/Reject).
3. **Standarisasi Dokumen Output:** Memungkinkan cetak/ekspor rekapitulasi penanganan keluhan ke format dokumen resmi **FR.SM/TI/033.001** lengkap dengan kolom tanda tangan pelaksana dan *Management Representative (MR)*.
4. **Pengendalian Waktu Penanganan (SLA):** Setiap keluhan memiliki tenggat penanganan berdasarkan kategorinya, dihitung dalam hari kerja.

### 1.2 Batasan Sistem (*Non-Goals / Scope Boundaries*)
- Sistem ini **hanya** untuk **dokumentasi dan alur verifikasi internal**.
- Sistem **bukan** portal publik (*customer-facing*) untuk tiket keluhan mandiri oleh penumpang.
- Sistem **bukan** aplikasi pesan instan/live chat dengan penumpang.
- Sistem **tidak lagi** memiliki fitur penerbitan dokumen berbundel (*document issuance*). Cetak dan ekspor dilakukan langsung dari data keluhan.

---

## 2. Arsitektur & Teknologi

| Komponen | Teknologi |
| :--- | :--- |
| Framework web | Next.js 14 (App Router), React 18, TypeScript |
| Antarmuka | Tailwind CSS 3 (kustom penuh) |
| Database | MySQL (database `spkp_kai`, dijalankan lokal via XAMPP/phpMyAdmin) |
| ORM | Prisma |
| Autentikasi | NextAuth (Credentials Provider, login memakai NIPP, password di-hash bcrypt) |
| PDF | `@react-pdf/renderer` dan Print CSS |
| Excel | SheetJS (`xlsx`) |
| Pengujian | Vitest, TypeScript (`tsc`), ESLint |

> Catatan: basis data MySQL merupakan ketentuan dari mentor. Arsitektur lama berbasis Supabase (Auth, Storage, RLS) sudah tidak digunakan.

---

## 3. Aktor Sistem & User Persona

| Aktor / Role | Deskripsi Persona | Kebutuhan Utama |
| :--- | :--- | :--- |
| **Admin / Customer Service** | Staf CS atau Pengelola Layanan Pelanggan di kantor pusat/daop. | • Formulir input keluhan baru.<br>• Penugasan petugas PIC.<br>• Dashboard pemantauan keluhan aktif.<br>• Kelola master data (wilayah operasional, kategori + SLA, sumber keluhan, hari libur).<br>• Kelola pengguna (tambah, nonaktifkan, reset password, impor/ekspor Excel).<br>• Cetak dan ekspor laporan. |
| **PIC (Person in Charge)** | Petugas teknis operasional, sarana, prasarana, atau IT di lapangan. | • Melihat daftar keluhan dan tab "Tugas Saya".<br>• Input **Tindakan Perbaikan** dan **Tindakan Pencegahan**, unggah foto bukti.<br>• Ajukan verifikasi hasil.<br>• Cetak laporan per status penanganan. |
| **Verifikator** | Auditor mutu internal / *Quality Assurance* / Supervisor Layanan. | • Melihat keluhan berstatus `MENUNGGU_VERIFIKASI`.<br>• Menelaah tindakan PIC dan foto bukti.<br>• **Setujui (Approve)** atau **Tolak (Reject)** dengan catatan evaluasi dan tambahan waktu perbaikan. |

---

## 4. Alur Kerja & Mesin Status (*State Machine*)

```
[1. Input Keluhan Baru]
         │
         ▼
  BELUM_DITANGANI ──(Admin Menugaskan PIC)──► DALAM_PENANGANAN
                                                      ▲   │
                                     (Ditolak + Catatan)  │ (PIC Submit Tindakan)
                                                      │   ▼
                                              MENUNGGU_VERIFIKASI
                                                          │
                                                (Verifikator Menyetujui)
                                                          │
                                                          ▼
                                                    TERVERIFIKASI ──► [Siap Cetak / Ekspor]
```

### Aturan Transisi Status & Kebijakan Bisnis (*Business Rules*)
1. **Penugasan Mutlak oleh Admin:** Penugasan PIC hanya ditentukan Admin. PIC tidak dapat menugaskan diri sendiri ataupun mengubah PIC keluhan lain. PIC dipilih dari pengguna ber-role PIC.
2. **Visibilitas vs Hak Eksekusi PIC:** PIC dapat melihat seluruh keluhan (koordinasi operasional), namun **hanya dapat mengeksekusi** (mengisi tindakan, mengunggah bukti, mengajukan verifikasi) pada keluhan yang ditugaskan kepada dirinya.
3. **Kewajiban Bukti Foto:** PIC **wajib mengunggah foto bukti hasil perbaikan** sebelum dapat mengajukan verifikasi.
4. Keluhan baru tanpa PIC berstatus `BELUM_DITANGANI`. Jika Admin langsung menunjuk PIC, status otomatis `DALAM_PENANGANAN`.
5. Saat PIC mengajukan verifikasi, sistem memvalidasi kelengkapan: Tindakan Perbaikan, Tindakan Pencegahan, dan Foto Bukti. Jika lengkap, status menjadi `MENUNGGU_VERIFIKASI`.
6. Jika Verifikator menyetujui (`APPROVED`), status menjadi `TERVERIFIKASI`. Jika menolak (`REJECTED`), Verifikator **wajib** mengisi feedback tertulis **dan tambahan waktu perbaikan (hari kerja)**; status kembali ke `DALAM_PENANGANAN` untuk direvisi PIC yang sama.
7. **Wilayah, sumber, dan kategori keluhan wajib diisi** pada form keluhan.

### 4.1 Aturan SLA (Service Level Agreement)
- Tenggat dihitung dalam **hari kerja** (bukan jam kerja), dengan asumsi 1 hari = 24 jam. Hari libur diambil dari master data **Hari Libur**.
- Target SLA ditentukan **per kategori keluhan** dan dapat diatur Admin.
- Mengganti kategori keluhan **menghitung ulang** tenggat SLA.
- Penolakan Verifikator menambah tenggat sesuai tambahan waktu perbaikan yang diisi (tercatat sebagai perpanjangan SLA).
- Keterangan SLA (target, tenggat, status) **hanya tampil di tabel dan detail keluhan**. SLA **tidak dicantumkan** pada dokumen resmi PDF, Excel, maupun cetak `FR.SM/TI/033.001`.

---

## 5. Kebutuhan Fungsional (*Functional Requirements*)

### 5.1 Modul Autentikasi & Hak Akses (FR-AUTH)
- **FR-AUTH-01:** Login memakai **NIPP (hanya angka)** dan password melalui NextAuth (Credentials), dengan password tersimpan sebagai hash bcrypt. Tidak ada kolom email pada data pengguna.
- **FR-AUTH-02:** Sistem menerapkan *Role-Based Access Control (RBAC)* di tingkat antarmuka, Server Actions, dan route handler; sesi divalidasi di sisi server.
- **FR-AUTH-03:** Pengguna yang belum login dialihkan ke `/login`.
- **FR-AUTH-04:** Pengguna baru atau yang di-reset wajib **mengganti password** pada login pertama. Password awal sama untuk semua role dan diambil dari konfigurasi server (bukan dari kode).
- **FR-AUTH-05:** Pengguna tidak dihapus permanen, hanya **dinonaktifkan**; pengguna nonaktif tidak dapat login.
- **FR-AUTH-06:** Tombol *quick-fill* akun uji pada halaman login **hanya tampil pada mode development** dan tidak ikut ke produksi.

### 5.2 Modul Pencatatan & Penugasan Keluhan (FR-INPUT)
- **FR-INPUT-01:** Admin dapat mencatat keluhan dengan atribut:
  - Nomor Keluhan otomatis (`CMP-YYYY-XXX`, memakai penghitung atomik)
  - Tanggal Kejadian / Laporan
  - Nama Pelanggan / Pelapor
  - Kontak Pelapor (opsional)
  - **Wilayah Operasional** (dari master data)
  - **Sumber Keluhan** (dari master data)
  - **Kategori Keluhan** (dari master data, menentukan SLA)
  - Deskripsi Masalah
  - Penugasan PIC (ditentukan mutlak oleh Admin)
- **FR-INPUT-02:** Admin dapat mengedit detail keluhan dan mengubah penugasan PIC.
- **FR-INPUT-03:** Admin dapat menghapus keluhan (dengan konfirmasi).
- **FR-INPUT-04:** Perubahan penting pada keluhan (status, kategori, PIC, SLA) tercatat pada **log audit keluhan**.
- **FR-INPUT-05:** Keluhan yang sudah `TERVERIFIKASI` dapat dibuka kembali melalui **permintaan reopen** yang diputuskan Admin.

### 5.3 Modul Master Data (FR-MASTER)
- **FR-MASTER-01:** Admin dapat melakukan CRUD **Wilayah Operasional**, **Kategori Keluhan** (beserta SLA per kategori), dan **Sumber Keluhan**.
- **FR-MASTER-02:** Dropdown pada form, filter, dan grafik dashboard mengikuti master data secara dinamis.
- **FR-MASTER-03:** Admin dapat mengelola daftar **Hari Libur** yang dipakai perhitungan SLA hari kerja.
- **FR-MASTER-04:** Data pengguna dan master data dapat **diimpor dan diekspor melalui Excel**.
- **FR-MASTER-05:** Kategori keluhan memakai 7 kategori yang sudah ada dan tidak boleh dihapus sembarangan; daftar kategori resmi dapat disesuaikan Admin melalui CRUD.

### 5.4 Modul Penanganan oleh PIC (FR-PIC)
- **FR-PIC-01:** PIC dapat melihat seluruh keluhan serta memfilter tab "Tugas Saya".
- **FR-PIC-02:** PIC hanya dapat mengeksekusi keluhan yang `picId`-nya sesuai akun yang login. Admin maupun PIC lain dilarang memanipulasi progres penanganan (*Separation of Duties*).
- **FR-PIC-03:** PIC dapat menyimpan draf tindakan tanpa mengajukan verifikasi (status tetap `DALAM_PENANGANAN`).
- **FR-PIC-04:** PIC wajib mengunggah foto bukti hasil perbaikan sebelum mengajukan verifikasi.
- **FR-PIC-05:** PIC dapat mengajukan verifikasi hanya jika tindakan perbaikan, tindakan pencegahan, dan foto bukti lengkap. Timestamp `submittedAt` tersimpan otomatis.
- **FR-PIC-06:** Penolakan verifikasi mengembalikan keluhan ke `DALAM_PENANGANAN` dengan PIC yang sama (*Rejection Loop*).

### 5.5 Modul Verifikasi Mutu (FR-VERIFY)
- **FR-VERIFY-01:** Verifikator dapat memeriksa tindakan perbaikan, tindakan pencegahan, dan foto bukti.
- **FR-VERIFY-02:** Verifikator dapat menyetujui (`APPROVED`) sehingga status menjadi `TERVERIFIKASI`. Admin dilarang melakukan verifikasi (*Four-Eyes Principle*).
- **FR-VERIFY-03:** Verifikator dapat menolak (`REJECTED`) dengan kewajiban mengisi feedback dan tambahan waktu perbaikan.
- **FR-VERIFY-04:** Setiap keputusan verifikasi dicatat historis pada tabel `Verification`.

### 5.6 Modul Laporan, Cetak & Ekspor (FR-EXPORT)
- **FR-EXPORT-01:** Sistem menghasilkan dokumen rekapitulasi berstandar formulir **FR.SM/TI/033.001** (A4 Landscape) dengan `@react-pdf/renderer` / Print CSS. Nomor dokumen dan versi pada kop bersifat **paten** dan tidak berubah.
- **FR-EXPORT-02:** **Laporan bulanan** dibuat otomatis setiap akhir bulan pukul **23.59**, disimpan sebagai **arsip resmi**, dan dapat diunduh oleh semua role.
- **FR-EXPORT-03:** **Laporan harian dan mingguan** dibuat manual dengan pilihan periode dan **tidak diarsipkan**.
- **FR-EXPORT-04:** PIC dapat mencetak laporan **per status** (dalam penanganan, menunggu verifikasi, terverifikasi).
- **FR-EXPORT-05:** Sistem menyediakan ekspor rekapitulasi ke **Excel (`.xlsx`)** dengan format tabel resmi KAI, dengan cakupan data menyesuaikan role (Admin: semua, PIC: tugasnya, Verifikator: verifikasi).

---

## 6. Spesifikasi Dokumen Output (`FR.SM/TI/033.001`)

1. **Kop Surat Resmi:** Logo PT Kereta Api Indonesia (Persero) dan judul *"DAFTAR REKAPITULASI KELUHAN PELANGGAN"*.
2. **Metadata Kendali Mutu:** Nomor formulir `FR.SM/TI/033.001`, nomor dokumen kop `FR.SM/TI/033.001/10-2020`, dan versi kop. **Seluruhnya paten, tidak boleh diubah.**
3. **Tabel Rincian Rekapitulasi:** No. urut & nomor keluhan, tanggal laporan, nama pelanggan, sumber laporan, uraian keluhan, tindakan penanganan (perbaikan & pencegahan), status mutu, dan nama PIC. **Tanpa kolom/keterangan SLA.**
4. **Blok Otorisasi & Tanda Tangan:** Kolom Pelaksana (Petugas SIDOKPP) dan Mengetahui (*Management Representative*).

---

## 7. Kebutuhan Non-Fungsional (*Non-Functional Requirements*)

- **Keamanan:** Validasi sesi pada setiap Server Action dan route handler, pembatasan role (RBAC), password di-hash bcrypt, tidak ada kebocoran hash pada respons, konfigurasi rahasia hanya lewat `.env` (templat pada `.env.example`), dan akun uji cepat hanya di mode development.
- **Pencadangan (*Backup*):** Skrip `scripts/backup-db.ts` mencadangkan **seluruh tabel** database `spkp_kai`; penjadwalan backup dan laporan bulanan dijalankan melalui Windows Task Scheduler.
- **Performa:** Dashboard dirender dengan React Server Components dan indeks pada kolom Foreign Key dan Status.
- **Aksesibilitas & UI Responsif:** Antarmuka responsif untuk tablet dan desktop operasional.
- **Integritas Data:** Penghapusan keluhan dibatasi untuk Admin; pengguna hanya dinonaktifkan; perubahan penting tercatat pada log audit.
- **Pengujian:** Perubahan diuji dengan `tsc --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, dan uji manual tiga role.