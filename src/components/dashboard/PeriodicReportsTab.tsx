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
import StatusBadge from "./StatusBadge";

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
        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border bg-status-verified-bg text-status-verified-text border-status-verified-border">
          Tersimpan
        </span>
      );
    case MonthlyReportStatus.PENDING:
      return (
        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border bg-status-new-bg text-status-new-text border-status-new-border">
          Memproses
        </span>
      );
    default:
      return (
        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border bg-status-overdue-bg text-status-overdue-text border-status-overdue-border">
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
    currentUser.name || "Administrator SIDOKPP"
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
        title: `Arsip Laporan Bulanan: ${res.data.periodLabel}`,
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
        ? adminSignerName.trim() || currentUser.name || "Administrator SIDOKPP"
        : currentUser.name || "Petugas SIDOKPP",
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
          ? adminSignerName.trim() || currentUser.name || "Administrator SIDOKPP"
          : currentUser.name || "Petugas SIDOKPP",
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
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-kai-ink tracking-tight">
            Laporan Periodik (Bulanan Otomatis &amp; Harian/Mingguan Manual)
          </h1>
          <p className="text-xs sm:text-sm text-kai-muted mt-0.5 leading-relaxed">
            Arsip laporan bulanan dibuat otomatis setiap akhir bulan pukul 23:59 WIB (bersifat{" "}
            <i>read-only</i> untuk semua role), sedangkan laporan harian &amp; mingguan dibuat
            secara manual tanpa arsip.
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-kai-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={subTab === "monthly"}
              onClick={() => setSubTab("monthly")}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                subTab === "monthly"
                  ? "bg-kai-navy text-white border-kai-navy shadow-card"
                  : "bg-white text-kai-muted border-slate-200 hover:bg-slate-100 hover:text-kai-ink"
              }`}
            >
              Arsip Bulanan Otomatis ({archives.length})
            </button>
            <button
              type="button"
              aria-pressed={subTab === "manual"}
              onClick={() => setSubTab("manual")}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                subTab === "manual"
                  ? "bg-kai-navy text-white border-kai-navy shadow-card"
                  : "bg-white text-kai-muted border-slate-200 hover:bg-slate-100 hover:text-kai-ink"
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
              className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-kai-navy bg-kai-navy-soft hover:bg-blue-100 border border-blue-200 rounded-xl transition cursor-pointer self-start sm:self-auto disabled:opacity-45"
            >
              {loadingArchives ? "Memeriksa..." : "Periksa Catch-Up Arsip"}
            </button>
          )}
        </div>

        {isAdmin && (
          <div className="px-4 py-3.5 bg-kai-surface border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="periodic-admin-signer"
                className="block text-xs font-semibold text-kai-ink mb-1"
              >
                Nama Petugas Admin (Pelaksana SIDOKPP)
              </label>
              <input
                id="periodic-admin-signer"
                type="text"
                value={adminSignerName}
                onChange={(e) => setAdminSignerName(e.target.value)}
                placeholder="Contoh: Administrator SIDOKPP"
                className="w-full min-h-[38px] px-3 py-1.5 text-xs border border-kai-border rounded-lg bg-white text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy"
              />
            </div>
            <div>
              <label
                htmlFor="periodic-mr-signer"
                className="block text-xs font-semibold text-kai-ink mb-1"
              >
                Nama Management Representative (MR)
              </label>
              <input
                id="periodic-mr-signer"
                type="text"
                value={managementRepName}
                onChange={(e) => setManagementRepName(e.target.value)}
                placeholder="Contoh: Ir. Bambang Triyono (MR)"
                className="w-full min-h-[38px] px-3 py-1.5 text-xs border border-kai-border rounded-lg bg-white text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy"
              />
            </div>
          </div>
        )}

        {subTab === "monthly" ? (
          <div>
            <div className="px-4 py-3 bg-kai-navy-soft border-b border-blue-200 text-xs text-kai-navy leading-relaxed">
              Setiap akhir bulan pukul <strong className="font-semibold">23:59 WIB</strong>, sistem mengarsipkan rekapitulasi resmi
              bulan tersebut secara otomatis ke tabel <span className="font-mono">MonthlyReport</span>{" "}
              (disertai checksum SHA-256). Jika aplikasi sempat tidak aktif melewati pergantian bulan,
              arsip yang tertinggal otomatis dibuat lewat <i>catch-up</i> saat halaman ini dibuka.
            </div>

            {archiveError && (
              <div
                role="alert"
                className="m-4 p-3 bg-status-overdue-bg border border-status-overdue-border text-status-overdue-text text-xs rounded-xl font-medium"
              >
                {archiveError}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-kai-surface text-kai-muted uppercase tracking-wider text-[11px] font-semibold border-b border-slate-200">
                  <tr>
                    <th scope="col" className="px-4 py-3">Periode</th>
                    <th scope="col" className="px-4 py-3 text-right">Jumlah Keluhan</th>
                    <th scope="col" className="px-4 py-3">Status Arsip</th>
                    <th scope="col" className="px-4 py-3">Dibuat Pada (WIB)</th>
                    <th scope="col" className="px-4 py-3">SHA-256</th>
                    <th scope="col" className="px-4 py-3 text-right">Aksi (Read-Only)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loadingArchives && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-kai-muted">
                        Memeriksa dan memuat arsip laporan bulanan...
                      </td>
                    </tr>
                  )}
                  {!loadingArchives && archives.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-kai-muted">
                        Belum ada arsip bulanan yang jatuh tempo (akhir bulan 23:59 WIB).
                      </td>
                    </tr>
                  )}
                  {!loadingArchives &&
                    archives.map((item) => (
                      <tr key={item.id} className="hover:bg-kai-surface">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-kai-ink">{item.periodLabel}</div>
                          <div className="text-[11px] font-mono text-kai-muted">{item.period}</div>
                        </td>
                        <td className="px-4 py-3 text-kai-ink font-medium text-right tabular-nums">
                          {item.complaintCount !== null ? `${item.complaintCount} keluhan` : "-"}
                        </td>
                        <td className="px-4 py-3">
                          {statusBadge(item.status)}
                          {item.error && (
                            <p className="text-[11px] text-status-overdue-text mt-1 max-w-xs">{item.error}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-kai-ink whitespace-nowrap">
                          <div>{item.generatedAtLabel}</div>
                          <div className="text-[11px] text-kai-subtle">
                            {item.generatedBySystem ? "Otomatis oleh sistem" : "Dipicu manual"}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-kai-muted">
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
                                  className="min-h-[34px] px-3 py-1 rounded-lg border border-blue-200 bg-kai-navy-soft text-kai-navy hover:bg-blue-100 font-semibold cursor-pointer disabled:opacity-45"
                                >
                                  {openingPeriod === item.period
                                    ? "Membuka..."
                                    : "Pratinjau / Cetak / PDF"}
                                </button>
                                <a
                                  href={`/api/reports/monthly/${item.period}/download`}
                                  className="inline-flex items-center min-h-[34px] px-3 py-1 rounded-lg border border-status-verified-border bg-status-verified-bg text-status-verified-text hover:bg-emerald-100 font-semibold"
                                >
                                  Unduh Excel
                                </a>
                              </>
                            ) : (
                              <span className="text-xs text-kai-subtle italic">Belum tersedia</span>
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
            <div className="p-3.5 bg-kai-navy-soft border border-blue-200 text-kai-navy text-xs rounded-xl leading-relaxed">
              Laporan harian dan mingguan bersifat <strong className="font-semibold">manual (on-demand) tanpa arsip</strong> ke
              database. Dokumen cetak, PDF, dan Excel mengikuti formulir resmi KAI{" "}
              <span className="font-mono">FR.SM/TI/033.001</span> tanpa ringkasan SLA.
            </div>

            <form
              onSubmit={handleLoadManualReport}
              className="flex flex-col sm:flex-row sm:items-end gap-3 p-4 rounded-xl bg-kai-surface border border-slate-200"
            >
              <div>
                <span className="block text-xs font-semibold text-kai-ink mb-1">
                  Jenis Periode
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    aria-pressed={manualMode === "daily"}
                    onClick={() => setManualMode("daily")}
                    className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                      manualMode === "daily"
                        ? "bg-kai-navy text-white border-kai-navy"
                        : "bg-white text-kai-ink border-kai-border hover:bg-slate-100"
                    }`}
                  >
                    Harian
                  </button>
                  <button
                    type="button"
                    aria-pressed={manualMode === "weekly"}
                    onClick={() => setManualMode("weekly")}
                    className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                      manualMode === "weekly"
                        ? "bg-kai-navy text-white border-kai-navy"
                        : "bg-white text-kai-ink border-kai-border hover:bg-slate-100"
                    }`}
                  >
                    Mingguan (Sen-Min)
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="periodic-manual-date"
                  className="block text-xs font-semibold text-kai-ink mb-1"
                >
                  {manualMode === "daily" ? "Tanggal Laporan (WIB)" : "Tanggal Acuan Minggu (WIB)"}
                </label>
                <input
                  id="periodic-manual-date"
                  type="date"
                  value={manualDateKey}
                  onChange={(e) => setManualDateKey(e.target.value)}
                  required
                  className="min-h-[38px] px-3.5 py-2 text-xs border border-kai-border rounded-xl bg-white text-kai-ink focus:outline-none focus:ring-2 focus:ring-kai-navy"
                />
              </div>

              <button
                type="submit"
                disabled={loadingManual || !manualDateKey}
                className="min-h-[38px] px-4 py-2 text-xs font-semibold text-white bg-kai-navy hover:bg-kai-navy-hover rounded-xl transition shadow-card cursor-pointer disabled:opacity-45"
              >
                {loadingManual ? "Memuat..." : "Tampilkan Laporan"}
              </button>
            </form>

            {manualError && (
              <div
                role="alert"
                className="p-3 bg-status-overdue-bg border border-status-overdue-border text-status-overdue-text text-xs rounded-xl font-medium"
              >
                {manualError}
              </div>
            )}

            {manualReport && (
              <div className="space-y-3">
                <div className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-kai-ink">{manualReport.periodLabel}</h2>
                    <p className="text-xs text-kai-muted mt-0.5 tabular-nums">
                      Rentang: {manualReport.rangeLabel} &bull; Total:{" "}
                      <strong className="text-kai-ink">{manualReport.complaints.length} keluhan</strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenManualPreview}
                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-kai-navy hover:bg-kai-navy-hover rounded-xl transition shadow-card cursor-pointer"
                    >
                      Pratinjau &amp; Cetak / PDF
                    </button>
                    <button
                      type="button"
                      onClick={handleExportManualExcel}
                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-status-verified-text bg-status-verified-bg hover:bg-emerald-100 border border-status-verified-border rounded-xl transition cursor-pointer"
                    >
                      Unduh Excel (.xlsx)
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-kai-surface text-kai-muted uppercase tracking-wider text-[11px] font-semibold border-b border-slate-200">
                        <tr>
                          <th scope="col" className="px-4 py-2.5">No. Keluhan</th>
                          <th scope="col" className="px-4 py-2.5">Tanggal</th>
                          <th scope="col" className="px-4 py-2.5">Pelanggan</th>
                          <th scope="col" className="px-4 py-2.5">Sumber</th>
                          <th scope="col" className="px-4 py-2.5">PIC</th>
                          <th scope="col" className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {manualReport.complaints.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-8 text-center text-kai-muted">
                              Tidak ada keluhan yang tercatat pada rentang waktu ini.
                            </td>
                          </tr>
                        ) : (
                          manualReport.complaints.map((c) => (
                            <tr key={c.id} className="hover:bg-kai-surface">
                              <td className="px-4 py-2.5 font-mono font-semibold text-kai-ink whitespace-nowrap tabular-nums">
                                {c.complaintNumber}
                              </td>
                              <td className="px-4 py-2.5 text-kai-ink whitespace-nowrap tabular-nums">
                                {new Date(c.date).toLocaleDateString("id-ID", {
                                  timeZone: "Asia/Jakarta",
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </td>
                              <td className="px-4 py-2.5 text-kai-ink font-medium">
                                {c.customerName}
                              </td>
                              <td className="px-4 py-2.5 text-kai-muted">{c.source}</td>
                              <td className="px-4 py-2.5 text-kai-ink">
                                {c.pic?.name || "-"}
                              </td>
                              <td className="px-4 py-2.5">
                                <StatusBadge
                                  status={c.status}
                                  verifications={c.verifications}
                                  reopenRequests={c.reopenRequests}
                                />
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
