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
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50/80 p-4 sm:p-6 text-slate-800 font-sans">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-sm border border-slate-200/80 p-8 sm:p-10 space-y-6">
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
            <h1 className="text-xl font-bold text-slate-900 tracking-tight mt-2">
              Ganti Kata Sandi Wajib
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              <span className="font-semibold text-slate-700">{name}</span> &bull; NIPP{" "}
              <span className="font-mono font-semibold text-slate-700">{nipp}</span> &bull;{" "}
              {ROLE_LABELS[role as UserRole] ?? role}
            </p>
          </div>
        </div>

        {/* Info Banner */}
        <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs p-3.5 rounded-2xl leading-relaxed">
          Demi keamanan akun, pengguna baru atau pengguna yang baru di-reset kata sandinya wajib
          membuat kata sandi baru sebelum mengakses dashboard SPKP.
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs p-3.5 rounded-2xl text-center font-medium">
            {errorMsg}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="newPassword"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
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
              className="w-full px-4 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:bg-white transition"
              autoFocus
            />
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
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
              className="w-full px-4 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:bg-white transition"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showPassword}
              onChange={(e) => setShowPassword(e.target.checked)}
              className="rounded border-slate-300 text-blue-900 focus:ring-blue-900"
            />
            <span>Tampilkan kata sandi</span>
          </label>

          <ul className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-1 list-disc list-inside">
            <li>Minimal 8 karakter dan maksimal 72 byte.</li>
            <li>Tidak boleh diawali atau diakhiri spasi.</li>
            <li>Tidak boleh sama dengan NIPP atau kata sandi awal.</li>
          </ul>

          <button
            type="submit"
            disabled={isLoading || !newPassword || !confirmPassword}
            className="w-full bg-blue-900 hover:bg-blue-800 text-white font-semibold py-3 rounded-xl transition duration-150 text-sm shadow-sm disabled:opacity-50 cursor-pointer"
          >
            {isLoading ? "Menyimpan..." : "Simpan Kata Sandi & Masuk Dashboard"}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
          <span>Bukan akun Anda?</span>
          <LogoutButton />
        </div>
      </div>
    </div>
  );
}
