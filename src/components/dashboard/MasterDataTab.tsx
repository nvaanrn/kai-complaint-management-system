"use client";

import React, { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import HolidayManager from "./HolidayManager";
import MasterDataImportModal from "./MasterDataImportModal";
import { HolidayItem } from "@/lib/holidayRules";
import {
  createMasterItem,
  updateMasterItem,
  deleteMasterItem,
} from "@/app/actions/masterData";
import {
  MasterDataLists,
  MasterItem,
  MasterKind,
  MASTER_LABELS,
  MASTER_NAME_MAX_LENGTH,
  SLA_DAYS_MIN,
  SLA_DAYS_MAX,
  formatSlaTarget,
  hoursToDays,
  isProtectedMasterItem,
} from "@/lib/masterDataRules";

interface MasterDataTabProps {
  masterData: MasterDataLists;
  holidays?: HolidayItem[];
  onNotify: (message: string, type?: "success" | "error") => void;
}

const TABS: { kind: MasterKind; key: keyof MasterDataLists }[] = [
  { kind: "area", key: "areas" },
  { kind: "category", key: "categories" },
  { kind: "source", key: "sources" },
];

export default function MasterDataTab({ masterData, holidays = [], onNotify }: MasterDataTabProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [kind, setKind] = useState<MasterKind>("area");
  const [showHolidays, setShowHolidays] = useState(false);
  const [form, setForm] = useState<{ mode: "create" | "edit"; item?: MasterItem } | null>(null);
  const [name, setName] = useState("");
  const [slaDays, setSlaDays] = useState("1");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<MasterItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);

  const refresh = () => startTransition(() => router.refresh());
  const activeTab = TABS.find((t) => t.kind === kind) ?? TABS[0];
  const items = masterData[activeTab.key];

  const openCreate = () => {
    setName("");
    setSlaDays("1");
    setDescription("");
    setFormError("");
    setForm({ mode: "create" });
  };

  const openEdit = (item: MasterItem) => {
    setName(item.name);
    setSlaDays(String(hoursToDays(item.slaHours ?? 24)));
    setDescription(item.description ?? "");
    setFormError("");
    setForm({ mode: "edit", item });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setFormError("");
    try {
      const payload =
        kind === "category"
          ? { name, slaDays: Number(slaDays), description }
          : { name };
      const res =
        form.mode === "create"
          ? await createMasterItem(kind, payload)
          : await updateMasterItem(kind, form.item!.id, payload);

      if (!res.success) {
        setFormError(res.error || "Gagal menyimpan data.");
        return;
      }
      onNotify(res.message || "Data berhasil disimpan.");
      setForm(null);
      refresh();
    } catch (err: any) {
      setFormError(err?.message || "Terjadi kesalahan sistem.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: MasterItem) => {
    const res = await updateMasterItem(kind, item.id, { isActive: !item.isActive });
    if (!res.success) {
      onNotify(res.error || "Gagal mengubah status.", "error");
      return;
    }
    onNotify(item.isActive ? "Data dinonaktifkan." : "Data diaktifkan kembali.");
    refresh();
  };

  const handleConfirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const res = await deleteMasterItem(kind, toDelete.id);
      if (!res.success) {
        onNotify(res.error || "Gagal menghapus data.", "error");
        return;
      }
      onNotify(res.message || "Data berhasil dihapus.");
      setToDelete(null);
      refresh();
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { exportMasterDataToExcel } = await import("@/lib/exportAdminExcel");
      await exportMasterDataToExcel(masterData, holidays);
      onNotify("Master Data berhasil diekspor ke Excel (.xlsx).");
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Gagal mengekspor Master Data ke Excel.",
        "error"
      );
    } finally {
      setExporting(false);
    }
  };

  const inputClass =
    "w-full min-h-[42px] px-3.5 py-2 text-sm border border-kai-border rounded-xl focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy text-kai-ink bg-white placeholder:text-kai-subtle";

  useEffect(() => {
    const hasOpenModal = Boolean(form || toDelete);
    if (!hasOpenModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (toDelete && !deleting) setToDelete(null);
      else if (form && !saving) setForm(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [form, saving, toDelete, deleting]);

  return (
    <div className="space-y-5">
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-kai-ink tracking-tight">
            Setting &bull; Master Data
          </h1>
          <p className="text-xs sm:text-sm text-kai-muted mt-0.5">
            Kelola isi pilihan (dropdown) pada form keluhan dan daftar hari libur untuk SLA. Data yang sudah dipakai keluhan tidak
            dihapus permanen, tetapi dinonaktifkan agar riwayat tetap utuh. Daftar PIC mengikuti
            akun pengguna berperan PIC dan dikelola di menu Manajemen User.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            title="Impor Master Data dari file Excel (.xlsx) dengan pratinjau"
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-kai-navy bg-kai-navy-soft hover:bg-blue-100 border border-blue-200 rounded-xl transition cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            <span>Impor Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting}
            title="Unduh seluruh Master Data (Wilayah, Kategori, Sumber, dan Hari Libur) ke Excel (.xlsx)"
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-status-verified-text bg-status-verified-bg hover:bg-emerald-100 border border-status-verified-border rounded-xl transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>{exporting ? "Mengekspor..." : "Ekspor Excel"}</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-kai-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {TABS.map((t) => {
              const isActive = !showHolidays && kind === t.kind;
              return (
                <button
                  key={t.kind}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setKind(t.kind);
                    setShowHolidays(false);
                  }}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                    isActive
                      ? "bg-kai-navy text-white border-kai-navy shadow-card"
                      : "bg-white text-kai-muted border-slate-200 hover:bg-slate-100 hover:text-kai-ink"
                  }`}
                >
                  {MASTER_LABELS[t.kind]}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={showHolidays}
              onClick={() => setShowHolidays(true)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                showHolidays
                  ? "bg-kai-navy text-white border-kai-navy shadow-card"
                  : "bg-white text-kai-muted border-slate-200 hover:bg-slate-100 hover:text-kai-ink"
              }`}
            >
              Hari Libur
            </button>
          </div>
          {!showHolidays && (
            <button
              type="button"
              onClick={openCreate}
              className="min-h-[38px] px-4 py-2 text-xs font-semibold text-white bg-kai-navy hover:bg-kai-navy-hover rounded-xl transition shadow-card cursor-pointer self-start sm:self-auto"
            >
              + Tambah {MASTER_LABELS[kind]}
            </button>
          )}
        </div>

        {showHolidays ? (
          <HolidayManager holidays={holidays} onNotify={onNotify} />
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-kai-surface text-kai-muted uppercase tracking-wider text-[11px] font-semibold border-b border-slate-200">
              <tr>
                <th scope="col" className="px-4 py-3">Nama</th>
                {kind === "category" && <th scope="col" className="px-4 py-3">Target SLA</th>}
                <th scope="col" className="px-4 py-3 text-right">Dipakai</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.length === 0 && (
                <tr>
                  <td colSpan={kind === "category" ? 5 : 4} className="px-4 py-8 text-center text-kai-muted">
                    Belum ada data. Klik tombol tambah untuk membuat data pertama.
                  </td>
                </tr>
              )}
              {items.map((item) => {
                const locked = isProtectedMasterItem(kind, item.name);
                return (
                  <tr key={item.id} className="hover:bg-kai-surface">
                    <td className="px-4 py-3 font-semibold text-kai-ink">
                      {item.name}
                      {locked && (
                        <span className="ml-2 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-status-new-bg text-status-new-text border border-status-new-border">
                          Bawaan sistem
                        </span>
                      )}
                      {kind === "category" && item.description && (
                        <p className="text-[11px] font-normal text-kai-muted mt-0.5">{item.description}</p>
                      )}
                    </td>
                    {kind === "category" && (
                      <td className="px-4 py-3 text-kai-ink tabular-nums">{formatSlaTarget(item.slaHours)}</td>
                    )}
                    <td className="px-4 py-3 text-kai-muted text-right tabular-nums">{item.usageCount} keluhan</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                          item.isActive
                            ? "bg-status-verified-bg text-status-verified-text border-status-verified-border"
                            : "bg-slate-100 text-kai-muted border-slate-200"
                        }`}
                      >
                        {item.isActive ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="min-h-[34px] px-3 py-1 rounded-lg border border-kai-border text-kai-ink hover:bg-slate-100 font-medium cursor-pointer"
                        >
                          Ubah
                        </button>
                        {!locked && (
                          <button
                            type="button"
                            onClick={() => handleToggleActive(item)}
                            disabled={isPending}
                            className="min-h-[34px] px-3 py-1 rounded-lg border border-kai-border text-kai-ink hover:bg-slate-100 font-medium cursor-pointer disabled:opacity-45"
                          >
                            {item.isActive ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        )}
                        {!locked && (
                          <button
                            type="button"
                            onClick={() => setToDelete(item)}
                            className="min-h-[34px] px-3 py-1 rounded-lg border border-status-overdue-border bg-status-overdue-bg text-status-overdue-text hover:bg-rose-100 font-medium cursor-pointer"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Modal tambah / ubah */}
      {form && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="master-form-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md bg-white rounded-2xl shadow-modal border border-slate-200 p-6 space-y-4"
          >
            <h2 id="master-form-modal-title" className="text-base font-bold text-kai-ink">
              {form.mode === "create" ? "Tambah" : "Ubah"} {MASTER_LABELS[kind]}
            </h2>

            {formError && (
              <div
                role="alert"
                className="p-3 bg-status-overdue-bg border border-status-overdue-border text-status-overdue-text text-xs rounded-xl font-medium"
              >
                {formError}
              </div>
            )}

            <div>
              <label
                htmlFor="master-form-name"
                className="block text-xs font-semibold text-kai-ink mb-1.5"
              >
                Nama <span className="text-status-overdue-text">*</span>
              </label>
              <input
                id="master-form-name"
                type="text"
                value={name}
                maxLength={MASTER_NAME_MAX_LENGTH}
                disabled={form.mode === "edit" && !!form.item && isProtectedMasterItem(kind, form.item.name)}
                onChange={(e) => setName(e.target.value)}
                className={`${inputClass} disabled:bg-slate-100 disabled:text-kai-muted`}
                autoFocus
              />
            </div>

            {kind === "category" && (
              <>
                <div>
                  <label
                    htmlFor="master-form-sla"
                    className="block text-xs font-semibold text-kai-ink mb-1.5"
                  >
                    Target SLA (hari kerja) <span className="text-status-overdue-text">*</span>
                  </label>
                  <input
                    id="master-form-sla"
                    type="number"
                    min={SLA_DAYS_MIN}
                    max={SLA_DAYS_MAX}
                    step={1}
                    value={slaDays}
                    onChange={(e) => setSlaDays(e.target.value)}
                    className={`${inputClass} tabular-nums`}
                  />
                  <p className="text-[11px] text-kai-muted mt-1 leading-relaxed">
                    Satu hari kerja = 24 jam. Sabtu, Minggu, dan hari libur tidak dihitung. Perubahan target hanya
                    berlaku untuk keluhan baru; keluhan lama tetap memakai target saat dicatat.
                  </p>
                </div>
                <div>
                  <label
                    htmlFor="master-form-desc"
                    className="block text-xs font-semibold text-kai-ink mb-1.5"
                  >
                    Deskripsi <span className="text-kai-subtle font-normal">(opsional)</span>
                  </label>
                  <textarea
                    id="master-form-desc"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className={`${inputClass} resize-y`}
                  />
                </div>
              </>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-kai-muted hover:text-kai-ink hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="min-h-[40px] px-5 py-2 text-xs font-semibold text-white bg-kai-navy hover:bg-kai-navy-hover rounded-xl transition shadow-card disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                {saving ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal konfirmasi hapus */}
      {toDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="master-delete-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-modal border border-slate-200 p-6 space-y-4">
            <h2 id="master-delete-modal-title" className="text-base font-bold text-kai-ink">
              Hapus &ldquo;{toDelete.name}&rdquo;?
            </h2>
            <p className="text-xs text-kai-muted leading-relaxed">
              {toDelete.usageCount > 0
                ? `Data ini sudah dipakai ${toDelete.usageCount} keluhan, sehingga tidak akan dihapus permanen. Sistem hanya menonaktifkannya: tidak muncul lagi di form baru, tetapi riwayat keluhan tetap utuh.`
                : "Data ini belum pernah dipakai keluhan, sehingga akan dihapus permanen."}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setToDelete(null)}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-kai-muted hover:text-kai-ink hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="min-h-[40px] px-5 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-xl transition shadow-card disabled:opacity-45 cursor-pointer"
              >
                {deleting ? "Memproses..." : toDelete.usageCount > 0 ? "Nonaktifkan" : "Hapus Permanen"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal impor Excel Master Data */}
      {isImportOpen && (
        <MasterDataImportModal
          masterData={masterData}
          holidays={holidays}
          fallbackKind={showHolidays ? "holiday" : kind}
          onClose={() => setIsImportOpen(false)}
          onImported={(message) => {
            setIsImportOpen(false);
            onNotify(message);
            refresh();
          }}
        />
      )}
    </div>
  );
}
