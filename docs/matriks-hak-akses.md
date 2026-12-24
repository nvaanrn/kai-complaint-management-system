# Matriks Hak Akses & Kewenangan (RBAC Matrix) — SIDOKPP
**PT Kereta Api Indonesia (Persero)**

> **Versi Dokumen:** 4.0.0-Final  
> **Status:** Spesifikasi Hak Akses Resmi (Disinkronkan dengan `src/lib/permissions.ts` & Server Actions)  
> **Tanggal:** 15 Desember 2026  
> **Prinsip Dasar:** Pemisahan Tugas (*Separation of Duties*), *Least Privilege*, *Four-Eyes Principle*, dan Pencegahan *Self-Approval*.

---

## 1. Definisi Tiga Peran Utama (*Three-Tier Roles*)

1. **ADMIN (Customer Care Officer / Pengelola Sistem):**
   * Penanggung jawab registrasi keluhan baru dari seluruh saluran resmi KAI dan penugasan/pergantian PIC operasional.
   * Pengelola tunggal **Master Data** (Wilayah Operasional, Kategori Keluhan + SLA, Sumber Keluhan, Hari Libur) beserta impor/ekspor Excel.
   * Pengelola tunggal **Manajemen User** (tambah akun, ubah data/NIPP, aktif/nonaktif, reset password, impor/ekspor Excel) dengan proteksi anti-kunci diri sendiri (*self-protection*).
   * Peninjau permohonan pembukaan kembali (*reopen*) — **dengan syarat bukan pemohon itu sendiri** (*Self-Approval Prevention*).
   * Pemegang wewenang cetak/ekspor rekap resmi `FR.SM/TI/033.001` serta laporan harian/mingguan manual.
   * **Batasan Kritis:**
     - Dilarang keras melakukan verifikasi mutu penanganan keluhan (*Four-Eyes Principle*).
     - Dilarang keras menyimpan progres tindakan perbaikan atau mengajukan verifikasi atas nama PIC (*Separation of Duties*).
2. **PIC (Petugas Pelaksana / Unit Kerja Terkait):**
   * Petugas unit operasional yang ditugaskan menyelesaikan keluhan di lapangan.
   * Berwenang mengisi tindakan perbaikan, tindakan pencegahan, catatan, serta mengunggah foto bukti perbaikan ke Cloudinary khusus untuk keluhan miliknya.
   * Berwenang mencetak/mengunduh PDF **Laporan PIC per Status** (data difilter mutlak `picId === user.id` di server) serta membaca/mengunduh arsip laporan bulanan.
   * **Batasan Kritis:** Hanya berwenang mengeksekusi keluhan yang ditugaskan kepada dirinya (`complaint.picId === user.id`). Tidak dapat mengakses manajemen user, master data, atau memverifikasi keluhan.
3. **VERIFIKATOR (Auditor Mutu Pelayanan / Supervisor Independen):**
   * Pengawas mutu independen yang menilai kelayakan tindakan perbaikan, tindakan pencegahan, dan foto bukti lapangan PIC.
   * Pemegang wewenang eksklusif untuk menyetujui (`APPROVED`) atau menolak (`REJECTED`, wajib dengan feedback dan tambahan `1–30` hari kerja perbaikan).
   * Berwenang mengajukan permohonan *reopen* pada keluhan `TERVERIFIKASI` serta membaca/mengunduh arsip laporan bulanan.
   * **Batasan Kritis:** Tidak mengubah data registrasi keluhan, tidak mengisi progres teknis PIC, dan tidak meninjau permohonan *reopen*.

---

## 2. Matriks Hak Akses & Operasi (`src/lib/permissions.ts` & Server Actions)

Keterangan Simbol:
* **✅ Ya (Diizinkan):** Memiliki wewenang penuh pada aksi tersebut.
* **⚠️ Terbatas (Conditional):** Diizinkan bila memenuhi prasyarat kepemilikan/status/non-self tertentu.
* **❌ Tidak (Dilarang):** Ditolak pada UI maupun guard server (`FORBIDDEN`).

| Fitur / Operasi Sistem | ADMIN | PIC | VERIFIKATOR | Aturan Guard & Validasi Backend |
|:---|:---:|:---:|:---:|:---|
| **1. Melihat Daftar & Detail Keluhan** | ✅ Ya | ✅ Ya *(+ Filter Tugas Saya)* | ✅ Ya | Seluruh pengguna aktif dengan sesi valid dapat memantau transparansi progres. |
| **2. Mencatat Keluhan Baru (Registrasi)** | ✅ Ya | ❌ Tidak | ❌ Tidak | `user.role === Role.ADMIN`. Wilayah, sumber, dan kategori master wajib diisi. |
| **3. Mengubah Data Pokok Keluhan** | ✅ Ya *(Status != `TERVERIFIKASI`)* | ❌ Tidak | ❌ Tidak | `Permissions.canEditComplaint`: terkunci jika status sudah `TERVERIFIKASI`. |
| **4. Menghapus Keluhan (Delete)** | ✅ Ya *(Status != `TERVERIFIKASI`)* | ❌ Tidak | ❌ Tidak | `Permissions.canDeleteComplaint`: keluhan `TERVERIFIKASI` dilarang dihapus. |
| **5. Menugaskan / Mengganti PIC** | ✅ Ya *(Sebelum Verifikasi/Selesai)* | ❌ Tidak | ❌ Tidak | `Permissions.canAssignPIC`. PIC target wajib ber-role `PIC`; dilarang saat `MENUNGGU_VERIFIKASI` atau `TERVERIFIKASI`. |
| **6. Simpan Draf Tindakan Penanganan** | ❌ **DILARANG** | ⚠️ Ya *(Hanya `picId === user.id`)* | ❌ Tidak | `Permissions.canExecuteComplaint`: Admin dilarang override (*Separation of Duties*). |
| **7. Unggah Foto Bukti (`/api/upload`)** | ❌ **DILARANG** | ⚠️ Ya *(Hanya `picId === user.id`)* | ❌ Tidak | Wajib oleh PIC yang menangani keluhan pada status aktif sebelum submit verifikasi. |
| **8. Ajukan Hasil ke Verifikator (Submit)** | ❌ **DILARANG** | ⚠️ Ya *(Hanya `picId === user.id`)* | ❌ Tidak | `Permissions.canSubmitForVerification`: status harus `DALAM_PENANGANAN`; wajib perbaikan, pencegahan, dan foto bukti. |
| **9. Setujui Penanganan (`APPROVED`)** | ❌ **DILARANG** | ❌ **DILARANG** | ✅ **EKSKLUSIF** | `Permissions.canVerifyComplaint`: hanya Verifikator saat status `MENUNGGU_VERIFIKASI`. |
| **10. Tolak Penanganan (`REJECTED`)** | ❌ **DILARANG** | ❌ **DILARANG** | ✅ **EKSKLUSIF** | `Permissions.canVerifyComplaint`: feedback min 10 karakter + tambahan `1–30` hari kerja wajib diisi. |
| **11. Ajukan Permohonan Buka Kembali (Reopen)** | ✅ Ya | ❌ Tidak | ✅ Ya | `Permissions.canRequestReopen`: hanya untuk status `TERVERIFIKASI` tanpa pengajuan `PENDING` lain. |
| **12. Putuskan Reopen (`APPROVED` / `REJECTED`)** | ⚠️ Ya *(`requestedById !== user.id`)* | ❌ Tidak | ❌ Tidak | `Permissions.canReviewReopen` + guard `reopenReq.requestedById !== user.id` (*Self-Approval Prevention*). |
| **13. Kelola Master Data & Hari Libur + Impor Excel** | ✅ Ya | ❌ Tidak | ❌ Tidak | Guard `user.role === Role.ADMIN` di `masterData.ts` & `holidays.ts`. Kategori default dikunci. |
| **14. Kelola Manajemen User & Reset Password + Impor/Ekspor Excel** | ✅ Ya | ❌ Tidak | ❌ Tidak | Guard `requireAdmin()` di `users.ts`. Admin dilarang menonaktifkan/menurunkan role dirinya sendiri. |
| **15. Ganti Password Wajib Awal (`/ganti-password`)** | ⚠️ Wajib *(bila `mustChangePassword`)* | ⚠️ Wajib *(bila `mustChangePassword`)* | ⚠️ Wajib *(bila `mustChangePassword`)* | `changeOwnPassword`: memaksa user ber-status `mustChangePassword = true` mengganti sandi sebelum mengakses dashboard/action lain. |
| **16. Ekspor Rekap Utama `FR.SM/TI/033.001` (PDF & Excel)** | ✅ Ya | ❌ Tidak | ❌ Tidak | `Permissions.canExportDocument`: khusus Admin; kolom SLA tidak boleh disertakan. |
| **17. Cetak / Unduh PDF Laporan PIC per Status** | ❌ Tidak | ✅ Ya *(Data miliknya)* | ❌ Tidak | `Permissions.canPrintPicReport`: `picId === user.id` dipaksa di server (`reports.ts`). |
| **18. Lihat / Unduh Arsip Laporan Bulanan** | ✅ Ya | ✅ Ya *(Read-only)* | ✅ Ya *(Read-only)* | `Permissions.canViewPeriodicReports`: arsip bulanan hanya-baca untuk semua role aktif. |
| **19. Cetak Laporan Harian / Mingguan Manual** | ✅ Ya | ❌ Tidak | ❌ Tidak | Dibuat on-demand oleh Admin (tanpa arsip database) pada tab Laporan Periodik. |
| **20. Ekspor Spreadsheet Excel Kontekstual** | ✅ Ya *(Semua data)* | ✅ Ya *(Tugas miliknya)* | ✅ Ya *(Data terfilter)* | Cakupan baris disesuaikan dengan role dan filter aktif tanpa kolom SLA pada berkas resmi. |

---

## 3. Pengamanan Lintas Lapisan (*Defense in Depth*)

* **Middleware NextAuth (`src/middleware.ts`):** Memblokir seluruh rute privat (kecuali aset statis, `/login`, dan `/api/auth`) bagi pengguna tanpa token JWT valid.
* **Validasi Database Per-Request (`getCurrentUser()` di `src/lib/auth.ts`):**
  - Membaca status terkini `isActive`, `role`, dan `mustChangePassword` langsung dari MySQL pada setiap panggilan Server Component, Server Action, dan API route.
  - Akun nonaktif (`isActive = false`) langsung terputus saat itu juga tanpa menunggu masa berlaku JWT berakhir.
  - Akun yang masih berstatus `mustChangePassword = true` ditolak di seluruh aksi normal (termasuk `/api/upload`) hingga menyelesaikan penggantian password lewat `/ganti-password`.
* **Proteksi Konkurensi:** Transaksi database atomik diterapkan pada penomoran keluhan (`ComplaintCounter`), peninjauan reopen (`ReopenRequest.status === PENDING`), dan pencatatan `Verification` + `SlaExtension`.
