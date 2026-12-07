"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ManualPeriodReportData,
  MonthlyArchiveListItem,
  getManualPeriodReportAction,
  getMonthlyReportPreviewAction,
  listMonthlyReportsAction,
} from "@/app/actions/reports";
import { MonthlyReportStatus, Role, UserSummary } from "@/types/database";
import { ManualReportMode, toWibDateKey } from "@/lib/periodReports";
import { PeriodicPreviewPayload } from "./PeriodicReportPreviewModal";

interface PeriodicReportsTabProps {
  currentUser: UserSummary;
  onOpenPreview: (payload: PeriodicPreviewPayload) => void;
  onNotify: (message: string, type?: "success" | "error") => void;
}

function formatWibLongDate(date: Date = new Date()): string {
  return date.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function statusBadge(status: string) {
  switch (status) {
    case MonthlyReportStatus.SUCCESS:
      return (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-800 border-emerald-200">
          Tersimpan
        </span>
      );
    case MonthlyReportStatus.PENDING:
      return (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-amber-50 text-amber-800 border-amber-200">
          Memproses
        </span>
      );
    default:
      return (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-rose-50 text-rose-800 border-rose-200">
          Gagal
        </span>
      );
  }
}

export default function PeriodicReportsTab({
  currentUser,
  onOpenPreview,
  onNotify,
}: PeriodicReportsTabProps) {
  const [subTab, setSubTab] = useState<"monthly" | "manual">("monthly");
  const isAdmin = currentUser.role === Role.ADMIN;

  // Penandatangan dokumen yang dapat diedit oleh Admin sebelum dokumen dibuat/dicetak
  const [adminSignerName, setAdminSignerName] = useState(
    currentUser.name || "Administrator SPKP"
  );
  const [managementRepName, setManagementRepName] = useState("Ir. Bambang Triyono (MR)");

  // State Arsip Bulanan (Read-Only)
  const [archives, setArchives] = useState<MonthlyArchiveListItem[]>([]);
  const [loadingArchives, setLoadingArchives] = useState(true);
  const [openingPeriod, setOpeningPeriod] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState("");

  // State Laporan Manual (Harian / Mingguan, tanpa arsip)
  const [manualMode, setManualMode] = useState<ManualReportMode>("daily");
  const [manualDateKey, setManualDateKey] = useState(() => toWibDateKey(new Date()));
  const [manualReport, setManualReport] = useState<ManualPeriodReportData | null>(null);
  const [loadingManual, setLoadingManual] = useState(false);
  const [manualError, setManualError] = useState("");
  const onNotifyRef = React.useRef(onNotify);
  onNotifyRef.current = onNotify;

  const loadArchives = useCallback(
    async (
      notifyCatchUp = false,
      signers?: { creatorName?: string; managementRep?: string }
    ) => {
      setLoadingArchives(true);
      setArchiveError("");
      try {
        const res = await listMonthlyReportsAction(signers);
        if (!res) {
          setArchiveError(
            "Server tidak mengembalikan respons. Muat ulang halaman atau restart npm run dev."
          );
          return;
        }
        if (!res.success || !res.data) {
          setArchiveError(res.error || "Gagal memuat arsip laporan bulanan.");
          return;
        }
        setArchives(res.data.reports);
        if (res.data.catchUpCreated.length > 0) {
          onNotifyRef.current(
            `Catch-up otomatis membuat arsip bulanan untuk: ${res.data.catchUpCreated.join(", ")}.`
          );
        } else if (notifyCatchUp) {
          onNotifyRef.current("Seluruh arsip bulanan yang jatuh tempo sudah lengkap.");
        }
      } catch (err: unknown) {
        setArchiveError(
          err instanceof Error ? err.message : "Terjadi kesalahan saat memuat arsip bulanan."
        );
      } finally {
        setLoadingArchives(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadArchives(false);
  }, [loadArchives]);

  const handleOpenMonthlyPreview = async (item: MonthlyArchiveListItem) => {
    if (openingPeriod) return;
    setOpeningPeriod(item.period);
    try {
      const res = await getMonthlyReportPreviewAction(item.period);
      if (!res) {
        onNotify(
          "Server tidak mengembalikan respons. Muat ulang halaman atau restart npm run dev.",
          "error"
        );
        return;
      }
      if (!res.success || !res.data) {
        onNotify(res.error || "Gagal membuka arsip laporan bulanan.", "error");
        return;
      }

      const docDate = res.data.generatedAtLabel.split(",")[0] || formatWibLongDate();
      onOpenPreview({
        title: `Arsip Laporan Bulanan — ${res.data.periodLabel}`,
        subtitle: `Periode ${res.data.period} • Diarsipkan ${res.data.generatedAtLabel} • ${res.data.complaints.length} keluhan`,
        complaints: res.data.complaints,
        documentDate: docDate,
        creatorName: isAdmin
          ? adminSignerName.trim() || res.data.creatorName
          : res.data.creatorName,
        managementRep: isAdmin
          ? managementRepName.trim() || res.data.managementRep
          : res.data.managementRep,
        canEditSigners: isAdmin,
        filenamePrefix: `Laporan_Bulanan_${res.data.period}`,
        isArchived: true,
      });
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Terjadi kesalahan saat membuka arsip.",
        "error"
      );
    } finally {
      setOpeningPeriod(null);
    }
  };

  const handleLoadManualReport = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (loadingManual) return;
    setLoadingManual(true);
    setManualError("");
    try {
      const res = await getManualPeriodReportAction({
        mode: manualMode,
        dateKey: manualDateKey,
      });
      if (!res) {
        setManualError(
          "Server tidak mengembalikan respons. Muat ulang halaman atau restart npm run dev."
        );
        return;
      }
      if (!res.success || !res.data) {
        setManualError(res.error || "Gagal memuat laporan manual.");
        return;
      }
      setManualReport(res.data);
    } catch (err: unknown) {
      setManualError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat memuat laporan manual."
      );
    } finally {
      setLoadingManual(false);
    }
  };

  const handleOpenManualPreview = () => {
    if (!manualReport) return;
    const prefix =
      manualReport.mode === "daily"
        ? `Laporan_Harian_${manualReport.dateKey}`
        : `Laporan_Mingguan_${manualReport.dateKey}`;

    onOpenPreview({
      title: manualReport.periodLabel,
      subtitle: `${manualReport.rangeLabel} • ${manualReport.complaints.length} keluhan (tanpa arsip)`,
      complaints: manualReport.complaints,
      documentDate: formatWibLongDate(),
      creatorName: isAdmin
        ? adminSignerName.trim() || currentUser.name || "Administrator SPKP"
        : currentUser.name || "Petugas SPKP",
      managementRep: isAdmin
        ? managementRepName.trim() || "Ir. Bambang Triyono (MR)"
        : "Ir. Bambang Triyono (MR)",
      canEditSigners: isAdmin,
      filenamePrefix: prefix,
      isArchived: false,
    });
  };

  const handleExportManualExcel = async () => {
    if (!manualReport) return;
    try {
      const { exportComplaintsToExcel } = await import("@/lib/exportExcel");
      const prefix =
        manualReport.mode === "daily"
          ? `Laporan_Harian_${manualReport.dateKey}`
          : `Laporan_Mingguan_${manualReport.dateKey}`;
      await exportComplaintsToExcel(manualReport.complaints, {
        documentDate: formatWibLongDate(),
        creatorName: isAdmin
          ? adminSignerName.trim() || currentUser.name || "Administrator SPKP"
          : currentUser.name || "Petugas SPKP",
        managementRep: isAdmin
          ? managementRepName.trim() || "Ir. Bambang Triyono (MR)"
          : "Ir. Bambang Triyono (MR)",
        pageInfo: "1 dari 1",
        filenamePrefix: prefix,
      });
      onNotify(`${manualReport.periodLabel} berhasil diekspor ke Excel (.xlsx).`);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Gagal mengekspor Excel laporan manual.",
        "error"
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            Laporan Periodik (Bulanan Otomatis &amp; Harian/Mingguan Manual)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Arsip laporan bulanan dibuat otomatis setiap akhir bulan pukul 23:59 WIB (bersifat{" "}
            <i>read-only</i> untuk semua role), sedangkan laporan harian &amp; mingguan dibuat
            secara manual tanpa arsip.
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSubTab("monthly")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                subTab === "monthly"
                  ? "bg-blue-900 text-white shadow-md"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Arsip Bulanan Otomatis ({archives.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab("manual")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                subTab === "manual"
                  ? "bg-blue-900 text-white shadow-md"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Laporan Harian &amp; Mingguan Manual
            </button>
          </div>

          {subTab === "monthly" && (
            <button
              type="button"
              onClick={() =>
                void loadArchives(
                  true,
                  isAdmin
                    ? { creatorName: adminSignerName, managementRep: managementRepName }
                    : undefined
                )
              }
              disabled={loadingArchives}
              className="px-3.5 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition cursor-pointer self-start sm:self-auto disabled:opacity-40"
            >
              {loadingArchives ? "Memeriksa..." : "Periksa Catch-Up Arsip"}
            </button>
          )}
        </div>

        {isAdmin && (
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Nama Petugas Admin (Pelaksana SPKP)
              </label>
              <input
                type="text"
                value={adminSignerName}
                onChange={(e) => setAdminSignerName(e.target.value)}
                placeholder="Contoh: Administrator SPKP"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Nama Management Representative (MR)
              </label>
              <input
                type="text"
                value={managementRepName}
                onChange={(e) => setManagementRepName(e.target.value)}
                placeholder="Contoh: Ir. Bambang Triyono (MR)"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
        )}

        {subTab === "monthly" ? (
          <div>
            <div className="px-4 py-3 bg-sky-50 border-b border-sky-100 text-[11px] text-sky-900 leading-relaxed">
              Setiap akhir bulan pukul <b>23:59 WIB</b>, sistem mengarsipkan rekapitulasi resmi
              bulan tersebut secara otomatis ke tabel <span className="font-mono">MonthlyReport</span>{" "}
              (disertai checksum SHA-256). Jika aplikasi sempat tidak aktif melewati pergantian bulan,
              arsip yang tertinggal otomatis dibuat lewat <i>catch-up</i> saat halaman ini dibuka.
            </div>

            {archiveError && (
              <div className="m-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl font-medium">
                {archiveError}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Periode</th>
                    <th className="px-4 py-3">Jumlah Keluhan</th>
                    <th className="px-4 py-3">Status Arsip</th>
                    <th className="px-4 py-3">Dibuat Pada (WIB)</th>
                    <th className="px-4 py-3">SHA-256</th>
                    <th className="px-4 py-3 text-right">Aksi (Read-Only)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingArchives && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Memeriksa dan memuat arsip laporan bulanan...
                      </td>
                    </tr>
                  )}
                  {!loadingArchives && archives.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Belum ada arsip bulanan yang jatuh tempo (akhir bulan 23:59 WIB).
                      </td>
                    </tr>
                  )}
                  {!loadingArchives &&
                    archives.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{item.periodLabel}</div>
                          <div className="text-[11px] font-mono text-slate-500">{item.period}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700 font-medium">
                          {item.complaintCount !== null ? `${item.complaintCount} keluhan` : "-"}
                        </td>
                        <td className="px-4 py-3">
                          {statusBadge(item.status)}
                          {item.error && (
                            <p className="text-[10px] text-rose-700 mt-1 max-w-xs">{item.error}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                          <div>{item.generatedAtLabel}</div>
                          <div className="text-[10px] text-slate-400">
                            {item.generatedBySystem ? "Otomatis oleh sistem" : "Dipicu manual"}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[10px] text-slate-500">
                          {item.sha256 ? `${item.sha256.slice(0, 12)}...` : "-"}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                            {item.status === MonthlyReportStatus.SUCCESS ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenMonthlyPreview(item)}
                                  disabled={openingPeriod === item.period}
                                  className="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-100 font-medium cursor-pointer disabled:opacity-40"
                                >
                                  {openingPeriod === item.period
                                    ? "Membuka..."
                                    : "Pratinjau / Cetak / PDF"}
                                </button>
                                <a
                                  href={`/api/reports/monthly/${item.period}/download`}
                                  className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-medium"
                                >
                                  Unduh Excel
                                </a>
                              </>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">Belum tersedia</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            <div className="p-3 bg-sky-50 border border-sky-200 text-sky-900 text-[11px] rounded-xl leading-relaxed">
              Laporan harian dan mingguan bersifat <b>manual (on-demand) tanpa arsip</b> ke
              database. Dokumen cetak, PDF, dan Excel mengikuti formulir resmi KAI{" "}
              <span className="font-mono">FR.SM/TI/033.001</span> tanpa ringkasan SLA.
            </div>

            <form
              onSubmit={handleLoadManualReport}
              className="flex flex-col sm:flex-row sm:items-end gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200"
            >
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Jenis Periode
                </label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setManualMode("daily")}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                      manualMode === "daily"
                        ? "bg-blue-900 text-white border-blue-900"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    Harian
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualMode("weekly")}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                      manualMode === "weekly"
                        ? "bg-blue-900 text-white border-blue-900"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    Mingguan (Sen&ndash;Min)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {manualMode === "daily" ? "Tanggal Laporan (WIB)" : "Tanggal Acuan Minggu (WIB)"}
                </label>
                <input
                  type="date"
                  value={manualDateKey}
                  onChange={(e) => setManualDateKey(e.target.value)}
                  required
                  className="px-3.5 py-2 text-xs border border-slate-300 rounded-xl bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <button
                type="submit"
                disabled={loadingManual || !manualDateKey}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-xl transition shadow-sm cursor-pointer disabled:opacity-40"
              >
                {loadingManual ? "Memuat..." : "Tampilkan Laporan"}
              </button>
            </form>

            {manualError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl font-medium">
                {manualError}
              </div>
            )}

            {manualReport && (
              <div className="space-y-3">
                <div className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{manualReport.periodLabel}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Rentang: {manualReport.rangeLabel} &bull; Total:{" "}
                      <b>{manualReport.complaints.length} keluhan</b>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenManualPreview}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-xl transition shadow-xs cursor-pointer"
                    >
                      Pratinjau &amp; Cetak / PDF
                    </button>
                    <button
                      type="button"
                      onClick={handleExportManualExcel}
                      className="px-3.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition cursor-pointer"
                    >
                      Unduh Excel (.xlsx)
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[10px]">
                        <tr>
                          <th className="px-4 py-2.5">No. Keluhan</th>
                          <th className="px-4 py-2.5">Tanggal</th>
                          <th className="px-4 py-2.5">Pelanggan</th>
                          <th className="px-4 py-2.5">Sumber</th>
                          <th className="px-4 py-2.5">PIC</th>
                          <th className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {manualReport.complaints.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                              Tidak ada keluhan yang tercatat pada rentang waktu ini.
                            </td>
                          </tr>
                        ) : (
                          manualReport.complaints.map((c) => (
                            <tr key={c.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                                {c.complaintNumber}
                              </td>
                              <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                                {new Date(c.date).toLocaleDateString("id-ID", {
                                  timeZone: "Asia/Jakarta",
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </td>
                              <td className="px-4 py-2.5 text-slate-900 font-medium">
                                {c.customerName}
                              </td>
                              <td className="px-4 py-2.5 text-slate-700">{c.source}</td>
                              <td className="px-4 py-2.5 text-slate-700">
                                {c.pic?.name || "-"}
                              </td>
                              <td className="px-4 py-2.5 text-slate-700 font-semibold">
                                {c.status}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
