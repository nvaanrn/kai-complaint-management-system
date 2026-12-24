/**
 * Sumber Kebenaran Tunggal (Single Source of Truth) untuk Saluran Pelaporan Keluhan KAI
 * Sistem Dokumentasi Penanganan dan Pengelolaan Keluhan Pelanggan (SIDOKPP) PT Kereta Api Indonesia (Persero)
 */

export const VALID_SOURCES = [
  "Aplikasi Access by KAI",
  "Contact Center 121",
  "Media Sosial (Twitter/X, IG)",
  "Petugas Stasiun / Loket",
  "Email Resmi KAI",
  "Lainnya",
] as const;

export type ComplaintSource = (typeof VALID_SOURCES)[number];

export interface SourceMeta {
  source: ComplaintSource;
  icon: string;
  color: string;
  bgColor: string;
  textColor: string;
  description: string;
}

export const SOURCE_METADATA: Record<ComplaintSource, Omit<SourceMeta, "source">> = {
  "Aplikasi Access by KAI": {
    icon: "📱",
    color: "bg-blue-600",
    bgColor: "bg-blue-50",
    textColor: "text-blue-700",
    description: "Kanal digital mobile resmi Access by KAI",
  },
  "Contact Center 121": {
    icon: "📞",
    color: "bg-amber-600",
    bgColor: "bg-amber-50",
    textColor: "text-amber-800",
    description: "Layanan telepon pelanggan resmi Contact Center 121",
  },
  "Media Sosial (Twitter/X, IG)": {
    icon: "💬",
    color: "bg-sky-600",
    bgColor: "bg-sky-50",
    textColor: "text-sky-700",
    description: "Kanal resmi media sosial Twitter/X & Instagram KAI121",
  },
  "Petugas Stasiun / Loket": {
    icon: "🏢",
    color: "bg-emerald-600",
    bgColor: "bg-emerald-50",
    textColor: "text-emerald-700",
    description: "Laporan tatap muka langsung di stasiun operasional & loket KAI",
  },
  "Email Resmi KAI": {
    icon: "✉️",
    color: "bg-indigo-600",
    bgColor: "bg-indigo-50",
    textColor: "text-indigo-700",
    description: "Korenspondensi surat elektronik resmi cs@kai.id",
  },
  "Lainnya": {
    icon: "📋",
    color: "bg-slate-600",
    bgColor: "bg-slate-50",
    textColor: "text-slate-700",
    description: "Saluran pelaporan umum dan internal lainnya",
  },
};

/**
 * Pemetaan kompatibilitas data historis (Legacy Source Mapping)
 * Memastikan data lama atau variasi input tetap teragregasi secara akurat
 */
export const LEGACY_SOURCE_MAPPING: Record<string, ComplaintSource> = {
  "telepon": "Contact Center 121",
  "email": "Email Resmi KAI",
  "laporan langsung": "Petugas Stasiun / Loket",
  "nota dinas": "Lainnya",
  "helpdesk internal": "Lainnya",
  "survey pelanggan": "Lainnya",
  "access by kai": "Aplikasi Access by KAI",
  "contact center 121": "Contact Center 121",
  "media sosial": "Media Sosial (Twitter/X, IG)",
  "petugas stasiun / loket": "Petugas Stasiun / Loket",
  "email resmi kai": "Email Resmi KAI",
  "lainnya": "Lainnya",
};

/**
 * Fungsi normalisasi nama saluran keluhan
 */
export function normalizeComplaintSource(source: string | null | undefined): ComplaintSource {
  if (!source) return "Lainnya";
  const trimmed = source.trim();

  // 1. Cek kecocokan persis dengan salah satu VALID_SOURCES
  const exact = VALID_SOURCES.find((s) => s.toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact;

  // 2. Cek pemetaan saluran warisan (legacy)
  const mapped = LEGACY_SOURCE_MAPPING[trimmed.toLowerCase()];
  if (mapped) return mapped;

  // 3. Fallback aman
  return "Lainnya";
}

// =============================================================================
// Sumber dinamis (Master Data): dipakai filter tabel dan grafik ringkasan.
// Daftar sumber diambil dari sumber aktif milik Admin; VALID_SOURCES hanya cadangan
// jika daftar master kosong. Nama yang dipakai keluhan tetapi tidak ada di master
// (misalnya sumber lama yang sudah dinonaktifkan) tetap tampil sebagai kelompok sendiri.
// =============================================================================

export const FALLBACK_SOURCE_NAME = "Lainnya";

export interface SourceDisplayMeta {
  icon: string;
  color: string;
  bgColor: string;
  textColor: string;
  description: string;
}

// Kelas Tailwind ditulis utuh (tidak disusun dari string) supaya ikut terbaca saat build.
const EXTRA_SOURCE_PALETTE = [
  { color: "bg-rose-600", bgColor: "bg-rose-50", textColor: "text-rose-700" },
  { color: "bg-teal-600", bgColor: "bg-teal-50", textColor: "text-teal-700" },
  { color: "bg-violet-600", bgColor: "bg-violet-50", textColor: "text-violet-700" },
  { color: "bg-orange-600", bgColor: "bg-orange-50", textColor: "text-orange-700" },
  { color: "bg-cyan-600", bgColor: "bg-cyan-50", textColor: "text-cyan-700" },
  { color: "bg-lime-600", bgColor: "bg-lime-50", textColor: "text-lime-700" },
] as const;

function hashName(name: string): number {
  let h = 0;
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** Tampilan (ikon dan warna) sebuah sumber. Sumber bawaan memakai metadata lama; sumber baru mendapat warna tetap dari namanya. */
export function getSourceDisplayMeta(name: string): SourceDisplayMeta {
  const known = VALID_SOURCES.find((s) => s.toLowerCase() === name.trim().toLowerCase());
  if (known) return SOURCE_METADATA[known];
  const tone = EXTRA_SOURCE_PALETTE[hashName(name) % EXTRA_SOURCE_PALETTE.length];
  return { icon: "📌", ...tone, description: "Sumber keluhan dari Master Data" };
}

/**
 * Nama kelompok sumber untuk satu keluhan:
 * 1) cocok dengan nama resmi (tanpa membedakan huruf besar/kecil),
 * 2) pemetaan nama lama (Telepon, Email, dst.) ke nama resmi,
 * 3) selain itu nama aslinya dipertahankan (tidak dilebur ke "Lainnya").
 */
export function resolveComplaintSourceName(
  raw: string | null | undefined,
  officialNames?: readonly string[]
): string {
  const official: readonly string[] = officialNames && officialNames.length > 0 ? officialNames : VALID_SOURCES;
  const trimmed = raw?.trim();
  if (!trimmed) return FALLBACK_SOURCE_NAME;
  const key = trimmed.toLowerCase();
  const exact = official.find((n) => n.toLowerCase() === key);
  if (exact) return exact;
  const mapped = LEGACY_SOURCE_MAPPING[key];
  if (mapped) {
    return official.find((n) => n.toLowerCase() === mapped.toLowerCase()) ?? mapped;
  }
  return trimmed;
}

/** Daftar kelompok sumber: nama resmi (urutan master) lalu nama lain yang dipakai keluhan (urut abjad). */
export function buildSourceList(
  complaintSources: ReadonlyArray<string | null | undefined>,
  officialNames?: readonly string[],
  keep?: string | null
): string[] {
  const result: string[] = [...(officialNames && officialNames.length > 0 ? officialNames : VALID_SOURCES)];
  const seen = new Set(result.map((n) => n.toLowerCase()));
  const extras: string[] = [];
  const addExtra = (name: string) => {
    const k = name.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      extras.push(name);
    }
  };
  for (const raw of complaintSources) addExtra(resolveComplaintSourceName(raw, officialNames));
  const keepName = keep?.trim();
  if (keepName && keepName !== "ALL") addExtra(keepName);
  extras.sort((a, b) => a.localeCompare(b, "id"));
  return [...result, ...extras];
}

/** Apakah keluhan masuk filter sumber. Dipakai bersama oleh tabel dan grafik agar hitungannya selalu sama. */
export function matchesSourceFilter(
  raw: string | null | undefined,
  filter: string,
  officialNames?: readonly string[]
): boolean {
  if (filter === "ALL") return true;
  if (raw === filter) return true;
  return resolveComplaintSourceName(raw, officialNames).toLowerCase() === filter.trim().toLowerCase();
}
