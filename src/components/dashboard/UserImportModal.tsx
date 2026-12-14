"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { importUsers } from "@/app/actions/users";
import {
  USER_IMPORT_MAX_FILE_BYTES,
  UserImportParseResult,
  UserImportPreviewRow,
} from "@/lib/importUserExcel";

interface UserImportModalProps {
  existingNipps: string[];
  onClose: () => void;
  onImported: (message: string) => void;
}

export default function UserImportModal({
  existingNipps,
  onClose,
  onImported,
}: UserImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Extract<UserImportParseResult, { ok: true }> | null>(null);
  const [showErrorsOnly, setShowErrorsOnly] = useState(false);

  const validRows = useMemo(
    () => (preview ? preview.rows.filter((r) => r.valid) : []),
    [preview]
  );

  const visibleRows: UserImportPreviewRow[] = useMemo(() => {
    if (!preview) return [];
    if (showErrorsOnly) return preview.rows.filter((r) => !r.valid || Boolean(r.warning));
    return preview.rows;
  }, [preview, showErrorsOnly]);

  const handleDownloadTemplate = async () => {
    if (downloadingTemplate) return;
    setDownloadingTemplate(true);
    setError("");
    try {
      const { downloadUserImportTemplate } = await import("@/lib/exportAdminExcel");
      await downloadUserImportTemplate();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal mengunduh template Excel.");
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setError("");
    setPreview(null);
    setShowErrorsOnly(false);

    if (!file) {
      setFileName("");
      return;
    }

    setFileName(file.name);

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setError("Format file harus .xlsx (Microsoft Excel).");
      return;
    }

    if (file.size > USER_IMPORT_MAX_FILE_BYTES) {
      setError("Ukuran file maksimal 2 MB.");
      return;
    }

    setParsing(true);
    try {
      const buffer = await file.arrayBuffer();
      const { parseUserImportWorkbook } = await import("@/lib/importUserExcel");
      const result = await parseUserImportWorkbook(buffer, { existingNipps });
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
      const res = await importUsers(
        validRows.map((row) => ({
          rowNumber: row.rowNumber,
          nipp: row.nipp,
          name: row.name,
          role: row.role,
        }))
      );

      if (!res) {
        setError(
          "Server tidak mengembalikan respons. Coba muat ulang halaman atau restart npm run dev."
        );
        return;
      }

      if (!res.success) {
        setError(res.error || "Gagal mengimpor data pengguna.");
        return;
      }

      onImported(
        res.message || `Berhasil mengimpor ${res.data?.importedCount ?? validRows.length} pengguna.`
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
      aria-labelledby="user-import-title"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-modal border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 id="user-import-title" className="text-base font-bold text-kai-ink">
              Impor User dari Excel (.xlsx)
            </h2>
            <p className="text-xs text-kai-muted mt-0.5">
              Unggah file Excel untuk pratinjau dan validasi per baris sebelum disimpan ke database.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label="Tutup jendela impor user"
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
              <strong className="font-semibold">Format kolom wajib:</strong>{" "}
              <span className="font-mono">NIPP</span>, <span className="font-mono">Nama</span>, dan{" "}
              <span className="font-mono">Role</span> (<span className="font-mono">ADMIN</span>,{" "}
              <span className="font-mono">PIC</span>, atau <span className="font-mono">VERIFIKATOR</span>).
            </p>
            <p>
              <strong className="font-semibold">Penting untuk NIPP:</strong> format kolom NIPP di Excel sebagai{" "}
              <strong className="font-semibold">Teks (@)</strong> agar angka 0 di depan tidak hilang dan NIPP lebih dari 15 digit tidak rusak.
            </p>
            <p>
              <strong className="font-semibold">Password awal:</strong> selalu diambil dari konfigurasi server (bukan dari file Excel)
              dan seluruh user baru wajib mengganti password saat login pertama.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-dashed border-kai-border bg-kai-surface">
            <div className="space-y-1">
              <label htmlFor="user-import-file" className="block text-xs font-semibold text-kai-ink">
                Pilih File Excel (.xlsx)
              </label>
              <input
                id="user-import-file"
                ref={fileInputRef}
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
              Membaca dan memvalidasi baris Excel...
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
              {preview.hasIgnoredPasswordColumn && (
                <div className="p-3 bg-status-new-bg border border-status-new-border text-status-new-text text-xs rounded-xl">
                  Kolom password pada file Excel terdeteksi dan <strong>diabaikan</strong>. Password awal
                  tetap diambil dari konfigurasi server.
                </div>
              )}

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

                {(preview.invalidCount > 0 || preview.warningCount > 0) && (
                  <button
                    type="button"
                    onClick={() => setShowErrorsOnly((v) => !v)}
                    className="text-xs font-semibold text-kai-navy hover:underline cursor-pointer"
                  >
                    {showErrorsOnly ? "Tampilkan semua baris" : "Tampilkan baris bermasalah saja"}
                  </button>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-kai-surface text-kai-muted uppercase tracking-wider text-[11px] font-semibold sticky top-0 border-b border-slate-200">
                      <tr>
                        <th scope="col" className="px-3 py-2.5 w-14 text-right">Baris</th>
                        <th scope="col" className="px-3 py-2.5">NIPP</th>
                        <th scope="col" className="px-3 py-2.5">Nama</th>
                        <th scope="col" className="px-3 py-2.5 w-28">Role</th>
                        <th scope="col" className="px-3 py-2.5 w-28">Status</th>
                        <th scope="col" className="px-3 py-2.5">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {visibleRows.map((row) => (
                        <tr
                          key={row.rowNumber}
                          className={row.valid ? "bg-white" : "bg-status-overdue-bg/40"}
                        >
                          <td className="px-3 py-2 text-kai-muted font-mono text-right tabular-nums">{row.rowNumber}</td>
                          <td className="px-3 py-2 font-mono font-semibold text-kai-ink whitespace-nowrap">
                            {row.nipp || "-"}
                          </td>
                          <td className="px-3 py-2 text-kai-ink">{row.name || "-"}</td>
                          <td className="px-3 py-2 font-semibold text-kai-muted whitespace-nowrap">
                            {row.role || "-"}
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
              : "Sheet yang dibaca: 'Data User' atau sheet pertama."}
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
                : `Impor ${validRows.length > 0 ? validRows.length : ""} User`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
