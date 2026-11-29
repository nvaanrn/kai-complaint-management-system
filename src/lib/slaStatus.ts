import { ComplaintStatus, VerificationResult } from "@/types/database";
import { formatSlaTarget } from "@/lib/masterDataRules";
import { workingDaysBetween } from "@/lib/workingTime";

export type SlaComplianceStatus = "ON_TIME" | "OVERDUE" | "NO_SLA";

export interface ComplaintSlaInput {
  slaHours?: number | null;
  slaStartAt?: Date | string | null;
  slaDeadlineInitial?: Date | string | null;
  slaDeadline?: Date | string | null;
  status: ComplaintStatus | string;
  completedAt?: Date | string | null;
  submittedAt?: Date | string | null;
  verifications?: Array<{
    result: VerificationResult | string;
    verifiedAt?: Date | string;
  }>;
  slaExtensions?: Array<{
    extraWorkingDays: number;
    rejectedAt: Date | string;
    newDeadline: Date | string;
  }>;
  rejectionCount?: number;
}

export interface ComplaintSlaSummary {
  hasSla: boolean;
  targetLabel: string;
  initialDeadline: Date | null;
  effectiveDeadline: Date | null;
  initialDeadlineLabel: string;
  effectiveDeadlineLabel: string;
  isExtended: boolean;
  status: SlaComplianceStatus;
  statusLabel: string;
  shortStatusLabel: string;
  lateWorkingDays: number;
  rejectionCount: number;
}

function parseValidDate(val: Date | string | null | undefined): Date | null {
  if (!val) return null;
  const d = val instanceof Date ? new Date(val.getTime()) : new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Format waktu SLA dalam WIB (Asia/Jakarta), contoh: "25 Nov 2026, 14.05 WIB". */
export function formatSlaDateWib(val: Date | string | null | undefined): string {
  const d = parseValidDate(val);
  if (!d) return "-";
  const formatted = d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${formatted} WIB`;
}

/**
 * Menghitung ringkasan SLA untuk tampilan tabel, detail, PDF, dan Excel.
 *
 * Aturan status:
 * - Keluhan TERVERIFIKASI dinilai terhadap waktu selesai (completedAt, cadangan verifiedAt / submittedAt).
 * - Keluhan aktif dinilai terhadap waktu sekarang (now).
 * - Jika waktu acuan <= tenggat efektif: "Tepat Waktu"; jika lewat: "Melewati Batas (+N hari kerja)".
 */
export function evaluateComplaintSla(
  complaint: ComplaintSlaInput,
  options?: { now?: Date; holidays?: readonly string[] }
): ComplaintSlaSummary {
  const now = options?.now ?? new Date();
  const holidays = options?.holidays;

  const targetLabel = formatSlaTarget(complaint.slaHours);
  const initialDeadline = parseValidDate(complaint.slaDeadlineInitial);
  const effectiveDeadline = parseValidDate(complaint.slaDeadline) ?? initialDeadline;

  const rejectedVerifs = (complaint.verifications ?? []).filter(
    (v) => v.result === VerificationResult.REJECTED
  ).length;
  const extensionCount = (complaint.slaExtensions ?? []).length;
  const rejectionCount =
    typeof complaint.rejectionCount === "number"
      ? complaint.rejectionCount
      : Math.max(rejectedVerifs, extensionCount);

  const isExtended = Boolean(
    initialDeadline &&
      effectiveDeadline &&
      effectiveDeadline.getTime() !== initialDeadline.getTime()
  );

  if (!effectiveDeadline) {
    return {
      hasSla: false,
      targetLabel,
      initialDeadline,
      effectiveDeadline: null,
      initialDeadlineLabel: formatSlaDateWib(initialDeadline),
      effectiveDeadlineLabel: "-",
      isExtended: false,
      status: "NO_SLA",
      statusLabel: "Belum Dihitung",
      shortStatusLabel: "-",
      lateWorkingDays: 0,
      rejectionCount,
    };
  }

  let referenceTime = now;
  if (complaint.status === ComplaintStatus.TERVERIFIKASI) {
    const approvedVerif = (complaint.verifications ?? []).find(
      (v) => v.result === VerificationResult.APPROVED
    );
    referenceTime =
      parseValidDate(complaint.completedAt) ??
      parseValidDate(approvedVerif?.verifiedAt) ??
      parseValidDate(complaint.submittedAt) ??
      now;
  }

  const isOverdue = referenceTime.getTime() > effectiveDeadline.getTime();
  const lateWorkingDays = isOverdue
    ? workingDaysBetween(effectiveDeadline, referenceTime, holidays)
    : 0;

  const status: SlaComplianceStatus = isOverdue ? "OVERDUE" : "ON_TIME";
  const shortStatusLabel = isOverdue ? "Melewati Batas" : "Tepat Waktu";
  const statusLabel =
    isOverdue && lateWorkingDays > 0
      ? `Melewati Batas (+${lateWorkingDays} hari kerja)`
      : shortStatusLabel;

  return {
    hasSla: true,
    targetLabel,
    initialDeadline,
    effectiveDeadline,
    initialDeadlineLabel: formatSlaDateWib(initialDeadline),
    effectiveDeadlineLabel: formatSlaDateWib(effectiveDeadline),
    isExtended,
    status,
    statusLabel,
    shortStatusLabel,
    lateWorkingDays,
    rejectionCount,
  };
}

/** Baris teks ringkas SLA untuk kolom Keterangan pada PDF, Print, dan Excel. */
export function formatSlaSummaryLines(summary: ComplaintSlaSummary): string[] {
  if (!summary.hasSla) {
    return [
      `Target SLA: ${summary.targetLabel}`,
      `Status SLA: ${summary.statusLabel}`,
      `Penolakan: ${summary.rejectionCount}x`,
    ];
  }
  return [
    `Target SLA: ${summary.targetLabel}`,
    `Tenggat Awal: ${summary.initialDeadlineLabel}`,
    `Tenggat Efektif: ${summary.effectiveDeadlineLabel}`,
    `Status SLA: ${summary.statusLabel}`,
    `Penolakan: ${summary.rejectionCount}x`,
  ];
}
