"use client";

import { signOut } from "next-auth/react";
import { useState } from "react";

interface LogoutButtonProps {
  variant?: "light" | "sidebar";
}

export default function LogoutButton({ variant = "light" }: LogoutButtonProps) {
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);
      await signOut({ redirect: false });
      window.location.href = "/login";
    } catch (error) {
      console.error("Gagal logout:", error);
      setIsLoggingOut(false);
    }
  };

  const variantClasses =
    variant === "sidebar"
      ? "w-full justify-center px-3 py-2 min-h-[40px] text-slate-200 bg-kai-sidebar-hover border-kai-sidebar-border hover:bg-rose-950 hover:text-rose-200 hover:border-rose-800"
      : "px-3 py-2 min-h-[40px] text-status-overdue-text bg-status-overdue-bg border-status-overdue-border hover:bg-rose-100";

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={isLoggingOut}
      className={`inline-flex items-center gap-1.5 text-xs font-semibold border rounded-lg transition cursor-pointer disabled:opacity-50 ${variantClasses}`}
    >
      <svg
        className="w-4 h-4 shrink-0"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
        />
      </svg>
      <span>{isLoggingOut ? "Keluar..." : "Keluar"}</span>
    </button>
  );
}
