import React from "react";
import { ComplaintStatus, VerificationResult } from "@/types/database";

interface StatusBadgeProps {
  status: ComplaintStatus | string;
  verifications?: Array<{
    result: VerificationResult | string;
  }>;
  reopenRequests?: Array<{
    status: string;
  }>;
  className?: string;
}

const BADGE_BASE =
  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap";

const SUB_BADGE_BASE =
  "inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border whitespace-nowrap";

const STATUS_STYLE_MAP: Record<
  string,
  { label: string; badgeClass: string; dotClass: string; title: string }
> = {
  [ComplaintStatus.BELUM_DITANGANI]: {
    label: "Belum Ditangani",
    badgeClass: "bg-status-new-bg text-status-new-text border-status-new-border",
    dotClass: "bg-status-new-dot",
    title: "Keluhan baru dicatat, belum ada tindakan perbaikan",
  },
  [ComplaintStatus.DALAM_PENANGANAN]: {
    label: "Dalam Penanganan",
    badgeClass: "bg-status-progress-bg text-status-progress-text border-status-progress-border",
    dotClass: "bg-status-progress-dot",
    title: "Sedang ditindaklanjuti oleh petugas PIC",
  },
  [ComplaintStatus.MENUNGGU_VERIFIKASI]: {
    label: "Menunggu Verifikasi",
    badgeClass: "bg-status-verify-bg text-status-verify-text border-status-verify-border",
    dotClass: "bg-status-verify-dot",
    title: "Tindakan PIC telah diajukan, menunggu tinjauan verifikator",
  },
  [ComplaintStatus.TERVERIFIKASI]: {
    label: "Terverifikasi",
    badgeClass: "bg-status-verified-bg text-status-verified-text border-status-verified-border",
    dotClass: "bg-status-verified-dot",
    title: "Telah diverifikasi dan disetujui resmi oleh verifikator",
  },
};

export interface SlaBadgeProps {
  status: "ON_TIME" | "OVERDUE" | "NO_SLA" | string;
  label: string;
  className?: string;
}

/** Badge status SLA khusus tampilan layar (tidak digunakan pada dokumen cetak/PDF resmi). */
export function SlaBadge({ status, label, className = "" }: SlaBadgeProps) {
  const toneClass =
    status === "OVERDUE"
      ? "bg-status-overdue-bg text-status-overdue-text border-status-overdue-border"
      : status === "ON_TIME"
      ? "bg-status-verified-bg text-status-verified-text border-status-verified-border"
      : "bg-slate-100 text-kai-muted border-slate-200";

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border whitespace-nowrap ${toneClass} ${className}`}
    >
      {status === "OVERDUE" && (
        <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      )}
      <span>{label}</span>
    </span>
  );
}

export default function StatusBadge({
  status,
  verifications,
  reopenRequests,
  className = "",
}: StatusBadgeProps) {
  const lastVerif = verifications && verifications.length > 0 ? verifications[0] : null;
  const isRejectedBefore = lastVerif?.result === VerificationResult.REJECTED;
  const hasPendingReopen = reopenRequests && reopenRequests.some((r) => r.status === "PENDING");
  const config = STATUS_STYLE_MAP[status];

  if (!config) {
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-kai-muted border border-slate-200 ${className}`}
      >
        {status}
      </span>
    );
  }

  return (
    <div className={`inline-flex flex-col items-start gap-1 ${className}`}>
      <span className={`${BADGE_BASE} ${config.badgeClass}`} title={config.title}>
        {status === ComplaintStatus.TERVERIFIKASI ? (
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
          </svg>
        ) : (
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${config.dotClass}`} aria-hidden="true" />
        )}
        <span>{config.label}</span>
      </span>

      {status === ComplaintStatus.DALAM_PENANGANAN && isRejectedBefore && (
        <span
          className={`${SUB_BADGE_BASE} bg-status-overdue-bg text-status-overdue-text border-status-overdue-border`}
          title="Perbaikan sebelumnya ditolak oleh verifikator dan membutuhkan revisi"
        >
          <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
          <span>Revisi PIC</span>
        </span>
      )}

      {status === ComplaintStatus.TERVERIFIKASI && hasPendingReopen && (
        <span
          className={`${SUB_BADGE_BASE} bg-status-new-bg text-status-new-text border-status-new-border`}
          title="Permohonan pembukaan kembali keluhan sedang menunggu persetujuan Admin"
        >
          <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          <span>Menunggu Buka Ulang</span>
        </span>
      )}
    </div>
  );
}
