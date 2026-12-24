"use client";

import { useState } from "react";
import Image from "next/image";
import LogoutButton from "@/components/LogoutButton";
import { changeOwnPassword } from "@/app/actions/users";
import { ROLE_LABELS, UserRole, validateNewPassword } from "@/lib/userRules";
import { Role } from "@/types/database";

interface ChangePasswordFormProps {
  nipp: string;
  name: string;
  role: Role;
}

export default function ChangePasswordForm({ nipp, name, role }: ChangePasswordFormProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const check = validateNewPassword(newPassword, { nipp });
    if (!check.valid) {
      setErrorMsg(check.error);
      return;
    }

    if (check.value !== confirmPassword) {
      setErrorMsg("Konfirmasi kata sandi baru tidak cocok.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await changeOwnPassword({ newPassword, confirmPassword });
      if (!res) {
        setErrorMsg(
          "Server tidak mengembalikan respons. Coba muat ulang halaman (Ctrl+F5) atau restart server dev."
        );
        return;
      }
      if (!res.success) {
        setErrorMsg(res.error || "Gagal memperbarui kata sandi.");
        return;
      }

      window.location.href = res.data?.redirectTo || "/dashboard";
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Terjadi gangguan saat memperbarui kata sandi."
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-kai-surface p-4 sm:p-6 text-kai-ink font-sans">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-card border border-slate-200 p-6 sm:p-8 space-y-6">
        {/* Header */}
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <Image
              src="/kai-logo.png"
              alt="PT Kereta Api Indonesia (Persero)"
              width={140}
              height={44}
              className="h-11 w-auto object-contain"
              priority
              unoptimized
            />
          </div>
          <div>
            <h1 className="text-xl font-bold text-kai-ink tracking-tight">
              Ganti Kata Sandi Wajib
            </h1>
            <p className="text-xs text-kai-muted mt-1 leading-relaxed">
              <span className="font-semibold text-kai-ink">{name}</span> &bull; NIPP{" "}
              <span className="font-mono font-semibold text-kai-ink">{nipp}</span> &bull;{" "}
              {ROLE_LABELS[role as UserRole] ?? role}
            </p>
          </div>
        </div>

        {/* Info Banner */}
        <div className="bg-status-new-bg border border-status-new-border text-status-new-text text-xs p-3.5 rounded-xl leading-relaxed">
          Demi keamanan akun, pengguna baru atau pengguna yang baru direset kata sandinya wajib
          membuat kata sandi baru sebelum mengakses dasbor SIDOKPP.
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div
            role="alert"
            className="bg-status-overdue-bg border border-status-overdue-border text-status-overdue-text text-xs p-3.5 rounded-xl text-center font-medium leading-relaxed"
          >
            {errorMsg}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="newPassword"
              className="block text-xs font-semibold text-kai-ink mb-1.5"
            >
              Kata Sandi Baru
            </label>
            <input
              id="newPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              placeholder="Minimal 8 karakter"
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-kai-border rounded-xl text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy transition"
              autoFocus
            />
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="block text-xs font-semibold text-kai-ink mb-1.5"
            >
              Konfirmasi Kata Sandi Baru
            </label>
            <input
              id="confirmPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              placeholder="Ulangi kata sandi baru"
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-kai-border rounded-xl text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy transition"
            />
          </div>

          <label
            htmlFor="show-password-toggle"
            className="inline-flex items-center gap-2.5 min-h-[44px] text-xs font-medium text-kai-muted select-none"
          >
            <input
              id="show-password-toggle"
              type="checkbox"
              checked={showPassword}
              onChange={(e) => setShowPassword(e.target.checked)}
              className="w-4 h-4 rounded border-kai-border text-kai-navy focus:ring-kai-navy"
            />
            <span>Tampilkan kata sandi</span>
          </label>

          <ul className="text-xs text-kai-muted bg-kai-surface border border-slate-200 rounded-xl p-3.5 space-y-1 list-disc list-inside leading-relaxed">
            <li>Minimal 8 karakter dan maksimal 72 byte.</li>
            <li>Tidak boleh diawali atau diakhiri spasi.</li>
            <li>Tidak boleh sama dengan NIPP atau kata sandi awal.</li>
          </ul>

          <button
            type="submit"
            disabled={isLoading || !newPassword || !confirmPassword}
            className="w-full min-h-[44px] bg-kai-navy hover:bg-kai-navy-hover text-white font-semibold py-2.5 px-4 rounded-xl transition duration-150 text-sm shadow-card disabled:opacity-50"
          >
            {isLoading ? "Menyimpan..." : "Simpan Kata Sandi & Masuk Dasbor"}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-kai-muted">
          <span>Bukan akun Anda?</span>
          <LogoutButton />
        </div>
      </div>
    </main>
  );
}
