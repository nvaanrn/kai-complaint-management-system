"use client";

import React from "react";
import {
  buildSourceList,
  getSourceDisplayMeta,
  resolveComplaintSourceName,
} from "@/lib/sources";

interface SourceStat {
  source: string;
  count: number;
  percentage: number;
  color: string;
  bgColor: string;
  textColor: string;
  description: string;
}

interface SourceComparisonChartProps {
  complaints: Array<{ source: string }>;
  activeFilter: string;
  onSelectSource: (source: string) => void;
  /** Nama sumber aktif dari Master Data. Jika kosong, memakai enam sumber bawaan. */
  sourceNames?: readonly string[];
}

function renderSourceIcon(sourceName: string) {
  const normalized = sourceName.trim().toLowerCase();
  const baseClass = "w-4 h-4 shrink-0";

  if (normalized.includes("access")) {
    return (
      <svg className={baseClass} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"
        />
      </svg>
    );
  }
  if (normalized.includes("121") || normalized.includes("telepon")) {
    return (
      <svg className={baseClass} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
        />
      </svg>
    );
  }
  if (normalized.includes("sosial")) {
    return (
      <svg className={baseClass} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
        />
      </svg>
    );
  }
  if (normalized.includes("stasiun") || normalized.includes("loket")) {
    return (
      <svg className={baseClass} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
        />
      </svg>
    );
  }
  if (normalized.includes("email")) {
    return (
      <svg className={baseClass} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
        />
      </svg>
    );
  }
  return (
    <svg className={baseClass} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
      />
    </svg>
  );
}

export default function SourceComparisonChart({
  complaints,
  activeFilter,
  onSelectSource,
  sourceNames,
}: SourceComparisonChartProps) {
  const total = complaints.length;

  // Hitung metrik per sumber (Master Data). Setiap keluhan masuk tepat satu kelompok,
  // sehingga jumlah semua kelompok selalu sama dengan total.
  const sourceList = buildSourceList(
    complaints.map((c) => c.source),
    sourceNames
  );
  const counts = new Map<string, number>();
  for (const c of complaints) {
    const key = resolveComplaintSourceName(c.source, sourceNames).toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const stats: SourceStat[] = sourceList.map((src) => {
    const meta = getSourceDisplayMeta(src);
    const count = counts.get(src.toLowerCase()) ?? 0;
    const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
    return {
      source: src,
      count,
      percentage,
      color: meta.color,
      bgColor: meta.bgColor,
      textColor: meta.textColor,
      description: meta.description,
    };
  });

  // Urutkan dari jumlah keluhan terbanyak untuk tampilan ranking
  const sortedStats = [...stats].sort((a, b) => b.count - a.count);
  const highestSource = sortedStats[0]?.count > 0 ? sortedStats[0] : null;

  return (
    <section
      aria-label="Distribusi saluran keluhan pelanggan"
      className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-card space-y-4"
    >
      {/* Header Widget */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-kai-ink tracking-tight">
            Distribusi Saluran Keluhan
          </h2>
          <p className="text-xs text-kai-muted mt-0.5 tabular-nums">
            Total {total} keluhan terdata
            {highestSource
              ? ` · Terbanyak: ${highestSource.source} (${highestSource.percentage}%)`
              : ""}
          </p>
        </div>

        {activeFilter !== "ALL" ? (
          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <span className="text-xs text-kai-navy font-medium">
              Filter: <strong className="font-semibold">{activeFilter}</strong>
            </span>
            <button
              type="button"
              onClick={() => onSelectSource("ALL")}
              className="min-h-[34px] px-3 py-1 text-xs font-semibold text-kai-navy bg-kai-navy-soft hover:bg-blue-100 border border-blue-200 rounded-lg transition cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <span className="text-xs text-kai-subtle self-start sm:self-auto">
            Klik baris saluran untuk menyaring tabel
          </span>
        )}
      </div>

      {/* Daftar Grafik Batang Horizontal Terurut */}
      {total === 0 ? (
        <div className="py-8 text-center text-xs text-kai-muted bg-kai-surface rounded-xl border border-slate-200">
          Belum ada data keluhan untuk ditampilkan.
        </div>
      ) : (
        <div className="space-y-1.5">
          {sortedStats.map((item) => {
            const isSelected = activeFilter === item.source;
            const itemPercent = (item.count / total) * 100;

            return (
              <button
                key={item.source}
                type="button"
                aria-pressed={isSelected}
                title={`${item.source}: ${item.count} keluhan (${item.percentage}%). ${item.description}`}
                onClick={() => onSelectSource(isSelected ? "ALL" : item.source)}
                className={`w-full text-left px-3 py-2.5 rounded-xl border transition cursor-pointer flex flex-col gap-2 sm:grid sm:grid-cols-[minmax(190px,240px)_1fr_96px] sm:items-center sm:gap-4 ${
                  isSelected
                    ? "bg-kai-navy-soft border-kai-navy ring-1 ring-kai-navy"
                    : "bg-white border-slate-100 hover:bg-kai-surface hover:border-slate-200"
                }`}
              >
                {/* Kolom 1: Ikon & Nama Saluran */}
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`p-1.5 rounded-lg shrink-0 ${
                        isSelected ? "bg-white text-kai-navy" : "bg-slate-100 text-kai-muted"
                      }`}
                      aria-hidden="true"
                    >
                      {renderSourceIcon(item.source)}
                    </span>
                    <span
                      className={`text-xs sm:text-sm truncate ${
                        isSelected ? "font-bold text-kai-navy" : "font-medium text-kai-ink"
                      }`}
                    >
                      {item.source}
                    </span>
                  </div>
                  <span className="sm:hidden text-xs font-bold text-kai-ink tabular-nums shrink-0">
                    {item.count}{" "}
                    <span className="text-kai-subtle font-normal">({item.percentage}%)</span>
                  </span>
                </div>

                {/* Kolom 2: Batang Horizontal Sejajar */}
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  {item.count > 0 && (
                    <div
                      className={`h-full ${item.color} rounded-full transition-all duration-300`}
                      style={{ width: `${itemPercent}%`, minWidth: "6px" }}
                    />
                  )}
                </div>

                {/* Kolom 3: Jumlah & Persentase Rata Kanan (Desktop) */}
                <div className="hidden sm:flex items-center justify-end gap-1.5 text-xs tabular-nums shrink-0">
                  <span className="font-bold text-kai-ink">{item.count}</span>
                  <span className="text-kai-subtle">({item.percentage}%)</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
