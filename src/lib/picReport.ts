import { ComplaintStatus, VerificationResult } from "@/types/database";
import {
  ComplaintSlaSummary,
  SlaComplianceStatus,
  evaluateComplaintSla,
} from "@/lib/slaStatus";

export type PicReportStatusFilter = "ALL" | ComplaintStatus;

export const PIC_REPORT_STATUS_OPTIONS: ReadonlyArray<{
  value: PicReportStatusFilter;
  label: string;
}> = [
  { value: "ALL", label: "Semua Status" },
  { value: ComplaintStatus.BELUM_DITANGANI, label: "Belum Ditangani" },
  { value: ComplaintStatus.DALAM_PENANGANAN, label: "Dalam Penanganan" },
  { value: ComplaintStatus.MENUNGGU_VERIFIKASI, label: "Menunggu Verifikasi" },
  { value: ComplaintStatus.TERVERIFIKASI, label: "Terverifikasi" },
];

const STATUS_LABEL_MAP: Record<string, string> = {
  ALL: "Semua Status",
  [ComplaintStatus.BELUM_DITANGANI]: "Belum Ditangani",
  [ComplaintStatus.DALAM_PENANGANAN]: "Dalam Penanganan",
  [ComplaintStatus.MENUNGGU_VERIFIKASI]: "Menunggu Verifikasi",
  [ComplaintStatus.TERVERIFIKASI]: "Terverifikasi",
};

export function isPicReportStatusFilter(value: unknown): value is PicReportStatusFilter {
  if (typeof value !== "string") return false;
  return PIC_REPORT_STATUS_OPTIONS.some((opt) => opt.value === value);
}

export function getPicReportStatusLabel(status: string): string {
  return STATUS_LABEL_MAP[status] ?? status;
}

export interface PicReportComplaintSource {
  id: string;
  complaintNumber: string;
  date: Date | string;
  customerName: string;
  customerContact?: string | null;
  daopOrStation?: string | null;
  source: string;
  description: string;
  status: ComplaintStatus | string;
  picId: string | null;
  correctiveAction?: string | null;
  preventiveAction?: string | null;
  notes?: string | null;
  submittedAt?: Date | string | null;
  completedAt?: Date | string | null;
  slaHours?: number | null;
  slaStartAt?: Date | string | null;
  slaDeadlineInitial?: Date | string | null;
  slaDeadline?: Date | string | null;
  complaintCategory?: { name: string } | null;
  slaExtensions?: Array<{
    extraWorkingDays: number;
    rejectedAt: Date | string;
    newDeadline: Date | string;
  }>;
  verifications?: Array<{
    result: VerificationResult | string;
    verifiedAt?: Date | string;
  }>;
}

export interface PicReportRow {
  id: string;
  complaintNumber: string;
  dateIso: string;
  dateLabel: string;
  customerName: string;
  customerContact: string | null;
  daopOrStation: string | null;
  source: string;
  categoryName: string;
  description: string;
  correctiveAction: string | null;
  preventiveAction: string | null;
  notes: string | null;
  status: string;
  statusLabel: string;
  slaTargetLabel: string;
  slaDeadlineLabel: string;
  isExtended: boolean;
  slaStatus: SlaComplianceStatus;
  slaStatusLabel: string;
  lateWorkingDays: number;
  lateDurationLabel: string;
  isOverdue: boolean;
  rejectionCount: number;
}

export interface PicReportOverallCounts {
  all: number;
  belumDitangani: number;
  dalamPenanganan: number;
  menungguVerifikasi: number;
  terverifikasi: number;
}

export interface PicReportSummary {
  total: number;
  onTimeCount: number;
  overdueCount: number;
  noSlaCount: number;
  overallCounts: PicReportOverallCounts;
}

export interface PicStatusReportData {
  pic: {
    id: string;
    name: string;
    nipp: string;
  };
  statusFilter: PicReportStatusFilter;
  statusFilterLabel: string;
  generatedAtIso: string;
  generatedAtLabel: string;
  summary: PicReportSummary;
  rows: PicReportRow[];
}

function toValidDate(val: Date | string | null | undefined): Date | null {
  if (!val) return null;
  const d = val instanceof Date ? new Date(val.getTime()) : new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatPicDateShortWib(val: Date | string | null | undefined): string {
  const d = toValidDate(val);
  if (!d) return "-";
  return d.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatPicDateTimeWib(val: Date | string | null | undefined): string {
  const d = toValidDate(val);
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

export function formatLateDurationLabel(sla: ComplaintSlaSummary): string {
  if (sla.status === "OVERDUE") {
    return sla.lateWorkingDays > 0
      ? `Terlambat +${sla.lateWorkingDays} hari kerja`
      : "Terlambat (< 1 hari kerja)";
  }
  if (sla.status === "ON_TIME") return "Tepat Waktu";
  return "Belum Dihitung";
}

export function buildPicStatusReport(params: {
  pic: { id: string; name: string; nipp: string };
  complaints: readonly PicReportComplaintSource[];
  statusFilter?: PicReportStatusFilter;
  holidays?: readonly string[];
  now?: Date;
}): PicStatusReportData {
  const now = params.now ?? new Date();
  const statusFilter: PicReportStatusFilter = params.statusFilter ?? "ALL";

  // Pertahanan lapis kedua: pastikan hanya keluhan milik PIC bersangkutan yang diproses.
  const ownComplaints = params.complaints.filter((c) => c.picId === params.pic.id);

  const overallCounts: PicReportOverallCounts = {
    all: ownComplaints.length,
    belumDitangani: 0,
    dalamPenanganan: 0,
    menungguVerifikasi: 0,
    terverifikasi: 0,
  };

  for (const c of ownComplaints) {
    if (c.status === ComplaintStatus.BELUM_DITANGANI) overallCounts.belumDitangani += 1;
    else if (c.status === ComplaintStatus.DALAM_PENANGANAN) overallCounts.dalamPenanganan += 1;
    else if (c.status === ComplaintStatus.MENUNGGU_VERIFIKASI) overallCounts.menungguVerifikasi += 1;
    else if (c.status === ComplaintStatus.TERVERIFIKASI) overallCounts.terverifikasi += 1;
  }

  const filtered =
    statusFilter === "ALL"
      ? ownComplaints
      : ownComplaints.filter((c) => c.status === statusFilter);

  let onTimeCount = 0;
  let overdueCount = 0;
  let noSlaCount = 0;

  const rows: PicReportRow[] = filtered.map((c) => {
    const sla = evaluateComplaintSla(c, { now, holidays: params.holidays });
    if (sla.status === "OVERDUE") overdueCount += 1;
    else if (sla.status === "ON_TIME") onTimeCount += 1;
    else noSlaCount += 1;

    const dateObj = toValidDate(c.date);

    return {
      id: c.id,
      complaintNumber: c.complaintNumber,
      dateIso: dateObj ? dateObj.toISOString() : "",
      dateLabel: formatPicDateShortWib(c.date),
      customerName: c.customerName,
      customerContact: c.customerContact ?? null,
      daopOrStation: c.daopOrStation ?? null,
      source: c.source,
      categoryName: c.complaintCategory?.name || "-",
      description: c.description,
      correctiveAction: c.correctiveAction ?? null,
      preventiveAction: c.preventiveAction ?? null,
      notes: c.notes ?? null,
      status: String(c.status),
      statusLabel: getPicReportStatusLabel(String(c.status)),
      slaTargetLabel: sla.targetLabel,
      slaDeadlineLabel: sla.effectiveDeadlineLabel,
      isExtended: sla.isExtended,
      slaStatus: sla.status,
      slaStatusLabel: sla.statusLabel,
      lateWorkingDays: sla.lateWorkingDays,
      lateDurationLabel: formatLateDurationLabel(sla),
      isOverdue: sla.status === "OVERDUE",
      rejectionCount: sla.rejectionCount,
    };
  });

  return {
    pic: {
      id: params.pic.id,
      name: params.pic.name,
      nipp: params.pic.nipp,
    },
    statusFilter,
    statusFilterLabel: getPicReportStatusLabel(statusFilter),
    generatedAtIso: now.toISOString(),
    generatedAtLabel: formatPicDateTimeWib(now),
    summary: {
      total: rows.length,
      onTimeCount,
      overdueCount,
      noSlaCount,
      overallCounts,
    },
    rows,
  };
}
