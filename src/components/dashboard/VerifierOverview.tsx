import React from "react";
import { ComplaintData, VerificationResult } from "@/types/database";

interface VerifierOverviewProps {
  complaints: ComplaintData[];
  onSelectPendingVerification: () => void;
  onSelectApproved: () => void;
  statusFilter: string;
}

export default function VerifierOverview({
  complaints,
  onSelectPendingVerification,
  onSelectApproved,
  statusFilter,
}: VerifierOverviewProps) {
  const pendingComplaints = complaints.filter((c) => c.status === "MENUNGGU_VERIFIKASI");
  const inProgressComplaints = complaints.filter((c) => c.status === "DALAM_PENANGANAN");
  const approvedComplaints = complaints.filter((c) => c.status === "TERVERIFIKASI");

  // Total riwayat verifikasi yang pernah ditolak di seluruh keluhan
  const totalRejectedVerifications = complaints.reduce((acc, c) => {
    const countRejected = (c.verifications || []).filter(
      (v) => v.result === VerificationResult.REJECTED
    ).length;
    return acc + countRejected;
  }, 0);

  return (
    <div className="space-y-6">
      {/* KPI Cards Verifikator */}
      <section aria-label="Ringkasan verifikasi" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Antrean Menunggu Verifikasi */}
        <button
          type="button"
          onClick={onSelectPendingVerification}
          aria-pressed={statusFilter === "MENUNGGU_VERIFIKASI"}
          className={`w-full text-left p-4 sm:p-5 rounded-2xl border bg-white shadow-card cursor-pointer transition hover:shadow-md ${
            statusFilter === "MENUNGGU_VERIFIKASI"
              ? "ring-2 ring-purple-600 border-status-verify-border bg-status-verify-bg/30"
              : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-kai-muted">
              Antrean Verifikasi
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-status-verify-dot shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-status-verify-text tabular-nums">
              {pendingComplaints.length}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-md font-semibold bg-status-verify-bg text-status-verify-text border border-status-verify-border">
              Perlu Keputusan
            </span>
          </div>
        </button>

        {/* Proses Lapangan PIC */}
        <div className="p-4 sm:p-5 rounded-2xl border bg-white shadow-card border-slate-200">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-kai-muted">
              Proses Lapangan
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-status-progress-dot shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-status-progress-text tabular-nums">
              {inProgressComplaints.length}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-md font-semibold bg-status-progress-bg text-status-progress-text border border-status-progress-border">
              Tindakan PIC
            </span>
          </div>
        </div>

        {/* Terverifikasi Selesai */}
        <button
          type="button"
          onClick={onSelectApproved}
          aria-pressed={statusFilter === "TERVERIFIKASI"}
          className={`w-full text-left p-4 sm:p-5 rounded-2xl border bg-white shadow-card cursor-pointer transition hover:shadow-md ${
            statusFilter === "TERVERIFIKASI"
              ? "ring-2 ring-emerald-600 border-status-verified-border bg-status-verified-bg/30"
              : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-kai-muted">
              Telah Disetujui
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-status-verified-dot shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-status-verified-text tabular-nums">
              {approvedComplaints.length}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-md font-semibold bg-status-verified-bg text-status-verified-text border border-status-verified-border">
              Layanan Valid
            </span>
          </div>
        </button>

        {/* Riwayat Penolakan / Permintaan Revisi */}
        <div className="p-4 sm:p-5 rounded-2xl border bg-white shadow-card border-slate-200">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-kai-muted">
              Total Revisi Diminta
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-status-new-dot shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-status-new-text tabular-nums">
              {totalRejectedVerifications}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-md font-semibold bg-status-new-bg text-status-new-text border border-status-new-border">
              Riwayat Penolakan
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
