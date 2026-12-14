import React from "react";
import { ComplaintData, UserSummary, VerificationResult } from "@/types/database";

interface PicOverviewProps {
  complaints: ComplaintData[];
  currentUser: UserSummary;
  onFilterMyTasks: () => void;
  onFilterRevisions: () => void;
  onSelectStatusFilter: (status: string) => void;
  onOpenPicReport?: () => void;
  activeSpecialFilter?: "my_tasks" | "revisions" | null;
  statusFilter: string;
}

export default function PicOverview({
  complaints,
  currentUser,
  onFilterMyTasks,
  onFilterRevisions,
  onSelectStatusFilter,
  onOpenPicReport,
  activeSpecialFilter,
  statusFilter,
}: PicOverviewProps) {
  // Filter keluhan yang ditugaskan ke PIC saat ini
  const myComplaints = complaints.filter(
    (c) => c.pic && c.pic.id === currentUser.id
  );

  const myActiveTasks = myComplaints.filter(
    (c) => c.status === "BELUM_DITANGANI" || c.status === "DALAM_PENANGANAN"
  );

  // Keluhan yang ditolak verifikator (perlu revisi)
  const myRevisions = myComplaints.filter((c) => {
    if (c.status !== "DALAM_PENANGANAN") return false;
    const lastVerif = c.verifications && c.verifications.length > 0 ? c.verifications[0] : null;
    return lastVerif?.result === VerificationResult.REJECTED;
  });

  const myWaitingVerification = myComplaints.filter((c) => c.status === "MENUNGGU_VERIFIKASI");
  const myCompleted = myComplaints.filter((c) => c.status === "TERVERIFIKASI");

  return (
    <div className="space-y-6">
      {/* Alert Revisi Jika Ada Keluhan Ditolak */}
      {myRevisions.length > 0 && (
        <div
          role="region"
          aria-label="Peringatan revisi keluhan"
          className="p-4 sm:p-5 rounded-2xl bg-status-overdue-bg border border-status-overdue-border shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div
              aria-hidden="true"
              className="w-10 h-10 rounded-xl bg-status-overdue-text text-white flex items-center justify-center shrink-0"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-status-overdue-text">
                Ada {myRevisions.length} Keluhan Memerlukan Perbaikan / Revisi
              </h2>
              <p className="text-xs text-kai-ink mt-0.5 leading-relaxed">
                Verifikator menolak hasil tindakan sebelumnya. Tinjau catatan revisi dan perbarui bukti penanganan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onFilterRevisions}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold bg-status-overdue-text text-white rounded-xl hover:bg-rose-900 transition shrink-0 self-start sm:self-center cursor-pointer"
          >
            Lihat Revisi
          </button>
        </div>
      )}

      {/* KPI Cards PIC */}
      <section aria-label="Ringkasan tugas PIC" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Tugas Aktif Saya */}
        <button
          type="button"
          onClick={onFilterMyTasks}
          aria-pressed={activeSpecialFilter === "my_tasks"}
          className={`w-full text-left p-4 sm:p-5 rounded-2xl border bg-white shadow-card cursor-pointer transition hover:shadow-md ${
            activeSpecialFilter === "my_tasks"
              ? "ring-2 ring-kai-navy border-blue-300 bg-kai-navy-soft/40"
              : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-kai-muted">
              Tugas Aktif Saya
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-kai-navy shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-kai-navy tabular-nums">
              {myActiveTasks.length}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-md font-semibold bg-kai-navy-soft text-kai-navy border border-blue-200">
              Perlu Dikerjakan
            </span>
          </div>
        </button>

        {/* Perlu Revisi / Perbaikan */}
        <button
          type="button"
          onClick={onFilterRevisions}
          aria-pressed={activeSpecialFilter === "revisions"}
          className={`w-full text-left p-4 sm:p-5 rounded-2xl border bg-white shadow-card cursor-pointer transition hover:shadow-md ${
            activeSpecialFilter === "revisions"
              ? "ring-2 ring-rose-600 border-status-overdue-border bg-status-overdue-bg/40"
              : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-kai-muted">
              Perlu Revisi
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-status-overdue-dot shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-status-overdue-text tabular-nums">
              {myRevisions.length}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-md font-semibold bg-status-overdue-bg text-status-overdue-text border border-status-overdue-border">
              Ditolak Verifikator
            </span>
          </div>
        </button>

        {/* Menunggu Verifikasi */}
        <button
          type="button"
          onClick={() => onSelectStatusFilter("MENUNGGU_VERIFIKASI")}
          aria-pressed={statusFilter === "MENUNGGU_VERIFIKASI" && !activeSpecialFilter}
          className={`w-full text-left p-4 sm:p-5 rounded-2xl border bg-white shadow-card cursor-pointer transition hover:shadow-md ${
            statusFilter === "MENUNGGU_VERIFIKASI" && !activeSpecialFilter
              ? "ring-2 ring-purple-600 border-status-verify-border bg-status-verify-bg/30"
              : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-kai-muted">
              Menunggu Review
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-status-verify-dot shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-status-verify-text tabular-nums">
              {myWaitingVerification.length}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-md font-semibold bg-status-verify-bg text-status-verify-text border border-status-verify-border">
              Telah Diajukan
            </span>
          </div>
        </button>

        {/* Selesai Terverifikasi */}
        <button
          type="button"
          onClick={() => onSelectStatusFilter("TERVERIFIKASI")}
          aria-pressed={statusFilter === "TERVERIFIKASI" && !activeSpecialFilter}
          className={`w-full text-left p-4 sm:p-5 rounded-2xl border bg-white shadow-card cursor-pointer transition hover:shadow-md ${
            statusFilter === "TERVERIFIKASI" && !activeSpecialFilter
              ? "ring-2 ring-emerald-600 border-status-verified-border bg-status-verified-bg/30"
              : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-kai-muted">
              Selesai Valid
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-status-verified-dot shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-status-verified-text tabular-nums">
              {myCompleted.length}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-md font-semibold bg-status-verified-bg text-status-verified-text border border-status-verified-border">
              Disetujui
            </span>
          </div>
        </button>
      </section>

      {/* Panduan Alur Kerja PIC */}
      <div className="p-4 sm:p-5 rounded-2xl bg-kai-navy-soft border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-kai-ink">
        <div className="flex items-start sm:items-center gap-3">
          <div
            aria-hidden="true"
            className="w-9 h-9 rounded-xl bg-kai-navy text-white flex items-center justify-center shrink-0"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <div>
            <span className="font-bold text-kai-navy block">Prosedur Penanganan Lapangan PIC:</span>
            <span className="text-kai-muted text-xs leading-relaxed">
              1. Lakukan perbaikan teknis &bull; 2. Tuliskan tindakan korektif &amp; pencegahan &bull; 3. Unggah foto bukti fisik &bull; 4. Ajukan ke Verifikator.
            </span>
          </div>
        </div>
        {onOpenPicReport && (
          <button
            type="button"
            onClick={onOpenPicReport}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-kai-navy hover:bg-kai-navy-hover rounded-xl transition shadow-card cursor-pointer self-start sm:self-center shrink-0"
          >
            <span>Cetak Laporan per Status</span>
          </button>
        )}
      </div>
    </div>
  );
}
