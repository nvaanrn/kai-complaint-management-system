"use client";

import React, { useMemo, useRef, useState } from "react";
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Impor Pengguna dari Excel"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Impor User dari Excel (.xlsx)</h3>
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
              <b>Format kolom wajib:</b> <span className="font-mono">NIPP</span>,{" "}
              <span className="font-mono">Nama</span>, dan <span className="font-mono">Role</span>{" "}
              (<span className="font-mono">ADMIN</span>, <span className="font-mono">PIC</span>,
              atau <span className="font-mono">VERIFIKATOR</span>).
            </p>
            <p>
              <b>Penting untuk NIPP:</b> format kolom NIPP di Excel sebagai <b>Teks (@)</b> agar
              angka 0 di depan tidak hilang dan NIPP lebih dari 15 digit tidak rusak.
            </p>
            <p>
              <b>Password awal:</b> selalu diambil dari konfigurasi server (bukan dari file Excel)
              dan seluruh user baru wajib mengganti password saat login pertama.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Pilih File Excel (.xlsx)
              </label>
              <input
                ref={fileInputRef}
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
              Membaca dan memvalidasi baris Excel...
            </div>
          )}

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl font-medium">
              {error}
            </div>
          )}

          {preview && (
            <div className="space-y-3">
              {preview.hasIgnoredPasswordColumn && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-[11px] rounded-xl">
                  Kolom password pada file Excel terdeteksi dan <b>diabaikan</b>. Password awal
                  tetap diambil dari konfigurasi server.
                </div>
              )}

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

                {(preview.invalidCount > 0 || preview.warningCount > 0) && (
                  <button
                    type="button"
                    onClick={() => setShowErrorsOnly((v) => !v)}
                    className="text-[11px] font-semibold text-blue-800 hover:underline cursor-pointer"
                  >
                    {showErrorsOnly ? "Tampilkan semua baris" : "Tampilkan baris bermasalah saja"}
                  </button>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[10px] sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2.5 w-14">Baris</th>
                        <th className="px-3 py-2.5">NIPP</th>
                        <th className="px-3 py-2.5">Nama</th>
                        <th className="px-3 py-2.5 w-28">Role</th>
                        <th className="px-3 py-2.5 w-28">Status</th>
                        <th className="px-3 py-2.5">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleRows.map((row) => (
                        <tr
                          key={row.rowNumber}
                          className={row.valid ? "bg-white" : "bg-rose-50/40"}
                        >
                          <td className="px-3 py-2 text-slate-500 font-mono">{row.rowNumber}</td>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {row.nipp || "-"}
                          </td>
                          <td className="px-3 py-2 text-slate-900">{row.name || "-"}</td>
                          <td className="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap">
                            {row.role || "-"}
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
              : "Sheet yang dibaca: 'Data User' atau sheet pertama."}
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
                : `Impor ${validRows.length > 0 ? validRows.length : ""} User`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
