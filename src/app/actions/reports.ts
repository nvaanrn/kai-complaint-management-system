"use server";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { Permissions } from "@/lib/permissions";
import { toHolidayItem } from "@/lib/holidayRules";
import { ComplaintData, MonthlyReportStatus, Role } from "@/types/database";
import {
  PicReportStatusFilter,
  PicStatusReportData,
  buildPicStatusReport,
  formatPicDateTimeWib,
  isPicReportStatusFilter,
} from "@/lib/picReport";
import {
  ManualReportMode,
  formatPeriodLabel,
  getDailyReportRange,
  getWeeklyReportRange,
  isValidDateKey,
  isValidPeriodKey,
} from "@/lib/periodReports";
import {
  ensureMonthlyReportsCatchUp,
  queryComplaintsInRange,
  readMonthlyArchiveComplaintCount,
  readMonthlyArchiveSnapshot,
} from "@/lib/monthlyArchive";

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

export interface MonthlyArchiveListItem {
  id: string;
  period: string;
  periodLabel: string;
  status: MonthlyReportStatus | string;
  sha256: string | null;
  generatedAtIso: string | null;
  generatedAtLabel: string;
  generatedBySystem: boolean;
  error: string | null;
  complaintCount: number | null;
}

export interface MonthlyArchivePreviewData {
  period: string;
  periodLabel: string;
  generatedAtLabel: string;
  creatorName: string;
  managementRep: string;
  complaints: ComplaintData[];
}

export interface ManualPeriodReportData {
  mode: ManualReportMode;
  dateKey: string;
  periodLabel: string;
  rangeLabel: string;
  generatedAtLabel: string;
  complaints: ComplaintData[];
}

async function requirePeriodicViewer() {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false as const,
      response: {
        success: false,
        error: "Sesi tidak valid. Silakan login kembali.",
        code: "UNAUTHENTICATED",
      },
    };
  }
  if (!Permissions.canViewPeriodicReports(user)) {
    return {
      ok: false as const,
      response: {
        success: false,
        error: "Anda tidak memiliki izin mengakses laporan periodik.",
        code: "FORBIDDEN",
      },
    };
  }
  return { ok: true as const, user };
}

/**
 * Mengambil daftar arsip laporan bulanan (read-only semua role),
 * sekaligus menjalankan catch-up otomatis untuk bulan yang sudah tutup (>= akhir bulan 23:59 WIB).
 */
export async function listMonthlyReportsAction(input?: {
  creatorName?: string;
  managementRep?: string;
}): Promise<
  PicReportActionResult<{ reports: MonthlyArchiveListItem[]; catchUpCreated: string[] }>
> {
  const guard = await requirePeriodicViewer();
  if (!guard.ok) return guard.response;

  const isAdmin = guard.user.role === Role.ADMIN;
  const customCreator = isAdmin ? input?.creatorName?.trim() : undefined;
  const customMr = isAdmin ? input?.managementRep?.trim() : undefined;

  try {
    const catchUp = await ensureMonthlyReportsCatchUp({
      now: new Date(),
      actorId: isAdmin && (customCreator || customMr) ? guard.user.id : null,
      creatorName: customCreator,
      managementRep: customMr,
    });

    const rows = await prisma.monthlyReport.findMany({
      orderBy: { period: "desc" },
    });

    const reports: MonthlyArchiveListItem[] = await Promise.all(
      rows.map(async (r) => {
        const count =
          r.status === MonthlyReportStatus.SUCCESS
            ? await readMonthlyArchiveComplaintCount(r.period)
            : null;
        return {
          id: r.id,
          period: r.period,
          periodLabel: formatPeriodLabel(r.period),
          status: r.status,
          sha256: r.sha256 ?? null,
          generatedAtIso: r.generatedAt ? r.generatedAt.toISOString() : null,
          generatedAtLabel: formatPicDateTimeWib(r.generatedAt),
          generatedBySystem: r.generatedById === null,
          error: r.error ?? null,
          complaintCount: count,
        };
      })
    );

    return {
      success: true,
      data: {
        reports,
        catchUpCreated: catchUp.created,
      },
    };
  } catch (error) {
    console.error("Gagal memuat arsip laporan bulanan:", error);
    return {
      success: false,
      error: "Terjadi kesalahan saat memuat arsip laporan bulanan.",
      code: "INTERNAL_ERROR",
    };
  }
}

/**
 * Membaca data arsip bulanan yang sudah SUCCESS (read-only semua role) untuk pratinjau/cetak/PDF.
 */
export async function getMonthlyReportPreviewAction(
  period: string
): Promise<PicReportActionResult<MonthlyArchivePreviewData>> {
  const guard = await requirePeriodicViewer();
  if (!guard.ok) return guard.response;

  if (!isValidPeriodKey(period)) {
    return {
      success: false,
      error: "Format periode laporan tidak valid (gunakan YYYY-MM).",
      code: "VALIDATION_ERROR",
    };
  }

  try {
    const record = await prisma.monthlyReport.findUnique({
      where: { period },
    });
    if (!record || record.status !== MonthlyReportStatus.SUCCESS) {
      return {
        success: false,
        error: "Arsip laporan bulanan tidak ditemukan atau belum selesai dibuat.",
        code: "NOT_FOUND",
      };
    }

    const snapshot = await readMonthlyArchiveSnapshot(period);
    const complaints = snapshot?.complaints ?? [];

    return {
      success: true,
      data: {
        period,
        periodLabel: formatPeriodLabel(period),
        generatedAtLabel: formatPicDateTimeWib(record.generatedAt ?? snapshot?.generatedAt),
        creatorName: snapshot?.creatorName?.trim() || "Sistem SIDOKPP (Otomatis)",
        managementRep: snapshot?.managementRep?.trim() || "Ir. Bambang Triyono (MR)",
        complaints,
      },
    };
  } catch (error) {
    console.error("Gagal membuka arsip laporan bulanan:", error);
    return {
      success: false,
      error: "Terjadi kesalahan saat membuka arsip laporan bulanan.",
      code: "INTERNAL_ERROR",
    };
  }
}

/**
 * Membuat laporan harian atau mingguan secara manual tanpa menulis arsip ke database.
 */
export async function getManualPeriodReportAction(input: {
  mode: string;
  dateKey: string;
}): Promise<PicReportActionResult<ManualPeriodReportData>> {
  const guard = await requirePeriodicViewer();
  if (!guard.ok) return guard.response;

  const mode = input?.mode;
  const dateKey = input?.dateKey;

  if (mode !== "daily" && mode !== "weekly") {
    return {
      success: false,
      error: "Jenis laporan manual harus harian atau mingguan.",
      code: "VALIDATION_ERROR",
    };
  }

  if (!isValidDateKey(dateKey)) {
    return {
      success: false,
      error: "Format tanggal laporan harus YYYY-MM-DD.",
      code: "VALIDATION_ERROR",
    };
  }

  try {
    const range = mode === "daily" ? getDailyReportRange(dateKey) : getWeeklyReportRange(dateKey);
    const complaints = await queryComplaintsInRange(range.start, range.end);

    return {
      success: true,
      data: {
        mode,
        dateKey,
        periodLabel: range.label,
        rangeLabel: range.rangeLabel,
        generatedAtLabel: formatPicDateTimeWib(new Date()),
        complaints,
      },
    };
  } catch (error) {
    console.error("Gagal memuat laporan manual:", error);
    return {
      success: false,
      error: "Terjadi kesalahan saat membuat laporan manual.",
      code: "INTERNAL_ERROR",
    };
  }
}
