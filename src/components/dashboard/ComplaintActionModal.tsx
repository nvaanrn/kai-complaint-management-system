"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { ComplaintData, UserSummary, Role, VerificationResult } from "@/types/database";
import { MasterDataLists, EMPTY_MASTER_DATA, buildSelectOptions } from "@/lib/masterDataRules";

interface ComplaintActionModalProps {
  complaint: ComplaintData;
  currentUser: UserSummary;
  picList: UserSummary[];
  masterData?: MasterDataLists;
  onClose: () => void;
  onSaveAdminDetails: (data: {
    customerName: string;
    customerContact?: string;
    daopOrStation?: string;
    source: string;
    categoryId?: string;
    date: string;
    description: string;
    picId?: string | null;
  }) => Promise<void>;
  onUpdatePicProgress: (
    data: {
      correctiveAction: string;
      preventiveAction: string;
      proofImageUrl?: string | null;
      notes?: string;
    },
    submitForVerification: boolean
  ) => Promise<void>;
  onVerify: (result: VerificationResult, feedback: string, extraWorkingDays?: number) => Promise<void>;
  isAssignedToCurrentUser: (item: ComplaintData) => boolean;
  isLoading: boolean;
}

export default function ComplaintActionModal({
  complaint,
  currentUser,
  picList,
  masterData = EMPTY_MASTER_DATA,
  onClose,
  onSaveAdminDetails,
  onUpdatePicProgress,
  onVerify,
  isAssignedToCurrentUser,
  isLoading,
}: ComplaintActionModalProps) {
  // ESC key listener to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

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

  // State: Admin Fields
  const [adminCustomerName, setAdminCustomerName] = useState(complaint.customerName);
  const [adminCustomerContact, setAdminCustomerContact] = useState(complaint.customerContact || "");
  const [adminDaopOrStation, setAdminDaopOrStation] = useState(complaint.daopOrStation || "");
  const [adminSource, setAdminSource] = useState<string>(complaint.source || "");
  // Opsi: master aktif + nilai yang sedang dipakai keluhan ini (walau sudah nonaktif)
  const areaOptions = buildSelectOptions(masterData.areas, complaint.daopOrStation);
  const sourceOptions = buildSelectOptions(masterData.sources, complaint.source);
  // Kategori: hanya tampilkan yang aktif (+ kategori yang sedang dipakai walau nonaktif)
  const activeCategories = masterData.categories.filter((c) => c.isActive || c.id === complaint.categoryId);
  const [adminCategoryId, setAdminCategoryId] = useState<string>(complaint.categoryId || "");
  const [adminDate, setAdminDate] = useState(
    complaint.date ? new Date(complaint.date).toISOString().split("T")[0] : ""
  );
  const [adminDescription, setAdminDescription] = useState(complaint.description);
  const [adminPicId, setAdminPicId] = useState<string>(complaint.pic?.id || "");

  // State: PIC Fields
  const [picCorrectiveAction, setPicCorrectiveAction] = useState(complaint.correctiveAction || "");
  const [picPreventiveAction, setPicPreventiveAction] = useState(complaint.preventiveAction || "");
  const [picProofImageUrl, setPicProofImageUrl] = useState<string | null>(complaint.proofImageUrl || null);
  const [picNotes, setPicNotes] = useState(complaint.notes || "");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [adminError, setAdminError] = useState("");
  const [picFormError, setPicFormError] = useState("");

  // State: Verifier Fields
  const [verificationFeedback, setVerificationFeedback] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const [extraDays, setExtraDays] = useState("1");

  // Handle Image Upload
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setUploadError("Ukuran file melebihi batas maksimal 5MB.");
      return;
    }

    try {
      setUploadingImage(true);
      setUploadError("");
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengunggah foto bukti.");
      }

      setPicProofImageUrl(data.url);
    } catch (err: any) {
      setUploadError(err.message || "Gagal mengunggah gambar. Silakan coba lagi.");
    } finally {
      setUploadingImage(false);
    }
  };

  // Submit Admin Edit
  const handleSubmitAdmin = async () => {
    if (adminCustomerName.trim().length < 3) {
      setAdminError("Nama pelapor minimal 3 karakter.");
      return;
    }
    if (adminDescription.trim().length < 10) {
      setAdminError("Uraian keluhan minimal 10 karakter.");
      return;
    }
    if (!adminDaopOrStation) {
      setAdminError("Wilayah operasional wajib dipilih.");
      return;
    }
    if (!adminSource) {
      setAdminError("Sumber keluhan wajib dipilih.");
      return;
    }
    setAdminError("");
    await onSaveAdminDetails({
      customerName: adminCustomerName.trim(),
      customerContact: adminCustomerContact.trim() || undefined,
      daopOrStation: adminDaopOrStation,
      source: adminSource,
      categoryId: adminCategoryId || undefined,
      date: adminDate,
      description: adminDescription.trim(),
      picId: adminPicId ? adminPicId : null,
    });
  };

  // Submit PIC Progress
  const handleSubmitPic = async (submitForVerification: boolean) => {
    if (submitForVerification) {
      if (picCorrectiveAction.trim().length < 5) {
        setPicFormError("Tindakan perbaikan minimal 5 karakter sebelum diajukan ke Verifikator.");
        return;
      }
      if (picPreventiveAction.trim().length < 5) {
        setPicFormError("Tindakan pencegahan minimal 5 karakter sebelum diajukan ke Verifikator.");
        return;
      }
      if (!picProofImageUrl) {
        setPicFormError("Foto bukti hasil perbaikan wajib dilampirkan sebelum diajukan ke Verifikator.");
        return;
      }
    }
    setPicFormError("");
    await onUpdatePicProgress(
      {
        correctiveAction: picCorrectiveAction.trim(),
        preventiveAction: picPreventiveAction.trim(),
        proofImageUrl: picProofImageUrl,
        notes: picNotes.trim(),
      },
      submitForVerification
    );
  };

  // Submit Verifier Decision
  const handleVerifyDecision = async (result: VerificationResult) => {
    if (result === VerificationResult.REJECTED && !verificationFeedback.trim()) {
      setVerificationError("Alasan / catatan revisi wajib diisi jika menolak hasil penanganan.");
      return;
    }
    if (result === VerificationResult.REJECTED) {
      const days = Number(extraDays);
      if (!Number.isInteger(days) || days < 1 || days > 30) {
        setVerificationError("Tambahan waktu perbaikan wajib diisi (1 sampai 30 hari kerja) saat menolak.");
        return;
      }
      setVerificationError("");
      await onVerify(result, verificationFeedback.trim(), days);
      return;
    }
    setVerificationError("");
    await onVerify(result, verificationFeedback.trim());
  };

  const isAssigned = isAssignedToCurrentUser(complaint);
  const lastVerif = complaint.verifications && complaint.verifications.length > 0 ? complaint.verifications[0] : null;
  const isRejectedBefore = lastVerif?.result === VerificationResult.REJECTED;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="action-modal-title"
      className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-3 sm:p-4 bg-slate-900/60"
    >
      <div className="max-w-2xl w-full bg-white rounded-2xl shadow-modal border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col my-auto">
        {/* Modal Header */}
        <div className="p-5 sm:p-6 bg-kai-navy text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold bg-amber-400 text-slate-950 px-2 py-0.5 rounded inline-flex items-center gap-1">
                <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
                <span>Mode Eksekusi</span>
              </span>
              <span className="font-mono text-xs font-bold bg-blue-700 px-2.5 py-0.5 rounded text-white tabular-nums">
                {complaint.complaintNumber}
              </span>
              <span className="text-xs text-blue-100">
                {formatDate(complaint.date)}
              </span>
            </div>
            <h2 id="action-modal-title" className="text-base sm:text-lg font-bold mt-1.5 text-white truncate">
              {complaint.customerName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela aksi"
            className="min-w-[40px] min-h-[40px] rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Modal Body - Scrollable */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Timeline Siklus Hidup */}
          <div className="bg-kai-surface p-3.5 rounded-xl border border-slate-200">
            <span className="text-[11px] font-semibold text-kai-muted uppercase tracking-wider block mb-2">
              Status Alur Kerja:
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center text-xs font-semibold">
              <div className="p-1.5 rounded-lg bg-status-verified-bg text-status-verified-text border border-status-verified-border">
                1. Registrasi
              </div>
              <div
                className={`p-1.5 rounded-lg border ${
                  complaint.status !== "BELUM_DITANGANI"
                    ? "bg-status-progress-bg text-status-progress-text border-status-progress-border"
                    : "bg-slate-100 text-kai-subtle border-slate-200"
                }`}
              >
                2. Penanganan PIC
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
                4. Terverifikasi
              </div>
            </div>
          </div>

          {/* Alert Jika Ada Catatan Penolakan / Revisi Verifikator */}
          {isRejectedBefore && lastVerif && (
            <div role="alert" className="p-4 bg-status-overdue-bg border border-status-overdue-border rounded-xl space-y-1.5">
              <span className="text-xs font-bold text-status-overdue-text inline-flex items-center gap-1.5">
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span>Catatan Penolakan / Permintaan Revisi dari Verifikator:</span>
              </span>
              <p className="text-xs text-kai-ink bg-white p-2.5 rounded-lg border border-status-overdue-border leading-relaxed">
                &ldquo;{lastVerif.feedback}&rdquo;
              </p>
              <p className="text-[11px] text-status-overdue-text">
                Diverifikasi oleh: {lastVerif.verifier.name} &bull; {formatDate(lastVerif.verifiedAt)}
              </p>
            </div>
          )}

          {/* ======================================================== */}
          {/* SECTION 1: FORM ADMIN (EDIT DATA & PENUGASAN PIC)        */}
          {/* ======================================================== */}
          {currentUser.role === Role.ADMIN ? (
            complaint.status === "TERVERIFIKASI" ? (
              <div className="p-4 bg-status-verified-bg rounded-xl border border-status-verified-border text-xs text-status-verified-text space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  <span>Keluhan Terverifikasi &amp; Terkunci (Mode Baca Saja)</span>
                </div>
                <p className="text-xs text-kai-ink leading-relaxed">
                  Data registrasi dan penugasan telah disahkan secara resmi oleh Verifikator. Sesuai tata kelola data SIDOKPP KAI, keluhan yang telah berstatus Terverifikasi tidak dapat diubah melalui mekanisme edit biasa.
                </p>
                <div className="pt-2 text-kai-ink space-y-1 border-t border-status-verified-border text-xs">
                  <p><strong>Pelapor:</strong> {complaint.customerName} {complaint.customerContact ? `(${complaint.customerContact})` : ""}</p>
                  <p><strong>Daop / Stasiun:</strong> {complaint.daopOrStation || "-"}</p>
                  <p><strong>Uraian Keluhan:</strong> {complaint.description}</p>
                  <p><strong>Petugas PIC:</strong> {complaint.pic?.name || "Belum Ditugaskan"}</p>
                </div>
              </div>
            ) : (
            <div className="space-y-4 p-4 sm:p-5 bg-kai-navy-soft rounded-xl border border-blue-200">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-xs font-bold text-kai-navy uppercase tracking-wider inline-flex items-center gap-1.5">
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                  <span>Edit Data Registrasi &amp; Penugasan PIC</span>
                </h3>
                <span className="text-[11px] font-semibold text-kai-navy bg-white px-2.5 py-0.5 rounded border border-blue-200">
                  Kewenangan Admin
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="action-admin-name" className="block text-xs font-semibold text-kai-ink mb-1">
                    Nama Pelapor / Pengguna <span className="text-status-overdue-text">*</span>
                  </label>
                  <input
                    id="action-admin-name"
                    type="text"
                    required
                    value={adminCustomerName}
                    onChange={(e) => setAdminCustomerName(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl bg-white text-kai-ink focus:outline-none focus:ring-2 focus:ring-kai-navy"
                  />
                </div>

                <div>
                  <label htmlFor="action-admin-contact" className="block text-xs font-semibold text-kai-ink mb-1">
                    Kontak Pelapor / WhatsApp <span className="text-kai-subtle font-normal">(opsional)</span>
                  </label>
                  <input
                    id="action-admin-contact"
                    type="text"
                    placeholder="Contoh: 0812-3456-7890"
                    value={adminCustomerContact}
                    onChange={(e) => setAdminCustomerContact(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl bg-white text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="action-admin-daop" className="block text-xs font-semibold text-kai-ink mb-1">
                    Wilayah Operasional / Daop <span className="text-status-overdue-text">*</span>
                  </label>
                  <select
                    id="action-admin-daop"
                    value={adminDaopOrStation}
                    onChange={(e) => setAdminDaopOrStation(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl bg-white text-kai-ink focus:outline-none focus:ring-2 focus:ring-kai-navy"
                  >
                    <option value="">-- Pilih wilayah operasional --</option>
                    {areaOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="action-admin-source" className="block text-xs font-semibold text-kai-ink mb-1">
                    Sumber Keluhan <span className="text-status-overdue-text">*</span>
                  </label>
                  <select
                    id="action-admin-source"
                    value={adminSource}
                    onChange={(e) => setAdminSource(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl bg-white text-kai-ink focus:outline-none focus:ring-2 focus:ring-kai-navy"
                  >
                    {sourceOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Dropdown Kategori */}
              <div>
                <label htmlFor="action-admin-category" className="block text-xs font-semibold text-kai-ink mb-1">
                  Kategori Keluhan <span className="text-status-overdue-text">*</span>
                </label>
                <select
                  id="action-admin-category"
                  value={adminCategoryId}
                  onChange={(e) => setAdminCategoryId(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl bg-white text-kai-ink focus:outline-none focus:ring-2 focus:ring-kai-navy"
                >
                  <option value="">-- Pilih kategori keluhan --</option>
                  {activeCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                {adminCategoryId && adminCategoryId !== complaint.categoryId && (
                  <p className="text-[11px] text-status-new-text mt-1 inline-flex items-center gap-1">
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <span>Mengubah kategori akan menghitung ulang tenggat SLA dari awal (dari waktu keluhan dicatat).</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="action-admin-date" className="block text-xs font-semibold text-kai-ink mb-1">
                    Tanggal Pelaporan
                  </label>
                  <input
                    id="action-admin-date"
                    type="date"
                    value={adminDate}
                    onChange={(e) => setAdminDate(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl bg-white text-kai-ink focus:outline-none focus:ring-2 focus:ring-kai-navy"
                  />
                </div>

                <div>
                  <label htmlFor="action-admin-pic" className="block text-xs font-semibold text-kai-ink mb-1">
                    Tugaskan Petugas PIC
                  </label>
                  <select
                    id="action-admin-pic"
                    value={adminPicId}
                    onChange={(e) => setAdminPicId(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl bg-white text-kai-ink focus:outline-none focus:ring-2 focus:ring-kai-navy font-medium"
                  >
                    <option value="">-- Belum Ditugaskan --</option>
                    {picList
                      .filter((pic) => pic.role === Role.PIC)
                      .map((pic) => (
                        <option key={pic.id} value={pic.id}>
                          {pic.name} (PIC)
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="action-admin-description" className="block text-xs font-semibold text-kai-ink mb-1">
                  Deskripsi Keluhan Masuk <span className="text-status-overdue-text">*</span>
                </label>
                <textarea
                  id="action-admin-description"
                  rows={3}
                  required
                  value={adminDescription}
                  onChange={(e) => setAdminDescription(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl bg-white text-kai-ink focus:outline-none focus:ring-2 focus:ring-kai-navy resize-y"
                />
              </div>

              {adminError && (
                <div role="alert" className="p-2.5 bg-status-overdue-bg border border-status-overdue-border text-status-overdue-text text-xs rounded-xl font-medium">
                  {adminError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-200">
                <span className="text-xs text-kai-muted">
                  Status Saat Ini: <strong className="font-semibold text-kai-ink">{complaint.status}</strong>
                </span>
                <button
                  type="button"
                  disabled={isLoading || !adminCustomerName.trim() || !adminDescription.trim()}
                  onClick={handleSubmitAdmin}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-kai-navy hover:bg-kai-navy-hover rounded-xl transition cursor-pointer shadow-card disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isLoading ? "Menyimpan..." : "Simpan Perubahan Data & PIC"}
                </button>
              </div>
            </div>
            )
          ) : (
            /* Ringkasan Laporan untuk PIC / Verifikator */
            <div className="p-4 bg-kai-surface rounded-xl border border-slate-200 text-xs text-kai-muted leading-relaxed space-y-2">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2 flex-wrap gap-2">
                <div>
                  <span className="font-bold text-kai-ink text-sm">{complaint.customerName}</span>
                  {complaint.daopOrStation && (
                    <span className="text-[11px] text-kai-navy bg-kai-navy-soft px-2 py-0.5 rounded border border-blue-200 ml-2 font-semibold">
                      {complaint.daopOrStation}
                    </span>
                  )}
                </div>
                <span className="text-kai-muted">{complaint.source} &bull; {formatDate(complaint.date)}</span>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-kai-subtle uppercase tracking-wider block mb-1">
                  Uraian Masalah / Keluhan:
                </span>
                <p className="text-kai-ink whitespace-pre-wrap text-xs sm:text-sm">{complaint.description}</p>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* SECTION 2: FORM PIC (TINDAKAN PERBAIKAN & UPLOAD BUKTI)  */}
          {/* ======================================================== */}
          {currentUser.role === Role.PIC && (
            <div className="space-y-4 pt-2">
              {isAssigned ? (
                /* FORM AKTIF JIKA DITUGASKAN KE PIC INI */
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <h3 className="text-xs font-bold text-kai-ink uppercase tracking-wider">
                        Formulir Eksekusi Penanganan (PIC)
                      </h3>
                      <p className="text-xs text-status-verified-text font-medium inline-flex items-center gap-1 mt-0.5">
                        <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                        </svg>
                        <span>Keluhan ini ditugaskan kepada Anda.</span>
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-status-verified-text bg-status-verified-bg px-2.5 py-0.5 rounded border border-status-verified-border">
                      Tugas Anda
                    </span>
                  </div>

                  {/* Tindakan Perbaikan */}
                  <div>
                    <label htmlFor="action-pic-corrective" className="block text-xs font-semibold text-kai-ink mb-1">
                      Tindakan Perbaikan (Corrective Action) <span className="text-status-overdue-text font-bold">*</span>
                    </label>
                    <textarea
                      id="action-pic-corrective"
                      required
                      rows={3}
                      placeholder="Uraikan tindakan perbaikan langsung yang dilakukan..."
                      value={picCorrectiveAction}
                      onChange={(e) => setPicCorrectiveAction(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy resize-y bg-white"
                    />
                  </div>

                  {/* Tindakan Pencegahan */}
                  <div>
                    <label htmlFor="action-pic-preventive" className="block text-xs font-semibold text-kai-ink mb-1">
                      Tindakan Pencegahan (Preventive Action) <span className="text-status-overdue-text font-bold">*</span>
                    </label>
                    <textarea
                      id="action-pic-preventive"
                      required
                      rows={3}
                      placeholder="Uraikan tindakan pencegahan agar kendala tidak berulang..."
                      value={picPreventiveAction}
                      onChange={(e) => setPicPreventiveAction(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy resize-y bg-white"
                    />
                  </div>

                  {/* Unggah Foto Bukti */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label htmlFor="pic-action-upload" className="text-xs font-semibold text-kai-ink">
                        Unggah Foto Bukti Hasil Perbaikan <span className="text-status-overdue-text font-bold">*</span>
                      </label>
                      <span className="text-[11px] text-kai-subtle">PNG, JPG, WEBP &bull; Maks 5MB</span>
                    </div>

                    {uploadError && (
                      <div role="alert" className="p-2.5 mb-2 bg-status-overdue-bg border border-status-overdue-border text-status-overdue-text text-xs rounded-lg">
                        {uploadError}
                      </div>
                    )}

                    {picProofImageUrl ? (
                      <div className="p-3 bg-kai-surface border border-slate-200 rounded-xl space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-status-verified-text">
                            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                            </svg>
                            <span>Foto Bukti Terpasang</span>
                          </span>
                          <div className="flex items-center gap-3">
                            <a
                              href={picProofImageUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-kai-navy hover:underline font-semibold inline-flex items-center gap-1"
                            >
                              <span>Buka Penuh</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => setPicProofImageUrl(null)}
                              className="text-xs text-status-overdue-text hover:underline font-semibold cursor-pointer"
                            >
                              Ganti Foto
                            </button>
                          </div>
                        </div>
                        <div className="relative w-full max-h-48 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={picProofImageUrl}
                            alt="Foto Bukti Perbaikan"
                            className="w-full max-h-48 object-contain"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="border-2 border-dashed border-kai-border hover:border-kai-navy rounded-xl p-4 text-center bg-kai-surface hover:bg-kai-navy-soft transition">
                        <input
                          type="file"
                          id="pic-action-upload"
                          accept="image/png,image/jpeg,image/webp"
                          disabled={uploadingImage}
                          onChange={handleImageUpload}
                          className="hidden"
                        />
                        <label htmlFor="pic-action-upload" className="cursor-pointer block">
                          <svg className="w-7 h-7 mx-auto text-kai-subtle mb-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          <span className="text-xs font-semibold text-kai-navy block">
                            {uploadingImage ? "Sedang Mengunggah Foto..." : "Pilih / Ambil Foto Bukti Fisik"}
                          </span>
                          <span className="text-[11px] text-kai-muted block mt-0.5">
                            Wajib dilampirkan sebelum diajukan ke Verifikator
                          </span>
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Catatan Tambahan */}
                  <div>
                    <label htmlFor="action-pic-notes" className="block text-xs font-semibold text-kai-ink mb-1">
                      Catatan Tambahan Pelaksanaan <span className="text-kai-subtle font-normal">(opsional)</span>
                    </label>
                    <input
                      id="action-pic-notes"
                      type="text"
                      placeholder="Catatan pelaksanaan atau estimasi waktu..."
                      value={picNotes}
                      onChange={(e) => setPicNotes(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy bg-white"
                    />
                  </div>

                  {picFormError && (
                    <div role="alert" className="p-2.5 bg-status-overdue-bg border border-status-overdue-border rounded-xl text-xs text-status-overdue-text font-medium">
                      {picFormError}
                    </div>
                  )}

                  {/* Warning jika belum lengkap */}
                  {(!picCorrectiveAction.trim() || !picPreventiveAction.trim() || !picProofImageUrl) && (
                    <div className="p-3 bg-status-new-bg border border-status-new-border rounded-xl text-xs text-status-new-text flex items-center gap-2">
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <span>
                        Tindakan perbaikan, pencegahan, dan foto bukti fisik wajib diisi untuk mengajukan verifikasi.
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      disabled={isLoading || !picCorrectiveAction.trim()}
                      onClick={() => handleSubmitPic(false)}
                      className="min-h-[40px] px-4 py-2 text-xs font-semibold text-kai-ink bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {isLoading ? "Menyimpan..." : "Simpan Draf Tindakan"}
                    </button>

                    <button
                      type="button"
                      disabled={
                        isLoading ||
                        !picCorrectiveAction.trim() ||
                        !picPreventiveAction.trim() ||
                        !picProofImageUrl
                      }
                      onClick={() => handleSubmitPic(true)}
                      className="min-h-[40px] px-5 py-2 text-xs font-semibold text-white bg-kai-navy hover:bg-kai-navy-hover rounded-xl transition shadow-card cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {isLoading ? "Memproses..." : "Ajukan untuk Verifikasi"}
                    </button>
                  </div>
                </div>
              ) : (
                /* READ ONLY JIKA BUKAN DITUGASKAN KE PIC INI */
                <div className="p-4 bg-status-new-bg border border-status-new-border rounded-xl text-xs text-status-new-text space-y-1">
                  <div className="font-bold inline-flex items-center gap-1.5">
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span>Status Penugasan: {complaint.pic ? complaint.pic.name : "Belum Ditugaskan"}</span>
                  </div>
                  <p className="text-kai-ink leading-relaxed">
                    Anda dapat memantau tiket ini, namun pengisian tindakan perbaikan hanya dapat dilakukan oleh PIC yang ditunjuk resmi oleh Admin ({complaint.pic ? complaint.pic.name : "menunggu penunjukan Admin"}).
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ======================================================== */}
          {/* SECTION 3: HASIL PIC UNTUK NON-PIC (VERIFIKATOR/ADMIN)    */}
          {/* ======================================================== */}
          {currentUser.role !== Role.PIC && (
            <div className="space-y-3 pt-3 border-t border-slate-200">
              <span className="text-xs font-bold text-kai-ink uppercase tracking-wider block">
                Hasil Tindakan Penanganan PIC
              </span>

              <div className="space-y-2.5">
                <div className="p-3 bg-kai-surface rounded-xl border border-slate-200">
                  <span className="text-[11px] font-semibold text-kai-muted uppercase tracking-wider block">
                    Tindakan Perbaikan (Corrective Action)
                  </span>
                  <p className="text-xs text-kai-ink mt-1 whitespace-pre-wrap">
                    {complaint.correctiveAction || (
                      <span className="text-kai-subtle italic">Belum ada tindakan perbaikan dari PIC.</span>
                    )}
                  </p>
                </div>

                <div className="p-3 bg-kai-surface rounded-xl border border-slate-200">
                  <span className="text-[11px] font-semibold text-kai-muted uppercase tracking-wider block">
                    Tindakan Pencegahan (Preventive Action)
                  </span>
                  <p className="text-xs text-kai-ink mt-1 whitespace-pre-wrap">
                    {complaint.preventiveAction || (
                      <span className="text-kai-subtle italic">Belum ada tindakan pencegahan dari PIC.</span>
                    )}
                  </p>
                </div>

                {/* Foto Bukti */}
                <div className="p-3 bg-kai-surface rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-kai-muted uppercase tracking-wider block">
                      Foto Bukti Hasil Perbaikan
                    </span>
                    {complaint.proofImageUrl && (
                      <a
                        href={complaint.proofImageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-kai-navy hover:underline font-semibold inline-flex items-center gap-1"
                      >
                        <span>Lihat Penuh</span>
                      </a>
                    )}
                  </div>
                  {complaint.proofImageUrl ? (
                    <div className="relative w-full max-h-52 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={complaint.proofImageUrl}
                        alt="Bukti Perbaikan"
                        className="w-full max-h-52 object-contain"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-kai-subtle italic">
                      Belum ada foto bukti perbaikan yang diunggah.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* SECTION 4: PANEL KEPUTUSAN VERIFIKATOR                   */}
          {/* ======================================================== */}
          {currentUser.role === Role.VERIFIKATOR && complaint.status === "MENUNGGU_VERIFIKASI" && (
            <div className="space-y-3 bg-status-verify-bg p-4 rounded-xl border border-status-verify-border">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-xs font-bold text-status-verify-text uppercase tracking-wider inline-flex items-center gap-1.5">
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                  <span>Panel Keputusan Verifikasi</span>
                </h3>
                <span className="text-[11px] font-semibold text-status-verify-text bg-white px-2.5 py-0.5 rounded border border-status-verify-border">
                  Role Verifikator
                </span>
              </div>

              {verificationError && (
                <div role="alert" className="p-2.5 bg-status-overdue-bg border border-status-overdue-border text-status-overdue-text text-xs rounded-lg font-medium">
                  {verificationError}
                </div>
              )}

              <div>
                <label htmlFor="action-verif-feedback" className="block text-xs font-semibold text-kai-ink mb-1">
                  Hasil / Catatan Verifikasi <span className="text-status-overdue-text font-bold">* (Wajib jika menolak)</span>
                </label>
                <input
                  id="action-verif-feedback"
                  type="text"
                  placeholder="Ketik catatan mutu (misal: Sesuai standar mutu, atau alasan mengapa perbaikan ditolak)..."
                  value={verificationFeedback}
                  onChange={(e) => {
                    setVerificationFeedback(e.target.value);
                    if (verificationError) setVerificationError("");
                  }}
                  className="w-full min-h-[40px] px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl bg-white placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-purple-700 text-kai-ink"
                />
              </div>

              <div>
                <label htmlFor="action-verif-extra-days" className="block text-xs font-semibold text-kai-ink mb-1">
                  Tambahan Waktu Perbaikan (hari kerja) <span className="text-status-overdue-text font-bold">* (Wajib jika menolak)</span>
                </label>
                <input
                  id="action-verif-extra-days"
                  type="number"
                  min={1}
                  max={30}
                  step={1}
                  value={extraDays}
                  onChange={(e) => {
                    setExtraDays(e.target.value);
                    if (verificationError) setVerificationError("");
                  }}
                  className="w-32 min-h-[40px] px-3 py-2 text-xs sm:text-sm border border-kai-border rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-700 text-kai-ink tabular-nums"
                />
                <p className="text-[11px] text-kai-muted mt-1 leading-relaxed">
                  Waktu SLA berhenti saat ditolak. Tenggat baru dihitung dari saat penolakan ditambah hari kerja ini
                  (Sabtu, Minggu, dan hari libur tidak dihitung).
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleVerifyDecision(VerificationResult.REJECTED)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-status-overdue-text bg-status-overdue-bg hover:bg-rose-100 border border-status-overdue-border rounded-xl transition cursor-pointer disabled:opacity-45"
                >
                  Tolak (Perlu Revisi PIC)
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleVerifyDecision(VerificationResult.APPROVED)}
                  className="min-h-[40px] px-5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition shadow-card cursor-pointer disabled:opacity-45"
                >
                  {isLoading ? "Menyimpan..." : "Setujui & Verifikasi (Selesai)"}
                </button>
              </div>
            </div>
          )}

          {/* Histori Verifikasi Lengkap */}
          {complaint.verifications && complaint.verifications.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-slate-200">
              <span className="text-[11px] font-bold text-kai-muted uppercase tracking-wider block">
                Histori Keputusan Verifikasi:
              </span>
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
                      Verifikator: {v.verifier.name}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-kai-surface border-t border-slate-200 flex items-center justify-end shrink-0">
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
