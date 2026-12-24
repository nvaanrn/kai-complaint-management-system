import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import {
  exportUsersToExcel,
  exportMasterDataToExcel,
  ExportableUserRow,
} from "@/lib/exportAdminExcel";
import { EMPTY_MASTER_DATA, MasterDataLists } from "@/lib/masterDataRules";
import { HolidayItem } from "@/lib/holidayRules";

describe("Ekspor Excel User & Master Data (Tahap 5.5)", () => {
  it("1. Ekspor user menghasilkan sheet 'Data User' tanpa kolom atau nilai password/hash", async () => {
    const fixedNow = new Date("2026-12-03T03:30:00.000Z"); // 10:30 WIB
    const usersWithExtraSecret = [
      {
        nipp: "0012345678",
        name: "Budi Santoso",
        role: "PIC",
        isActive: true,
        mustChangePassword: true,
        lockedUntil: "2026-12-03T04:00:00.000Z", // 11:00 WIB (masih terkunci)
        createdAt: "2026-11-01T01:15:00.000Z", // 08:15 WIB
        password: "$2b$10$secretHashValueShouldNeverAppearInExcel",
        passwordHash: "$2a$10$anotherSecretHash",
      },
      {
        nipp: "998745900112345678", // 18 digit (> 15 digit presisi angka Excel)
        name: "Siti Aminah",
        role: "ADMIN",
        isActive: false,
        mustChangePassword: false,
        lockedUntil: "2026-12-03T02:00:00.000Z", // sudah lewat -> Normal
        createdAt: "2026-10-15T07:00:00.000Z", // 14:00 WIB
      },
    ] as unknown as ExportableUserRow[];

    const result = await exportUsersToExcel(usersWithExtraSecret, { now: fixedNow });
    expect(result.fileName).toBe("Data_User_SIDOKPP_20261203.xlsx");
    expect(result.buffer.byteLength).toBeGreaterThan(1000);

    const reloaded = new ExcelJS.Workbook();
    await reloaded.xlsx.load(result.buffer);

    const ws = reloaded.getWorksheet("Data User");
    expect(ws).toBeDefined();
    if (!ws) return;

    const headers = [1, 2, 3, 4, 5, 6, 7].map((c) => String(ws.getRow(1).getCell(c).value));
    expect(headers).toEqual([
      "NIPP",
      "Nama",
      "Role",
      "Status",
      "Wajib Ganti Password",
      "Status Kunci",
      "Tanggal Dibuat",
    ]);

    // Pastikan kolom NIPP tetap teks (@), mempertahankan nol di depan & 18 digit presisi
    const nippCell1 = ws.getRow(2).getCell(1);
    expect(nippCell1.value).toBe("0012345678");
    expect(nippCell1.numFmt).toBe("@");
    expect(ws.getRow(2).getCell(2).value).toBe("Budi Santoso");
    expect(ws.getRow(2).getCell(3).value).toBe("PIC");
    expect(ws.getRow(2).getCell(4).value).toBe("Aktif");
    expect(ws.getRow(2).getCell(5).value).toBe("Ya");
    expect(String(ws.getRow(2).getCell(6).value)).toContain("Terkunci");
    expect(String(ws.getRow(2).getCell(6).value)).toContain("WIB");
    expect(String(ws.getRow(2).getCell(7).value)).toContain("WIB");

    const nippCell2 = ws.getRow(3).getCell(1);
    expect(nippCell2.value).toBe("998745900112345678");
    expect(nippCell2.numFmt).toBe("@");
    expect(ws.getRow(3).getCell(4).value).toBe("Nonaktif");
    expect(ws.getRow(3).getCell(5).value).toBe("Tidak");
    expect(ws.getRow(3).getCell(6).value).toBe("Normal");

    // Pastikan tidak ada sel apa pun yang berisi hash bcrypt atau field password rahasia
    ws.eachRow((row) => {
      row.eachCell((cell) => {
        const text = String(cell.value ?? "");
        expect(text).not.toContain("$2a$");
        expect(text).not.toContain("$2b$");
        expect(text).not.toContain("secretHash");
        expect(text.toLowerCase()).not.toContain("passwordhash");
      });
    });
  });

  it("2. Ekspor Master Data menghasilkan 4 worksheet lengkap (Wilayah, Kategori, Sumber, Hari Libur)", async () => {
    const fixedNow = new Date("2026-12-03T18:00:00.000Z"); // 01:00 WIB tanggal 04 Des 2026
    const masterData: MasterDataLists = {
      areas: [
        { id: "a1", name: "Daop 1 Jakarta", isActive: true, usageCount: 5 },
        { id: "a2", name: "Daop 9 Jember", isActive: false, usageCount: 0 },
      ],
      categories: [
        {
          id: "c1",
          name: "Fasilitas Kereta",
          isActive: true,
          usageCount: 3,
          slaHours: 48,
          description: "AC, toilet, kebersihan",
        },
        {
          id: "c2",
          name: "Umum / Belum Dikategorikan",
          isActive: true,
          usageCount: 1,
          slaHours: 24,
          description: null,
        },
      ],
      sources: [{ id: "s1", name: "Contact Center 121", isActive: true, usageCount: 8 }],
    };
    const holidays: HolidayItem[] = [{ id: "h1", date: "2026-12-25", name: "Hari Raya Natal" }];

    const result = await exportMasterDataToExcel(masterData, holidays, { now: fixedNow });
    expect(result.fileName).toBe("Master_Data_SIDOKPP_20261204.xlsx");

    const reloaded = new ExcelJS.Workbook();
    await reloaded.xlsx.load(result.buffer);

    expect(reloaded.worksheets.map((w) => w.name)).toEqual([
      "Wilayah Operasional",
      "Kategori Keluhan",
      "Sumber Keluhan",
      "Hari Libur",
    ]);

    const wsArea = reloaded.getWorksheet("Wilayah Operasional")!;
    expect(wsArea.getRow(2).getCell(1).value).toBe("Daop 1 Jakarta");
    expect(wsArea.getRow(2).getCell(2).value).toBe("Aktif");
    expect(wsArea.getRow(2).getCell(3).value).toBe(5);
    expect(wsArea.getRow(3).getCell(2).value).toBe("Nonaktif");

    const wsCat = reloaded.getWorksheet("Kategori Keluhan")!;
    expect(wsCat.getRow(1).getCell(2).value).toBe("Target SLA (Hari Kerja)");
    expect(wsCat.getRow(2).getCell(1).value).toBe("Fasilitas Kereta");
    expect(wsCat.getRow(2).getCell(2).value).toBe(2);
    expect(wsCat.getRow(2).getCell(3).value).toBe("AC, toilet, kebersihan");
    expect(wsCat.getRow(2).getCell(4).value).toBe("Aktif");
    expect(wsCat.getRow(2).getCell(5).value).toBe(3);
    expect(wsCat.getRow(3).getCell(3).value).toBe("");

    const wsSource = reloaded.getWorksheet("Sumber Keluhan")!;
    expect(wsSource.getRow(2).getCell(1).value).toBe("Contact Center 121");
    expect(wsSource.getRow(2).getCell(3).value).toBe(8);

    const wsHoliday = reloaded.getWorksheet("Hari Libur")!;
    expect(wsHoliday.getRow(2).getCell(1).value).toBe("2026-12-25");
    expect(wsHoliday.getRow(2).getCell(1).numFmt).toBe("@");
    expect(wsHoliday.getRow(2).getCell(2).value).toBe("Jumat, 25 Desember 2026");
    expect(wsHoliday.getRow(2).getCell(3).value).toBe("Hari Raya Natal");
  });

  it("3. Ekspor Master Data kosong tetap menghasilkan file Excel valid", async () => {
    const result = await exportMasterDataToExcel(EMPTY_MASTER_DATA, [], {
      now: new Date("2026-12-03T05:00:00.000Z"),
    });
    const reloaded = new ExcelJS.Workbook();
    await reloaded.xlsx.load(result.buffer);
    expect(reloaded.worksheets).toHaveLength(4);
    expect(reloaded.getWorksheet("Wilayah Operasional")?.rowCount).toBe(1);
  });
});
