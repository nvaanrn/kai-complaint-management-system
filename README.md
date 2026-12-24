# SIDOKPP - Sistem Dokumentasi Penanganan dan Pengelolaan Keluhan Pelanggan
**PT Kereta Api Indonesia (Persero)**

> **Sistem Informasi Pengendalian Mutu & Dokumentasi Tindak Lanjut Keluhan Pelanggan**  
> Formulir Standar Kendali Mutu: `FR.SM/TI/033.001`

---

## 📌 Ringkasan Proyek

**SIDOKPP (Sistem Dokumentasi Penanganan dan Pengelolaan Keluhan Pelanggan)** adalah aplikasi web internal PT Kereta Api Indonesia (Persero) yang dirancang untuk mendokumentasikan keluhan pelanggan, mengoordinasikan penugasan PIC operasional, mencatat tindakan perbaikan/pencegahan beserta bukti foto lapangan, dan memverifikasi mutu penyelesaian keluhan dari berbagai saluran resmi KAI.

Sistem ini menerapkan:

- **Pemisahan Tiga Peran (*Three-Tier Role Separation*)** dan *Four-Eyes Principle* dalam pengendalian mutu.
- **Login memakai NIPP** (hanya angka) dengan password ber-hash bcrypt.
- **Master data yang dapat dikelola Admin:** wilayah operasional, kategori keluhan (dengan SLA per kategori), sumber keluhan, dan hari libur.
- **SLA dalam hari kerja** per kategori keluhan, termasuk perpanjangan saat penolakan Verifikator.
- **Laporan:** laporan bulanan otomatis sebagai arsip resmi, laporan harian/mingguan manual, cetak/unduh PDF berstandar `FR.SM/TI/033.001`, dan ekspor Excel.
- **Manajemen pengguna** dengan impor/ekspor Excel, penggantian password saat login pertama, dan penonaktifan akun (tanpa hapus permanen).

---

## 👥 Peran Pengguna (Roles & Responsibilities)

| Role | Identitas Aktor | Tanggung Jawab & Wewenang |
| :--- | :--- | :--- |
| **`ADMIN`** | Customer Service / Pengelola Sistem | • Mencatat keluhan baru (wilayah, sumber, dan kategori wajib diisi).<br>• **Menentukan penugasan PIC** dan mengelola data registrasi.<br>• Mengelola **master data** dan **pengguna** (tambah, nonaktifkan, reset password, impor/ekspor Excel).<br>• Memonitor dashboard operasional.<br>• Menyetujui atau menolak permohonan pembukaan kembali (*reopen*) dengan proteksi *Self-Approval Prevention*.<br>• **Dilarang melakukan verifikasi mutu** (*Four-Eyes Principle*).<br>• **Dilarang menyimpan progres penanganan atas nama PIC** (*Separation of Duties*). |
| **`PIC`** | Petugas Lapangan / Unit Kerja Terkait | • Melihat seluruh keluhan dan memakai filter cepat **"Tugas Saya"**.<br>• **Hanya berwenang mengeksekusi keluhan yang ditugaskan kepadanya** (`picId === user.id`).<br>• Mendokumentasikan **Tindakan Perbaikan** dan **Tindakan Pencegahan**.<br>• **Mengunggah foto bukti hasil perbaikan ke Cloudinary** sebelum mengajukan verifikasi.<br>• Mengajukan hasil penanganan ke verifikasi.<br>• Mencetak laporan per status penanganan. |
| **`VERIFIKATOR`** | Tim Kendali Mutu / Quality Assurance | • Memeriksa tindakan penanganan dan foto bukti dari PIC.<br>• **Pemegang wewenang eksklusif** keputusan **Disetujui (*Approved*)** atau **Ditolak (*Rejected*)**.<br>• Jika menolak, wajib mengisi catatan evaluasi **dan tambahan waktu perbaikan** (*Rejection Loop*). |

---

## 🔄 Alur Status Keluhan (*Lifecycle State Machine*)

```mermaid
stateDiagram-v2
    [*] --> BELUM_DITANGANI : Admin input keluhan baru (tanpa PIC)
    [*] --> DALAM_PENANGANAN : Admin input keluhan baru (langsung tunjuk PIC)
    BELUM_DITANGANI --> DALAM_PENANGANAN : Admin menugaskan PIC
    DALAM_PENANGANAN --> MENUNGGU_VERIFIKASI : PIC input tindakan, upload bukti foto, & submit
    MENUNGGU_VERIFIKASI --> TERVERIFIKASI : Verifikator menyetujui (Approved)
    MENUNGGU_VERIFIKASI --> DALAM_PENANGANAN : Verifikator menolak (Rejected, PIC tetap sama, tenggat diperpanjang)
    TERVERIFIKASI --> MENUNGGU_REOPEN : Pengajuan permohonan buka kembali
    MENUNGGU_REOPEN --> DALAM_PENANGANAN : Admin menyetujui reopen (PIC tetap)
    MENUNGGU_REOPEN --> TERVERIFIKASI : Admin menolak reopen (Status tetap)
    TERVERIFIKASI --> [*] : Siap dicetak / diekspor
```

---

## 🛠️ Arsitektur & Teknologi

- **Framework:** [Next.js 14](https://nextjs.org/) (App Router, Server Components & Server Actions)
- **UI & Styling:** [React 18](https://react.dev/), [Tailwind CSS v3](https://tailwindcss.com/) (kustom penuh)
- **Autentikasi & Keamanan:** [NextAuth.js v4](https://next-auth.js.org/) (Credentials Provider, login NIPP, hash `bcryptjs`, JWT Session, middleware proteksi rute)
- **Penyimpanan Foto Bukti:** [Cloudinary](https://cloudinary.com/) (folder `spkp-kai/proof-images`)
- **Database & ORM:** [MySQL](https://www.mysql.com/) (database `spkp_kai`) dan [Prisma ORM v5](https://www.prisma.io/)
- **PDF:** [@react-pdf/renderer](https://react-pdf.org/) dan Print CSS (A4 Landscape, standar `FR.SM/TI/033.001`)
- **Excel:** [SheetJS (xlsx)](https://docs.sheetjs.com/) untuk ekspor laporan serta impor/ekspor pengguna dan master data
- **Pengujian:** [Vitest](https://vitest.dev/) (unit & integrasi: RBAC, state machine, reopen, validasi, SLA hari kerja)
- **Bahasa:** [TypeScript](https://www.typescriptlang.org/) (Strict Mode)

> Catatan: arsitektur awal berbasis Supabase (PostgreSQL, Auth, Storage) sudah tidak digunakan. Basis data MySQL merupakan ketentuan mentor.

---

## 📁 Struktur Direktori (ringkas)

```text
SPKP/
├── docs/                       # Dokumentasi spesifikasi & audit teknis
│   ├── aturan-bisnis.md
│   ├── state-machine.md
│   ├── matriks-hak-akses.md
│   ├── arsitektur-skema-database.md
│   ├── laporan-pengujian-akhir.md
│   └── audit-awal.md           # Audit kondisi awal (historis)
├── prisma/
│   ├── schema.prisma           # Skema MySQL (user, keluhan, verifikasi, reopen, master data,
│   │                           #   hari libur, perpanjangan SLA, laporan bulanan, log audit, counter)
│   ├── seed.ts                 # Seeding akun uji dan data awal
│   └── migrations/             # Migrasi Prisma Migrate
├── scripts/
│   └── backup-db.ts            # Backup seluruh tabel database
├── src/
│   ├── app/
│   │   ├── actions/            # Server Actions: complaints, users, masterData, holidays, reports, auth
│   │   ├── api/
│   │   │   ├── auth/[...nextauth]/            # NextAuth route handler
│   │   │   ├── upload/                        # Upload foto bukti ke Cloudinary
│   │   │   ├── cron/monthly-reports/          # Pembuatan laporan bulanan otomatis
│   │   │   └── reports/monthly/[period]/download/  # Unduh arsip laporan bulanan
│   │   ├── dashboard/          # Portal utama
│   │   ├── login/              # Halaman login NIPP
│   │   └── ganti-password/     # Penggantian password (wajib saat login pertama)
│   ├── components/
│   │   ├── dashboard/          # Tabel keluhan, modal, overview per role, master data,
│   │   │                       #   hari libur, manajemen user, laporan periodik/PIC, impor Excel
│   │   └── pdf/                # Renderer PDF: KaiDocumentPdf, PicReportPdf
│   ├── config/                 # Konfigurasi: template dokumen (kop paten), kalender kerja, auth
│   ├── lib/
│   │   ├── permissions.ts, state-machine.ts, validation.ts   # RBAC, alur status, validasi
│   │   ├── workingTime.ts, holiday*.ts, sla*.ts              # Hari kerja, hari libur, SLA
│   │   ├── periodReports.ts, monthlyArchive.ts, picReport.ts # Laporan
│   │   ├── export*.ts, import*.ts, excelReadHelpers.ts       # Ekspor/impor Excel
│   │   └── auth*.ts, cloudinary.ts, prisma.ts, ...           # Autentikasi, upload, Prisma client
│   ├── middleware.ts           # Proteksi rute
│   └── types/                  # Definisi tipe TypeScript
├── tests/                      # Unit & integration test (Vitest)
├── .env.example                # Template variabel lingkungan
├── package.json
└── README.md
```

---

## 🚀 Panduan Memulai (Instalasi & Menjalankan Lokal)

### 1. Prasyarat Sistem
- Node.js 18.17+ atau 20+
- MySQL aktif (misalnya XAMPP, port 3306), dengan database `spkp_kai` sudah dibuat (bisa lewat phpMyAdmin)

### 2. Kloning & Instalasi Dependensi
```bash
git clone <repository-url>
cd spkp
npm install
```

### 3. Konfigurasi Lingkungan (`.env`)
```bash
cp .env.example .env
```
Isi `.env` sesuai kebutuhan. Variabel utama:
```env
# Database MySQL lokal
DATABASE_URL="mysql://root:@localhost:3306/spkp_kai"

# NextAuth.js
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="isi-dengan-rahasia-acak-minimal-32-karakter"

# Cloudinary (upload foto bukti)
CLOUDINARY_CLOUD_NAME="your_cloud_name"
CLOUDINARY_API_KEY="your_api_key"
CLOUDINARY_API_SECRET="your_api_secret"
```
Daftar lengkap variabel (termasuk **password awal untuk pengguna baru/reset**) ada di `.env.example`. Jangan pernah meng-commit file `.env`.

### 4. Migrasi Database & Seeding
```bash
npx prisma migrate dev
npm run db:seed
```

### 5. Menjalankan Server Pengembangan
```bash
npm run dev
```
Buka [http://localhost:3000](http://localhost:3000).

---

## 🔑 Akun Uji (Seed)

Login memakai **NIPP**. Setelah seeding, akun berikut tersedia:

| Role | NIPP | Kegunaan Uji Coba |
| :--- | :--- | :--- |
| **Admin / CS** | `9987459001` | Registrasi keluhan, penugasan PIC, master data, manajemen user, reopen |
| **PIC Lapangan** | `9987459002` | Input tindakan, upload foto bukti, ajukan verifikasi |
| **Verifikator** | `9987459003` | Tinjau hasil PIC, setujui atau tolak penanganan |

Password awal mengikuti konfigurasi server (lihat `.env.example`) dan **wajib diganti saat login pertama**.

Tombol **Quick Fill** pada halaman login hanya tampil pada **mode development**; tombol ini tidak ikut tampil di produksi.

---

## 💾 Backup & Penjadwalan

```bash
npm run db:backup
```
Perintah ini mencadangkan **seluruh tabel** ke folder `backups/` dengan nama berstempel waktu (folder sudah masuk `.gitignore`). Untuk produksi, backup dan pembuatan laporan bulanan dijadwalkan melalui **Windows Task Scheduler**. Laporan bulanan dibuat oleh route `/api/cron/monthly-reports` (dijadwalkan tiap akhir bulan pukul 23.59) dan arsipnya dapat diunduh semua role dari menu laporan. Simpan hasil backup di lokasi terpisah dari server aplikasi.

---

## 🧪 Pengujian & Pengecekan Kualitas Kode

```bash
# Unit & integration test (Vitest)
npm test

# Pengecekan tipe statis (TypeScript)
npx tsc --noEmit

# Linting (ESLint)
npm run lint

# Kompilasi produksi (Next.js)
npm run build
```
