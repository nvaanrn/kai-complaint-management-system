/**
 * Aturan murni (tanpa database) untuk manajemen user SIDOKPP:
 * validasi NIPP, nama, dan role; password awal per role; kebijakan password baru;
 * dan perlindungan akun Admin yang sedang login.
 */
import { isValidNipp, NIPP_MIN_LENGTH, NIPP_MAX_LENGTH } from "../config/auth";

export const USER_ROLES = ["ADMIN", "PIC", "VERIFIKATOR"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Admin",
  PIC: "PIC",
  VERIFIKATOR: "Verifikator",
};

export const USER_NAME_MAX_LENGTH = 100;
export const PASSWORD_MIN_LENGTH = 8;
// bcrypt hanya memakai 72 byte pertama password, sisanya diabaikan diam-diam.
export const PASSWORD_MAX_BYTES = 72;

export type RuleResult<T> = { valid: true; value: T } | { valid: false; error: string };

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}

export function normalizeUserName(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export function validateUserName(raw: unknown): RuleResult<string> {
  if (typeof raw !== "string") return { valid: false, error: "Nama wajib diisi." };
  const value = normalizeUserName(raw);
  if (!value) return { valid: false, error: "Nama wajib diisi." };
  if (value.length > USER_NAME_MAX_LENGTH) {
    return { valid: false, error: `Nama maksimal ${USER_NAME_MAX_LENGTH} karakter.` };
  }
  return { valid: true, value };
}

export function validateUserNipp(raw: unknown): RuleResult<string> {
  if (typeof raw !== "string" || !raw.trim()) return { valid: false, error: "NIPP wajib diisi." };
  const value = raw.trim();
  if (!isValidNipp(value)) {
    return { valid: false, error: `NIPP harus berupa angka ${NIPP_MIN_LENGTH} sampai ${NIPP_MAX_LENGTH} digit.` };
  }
  return { valid: true, value };
}

export function validateUserRole(raw: unknown): RuleResult<UserRole> {
  if (!isUserRole(raw)) return { valid: false, error: "Role tidak valid." };
  return { valid: true, value: raw };
}

export interface CreateUserData {
  nipp: string;
  name: string;
  role: UserRole;
}

export function validateCreateUserInput(input: {
  nipp?: unknown;
  name?: unknown;
  role?: unknown;
}): RuleResult<CreateUserData> {
  const nipp = validateUserNipp(input?.nipp);
  if (!nipp.valid) return nipp;
  const name = validateUserName(input?.name);
  if (!name.valid) return name;
  const role = validateUserRole(input?.role);
  if (!role.valid) return role;
  return { valid: true, value: { nipp: nipp.value, name: name.value, role: role.value } };
}

export interface UpdateUserData {
  nipp?: string;
  name?: string;
  role?: UserRole;
  isActive?: boolean;
}

// Hanya bidang yang dikirim (bukan undefined) yang divalidasi dan dikembalikan.
export function validateUpdateUserInput(input: {
  nipp?: unknown;
  name?: unknown;
  role?: unknown;
  isActive?: unknown;
}): RuleResult<UpdateUserData> {
  const data: UpdateUserData = {};
  if (input?.nipp !== undefined) {
    const r = validateUserNipp(input.nipp);
    if (!r.valid) return r;
    data.nipp = r.value;
  }
  if (input?.name !== undefined) {
    const r = validateUserName(input.name);
    if (!r.valid) return r;
    data.name = r.value;
  }
  if (input?.role !== undefined) {
    const r = validateUserRole(input.role);
    if (!r.valid) return r;
    data.role = r.value;
  }
  if (input?.isActive !== undefined) {
    if (typeof input.isActive !== "boolean") return { valid: false, error: "Status aktif tidak valid." };
    data.isActive = input.isActive;
  }
  return { valid: true, value: data };
}

// ---------------------------------------------------------------------------
// Password
// ---------------------------------------------------------------------------

type EnvLike = Record<string, string | undefined>;

/**
 * Format dasar password. Login memakai password.trim() (lihat auth-options.ts), jadi password
 * berspasi di tepi tidak akan pernah bisa dipakai login dan karenanya ditolak di sini.
 */
export function validatePasswordFormat(raw: unknown): RuleResult<string> {
  if (typeof raw !== "string" || !raw) return { valid: false, error: "Password wajib diisi." };
  if (raw !== raw.trim()) {
    return { valid: false, error: "Password tidak boleh diawali atau diakhiri spasi." };
  }
  if (raw.length < PASSWORD_MIN_LENGTH) {
    return { valid: false, error: `Password minimal ${PASSWORD_MIN_LENGTH} karakter.` };
  }
  if (new TextEncoder().encode(raw).length > PASSWORD_MAX_BYTES) {
    return { valid: false, error: `Password terlalu panjang (maksimal ${PASSWORD_MAX_BYTES} byte).` };
  }
  return { valid: true, value: raw };
}

/**
 * Password awal untuk role tertentu, dari konfigurasi server (bukan dari kode):
 * DEFAULT_PASSWORD_<ROLE> bila ada, jika tidak DEFAULT_PASSWORD.
 * Mengembalikan null bila belum dikonfigurasi atau nilainya tidak memenuhi format dasar.
 */
export function getDefaultPassword(role: string, env: EnvLike): string | null {
  const value = env[`DEFAULT_PASSWORD_${role}`]?.trim() || env.DEFAULT_PASSWORD?.trim();
  if (!value) return null;
  const check = validatePasswordFormat(value);
  return check.valid ? check.value : null;
}

/** Semua password awal yang terkonfigurasi (untuk dilarang dipakai sebagai password baru). */
export function listDefaultPasswords(env: EnvLike): string[] {
  const found = new Set<string>();
  for (const role of USER_ROLES) {
    const p = getDefaultPassword(role, env);
    if (p) found.add(p);
  }
  return Array.from(found);
}

/** Kebijakan password baru yang dipilih sendiri oleh user (halaman ganti password). */
export function validateNewPassword(
  raw: unknown,
  context: { nipp: string; forbidden?: string[] }
): RuleResult<string> {
  const format = validatePasswordFormat(raw);
  if (!format.valid) return format;
  const value = format.value;
  if (value === context.nipp) {
    return { valid: false, error: "Password tidak boleh sama dengan NIPP." };
  }
  if (context.forbidden?.includes(value)) {
    return { valid: false, error: "Password baru tidak boleh sama dengan password awal." };
  }
  return { valid: true, value };
}

// ---------------------------------------------------------------------------
// Perlindungan akun sendiri
// ---------------------------------------------------------------------------

/**
 * Admin tidak boleh menonaktifkan atau menurunkan role akunnya sendiri.
 * Mengembalikan pesan error, atau null bila perubahan diizinkan.
 */
export function checkSelfProtection(
  actorId: string,
  targetId: string,
  change: { isActive?: boolean; role?: string }
): string | null {
  if (actorId !== targetId) return null;
  if (change.isActive === false) return "Anda tidak dapat menonaktifkan akun Anda sendiri.";
  if (change.role !== undefined && change.role !== "ADMIN") {
    return "Anda tidak dapat menurunkan role akun Anda sendiri.";
  }
  return null;
}