"use client";

import React, { useEffect } from "react";
import { ComplaintData } from "@/types/database";

interface ComplaintDeleteModalProps {
  complaint: ComplaintData;
  onClose: () => void;
  onConfirmDelete: () => Promise<void>;
  isLoading: boolean;
}

export default function ComplaintDeleteModal({
  complaint,
  onClose,
  onConfirmDelete,
  isLoading,
}: ComplaintDeleteModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
      className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-3 sm:p-4 bg-slate-900/60"
    >
      <div className="max-w-md w-full bg-white rounded-2xl shadow-modal border border-slate-200 overflow-hidden my-auto">
        <div className="p-6 text-center space-y-4">
          <div
            aria-hidden="true"
            className="w-12 h-12 rounded-full bg-status-overdue-bg text-status-overdue-text flex items-center justify-center mx-auto border border-status-overdue-border"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
              />
            </svg>
          </div>

          <div>
            <h2 id="delete-modal-title" className="text-base font-bold text-kai-ink">
              Hapus Keluhan Pelanggan?
            </h2>
            <p className="text-xs text-kai-muted mt-1 leading-relaxed">
              Tindakan ini permanen. Seluruh riwayat penanganan, verifikasi, dan bukti fisik terkait akan dihapus dari sistem SIDOKPP.
            </p>
          </div>

          {/* Card Ringkasan Keluhan */}
          <div className="p-3.5 bg-kai-surface rounded-xl border border-slate-200 text-left text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-bold text-kai-navy tabular-nums">
                {complaint.complaintNumber}
              </span>
              <span className="text-[11px] text-kai-subtle">
                {formatDate(complaint.date)}
              </span>
            </div>
            <p className="font-semibold text-kai-ink">
              {complaint.customerName}
            </p>
            <p className="text-xs text-kai-muted line-clamp-2">
              {complaint.description}
            </p>
          </div>
        </div>

        <div className="p-4 bg-kai-surface border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-kai-muted hover:text-kai-ink hover:bg-slate-200 rounded-xl transition cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirmDelete}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-xl transition shadow-card disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isLoading ? "Menghapus..." : "Hapus Keluhan"}
          </button>
        </div>
      </div>
    </div>
  );
}
