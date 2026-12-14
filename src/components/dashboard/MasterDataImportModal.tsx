"use client";

import React, { useEffect, useMemo, useState } from "react";
import { importMasterData } from "@/app/actions/masterData";
import { MasterDataLists } from "@/lib/masterDataRules";
import { HolidayItem } from "@/lib/holidayRules";
import {
  MASTER_IMPORT_LABELS,
  MASTER_IMPORT_MAX_FILE_BYTES,
  MasterImportParseResult,
  MasterImportPreviewRow,
  MasterImportSheetKind,
} from "@/lib/importMasterExcel";

interface MasterDataImportModalProps {
  masterData: MasterDataLists;
  holidays: HolidayItem[];
  fallbackKind: MasterImportSheetKind;
  onClose: () => void;
  onImported: (message: string) => void;
}

type PreviewFilter = "ALL" | "ISSUES" | MasterImportSheetKind;

function kindBadgeClass(kind: MasterImportSheetKind): string {
  switch (kind) {
    case "area":
      return "bg-sky-50 text-sky-800 border-sky-200";
    case "category":
      return "bg-indigo-50 text-indigo-800 border-indigo-200";
    case "source":
      return "bg-teal-50 text-teal-800 border-teal-200";
    case "holiday":
      return "bg-purple-50 text-purple-800 border-purple-200";
  }
}

export default function MasterDataImportModal({
  masterData,
  holidays,
  fallbackKind,
  onClose,
  onImported,
}: MasterDataImportModalProps) {
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Extract<MasterImportParseResult, { ok: true }> | null>(
    null
  );
  const [filter, setFilter] = useState<PreviewFilter>("ALL");

  const validRows = useMemo(
    () => (preview ? preview.rows.filter((r) => r.valid) : []),
    [preview]
  );

  const visibleRows: MasterImportPreviewRow[] = useMemo(() => {
    if (!preview) return [];
    if (filter === "ALL") return preview.rows;
    if (filter === "ISSUES") return preview.rows.filter((r) => !r.valid || Boolean(r.warning));
    return preview.rows.filter((r) => r.kind === filter);
  }, [preview, filter]);

  const handleDownloadTemplate = async () => {
    if (downloadingTemplate) return;
    setDownloadingTemplate(true);
    setError("");
    try {
      const { downloadMasterDataImportTemplate } = await import("@/lib/exportAdminExcel");
      await downloadMasterDataImportTemplate();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal mengunduh template Master Data.");
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setError("");
    setPreview(null);
    setFilter("ALL");

    if (!file) {
      setFileName("");
      return;
    }

    setFileName(file.name);

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setError("Format file harus .xlsx (Microsoft Excel).");
      return;
    }

    if (file.size > MASTER_IMPORT_MAX_FILE_BYTES) {
      setError("Ukuran file maksimal 2 MB.");
      return;
    }

    setParsing(true);
    try {
      const buffer = await file.arrayBuffer();
      const { parseMasterDataImportWorkbook } = await import("@/lib/importMasterExcel");
      const result = await parseMasterDataImportWorkbook(buffer, {
        existingMasterData: masterData,
        existingHolidays: holidays,
        fallbackKind,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPreview(result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal membaca file Excel.");
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview || validRows.length === 0 || importing) return;
    setImporting(true);
    setError("");
    try {
      const res = await importMasterData(
        validRows.map((row) => ({
          kind: row.kind,
          rowNumber: row.rowNumber,
          name: row.name,
          ...(row.kind === "category"
            ? { slaDays: row.slaDays, description: row.description ?? null }
            : {}),
          ...(row.kind === "holiday" ? { date: row.date } : {}),
        }))
      );

      if (!res) {
        setError(
          "Server tidak mengembalikan respons. Coba muat ulang halaman atau restart npm run dev."
        );
        return;
      }

      if (!res.success) {
        setError(res.error || "Gagal mengimpor Master Data.");
        return;
      }

      onImported(
        res.message ||
          `Berhasil mengimpor ${res.data?.importedCount ?? validRows.length} data master.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem saat impor.");
    } finally {
      setImporting(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !importing) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [importing, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="master-import-title"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-modal border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 id="master-import-title" className="text-base font-bold text-kai-ink">
              Impor Master Data dari Excel (.xlsx)
            </h2>
            <p className="text-xs text-kai-muted mt-0.5">
              Unggah file Excel untuk pratinjau dan validasi per baris sebelum disimpan ke database.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label="Tutup jendela impor master data"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-kai-muted hover:text-kai-ink hover:bg-slate-100 rounded-lg cursor-pointer disabled:opacity-40 transition"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          <div className="p-3.5 bg-kai-navy-soft border border-blue-200 text-kai-navy text-xs rounded-xl leading-relaxed space-y-1">
            <p>
              <strong className="font-semibold">Sheet yang didukung:</strong>{" "}
              <span className="font-mono">Wilayah Operasional</span>,{" "}
              <span className="font-mono">Kategori Keluhan</span> (wajib Target SLA 1-30 hari
              kerja), <span className="font-mono">Sumber Keluhan</span>, dan{" "}
              <span className="font-mono">Hari Libur</span> (tanggal <span className="font-mono">YYYY-MM-DD</span>).
            </p>
            <p>
              Anda dapat mengunggah workbook multi-sheet (seperti template atau hasil Ekspor Excel)
              maupun satu sheet saja. Data yang sudah terdaftar tidak ditimpa dan otomatis ditandai
              sebagai duplikat untuk dilewati.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-dashed border-kai-border bg-kai-surface">
            <div className="space-y-1">
              <label htmlFor="master-import-file" className="block text-xs font-semibold text-kai-ink">
                Pilih File Excel (.xlsx)
              </label>
              <input
                id="master-import-file"
                type="file"
                accept=".xlsx"
                onChange={handleFileChange}
                disabled={parsing || importing}
                className="block text-xs text-kai-ink file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-kai-border file:text-xs file:font-semibold file:bg-white file:text-kai-ink hover:file:bg-slate-100 cursor-pointer"
              />
              {fileName && (
                <p className="text-[11px] text-kai-muted">
                  File dipilih: <span className="font-medium text-kai-ink">{fileName}</span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              disabled={downloadingTemplate || importing}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-kai-navy bg-kai-navy-soft hover:bg-blue-100 border border-blue-200 rounded-xl transition cursor-pointer self-start sm:self-center shrink-0 disabled:opacity-45"
            >
              <span>{downloadingTemplate ? "Menyiapkan..." : "Unduh Template (.xlsx)"}</span>
            </button>
          </div>

          {parsing && (
            <div className="p-4 text-center text-xs text-kai-muted bg-kai-surface rounded-xl border border-slate-200">
              Membaca dan memvalidasi sheet Master Data...
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 bg-status-overdue-bg border border-status-overdue-border text-status-overdue-text text-xs rounded-xl font-medium"
            >
              {error}
            </div>
          )}

          {preview && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-kai-ink font-semibold border border-slate-200">
                    Total: {preview.rows.length} baris
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-status-verified-bg text-status-verified-text border border-status-verified-border font-semibold">
                    Siap Impor: {preview.validCount}
                  </span>
                  {preview.invalidCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-status-overdue-bg text-status-overdue-text border border-status-overdue-border font-semibold">
                      Error (Dilewati): {preview.invalidCount}
                    </span>
                  )}
                  {preview.warningCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-status-new-bg text-status-new-text border border-status-new-border font-semibold">
                      Peringatan: {preview.warningCount}
                    </span>
                  )}
                </div>
              </div>

              {/* Filter jenis / bermasalah */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  aria-pressed={filter === "ALL"}
                  onClick={() => setFilter("ALL")}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer border ${
                    filter === "ALL"
                      ? "bg-kai-navy text-white border-kai-navy"
                      : "bg-white text-kai-muted border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  Semua ({preview.rows.length})
                </button>
                {(["area", "category", "source", "holiday"] as const).map((k) => {
                  const count = preview.countsByKind[k].total;
                  if (count === 0) return null;
                  return (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={filter === k}
                      onClick={() => setFilter(k)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer border ${
                        filter === k
                          ? "bg-kai-navy text-white border-kai-navy"
                          : "bg-white text-kai-muted border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {MASTER_IMPORT_LABELS[k]} ({count})
                    </button>
                  );
                })}
                {(preview.invalidCount > 0 || preview.warningCount > 0) && (
                  <button
                    type="button"
                    aria-pressed={filter === "ISSUES"}
                    onClick={() => setFilter("ISSUES")}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer border ${
                      filter === "ISSUES"
                        ? "bg-rose-700 text-white border-rose-700"
                        : "bg-status-overdue-bg text-status-overdue-text border-status-overdue-border hover:bg-rose-100"
                    }`}
                  >
                    Bermasalah ({preview.invalidCount + preview.warningCount})
                  </button>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-kai-surface text-kai-muted uppercase tracking-wider text-[11px] font-semibold sticky top-0 border-b border-slate-200">
                      <tr>
                        <th scope="col" className="px-3 py-2.5 w-36">Jenis</th>
                        <th scope="col" className="px-3 py-2.5 w-14 text-right">Baris</th>
                        <th scope="col" className="px-3 py-2.5">Data</th>
                        <th scope="col" className="px-3 py-2.5 w-28">Status</th>
                        <th scope="col" className="px-3 py-2.5">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {visibleRows.map((row) => (
                        <tr
                          key={`${row.kind}-${row.rowNumber}`}
                          className={row.valid ? "bg-white" : "bg-status-overdue-bg/40"}
                        >
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${kindBadgeClass(
                                row.kind
                              )}`}
                            >
                              {row.kindLabel}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-kai-muted font-mono text-right tabular-nums">{row.rowNumber}</td>
                          <td className="px-3 py-2 text-kai-ink">
                            {row.kind === "holiday" ? (
                              <div>
                                <span className="font-mono font-semibold text-kai-ink">
                                  {row.date || "-"}
                                </span>
                                <span className="mx-1.5 text-kai-subtle">&bull;</span>
                                <span>{row.name || "-"}</span>
                              </div>
                            ) : row.kind === "category" ? (
                              <div>
                                <span className="font-semibold">{row.name || "-"}</span>
                                <span className="ml-2 text-[11px] text-kai-muted">
                                  (SLA:{" "}
                                  {row.slaDays !== undefined
                                    ? `${row.slaDays} hari kerja`
                                    : row.slaRaw || "-"}
                                  )
                                </span>
                                {row.description && (
                                  <p className="text-[11px] text-kai-muted mt-0.5">
                                    {row.description}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="font-semibold">{row.name || "-"}</span>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {!row.valid ? (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-status-overdue-bg text-status-overdue-text border border-status-overdue-border">
                                Error
                              </span>
                            ) : row.warning ? (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-status-new-bg text-status-new-text border border-status-new-border">
                                Peringatan
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-status-verified-bg text-status-verified-text border border-status-verified-border">
                                Valid
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-xs leading-snug">
                            {row.error ? (
                              <span className="text-status-overdue-text font-medium">{row.error}</span>
                            ) : row.warning ? (
                              <span className="text-status-new-text">{row.warning}</span>
                            ) : (
                              <span className="text-kai-subtle">Siap diimpor</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-kai-surface rounded-b-2xl">
          <span className="text-xs text-kai-muted">
            {preview && preview.invalidCount > 0 && preview.validCount > 0
              ? `Hanya ${preview.validCount} baris valid yang akan diimpor; baris error dilewati.`
              : "Maksimal 500 baris data per sekali impor."}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={importing}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold text-kai-muted hover:text-kai-ink hover:bg-slate-200 rounded-xl transition cursor-pointer disabled:opacity-45"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={importing || parsing || validRows.length === 0}
              className="min-h-[40px] px-5 py-2 text-xs font-semibold text-white bg-kai-navy hover:bg-kai-navy-hover rounded-xl transition shadow-card disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {importing
                ? "Mengimpor..."
                : `Impor ${validRows.length > 0 ? validRows.length : ""} Data`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
