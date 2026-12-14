"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import Image from "next/image";
import { isValidNipp, NIPP_MIN_LENGTH, NIPP_MAX_LENGTH } from "@/config/auth";

const IS_DEV_MODE = process.env.NODE_ENV === "development";

export default function LoginPage() {
  const router = useRouter();
  const [nipp, setNipp] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!isValidNipp(nipp.trim())) {
      setErrorMsg(`NIPP harus berupa angka (${NIPP_MIN_LENGTH}-${NIPP_MAX_LENGTH} digit).`);
      return;
    }

    setIsLoading(true);

    try {
      const result = await signIn("credentials", {
        nipp: nipp.trim(),
        password: password.trim(),
        redirect: false,
      });

      if (result?.error) {
        setErrorMsg("NIPP atau kata sandi tidak sesuai. Silakan periksa kembali.");
      } else {
        // Gunakan hard redirect agar session cookie dan middleware tersinkronisasi seketika
        window.location.href = "/dashboard";
      }
    } catch (err: any) {
      setErrorMsg("Terjadi gangguan koneksi saat masuk ke sistem.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickFill = (roleNipp: string) => {
    if (!IS_DEV_MODE) return;
    setNipp(roleNipp);
    setPassword("password123");
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-kai-surface p-4 sm:p-6 text-kai-ink font-sans">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-card border border-slate-200 p-6 sm:p-8 space-y-6">
        {/* Brand Logo & Header */}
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
              Sistem Penanganan Keluhan (SPKP)
            </h1>
            <p className="text-xs text-kai-muted mt-1 leading-relaxed">
              Portal Internal Formulir Dokumentasi Layanan Pelanggan KAI
            </p>
          </div>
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

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-nipp"
              className="block text-xs font-semibold text-kai-ink mb-1.5"
            >
              NIPP
            </label>
            <input
              id="login-nipp"
              type="text"
              inputMode="numeric"
              autoComplete="username"
              value={nipp}
              onChange={(e) => setNipp(e.target.value.replace(/\D/g, ""))}
              required
              maxLength={NIPP_MAX_LENGTH}
              placeholder="Masukkan NIPP"
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-kai-border rounded-xl text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy transition"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-kai-ink mb-1.5"
            >
              Kata Sandi
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="Masukkan kata sandi"
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-kai-border rounded-xl text-kai-ink placeholder:text-kai-subtle focus:outline-none focus:ring-2 focus:ring-kai-navy focus:border-kai-navy transition"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full min-h-[44px] bg-kai-navy hover:bg-kai-navy-hover text-white font-semibold py-2.5 px-4 rounded-xl transition duration-150 text-sm shadow-card disabled:opacity-50 mt-2"
          >
            {isLoading ? "Memverifikasi..." : "Masuk ke Sistem SPKP"}
          </button>
        </form>

        {/* Quick Role Fill Hint (khusus mode development) */}
        {IS_DEV_MODE && (
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <p className="text-xs text-kai-muted text-center">
              Akun uji coba cepat (kata sandi:{" "}
              <span className="font-mono font-semibold text-kai-ink">password123</span>):
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleQuickFill("9987459001")}
                className="min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-semibold bg-kai-surface text-kai-ink border border-kai-border hover:bg-slate-100 transition"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => handleQuickFill("9987459002")}
                className="min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-semibold bg-kai-surface text-kai-ink border border-kai-border hover:bg-slate-100 transition"
              >
                PIC Teknis
              </button>
              <button
                type="button"
                onClick={() => handleQuickFill("9987459003")}
                className="min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-semibold bg-kai-surface text-kai-ink border border-kai-border hover:bg-slate-100 transition"
              >
                Verifikator
              </button>
            </div>
          </div>
        )}

        {/* Footer Note */}
        <div className="pt-1 text-xs text-kai-subtle text-center">
          Standar Pengendalian Mutu Internal &bull; PT Kereta Api Indonesia (Persero)
        </div>
      </div>
    </main>
  );
}