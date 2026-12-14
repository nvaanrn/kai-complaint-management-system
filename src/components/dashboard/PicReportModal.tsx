"use client";

import React, { useCallback, useEffect, useState } from "react";
import { getPicStatusReport } from "@/app/actions/reports";
import {
  PIC_REPORT_STATUS_OPTIONS,
  PicReportStatusFilter,
  PicStatusReportData,
} from "@/lib/picReport";
import { ComplaintStatus } from "@/types/database";
import PicReportView from "./PicReportView";

interface PicReportModalProps {
  onClose: () => void;
  onNotify?: (message: string, type?: "success" | "error") => void;
}

function getCountForStatus(
  report: PicStatusReportData | null,
  status: PicReportStatusFilter
): number | null {
  if (!report) return null;
  const c = report.summary.overallCounts;
  switch (status) {
    case "ALL":
      return c.all;
    case ComplaintStatus.BELUM_DITANGANI:
      return c.belumDitangani;
    case ComplaintStatus.DALAM_PENANGANAN:
      return c.dalamPenanganan;
    case ComplaintStatus.MENUNGGU_VERIFIKASI:
      return c.menungguVerifikasi;
    case ComplaintStatus.TERVERIFIKASI:
      return c.terverifikasi;
    default:
      return null;
  }
}

export default function PicReportModal({ onClose, onNotify }: PicReportModalProps) {
  const [statusFilter, setStatusFilter] = useState<PicReportStatusFilter>("ALL");
  const [report, setReport] = useState<PicStatusReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState("");

  const loadReport = useCallback(async (status: PicReportStatusFilter) => {
    setLoading(true);
    setError("");
    try {
      const res = await getPicStatusReport({ status });
      if (!res) {
        setError(
          "Server tidak mengembalikan respons. Muat ulang halaman atau restart npm run dev."
        );
        return;
      }
      if (!res.success || !res.data) {
        setError(res.error || "Gagal memuat laporan PIC.");
        return;
      }
      setReport(res.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat memuat laporan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport(statusFilter);
  }, [statusFilter, loadReport]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handlePrint = () => {
    if (!report) return;
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!report || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const [{ pdf }, { PicReportPdf }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("@/components/pdf/PicReportPdf"),
      ]);

      const logoUrl =
        typeof window !== "undefined" ? `${window.location.origin}/kai-logo.png` : undefined;

      const blob = await pdf(<PicReportPdf report={report} logoUrl={logoUrl} />).toBlob();
      const dateStamp = report.generatedAtIso.slice(0, 10).replace(/-/g, "");
      const fileName = `Laporan_PIC_${report.statusFilter}_${dateStamp}.pdf`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      onNotify?.(`PDF laporan PIC (${report.statusFilterLabel}) berhasil diunduh.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal mengunduh PDF laporan PIC.";
      setError(msg);
      onNotify?.(msg, "error");
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pic-report-modal-title"
      className="kai-document-modal-overlay fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="kai-document-modal-card w-full max-w-6xl bg-slate-100 rounded-2xl shadow-modal border border-slate-300 flex flex-col max-h-[94vh] overflow-hidden">
        {/* Action Bar (disembunyikan saat cetak) */}
        <div className="modal-action-bar print:hidden bg-white px-5 py-4 border-b border-slate-200 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 id="pic-report-modal-title" className="text-base font-bold text-kai-ink">
                Laporan Penanganan Keluhan PIC per Status
              </h2>
              <p className="text-xs text-kai-muted mt-0.5">
                Menampilkan seluruh keluhan yang ditugaskan khusus kepada akun Anda beserta status
                SLA dan lama keterlambatan (hari kerja).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void loadReport(statusFilter)}
                disabled={loading}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-kai-ink bg-slate-100 hover:bg-slate-200 border border-kai-border rounded-xl transition cursor-pointer disabled:opacity-45"
              >
                {loading ? "Memuat..." : "Muat Ulang"}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={loading || !report}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 text-xs font-semibold text-white bg-kai-navy hover:bg-kai-navy-hover rounded-xl transition shadow-card cursor-pointer disabled:opacity-45"
              >
                <span>Cetak Laporan</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={loading || !report || downloadingPdf}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-status-verified-text bg-status-verified-bg hover:bg-emerald-100 border border-status-verified-border rounded-xl transition cursor-pointer disabled:opacity-45"
              >
                <span>{downloadingPdf ? "Menyiapkan PDF..." : "Unduh PDF"}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-kai-muted hover:text-kai-ink hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>

          {/* Filter Status */}
          <div className="flex flex-wrap items-center gap-1.5">
            {PIC_REPORT_STATUS_OPTIONS.map((opt) => {
              const count = getCountForStatus(report, opt.value);
              const active = statusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(opt.value)}
                  disabled={loading}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border disabled:opacity-60 ${
                    active
                      ? "bg-kai-navy text-white border-kai-navy shadow-card"
                      : "bg-white text-kai-muted border-slate-200 hover:bg-slate-100 hover:text-kai-ink"
                  }`}
                >
                  {opt.label}
                  {count !== null ? ` (${count})` : ""}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body Pratinjau & Kontainer Cetak */}
        <div className="kai-document-modal-body p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-200/70">
          {error && (
            <div
              role="alert"
              className="print:hidden mb-4 p-3.5 bg-status-overdue-bg border border-status-overdue-border text-status-overdue-text text-xs rounded-xl font-medium"
            >
              {error}
            </div>
          )}

          {loading && !report ? (
            <div className="print:hidden bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-kai-muted">
              Mengambil data laporan milik Anda dari server...
            </div>
          ) : report ? (
            <div className="kai-printable-container bg-white shadow-md border border-slate-300 rounded-lg overflow-hidden print:border-none print:shadow-none print:rounded-none">
              <PicReportView report={report} />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
