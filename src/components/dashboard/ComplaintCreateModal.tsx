"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { UserSummary, Role } from "@/types/database";
import { MasterDataLists, buildSelectOptions, selectableCategories, formatSlaTarget } from "@/lib/masterDataRules";

interface ComplaintCreateModalProps {
  picList: UserSummary[];
  masterData: MasterDataLists;
  onClose: () => void;
  onSubmit: (data: {
    customerName: string;
    customerContact?: string;
    daopOrStation?: string;
    source: string;
    date: string;
    picId?: string;
    description: string;
    categoryId?: string;
  }) => Promise<void>;
  isLoading: boolean;
}
   // duplicate block removed

export default function ComplaintCreateModal({
  picList,
  masterData,
  onClose,
  onSubmit,
  isLoading,
}: ComplaintCreateModalProps) {
  // ESC key listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  // Pilihan dropdown berasal dari data master yang aktif (diatur Admin di Setting & Master Data)
  const areaOptions = buildSelectOptions(masterData.areas);
  const sourceOptions = buildSelectOptions(masterData.sources);
  const activeCategories = selectableCategories(masterData.categories);

  const [daopOrStation, setDaopOrStation] = useState<string>("");
  const [source, setSource] = useState<string>("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [picId, setPicId] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const selectedCategory = activeCategories.find((cat) => cat.id === categoryId);
  const [formError, setFormError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (customerName.trim().length < 3) {
      setFormError("Nama personil / pelapor minimal 3 karakter.");
      return;
    }
    if (description.trim().length < 10) {
      setFormError("Uraian keluhan pelanggan minimal 10 karakter.");
      return;
    }

    if (!daopOrStation) {
      setFormError("Wilayah operasional wajib dipilih.");
      return;
    }
    if (!categoryId) {
      setFormError("Kategori keluhan wajib dipilih.");
      return;
    }
    if (!source) {
      setFormError("Sumber keluhan wajib dipilih.");
      return;
    }

    setFormError("");
    await onSubmit({
      customerName: customerName.trim(),
      customerContact: customerContact.trim() || undefined,
      daopOrStation,
      source,
      date,
      picId: picId || undefined,
      description: description.trim(),
      categoryId: categoryId || undefined,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-modal-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="max-w-2xl w-full bg-white rounded-2xl shadow-modal border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col my-auto">
        {/* Pinned Header */}
        <div className="p-5 sm:p-6 bg-kai-navy text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Image
              src="/kai-logo.png"
              alt="Logo PT Kereta Api Indonesia (Persero)"
              width={80}
              height={28}
              className="h-7 w-auto bg-white p-1 rounded object-contain shrink-0"
              unoptimized
            />
            <div className="min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-100 block">
                Formulir Registrasi Keluhan Pelanggan
              </span>
              <h2 id="create-modal-title" className="text-base sm:text-lg font-bold text-white">
                Catat Keluhan Baru
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup formulir"
            className="min-w-[40px] min-h-[40px] rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
            {/* Nama Pelapor */}
            <div>
              <label
                htmlFor="create-customer-name"
                className="block text-xs font-semibold text-kai-ink mb-1.5"
              >
                Nama Personil / Pelapor <span className="text-status-overdue-text">*</span>
              </label>
              <input
                id="create-customer-name"
                type="text"
                required
                placeholder="Contoh: Budi Santoso (Penumpang KA Argo Parahyangan / Logistik)"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-kai-border rounded-xl focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy text-kai-ink bg-white placeholder:text-kai-subtle"
              />
            </div>

            {/* Kontak Pelapor */}
            <div>
              <label
                htmlFor="create-customer-contact"
                className="block text-xs font-semibold text-kai-ink mb-1.5"
              >
                Kontak Pelapor / WhatsApp{" "}
                <span className="text-kai-subtle font-normal">(opsional)</span>
              </label>
              <input
                id="create-customer-contact"
                type="text"
                placeholder="Contoh: 0812-3456-7890"
                value={customerContact}
                onChange={(e) => setCustomerContact(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-kai-border rounded-xl focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy text-kai-ink bg-white placeholder:text-kai-subtle"
              />
            </div>

            {/* Wilayah / Daop & Kategori */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="create-daop"
                  className="block text-xs font-semibold text-kai-ink mb-1.5"
                >
                  Wilayah Operasional / Daop <span className="text-status-overdue-text">*</span>
                </label>
                <select
                  id="create-daop"
                  required
                  value={daopOrStation}
                  onChange={(e) => setDaopOrStation(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-kai-border rounded-xl focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy text-kai-ink bg-white"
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
                <label
                  htmlFor="create-category"
                  className="block text-xs font-semibold text-kai-ink mb-1.5"
                >
                  Kategori Keluhan <span className="text-status-overdue-text">*</span>
                </label>
                <select
                  id="create-category"
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-kai-border rounded-xl focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy text-kai-ink bg-white"
                >
                  <option value="">-- Pilih kategori keluhan --</option>
                  {activeCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                {selectedCategory && (
                  <p className="text-[11px] text-kai-muted mt-1">
                    Target SLA kategori ini: {formatSlaTarget(selectedCategory.slaHours)}.
                  </p>
                )}
              </div>
            </div>

            {/* Sumber Keluhan & Tanggal Pelaporan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="create-source"
                  className="block text-xs font-semibold text-kai-ink mb-1.5"
                >
                  Sumber / Saluran Keluhan <span className="text-status-overdue-text">*</span>
                </label>
                <select
                  id="create-source"
                  required
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-kai-border rounded-xl focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy text-kai-ink bg-white"
                >
                  <option value="">-- Pilih sumber keluhan --</option>
                  {sourceOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="create-date"
                  className="block text-xs font-semibold text-kai-ink mb-1.5"
                >
                  Tanggal Pelaporan
                </label>
                <input
                  id="create-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-kai-border rounded-xl focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy text-kai-ink bg-white"
                />
              </div>
            </div>

            {/* Tugaskan PIC */}
            <div>
              <label
                htmlFor="create-pic"
                className="block text-xs font-semibold text-kai-ink mb-1.5"
              >
                Tugaskan Petugas PIC{" "}
                <span className="text-kai-subtle font-normal">(opsional)</span>
              </label>
              <select
                id="create-pic"
                value={picId}
                onChange={(e) => setPicId(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-kai-border rounded-xl focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy text-kai-ink bg-white"
              >
                <option value="">-- Belum Ditugaskan (Pilih Nanti) --</option>
                {picList
                  .filter((pic) => pic.role === Role.PIC)
                  .map((pic) => (
                    <option key={pic.id} value={pic.id}>
                      {pic.name} (PIC)
                    </option>
                  ))}
              </select>
            </div>

            {/* Uraian Keluhan */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="create-description"
                  className="block text-xs font-semibold text-kai-ink"
                >
                  Uraian Lengkap Keluhan / Masalah <span className="text-status-overdue-text">*</span>
                </label>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border tabular-nums ${
                    description.trim().length === 0
                      ? "bg-status-overdue-bg text-status-overdue-text border-status-overdue-border"
                      : "bg-status-verified-bg text-status-verified-text border-status-verified-border"
                  }`}
                >
                  {description.trim().length === 0
                    ? "Wajib Diisi"
                    : `${description.trim().length} karakter`}
                </span>
              </div>
              <textarea
                id="create-description"
                required
                rows={4}
                placeholder="Tuliskan secara lengkap rincian kendala fasilitas, layanan kereta, atau pelayanan pelanggan yang perlu diperbaiki..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-kai-border rounded-xl focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy text-kai-ink bg-white placeholder:text-kai-subtle resize-y"
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="p-3 bg-status-overdue-bg border border-status-overdue-border text-status-overdue-text text-xs rounded-xl font-medium"
              >
                {formError}
              </div>
            )}
          </div>

          {/* Pinned Footer */}
          <div className="p-4 sm:p-5 bg-kai-surface border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <span className="text-xs text-kai-muted hidden sm:inline">
              Pastikan nama pelapor dan uraian masalah terisi lengkap.
            </span>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 py-2 text-xs font-semibold text-kai-muted hover:text-kai-ink hover:bg-slate-200 rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={
                  isLoading ||
                  !description.trim() ||
                  !customerName.trim() ||
                  !source ||
                  !daopOrStation ||
                  !categoryId
                }
                className="min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-kai-navy hover:bg-kai-navy-hover rounded-xl transition shadow-card disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer inline-flex items-center gap-1.5"
              >
                {isLoading ? "Menyimpan Data..." : "Simpan Keluhan"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
