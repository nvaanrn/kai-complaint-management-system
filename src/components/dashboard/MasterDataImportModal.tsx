"use client";

import React, { useMemo, useState } from "react";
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Impor Master Data dari Excel"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Impor Master Data dari Excel (.xlsx)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Unggah file Excel untuk pratinjau dan validasi per baris sebelum disimpan ke database.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            className="px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          <div className="p-3.5 bg-sky-50 border border-sky-200 text-sky-900 text-[11px] rounded-xl leading-relaxed space-y-1">
            <p>
              <b>Sheet yang didukung:</b> <span className="font-mono">Wilayah Operasional</span>,{" "}
              <span className="font-mono">Kategori Keluhan</span> (wajib Target SLA 1–30 hari
              kerja), <span className="font-mono">Sumber Keluhan</span>, dan{" "}
              <span className="font-mono">Hari Libur</span> (tanggal <span className="font-mono">YYYY-MM-DD</span>).
            </p>
            <p>
              Anda dapat mengunggah workbook multi-sheet (seperti template atau hasil Ekspor Excel)
              maupun satu sheet saja. Data yang sudah terdaftar tidak ditimpa dan otomatis ditandai
              sebagai duplikat untuk dilewati.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Pilih File Excel (.xlsx)
              </label>
              <input
                type="file"
                accept=".xlsx"
                onChange={handleFileChange}
                disabled={parsing || importing}
                className="block text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-white file:text-slate-700 hover:file:bg-slate-100 cursor-pointer"
              />
              {fileName && (
                <p className="text-[11px] text-slate-500">
                  File dipilih: <span className="font-medium text-slate-700">{fileName}</span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              disabled={downloadingTemplate || importing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition cursor-pointer self-start sm:self-center shrink-0 disabled:opacity-40"
            >
              <span>{downloadingTemplate ? "Menyiapkan..." : "Unduh Template (.xlsx)"}</span>
            </button>
          </div>

          {parsing && (
            <div className="p-4 text-center text-xs text-slate-600 bg-slate-50 rounded-xl border border-slate-200">
              Membaca dan memvalidasi sheet Master Data...
            </div>
          )}

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl font-medium">
              {error}
            </div>
          )}

          {preview && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-semibold">
                    Total: {preview.rows.length} baris
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                    Siap Impor: {preview.validCount}
                  </span>
                  {preview.invalidCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 font-semibold">
                      Error (Dilewati): {preview.invalidCount}
                    </span>
                  )}
                  {preview.warningCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                      Peringatan: {preview.warningCount}
                    </span>
                  )}
                </div>
              </div>

              {/* Filter jenis / bermasalah */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilter("ALL")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    filter === "ALL"
                      ? "bg-blue-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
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
                      onClick={() => setFilter(k)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        filter === k
                          ? "bg-blue-900 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {MASTER_IMPORT_LABELS[k]} ({count})
                    </button>
                  );
                })}
                {(preview.invalidCount > 0 || preview.warningCount > 0) && (
                  <button
                    type="button"
                    onClick={() => setFilter("ISSUES")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      filter === "ISSUES"
                        ? "bg-rose-700 text-white"
                        : "bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100"
                    }`}
                  >
                    Bermasalah ({preview.invalidCount + preview.warningCount})
                  </button>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[10px] sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2.5 w-36">Jenis</th>
                        <th className="px-3 py-2.5 w-14">Baris</th>
                        <th className="px-3 py-2.5">Data</th>
                        <th className="px-3 py-2.5 w-28">Status</th>
                        <th className="px-3 py-2.5">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleRows.map((row) => (
                        <tr
                          key={`${row.kind}-${row.rowNumber}`}
                          className={row.valid ? "bg-white" : "bg-rose-50/40"}
                        >
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${kindBadgeClass(
                                row.kind
                              )}`}
                            >
                              {row.kindLabel}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-500 font-mono">{row.rowNumber}</td>
                          <td className="px-3 py-2 text-slate-900">
                            {row.kind === "holiday" ? (
                              <div>
                                <span className="font-mono font-semibold text-slate-800">
                                  {row.date || "-"}
                                </span>
                                <span className="mx-1.5 text-slate-400">&mdash;</span>
                                <span>{row.name || "-"}</span>
                              </div>
                            ) : row.kind === "category" ? (
                              <div>
                                <span className="font-semibold">{row.name || "-"}</span>
                                <span className="ml-2 text-[11px] text-slate-500">
                                  (SLA:{" "}
                                  {row.slaDays !== undefined
                                    ? `${row.slaDays} hari kerja`
                                    : row.slaRaw || "-"}
                                  )
                                </span>
                                {row.description && (
                                  <p className="text-[11px] text-slate-500 mt-0.5">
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
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200">
                                Error
                              </span>
                            ) : row.warning ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                                Peringatan
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                                Valid
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[11px] leading-snug">
                            {row.error ? (
                              <span className="text-rose-700 font-medium">{row.error}</span>
                            ) : row.warning ? (
                              <span className="text-amber-800">{row.warning}</span>
                            ) : (
                              <span className="text-slate-400">Siap diimpor</span>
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
        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between gap-3 bg-slate-50/60 rounded-b-2xl">
          <span className="text-[11px] text-slate-500">
            {preview && preview.invalidCount > 0 && preview.validCount > 0
              ? `Hanya ${preview.validCount} baris valid yang akan diimpor; baris error dilewati.`
              : "Maksimal 500 baris data per sekali impor."}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={importing}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-xl transition cursor-pointer disabled:opacity-40"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={importing || parsing || validRows.length === 0}
              className="px-5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-xl transition shadow-md disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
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
