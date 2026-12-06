"use server";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { Permissions } from "@/lib/permissions";
import { toHolidayItem } from "@/lib/holidayRules";
import {
  PicReportStatusFilter,
  PicStatusReportData,
  buildPicStatusReport,
  isPicReportStatusFilter,
} from "@/lib/picReport";

export interface PicReportActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
}

/**
 * Mengambil data laporan penanganan keluhan per status khusus untuk petugas PIC yang sedang login.
 * Kepemilikan data (picId = user.id) dipaksa mutlak di server dan tidak menerima parameter picId dari klien.
 */
export async function getPicStatusReport(input?: {
  status?: string;
}): Promise<PicReportActionResult<PicStatusReportData>> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      success: false,
      error: "Sesi tidak valid. Silakan login kembali.",
      code: "UNAUTHENTICATED",
    };
  }

  if (!Permissions.canPrintPicReport(user)) {
    return {
      success: false,
      error: "Laporan PIC per status hanya dapat diakses oleh petugas PIC.",
      code: "FORBIDDEN",
    };
  }

  const rawStatus = input?.status ?? "ALL";
  if (!isPicReportStatusFilter(rawStatus)) {
    return {
      success: false,
      error: "Filter status laporan tidak valid.",
      code: "VALIDATION_ERROR",
    };
  }
  const statusFilter: PicReportStatusFilter = rawStatus;

  try {
    const [complaints, holidayRows] = await Promise.all([
      prisma.complaint.findMany({
        where: { picId: user.id },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          complaintNumber: true,
          date: true,
          customerName: true,
          customerContact: true,
          daopOrStation: true,
          source: true,
          description: true,
          status: true,
          picId: true,
          correctiveAction: true,
          preventiveAction: true,
          notes: true,
          submittedAt: true,
          completedAt: true,
          slaHours: true,
          slaStartAt: true,
          slaDeadlineInitial: true,
          slaDeadline: true,
          complaintCategory: {
            select: { name: true },
          },
          slaExtensions: {
            orderBy: { rejectedAt: "desc" },
            select: {
              extraWorkingDays: true,
              rejectedAt: true,
              newDeadline: true,
            },
          },
          verifications: {
            orderBy: { verifiedAt: "desc" },
            select: {
              result: true,
              verifiedAt: true,
            },
          },
        },
      }),
      prisma.holiday.findMany({
        orderBy: { date: "asc" },
        select: { id: true, date: true, name: true },
      }),
    ]);

    const holidayKeys = holidayRows.map((h) => toHolidayItem(h).date);
    const report = buildPicStatusReport({
      pic: { id: user.id, name: user.name, nipp: user.nipp },
      complaints,
      statusFilter,
      holidays: holidayKeys,
      now: new Date(),
    });

    return { success: true, data: report };
  } catch (error) {
    console.error("Gagal memuat laporan PIC per status:", error);
    return {
      success: false,
      error: "Terjadi kesalahan saat memuat laporan PIC.",
      code: "INTERNAL_ERROR",
    };
  }
}
