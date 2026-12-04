"use client";

import React, { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  listUsers,
  createUser,
  updateUser,
  resetUserPassword,
  ManagedUserItem,
} from "@/app/actions/users";
import {
  USER_ROLES,
  ROLE_LABELS,
  USER_NAME_MAX_LENGTH,
  UserRole,
  validateCreateUserInput,
  validateUpdateUserInput,
  checkSelfProtection,
} from "@/lib/userRules";
import { NIPP_MIN_LENGTH, NIPP_MAX_LENGTH } from "@/config/auth";
import { Role } from "@/types/database";
import UserImportModal from "./UserImportModal";

interface UserManagementTabProps {
  users?: ManagedUserItem[];
  currentUserId: string;
  onNotify: (message: string, type?: "success" | "error") => void;
}

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE" | "LOCKED" | "MUST_CHANGE";

function isLockedNow(lockedUntil: string | null, nowMs: number): boolean {
  if (!lockedUntil) return false;
  const untilMs = new Date(lockedUntil).getTime();
  return Number.isFinite(untilMs) && untilMs > nowMs;
}

function formatLockedUntilWib(lockedUntil: string): string {
  const date = new Date(lockedUntil);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function roleBadgeClass(role: Role): string {
  switch (role) {
    case Role.ADMIN:
      return "bg-rose-50 text-rose-800 border-rose-200";
    case Role.VERIFIKATOR:
      return "bg-purple-50 text-purple-800 border-purple-200";
    default:
      return "bg-blue-50 text-blue-800 border-blue-200";
  }
}

export default function UserManagementTab({
  users,
  currentUserId,
  onNotify,
}: UserManagementTabProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [fetchedUsers, setFetchedUsers] = useState<ManagedUserItem[]>([]);
  const [loadingFallback, setLoadingFallback] = useState(users === undefined);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const onNotifyRef = React.useRef(onNotify);
  onNotifyRef.current = onNotify;

  const items = users ?? fetchedUsers;

  const reloadData = () => {
    setNowMs(Date.now());
    startTransition(() => {
      router.refresh();
    });
    if (users === undefined) {
      listUsers().then((res) => {
        if (res?.success && res.data) setFetchedUsers(res.data);
      });
    }
  };

  useEffect(() => {
    if (users !== undefined) return;
    let cancelled = false;
    setLoadingFallback(true);
    listUsers()
      .then((res) => {
        if (cancelled) return;
        if (res?.success && res.data) {
          setFetchedUsers(res.data);
        } else {
          onNotifyRef.current(res?.error || "Gagal memuat daftar pengguna.", "error");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingFallback(false);
      });
    return () => {
      cancelled = true;
    };
  }, [users]);

  // Filter & pencarian
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | UserRole>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  // Modal tambah / ubah
  const [form, setForm] = useState<{ mode: "create" | "edit"; item?: ManagedUserItem } | null>(null);
  const [nipp, setNipp] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<UserRole>("PIC");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal konfirmasi reset password / nonaktifkan
  const [resetTarget, setResetTarget] = useState<ManagedUserItem | null>(null);
  const [resetting, setResetting] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<ManagedUserItem | null>(null);
  const [toggling, setToggling] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);

  const summary = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let locked = 0;
    let mustChange = 0;
    for (const u of items) {
      if (u.isActive) active += 1;
      else inactive += 1;
      if (isLockedNow(u.lockedUntil, nowMs)) locked += 1;
      if (u.mustChangePassword) mustChange += 1;
    }
    return { total: items.length, active, inactive, locked, mustChange };
  }, [items, nowMs]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (statusFilter === "ACTIVE" && !u.isActive) return false;
      if (statusFilter === "INACTIVE" && u.isActive) return false;
      if (statusFilter === "LOCKED" && !isLockedNow(u.lockedUntil, nowMs)) return false;
      if (statusFilter === "MUST_CHANGE" && !u.mustChangePassword) return false;
      if (q) {
        const matchNipp = u.nipp.toLowerCase().includes(q);
        const matchName = u.name.toLowerCase().includes(q);
        if (!matchNipp && !matchName) return false;
      }
      return true;
    });
  }, [items, query, roleFilter, statusFilter, nowMs]);

  const openCreate = () => {
    setNipp("");
    setName("");
    setRole("PIC");
    setFormError("");
    setForm({ mode: "create" });
  };

  const openEdit = (item: ManagedUserItem) => {
    setNipp(item.nipp);
    setName(item.name);
    setRole(item.role as UserRole);
    setFormError("");
    setForm({ mode: "edit", item });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setFormError("");

    if (form.mode === "create") {
      const check = validateCreateUserInput({ nipp, name, role });
      if (!check.valid) {
        setFormError(check.error);
        return;
      }
    } else if (form.item) {
      const check = validateUpdateUserInput({ nipp, name, role });
      if (!check.valid) {
        setFormError(check.error);
        return;
      }
      const selfErr = checkSelfProtection(currentUserId, form.item.id, { role });
      if (selfErr) {
        setFormError(selfErr);
        return;
      }
    }

    setSaving(true);
    try {
      const res =
        form.mode === "create"
          ? await createUser({ nipp, name, role })
          : await updateUser(form.item!.id, { nipp, name, role });

      if (!res) {
        setFormError("Server tidak mengembalikan respons. Muat ulang halaman atau restart server dev.");
        return;
      }
      if (!res.success) {
        setFormError(res.error || "Gagal menyimpan data pengguna.");
        return;
      }

      onNotify(res.message || "Data pengguna berhasil disimpan.");
      setForm(null);
      reloadData();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmToggleActive = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      const nextActive = !toggleTarget.isActive;
      const res = await updateUser(toggleTarget.id, { isActive: nextActive });
      if (!res) {
        onNotify(
          "Server tidak mengembalikan respons. Coba muat ulang halaman (Ctrl+F5) atau restart npm run dev.",
          "error"
        );
        return;
      }
      if (!res.success) {
        onNotify(res.error || "Gagal mengubah status pengguna.", "error");
        return;
      }
      onNotify(
        res.message || (nextActive ? "Pengguna berhasil diaktifkan." : "Pengguna berhasil dinonaktifkan.")
      );
      setToggleTarget(null);
      reloadData();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Terjadi kesalahan sistem.", "error");
    } finally {
      setToggling(false);
    }
  };

  const handleConfirmResetPassword = async () => {
    if (!resetTarget) return;
    setResetting(true);
    try {
      const res = await resetUserPassword(resetTarget.id);
      if (!res) {
        onNotify(
          "Server tidak mengembalikan respons. Coba muat ulang halaman (Ctrl+F5) atau restart npm run dev.",
          "error"
        );
        return;
      }
      if (!res.success) {
        onNotify(res.error || "Gagal mereset password pengguna.", "error");
        return;
      }
      onNotify(res.message || "Password pengguna berhasil direset.");
      setResetTarget(null);
      reloadData();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Terjadi kesalahan sistem.", "error");
    } finally {
      setResetting(false);
    }
  };

  const handleExportExcel = async () => {
    if (filteredItems.length === 0 || exporting) return;
    setExporting(true);
    try {
      const { exportUsersToExcel } = await import("@/lib/exportAdminExcel");
      await exportUsersToExcel(filteredItems);
      onNotify(`Berhasil mengekspor ${filteredItems.length} data pengguna ke Excel (.xlsx).`);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Gagal mengekspor data pengguna ke Excel.",
        "error"
      );
    } finally {
      setExporting(false);
    }
  };

  const inputClass =
    "w-full px-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 text-slate-900 bg-white";

  const isEditingSelf = form?.mode === "edit" && form.item?.id === currentUserId;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            Manajemen User
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola akun Admin, PIC, dan Verifikator. Akun tidak dihapus permanen agar riwayat
            keluhan dan audit tetap utuh, melainkan dinonaktifkan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            title="Impor pengguna baru dari file Excel (.xlsx) dengan pratinjau"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition shadow-2xs cursor-pointer"
          >
            <svg className="w-3.5 h-3.5 text-blue-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            <span>Impor Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting || filteredItems.length === 0}
            title="Unduh daftar pengguna ke Excel (.xlsx) tanpa data password"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition shadow-2xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>{exporting ? "Mengekspor..." : "Ekspor Excel"}</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-xl transition shadow-md cursor-pointer"
          >
            + Tambah User
          </button>
        </div>
      </div>

      {/* Ringkasan */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total User</p>
          <p className="text-xl font-black text-slate-900 mt-1">{summary.total}</p>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Aktif</p>
          <p className="text-xl font-black text-emerald-800 mt-1">{summary.active}</p>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Nonaktif</p>
          <p className="text-xl font-black text-slate-700 mt-1">{summary.inactive}</p>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-rose-200/80 shadow-2xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Terkunci</p>
          <p className="text-xl font-black text-rose-800 mt-1">{summary.locked}</p>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-amber-200/80 shadow-2xs col-span-2 sm:col-span-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
            Wajib Ganti Password
          </p>
          <p className="text-xl font-black text-amber-800 mt-1">{summary.mustChange}</p>
        </div>
      </div>

      {/* Filter & Tabel */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-1 flex-col sm:flex-row gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari NIPP atau nama..."
              aria-label="Cari NIPP atau nama pengguna"
              className="w-full sm:max-w-xs px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900 bg-white"
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as "ALL" | UserRole)}
              aria-label="Filter role pengguna"
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl text-slate-800 bg-white"
            >
              <option value="ALL">Semua Role</option>
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Filter status pengguna"
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl text-slate-800 bg-white"
            >
              <option value="ALL">Semua Status</option>
              <option value="ACTIVE">Aktif</option>
              <option value="INACTIVE">Nonaktif</option>
              <option value="LOCKED">Terkunci</option>
              <option value="MUST_CHANGE">Wajib Ganti Password</option>
            </select>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            Menampilkan {filteredItems.length} dari {items.length} user
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3">NIPP</th>
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status &amp; Keamanan</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingFallback && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Memuat data pengguna...
                  </td>
                </tr>
              )}
              {!loadingFallback && filteredItems.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    {items.length === 0
                      ? "Belum ada data pengguna."
                      : "Tidak ada pengguna yang cocok dengan filter pencarian."}
                  </td>
                </tr>
              )}
              {!loadingFallback &&
                filteredItems.map((item) => {
                  const isSelf = item.id === currentUserId;
                  const locked = isLockedNow(item.lockedUntil, nowMs);
                  const lockedLabel = locked && item.lockedUntil ? formatLockedUntilWib(item.lockedUntil) : "";

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {item.nipp}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{item.name}</span>
                          {isSelf && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                              Akun Anda
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${roleBadgeClass(
                            item.role
                          )}`}
                        >
                          {ROLE_LABELS[item.role as UserRole] ?? item.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              item.isActive
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-slate-100 text-slate-500 border-slate-200"
                            }`}
                          >
                            {item.isActive ? "Aktif" : "Nonaktif"}
                          </span>

                          {locked && (
                            <span
                              title={
                                lockedLabel
                                  ? `Terkunci akibat 5x salah password sampai ${lockedLabel} WIB`
                                  : "Akun sedang terkunci sementara"
                              }
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-rose-50 text-rose-800 border-rose-200"
                            >
                              Terkunci{lockedLabel ? ` (s.d. ${lockedLabel} WIB)` : ""}
                            </span>
                          )}

                          {item.mustChangePassword && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-amber-50 text-amber-800 border-amber-200">
                              Wajib ganti password
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer"
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            onClick={() => setToggleTarget(item)}
                            disabled={isPending || (isSelf && item.isActive)}
                            title={
                              isSelf && item.isActive
                                ? "Anda tidak dapat menonaktifkan akun Anda sendiri"
                                : undefined
                            }
                            className={`px-2.5 py-1 rounded-lg border font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              item.isActive
                                ? "border-slate-300 text-slate-700 hover:bg-slate-100"
                                : "border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                            }`}
                          >
                            {item.isActive ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setResetTarget(item)}
                            disabled={isPending}
                            className="px-2.5 py-1 rounded-lg border border-amber-300 text-amber-800 hover:bg-amber-50 font-medium cursor-pointer disabled:opacity-40"
                          >
                            Reset Password
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah / Ubah User */}
      {form && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">
              {form.mode === "create" ? "Tambah Pengguna Baru" : "Ubah Data Pengguna"}
            </h3>

            {form.mode === "create" && (
              <div className="p-3 bg-sky-50 border border-sky-200 text-sky-900 text-[11px] rounded-xl leading-relaxed">
                Password awal diambil dari konfigurasi server dan pengguna wajib menggantinya saat
                login pertama.
              </div>
            )}

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl font-medium">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                NIPP <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={nipp}
                maxLength={NIPP_MAX_LENGTH}
                onChange={(e) => setNipp(e.target.value)}
                placeholder="Contoh: 9987459004"
                className={`${inputClass} font-mono`}
                autoFocus
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Harus berupa angka {NIPP_MIN_LENGTH} sampai {NIPP_MAX_LENGTH} digit.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Nama Lengkap <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                maxLength={USER_NAME_MAX_LENGTH}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Role <span className="text-rose-500">*</span>
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className={inputClass}
              >
                {USER_ROLES.map((r) => (
                  <option
                    key={r}
                    value={r}
                    disabled={isEditingSelf && r !== "ADMIN"}
                  >
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
              {isEditingSelf && (
                <p className="text-[11px] text-amber-700 mt-1">
                  Anda tidak dapat menurunkan role akun Anda sendiri.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || !nipp.trim() || !name.trim()}
                className="px-5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-xl transition shadow-md disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {saving ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Konfirmasi Aktifkan / Nonaktifkan */}
      {toggleTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {toggleTarget.isActive ? "Nonaktifkan" : "Aktifkan"} akun &ldquo;{toggleTarget.name}&rdquo;?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {toggleTarget.isActive
                ? `Akun NIPP ${toggleTarget.nipp} akan langsung kehilangan akses login dan sesi aktifnya dihentikan. Riwayat keluhan dan verifikasi tetap utuh.`
                : `Akun NIPP ${toggleTarget.nipp} akan diaktifkan kembali sehingga dapat login menggunakan password yang tersimpan.`}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setToggleTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmToggleActive}
                disabled={toggling}
                className={`px-5 py-2 text-xs font-semibold text-white rounded-xl transition shadow-md disabled:opacity-40 cursor-pointer ${
                  toggleTarget.isActive
                    ? "bg-rose-700 hover:bg-rose-600"
                    : "bg-emerald-700 hover:bg-emerald-600"
                }`}
              >
                {toggling
                  ? "Memproses..."
                  : toggleTarget.isActive
                  ? "Ya, Nonaktifkan"
                  : "Ya, Aktifkan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Reset Password */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Reset password &ldquo;{resetTarget.name}&rdquo;?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Password untuk NIPP <span className="font-mono font-semibold">{resetTarget.nipp}</span>{" "}
              akan dikembalikan ke password awal sesuai konfigurasi server, akun ditandai{" "}
              <b>Wajib ganti password</b> pada login berikutnya, dan kunci login sementara (jika ada)
              akan langsung dibuka.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmResetPassword}
                disabled={resetting}
                className="px-5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-600 rounded-xl transition shadow-md disabled:opacity-40 cursor-pointer"
              >
                {resetting ? "Mereset..." : "Ya, Reset Password"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Impor Excel */}
      {isImportOpen && (
        <UserImportModal
          existingNipps={items.map((u) => u.nipp)}
          onClose={() => setIsImportOpen(false)}
          onImported={(message) => {
            setIsImportOpen(false);
            onNotify(message);
            reloadData();
          }}
        />
      )}
    </div>
  );
}
