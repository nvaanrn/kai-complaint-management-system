# Spesifikasi Arsitektur Skema Database — SIDOKPP
**PT Kereta Api Indonesia (Persero)**

> **Versi Dokumen:** 4.0.0-Final  
> **Status:** Spesifikasi Skema Database Resmi (Disinkronkan dengan `prisma/schema.prisma` Tahap 8.3)  
> **Tanggal:** 15 Desember 2026  
> **ORM & Database:** Prisma v5.22.0 / MySQL (`spkp_kai`, InnoDB, `utf8mb4_unicode_ci`)

---

## 1. Ringkasan Desain Skema Database

Skema basis data SIDOKPP terdiri dari **13 model aktif** yang dirancang untuk mendukung operasional penanganan keluhan pelanggan PT KAI secara akuntabel dan siap audit:

1. **Autentikasi Berbasis NIPP & Kebijakan Keamanan Akun:** Model `User` memakai `nipp` unik (menggantikan `email`), status `isActive` (nonaktif tanpa hapus permanen), `mustChangePassword`, serta proteksi *lockout* (`failedAttempts`, `lockedUntil`).
2. **Master Data Dinamis:** Tabel `OperationalArea`, `ComplaintSource`, dan `ComplaintCategoryMaster` menyimpan daftar wilayah, saluran sumber, serta kategori keluhan beserta target `slaHours` yang dikelola Admin.
3. **Snapshot & Perpanjangan SLA Hari Kerja:** Model `Complaint` menyimpan snapshot SLA (`slaHours`, `slaStartAt`, `slaDeadlineInitial`, `slaDeadline`), sedangkan setiap penolakan Verifikator mencatat perpanjangan hari kerja pada model `SlaExtension`. Hari libur nasional/cuti bersama dikelola melalui model `Holiday`.
4. **Pencatatan Timestamp Operasional Presisi:** Membedakan waktu pelaporan penumpang (`date`), pencatatan sistem (`createdAt`), penugasan PIC (`assignedAt`), pengajuan verifikasi (`submittedAt`), dan persetujuan akhir Verifikator (`completedAt`).
5. **Histori Siklus Verifikasi & Reopen:** Model `Verification` (dengan kolom `cycle`) dan `ReopenRequest` mencatat keputusan mutu serta permohonan pembukaan kembali keluhan `TERVERIFIKASI`.
6. **Jejak Audit Sistem & Perubahan Keluhan:** Model `AuditLog` mencatat aksi transisi/mutasi sistem dan model `ComplaintAuditLog` mencatat rincian perubahan nilai sebelum-sesudah (`oldValue`, `newValue`) pada keluhan, master data, dan manajemen user (tanpa menyimpan password atau token).
7. **Arsip Laporan Bulanan & Penomoran Atomik:** Model `MonthlyReport` menyimpan status dan metadata arsip laporan bulanan otomatis, sedangkan `ComplaintCounter` menjaga penomoran keluhan tahunan (`CMP-YYYY-XXX`) secara atomik. Model usang (`Document`, `DocumentCounter`, `DocumentStatus`, `ComplaintCategory`) telah dihapus pada Tahap 8.3.

---

## 2. Diagram Relasi Entitas (Entity-Relationship Diagram)

```mermaid
erDiagram
    User ||--o{ Complaint : "ditugaskan sebagai PIC"
    User ||--o{ Verification : "memverifikasi"
    User ||--o{ ReopenRequest : "mengajukan reopen"
    User ||--o{ ReopenRequest : "meninjau reopen"
    User ||--o{ AuditLog : "melakukan aksi"
    User ||--o{ ComplaintAuditLog : "aktor audit detail"

    OperationalArea ||--o{ Complaint : "wilayah operasional"
    ComplaintSource ||--o{ Complaint : "saluran sumber"
    ComplaintCategoryMaster ||--o{ Complaint : "kategori & target SLA"

    Complaint ||--o{ Verification : "histori verifikasi"
    Complaint ||--o{ SlaExtension : "perpanjangan SLA penolakan"
    Complaint ||--o{ ReopenRequest : "histori permohonan reopen"
    Complaint ||--o{ AuditLog : "rekaman jejak audit"
    Complaint ||--o{ ComplaintAuditLog : "detail perubahan"

    Verification ||--o| SlaExtension : "memicu tambahan hari kerja"
```

*(Model berdiri sendiri tanpa relasi FK langsung: `ComplaintCounter`, `Holiday`, dan `MonthlyReport` — di mana `MonthlyReport.generatedById` menyimpan ID pengguna secara opsional atau `null` bila dijalankan otomatis oleh sistem.)*

---

## 3. Spesifikasi Rinci Model Database

### 3.1 Model `User`
Menyimpan identitas staf internal KAI dengan kontrol peran tiga tingkat (*Three-Tier Roles*).

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|:---|:---|:---|:---|
| `id` | VARCHAR(191) | PRIMARY KEY, UUID | Pengenal unik pengguna |
| `nipp` | VARCHAR(191) | UNIQUE, NOT NULL | Nomor Induk Pekerja Pegawai (5–12 digit angka) |
| `name` | VARCHAR(191) | NOT NULL | Nama lengkap staf |
| `password` | VARCHAR(191) | NOT NULL | Hash password via `bcryptjs` (10 rounds) |
| `role` | ENUM | DEFAULT `'PIC'` | `ADMIN`, `PIC`, `VERIFIKATOR` |
| `isActive` | BOOLEAN | DEFAULT `true` | Status aktif akun (penonaktifan menggantikan hapus permanen) |
| `mustChangePassword` | BOOLEAN | DEFAULT `false` | Wajib ganti password saat login pertama / setelah reset Admin |
| `failedAttempts` | INT | DEFAULT `0` | Penghitung kegagalan login beruntun |
| `lockedUntil` | DATETIME(3) | NULL | Batas waktu kunci akun sementara (5x gagal = 15 menit) |
| `createdAt` | DATETIME(3) | DEFAULT CURRENT_TIMESTAMP | Waktu pendaftaran akun |

*Indeks:* `User_nipp_key` (UNIQUE), `User_role_idx`.

---

### 3.2 Model `Complaint` (Data Pokok Keluhan)
Menyimpan data registrasi keluhan, referensi master data, snapshot SLA, penugasan PIC, tindakan lapangan, bukti foto, dan timestamp operasional.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|:---|:---|:---|:---|
| `id` | VARCHAR(191) | PRIMARY KEY, UUID | Pengenal unik keluhan |
| `complaintNumber` | VARCHAR(191) | UNIQUE, NOT NULL | Format standar: `CMP-YYYY-XXX` (3+ digit urutan) |
| `date` | DATETIME(3) | NOT NULL | Tanggal/waktu pelaporan oleh penumpang |
| `customerName` | VARCHAR(191) | NOT NULL | Nama pelapor keluhan |
| `customerContact` | VARCHAR(191) | NULL | Nomor kontak / WhatsApp pelapor |
| `daopOrStation` | VARCHAR(191) | NULL | Nama wilayah Daop/stasiun snapshot dari master data |
| `source` | VARCHAR(191) | NOT NULL | Nama saluran masuk snapshot dari master data |
| `description` | TEXT | NOT NULL | Uraian lengkap masalah dari pelapor |
| `status` | ENUM | DEFAULT `'BELUM_DITANGANI'` | `BELUM_DITANGANI`, `DALAM_PENANGANAN`, `MENUNGGU_VERIFIKASI`, `TERVERIFIKASI` |
| `picId` | VARCHAR(191) | NULL, FK -> User | Petugas PIC yang ditugaskan (`onDelete: SetNull`) |
| `assignedAt` | DATETIME(3) | NULL | Waktu penugasan PIC oleh Admin |
| `submittedAt` | DATETIME(3) | NULL | Waktu pengajuan hasil verifikasi oleh PIC |
| `completedAt` | DATETIME(3) | NULL | Waktu resmi disetujui Verifikator |
| `submissionCount` | INT | DEFAULT `0` | Jumlah putaran pengajuan oleh PIC |
| `correctiveAction` | TEXT | NULL | Tindakan perbaikan di lapangan |
| `preventiveAction` | TEXT | NULL | Tindakan pencegahan |
| `proofImageUrl` | TEXT | NULL | URL foto bukti fisik lapangan (Cloudinary) |
| `notes` | TEXT | NULL | Catatan operasional |
| `areaId` | VARCHAR(191) | NULL, FK -> OperationalArea | Relasi ke master wilayah operasional |
| `sourceId` | VARCHAR(191) | NULL, FK -> ComplaintSource | Relasi ke master sumber keluhan |
| `categoryId` | VARCHAR(191) | NOT NULL, FK -> ComplaintCategoryMaster | Relasi wajib ke master kategori keluhan |
| `slaHours` | INT | NULL | Snapshot target SLA kategori (dalam jam, kelipatan 24 jam/hari) |
| `slaStartAt` | DATETIME(3) | NULL | Titik awal perhitungan SLA |
| `slaDeadlineInitial` | DATETIME(3) | NULL | Tenggat SLA awal (tidak ikut bergeser oleh penolakan) |
| `slaDeadline` | DATETIME(3) | NULL | Tenggat SLA efektif (diperbarui saat ganti kategori / penolakan) |
| `createdAt` | DATETIME(3) | DEFAULT CURRENT_TIMESTAMP | Waktu pencatatan di sistem |
| `updatedAt` | DATETIME(3) | ON UPDATE | Waktu perubahan terakhir |

*Indeks:* `Complaint_complaintNumber_key` (UNIQUE), `Complaint_status_idx`, `Complaint_createdAt_idx`, `Complaint_status_picId_idx`, `Complaint_categoryId_idx`, `Complaint_areaId_idx`, `Complaint_sourceId_idx`, `Complaint_slaDeadline_idx`.

---

### 3.3 Model Master Data (`OperationalArea`, `ComplaintSource`, `ComplaintCategoryMaster`) dan `Holiday`

1. **`OperationalArea`** (`id`, `name` UNIQUE, `isActive`, `createdAt`, `updatedAt`): daftar wilayah operasional/Daop/Divre.
2. **`ComplaintSource`** (`id`, `name` UNIQUE, `isActive`, `createdAt`, `updatedAt`): daftar sumber saluran keluhan.
3. **`ComplaintCategoryMaster`** (`id`, `name` UNIQUE, `slaHours` INT, `description` NULL, `isActive`, `createdAt`, `updatedAt`): daftar kategori keluhan beserta target SLA. Kategori bawaan `"Umum / Belum Dikategorikan"` dikunci agar tidak dinonaktifkan/dihapus.
4. **`Holiday`** (`id`, `date` DATE UNIQUE, `name`, `createdAt`): kalender hari libur nasional dan cuti bersama yang dilewati dalam perhitungan SLA hari kerja.

---

### 3.4 Model `Verification` & `SlaExtension`

1. **`Verification`**: merekam riwayat keputusan Verifikator secara *append-only* (`id`, `complaintId` CASCADE, `verifierId` RESTRICT, `result` ENUM `APPROVED`/`REJECTED`, `feedback` TEXT, `cycle` INT default `1`, `verifiedAt`). Indeks: `Verification_complaintId_verifiedAt_idx`.
2. **`SlaExtension`**: menyimpan catatan perpanjangan SLA setiap kali Verifikator menolak penanganan PIC (`id`, `complaintId` CASCADE, `verificationId` UNIQUE FK, `extraWorkingDays` INT 1–30, `rejectedAt`, `newDeadline`, `createdAt`). Indeks: `SlaExtension_complaintId_idx`.

---

### 3.5 Model `ReopenRequest` (Permintaan Pembukaan Kembali)
Mengelola siklus pembukaan kembali keluhan `TERVERIFIKASI` melalui persetujuan Admin bebas *self-approval*.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|:---|:---|:---|:---|
| `id` | VARCHAR(191) | PRIMARY KEY, UUID | Pengenal unik permohonan |
| `complaintId` | VARCHAR(191) | NOT NULL, FK -> Complaint | Keluhan terkait (`onDelete: Restrict`) |
| `requestedById` | VARCHAR(191) | NOT NULL, FK -> User | Pemohon buka kembali (`onDelete: Restrict`) |
| `reason` | TEXT | NOT NULL | Alasan rinci pembukaan kembali |
| `status` | ENUM | DEFAULT `'PENDING'` | `PENDING`, `APPROVED`, `REJECTED` |
| `reviewedById` | VARCHAR(191) | NULL, FK -> User | Admin peninjau (`onDelete: SetNull`) |
| `adminNotes` | TEXT | NULL | Catatan pertimbangan / alasan penolakan Admin |
| `requestedAt` | DATETIME(3) | DEFAULT CURRENT_TIMESTAMP | Waktu pengajuan permohonan |
| `reviewedAt` | DATETIME(3) | NULL | Waktu keputusan Admin |
| `createdAt` | DATETIME(3) | DEFAULT CURRENT_TIMESTAMP | Waktu pembuatan rekaman |
| `updatedAt` | DATETIME(3) | ON UPDATE | Waktu pembaruan terakhir |

*Indeks:* `ReopenRequest_complaintId_idx`, `ReopenRequest_status_idx`, `ReopenRequest_requestedAt_idx`.

---

### 3.6 Model `AuditLog` & `ComplaintAuditLog`

1. **`AuditLog`**: mencatat aksi operasional utama (`CREATE_COMPLAINT`, `UPDATE_COMPLAINT`, `ASSIGN_PIC`, `SAVE_PROGRESS`, `SUBMIT_VERIFICATION`, `VERIFY_APPROVED`, `VERIFY_REJECTED`, `REQUEST_REOPEN`, `APPROVE_REOPEN`, `REJECT_REOPEN`, `DELETE_COMPLAINT`) beserta `complaintId` (`SetNull`), `userId` (`SetNull`), `entity`, `entityId`, `details` (JSON), `ipAddress`, `userAgent`, `createdAt`.
2. **`ComplaintAuditLog`**: mencatat detail perubahan (`action` VARCHAR, `oldValue` JSON, `newValue` JSON, `complaintId` nullable `Restrict`, `actorId` nullable `Restrict`, `createdAt`) mencakup mutasi keluhan/SLA, master data, dan manajemen user (tanpa menyimpan password maupun hash).

---

### 3.7 Model `ComplaintCounter` & `MonthlyReport`

1. **`ComplaintCounter`**: tabel pengunci nomor urut keluhan per tahun (`id`, `year` UNIQUE, `lastSequence`, `updatedAt`) untuk menjaga keunikan nomor `CMP-YYYY-XXX` secara atomik.
2. **`MonthlyReport`**: mencatat metadata dan arsip laporan bulanan otomatis (`id`, `period` UNIQUE `YYYY-MM`, `storageKey`, `sha256`, `status` ENUM `PENDING`/`SUCCESS`/`FAILED`, `error` TEXT, `generatedAt`, `generatedById`, `createdAt`).

---

## 4. Siklus Timestamp Operasional

Sistem melacak kronologi penanganan keluhan melalui 5 titik waktu utama serta batas SLA efektif:

```text
[date: Waktu Kejadian/Laporan Penumpang]
       │
       ▼
[createdAt: Waktu Keluhan Dicatat Admin] ──► [slaStartAt / slaDeadlineInitial / slaDeadline]
       │
       ▼ (Admin menugaskan staf PIC)
[assignedAt: Waktu Keluhan Mulai Ditugaskan ke PIC]
       │
       ▼ (PIC selesai penanganan & unggah foto bukti)
[submittedAt: Waktu Pengajuan Verifikasi oleh PIC]
       │
       ├──► (Jika REJECTED: catat SlaExtension + perbarui slaDeadline, kembali ke DALAM_PENANGANAN)
       ▼ (Jika APPROVED Verifikator)
[completedAt: Waktu Keluhan Resmi Selesai & Terverifikasi]
```

Catatan:
* Jika disetujui *reopen*, status keluhan kembali ke `DALAM_PENANGANAN` dan `completedAt` dikosongkan (`null`) hingga verifikasi ulang disetujui kembali.
* Untuk menjaga integritas riwayat, master data dan akun pengguna yang sudah memiliki histori tidak dihapus permanen, melainkan dinonaktifkan (`isActive = false`).
