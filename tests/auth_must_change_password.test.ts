import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("next-auth", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("@/lib/auth-options", () => ({ authOptions: {} }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: mocks.findUnique,
    },
  },
}));

import { getCurrentUser, requireUser } from "@/lib/auth";
import { Role } from "@/types/database";

describe("getCurrentUser & requireUser: proteksi mustChangePassword", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getServerSession.mockResolvedValue({ user: { id: "u-1" } });
  });

  it("menolak user dengan mustChangePassword=true pada pemanggilan default", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "u-1",
      name: "Dewi",
      nipp: "9987459010",
      role: Role.PIC,
      isActive: true,
      mustChangePassword: true,
    });

    const user = await getCurrentUser();
    expect(user).toBeNull();
    await expect(requireUser()).rejects.toThrow(/Unauthorized/i);
  });

  it("mengizinkan user mustChangePassword=true jika allowPendingPasswordChange=true", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "u-1",
      name: "Dewi",
      nipp: "9987459010",
      role: Role.PIC,
      isActive: true,
      mustChangePassword: true,
    });

    const user = await getCurrentUser({ allowPendingPasswordChange: true });
    expect(user).toEqual({
      id: "u-1",
      name: "Dewi",
      nipp: "9987459010",
      role: Role.PIC,
      mustChangePassword: true,
    });
  });

  it("tetap menolak user nonaktif meski allowPendingPasswordChange=true", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "u-1",
      name: "Dewi",
      nipp: "9987459010",
      role: Role.PIC,
      isActive: false,
      mustChangePassword: true,
    });

    const user = await getCurrentUser({ allowPendingPasswordChange: true });
    expect(user).toBeNull();
  });

  it("mengembalikan user normal bila mustChangePassword=false", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "u-1",
      name: "Dewi",
      nipp: "9987459010",
      role: Role.PIC,
      isActive: true,
      mustChangePassword: false,
    });

    const user = await getCurrentUser();
    expect(user).toEqual({
      id: "u-1",
      name: "Dewi",
      nipp: "9987459010",
      role: Role.PIC,
      mustChangePassword: false,
    });
  });
});
