"use client";

import React, { useEffect } from "react";
import Image from "next/image";
import LogoutButton from "@/components/LogoutButton";
import { UserSummary, Role } from "@/types/database";
import Link from "next/link";

interface DashboardSidebarProps {
  currentUser: UserSummary;
  activeMenu: "overview" | "complaints" | "verifications" | "documents";
  setActiveMenu: (menu: "overview" | "complaints" | "verifications" | "documents") => void;
  totalComplaints: number;
  pendingVerifications: number;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onOpenPicReport?: () => void;
  onResetSpecialFilters: () => void;
  isSettingsActive?: boolean;
  onOpenSettings?: () => void;
  isUsersActive?: boolean;
  onOpenUsers?: () => void;
  isPeriodicReportsActive?: boolean;
  onOpenPeriodicReports?: () => void;
}

export default function DashboardSidebar({
  currentUser,
  activeMenu,
  setActiveMenu,
  totalComplaints,
  pendingVerifications,
  isOpenMobile,
  onCloseMobile,
  onOpenPicReport,
  onResetSpecialFilters,
  isSettingsActive = false,
  onOpenSettings,
  isUsersActive = false,
  onOpenUsers,
  isPeriodicReportsActive = false,
  onOpenPeriodicReports,
}: DashboardSidebarProps) {
  // Saat halaman Setting, Manajemen User, atau Laporan Periodik dibuka, menu navigasi lain tidak ditandai aktif.
  const shownMenu =
    isSettingsActive || isUsersActive || isPeriodicReportsActive ? null : activeMenu;

  const hasSecondaryMenu =
    (currentUser.role === Role.PIC && Boolean(onOpenPicReport)) ||
    Boolean(onOpenPeriodicReports) ||
    (currentUser.role === Role.ADMIN && (Boolean(onOpenUsers) || Boolean(onOpenSettings)));

  useEffect(() => {
    if (!isOpenMobile) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseMobile();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpenMobile, onCloseMobile]);

  const handleSelectMenu = (menu: "overview" | "complaints" | "verifications" | "documents") => {
    setActiveMenu(menu);
    onResetSpecialFilters();
    onCloseMobile();
  };

  const navItemClass = (isActive: boolean) =>
    `w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold border-l-4 transition cursor-pointer ${
      isActive
        ? "bg-kai-navy text-white border-kai-orange shadow-card"
        : "text-slate-300 border-transparent hover:bg-kai-sidebar-hover hover:text-white"
    }`;

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-slate-900/60 lg:hidden print:hidden"
        />
      )}

      {/* Sidebar Panel */}
      <aside
        aria-label="Navigasi utama SIDOKPP"
        className={`fixed top-0 bottom-0 left-0 z-40 w-64 bg-kai-sidebar text-slate-100 flex flex-col border-r border-kai-sidebar-border transition-transform duration-200 lg:translate-x-0 print:hidden ${
          isOpenMobile ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="px-4 py-3.5 border-b border-kai-sidebar-border flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-white px-1.5 py-1 rounded-lg shrink-0">
              <Image
                src="/kai-logo.png"
                alt="Logo PT Kereta Api Indonesia (Persero)"
                width={80}
                height={26}
                className="h-6 w-auto object-contain"
                unoptimized
              />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold tracking-tight text-white block truncate">
                SIDOKPP KAI PERSERO
              </span>
              <span className="text-[11px] text-slate-400 block truncate">
                Dokumentasi Keluhan
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu samping"
            className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-kai-sidebar-hover transition"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="p-3.5 space-y-5 flex-1 overflow-y-auto">
          <div className="space-y-1">
            <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Menu Utama
            </div>

            {/* Overview */}
            <button
              type="button"
              onClick={() => handleSelectMenu("overview")}
              aria-current={shownMenu === "overview" ? "page" : undefined}
              className={navItemClass(shownMenu === "overview")}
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
                  d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                />
              </svg>
              <span>Ringkasan &amp; Metrik</span>
            </button>

            {/* Complaints Table */}
            <button
              type="button"
              onClick={() => handleSelectMenu("complaints")}
              aria-current={shownMenu === "complaints" ? "page" : undefined}
              className={`${navItemClass(shownMenu === "complaints")} justify-between`}
            >
              <div className="flex items-center gap-3 min-w-0">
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
                    d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                  />
                </svg>
                <span className="truncate">Daftar Keluhan</span>
              </div>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-bold tabular-nums shrink-0 ${
                  shownMenu === "complaints"
                    ? "bg-kai-sidebar text-white border border-kai-sidebar-border"
                    : "bg-kai-sidebar-hover text-slate-200 border border-kai-sidebar-border"
                }`}
              >
                {totalComplaints}
              </span>
            </button>

            {/* Verification Menu */}
            <Link
              onClick={() => handleSelectMenu("verifications")}
              href="/dashboard?menu=verifications"
              aria-current={shownMenu === "verifications" ? "page" : undefined}
              className={`${navItemClass(shownMenu === "verifications")} justify-between`}
            >
              <div className="flex items-center gap-3 min-w-0">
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
                    d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <span className="truncate">Verifikasi</span>
              </div>
              {currentUser.role !== Role.ADMIN && pendingVerifications > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded-full font-bold tabular-nums bg-kai-orange text-kai-ink shrink-0">
                  {pendingVerifications}
                </span>
              )}
            </Link>
          </div>

          {hasSecondaryMenu && (
            <div className="space-y-1 pt-2 border-t border-kai-sidebar-border">
              <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Laporan &amp; Pengaturan
              </div>

              {/* Laporan PIC per Status (khusus PIC) */}
              {currentUser.role === Role.PIC && onOpenPicReport && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenPicReport();
                    onCloseMobile();
                  }}
                  className={navItemClass(false)}
                  title="Cetak laporan penanganan keluhan milik Anda per status dengan penanda keterlambatan SLA"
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
                      d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                    />
                  </svg>
                  <span>Laporan Saya</span>
                </button>
              )}

              {/* Laporan Periodik: Arsip Bulanan (Read-Only) & Harian/Mingguan Manual (Semua Role) */}
              {onOpenPeriodicReports && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenPeriodicReports();
                    onCloseMobile();
                  }}
                  aria-current={isPeriodicReportsActive ? "page" : undefined}
                  className={navItemClass(isPeriodicReportsActive)}
                  title="Arsip laporan bulanan otomatis (read-only) dan laporan harian/mingguan manual"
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
                      d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                  <span>Laporan Periodik</span>
                </button>
              )}

              {/* Manajemen User (khusus Admin) */}
              {currentUser.role === Role.ADMIN && onOpenUsers && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenUsers();
                    onCloseMobile();
                  }}
                  aria-current={isUsersActive ? "page" : undefined}
                  className={navItemClass(isUsersActive)}
                  title="Kelola akun pengguna, role, status aktif, dan reset password"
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
                      d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                  <span>Manajemen User</span>
                </button>
              )}

              {/* Setting & Master Data (khusus Admin) */}
              {currentUser.role === Role.ADMIN && onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenSettings();
                    onCloseMobile();
                  }}
                  aria-current={isSettingsActive ? "page" : undefined}
                  className={navItemClass(isSettingsActive)}
                  title="Kelola data master: wilayah, kategori, dan sumber keluhan"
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
                      d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                  <span>Setting &amp; Master Data</span>
                </button>
              )}
            </div>
          )}
        </nav>

        {/* User Profile Card */}
        <div className="p-3.5 border-t border-kai-sidebar-border bg-[#0f1230] space-y-3">
          <div className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className="w-9 h-9 rounded-xl bg-kai-navy border border-kai-sidebar-border text-white font-bold flex items-center justify-center text-xs shrink-0"
            >
              {currentUser.name ? currentUser.name.charAt(0).toUpperCase() : "U"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {currentUser.name || "Petugas SIDOKPP"}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                    currentUser.role === Role.ADMIN
                      ? "bg-rose-950 text-rose-200 border-rose-800"
                      : currentUser.role === Role.VERIFIKATOR
                      ? "bg-purple-950 text-purple-200 border-purple-800"
                      : "bg-blue-950 text-blue-200 border-blue-800"
                  }`}
                >
                  {currentUser.role}
                </span>
              </div>
            </div>
          </div>
          <LogoutButton variant="sidebar" />
        </div>
      </aside>
    </>
  );
}
