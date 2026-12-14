"use client";

import React, { useEffect } from "react";
import Image from "next/image";
import { ComplaintData, VerificationResult } from "@/types/database";
import { evaluateComplaintSla, formatSlaDateWib } from "@/lib/slaStatus";
import StatusBadge, { SlaBadge } from "./StatusBadge";

interface ComplaintDetailModalProps {
  complaint: ComplaintData;
  onClose: () => void;
  onOpenEditMode: (complaint: ComplaintData) => void;
  isReadOnly?: boolean;
  holidayKeys?: readonly string[];
}

export default function ComplaintDetailModal({
  complaint,
  onClose,
  onOpenEditMode,
  isReadOnly = false,
  holidayKeys,
}: ComplaintDetailModalProps) {
  const sla = evaluateComplaintSla(complaint, { holidays: holidayKeys });
  // ESC key listener to close modal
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
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "-";
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-3 sm:p-4 bg-slate-900/60"
    >
      <div className="max-w-2xl w-full bg-white rounded-2xl shadow-modal border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col my-auto">
        {/* Modal Header */}
        <div className="p-5 sm:p-6 bg-kai-navy text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Image
              src="/kai-logo.png"
              alt="Logo PT Kereta Api Indonesia (Persero)"
              width={64}
              height={22}
              className="h-6 w-auto bg-white p-1 rounded object-contain shrink-0"
              unoptimized
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold bg-blue-700 px-2.5 py-0.5 rounded text-white tabular-nums">
                  {complaint.complaintNumber}
                </span>
                <span className="text-xs text-blue-100">
                  {formatDate(complaint.date)}
                </span>
              </div>
              <h2 id="detail-modal-title" className="text-base font-bold mt-1 text-white truncate">
                Detail Keluhan: {complaint.customerName}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela detail"
            className="min-w-[40px] min-h-[40px] rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Modal Body - Scrollable */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Status Bar */}
          <div className="p-4 bg-kai-surface rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-kai-muted font-medium">Status:</span>
              <StatusBadge
                status={complaint.status}
                verifications={complaint.verifications}
                reopenRequests={complaint.reopenRequests}
              />
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-kai-muted">Saluran:</span>
              <span className="font-semibold text-kai-ink bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                {complaint.source}
              </span>
            </div>
          </div>

          {/* Informasi SLA & Tenggat Penanganan */}
          <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-kai-muted uppercase tracking-wider">
                  Informasi SLA &amp; Tenggat Penanganan
                </span>
                {complaint.complaintCategory?.name && (
                  <span className="text-[11px] font-semibold text-kai-navy bg-kai-navy-soft px-2 py-0.5 rounded border border-blue-200">
                    {complaint.complaintCategory.name}
                  </span>
                )}
              </div>
              <SlaBadge status={sla.status} label={sla.statusLabel} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg bg-kai-surface border border-slate-200">
                <span className="text-[10px] font-semibold text-kai-subtle uppercase block">
                  Target SLA
                </span>
                <span className="font-bold text-kai-ink mt-0.5 block">
                  {sla.targetLabel}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-kai-surface border border-slate-200">
                <span className="text-[10px] font-semibold text-kai-subtle uppercase block">
                  Tenggat Awal
                </span>
                <span className="font-semibold text-kai-ink mt-0.5 block text-[11px] tabular-nums">
                  {sla.initialDeadlineLabel}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-kai-surface border border-slate-200">
                <span className="text-[10px] font-semibold text-kai-subtle uppercase block">
                  Tenggat Efektif
                </span>
                <span
                  className={`font-bold mt-0.5 block text-[11px] tabular-nums ${
                    sla.isExtended ? "text-kai-navy" : "text-kai-ink"
                  }`}
                >
                  {sla.effectiveDeadlineLabel}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-kai-surface border border-slate-200">
                <span className="text-[10px] font-semibold text-kai-subtle uppercase block">
                  Jumlah Penolakan
                </span>
                <span
                  className={`font-bold mt-0.5 block tabular-nums ${
                    sla.rejectionCount > 0 ? "text-status-overdue-text" : "text-kai-ink"
                  }`}
                >
                  {sla.rejectionCount} kali
                </span>
              </div>
            </div>

            {complaint.slaExtensions && complaint.slaExtensions.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-1">
                <span className="text-[11px] font-bold text-kai-muted uppercase tracking-wider block">
                  Riwayat Perpanjangan SLA:
                </span>
                <ul className="space-y-1 text-[11px] text-kai-muted">
                  {complaint.slaExtensions.map((ext) => (
                    <li key={ext.id} className="flex items-center justify-between gap-2 flex-wrap">
                      <span>
                        Ditolak {formatSlaDateWib(ext.rejectedAt)} (+{ext.extraWorkingDays} hari kerja)
                      </span>
                      <span className="font-mono font-semibold text-kai-ink tabular-nums">
                        Tenggat baru: {formatSlaDateWib(ext.newDeadline)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Lifecycle Timeline */}
          <div className="bg-kai-surface p-3.5 rounded-xl border border-slate-200">
            <span className="text-[11px] font-semibold text-kai-muted uppercase tracking-wider block mb-2">
              Siklus Hidup Tiket:
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center text-xs font-semibold">
              <div className="p-1.5 rounded-lg bg-status-verified-bg text-status-verified-text border border-status-verified-border">
                1. Dicatat
              </div>
              <div
                className={`p-1.5 rounded-lg border ${
                  complaint.status !== "BELUM_DITANGANI"
                    ? "bg-status-progress-bg text-status-progress-text border-status-progress-border"
                    : "bg-slate-100 text-kai-subtle border-slate-200"
                }`}
              >
                2. PIC
              </div>
              <div
                className={`p-1.5 rounded-lg border ${
                  complaint.status === "MENUNGGU_VERIFIKASI" || complaint.status === "TERVERIFIKASI"
                    ? "bg-status-verify-bg text-status-verify-text border-status-verify-border"
                    : "bg-slate-100 text-kai-subtle border-slate-200"
                }`}
              >
                3. Verifikasi
              </div>
              <div
                className={`p-1.5 rounded-lg border ${
                  complaint.status === "TERVERIFIKASI"
                    ? "bg-status-verified-bg text-status-verified-text border-status-verified-border"
                    : "bg-slate-100 text-kai-subtle border-slate-200"
                }`}
              >
                4. Selesai
              </div>
            </div>
          </div>

          {/* Pelapor & PIC Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Pelapor */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-kai-muted uppercase tracking-wider block">
                  Nama Pelapor / Pengguna
                </span>
                {complaint.daopOrStation && (
                  <span className="text-[11px] font-semibold text-kai-navy bg-kai-navy-soft px-2 py-0.5 rounded border border-blue-200 truncate max-w-[160px]">
                    {complaint.daopOrStation}
                  </span>
                )}
              </div>
              <p className="text-sm font-bold text-kai-ink">{complaint.customerName}</p>

              <div>
                <span className="text-[11px] text-kai-muted font-medium block">Kontak / WhatsApp:</span>
                {complaint.customerContact ? (
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="font-mono text-xs text-kai-ink font-semibold tabular-nums">
                      {complaint.customerContact}
                    </span>
                    <a
                      href={`https://wa.me/${complaint.customerContact.replace(/[^0-9]/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      title="Hubungi pelapor melalui WhatsApp"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-status-verified-text bg-status-verified-bg px-2 py-0.5 rounded border border-status-verified-border hover:bg-emerald-100 transition"
                    >
                      <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                      </svg>
                      <span>Chat WA</span>
                    </a>
                  </div>
                ) : (
                  <span className="text-xs text-kai-subtle italic">Kontak tidak dicantumkan</span>
                )}
              </div>

              <p className="text-[11px] text-kai-muted pt-1.5 border-t border-slate-200">
                Tanggal Laporan: {formatDate(complaint.date)}
              </p>
            </div>

            {/* Petugas PIC */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
              <span className="text-[11px] font-bold text-kai-muted uppercase tracking-wider block">
                Petugas PIC Penanggung Jawab
              </span>
              {complaint.pic ? (
                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-kai-ink">{complaint.pic.name}</p>
                  <p className="text-xs text-kai-muted tabular-nums">
                    NIPP {complaint.pic.nipp} &bull; ({complaint.pic.role})
                  </p>
                  {complaint.submittedAt && (
                    <p className="text-[11px] text-status-verify-text bg-status-verify-bg border border-status-verify-border px-2 py-0.5 rounded inline-block font-medium">
                      Diajukan Verifikasi: {formatDate(complaint.submittedAt)}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs font-semibold text-status-new-text bg-status-new-bg px-2.5 py-1 rounded-md border border-status-new-border inline-block">
                  Belum ditugaskan PIC
                </p>
              )}
            </div>
          </div>

          {/* Deskripsi Masalah */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-kai-muted uppercase tracking-wider block">
              Uraian Lengkap Masalah / Keluhan:
            </span>
            <div className="p-4 bg-kai-surface rounded-xl border border-slate-200 text-xs sm:text-sm text-kai-ink leading-relaxed whitespace-pre-wrap font-sans">
              {complaint.description}
            </div>
          </div>

          {/* Hasil Penanganan PIC */}
          <div className="space-y-3 pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold text-kai-ink uppercase tracking-wider block">
                Hasil Tindakan Penanganan PIC
              </span>
              {complaint.submittedAt && (
                <span className="text-[11px] text-kai-muted font-mono tabular-nums">
                  Waktu Submit: {formatDate(complaint.submittedAt)}
                </span>
              )}
            </div>

            <div className="space-y-3">
              <div className="p-3.5 rounded-xl border border-slate-200 bg-kai-surface space-y-1">
                <span className="text-[11px] font-bold text-kai-ink">
                  Tindakan Perbaikan (Corrective Action):
                </span>
                <p className="text-xs text-kai-ink leading-relaxed whitespace-pre-wrap">
                  {complaint.correctiveAction || (
                    <span className="text-kai-subtle italic">Belum ada tindakan perbaikan yang dicatat oleh PIC.</span>
                  )}
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 bg-kai-surface space-y-1">
                <span className="text-[11px] font-bold text-kai-ink">
                  Tindakan Pencegahan (Preventive Action):
                </span>
                <p className="text-xs text-kai-ink leading-relaxed whitespace-pre-wrap">
                  {complaint.preventiveAction || (
                    <span className="text-kai-subtle italic">Belum ada tindakan pencegahan yang dicatat.</span>
                  )}
                </p>
              </div>

              {/* Foto Bukti */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-kai-surface space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-kai-ink">
                    Foto Bukti Hasil Perbaikan:
                  </span>
                  {complaint.proofImageUrl && (
                    <a
                      href={complaint.proofImageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-kai-navy hover:underline font-semibold inline-flex items-center gap-1"
                    >
                      <span>Buka Ukuran Penuh</span>
                      <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                    </a>
                  )}
                </div>
                {complaint.proofImageUrl ? (
                  <div className="relative w-full max-h-56 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={complaint.proofImageUrl}
                      alt="Foto Bukti Hasil Perbaikan"
                      className="w-full max-h-56 object-contain"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-kai-subtle italic">
                    Belum ada foto bukti hasil perbaikan yang diunggah.
                  </p>
                )}
              </div>

              {complaint.notes && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-kai-surface space-y-1">
                  <span className="text-[11px] font-bold text-kai-ink">
                    Catatan Tambahan:
                  </span>
                  <p className="text-xs text-kai-ink leading-relaxed">
                    {complaint.notes}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Riwayat Verifikasi */}
          <div className="space-y-2 pt-3 border-t border-slate-200">
            <span className="text-[11px] font-bold text-kai-muted uppercase tracking-wider block">
              Riwayat Verifikasi:
            </span>
            {complaint.verifications && complaint.verifications.length > 0 ? (
              <div className="space-y-2">
                {complaint.verifications.map((v) => (
                  <div
                    key={v.id}
                    className={`p-3 rounded-xl border text-xs ${
                      v.result === VerificationResult.APPROVED
                        ? "bg-status-verified-bg border-status-verified-border"
                        : "bg-status-overdue-bg border-status-overdue-border"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          v.result === VerificationResult.APPROVED
                            ? "text-status-verified-text"
                            : "text-status-overdue-text"
                        }`}
                      >
                        {v.result === VerificationResult.APPROVED ? (
                          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                          </svg>
                        ) : (
                          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                          </svg>
                        )}
                        <span>{v.result === VerificationResult.APPROVED ? "Disetujui" : "Ditolak"}</span>
                      </span>
                      <span className="text-[11px] text-kai-muted font-mono tabular-nums">
                        {formatDate(v.verifiedAt)}
                      </span>
                    </div>
                    {v.feedback && (
                      <p className="mt-1.5 text-kai-ink bg-white p-2 rounded-lg border border-slate-200">
                        &ldquo;{v.feedback}&rdquo;
                      </p>
                    )}
                    <p className="text-[11px] text-kai-muted mt-1">
                      Verifikator: {v.verifier.name} ({v.verifier.role})
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl border border-slate-200 bg-kai-surface text-xs text-kai-subtle italic">
                Belum ada catatan verifikasi untuk tiket ini.
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-kai-surface border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {complaint.status === "TERVERIFIKASI" ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-status-verified-text bg-status-verified-bg border border-status-verified-border px-3 py-1.5 rounded-lg font-semibold">
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <span>Terverifikasi &amp; Terkunci</span>
            </span>
          ) : isReadOnly ? (
            <span className="text-xs text-kai-muted italic px-2 py-1">
              Mode Baca Saja
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEditMode(complaint);
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-kai-navy bg-kai-navy-soft hover:bg-blue-100 border border-blue-200 rounded-xl transition cursor-pointer"
            >
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
              <span>Buka Tindak Lanjut / Edit</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-kai-muted hover:text-kai-ink hover:bg-slate-200 rounded-xl transition cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
