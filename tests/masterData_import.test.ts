import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => {
  const delegate = () => ({
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  });
  return {
    getCurrentUser: vi.fn(),
    transaction: vi.fn(),
    area: delegate(),
    source: delegate(),
    category: delegate(),
    holiday: delegate(),
    tx: {
      operationalArea: { create: vi.fn() },
      complaintCategoryMaster: { create: vi.fn() },
      complaintSource: { create: vi.fn() },
      holiday: { create: vi.fn() },
    },
    complaintCount: vi.fn(),
  };
});

vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    operationalArea: mocks.area,
    complaintSource: mocks.source,
    complaintCategoryMaster: mocks.category,
    holiday: mocks.holiday,
    complaint: { count: mocks.complaintCount },
    $transaction: (fn: (tx: unknown) => unknown) => mocks.transaction(fn),
  },
}));

import { importMasterData } from "@/app/actions/masterData";
import { DEFAULT_CATEGORY_NAME } from "@/lib/masterDataRules";
import { Role } from "@/types/database";

const admin = { id: "u-admin", name: "Admin", nipp: "9987459001", role: Role.ADMIN };
const pic = { id: "u-pic", name: "PIC", nipp: "9987459002", role: Role.PIC };
const verifikator = { id: "u-ver", name: "Verif", nipp: "9987459003", role: Role.VERIFIKATOR };

describe("Server action master data: importMasterData (Tahap 5.7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentUser.mockResolvedValue(admin);
    mocks.transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(mocks.tx));
    mocks.area.findMany.mockResolvedValue([]);
    mocks.category.findMany.mockResolvedValue([]);
    mocks.source.findMany.mockResolvedValue([]);
    mocks.holiday.findMany.mockResolvedValue([]);
  });

  it("menolak unauthenticated dan non-admin", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const unauth = await importMasterData([{ kind: "area", name: "Daop 3 Cirebon" }]);
    expect(unauth.code).toBe("UNAUTHENTICATED");

    for (const actor of [pic, verifikator]) {
      mocks.getCurrentUser.mockResolvedValue(actor);
      const forb = await importMasterData([{ kind: "area", name: "Daop 3 Cirebon" }]);
      expect(forb.code).toBe("FORBIDDEN");
    }
    expect(mocks.tx.operationalArea.create).not.toHaveBeenCalled();
  });

  it("menolak batch kosong, duplikat case-insensitive dalam batch, kategori bawaan, atau SLA tidak valid", async () => {
    const empty = await importMasterData([]);
    expect(empty.code).toBe("VALIDATION_ERROR");

    const dup = await importMasterData([
      { kind: "area", rowNumber: 2, name: "Daop 3 Cirebon" },
      { kind: "area", rowNumber: 3, name: "daop 3 cirebon" },
    ]);
    expect(dup.code).toBe("VALIDATION_ERROR");
    expect(dup.error).toContain("duplikat");

    const protectedCat = await importMasterData([
      { kind: "category", rowNumber: 2, name: DEFAULT_CATEGORY_NAME, slaDays: 1 },
    ]);
    expect(protectedCat.code).toBe("VALIDATION_ERROR");

    const badSla = await importMasterData([
      { kind: "category", rowNumber: 2, name: "Kategori Baru", slaDays: 0 },
    ]);
    expect(badSla.code).toBe("VALIDATION_ERROR");

    const badDate = await importMasterData([
      { kind: "holiday", rowNumber: 2, date: "17-08-2026", name: "HUT RI" },
    ]);
    expect(badDate.code).toBe("VALIDATION_ERROR");
    expect(mocks.tx.operationalArea.create).not.toHaveBeenCalled();
  });

  it("menolak DUPLICATE jika data sudah ada di database (case-insensitive atau tanggal sama)", async () => {
    mocks.area.findMany.mockResolvedValue([{ name: "Daop 1 Jakarta" }]);
    const resArea = await importMasterData([{ kind: "area", name: "daop 1 jakarta" }]);
    expect(resArea.code).toBe("DUPLICATE");
    expect(mocks.tx.operationalArea.create).not.toHaveBeenCalled();

    mocks.area.findMany.mockResolvedValue([]);
    mocks.holiday.findMany.mockResolvedValue([{ date: new Date("2026-12-25T00:00:00.000Z") }]);
    const resHol = await importMasterData([
      { kind: "holiday", date: "2026-12-25", name: "Natal" },
    ]);
    expect(resHol.code).toBe("DUPLICATE");
    expect(mocks.tx.holiday.create).not.toHaveBeenCalled();
  });

  it("mengimpor keempat jenis master data secara atomik dalam satu transaksi", async () => {
    const res = await importMasterData([
      { kind: "area", rowNumber: 2, name: "  Daop 3   Cirebon " },
      { kind: "category", rowNumber: 2, name: "Keterlambatan", slaDays: 2, description: " Jadwal KA " },
      { kind: "source", rowNumber: 2, name: "WhatsApp KAI" },
      { kind: "holiday", rowNumber: 2, date: "2026-08-17", name: "HUT   RI" },
    ]);

    expect(res.success).toBe(true);
    expect(res.data).toEqual({
      importedCount: 4,
      breakdown: { areas: 1, categories: 1, sources: 1, holidays: 1 },
    });

    expect(mocks.tx.operationalArea.create).toHaveBeenCalledWith({
      data: { name: "Daop 3 Cirebon" },
    });
    expect(mocks.tx.complaintCategoryMaster.create).toHaveBeenCalledWith({
      data: { name: "Keterlambatan", slaHours: 48, description: "Jadwal KA" },
    });
    expect(mocks.tx.complaintSource.create).toHaveBeenCalledWith({
      data: { name: "WhatsApp KAI" },
    });
    expect(mocks.tx.holiday.create).toHaveBeenCalledWith({
      data: { date: new Date("2026-08-17T00:00:00.000Z"), name: "HUT RI" },
    });
  });
});
