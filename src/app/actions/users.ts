"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, AuthenticatedUser } from "@/lib/auth";
import { Role } from "@/types/database";
import {
  validateCreateUserInput,
  validateUpdateUserInput,
  checkSelfProtection,
  getDefaultPassword,
  validateNewPassword,
  listDefaultPasswords,
} from "@/lib/userRules";

const BCRYPT_ROUNDS = 10;

export interface UserActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  code?: string;
}

export interface ManagedUserItem {
  id: string;
  nipp: string;
  name: string;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
  failedAttempts: number;
  lockedUntil: string | null;
  createdAt: string;
}

export interface ImportUserInputRow {
  rowNumber?: number;
  nipp: string;
  name: string;
  role: string;
}

export interface ImportUsersResult {
  importedCount: number;
  users: ManagedUserItem[];
}

const MAX_IMPORT_ROWS = 500;

const USER_SELECT = {
  id: true,
  nipp: true,
  name: true,
  role: true,
  isActive: true,
  mustChangePassword: true,
  failedAttempts: true,
  lockedUntil: true,
  createdAt: true,
} as const;

type SelectedUserRow = {
  id: string;
  nipp: string;
  name: string;
  role: string;
  isActive: boolean;
  mustChangePassword: boolean;
  failedAttempts: number;
  lockedUntil: Date | null;
  createdAt: Date;
};

function toManagedUserItem(row: SelectedUserRow): ManagedUserItem {
  return {
    id: row.id,
    nipp: row.nipp,
    name: row.name,
    role: row.role as Role,
    isActive: row.isActive,
    mustChangePassword: row.mustChangePassword,
    failedAttempts: row.failedAttempts,
    lockedUntil: row.lockedUntil ? row.lockedUntil.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function fail(error: string, code: string): UserActionResult<never> {
  return { success: false, error, code };
}

async function requireAdmin(): Promise<
  { ok: true; actor: AuthenticatedUser } | { ok: false; response: UserActionResult<never> }
> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, response: fail("Sesi tidak valid. Silakan login kembali.", "UNAUTHENTICATED") };
  }
  if (user.role !== Role.ADMIN) {
    return { ok: false, response: fail("Hanya Admin yang berwenang mengelola data pengguna.", "FORBIDDEN") };
  }
  return { ok: true, actor: user };
}

function mapUserError(error: unknown): UserActionResult<never> {
  if ((error as { code?: string } | null)?.code === "P2002") {
    return fail("NIPP tersebut sudah terdaftar pada pengguna lain.", "DUPLICATE");
  }
  console.error("Kesalahan pengelolaan pengguna:", error);
  return fail("Terjadi kesalahan saat memproses data pengguna.", "INTERNAL_ERROR");
}

function resolveDefaultPasswordOrFail(role: string):
  | { ok: true; password: string }
  | { ok: false; response: UserActionResult<never> } {
  const password = getDefaultPassword(role, process.env);
  if (!password) {
    return {
      ok: false,
      response: fail(
        "Password awal belum dikonfigurasi di server atau tidak memenuhi format minimal (8 karakter tanpa spasi di tepi).",
        "CONFIG_ERROR"
      ),
    };
  }
  return { ok: true, password };
}

// 1. Daftar seluruh pengguna (khusus Admin, tanpa field password)
export async function listUsers(): Promise<UserActionResult<ManagedUserItem[]>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  try {
    const rows = await prisma.user.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      select: USER_SELECT,
    });
    return { success: true, data: rows.map(toManagedUserItem) };
  } catch (error) {
    return mapUserError(error);
  }
}

// 2. Tambah pengguna baru (Admin). Password awal dari env server dan wajib diganti saat login pertama.
export async function createUser(input: {
  nipp: string;
  name: string;
  role: string;
}): Promise<UserActionResult<ManagedUserItem>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const parsed = validateCreateUserInput(input ?? {});
  if (!parsed.valid) return fail(parsed.error, "VALIDATION_ERROR");

  const defaultPass = resolveDefaultPasswordOrFail(parsed.value.role);
  if (!defaultPass.ok) return defaultPass.response;

  try {
    const passwordHash = await bcrypt.hash(defaultPass.password, BCRYPT_ROUNDS);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          nipp: parsed.value.nipp,
          name: parsed.value.name,
          role: parsed.value.role as Role,
          password: passwordHash,
          isActive: true,
          mustChangePassword: true,
        },
        select: USER_SELECT,
      });

      await tx.complaintAuditLog.create({
        data: {
          action: "USER_CREATE",
          newValue: {
            targetUserId: user.id,
            nipp: user.nipp,
            name: user.name,
            role: user.role,
            isActive: user.isActive,
            mustChangePassword: user.mustChangePassword,
          },
          actorId: guard.actor.id,
        },
      });

      return user;
    });

    revalidatePath("/dashboard");
    return {
      success: true,
      data: toManagedUserItem(created),
      message: "Pengguna berhasil ditambahkan. Pengguna wajib mengganti password saat login pertama.",
    };
  } catch (error) {
    return mapUserError(error);
  }
}

// Helper internal agar updateUser dan setUserActive tidak saling memanggil antar-export "use server"
async function performUserUpdate(
  id: string,
  input: { nipp?: string; name?: string; role?: string; isActive?: boolean }
): Promise<UserActionResult<ManagedUserItem>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  if (typeof id !== "string" || !id.trim()) {
    return fail("ID pengguna tidak valid.", "VALIDATION_ERROR");
  }

  const parsed = validateUpdateUserInput(input ?? {});
  if (!parsed.valid) return fail(parsed.error, "VALIDATION_ERROR");

  const selfError = checkSelfProtection(guard.actor.id, id, {
    isActive: parsed.value.isActive,
    role: parsed.value.role,
  });
  if (selfError) return fail(selfError, "FORBIDDEN");

  if (Object.keys(parsed.value).length === 0) {
    return { success: true, message: "Tidak ada perubahan." };
  }

  try {
    const existing = await prisma.user.findUnique({ where: { id }, select: USER_SELECT });
    if (!existing) return fail("Pengguna tidak ditemukan.", "NOT_FOUND");

    const data: { nipp?: string; name?: string; role?: Role; isActive?: boolean } = {};
    const oldValue: Record<string, unknown> = { targetUserId: existing.id };
    const newValue: Record<string, unknown> = { targetUserId: existing.id };

    if (parsed.value.nipp !== undefined && parsed.value.nipp !== existing.nipp) {
      data.nipp = parsed.value.nipp;
      oldValue.nipp = existing.nipp;
      newValue.nipp = parsed.value.nipp;
    }
    if (parsed.value.name !== undefined && parsed.value.name !== existing.name) {
      data.name = parsed.value.name;
      oldValue.name = existing.name;
      newValue.name = parsed.value.name;
    }
    if (parsed.value.role !== undefined && parsed.value.role !== existing.role) {
      data.role = parsed.value.role as Role;
      oldValue.role = existing.role;
      newValue.role = parsed.value.role;
    }
    if (parsed.value.isActive !== undefined && parsed.value.isActive !== existing.isActive) {
      data.isActive = parsed.value.isActive;
      oldValue.isActive = existing.isActive;
      newValue.isActive = parsed.value.isActive;
    }

    if (Object.keys(data).length === 0) {
      return {
        success: true,
        data: toManagedUserItem(existing),
        message: "Tidak ada perubahan.",
      };
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data,
        select: USER_SELECT,
      });

      await tx.complaintAuditLog.create({
        data: {
          action: "USER_UPDATE",
          oldValue: oldValue as Record<string, string | boolean>,
          newValue: newValue as Record<string, string | boolean>,
          actorId: guard.actor.id,
        },
      });

      return user;
    });

    revalidatePath("/dashboard");

    const isToggleOnly =
      Object.keys(data).length === 1 && data.isActive !== undefined;
    const message = isToggleOnly
      ? data.isActive
        ? "Pengguna berhasil diaktifkan."
        : "Pengguna berhasil dinonaktifkan."
      : "Data pengguna berhasil diperbarui.";

    return {
      success: true,
      data: toManagedUserItem(updated),
      message,
    };
  } catch (error) {
    return mapUserError(error);
  }
}

// 3. Ubah data pengguna: NIPP, nama, role, atau status aktif (Admin)
export async function updateUser(
  id: string,
  input: { nipp?: string; name?: string; role?: string; isActive?: boolean }
): Promise<UserActionResult<ManagedUserItem>> {
  return await performUserUpdate(id, input);
}

// 4. Aktifkan atau nonaktifkan pengguna (Admin)
export async function setUserActive(
  id: string,
  isActive: boolean
): Promise<UserActionResult<ManagedUserItem>> {
  return await performUserUpdate(id, { isActive });
}

// 5. Reset password ke password awal sesuai role, paksa ganti password, dan buka kunci login
export async function resetUserPassword(id: string): Promise<UserActionResult<ManagedUserItem>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  if (typeof id !== "string" || !id.trim()) {
    return fail("ID pengguna tidak valid.", "VALIDATION_ERROR");
  }

  try {
    const existing = await prisma.user.findUnique({ where: { id }, select: USER_SELECT });
    if (!existing) return fail("Pengguna tidak ditemukan.", "NOT_FOUND");

    const defaultPass = resolveDefaultPasswordOrFail(existing.role);
    if (!defaultPass.ok) return defaultPass.response;

    const passwordHash = await bcrypt.hash(defaultPass.password, BCRYPT_ROUNDS);
    const wasLocked = Boolean(existing.lockedUntil && existing.lockedUntil > new Date());

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          password: passwordHash,
          mustChangePassword: true,
          failedAttempts: 0,
          lockedUntil: null,
        },
        select: USER_SELECT,
      });

      await tx.complaintAuditLog.create({
        data: {
          action: "USER_RESET_PASSWORD",
          oldValue: {
            targetUserId: existing.id,
            nipp: existing.nipp,
            mustChangePassword: existing.mustChangePassword,
            failedAttempts: existing.failedAttempts,
            wasLocked,
          },
          newValue: {
            targetUserId: existing.id,
            nipp: existing.nipp,
            mustChangePassword: true,
            failedAttempts: 0,
            lockedUntil: null,
          },
          actorId: guard.actor.id,
        },
      });

      return user;
    });

    revalidatePath("/dashboard");
    return {
      success: true,
      data: toManagedUserItem(updated),
      message:
        "Password pengguna berhasil direset ke password awal dan status kunci dibuka. Pengguna wajib mengganti password saat login berikutnya.",
    };
  } catch (error) {
    return mapUserError(error);
  }
}

// 6. Ganti password pertama / setelah reset oleh user yang sedang login (wajib mustChangePassword = true)
export async function changeOwnPassword(input: {
  newPassword: string;
  confirmPassword: string;
}): Promise<UserActionResult<{ redirectTo: string }>> {
  const user = await getCurrentUser({ allowPendingPasswordChange: true });
  if (!user) {
    return fail("Sesi tidak valid. Silakan login kembali.", "UNAUTHENTICATED");
  }

  const rawNew = input?.newPassword;
  const rawConfirm = input?.confirmPassword;

  const parsed = validateNewPassword(rawNew, {
    nipp: user.nipp,
    forbidden: listDefaultPasswords(process.env),
  });
  if (!parsed.valid) return fail(parsed.error, "VALIDATION_ERROR");

  if (typeof rawConfirm !== "string" || parsed.value !== rawConfirm) {
    return fail("Konfirmasi password baru tidak cocok.", "VALIDATION_ERROR");
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        nipp: true,
        isActive: true,
        mustChangePassword: true,
      },
    });

    if (!existing || !existing.isActive) {
      return fail("Sesi tidak valid. Silakan login kembali.", "UNAUTHENTICATED");
    }

    if (!existing.mustChangePassword) {
      return fail("Akun Anda tidak dalam status wajib ganti password.", "FORBIDDEN");
    }

    const passwordHash = await bcrypt.hash(parsed.value, BCRYPT_ROUNDS);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.id },
        data: {
          password: passwordHash,
          mustChangePassword: false,
          failedAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.complaintAuditLog.create({
        data: {
          action: "USER_CHANGE_PASSWORD",
          oldValue: {
            targetUserId: existing.id,
            nipp: existing.nipp,
            mustChangePassword: true,
          },
          newValue: {
            targetUserId: existing.id,
            nipp: existing.nipp,
            mustChangePassword: false,
          },
          actorId: existing.id,
        },
      });
    });

    revalidatePath("/dashboard");
    revalidatePath("/ganti-password");

    return {
      success: true,
      data: { redirectTo: "/dashboard" },
      message: "Password berhasil diperbarui. Mengalihkan ke dashboard...",
    };
  } catch (error) {
    return mapUserError(error);
  }
}

// 7. Impor banyak pengguna baru dari hasil pratinjau Excel (Admin).
// Password awal selalu diambil dari konfigurasi server (tidak menerima password dari input/file).
export async function importUsers(
  rows: ImportUserInputRow[]
): Promise<UserActionResult<ImportUsersResult>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  if (!Array.isArray(rows) || rows.length === 0) {
    return fail("Tidak ada data pengguna yang dikirim untuk diimpor.", "VALIDATION_ERROR");
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    return fail(`Maksimal ${MAX_IMPORT_ROWS} pengguna dalam sekali impor.`, "VALIDATION_ERROR");
  }

  const validatedRows: Array<{ nipp: string; name: string; role: Role }> = [];
  const seenNipps = new Map<string, number>();
  const rowErrors: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i];
    const rowLabel = typeof raw?.rowNumber === "number" && raw.rowNumber > 0 ? raw.rowNumber : i + 1;
    const normalizedRole = typeof raw?.role === "string" ? raw.role.trim().toUpperCase() : raw?.role;
    const parsed = validateCreateUserInput({
      nipp: raw?.nipp,
      name: raw?.name,
      role: normalizedRole,
    });

    if (!parsed.valid) {
      rowErrors.push(`Baris ${rowLabel}: ${parsed.error}`);
      continue;
    }

    const prevRow = seenNipps.get(parsed.value.nipp);
    if (prevRow !== undefined) {
      rowErrors.push(`Baris ${rowLabel}: NIPP ${parsed.value.nipp} duplikat dengan baris ${prevRow}.`);
      continue;
    }

    seenNipps.set(parsed.value.nipp, rowLabel);
    validatedRows.push({
      nipp: parsed.value.nipp,
      name: parsed.value.name,
      role: parsed.value.role as Role,
    });
  }

  if (rowErrors.length > 0) {
    const preview = rowErrors.slice(0, 3).join(" | ");
    const suffix = rowErrors.length > 3 ? ` (dan ${rowErrors.length - 3} baris bermasalah lainnya)` : "";
    return fail(`${preview}${suffix}`, "VALIDATION_ERROR");
  }

  // Ambil password awal per role dari konfigurasi server dan hash sekali per password unik.
  const passwordByRole = new Map<Role, string>();
  for (const item of validatedRows) {
    if (!passwordByRole.has(item.role)) {
      const resolved = resolveDefaultPasswordOrFail(item.role);
      if (!resolved.ok) return resolved.response;
      passwordByRole.set(item.role, resolved.password);
    }
  }

  try {
    const existingRows = await prisma.user.findMany({
      where: { nipp: { in: validatedRows.map((r) => r.nipp) } },
      select: { nipp: true },
    });
    if (existingRows.length > 0) {
      const listed = existingRows.slice(0, 5).map((u) => u.nipp).join(", ");
      const extra = existingRows.length > 5 ? ` (dan ${existingRows.length - 5} lainnya)` : "";
      return fail(`NIPP berikut sudah terdaftar di sistem: ${listed}${extra}.`, "DUPLICATE");
    }

    const hashByPlain = new Map<string, string>();
    for (const plain of Array.from(new Set(passwordByRole.values()))) {
      hashByPlain.set(plain, await bcrypt.hash(plain, BCRYPT_ROUNDS));
    }

    const created = await prisma.$transaction(async (tx) => {
      const inserted: SelectedUserRow[] = [];
      for (const item of validatedRows) {
        const plain = passwordByRole.get(item.role)!;
        const passwordHash = hashByPlain.get(plain)!;
        const user = await tx.user.create({
          data: {
            nipp: item.nipp,
            name: item.name,
            role: item.role,
            password: passwordHash,
            isActive: true,
            mustChangePassword: true,
          },
          select: USER_SELECT,
        });
        inserted.push(user);
      }

      await tx.complaintAuditLog.create({
        data: {
          action: "USER_IMPORT",
          newValue: {
            importedCount: inserted.length,
            users: inserted.map((u) => ({
              targetUserId: u.id,
              nipp: u.nipp,
              name: u.name,
              role: u.role,
            })),
          },
          actorId: guard.actor.id,
        },
      });

      return inserted;
    });

    revalidatePath("/dashboard");
    return {
      success: true,
      data: {
        importedCount: created.length,
        users: created.map(toManagedUserItem),
      },
      message: `Berhasil mengimpor ${created.length} pengguna baru. Semua akun wajib mengganti password saat login pertama.`,
    };
  } catch (error) {
    return mapUserError(error);
  }
}
