"use client";

import React, { useEffect, useState } from "react";
import { ComplaintData } from "@/types/database";
import KaiDocumentView from "@/components/KaiDocumentView";

export interface PeriodicPreviewPayload {
  title: string;
  subtitle: string;
  complaints: ComplaintData[];
  documentDate: string;
  creatorName: string;
  managementRep: string;
  canEditSigners?: boolean;
  filenamePrefix: string;
  isArchived: boolean;
}

interface PeriodicReportPreviewModalProps {
  preview: PeriodicPreviewPayload;
  onClose: () => void;
  onNotify?: (message: string, type?: "success" | "error") => void;
}

export default function PeriodicReportPreviewModal({
  preview,
  onClose,
  onNotify,
}: PeriodicReportPreviewModalProps) {
  const [creatorName, setCreatorName] = useState(preview.creatorName);
  const [managementRep, setManagementRep] = useState(preview.managementRep);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  const effectiveCreator = creatorName.trim() || preview.creatorName;
  const effectiveMr = managementRep.trim() || preview.managementRep;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const [{ pdf }, { KaiDocumentPdf }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("@/components/pdf/KaiDocumentPdf"),
      ]);
      const logoUrl =
        typeof window !== "undefined" ? `${window.location.origin}/kai-logo.png` : undefined;

      const blob = await pdf(
        <KaiDocumentPdf
          complaints={preview.complaints}
          documentDate={preview.documentDate}
          creatorName={effectiveCreator}
          managementRep={effectiveMr}
          logoUrl={logoUrl}
        />
      ).toBlob();

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${preview.filenamePrefix}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify?.(`PDF ${preview.title} berhasil diunduh.`);
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : "Gagal mengunduh PDF laporan.", "error");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      const { exportComplaintsToExcel } = await import("@/lib/exportExcel");
      await exportComplaintsToExcel(preview.complaints, {
        documentDate: preview.documentDate,
        creatorName: effectiveCreator,
        managementRep: effectiveMr,
        pageInfo: "1 dari 1",
        filenamePrefix: preview.filenamePrefix,
      });
      onNotify?.(`Excel ${preview.title} berhasil diekspor.`);
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : "Gagal mengekspor Excel laporan.", "error");
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="periodic-preview-modal-title"
      className="kai-document-modal-overlay fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="kai-document-modal-card w-full max-w-6xl bg-slate-100 rounded-2xl shadow-modal border border-slate-300 flex flex-col max-h-[94vh] overflow-hidden">
        <div className="modal-action-bar print:hidden bg-white px-5 py-4 border-b border-slate-200 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="periodic-preview-modal-title" className="text-base font-bold text-kai-ink">
                  {preview.title}
                </h2>
                <span
                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                    preview.isArchived
                      ? "bg-status-verified-bg text-status-verified-text border-status-verified-border"
                      : "bg-kai-navy-soft text-kai-navy border-blue-200"
                  }`}
                >
                  {preview.isArchived ? "Arsip Bulanan (Read-Only)" : "Manual (Tanpa Arsip)"}
                </span>
              </div>
              <p className="text-xs text-kai-muted mt-0.5">{preview.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePrint}
                className="min-h-[38px] px-4 py-1.5 text-xs font-semibold text-white bg-kai-navy hover:bg-kai-navy-hover rounded-xl transition shadow-card cursor-pointer"
              >
                Cetak
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloadingPdf}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-kai-navy bg-kai-navy-soft hover:bg-blue-100 border border-blue-200 rounded-xl transition cursor-pointer disabled:opacity-45"
              >
                {downloadingPdf ? "Menyiapkan PDF..." : "Unduh PDF"}
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={exportingExcel}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-status-verified-text bg-status-verified-bg hover:bg-emerald-100 border border-status-verified-border rounded-xl transition cursor-pointer disabled:opacity-45"
              >
                {exportingExcel ? "Mengekspor..." : "Unduh Excel"}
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

          {preview.canEditSigners && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-kai-surface border border-slate-200">
              <div>
                <label
                  htmlFor="preview-creator-signer"
                  className="block text-xs font-semibold text-kai-ink mb-1"
                >
                  Nama Petugas Pengelola SIDOKPP (Admin)
                </label>
                <input
                  id="preview-creator-signer"
                  type="text"
                  value={creatorName}
                  onChange={(e) => setCreatorName(e.target.value)}
                  placeholder="Contoh: Administrator SIDOKPP"
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs border border-kai-border rounded-lg bg-white text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy"
                />
              </div>
              <div>
                <label
                  htmlFor="preview-mr-signer"
                  className="block text-xs font-semibold text-kai-ink mb-1"
                >
                  Nama Management Representative (MR)
                </label>
                <input
                  id="preview-mr-signer"
                  type="text"
                  value={managementRep}
                  onChange={(e) => setManagementRep(e.target.value)}
                  placeholder="Contoh: Ir. Bambang Triyono (MR)"
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs border border-kai-border rounded-lg bg-white text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy"
                />
              </div>
            </div>
          )}
        </div>

        <div className="kai-document-modal-body p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-200/70">
          <div className="kai-printable-container bg-white shadow-md border border-slate-300 rounded-lg overflow-hidden print:border-none print:shadow-none print:rounded-none">
            <KaiDocumentView
              complaints={preview.complaints}
              documentDate={preview.documentDate}
              creatorName={effectiveCreator}
              managementRep={effectiveMr}
              pageInfo="1 dari 1"
              isPublished={preview.isArchived}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
