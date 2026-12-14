"use server";

import { prisma } from "@/lib/prisma";
import {
  ComplaintStatus,
  Role,
  VerificationResult,
  AuditAction,
  ReopenStatus,
} from "@/types/database";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import {
  validateComplaintInput,
  validatePicExecutionInput,
  validateVerificationInput,
  validateReopenRequestInput,
  validateReopenReviewInput,
} from "@/lib/validation";
import { formatComplaintNumber, parseNextSequence } from "@/lib/complaintNumber";
import { Permissions } from "@/lib/permissions";
import { validateStateTransition } from "@/lib/state-machine";
import { computeSlaSnapshot } from "@/lib/slaSnapshot";
import { loadHolidayKeys } from "@/lib/holidayLookup";
import { validateExtraWorkingDays, computeExtensionDeadline } from "@/lib/slaExtension";
import { findMasterByName, findCategoryForNewComplaint } from "@/lib/masterLookup";

export interface ActionResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
}

// 1. Helper internal: Dapatkan sequence tertinggi yang sudah ada di tabel Complaint untuk tahun tertentu
export async function getHighestComplaintSequenceForYear(tx: any, year: number): Promise<number> {
  const prefix = `CMP-${year}-`;
  const existing = await tx.complaint.findMany({
    where: {
      complaintNumber: {
        startsWith: prefix,
      },
    },
    select: {
      complaintNumber: true,
    },
  });

  let maxSeq = 0;
  for (const item of existing) {
    if (item.complaintNumber) {
      const parts = item.complaintNumber.split("-");
      if (parts.length >= 3) {
        const num = parseInt(parts[2], 10);
        if (!isNaN(num) && num > maxSeq) {
          maxSeq = num;
        }
      }
    }
  }
  return maxSeq;
}

// Helper internal: Generate nomor keluhan otomatis CMP-YYYY-XXX
// Menggunakan ComplaintCounter atomik dengan mekanisme sinkronisasi mandiri (self-healing)
// untuk memastikan keunikan nomor sekalipun counter belum terinisialisasi atau tertinggal dari data eksisting.
export async function generateComplaintNumber(
  client: any,
  targetYear: number = new Date().getFullYear()
): Promise<string> {
  // Dapatkan sequence tertinggi yang sudah tersimpan di tabel Complaint
  const maxExisting = await getHighestComplaintSequenceForYear(client, targetYear);

  // Ambil record counter saat ini
  const existingCounter = await client.complaintCounter.findUnique({
    where: { year: targetYear },
  });

  let nextSequence: number;

  if (!existingCounter) {
    // Jika counter belum ada, mulai dari (urutan tertinggi eksis + 1)
    nextSequence = maxExisting + 1;
    await client.complaintCounter.create({
      data: {
        year: targetYear,
        lastSequence: nextSequence,
      },
    });
  } else if (existingCounter.lastSequence < maxExisting) {
    // Self-healing: counter tertinggal dari data nyata di tabel Complaint
    nextSequence = maxExisting + 1;
    await client.complaintCounter.update({
      where: { year: targetYear },
      data: {
        lastSequence: nextSequence,
      },
    });
  } else {
    // Counter sinkron dan valid -> increment atomik
    const updated = await client.complaintCounter.update({
      where: { year: targetYear },
      data: {
        lastSequence: { increment: 1 },
      },
    });
    nextSequence = updated.lastSequence;
  }

  return formatComplaintNumber(targetYear, nextSequence);
}


// 2. Server Action: Registrasi Keluhan Baru (Khusus Admin)
export async function createComplaint(formData: {
  customerName: string;
  customerContact?: string;
  daopOrStation?: string;
  source: string;
  categoryId?: string;
  description: string;
  date?: string;
  picId?: string | null;
}): Promise<ActionResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Sesi tidak valid. Silakan login kembali.", code: "UNAUTHENTICATED" };
  }

  // RBAC Server-Side: Hanya Admin yang berwenang meregistrasi keluhan
  if (user.role !== Role.ADMIN) {
    return { success: false, error: "Hanya Admin yang berwenang mencatat keluhan baru.", code: "FORBIDDEN" };
  }

  // Validasi Input Server-Side
  const validation = validateComplaintInput({
    customerName: formData.customerName,
    description: formData.description,
    source: formData.source,
  });

  if (!validation.isValid) {
    return { success: false, error: validation.firstError, code: "VALIDATION_ERROR" };
  }

  // Wilayah dan kategori wajib dipilih (sumber sudah divalidasi di atas)
  if (!formData.daopOrStation || formData.daopOrStation.trim() === "") {
    return { success: false, error: "Wilayah operasional wajib dipilih.", code: "VALIDATION_ERROR" };
  }
  if (!formData.categoryId || formData.categoryId.trim() === "") {
    return { success: false, error: "Kategori keluhan wajib dipilih.", code: "VALIDATION_ERROR" };
  }
    const areaName = formData.daopOrStation.trim();

  const complaintDate = formData.date ? new Date(formData.date) : new Date();
  const validDate = isNaN(complaintDate.getTime()) ? new Date() : complaintDate;
  const targetYear = validDate.getFullYear();

  let attempts = 0;
  const maxAttempts = 3;
  let lastError: any = null;

  while (attempts < maxAttempts) {
    attempts++;
    try {
      const result = await prisma.$transaction(async (tx) => {
        // 1. Ambil nomor keluhan unik aman konkurensi & self-healing
        const complaintNumber = await generateComplaintNumber(tx, targetYear);

        // 2. Verifikasi penugasan PIC awal jika diisi
        let assignedPicId: string | null = null;
        let assignedAt: Date | null = null;
        let initialStatus = ComplaintStatus.BELUM_DITANGANI;

        if (formData.picId && formData.picId.trim() !== "") {
          const picUser = await tx.user.findUnique({
            where: { id: formData.picId },
            select: { id: true, role: true },
          });

          if (!picUser || picUser.role !== Role.PIC) {
            throw new Error("Petugas yang dipilih tidak valid atau bukan petugas PIC.");
          }

          assignedPicId = picUser.id;
          assignedAt = new Date();
          initialStatus = ComplaintStatus.DALAM_PENANGANAN;
        }

        // 3. Validasi pilihan terhadap data master (hanya yang aktif)
        const sourceMaster = await findMasterByName(tx, "source", formData.source, { activeOnly: true });
        if (!sourceMaster) {
          throw new Error("Sumber keluhan tidak tersedia atau sudah dinonaktifkan. Pilih sumber lain.");
        }

                const areaMaster = await findMasterByName(tx, "area", areaName, { activeOnly: true });
        if (!areaMaster) {
          throw new Error("Wilayah operasional tidak tersedia atau sudah dinonaktifkan. Pilih wilayah lain.");
        }

        const categoryMaster = await findCategoryForNewComplaint(tx, formData.categoryId);
        if (!categoryMaster) {
          throw new Error("Kategori keluhan tidak tersedia atau sudah dinonaktifkan. Pilih kategori lain.");
        }

        // Snapshot SLA dalam hari kerja (Sabtu, Minggu, dan hari libur tidak dihitung),
        // dihitung sejak keluhan dicatat dan memakai target kategori terpilih.
        const holidayKeys = await loadHolidayKeys(tx);
        const { slaHours, slaStartAt, slaDeadlineInitial, slaDeadline } = computeSlaSnapshot(
          new Date(),
          categoryMaster.slaHours,
          holidayKeys
        );

        const newComplaint = await tx.complaint.create({
          data: {
            complaintNumber,
            customerName: formData.customerName.trim(),
            customerContact: formData.customerContact?.trim() || null,
            daopOrStation: areaMaster.name,
            source: sourceMaster.name,
            sourceId: sourceMaster.id,
            areaId: areaMaster.id,
            categoryId: categoryMaster.id,
            description: formData.description.trim(),
            date: validDate,
            status: initialStatus,
            picId: assignedPicId,
            assignedAt,
            // SLA fields
            slaHours,
            slaStartAt,
            slaDeadlineInitial,
            slaDeadline,
          },
        });

        // 5. Catat Audit Log
        await tx.auditLog.create({
          data: {
            complaintId: newComplaint.id,
            userId: user.id,
            action: AuditAction.CREATE_COMPLAINT,
            entity: "Complaint",
            entityId: newComplaint.id,
            details: {
              complaintNumber,
              category: categoryMaster.name,
              status: initialStatus,
              picId: assignedPicId,
            },
          },
        });

        return newComplaint;
      });

      revalidatePath("/dashboard");
      return { success: true, data: result };
    } catch (error: any) {
      lastError = error;
      // Jika terjadi race condition unik constraint pada complaintNumber (Prisma error P2002)
      if (
        (error.code === "P2002" || String(error.message).includes("complaintNumber")) &&
        attempts < maxAttempts
      ) {
        console.warn(`[createComplaint] Deteksi konflik nomor keluhan. Melakukan retry (${attempts}/${maxAttempts})...`);
        continue;
      }
      break;
    }
  }

  console.error("Error creating complaint:", lastError);
  let userFriendlyError = "Gagal mencatat keluhan baru.";
  let errorCode = lastError?.code || "INTERNAL_ERROR";

  if (lastError?.code === "P2002" || String(lastError?.message).includes("complaintNumber")) {
    userFriendlyError = "Nomor registrasi keluhan bertabrakan dengan data yang sudah terdaftar. Sistem telah menyesuaikan urutan nomor, silakan klik Simpan kembali.";
    errorCode = "DUPLICATE_COMPLAINT_NUMBER";
  } else if (lastError?.message?.includes("Petugas yang dipilih")) {
    userFriendlyError = lastError.message;
    errorCode = "INVALID_PIC";
  } else if (lastError?.message) {
    userFriendlyError = lastError.message;
  }

  return {
    success: false,
    error: userFriendlyError,
    code: errorCode,
  };
}

// 3. Server Action: Menugaskan / Mengganti PIC (Khusus Admin)
export async function assignPIC(complaintId: string, picId: string): Promise<ActionResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Sesi tidak valid.", code: "UNAUTHENTICATED" };
  }

  // RBAC Server-Side: Hanya Admin yang berwenang menugaskan PIC
  if (!Permissions.canAssignPIC(user)) {
    return { success: false, error: "Hanya Admin yang berwenang menentukan penugasan PIC.", code: "FORBIDDEN" };
  }

  if (!complaintId || complaintId.trim() === "") {
    return { success: false, error: "ID keluhan tidak valid.", code: "VALIDATION_ERROR" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Ambil keluhan dan validasi status saat ini di dalam transaksi
      const complaint = await tx.complaint.findUnique({
        where: { id: complaintId },
        select: { id: true, status: true, picId: true, complaintNumber: true },
      });

      if (!complaint) {
        throw new Error("Data keluhan tidak ditemukan.");
      }

      // Validasi State Machine: Dilarang mengganti PIC saat verifikasi atau setelah selesai
      if (complaint.status === ComplaintStatus.MENUNGGU_VERIFIKASI) {
        throw new Error("Tidak dapat mengubah penugasan saat keluhan sedang dalam proses verifikasi.");
      }
      if (complaint.status === ComplaintStatus.TERVERIFIKASI) {
        throw new Error("Keluhan telah terverifikasi dan selesai. Tidak dapat mengubah penugasan PIC.");
      }

      // 2. Validasi PIC tujuan
      const cleanPicId = picId ? picId.trim() : "";
      let targetUserId: string | null = null;
      let newStatus = complaint.status;

      if (cleanPicId !== "") {
        const targetUser = await tx.user.findUnique({
          where: { id: cleanPicId },
          select: { id: true, role: true },
        });

        if (!targetUser || targetUser.role !== Role.PIC) {
          throw new Error("Petugas yang dipilih tidak valid atau bukan petugas PIC.");
        }

        targetUserId = targetUser.id;
        newStatus = ComplaintStatus.DALAM_PENANGANAN;
      } else {
        // Jika PIC dikosongkan
        targetUserId = null;
        newStatus = ComplaintStatus.BELUM_DITANGANI;
      }

      // 3. Update keluhan
      const updated = await tx.complaint.update({
        where: { id: complaintId },
        data: {
          picId: targetUserId,
          status: newStatus,
          assignedAt: targetUserId ? new Date() : null,
        },
      });

      // 4. Catat Audit Log
      await tx.auditLog.create({
        data: {
          complaintId,
          userId: user.id,
          action: AuditAction.ASSIGN_PIC,
          entity: "Complaint",
          entityId: complaintId,
          details: {
            oldPicId: complaint.picId,
            newPicId: targetUserId,
            newStatus,
          },
        },
      });

      return updated;
    });

    revalidatePath("/dashboard");
    return { success: true, data: result };
  } catch (error: any) {
    console.error("Error assigning PIC:", error);
    return {
      success: false,
      error: error.message || "Gagal memproses penugasan PIC.",
      code: "INTERNAL_ERROR",
    };
  }
}

// 4. Server Action: Tindakan Penanganan & Submit Verifikasi (Khusus PIC yang Ditugaskan)
export async function updateComplaintProgress(
  complaintId: string,
  data: {
    correctiveAction?: string;
    preventiveAction?: string;
    notes?: string;
    proofImageUrl?: string | null;
    submitForVerification?: boolean;
  }
): Promise<ActionResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Sesi tidak valid.", code: "UNAUTHENTICATED" };
  }

  // RBAC Server-Side: Eksklusif hanya PIC yang ditugaskan.
  // Admin TIDAK berwenang menyimpan progres atas nama PIC (separation of duties — SOP KAI).
  if (user.role !== Role.PIC) {
    return {
      success: false,
      error: "Hanya petugas PIC yang berwenang melakukan tindakan penanganan dan pengajuan verifikasi.",
      code: "FORBIDDEN",
    };
  }

  // Validasi Input Server-Side
  const validation = validatePicExecutionInput(data);
  if (!validation.isValid) {
    return { success: false, error: validation.firstError, code: "VALIDATION_ERROR" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Ambil keluhan di dalam transaksi untuk mencegah kondisi balapan
      const complaint = await tx.complaint.findUnique({
        where: { id: complaintId },
        select: {
          id: true,
          picId: true,
          status: true,
          submissionCount: true,
        },
      });

      if (!complaint) {
        throw new Error("Data keluhan tidak ditemukan.");
      }

      // Validasi Kepemilikan (Ownership): Hanya PIC yang ditugaskan — tidak ada pengecualian role lain
      if (complaint.picId !== user.id) {
        throw new Error("Akses ditolak. Anda hanya berwenang mengeksekusi keluhan yang ditugaskan kepada Anda.");
      }

      // Validasi Status: Dilarang update jika sedang menunggu verifikasi atau sudah terverifikasi
      if (complaint.status === ComplaintStatus.MENUNGGU_VERIFIKASI) {
        throw new Error("Keluhan sedang dalam proses verifikasi oleh tim mutu dan tidak dapat diubah.");
      }
      if (complaint.status === ComplaintStatus.TERVERIFIKASI) {
        throw new Error("Keluhan telah terverifikasi selesai dan terkunci.");
      }

      // 2. Siapkan data mutasi
      const corrective = data.correctiveAction?.trim();
      const preventive = data.preventiveAction?.trim();
      const updateData: any = {};

      if (corrective !== undefined) updateData.correctiveAction = corrective;
      if (preventive !== undefined) updateData.preventiveAction = preventive;
      if (data.notes !== undefined) updateData.notes = data.notes.trim();
      if (data.proofImageUrl !== undefined) updateData.proofImageUrl = data.proofImageUrl;

      let auditAction = AuditAction.SAVE_PROGRESS;

      if (data.submitForVerification) {
        // Validasi State Machine untuk Submit Verifikasi
        const transition = validateStateTransition(
          complaint.status as any as ComplaintStatus,
          AuditAction.SUBMIT_VERIFICATION,
          user.role
        );

        if (!transition.isAllowed) {
          throw new Error(transition.error || "Transisi status ke MENUNGGU_VERIFIKASI tidak sah.");
        }

        updateData.status = ComplaintStatus.MENUNGGU_VERIFIKASI;
        updateData.submittedAt = new Date();
        updateData.submissionCount = (complaint.submissionCount || 0) + 1;
        auditAction = AuditAction.SUBMIT_VERIFICATION;
      } else {
        // Simpan draf
        if (complaint.status === ComplaintStatus.BELUM_DITANGANI) {
          updateData.status = ComplaintStatus.DALAM_PENANGANAN;
        }
      }

      // 3. Eksekusi update
      const updated = await tx.complaint.update({
        where: { id: complaintId },
        data: updateData,
      });

      // 4. Catat Audit Log
      await tx.auditLog.create({
        data: {
          complaintId,
          userId: user.id,
          action: auditAction,
          entity: "Complaint",
          entityId: complaintId,
          details: {
            submitForVerification: data.submitForVerification,
            newStatus: updateData.status || complaint.status,
            submissionCount: updateData.submissionCount,
          },
        },
      });

      return updated;
    });

    revalidatePath("/dashboard");
    return { success: true, data: result };
  } catch (error: any) {
    console.error("Error updating complaint progress:", error);
    return {
      success: false,
      error: error.message || "Gagal memperbarui status keluhan.",
      code: "INTERNAL_ERROR",
    };
  }
}

// 5. Server Action: Verifikasi Keluhan (Eksklusif Role VERIFIKATOR)
export async function verifyComplaint(
  complaintId: string,
  data: {
    result: VerificationResult;
    feedback?: string;
    extraWorkingDays?: number;
  }
): Promise<ActionResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Sesi tidak valid.", code: "UNAUTHENTICATED" };
  }

  // RBAC Server-Side: Mutlak hanya Verifikator (Admin DILARANG KERAS memverifikasi - Four-Eyes Principle)
  if (!Permissions.canVerifyComplaint(user)) {
    return {
      success: false,
      error: "Hanya Verifikator yang berwenang melakukan verifikasi keluhan (SOP KAI four-eyes principle).",
      code: "FORBIDDEN",
    };
  }

  // Validasi Input Server-Side
  const validation = validateVerificationInput(data);
  if (!validation.isValid) {
    return { success: false, error: validation.firstError, code: "VALIDATION_ERROR" };
  }

  // Penolakan wajib menyertakan tambahan waktu perbaikan (hari kerja)
  let extraDays = 0;
  if (data.result === VerificationResult.REJECTED) {
    const extension = validateExtraWorkingDays(data.extraWorkingDays);
    if (!extension.valid) {
      return { success: false, error: extension.error, code: "VALIDATION_ERROR" };
    }
    extraDays = extension.value;
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Ambil keluhan di dalam transaksi & kunci status saat ini
      const complaint = await tx.complaint.findUnique({
        where: { id: complaintId },
        select: {
          id: true,
          status: true,
          picId: true,
          submissionCount: true,
        },
      });

      if (!complaint) {
        throw new Error("Data keluhan tidak ditemukan.");
      }

      // Validasi Konkurensi & State Machine: Status WAJIB MENUNGGU_VERIFIKASI
      if (complaint.status !== ComplaintStatus.MENUNGGU_VERIFIKASI) {
        throw new Error(
          "Keluhan tidak sedang dalam status MENUNGGU_VERIFIKASI atau telah diproses oleh verifikator lain."
        );
      }

      const isApproved = data.result === VerificationResult.APPROVED;
      const targetAction = isApproved ? AuditAction.VERIFY_APPROVED : AuditAction.VERIFY_REJECTED;

      const transition = validateStateTransition(
        complaint.status as any as ComplaintStatus,
        targetAction,
        user.role
      );
      if (!transition.isAllowed) {
        throw new Error(transition.error || "Keputusan verifikasi tidak sah untuk status keluhan saat ini.");
      }

      // 2. Catat rekaman verifikasi immutable (siklus putaran baru)
      const currentCycle = complaint.submissionCount && complaint.submissionCount > 0
        ? complaint.submissionCount
        : 1;

      const verifiedAt = new Date();
      const verification = await tx.verification.create({
        data: {
          complaintId,
          verifierId: user.id,
          result: data.result,
          feedback: data.feedback?.trim() || null,
          cycle: currentCycle,
          verifiedAt,
        },
      });

      // Penolakan: SLA berhenti, tenggat efektif baru = saat penolakan + tambahan hari kerja.
      // Tenggat awal (slaDeadlineInitial) tidak diubah agar riwayat audit tetap utuh.
      let newDeadline: Date | null = null;
      if (!isApproved) {
        const holidayKeys = await loadHolidayKeys(tx);
        newDeadline = computeExtensionDeadline(verifiedAt, extraDays, holidayKeys);
        await tx.slaExtension.create({
          data: {
            complaintId,
            verificationId: verification.id,
            extraWorkingDays: extraDays,
            rejectedAt: verifiedAt,
            newDeadline,
          },
        });
      }

      // 3. Tentukan status tujuan dan mutasi keluhan
      let newStatus: ComplaintStatus;
      let completedAt: Date | null = null;

      if (isApproved) {
        newStatus = ComplaintStatus.TERVERIFIKASI;
        completedAt = new Date();
      } else {
        // PENOLAKAN: Status kembali ke DALAM_PENANGANAN, PIC TETAP SAMA (tidak berubah/tidak dihapus)
        newStatus = ComplaintStatus.DALAM_PENANGANAN;
        completedAt = null;
      }

      const updated = await tx.complaint.update({
        where: { id: complaintId },
        data: {
          status: newStatus,
          completedAt,
          ...(newDeadline ? { slaDeadline: newDeadline } : {}),
          // picId TIDAK diubah, tetap mengacu ke PIC sebelumnya
        },
      });

      // 4. Catat Audit Log
      await tx.auditLog.create({
        data: {
          complaintId,
          userId: user.id,
          action: targetAction,
          entity: "Complaint",
          entityId: complaintId,
          details: {
            result: data.result,
            feedback: data.feedback?.trim(),
            cycle: currentCycle,
            newStatus,
            ...(newDeadline
              ? { extraWorkingDays: extraDays, newSlaDeadline: newDeadline.toISOString() }
              : {}),
          },
        },
      });

      return updated;
    });

    revalidatePath("/dashboard");
    return { success: true, data: result };
  } catch (error: any) {
    console.error("Error verifying complaint:", error);
    return {
      success: false,
      error: error.message || "Gagal memproses verifikasi keluhan.",
      code: "INTERNAL_ERROR",
    };
  }
}

// 6. Server Action: Permohonan Pembukaan Kembali Keluhan (Reopen Request)
export async function requestReopenComplaint(
  complaintId: string,
  reason: string
): Promise<ActionResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Sesi tidak valid.", code: "UNAUTHENTICATED" };
  }

  // Validasi Input Server-Side
  const validation = validateReopenRequestInput({ reason });
  if (!validation.isValid) {
    return { success: false, error: validation.firstError, code: "VALIDATION_ERROR" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Ambil keluhan di dalam transaksi
      const complaint = await tx.complaint.findUnique({
        where: { id: complaintId },
        select: { id: true, status: true, complaintNumber: true, picId: true },
      });

      if (!complaint) {
        throw new Error("Data keluhan tidak ditemukan.");
      }

      // RBAC & State: Hanya keluhan yang sudah TERVERIFIKASI yang dapat diajukan reopen
      if (!Permissions.canRequestReopen(user, complaint as any)) {
        throw new Error(
          "Hanya keluhan yang telah berstatus TERVERIFIKASI yang dapat diajukan untuk dibuka kembali."
        );
      }

      // 2. Cek apakah ada permohonan reopen yang sedang pending
      const existingPending = await tx.reopenRequest.findFirst({
        where: {
          complaintId,
          status: ReopenStatus.PENDING,
        },
      });

      if (existingPending) {
        throw new Error("Permohonan pembukaan kembali untuk keluhan ini sedang menunggu peninjauan Admin.");
      }

      // 3. Buat rekaman permohonan Reopen
      const reopenReq = await tx.reopenRequest.create({
        data: {
          complaintId,
          requestedById: user.id,
          reason: reason.trim(),
          status: ReopenStatus.PENDING,
        },
      });

      // 4. Catat Audit Log
      await tx.auditLog.create({
        data: {
          complaintId,
          userId: user.id,
          action: AuditAction.REQUEST_REOPEN,
          entity: "ReopenRequest",
          entityId: reopenReq.id,
          details: {
            reason: reason.trim(),
          },
        },
      });

      return reopenReq;
    });

    revalidatePath("/dashboard");
    return { success: true, data: result };
  } catch (error: any) {
    console.error("Error requesting reopen:", error);
    return {
      success: false,
      error: error.message || "Gagal mengajukan pembukaan kembali keluhan.",
      code: "INTERNAL_ERROR",
    };
  }
}

// 7. Server Action: Keputusan Persetujuan / Penolakan Pembukaan Kembali (Khusus Admin)
export async function reviewReopenRequest(
  requestId: string,
  data: {
    decision: "APPROVED" | "REJECTED";
    adminNotes: string;
  }
): Promise<ActionResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Sesi tidak valid.", code: "UNAUTHENTICATED" };
  }

  // RBAC Server-Side: Mutlak hanya Admin
  if (!Permissions.canReviewReopen(user)) {
    return {
      success: false,
      error: "Hanya Admin yang berwenang menyetujui atau menolak pembukaan kembali keluhan.",
      code: "FORBIDDEN",
    };
  }

  // Validasi Input Server-Side
  const validation = validateReopenReviewInput(data);
  if (!validation.isValid) {
    return { success: false, error: validation.firstError, code: "VALIDATION_ERROR" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Ambil permohonan reopen di dalam transaksi
      const reopenReq = await tx.reopenRequest.findUnique({
        where: { id: requestId },
        include: { complaint: true },
      });

      if (!reopenReq) {
        throw new Error("Permohonan pembukaan kembali tidak ditemukan.");
      }

      if (reopenReq.status !== ReopenStatus.PENDING) {
        throw new Error("Permohonan ini telah ditinjau sebelumnya dan tidak dapat diproses ulang.");
      }

      // Guard Self-Approval: Pemohon tidak boleh menyetujui/menolak permohonan yang ia ajukan sendiri
      // (Four-Eyes Principle — SOP KAI: pengaju dan peninjau harus orang berbeda)
      if (reopenReq.requestedById === user.id) {
        throw new Error(
          "Pemohon tidak dapat menyetujui atau menolak permohonan reopen yang diajukan oleh dirinya sendiri. " +
          "Minta Admin lain untuk meninjau permohonan ini."
        );
      }

      const isApproved = data.decision === "APPROVED";
      const targetAction = isApproved ? AuditAction.APPROVE_REOPEN : AuditAction.REJECT_REOPEN;

      // 2. Update status ReopenRequest
      const updatedReq = await tx.reopenRequest.update({
        where: { id: requestId },
        data: {
          status: isApproved ? ReopenStatus.APPROVED : ReopenStatus.REJECTED,
          reviewedById: user.id,
          reviewedAt: new Date(),
          adminNotes: data.adminNotes.trim(),
        },
      });

      // 3. Mutasi status keluhan
      if (isApproved) {
        // Disetujui: status kembali ke DALAM_PENANGANAN, PIC TETAP PIC SEBELUMNYA (retensi PIC)
        await tx.complaint.update({
          where: { id: reopenReq.complaintId },
          data: {
            status: ComplaintStatus.DALAM_PENANGANAN,
            completedAt: null,
            // picId TETAP SAMA
          },
        });
      }
      // Jika ditolak, status keluhan tetap TERVERIFIKASI tanpa perubahan

      // 4. Catat Audit Log
      await tx.auditLog.create({
        data: {
          complaintId: reopenReq.complaintId,
          userId: user.id,
          action: targetAction,
          entity: "ReopenRequest",
          entityId: requestId,
          details: {
            decision: data.decision,
            adminNotes: data.adminNotes.trim(),
          },
        },
      });

      return updatedReq;
    });

    revalidatePath("/dashboard");
    return { success: true, data: result };
  } catch (error: any) {
    console.error("Error reviewing reopen request:", error);
    return {
      success: false,
      error: error.message || "Gagal memproses keputusan permohonan reopen.",
      code: "INTERNAL_ERROR",
    };
  }
}

// 8. Server Action: Hapus Keluhan (Khusus Admin)
export async function deleteComplaint(complaintId: string): Promise<ActionResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Sesi tidak valid.", code: "UNAUTHENTICATED" };
  }

  // RBAC Server-Side: Hanya Admin yang berwenang
  if (!Permissions.canDeleteComplaint(user)) {
    return { success: false, error: "Hanya Admin yang berwenang menghapus data keluhan.", code: "FORBIDDEN" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const complaint = await tx.complaint.findUnique({
        where: { id: complaintId },
        select: { id: true, complaintNumber: true, status: true },
      });

      if (!complaint) {
        throw new Error("Data keluhan tidak ditemukan.");
      }

      // Penguncian Data & Proteksi Integritas:
      // Keluhan TERVERIFIKASI DILARANG keras dihapus
      if (!Permissions.canDeleteComplaint(user, complaint as any)) {
        throw new Error("Keluhan yang telah TERVERIFIKASI telah disahkan dan tidak dapat dihapus.");
      }

      const deleted = await tx.complaint.delete({
        where: { id: complaintId },
      });

      // Catat Audit Log
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: AuditAction.DELETE_COMPLAINT,
          entity: "Complaint",
          entityId: complaintId,
          details: {
            complaintNumber: complaint.complaintNumber,
          },
        },
      });

      return deleted;
    });

    revalidatePath("/dashboard");
    return { success: true, data: result };
  } catch (error: any) {
    console.error("Error deleting complaint:", error);
    return {
      success: false,
      error: error.message || "Gagal menghapus keluhan.",
      code: "INTERNAL_ERROR",
    };
  }
}

// 10. Server Action: Edit Data Registrasi Keluhan (Khusus Admin)
export async function editComplaintDetails(
  complaintId: string,
  data: {
    customerName?: string;
    customerContact?: string;
    daopOrStation?: string;
    source?: string;
    categoryId?: string;
    date?: string;
    description?: string;
    picId?: string | null;
  }
): Promise<ActionResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Sesi tidak valid.", code: "UNAUTHENTICATED" };
  }

  // RBAC Server-Side: Hanya Admin yang berwenang
  if (user.role !== Role.ADMIN) {
    return { success: false, error: "Hanya Admin yang berwenang mengedit data registrasi keluhan.", code: "FORBIDDEN" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const complaint = await tx.complaint.findUnique({
        where: { id: complaintId },
        select: {
          id: true,
          status: true,
          picId: true,
          complaintNumber: true,
          source: true,
          daopOrStation: true,
          categoryId: true,
          slaStartAt: true,
          slaDeadlineInitial: true,
          slaHours: true,
          // cek apakah pernah ditolak (ada SlaExtension)
          _count: { select: { slaExtensions: true } },
        },
      });

      if (!complaint) {
        throw new Error("Data keluhan tidak ditemukan.");
      }

      // Proteksi State: Keluhan TERVERIFIKASI tidak boleh diubah data pokoknya sembarangan
      if (!Permissions.canEditComplaint(user, complaint)) {
        throw new Error("Keluhan yang telah TERVERIFIKASI tidak dapat diubah datanya secara langsung.");
      }

      const updateData: any = {};
      if (data.customerName) {
        const cleanName = data.customerName.trim();
        if (cleanName.length < 3) throw new Error("Nama pelapor minimal 3 karakter.");
        updateData.customerName = cleanName;
      }
      if (data.customerContact !== undefined) {
        updateData.customerContact = data.customerContact.trim() || null;
      }
      if (data.daopOrStation !== undefined) {
        const cleanArea = data.daopOrStation.trim();
        if (cleanArea === "") {
          throw new Error("Wilayah operasional wajib dipilih.");
        } else if (cleanArea === (complaint.daopOrStation ?? "")) {
          // Tidak berubah: nilai lama boleh dipertahankan walau masternya nonaktif. Sinkronkan id bila ada.
          const existingArea = await findMasterByName(tx, "area", cleanArea, { activeOnly: false });
          if (existingArea) updateData.areaId = existingArea.id;
        } else {
          const area = await findMasterByName(tx, "area", cleanArea, { activeOnly: true });
          if (!area) {
            throw new Error("Wilayah operasional tidak tersedia atau sudah dinonaktifkan. Pilih wilayah lain.");
          }
          updateData.daopOrStation = area.name;
          updateData.areaId = area.id;
        }
      }
      if (data.source) {
        const cleanSource = data.source.trim();
        if (cleanSource === complaint.source) {
          const existingSource = await findMasterByName(tx, "source", cleanSource, { activeOnly: false });
          if (existingSource) updateData.sourceId = existingSource.id;
        } else {
          const src = await findMasterByName(tx, "source", cleanSource, { activeOnly: true });
          if (!src) {
            throw new Error("Sumber keluhan tidak tersedia atau sudah dinonaktifkan. Pilih sumber lain.");
          }
          updateData.source = src.name;
          updateData.sourceId = src.id;
        }
      }

      // ----------------------------------------------------------------
      // Ganti kategori: hitung ulang slaDeadline dari slaStartAt.
      // Hanya diizinkan jika keluhan BELUM PERNAH ditolak Verifikator
      // (tidak ada SlaExtension), agar audit trail penolakan tidak ambigu.
      // ----------------------------------------------------------------
      let categoryAuditOld: string | null = null;
      let categoryAuditNew: string | null = null;

      if (data.categoryId !== undefined && data.categoryId !== complaint.categoryId) {
        const pernah_ditolak = complaint._count.slaExtensions > 0;
        if (pernah_ditolak) {
          throw new Error(
            "Kategori tidak dapat diubah karena keluhan ini sudah pernah ditolak Verifikator. " +
              "Mengubah kategori pada keluhan yang pernah ditolak akan membingungkan audit trail SLA."
          );
        }

        const newCategoryId = data.categoryId.trim();
        if (!newCategoryId) {
          throw new Error("ID kategori baru tidak valid.");
        }

        const newCategory = await tx.complaintCategoryMaster.findUnique({
          where: { id: newCategoryId },
          select: { id: true, name: true, slaHours: true, isActive: true },
        });

        if (!newCategory || !newCategory.isActive) {
          throw new Error("Kategori keluhan tidak tersedia atau sudah dinonaktifkan. Pilih kategori lain.");
        }

        // Simpan nilai lama untuk audit log
        const oldCategory = complaint.categoryId
          ? await tx.complaintCategoryMaster.findUnique({
              where: { id: complaint.categoryId },
              select: { name: true },
            })
          : null;

        categoryAuditOld = oldCategory?.name ?? null;
        categoryAuditNew = newCategory.name;

        // Hitung ulang slaDeadline dari slaStartAt menggunakan kategori baru.
        // slaDeadlineInitial TIDAK diubah (tetap tenggat awal saat keluhan dicatat).
        if (complaint.slaStartAt) {
          const holidayKeys = await loadHolidayKeys(tx);
          const { slaDeadline: newDeadline } = computeSlaSnapshot(
            new Date(complaint.slaStartAt),
            newCategory.slaHours,
            holidayKeys
          );
          updateData.slaDeadline = newDeadline;
          updateData.slaHours = newCategory.slaHours;
        }

        updateData.categoryId = newCategory.id;
      }

      if (data.date) updateData.date = new Date(data.date);
      if (data.description) {
        const cleanDesc = data.description.trim();
        if (cleanDesc.length < 10) throw new Error("Uraian keluhan minimal 10 karakter.");
        updateData.description = cleanDesc;
      }

      // Validasi jika Admin mengubah penugasan PIC
      if (data.picId !== undefined) {
        const cleanPic = data.picId ? data.picId.trim() : "";
        if (cleanPic !== "") {
          const picUser = await tx.user.findUnique({
            where: { id: cleanPic },
            select: { id: true, role: true },
          });
          if (!picUser || picUser.role !== Role.PIC) {
            throw new Error("Petugas yang dipilih tidak valid atau bukan petugas PIC.");
          }
          updateData.picId = picUser.id;
          updateData.assignedAt = new Date();
          if (complaint.status === ComplaintStatus.BELUM_DITANGANI) {
            updateData.status = ComplaintStatus.DALAM_PENANGANAN;
          }
        } else {
          updateData.picId = null;
        }
      }

      const updated = await tx.complaint.update({
        where: { id: complaintId },
        data: updateData,
      });

      // Catat Audit Log utama
      await tx.auditLog.create({
        data: {
          complaintId,
          userId: user.id,
          action: AuditAction.UPDATE_COMPLAINT,
          entity: "Complaint",
          entityId: complaintId,
          details: {
            updatedFields: Object.keys(updateData),
          },
        },
      });

      // Catat ke ComplaintAuditLog jika kategori berubah (termasuk SLA baru)
      if (categoryAuditNew !== null) {
        await tx.complaintAuditLog.create({
          data: {
            complaintId,
            action: "CHANGE_CATEGORY",
            oldValue: {
              categoryName: categoryAuditOld,
              slaHours: complaint.slaHours ?? null,
              slaDeadline: complaint.slaDeadlineInitial ?? null,
            },
            newValue: {
              categoryName: categoryAuditNew,
              slaHours: updateData.slaHours ?? null,
              slaDeadline: updateData.slaDeadline?.toISOString() ?? null,
            },
            actorId: user.id,
          },
        });
      }

      return updated;
    });

    revalidatePath("/dashboard");
    return { success: true, data: result };
  } catch (error: any) {
    console.error("Error editing complaint details:", error);
    return {
      success: false,
      error: error.message || "Gagal memperbarui data keluhan.",
      code: "INTERNAL_ERROR",
    };
  }
}