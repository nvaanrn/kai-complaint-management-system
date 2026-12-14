"use client";

import React, { useState, useMemo } from "react";
import { ComplaintData, UserSummary, Role, ComplaintStatus } from "@/types/database";
import { buildSourceList, matchesSourceFilter } from "@/lib/sources";
import { evaluateComplaintSla } from "@/lib/slaStatus";
import StatusBadge, { SlaBadge } from "./StatusBadge";

interface ComplaintTableProps {
  complaints: ComplaintData[];
  currentUser: UserSummary;
  activeMenu: "overview" | "complaints" | "verifications" | "documents";
  statusFilter: string;
  onSelectStatusFilter: (status: string) => void;
  sourceFilter: string;
  onSelectSourceFilter: (source: string) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  picOnlyFilter: boolean;
  onTogglePicOnly: (val: boolean) => void;
  onViewDetail: (item: ComplaintData) => void;
  onOpenAction: (item: ComplaintData) => void;
  onDeleteComplaint?: (item: ComplaintData) => void;
  onExportExcel?: () => void;
  isAssignedToCurrentUser: (item: ComplaintData) => boolean;
  holidayKeys?: readonly string[];
  /** Nama sumber aktif dari Master Data untuk filter Sumber. Jika kosong, memakai enam sumber bawaan. */
  sourceNames?: readonly string[];
}

export default function ComplaintTable({
  complaints,
  currentUser,
  activeMenu,
  statusFilter,
  onSelectStatusFilter,
  sourceFilter,
  onSelectSourceFilter,
  searchQuery,
  onSearchQueryChange,
  picOnlyFilter,
  onTogglePicOnly,
  onViewDetail,
  onOpenAction,
  onDeleteComplaint,
  onExportExcel,
  isAssignedToCurrentUser,
  holidayKeys,
  sourceNames,
}: ComplaintTableProps) {
  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Format Date Helper
  const formatDate = (val: Date | string) => {
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return "-";
      return d.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return "-";
    }
  };

  const isVerificationMenu = activeMenu === "verifications";
  const isAdminVerification = isVerificationMenu && currentUser.role === Role.ADMIN;

  // Filter Data
  const filteredData = useMemo(() => {
    return complaints.filter((item) => {
      // Jika di menu Verifikasi untuk Admin: HANYA keluhan yang sudah TERVERIFIKASI
      if (isAdminVerification) {
        if (item.status !== "TERVERIFIKASI") {
          return false;
        }
      } else if (isVerificationMenu) {
        // Jika di menu Verifikasi untuk PIC/Verifikator: hanya MENUNGGU_VERIFIKASI atau TERVERIFIKASI
        if (item.status !== "MENUNGGU_VERIFIKASI" && item.status !== "TERVERIFIKASI") {
          return false;
        }
      }

      // 1. Status Filter
      if (statusFilter !== "ALL" && item.status !== statusFilter) {
        return false;
      }

      // 2. Source Filter
      if (!matchesSourceFilter(item.source, sourceFilter, sourceNames)) {
        return false;
      }

      // 3. PIC Only Filter (Khusus PIC)
      if (picOnlyFilter && !isAssignedToCurrentUser(item)) {
        return false;
      }

      // 4. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchNumber = (item.complaintNumber || "").toLowerCase().includes(q);
        const matchCustomer = (item.customerName || "").toLowerCase().includes(q);
        const matchDesc = (item.description || "").toLowerCase().includes(q);
        const matchPic = (item.pic?.name || "").toLowerCase().includes(q);
        const matchStation = (item.daopOrStation || "").toLowerCase().includes(q);

        if (!matchNumber && !matchCustomer && !matchDesc && !matchPic && !matchStation) {
          return false;
        }
      }

      return true;
    });
  }, [
    complaints,
    statusFilter,
    sourceFilter,
    sourceNames,
    picOnlyFilter,
    searchQuery,
    isAssignedToCurrentUser,
    isVerificationMenu,
    isAdminVerification,
  ]);

  // Pilihan filter Sumber: sumber aktif Master Data + nama lain yang dipakai keluhan.
  const sourceOptions = useMemo(
    () =>
      buildSourceList(
        complaints.map((c) => c.source),
        sourceNames,
        sourceFilter
      ),
    [complaints, sourceNames, sourceFilter]
  );

  React.useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, sourceFilter, picOnlyFilter, searchQuery]);

  // Pagination Math
  const totalItems = filteredData.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const validPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (validPage - 1) * pageSize;
  const paginatedData = filteredData.slice(startIndex, startIndex + pageSize);

  // Status counts
  const countBelum = complaints.filter((c) => c.status === "BELUM_DITANGANI").length;
  const countDalam = complaints.filter((c) => c.status === "DALAM_PENANGANAN").length;
  const countVerif = complaints.filter((c) => c.status === "MENUNGGU_VERIFIKASI").length;
  const countSelesai = complaints.filter((c) => c.status === "TERVERIFIKASI").length;
  const myTasksCount = complaints.filter(isAssignedToCurrentUser).length;

  // Status Tabs per Role & Active Menu
  const statusTabs = useMemo(() => {
    if (isAdminVerification) {
      // Role Admin di menu Verifikasi: hanya data Terverifikasi, tanpa tab Menunggu Verifikasi
      return [
        { id: "TERVERIFIKASI", label: "Terverifikasi", count: countSelesai },
      ];
    }
    if (isVerificationMenu) {
      // Role Verifikator & PIC di menu Verifikasi: tab Menunggu Verifikasi dan Terverifikasi
      return [
        { id: "MENUNGGU_VERIFIKASI", label: "Menunggu Verifikasi", count: countVerif },
        { id: "TERVERIFIKASI", label: "Terverifikasi", count: countSelesai },
      ];
    }
    // Menu biasa: semua tab
    return [
      { id: "ALL", label: "Semua", count: complaints.length },
      { id: "BELUM_DITANGANI", label: "Belum Ditangani", count: countBelum },
      { id: "DALAM_PENANGANAN", label: "Dalam Penanganan", count: countDalam },
      { id: "MENUNGGU_VERIFIKASI", label: "Menunggu Verifikasi", count: countVerif },
      { id: "TERVERIFIKASI", label: "Terverifikasi", count: countSelesai },
    ];
  }, [isAdminVerification, isVerificationMenu, countSelesai, countVerif, complaints.length, countBelum, countDalam]);

  // Default filter & reset helpers
  const defaultStatusFilter = isAdminVerification
    ? ComplaintStatus.TERVERIFIKASI
    : isVerificationMenu
    ? ComplaintStatus.MENUNGGU_VERIFIKASI
    : "ALL";

  const hasActiveFilters =
    statusFilter !== defaultStatusFilter ||
    sourceFilter !== "ALL" ||
    searchQuery.trim() !== "" ||
    picOnlyFilter;

  const handleResetFilters = () => {
    onSelectStatusFilter(defaultStatusFilter);
    onSelectSourceFilter("ALL");
    onSearchQueryChange("");
    onTogglePicOnly(false);
  };

  const renderActionLabel = (item: ComplaintData) => {
    if (currentUser.role === Role.PIC) {
      return isAssignedToCurrentUser(item)
        ? "Eksekusi Keluhan (Tugas Anda)"
        : "Pantau Penanganan (Ditugaskan ke PIC Lain)";
    }
    if (currentUser.role === Role.ADMIN) {
      return "Edit Data Keluhan & Penugasan PIC";
    }
    return "Verifikasi Keluhan";
  };

  return (
    <section
      aria-label="Tabel daftar keluhan pelanggan"
      className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden"
    >
      {/* 1. Header Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-kai-ink tracking-tight">
            {activeMenu === "verifications"
              ? currentUser.role === Role.ADMIN
                ? "Daftar Keluhan Terverifikasi"
                : "Verifikasi Keluhan Layanan"
              : activeMenu === "overview"
              ? "Daftar Keluhan Terbaru"
              : "Monitoring & Penanganan Keluhan Pelanggan"}
          </h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start md:self-auto">
          {/* Tombol Ekspor Rekap Excel - Khusus Role ADMIN */}
          {currentUser.role === Role.ADMIN && onExportExcel && (
            <button
              onClick={onExportExcel}
              type="button"
              title="Unduh rekapitulasi keluhan (.xlsx)"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold text-status-verified-text bg-status-verified-bg hover:bg-emerald-100 border border-status-verified-border transition cursor-pointer"
            >
              <svg
                className="w-4 h-4 shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
              <span>Ekspor Rekap Excel</span>
            </button>
          )}

          {/* Toggle PIC Filter */}
          {currentUser.role === Role.PIC && (
            <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold border border-slate-200">
              <button
                type="button"
                aria-pressed={picOnlyFilter}
                onClick={() => onTogglePicOnly(true)}
                className={`min-h-[34px] px-3 py-1.5 rounded-lg transition cursor-pointer tabular-nums ${
                  picOnlyFilter
                    ? "bg-white text-kai-navy shadow-card"
                    : "text-kai-muted hover:text-kai-ink"
                }`}
              >
                Tugas Saya ({myTasksCount})
              </button>
              <button
                type="button"
                aria-pressed={!picOnlyFilter}
                onClick={() => onTogglePicOnly(false)}
                className={`min-h-[34px] px-3 py-1.5 rounded-lg transition cursor-pointer tabular-nums ${
                  !picOnlyFilter
                    ? "bg-white text-kai-navy shadow-card"
                    : "text-kai-muted hover:text-kai-ink"
                }`}
              >
                Semua Keluhan ({complaints.length})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Sub-toolbar: Status Tabs, Source Filter */}
      <div className="p-3.5 sm:p-4 bg-kai-surface border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 flex-wrap max-w-full">
          {statusTabs.map((tab) => {
            const isActive = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectStatusFilter(tab.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs whitespace-nowrap transition cursor-pointer inline-flex items-center gap-1.5 border ${
                  isActive
                    ? "bg-kai-navy text-white border-kai-navy font-semibold shadow-card"
                    : "bg-white text-kai-muted border-slate-200 font-medium hover:bg-slate-100 hover:text-kai-ink"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold tabular-nums ${
                    isActive
                      ? "bg-blue-800 text-white"
                      : "bg-slate-200 text-kai-ink"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filters Group (Saluran) */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2">
            <label htmlFor="source-filter-select" className="text-xs text-kai-muted font-medium">
              Sumber:
            </label>
            <select
              id="source-filter-select"
              value={sourceFilter}
              onChange={(e) => onSelectSourceFilter(e.target.value)}
              className="min-h-[36px] py-1.5 px-2.5 text-xs bg-white border border-kai-border rounded-lg text-kai-ink focus:outline-none focus:ring-2 focus:ring-kai-navy font-medium"
            >
              <option value="ALL">Semua Saluran</option>
              {sourceOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="min-h-[36px] text-xs text-kai-navy hover:underline font-semibold px-2 cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* 3A. Mobile Card View (< md) */}
      <div className="md:hidden divide-y divide-slate-200">
        {paginatedData.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <div className="max-w-xs mx-auto space-y-2.5">
              <div
                aria-hidden="true"
                className="w-11 h-11 rounded-xl bg-slate-100 text-kai-subtle mx-auto flex items-center justify-center"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                  />
                </svg>
              </div>
              <p className="text-sm font-bold text-kai-ink">Tidak Ada Keluhan Ditemukan</p>
              <p className="text-xs text-kai-muted leading-relaxed">
                {searchQuery
                  ? `Tidak ada hasil untuk pencarian "${searchQuery}".`
                  : isAdminVerification
                  ? "Tidak ada keluhan dengan status terverifikasi saat ini."
                  : statusFilter === "MENUNGGU_VERIFIKASI"
                  ? "Tidak ada tiket yang sedang menunggu verifikasi saat ini."
                  : picOnlyFilter
                  ? "Belum ada tiket keluhan yang ditugaskan kepada Anda."
                  : "Tidak ada data yang sesuai dengan kriteria filter saat ini."}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-1 inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 bg-kai-navy-soft text-kai-navy border border-blue-200 rounded-xl text-xs font-semibold hover:bg-blue-100 transition cursor-pointer"
                >
                  Reset Semua Filter
                </button>
              )}
            </div>
          </div>
        ) : (
          paginatedData.map((item) => {
            const sla = evaluateComplaintSla(item, { holidays: holidayKeys });
            return (
              <div
                key={item.id}
                onClick={() => onViewDetail(item)}
                className="p-4 space-y-3 hover:bg-kai-surface transition cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-xs text-kai-ink tabular-nums">
                      {item.complaintNumber}
                    </div>
                    <div className="text-[11px] text-kai-muted mt-0.5">
                      {formatDate(item.date)} &bull; {item.source}
                    </div>
                  </div>
                  <StatusBadge
                    status={item.status}
                    verifications={item.verifications}
                    reopenRequests={item.reopenRequests}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-sm text-kai-ink">{item.customerName}</span>
                    {item.daopOrStation && (
                      <span className="text-[11px] font-semibold text-kai-navy bg-kai-navy-soft px-2 py-0.5 rounded border border-blue-200">
                        {item.daopOrStation}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-kai-muted line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 p-2.5 rounded-xl bg-kai-surface border border-slate-200 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-kai-muted font-medium">PIC:</span>
                    {item.pic ? (
                      <span className="font-semibold text-kai-ink truncate">{item.pic.name}</span>
                    ) : (
                      <span className="text-status-new-text font-semibold text-[11px] bg-status-new-bg px-2 py-0.5 rounded border border-status-new-border">
                        Belum Ada PIC
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <SlaBadge status={sla.status} label={sla.statusLabel} />
                    <span className="text-[11px] text-kai-muted tabular-nums">
                      Target: {sla.targetLabel} &bull; Tolak: {sla.rejectionCount}x
                    </span>
                  </div>
                </div>

                <div
                  className="flex items-center justify-end gap-2 pt-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onViewDetail(item)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold text-kai-ink bg-slate-100 hover:bg-slate-200 border border-slate-200 transition cursor-pointer"
                  >
                    Detail
                  </button>

                  {!isAdminVerification && item.status !== ComplaintStatus.TERVERIFIKASI && (
                    <button
                      type="button"
                      onClick={() => onOpenAction(item)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                        currentUser.role === Role.PIC && isAssignedToCurrentUser(item)
                          ? "text-white bg-kai-navy hover:bg-kai-navy-hover border-kai-navy"
                          : "text-kai-navy bg-kai-navy-soft hover:bg-blue-100 border-blue-200"
                      }`}
                    >
                      {currentUser.role === Role.VERIFIKATOR
                        ? "Verifikasi"
                        : currentUser.role === Role.PIC
                        ? "Tindak Lanjut"
                        : "Edit / PIC"}
                    </button>
                  )}

                  {!isAdminVerification &&
                    item.status !== ComplaintStatus.TERVERIFIKASI &&
                    !item.documentId &&
                    currentUser.role === Role.ADMIN &&
                    onDeleteComplaint && (
                      <button
                        type="button"
                        onClick={() => onDeleteComplaint(item)}
                        aria-label={`Hapus keluhan ${item.complaintNumber}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-status-overdue-text bg-status-overdue-bg hover:bg-rose-100 border border-status-overdue-border transition cursor-pointer"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
                    )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 3B. Desktop Table View (>= md) */}
      <div className="hidden md:block w-full overflow-x-auto">
        <table className="w-full text-left text-sm text-kai-muted">
          <thead className="bg-kai-surface text-[11px] uppercase tracking-wider font-semibold text-kai-muted border-b border-slate-200">
            <tr>
              <th scope="col" className="px-3.5 py-3.5 min-w-[155px]">
                Tiket &amp; Saluran
              </th>
              <th scope="col" className="px-3.5 py-3.5 min-w-[190px]">
                Pelapor &amp; Masalah
              </th>
              <th scope="col" className="px-3 py-3.5 min-w-[195px]">
                SLA &amp; Tenggat
              </th>
              <th scope="col" className="px-3 py-3.5 min-w-[165px]">
                Status &amp; PIC
              </th>
              <th scope="col" className="px-3.5 py-3.5 text-right whitespace-nowrap w-[1%]">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {paginatedData.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-16 text-center">
                  <div className="max-w-sm mx-auto space-y-2.5">
                    <div
                      aria-hidden="true"
                      className="w-12 h-12 rounded-2xl bg-slate-100 text-kai-subtle mx-auto flex items-center justify-center"
                    >
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                        />
                      </svg>
                    </div>
                    <p className="text-sm font-bold text-kai-ink">
                      Tidak Ada Keluhan Ditemukan
                    </p>
                    <p className="text-xs text-kai-muted leading-relaxed">
                      {searchQuery
                        ? `Tidak ada hasil untuk pencarian "${searchQuery}".`
                        : isAdminVerification
                        ? "Tidak ada keluhan dengan status terverifikasi saat ini."
                        : statusFilter === "MENUNGGU_VERIFIKASI"
                        ? "Tidak ada tiket yang sedang menunggu verifikasi saat ini."
                        : picOnlyFilter
                        ? "Belum ada tiket keluhan yang ditugaskan kepada Anda."
                        : "Tidak ada data yang sesuai dengan kriteria filter saat ini."}
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="mt-2 inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 bg-kai-navy-soft text-kai-navy border border-blue-200 rounded-xl text-xs font-semibold hover:bg-blue-100 transition cursor-pointer"
                      >
                        Reset Semua Filter
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              paginatedData.map((item) => {
                const sla = evaluateComplaintSla(item, { holidays: holidayKeys });
                return (
                  <tr
                    key={item.id}
                    onClick={() => onViewDetail(item)}
                    className="hover:bg-kai-surface transition cursor-pointer group"
                  >
                    {/* 1. Tiket & Saluran */}
                    <td className="px-3.5 py-3.5 align-top">
                      <div className="font-mono font-bold text-kai-ink group-hover:text-kai-navy text-xs whitespace-nowrap tabular-nums">
                        {item.complaintNumber}
                      </div>
                      <div className="text-[11px] text-kai-muted mt-1 leading-snug">
                        <span className="whitespace-nowrap">{formatDate(item.date)}</span>{" "}
                        <span aria-hidden="true">&bull;</span>{" "}
                        <span className="font-medium text-kai-ink">{item.source}</span>
                      </div>
                    </td>

                    {/* 2. Pelapor & Masalah */}
                    <td className="px-3.5 py-3.5 align-top max-w-[260px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="font-semibold text-kai-ink text-xs"
                          title={item.customerName}
                        >
                          {item.customerName}
                        </span>
                        {item.daopOrStation && (
                          <span className="text-[10px] font-semibold text-kai-navy bg-kai-navy-soft px-1.5 py-0.5 rounded border border-blue-200">
                            {item.daopOrStation}
                          </span>
                        )}
                      </div>
                      {item.customerContact && (
                        <div className="inline-flex items-center gap-1 text-[11px] text-kai-subtle font-mono mt-0.5 tabular-nums">
                          <svg
                            className="w-3 h-3 shrink-0"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                              d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                            />
                          </svg>
                          <span>{item.customerContact}</span>
                        </div>
                      )}
                      <p className="text-xs text-kai-muted line-clamp-2 mt-1 leading-snug" title={item.description}>
                        {item.description}
                      </p>
                    </td>

                    {/* 3. SLA & Tenggat */}
                    <td className="px-3 py-3.5 text-[11px] align-top">
                      <div className="flex items-center gap-1 flex-wrap">
                        <SlaBadge status={sla.status} label={sla.statusLabel} />
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded font-semibold text-[11px] border tabular-nums whitespace-nowrap ${
                            sla.rejectionCount > 0
                              ? "bg-status-new-bg text-status-new-text border-status-new-border"
                              : "bg-slate-100 text-kai-muted border-slate-200"
                          }`}
                          title="Jumlah penolakan Verifikator"
                        >
                          Tolak: {sla.rejectionCount}x
                        </span>
                      </div>
                      <div className="text-kai-ink font-medium mt-1">
                        Target: {sla.targetLabel}
                      </div>
                      {sla.hasSla && (
                        <div className="text-[11px] text-kai-muted mt-0.5 space-y-0.5 tabular-nums whitespace-nowrap">
                          <div title={`Tenggat awal: ${sla.initialDeadlineLabel}`}>
                            Awal: {sla.initialDeadlineLabel}
                          </div>
                          <div
                            className={sla.isExtended ? "font-semibold text-kai-navy" : ""}
                            title={`Tenggat efektif: ${sla.effectiveDeadlineLabel}`}
                          >
                            Efektif: {sla.effectiveDeadlineLabel}
                          </div>
                        </div>
                      )}
                    </td>

                    {/* 4. Status & PIC */}
                    <td className="px-3 py-3.5 align-top">
                      <StatusBadge
                        status={item.status}
                        verifications={item.verifications}
                        reopenRequests={item.reopenRequests}
                      />
                      <div className="mt-2">
                        {item.pic ? (
                          <div className="flex items-center gap-1.5 text-xs">
                            <span
                              aria-hidden="true"
                              className="w-5 h-5 rounded-full bg-kai-navy-soft text-kai-navy border border-blue-200 font-bold text-[10px] flex items-center justify-center shrink-0"
                            >
                              {item.pic.name.charAt(0).toUpperCase()}
                            </span>
                            <span className="font-medium text-kai-ink leading-snug" title={item.pic.name}>
                              {item.pic.name}
                            </span>
                          </div>
                        ) : (
                          <span className="text-status-new-text font-semibold text-[11px] bg-status-new-bg px-2 py-0.5 rounded border border-status-new-border inline-block whitespace-nowrap">
                            Belum Ada PIC
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 5. Aksi */}
                    <td className="px-3.5 py-3.5 text-right align-top whitespace-nowrap">
                      <div
                        className="flex items-center justify-end gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onViewDetail(item)}
                          title="Lihat Detail Keluhan"
                          aria-label={`Lihat detail keluhan ${item.complaintNumber}`}
                          className="w-9 h-9 flex items-center justify-center rounded-lg text-kai-muted hover:text-kai-navy bg-slate-100 hover:bg-kai-navy-soft border border-slate-200 hover:border-blue-200 transition cursor-pointer shrink-0"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                        </button>

                        {item.status === ComplaintStatus.TERVERIFIKASI && (
                          <span
                            title="Data Terverifikasi & Terkunci"
                            aria-label="Data terverifikasi dan terkunci"
                            className="w-9 h-9 rounded-lg text-status-verified-text bg-status-verified-bg border border-status-verified-border flex items-center justify-center shrink-0"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="2"
                                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                              />
                            </svg>
                          </span>
                        )}

                        {!isAdminVerification && item.status !== ComplaintStatus.TERVERIFIKASI && (
                          <button
                            type="button"
                            onClick={() => onOpenAction(item)}
                            title={renderActionLabel(item)}
                            aria-label={`Tindak lanjut keluhan ${item.complaintNumber}`}
                            className={`w-9 h-9 flex items-center justify-center rounded-lg border transition cursor-pointer shrink-0 ${
                              currentUser.role === Role.PIC && isAssignedToCurrentUser(item)
                                ? "text-kai-navy hover:bg-blue-100 bg-kai-navy-soft border-blue-200"
                                : "text-kai-muted hover:text-status-new-text bg-slate-100 hover:bg-status-new-bg border-slate-200 hover:border-status-new-border"
                            }`}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </svg>
                          </button>
                        )}

                        {!isAdminVerification &&
                          item.status !== ComplaintStatus.TERVERIFIKASI &&
                          !item.documentId &&
                          currentUser.role === Role.ADMIN &&
                          onDeleteComplaint && (
                            <button
                              type="button"
                              onClick={() => onDeleteComplaint(item)}
                              title="Hapus Keluhan"
                              aria-label={`Hapus keluhan ${item.complaintNumber}`}
                              className="w-9 h-9 flex items-center justify-center rounded-lg text-kai-muted hover:text-status-overdue-text bg-slate-100 hover:bg-status-overdue-bg border border-slate-200 hover:border-status-overdue-border transition cursor-pointer shrink-0"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 4. Table Footer & Pagination Controls */}
      <div className="p-4 bg-kai-surface border-t border-slate-200 text-xs text-kai-muted flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap justify-center sm:justify-start">
          <span className="tabular-nums">
            Menampilkan{" "}
            <strong className="font-semibold text-kai-ink">
              {totalItems === 0 ? 0 : startIndex + 1}
            </strong>{" "}
            -{" "}
            <strong className="font-semibold text-kai-ink">
              {Math.min(startIndex + pageSize, totalItems)}
            </strong>{" "}
            dari total <strong className="font-semibold text-kai-ink">{totalItems}</strong> keluhan
          </span>

          {/* Page Size Selector */}
          <div className="hidden sm:flex items-center gap-1.5 ml-1">
            <label htmlFor="table-page-size" className="text-kai-muted">
              Baris:
            </label>
            <select
              id="table-page-size"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="min-h-[32px] py-1 px-2 text-xs bg-white border border-kai-border rounded-lg text-kai-ink focus:outline-none focus:ring-2 focus:ring-kai-navy"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>

        {/* Pagination Navigation */}
        {totalPages > 1 && (
          <nav aria-label="Navigasi halaman tabel" className="flex items-center gap-1.5 flex-wrap justify-center">
            <button
              type="button"
              disabled={validPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-kai-ink hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition text-xs font-medium cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
              <span>Sebelumnya</span>
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((page) => {
                // Show first, last, and within 1 of validPage
                return page === 1 || page === totalPages || Math.abs(page - validPage) <= 1;
              })
              .map((page, idx, arr) => {
                const prev = arr[idx - 1];
                const showEllipsis = prev && page - prev > 1;

                return (
                  <React.Fragment key={page}>
                    {showEllipsis && (
                      <span className="px-1.5 text-kai-subtle text-xs" aria-hidden="true">
                        ...
                      </span>
                    )}
                    <button
                      type="button"
                      aria-current={validPage === page ? "page" : undefined}
                      onClick={() => setCurrentPage(page)}
                      className={`min-w-[36px] min-h-[36px] px-2 rounded-lg text-xs font-semibold tabular-nums transition cursor-pointer flex items-center justify-center ${
                        validPage === page
                          ? "bg-kai-navy text-white shadow-card"
                          : "bg-white text-kai-ink hover:bg-slate-100 border border-slate-200"
                      }`}
                    >
                      {page}
                    </button>
                  </React.Fragment>
                );
              })}

            <button
              type="button"
              disabled={validPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-kai-ink hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition text-xs font-medium cursor-pointer"
            >
              <span>Berikutnya</span>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </nav>
        )}
      </div>
    </section>
  );
}
