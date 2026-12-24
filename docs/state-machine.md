# Spesifikasi Finite State Machine (FSM) Keluhan SIDOKPP
**PT Kereta Api Indonesia (Persero)**

> **Versi Dokumen:** 4.0.0-Final  
> **Status:** Spesifikasi State Machine Resmi (Disinkronkan dengan `src/lib/state-machine.ts` & `src/app/actions/complaints.ts`)  
> **Tanggal:** 15 Desember 2026  
> **Tujuan:** Menetapkan seluruh transisi status yang sah, syarat validasi, perhitungan ulang SLA, mutasi timestamp, jejak audit, serta larangan transisi ilegal.

---

## 1. Diagram Alur Siklus Hidup Keluhan (Mermaid FSM)

```mermaid
stateDiagram-v2
    [*] --> BELUM_DITANGANI : Registrasi Keluhan (Tanpa PIC)
    [*] --> DALAM_PENANGANAN : Registrasi Keluhan (Dengan PIC)

    BELUM_DITANGANI --> DALAM_PENANGANAN : T-1 Admin Tugaskan PIC
    DALAM_PENANGANAN --> DALAM_PENANGANAN : T-2 PIC Simpan Draf Kemajuan
    DALAM_PENANGANAN --> MENUNGGU_VERIFIKASI : T-3 PIC Submit Tindakan & Bukti Foto

    MENUNGGU_VERIFIKASI --> TERVERIFIKASI : T-4 Verifikator Setuju (APPROVED)
    MENUNGGU_VERIFIKASI --> DALAM_PENANGANAN : T-5 Verifikator Tolak (REJECTED + Tambah Hari Kerja)

    TERVERIFIKASI --> MENUNGGU_REOPEN : T-6 Ajukan Permohonan Buka Kembali
    MENUNGGU_REOPEN --> DALAM_PENANGANAN : T-7 Admin Setujui Reopen (Non-Pemohon)
    MENUNGGU_REOPEN --> TERVERIFIKASI : T-8 Admin Tolak Reopen (Non-Pemohon)

    TERVERIFIKASI --> [*] : Siap Dicetak / Diekspor & Masuk Laporan Periodik
```

---

## 2. Arsitektur Reopen: Entitas Terpisah (`ReopenRequest`)

Siklus **Permintaan Pembukaan Kembali (Reopen Request)** dimodelkan pada entitas terpisah `ReopenRequest` agar enum `ComplaintStatus` tetap bersih berisi 4 status pokok (`BELUM_DITANGANI`, `DALAM_PENANGANAN`, `MENUNGGU_VERIFIKASI`, `TERVERIFIKASI`):
* **Histori Lengkap:** Setiap pengajuan menyimpan alasan pemohon, timestamp pengajuan, Admin peninjau, catatan keputusan, dan waktu keputusan.
* **Pencegahan *Self-Approval* (*Four-Eyes Principle*):** Jika Admin mengajukan *reopen*, sistem memblokir Admin tersebut untuk menyetujui/menolak permohonannya sendiri (`reopenReq.requestedById === user.id` ditolak).
* **Proteksi Konkurensi Atomik:** Pemeriksaan `ReopenRequest.status === PENDING` dilakukan di dalam transaksi `prisma.$transaction` sebelum status diubah.

---

## 3. Matriks Detail Transisi State Machine

Seluruh transisi status wajib melewati Server Action di backend dan divalidasi oleh `validateStateTransition` di `src/lib/state-machine.ts`.

### Transisi T-1: Penugasan PIC Awal (atau Penggantian PIC sebelum Verifikasi)
* **Status Awal:** `BELUM_DITANGANI` (atau `DALAM_PENANGANAN` saat ganti PIC)
* **Status Tujuan:** `DALAM_PENANGANAN` (kembali `BELUM_DITANGANI` hanya bila penugasan dikosongkan)
* **Role Diizinkan:** Hanya `ADMIN`
* **Validasi Prasyarat:**
  * Keluhan belum berada pada status `MENUNGGU_VERIFIKASI` atau `TERVERIFIKASI`.
  * Jika diisi, `picId` target wajib merujuk pengguna dengan role `PIC`.
* **Mutasi & Timestamp:** `picId`, `assignedAt = now()`, `updatedAt = now()`.
* **Audit Trail:** Aksi `ASSIGN_PIC` dicatat di `AuditLog` dan `ComplaintAuditLog`.

---

### Transisi T-2: Penyimpanan Draf Kemajuan Penanganan
* **Status Awal & Tujuan:** `DALAM_PENANGANAN` &rarr; `DALAM_PENANGANAN`
* **Role Diizinkan:** **Eksklusif `PIC` yang ditugaskan** (`complaint.picId === user.id`). Admin dilarang override (*Separation of Duties*).
* **Validasi Prasyarat:** Minimal satu dari `correctiveAction`, `preventiveAction`, `notes`, atau `proofImageUrl` tidak kosong.
* **Audit Trail:** `SAVE_PROGRESS` di `AuditLog`.

---

### Transisi T-3: Pengajuan Hasil Penanganan untuk Verifikasi
* **Status Awal & Tujuan:** `DALAM_PENANGANAN` &rarr; `MENUNGGU_VERIFIKASI`
* **Role Diizinkan:** **Eksklusif `PIC` yang ditugaskan** (`complaint.picId === user.id`).
* **Validasi Prasyarat (`validatePicExecutionInput`):**
  1. `correctiveAction` wajib minimal **10 karakter**.
  2. `preventiveAction` wajib minimal **10 karakter**.
  3. `proofImageUrl` wajib terisi (foto bukti lapangan telah diunggah melalui `/api/upload`).
* **Mutasi & Timestamp:** `submittedAt = now()`, `submissionCount += 1`, `updatedAt = now()`.
* **Audit Trail:** `SUBMIT_VERIFICATION` di `AuditLog` dan `ComplaintAuditLog`.

---

### Transisi T-4: Verifikator Menyetujui Hasil Penanganan (`APPROVED`)
* **Status Awal & Tujuan:** `MENUNGGU_VERIFIKASI` &rarr; `TERVERIFIKASI`
* **Role Diizinkan:** Mutlak hanya `VERIFIKATOR` (*Four-Eyes Principle*).
* **Validasi Prasyarat:**
  * Keluhan berstatus `MENUNGGU_VERIFIKASI`.
  * `result === "APPROVED"` dengan catatan/kesimpulan verifikasi (`feedback`).
* **Mutasi & Timestamp:** `completedAt = now()`, `updatedAt = now()`, dan record baru di tabel `Verification`.
* **Audit Trail:** `VERIFY_APPROVED` di `AuditLog` dan `ComplaintAuditLog`.

---

### Transisi T-5: Verifikator Menolak Hasil Penanganan (`REJECTED`)
* **Status Awal & Tujuan:** `MENUNGGU_VERIFIKASI` &rarr; `DALAM_PENANGANAN`
* **Role Diizinkan:** Mutlak hanya `VERIFIKATOR`.
* **Validasi Prasyarat:**
  * Keluhan berstatus `MENUNGGU_VERIFIKASI`.
  * Alasan penolakan (`feedback`) wajib minimal **10 karakter**.
  * Tambahan waktu perbaikan (`extraWorkingDays`) wajib bilangan bulat antara **1 hingga 30 hari kerja** (`EXTENSION_DAYS_MIN` – `EXTENSION_DAYS_MAX`).
* **Mutasi Data & SLA:**
  * `status = DALAM_PENANGANAN`, `picId` **tetap sama**, tindakan PIC sebelumnya dipertahankan agar mudah direvisi.
  * Baris `Verification` (`REJECTED`) dan baris `SlaExtension` dibuat dalam transaksi yang sama.
  * Tenggat SLA efektif (`slaDeadline`) dihitung ulang dari waktu penolakan (`rejectedAt`) ditambah `extraWorkingDays` hari kerja dengan melewati akhir pekan & hari libur (`Holiday`).
* **Audit Trail:** `VERIFY_REJECTED` di `AuditLog` dan `ComplaintAuditLog`.

---

### Transisi T-6: Pengajuan Permohonan Pembukaan Kembali (`ReopenRequest`)
* **Status Awal & Operasional:** `TERVERIFIKASI` &rarr; tetap `TERVERIFIKASI` dengan record `ReopenRequest (status: PENDING)`.
* **Role Diizinkan:** `ADMIN` atau `VERIFIKATOR`
* **Validasi Prasyarat:**
  * Keluhan wajib berstatus `TERVERIFIKASI`.
  * Belum ada `ReopenRequest` berstatus `PENDING` pada keluhan tersebut.
  * Alasan pembukaan kembali (`reason`) wajib minimal **10 karakter**.
* **Audit Trail:** `REQUEST_REOPEN` di `AuditLog` dan `ComplaintAuditLog`.

---

### Transisi T-7 & T-8: Peninjauan Pembukaan Kembali oleh Admin
* **Status Awal:** `TERVERIFIKASI` dengan `ReopenRequest` berstatus `PENDING`.
* **Role Diizinkan:** Hanya `ADMIN` **yang bukan pemohon** (`reopenReq.requestedById !== user.id`).
* **Validasi Prasyarat:** Catatan pertimbangan/penolakan Admin (`adminNotes`) wajib minimal **10 karakter** (dicek di `validateReopenReviewInput`).
* **Hasil Transisi:**
  * **T-7 (`APPROVED`):** Status keluhan kembali ke `DALAM_PENANGANAN`, `completedAt = null`, `picId` dipertahankan, `ReopenRequest.status = 'APPROVED'`, aksi `APPROVE_REOPEN` dicatat.
  * **T-8 (`REJECTED`):** Status keluhan tetap `TERVERIFIKASI`, `ReopenRequest.status = 'REJECTED'`, aksi `REJECT_REOPEN` dicatat.

---

## 4. Matriks Transisi Ringkas

| Status Asal | Event / Aksi | Role Pelaksana | Status Tujuan | Validasi & Guard Kunci |
|:---|:---|:---|:---|:---|
| `BELUM_DITANGANI` | Tugaskan PIC | `ADMIN` | `DALAM_PENANGANAN` | `picId` merujuk role `PIC` |
| `DALAM_PENANGANAN` | Simpan Draf | `PIC` (Assigned) | `DALAM_PENANGANAN` | Minimal 1 field tindakan terisi; Admin dilarang |
| `DALAM_PENANGANAN` | Ajukan Verifikasi | `PIC` (Assigned) | `MENUNGGU_VERIFIKASI` | Perbaikan &ge; 10 char, Pencegahan &ge; 10 char, Foto bukti wajib |
| `MENUNGGU_VERIFIKASI` | Setujui Penanganan | `VERIFIKATOR` | `TERVERIFIKASI` | Eksklusif Verifikator; set `completedAt` |
| `MENUNGGU_VERIFIKASI` | Tolak Penanganan | `VERIFIKATOR` | `DALAM_PENANGANAN` | Feedback &ge; 10 char + `extraWorkingDays` 1–30 hari kerja; perbarui `slaDeadline` |
| `TERVERIFIKASI` | Ajukan Reopen | `ADMIN` / `VERIFIKATOR` | `TERVERIFIKASI` (*Pending*) | Tidak ada reopen pending lain; alasan &ge; 10 char |
| *Pending Reopen* | Setujui Reopen | `ADMIN` (Bukan Pemohon) | `DALAM_PENANGANAN` | `requestedById !== user.id`; reset `completedAt`; retensi PIC |
| *Pending Reopen* | Tolak Reopen | `ADMIN` (Bukan Pemohon) | `TERVERIFIKASI` | `requestedById !== user.id`; status tetap terkunci |

---

## 5. Larangan Transisi Ilegal (*Invariants*)

1. **Dilarang *Self-Verification*:** PIC tidak dapat mengubah status dari `MENUNGGU_VERIFIKASI` ke `TERVERIFIKASI`.
2. **Dilarang *Admin-Verification*:** Admin tidak dapat menyetujui atau menolak verifikasi mutu (*Four-Eyes Principle*).
3. **Dilarang *Admin-Execution*:** Admin tidak dapat menyimpan progres draf maupun mengirim pengajuan verifikasi atas nama PIC (*Separation of Duties*).
4. **Dilarang *Self-Approval Reopen*:** Admin pemohon dilarang meninjau permohonan reopen miliknya sendiri.
5. **Dilarang Lompatan Status:** Tidak boleh melompat dari `BELUM_DITANGANI` langsung ke `MENUNGGU_VERIFIKASI`/`TERVERIFIKASI`, atau dari `DALAM_PENANGANAN` langsung ke `TERVERIFIKASI` tanpa verifikasi.
6. **Dilarang Edit/Hapus Pasca-Verifikasi:** Keluhan `TERVERIFIKASI` tidak dapat diedit atau dihapus langsung oleh Admin sebelum melewati proses reopen resmi.
