import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  bcryptHash: vi.fn(),
  transaction: vi.fn(),
  user: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
  tx: {
    user: {
      create: vi.fn(),
      update: vi.fn(),
    },
    complaintAuditLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("bcryptjs", () => ({
  default: { hash: mocks.bcryptHash },
  hash: mocks.bcryptHash,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: mocks.user,
    $transaction: (fn: (tx: unknown) => unknown) => mocks.transaction(fn),
  },
}));

import {
  listUsers,
  createUser,
  updateUser,
  setUserActive,
  resetUserPassword,
  importUsers,
} from "@/app/actions/users";
import { Role } from "@/types/database";

const admin = { id: "u-admin", name: "Admin", nipp: "9987459001", role: Role.ADMIN };
const pic = { id: "u-pic", name: "PIC", nipp: "9987459002", role: Role.PIC };
const verifikator = { id: "u-ver", name: "Verif", nipp: "9987459003", role: Role.VERIFIKATOR };

function makeUserRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "u-target",
    nipp: "9987459010",
    name: "Dewi Lestari",
    role: Role.PIC,
    isActive: true,
    mustChangePassword: true,
    failedAttempts: 0,
    lockedUntil: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    ...overrides,
  };
}

const savedEnv = { ...process.env };

describe("Server action user: hak akses", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...savedEnv, DEFAULT_PASSWORD: "password123" };
    mocks.transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(mocks.tx));
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it("menolak jika belum login", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const l = await listUsers();
    const c = await createUser({ nipp: "9987459010", name: "Dewi", role: "PIC" });
    const u = await updateUser("u-target", { name: "Baru" });
    const s = await setUserActive("u-target", false);
    const r = await resetUserPassword("u-target");
    expect([l.code, c.code, u.code, s.code, r.code]).toEqual([
      "UNAUTHENTICATED",
      "UNAUTHENTICATED",
      "UNAUTHENTICATED",
      "UNAUTHENTICATED",
      "UNAUTHENTICATED",
    ]);
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
    expect(mocks.tx.user.update).not.toHaveBeenCalled();
  });

  it("menolak PIC dan Verifikator untuk semua aksi", async () => {
    for (const actor of [pic, verifikator]) {
      mocks.getCurrentUser.mockResolvedValue(actor);
      const l = await listUsers();
      const c = await createUser({ nipp: "9987459010", name: "Dewi", role: "PIC" });
      const u = await updateUser("u-target", { name: "Baru" });
      const s = await setUserActive("u-target", false);
      const r = await resetUserPassword("u-target");
      expect([l.code, c.code, u.code, s.code, r.code]).toEqual([
        "FORBIDDEN",
        "FORBIDDEN",
        "FORBIDDEN",
        "FORBIDDEN",
        "FORBIDDEN",
      ]);
    }
    expect(mocks.user.findMany).not.toHaveBeenCalled();
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
    expect(mocks.tx.user.update).not.toHaveBeenCalled();
  });
});

describe("Server action user: listUsers & createUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...savedEnv, DEFAULT_PASSWORD: "password123" };
    delete process.env.DEFAULT_PASSWORD_ADMIN;
    delete process.env.DEFAULT_PASSWORD_PIC;
    delete process.env.DEFAULT_PASSWORD_VERIFIKATOR;
    mocks.getCurrentUser.mockResolvedValue(admin);
    mocks.transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(mocks.tx));
    mocks.bcryptHash.mockResolvedValue("$2a$10$hashedvalue");
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it("listUsers mengembalikan daftar user tanpa field password", async () => {
    mocks.user.findMany.mockResolvedValue([makeUserRow()]);
    const res = await listUsers();
    expect(res.success).toBe(true);
    expect(res.data).toHaveLength(1);
    expect(res.data?.[0]).not.toHaveProperty("password");
    expect(res.data?.[0].createdAt).toBe("2026-12-01T00:00:00.000Z");

    const callArg = mocks.user.findMany.mock.calls[0][0];
    expect(callArg.select.password).toBeUndefined();
  });

  it("createUser menolak input tidak valid tanpa menyentuh database", async () => {
    const res = await createUser({ nipp: "123", name: "Dewi", role: "PIC" });
    expect(res.success).toBe(false);
    expect(res.code).toBe("VALIDATION_ERROR");
    expect(mocks.bcryptHash).not.toHaveBeenCalled();
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
  });

  it("createUser gagal dengan CONFIG_ERROR bila DEFAULT_PASSWORD kosong", async () => {
    delete process.env.DEFAULT_PASSWORD;
    const res = await createUser({ nipp: "9987459010", name: "Dewi", role: "PIC" });
    expect(res.success).toBe(false);
    expect(res.code).toBe("CONFIG_ERROR");
    expect(mocks.bcryptHash).not.toHaveBeenCalled();
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
  });

  it("createUser menghash password awal, set mustChangePassword=true, dan tidak mengembalikan password/hash", async () => {
    process.env.DEFAULT_PASSWORD_VERIFIKATOR = "verifAwal99";
    const row = makeUserRow({ nipp: "9987459010", name: "Dewi Lestari", role: Role.VERIFIKATOR });
    mocks.tx.user.create.mockResolvedValue(row);
    mocks.tx.complaintAuditLog.create.mockResolvedValue({ id: "log-1" });

    const res = await createUser({
      nipp: " 9987459010 ",
      name: "  Dewi   Lestari ",
      role: "VERIFIKATOR",
    });

    expect(res.success).toBe(true);
    expect(mocks.bcryptHash).toHaveBeenCalledWith("verifAwal99", 10);
    expect(mocks.tx.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          nipp: "9987459010",
          name: "Dewi Lestari",
          role: Role.VERIFIKATOR,
          password: "$2a$10$hashedvalue",
          isActive: true,
          mustChangePassword: true,
        },
      })
    );
    expect(JSON.stringify(res)).not.toContain("verifAwal99");
    expect(JSON.stringify(res)).not.toContain("$2a$10$hashedvalue");

    const auditCall = mocks.tx.complaintAuditLog.create.mock.calls[0][0].data;
    expect(auditCall.action).toBe("USER_CREATE");
    expect(auditCall.actorId).toBe(admin.id);
    expect(JSON.stringify(auditCall)).not.toContain("verifAwal99");
    expect(JSON.stringify(auditCall)).not.toContain("$2a$10$hashedvalue");
  });

  it("createUser menangani NIPP kembar (P2002) sebagai DUPLICATE", async () => {
    mocks.tx.user.create.mockRejectedValue({ code: "P2002" });
    const res = await createUser({ nipp: "9987459010", name: "Dewi", role: "PIC" });
    expect(res.success).toBe(false);
    expect(res.code).toBe("DUPLICATE");
  });
});

describe("Server action user: updateUser & setUserActive", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentUser.mockResolvedValue(admin);
    mocks.transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(mocks.tx));
  });

  it("Admin tidak boleh menonaktifkan atau menurunkan role akunnya sendiri", async () => {
    const deact = await setUserActive(admin.id, false);
    const demote = await updateUser(admin.id, { role: "PIC" });
    expect(deact.code).toBe("FORBIDDEN");
    expect(demote.code).toBe("FORBIDDEN");
    expect(mocks.user.findUnique).not.toHaveBeenCalled();
    expect(mocks.tx.user.update).not.toHaveBeenCalled();
  });

  it("Admin lain boleh mengubah atau menonaktifkan akun Admin lain", async () => {
    const otherAdmin = makeUserRow({ id: "u-admin-2", nipp: "9987459099", role: Role.ADMIN });
    mocks.user.findUnique.mockResolvedValue(otherAdmin);
    mocks.tx.user.update.mockResolvedValue({ ...otherAdmin, isActive: false });
    mocks.tx.complaintAuditLog.create.mockResolvedValue({ id: "log-2" });

    const res = await setUserActive("u-admin-2", false);
    expect(res.success).toBe(true);
    expect(res.data?.isActive).toBe(false);
    expect(mocks.tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "u-admin-2" },
        data: { isActive: false },
      })
    );
  });

  it("mengembalikan NOT_FOUND jika user tidak ditemukan", async () => {
    mocks.user.findUnique.mockResolvedValue(null);
    const res = await updateUser("tidak-ada", { name: "Baru" });
    expect(res.success).toBe(false);
    expect(res.code).toBe("NOT_FOUND");
  });

  it("tidak menulis ke database bila nilai sama dengan data sekarang", async () => {
    mocks.user.findUnique.mockResolvedValue(makeUserRow());
    const res = await updateUser("u-target", { name: "  Dewi Lestari  " });
    expect(res.success).toBe(true);
    expect(mocks.tx.user.update).not.toHaveBeenCalled();
    expect(mocks.tx.complaintAuditLog.create).not.toHaveBeenCalled();
  });

  it("memperbarui NIPP, nama, dan role serta menangani DUPLICATE P2002", async () => {
    mocks.user.findUnique.mockResolvedValue(makeUserRow());
    mocks.tx.user.update.mockResolvedValue(
      makeUserRow({ nipp: "9987459011", name: "Dewi Baru", role: Role.VERIFIKATOR })
    );
    mocks.tx.complaintAuditLog.create.mockResolvedValue({ id: "log-3" });

    const ok = await updateUser("u-target", {
      nipp: "9987459011",
      name: "Dewi Baru",
      role: "VERIFIKATOR",
    });
    expect(ok.success).toBe(true);
    expect(mocks.tx.complaintAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "USER_UPDATE",
          oldValue: {
            targetUserId: "u-target",
            nipp: "9987459010",
            name: "Dewi Lestari",
            role: Role.PIC,
          },
          newValue: {
            targetUserId: "u-target",
            nipp: "9987459011",
            name: "Dewi Baru",
            role: "VERIFIKATOR",
          },
        }),
      })
    );

    mocks.tx.user.update.mockRejectedValueOnce({ code: "P2002" });
    const dup = await updateUser("u-target", { nipp: "9987459002" });
    expect(dup.code).toBe("DUPLICATE");
  });
});

describe("Server action user: resetUserPassword", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...savedEnv, DEFAULT_PASSWORD: "password123" };
    delete process.env.DEFAULT_PASSWORD_ADMIN;
    delete process.env.DEFAULT_PASSWORD_PIC;
    delete process.env.DEFAULT_PASSWORD_VERIFIKATOR;
    mocks.getCurrentUser.mockResolvedValue(admin);
    mocks.transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(mocks.tx));
    mocks.bcryptHash.mockResolvedValue("$2a$10$resethash");
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it("mereset password ke default role, set mustChangePassword=true, dan bersihkan lockout", async () => {
    const lockedUser = makeUserRow({
      mustChangePassword: false,
      failedAttempts: 0,
      lockedUntil: new Date("2099-01-01T00:00:00.000Z"),
    });
    mocks.user.findUnique.mockResolvedValue(lockedUser);
    mocks.tx.user.update.mockResolvedValue(
      makeUserRow({ mustChangePassword: true, failedAttempts: 0, lockedUntil: null })
    );
    mocks.tx.complaintAuditLog.create.mockResolvedValue({ id: "log-4" });

    const res = await resetUserPassword("u-target");

    expect(res.success).toBe(true);
    expect(mocks.bcryptHash).toHaveBeenCalledWith("password123", 10);
    expect(mocks.tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "u-target" },
        data: {
          password: "$2a$10$resethash",
          mustChangePassword: true,
          failedAttempts: 0,
          lockedUntil: null,
        },
      })
    );
    expect(res.data?.lockedUntil).toBeNull();
    expect(res.data?.mustChangePassword).toBe(true);
    expect(JSON.stringify(res)).not.toContain("password123");
    expect(JSON.stringify(res)).not.toContain("$2a$10$resethash");

    const auditCall = mocks.tx.complaintAuditLog.create.mock.calls[0][0].data;
    expect(auditCall.action).toBe("USER_RESET_PASSWORD");
    expect(auditCall.oldValue.wasLocked).toBe(true);
    expect(JSON.stringify(auditCall)).not.toContain("password123");
    expect(JSON.stringify(auditCall)).not.toContain("$2a$10$resethash");
  });

  it("gagal dengan CONFIG_ERROR bila password awal belum dikonfigurasi", async () => {
    delete process.env.DEFAULT_PASSWORD;
    mocks.user.findUnique.mockResolvedValue(makeUserRow());

    const res = await resetUserPassword("u-target");
    expect(res.success).toBe(false);
    expect(res.code).toBe("CONFIG_ERROR");
    expect(mocks.tx.user.update).not.toHaveBeenCalled();
  });

  it("mengembalikan NOT_FOUND jika user tidak ditemukan", async () => {
    mocks.user.findUnique.mockResolvedValue(null);
    const res = await resetUserPassword("tidak-ada");
    expect(res.success).toBe(false);
    expect(res.code).toBe("NOT_FOUND");
  });
});

describe("Server action user: importUsers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...savedEnv, DEFAULT_PASSWORD: "password123" };
    delete process.env.DEFAULT_PASSWORD_ADMIN;
    delete process.env.DEFAULT_PASSWORD_PIC;
    delete process.env.DEFAULT_PASSWORD_VERIFIKATOR;
    mocks.getCurrentUser.mockResolvedValue(admin);
    mocks.transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(mocks.tx));
    mocks.bcryptHash.mockResolvedValue("$2a$10$importhash");
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it("menolak unauthenticated dan non-admin", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const unauth = await importUsers([{ nipp: "9987459010", name: "Dewi", role: "PIC" }]);
    expect(unauth.code).toBe("UNAUTHENTICATED");

    mocks.getCurrentUser.mockResolvedValue(pic);
    const forb = await importUsers([{ nipp: "9987459010", name: "Dewi", role: "PIC" }]);
    expect(forb.code).toBe("FORBIDDEN");
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
  });

  it("menolak batch kosong, duplikat dalam batch, atau data tidak valid tanpa menyentuh DB", async () => {
    const empty = await importUsers([]);
    expect(empty.code).toBe("VALIDATION_ERROR");

    const dup = await importUsers([
      { rowNumber: 2, nipp: "9987459010", name: "Dewi", role: "PIC" },
      { rowNumber: 3, nipp: "9987459010", name: "Budi", role: "ADMIN" },
    ]);
    expect(dup.code).toBe("VALIDATION_ERROR");
    expect(dup.error).toContain("duplikat");
    expect(mocks.user.findMany).not.toHaveBeenCalled();
  });

  it("menolak CONFIG_ERROR jika DEFAULT_PASSWORD belum dikonfigurasi", async () => {
    delete process.env.DEFAULT_PASSWORD;
    const res = await importUsers([{ rowNumber: 2, nipp: "9987459010", name: "Dewi", role: "PIC" }]);
    expect(res.code).toBe("CONFIG_ERROR");
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
  });

  it("menolak DUPLICATE jika ada NIPP yang sudah terdaftar di database", async () => {
    mocks.user.findMany.mockResolvedValue([{ nipp: "9987459010" }]);
    const res = await importUsers([{ rowNumber: 2, nipp: "9987459010", name: "Dewi", role: "PIC" }]);
    expect(res.code).toBe("DUPLICATE");
    expect(res.error).toContain("9987459010");
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
  });

  it("mengimpor banyak user dengan password dari env server, mustChangePassword=true, dan mencatat audit USER_IMPORT", async () => {
    mocks.user.findMany.mockResolvedValue([]);
    mocks.tx.user.create
      .mockResolvedValueOnce(makeUserRow({ id: "u-1", nipp: "0012345678", name: "Dewi Lestari", role: Role.PIC }))
      .mockResolvedValueOnce(makeUserRow({ id: "u-2", nipp: "998745900112345678", name: "Andi Verif", role: Role.VERIFIKATOR }));
    mocks.tx.complaintAuditLog.create.mockResolvedValue({ id: "log-import" });

    const payload = [
      { rowNumber: 2, nipp: "0012345678", name: "Dewi   Lestari", role: "pic", password: "ignoredPassword" },
      { rowNumber: 3, nipp: "998745900112345678", name: "Andi Verif", role: "VERIFIKATOR" },
    ] as unknown as Array<{ rowNumber?: number; nipp: string; name: string; role: string }>;

    const res = await importUsers(payload);
    expect(res.success).toBe(true);
    expect(res.data?.importedCount).toBe(2);
    expect(res.data?.users).toHaveLength(2);
    expect(res.data?.users[0].nipp).toBe("0012345678");
    // Hash password server di-cache sekali untuk password plain yang sama
    expect(mocks.bcryptHash).toHaveBeenCalledTimes(1);
    expect(mocks.bcryptHash).toHaveBeenCalledWith("password123", 10);

    expect(mocks.tx.user.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: {
          nipp: "0012345678",
          name: "Dewi Lestari",
          role: Role.PIC,
          password: "$2a$10$importhash",
          isActive: true,
          mustChangePassword: true,
        },
      })
    );

    const auditCall = mocks.tx.complaintAuditLog.create.mock.calls[0][0].data;
    expect(auditCall.action).toBe("USER_IMPORT");
    expect(auditCall.newValue.importedCount).toBe(2);
    expect(JSON.stringify(res)).not.toContain("password123");
    expect(JSON.stringify(res)).not.toContain("$2a$10$importhash");
    expect(JSON.stringify(auditCall)).not.toContain("password123");
    expect(JSON.stringify(auditCall)).not.toContain("$2a$10$importhash");
    expect(JSON.stringify(auditCall)).not.toContain("ignoredPassword");
  });
});
