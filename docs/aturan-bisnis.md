# Spesifikasi Aturan Bisnis — SIDOKPP (Sistem Dokumentasi Penanganan dan Pengelolaan Keluhan Pelanggan)
**PT Kereta Api Indonesia (Persero)**

> **Versi Dokumen:** 4.0.0-Final  
> **Status:** Spesifikasi Aturan Bisnis Resmi (Disinkronkan dengan Implementasi Final Tahap 8)  
> **Tanggal:** 15 Desember 2026  
> **Referensi Utama:** SOP Pelayanan Keluhan KAI, Format `FR.SM/TI/033.001`, Kebijakan Revisi Mentor R1–R7

---

## 1. Latar Belakang & Ruang Lingkup

Sistem Dokumentasi Penanganan dan Pengelolaan Keluhan Pelanggan (SIDOKPP) adalah aplikasi operasional internal PT Kereta Api Indonesia (Persero) untuk mencatat, menugaskan, menindaklanjuti, memverifikasi, memantau kepatuhan waktu penyelesaian (SLA), dan melaporkan seluruh keluhan penumpang dari berbagai saluran layanan (Access by KAI, Contact Center 121, Media Sosial, Loket/Stasiun, Email, maupun saluran master data lainnya).

Sistem memfokuskan pengelolaan pada akuntabilitas peran tiga tingkat, validitas data master terpusat, pengendalian tenggat SLA berbasis hari kerja, serta standarisasi output laporan berkop paten `FR.SM/TI/033.001`.

---

## 2. Pilar Keputusan Bisnis Pokok (*Ground Truth*)

1. **Keluhan Dianggap Selesai Hanya Jika Disetujui Verifikator (*Four-Eyes Principle*):**
   Penanganan PIC tidak otomatis menutup keluhan. Keluhan resmi berstatus `TERVERIFIKASI` hanya setelah Verifikator Mutu independen menyetujui (`APPROVED`). Admin dilarang melakukan verifikasi mutu penanganan.
2. **Penolakan Verifikasi Mengembalikan Keluhan ke PIC yang Sama & Memperpanjang SLA (*Rejection Loop*):**
   Jika hasil penanganan ditolak (`REJECTED`), Verifikator wajib mengisi alasan perbaikan dan tambahan waktu perbaikan (`1–30` hari kerja). Status keluhan kembali ke `DALAM_PENANGANAN` untuk PIC yang sama dan tenggat efektif (`slaDeadline`) diperbarui via `SlaExtension`.
3. **Pemisahan Peran & Tanggung Jawab (*Separation of Duties*):**
   * PIC hanya dapat mengeksekusi keluhan yang ditugaskan kepada dirinya (`picId === user.id`).
   * Admin tidak diperbolehkan menyimpan progres tindakan perbaikan atau mengajukan verifikasi atas nama PIC.
4. **SLA Berbasis Hari Kerja Tanpa Eksposur di Dokumen Resmi:**
   Tenggat dihitung dalam hari kerja (Senin–Jumat, `1 hari = 24 jam`, zona WIB `UTC+7`, melewati hari libur di tabel `Holiday`) berdasarkan target kategori dari Master Data. Keterangan SLA hanya tampil pada tabel/detail aplikasi dan laporan pengawasan internal PIC, dan **dilarang muncul** pada dokumen rekap resmi `FR.SM/TI/033.001` (PDF, Print, maupun Excel).
5. **Pembukaan Kembali Keluhan (*Reopen*) Terkontrol & Bebas *Self-Approval*:**
   Keluhan berstatus `TERVERIFIKASI` dapat diajukan untuk dibuka kembali oleh Admin atau Verifikator. Keputusan persetujuan/penolakan dilakukan Admin dengan syarat ketat: **pemohon dilarang menyetujui atau menolak permohonannya sendiri** (*Self-Approval Prevention*).
6. **Imutabilitas Arsip Laporan Bulanan & Kop Dokumen Paten:**
   Nomor dokumen kop (`FR.SM/TI/033.001/10-2020`), tanggal dokumen (`12 Oktober 2020`), dan versi (`002-2020`) bersifat paten. Laporan bulanan dibuat otomatis tiap akhir bulan pukul `23.59 WIB` sebagai arsip resmi (*read-only* bagi seluruh role). Fitur penerbitan dokumen berbundel lama (`Document` / snapshot per batch) sudah dihapus; cetak dan ekspor diambil langsung dari data keluhan sesuai otorisasi role.

---

## 3. Matriks Keselarasan Kebijakan Bisnis

| Kode | Aspek Bisnis | Status | Mekanisme Penegakan |
|:---|:---|:---|:---|
| **R1** | **Autentikasi NIPP & Lockout** | Selesai | Login memakai NIPP angka (`5–12` digit), tanpa kolom email. Gagal login `5x` berturut-turut mengunci akun `15 menit`; user nonaktif (`isActive = false`) langsung ditolak di setiap request. |
| **R2** | **Manajemen User & Password Awal** | Selesai | Admin mengelola user, reset password, dan impor/ekspor Excel user (NIPP dibaca sebagai teks). Password awal dibaca dari konfigurasi server (`.env`), wajib diganti saat login pertama (`mustChangePassword = true`), tanpa hapus permanen akun. |
| **R3** | **Master Data Dinamis** | Selesai | Admin mengelola Wilayah Operasional, Kategori Keluhan (+ target SLA), Sumber Keluhan, dan Hari Libur, termasuk impor/ekspor Excel. Kategori bawaan `"Umum / Belum Dikategorikan"` dikunci. |
| **R4** | **SLA Hari Kerja & Perpanjangan** | Selesai | Snapshot SLA disimpan pada keluhan; perubahan kategori menghitung ulang tenggat; penolakan Verifikator wajib menambah `1–30` hari kerja (`SlaExtension`). |
| **R5** | **Laporan PIC per Status** | Selesai | PIC mencetak/mengunduh PDF laporan keluhan miliknya (`picId === user.id` dipaksa di server) per status beserta status/lama keterlambatan SLA. |
| **R6** | **Laporan Periodik (Bulanan/Harian/Mingguan)** | Selesai | Arsip bulanan otomatis tiap akhir bulan pukul `23.59 WIB` (beserta *catch-up* bila periode terlewat) + laporan harian/mingguan manual tanpa arsip. |
| **R7** | **Kop Dokumen Paten** | Selesai | `DOCUMENT_HEADER` mengunci nomor `FR.SM/TI/033.001/10-2020`, tanggal `12 Oktober 2020`, dan versi `002-2020`; petugas penandatangan & *Management Representative* dapat disesuaikan saat pratinjau/cetak laporan periodik. |

---

## 4. Spesifikasi Aturan Alur Operasional

### 4.1 Autentikasi, Akun, & Keamanan Sesi
* **Identitas Login:** NIPP numerik `5–12` digit (`src/config/auth.ts`) dan password tanpa spasi awal/akhir (`bcrypt` 10 rounds).
* **Kewajiban Ganti Password Awal:** Pengguna baru maupun pengguna yang password-nya di-reset oleh Admin berstatus `mustChangePassword = true`. Selama status ini aktif, akses ke dashboard dan seluruh API/Server Action diblokir dan pengguna dialihkan ke `/ganti-password`.
* **Proteksi Self-Change Admin:** Admin boleh mengoreksi NIPP/data user lain maupun Admin lain, tetapi **dilarang** menonaktifkan atau menurunkan role akunnya sendiri.
* **Quick-Fill Login:** Tombol pengisian cepat akun uji di `/login` hanya aktif saat `NODE_ENV === "development"`.

### 4.2 Registrasi Keluhan Baru
* **Wewenang:** Hanya role **ADMIN**.
* **Prasyarat & Validasi:**
  * Nama pelapor (`customerName`): Wajib diisi, minimal 3 karakter.
  * Uraian keluhan (`description`): Wajib diisi, minimal 10 karakter.
  * Wilayah operasional (`daopOrStation`), Sumber saluran (`source`), dan Kategori (`categoryId`): Wajib dipilih dari Master Data aktif.
  * Tanggal kejadian/pelaporan (`date`): Wajib diisi (default tanggal saat ini).
  * Penugasan PIC awal (`picId`): Opsional (hanya pengguna dengan role `PIC`).
* **Penetapan Status & SLA Awal:**
  * Tanpa `picId` &rarr; `BELUM_DITANGANI`; dengan `picId` &rarr; `DALAM_PENANGANAN`.
  * Snapshot SLA (`slaHours`, `slaStartAt`, `slaDeadlineInitial`, `slaDeadline`) dihitung otomatis dari `ComplaintCategoryMaster` dan tabel `Holiday`.
* **Penomoran Unik:** Nomor registrasi otomatis `CMP-YYYY-XXX` menggunakan `ComplaintCounter` atomik (disertai *self-healing* bila counter tertinggal).

### 4.3 Penugasan, Perubahan Data, & Penghapusan Keluhan
* **Wewenang:** Hanya role **ADMIN**.
* **Aturan Penugasan PIC:** Admin dapat menugaskan atau mengganti PIC pada status `BELUM_DITANGANI` atau `DALAM_PENANGANAN`. Dilarang mengubah PIC saat status `MENUNGGU_VERIFIKASI` atau `TERVERIFIKASI`.
* **Edit Keluhan & Hitung Ulang SLA:** Admin dapat mengedit detail keluhan selama status belum `TERVERIFIKASI`. Jika kategori berubah, tenggat SLA dihitung ulang berdasarkan target SLA kategori baru dan dicatat pada `ComplaintAuditLog`.
* **Penghapusan Keluhan:** Hanya Admin untuk keluhan yang **belum berstatus `TERVERIFIKASI`**.

### 4.4 Pelaksanaan & Penanganan oleh PIC
* **Wewenang:** Khusus role **PIC** yang ditugaskan (`complaint.picId === user.id`).
* **Mode Simpan Draf (*Work in Progress*):** Minimal salah satu kolom tindakan/catatan/foto bukti terisi; status tetap `DALAM_PENANGANAN`.
* **Pengajuan Verifikasi (*Submit for Verification*):**
  1. Tindakan Perbaikan (*Corrective Action*) minimal 10 karakter.
  2. Tindakan Pencegahan (*Preventive Action*) minimal 10 karakter.
  3. Foto Bukti lapangan (`proofImageUrl`) wajib diunggah via `/api/upload` (Cloudinary).
  4. Status berpindah ke `MENUNGGU_VERIFIKASI`, `submittedAt` tercatat, dan `submissionCount` bertambah 1.

### 4.5 Verifikasi Mutu & Perpanjangan SLA
* **Wewenang:** Mutlak role **VERIFIKATOR**.
* **Keputusan:**
  * **Setuju (`APPROVED`):** Verifikator mengisi feedback; status berubah ke `TERVERIFIKASI`, `completedAt` tercatat, dan riwayat disimpan di `Verification`.
  * **Tolak (`REJECTED`):** Verifikator wajib mengisi alasan penolakan minimal 10 karakter dan tambahan waktu perbaikan `1–30` hari kerja (`extraWorkingDays`). Status kembali ke `DALAM_PENANGANAN` untuk PIC yang sama, record `SlaExtension` dibuat, dan `slaDeadline` diperbarui dari waktu penolakan.

### 4.6 Siklus Pembukaan Kembali Keluhan (*Reopen Lifecycle*)
* **Kondisi Awal:** Status keluhan `TERVERIFIKASI` dan belum ada `ReopenRequest` berstatus `PENDING`.
* **Pengajuan:** Role `ADMIN` atau `VERIFIKATOR` wajib mengisi alasan minimal 10 karakter.
* **Keputusan (`ADMIN` Non-Pemohon):**
  * **Disetujui (`APPROVED`):** Wajib catatan keputusan Admin; status kembali ke `DALAM_PENANGANAN`, `completedAt` dikosongkan, `picId` dipertahankan.
  * **Ditolak (`REJECTED`):** Wajib alasan penolakan Admin; status tetap `TERVERIFIKASI`.

### 4.7 Pelaporan & Ekspor Resmi
* **Rekap Utama (`FR.SM/TI/033.001`):** Admin dapat mengekspor ke Excel dan PDF resmi tanpa kolom/ringkasan SLA.
* **Laporan Periodik:** Arsip bulanan otomatis dibuat di `/api/cron/monthly-reports` (akhir bulan `23.59 WIB`) dan dapat diunduh seluruh role secara *read-only* lewat `/api/reports/monthly/[period]/download`; laporan harian dan mingguan dicetak manual oleh Admin tanpa disimpan sebagai arsip.
* **Laporan PIC per Status:** PIC dapat melihat/mencetak/mengunduh PDF daftar keluhannya sendiri per status beserta status ketepatan waktu dan lama keterlambatan SLA.
