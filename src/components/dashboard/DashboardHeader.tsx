"use client";

import React from "react";
import { Role, UserSummary } from "@/types/database";

interface DashboardHeaderProps {
  currentUser: UserSummary;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenMobileMenu: () => void;
  onOpenCreateModal: () => void;
}

export default function DashboardHeader({
  currentUser,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  onOpenCreateModal,
}: DashboardHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
      {/* Search & Mobile Toggle */}
      <div className="flex items-center gap-3 flex-1 max-w-md">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center text-kai-muted hover:text-kai-ink rounded-lg hover:bg-slate-100 transition"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="relative w-full">
          <label htmlFor="dashboard-search" className="sr-only">
            Cari keluhan berdasarkan nomor tiket, nama pelapor, atau PIC
          </label>
          <input
            id="dashboard-search"
            type="text"
            placeholder="Cari nomor tiket, nama pelapor, PIC..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full min-h-[44px] pl-10 pr-4 py-2 text-xs sm:text-sm bg-kai-surface border border-kai-border rounded-xl text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy focus:bg-white transition"
          />
          <svg
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-kai-subtle pointer-events-none"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
      </div>

      {/* Date & Admin Action */}
      <div className="flex items-center gap-3">
        <div className="hidden sm:inline-flex items-center gap-2 min-h-[40px] text-xs font-medium text-kai-muted bg-kai-surface px-3 py-2 rounded-xl border border-slate-200">
          <svg
            className="w-4 h-4 text-kai-subtle shrink-0"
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
          <span>
            {new Date().toLocaleDateString("id-ID", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </span>
        </div>

        {currentUser.role === Role.ADMIN && (
          <button
            type="button"
            onClick={onOpenCreateModal}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-kai-navy hover:bg-kai-navy-hover rounded-xl transition shadow-card cursor-pointer shrink-0"
          >
            <svg
              className="w-4 h-4 shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
            </svg>
            <span className="hidden sm:inline">Catat Keluhan Baru</span>
            <span className="sm:hidden">Catat Baru</span>
          </button>
        )}
      </div>
    </header>
  );
}
