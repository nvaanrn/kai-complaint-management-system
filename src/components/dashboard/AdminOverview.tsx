import React from "react";
import { ComplaintData } from "@/types/database";
import SourceComparisonChart from "@/components/SourceComparisonChart";

interface AdminOverviewProps {
  complaints: ComplaintData[];
  statusFilter: string;
  sourceFilter: string;
  onSelectStatusFilter: (status: string) => void;
  onSelectSourceFilter: (source: string) => void;
  onFilterUnassigned: () => void;
  activeSpecialFilter?: "unassigned" | null;
  sourceNames?: readonly string[];
}

export default function AdminOverview({
  complaints,
  statusFilter,
  sourceFilter,
  onSelectStatusFilter,
  onSelectSourceFilter,
  onFilterUnassigned,
  activeSpecialFilter,
  sourceNames,
}: AdminOverviewProps) {
  // Hitung metrik status
  const countBelum = complaints.filter((c) => c.status === "BELUM_DITANGANI").length;
  const countDalam = complaints.filter((c) => c.status === "DALAM_PENANGANAN").length;
  const countVerif = complaints.filter((c) => c.status === "MENUNGGU_VERIFIKASI").length;
  const countSelesai = complaints.filter((c) => c.status === "TERVERIFIKASI").length;

  // Hitung tiket yang belum ditugaskan (Unassigned PIC)
  const unassignedCount = complaints.filter(
    (c) => !c.pic && c.status !== "TERVERIFIKASI"
  ).length;

  return (
    <div className="space-y-6">
      {/* Kartu Peringatan Operasional Admin (Unassigned PIC) */}
      {unassignedCount > 0 && (
        <button
          type="button"
          onClick={onFilterUnassigned}
          aria-pressed={activeSpecialFilter === "unassigned"}
          className={`w-full text-left p-4 sm:p-5 rounded-2xl border transition cursor-pointer flex items-center justify-between gap-4 shadow-card ${
            activeSpecialFilter === "unassigned"
              ? "bg-amber-100 border-amber-500 ring-2 ring-amber-600"
              : "bg-status-new-bg border-status-new-border hover:bg-amber-100/70"
          }`}
        >
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div
              aria-hidden="true"
              className="w-10 h-10 rounded-xl bg-amber-700 text-white flex items-center justify-center shrink-0"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-status-new-text">
                Keluhan Belum Ditugaskan
              </h2>
              <p className="text-xs text-kai-ink mt-0.5 leading-relaxed">
                Terdapat {unassignedCount} keluhan yang belum memiliki petugas PIC penanggung jawab. Klik untuk menyaring dan tentukan PIC.
              </p>
            </div>
          </div>
          <div className="text-right shrink-0 pl-2">
            <span className="text-2xl font-bold text-status-new-text tabular-nums block leading-none">
              {unassignedCount}
            </span>
            <span className="block text-[11px] text-status-new-text font-semibold mt-1">
              Tiket
            </span>
          </div>
        </button>
      )}

      {/* KPI Stat Cards Utama */}
      <section aria-label="Ringkasan status keluhan" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Belum Ditangani */}
        <button
          type="button"
          onClick={() => onSelectStatusFilter("BELUM_DITANGANI")}
          aria-pressed={statusFilter === "BELUM_DITANGANI" && !activeSpecialFilter}
          className={`w-full text-left p-4 sm:p-5 rounded-2xl border bg-white shadow-card cursor-pointer transition hover:shadow-md ${
            statusFilter === "BELUM_DITANGANI" && !activeSpecialFilter
              ? "ring-2 ring-amber-600 border-status-new-border bg-status-new-bg/30"
              : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-kai-muted">
              Belum Ditangani
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-status-new-dot shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-status-new-text tabular-nums">
              {countBelum}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-md font-semibold bg-status-new-bg text-status-new-text border border-status-new-border">
              Antrean Baru
            </span>
          </div>
        </button>

        {/* Dalam Penanganan */}
        <button
          type="button"
          onClick={() => onSelectStatusFilter("DALAM_PENANGANAN")}
          aria-pressed={statusFilter === "DALAM_PENANGANAN" && !activeSpecialFilter}
          className={`w-full text-left p-4 sm:p-5 rounded-2xl border bg-white shadow-card cursor-pointer transition hover:shadow-md ${
            statusFilter === "DALAM_PENANGANAN" && !activeSpecialFilter
              ? "ring-2 ring-sky-600 border-status-progress-border bg-status-progress-bg/30"
              : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-kai-muted">
              Dalam Penanganan
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-status-progress-dot shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-status-progress-text tabular-nums">
              {countDalam}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-md font-semibold bg-status-progress-bg text-status-progress-text border border-status-progress-border">
              Proses PIC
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
              Menunggu Verifikasi
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-status-verify-dot shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-status-verify-text tabular-nums">
              {countVerif}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-md font-semibold bg-status-verify-bg text-status-verify-text border border-status-verify-border">
              Review Mutu
            </span>
          </div>
        </button>

        {/* Terverifikasi */}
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
              Terverifikasi
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-status-verified-dot shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-status-verified-text tabular-nums">
              {countSelesai}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-md font-semibold bg-status-verified-bg text-status-verified-text border border-status-verified-border">
              Selesai Valid
            </span>
          </div>
        </button>
      </section>

      {/* Chart Perbandingan Saluran */}
      <SourceComparisonChart
        complaints={complaints}
        activeFilter={sourceFilter}
        onSelectSource={(src) => onSelectSourceFilter(src)}
        sourceNames={sourceNames}
      />
    </div>
  );
}
