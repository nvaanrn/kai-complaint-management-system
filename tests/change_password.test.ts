import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  bcryptHash: vi.fn(),
  revalidatePath: vi.fn(),
  transaction: vi.fn(),
  user: {
    findUnique: vi.fn(),
  },
  tx: {
    user: {
      update: vi.fn(),
    },
    complaintAuditLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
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

import { changeOwnPassword } from "@/app/actions/users";
import { Role } from "@/types/database";

const pendingUser = {
  id: "u-10",
  name: "Bumi Arnakala",
  nipp: "9987459004",
  role: Role.VERIFIKATOR,
  mustChangePassword: true,
};

const savedEnv = { ...process.env };

describe("changeOwnPassword (Tahap 5.4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env = {
      ...savedEnv,
      DEFAULT_PASSWORD: "password123",
      DEFAULT_PASSWORD_PIC: "picAwal99",
    };
    mocks.transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(mocks.tx));
    mocks.getCurrentUser.mockResolvedValue(pendingUser);
    mocks.bcryptHash.mockResolvedValue("$2a$10$newhash");
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it("memanggil getCurrentUser dengan allowPendingPasswordChange=true dan menolak bila belum login", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const res = await changeOwnPassword({
      newPassword: "KeretaApi#2026",
      confirmPassword: "KeretaApi#2026",
    });
    expect(mocks.getCurrentUser).toHaveBeenCalledWith({ allowPendingPasswordChange: true });
    expect(res.success).toBe(false);
    expect(res.code).toBe("UNAUTHENTICATED");
  });

  it("menolak password baru yang sama dengan NIPP atau password awal atau tidak cocok konfirmasinya", async () => {
    const sameNipp = await changeOwnPassword({
      newPassword: "9987459004",
      confirmPassword: "9987459004",
    });
    const sameDefault = await changeOwnPassword({
      newPassword: "password123",
      confirmPassword: "password123",
    });
    const sameRoleDefault = await changeOwnPassword({
      newPassword: "picAwal99",
      confirmPassword: "picAwal99",
    });
    const mismatch = await changeOwnPassword({
      newPassword: "KeretaApi#2026",
      confirmPassword: "KeretaApi#2027",
    });
    const edgeSpace = await changeOwnPassword({
      newPassword: " KeretaApi#2026",
      confirmPassword: " KeretaApi#2026",
    });

    expect([
      sameNipp.code,
      sameDefault.code,
      sameRoleDefault.code,
      mismatch.code,
      edgeSpace.code,
    ]).toEqual([
      "VALIDATION_ERROR",
      "VALIDATION_ERROR",
      "VALIDATION_ERROR",
      "VALIDATION_ERROR",
      "VALIDATION_ERROR",
    ]);
    expect(mocks.tx.user.update).not.toHaveBeenCalled();
  });

  it("menolak jika akun tidak sedang dalam status mustChangePassword=true", async () => {
    mocks.user.findUnique.mockResolvedValue({
      id: "u-10",
      nipp: "9987459004",
      isActive: true,
      mustChangePassword: false,
    });

    const res = await changeOwnPassword({
      newPassword: "KeretaApi#2026",
      confirmPassword: "KeretaApi#2026",
    });
    expect(res.success).toBe(false);
    expect(res.code).toBe("FORBIDDEN");
    expect(mocks.tx.user.update).not.toHaveBeenCalled();
  });

  it("menolak jika user di database tidak aktif", async () => {
    mocks.user.findUnique.mockResolvedValue({
      id: "u-10",
      nipp: "9987459004",
      isActive: false,
      mustChangePassword: true,
    });

    const res = await changeOwnPassword({
      newPassword: "KeretaApi#2026",
      confirmPassword: "KeretaApi#2026",
    });
    expect(res.success).toBe(false);
    expect(res.code).toBe("UNAUTHENTICATED");
    expect(mocks.tx.user.update).not.toHaveBeenCalled();
  });

  it("memperbarui password hash, set mustChangePassword=false, bersihkan lockout, dan catat audit tanpa password", async () => {
    mocks.user.findUnique.mockResolvedValue({
      id: "u-10",
      nipp: "9987459004",
      isActive: true,
      mustChangePassword: true,
    });
    mocks.tx.user.update.mockResolvedValue({ id: "u-10" });
    mocks.tx.complaintAuditLog.create.mockResolvedValue({ id: "log-10" });

    const res = await changeOwnPassword({
      newPassword: "KeretaApi#2026",
      confirmPassword: "KeretaApi#2026",
    });

    expect(res.success).toBe(true);
    expect(res.data?.redirectTo).toBe("/dashboard");
    expect(mocks.bcryptHash).toHaveBeenCalledWith("KeretaApi#2026", 10);
    expect(mocks.tx.user.update).toHaveBeenCalledWith({
      where: { id: "u-10" },
      data: {
        password: "$2a$10$newhash",
        mustChangePassword: false,
        failedAttempts: 0,
        lockedUntil: null,
      },
    });

    const auditData = mocks.tx.complaintAuditLog.create.mock.calls[0][0].data;
    expect(auditData.action).toBe("USER_CHANGE_PASSWORD");
    expect(auditData.actorId).toBe("u-10");
    expect(auditData.oldValue.mustChangePassword).toBe(true);
    expect(auditData.newValue.mustChangePassword).toBe(false);
    expect(JSON.stringify(auditData)).not.toContain("KeretaApi#2026");
    expect(JSON.stringify(auditData)).not.toContain("$2a$10$newhash");
    expect(JSON.stringify(res)).not.toContain("KeretaApi#2026");
    expect(JSON.stringify(res)).not.toContain("$2a$10$newhash");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/dashboard");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/ganti-password");
  });
});
