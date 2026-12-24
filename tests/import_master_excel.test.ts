import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { parseMasterDataImportWorkbook } from "@/lib/importMasterExcel";
import {
  downloadMasterDataImportTemplate,
  exportMasterDataToExcel,
} from "@/lib/exportAdminExcel";
import { DEFAULT_CATEGORY_NAME, MasterDataLists } from "@/lib/masterDataRules";
import { HolidayItem } from "@/lib/holidayRules";

async function buildWorkbookBuffer(
  build: (wb: ExcelJS.Workbook) => void
): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  build(wb);
  return await wb.xlsx.writeBuffer();
}

describe("Impor Excel Master Data: pembacaan & validasi per baris (Tahap 5.7)", () => {
  it("1. Membaca workbook multi-sheet (Wilayah, Kategori, Sumber, Hari Libur) dengan validasi lengkap", async () => {
    const buffer = await buildWorkbookBuffer((wb) => {
      const wsArea = wb.addWorksheet("Wilayah Operasional");
      wsArea.addRow(["Nama"]);
      wsArea.addRow(["  Daop 3   Cirebon "]);

      const wsCat = wb.addWorksheet("Kategori Keluhan");
      wsCat.addRow(["Nama", "Target SLA (Hari Kerja)", "Deskripsi"]);
      wsCat.addRow(["Keterlambatan Kereta", 3, "  Gangguan jadwal perjalanan "]);

      const wsSource = wb.addWorksheet("Sumber Keluhan");
      wsSource.addRow(["Nama"]);
      wsSource.addRow(["WhatsApp Resmi KAI"]);

      const wsHoliday = wb.addWorksheet("Hari Libur");
      wsHoliday.addRow(["Tanggal", "Keterangan"]);
      wsHoliday.addRow(["2026-08-17", "HUT Kemerdekaan RI"]);
      // Tanggal native Date Excel pada akhir pekan (Sabtu 2026-12-26) -> valid + peringatan
      wsHoliday.addRow([new Date("2026-12-26T00:00:00.000Z"), "Cuti Bersama Akhir Pekan"]);
    });

    const result = await parseMasterDataImportWorkbook(buffer);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.validCount).toBe(5);
    expect(result.invalidCount).toBe(0);
    expect(result.warningCount).toBe(1);
    expect(result.countsByKind).toEqual({
      area: { total: 1, valid: 1, invalid: 0 },
      category: { total: 1, valid: 1, invalid: 0 },
      source: { total: 1, valid: 1, invalid: 0 },
      holiday: { total: 2, valid: 2, invalid: 0 },
    });

    const areaRow = result.rows.find((r) => r.kind === "area")!;
    expect(areaRow.name).toBe("Daop 3 Cirebon");

    const catRow = result.rows.find((r) => r.kind === "category")!;
    expect(catRow.slaDays).toBe(3);
    expect(catRow.description).toBe("Gangguan jadwal perjalanan");

    const holidayRows = result.rows.filter((r) => r.kind === "holiday");
    expect(holidayRows[0].date).toBe("2026-08-17");
    expect(holidayRows[1].date).toBe("2026-12-26");
    expect(holidayRows[1].warning).toContain("akhir pekan");
  });

  it("2. Mendeteksi duplikat dalam file (case-insensitive), data sudah ada, kategori sistem, SLA invalid, dan tanggal invalid", async () => {
    const existingMasterData: MasterDataLists = {
      areas: [{ id: "a1", name: "Daop 1 Jakarta", isActive: true, usageCount: 2 }],
      categories: [{ id: "c1", name: "Fasilitas Kereta", isActive: true, usageCount: 1, slaHours: 48 }],
      sources: [{ id: "s1", name: "Contact Center 121", isActive: true, usageCount: 0 }],
    };
    const existingHolidays: HolidayItem[] = [
      { id: "h1", date: "2026-12-25", name: "Hari Raya Natal" },
    ];

    const buffer = await buildWorkbookBuffer((wb) => {
      const wsArea = wb.addWorksheet("Wilayah Operasional");
      wsArea.addRow(["Nama"]);
      wsArea.addRow(["daop 1 jakarta"]); // sudah ada (case-insensitive)
      wsArea.addRow(["Daop 4 Semarang"]);
      wsArea.addRow(["daop 4 semarang"]); // duplikat dalam file

      const wsCat = wb.addWorksheet("Kategori Keluhan");
      wsCat.addRow(["Nama", "Target SLA (Hari Kerja)", "Deskripsi"]);
      wsCat.addRow([DEFAULT_CATEGORY_NAME, 1, ""]); // kategori bawaan sistem
      wsCat.addRow(["Kategori SLA Desimal", "1.5", ""]); // SLA bukan bilangan bulat
      wsCat.addRow(["Kategori SLA Kebesaran", 31, ""]); // SLA > 30

      const wsHoliday = wb.addWorksheet("Hari Libur");
      wsHoliday.addRow(["Tanggal", "Keterangan"]);
      wsHoliday.addRow(["2026-12-25", "Natal"]); // sudah terdaftar
      wsHoliday.addRow(["25/12/2026", "Format Salah"]); // format bukan YYYY-MM-DD
    });

    const result = await parseMasterDataImportWorkbook(buffer, {
      existingMasterData,
      existingHolidays,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.validCount).toBe(1); // hanya Daop 4 Semarang
    expect(result.invalidCount).toBe(7);

    const areaRows = result.rows.filter((r) => r.kind === "area");
    expect(areaRows[0].valid).toBe(false);
    expect(areaRows[0].error).toContain("sudah terdaftar");
    expect(areaRows[1].valid).toBe(true);
    expect(areaRows[2].valid).toBe(false);
    expect(areaRows[2].error).toContain("duplikat di file");

    const catRows = result.rows.filter((r) => r.kind === "category");
    expect(catRows[0].error).toContain("bawaan sistem");
    expect(catRows[1].error).toContain("bilangan bulat");
    expect(catRows[2].error).toContain("antara 1 dan 30");

    const holRows = result.rows.filter((r) => r.kind === "holiday");
    expect(holRows[0].error).toContain("sudah terdaftar");
    expect(holRows[1].error).toContain("YYYY-MM-DD");
  });

  it("3. Kompatibel dengan file hasil Ekspor Excel Master Data dan mendukung single-sheet fallback", async () => {
    const masterData: MasterDataLists = {
      areas: [{ id: "a1", name: "Daop 1 Jakarta", isActive: true, usageCount: 3 }],
      categories: [{ id: "c1", name: "Tiket dan Sistem", isActive: true, usageCount: 2, slaHours: 24 }],
      sources: [{ id: "s1", name: "Email", isActive: true, usageCount: 1 }],
    };
    const holidays: HolidayItem[] = [{ id: "h1", date: "2026-12-25", name: "Natal" }];

    const exported = await exportMasterDataToExcel(masterData, holidays);
    const parsedExport = await parseMasterDataImportWorkbook(exported.buffer, {
      existingMasterData: masterData,
      existingHolidays: holidays,
    });
    expect(parsedExport.ok).toBe(true);
    if (parsedExport.ok) {
      expect(parsedExport.rows).toHaveLength(4);
      expect(parsedExport.validCount).toBe(0); // semua sudah terdaftar
      expect(parsedExport.invalidCount).toBe(4);
    }

    const singleSheet = await buildWorkbookBuffer((wb) => {
      const ws = wb.addWorksheet("Sheet1");
      ws.addRow(["Nama"]);
      ws.addRow(["Daop 6 Yogyakarta"]);
    });
    const parsedSingle = await parseMasterDataImportWorkbook(singleSheet, {
      fallbackKind: "area",
    });
    expect(parsedSingle.ok).toBe(true);
    if (parsedSingle.ok) {
      expect(parsedSingle.rows[0].kind).toBe("area");
      expect(parsedSingle.rows[0].valid).toBe(true);
    }
  });

  it("4. Menolak file rusak atau sheet yang tidak dikenali, dan menyediakan template valid", async () => {
    const corrupt = new TextEncoder().encode("bukan-excel").buffer;
    const resCorrupt = await parseMasterDataImportWorkbook(corrupt);
    expect(resCorrupt.ok).toBe(false);

    const unknownSheet = await buildWorkbookBuffer((wb) => {
      const ws = wb.addWorksheet("Random");
      ws.addRow(["KolomA"]);
      ws.addRow(["Isi"]);
    });
    const resUnknown = await parseMasterDataImportWorkbook(unknownSheet);
    expect(resUnknown.ok).toBe(false);

    const template = await downloadMasterDataImportTemplate({
      now: new Date("2026-12-04T05:00:00.000Z"),
    });
    expect(template.fileName).toBe("Template_Impor_Master_Data_SIDOKPP_20261204.xlsx");

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(template.buffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Wilayah Operasional",
      "Kategori Keluhan",
      "Sumber Keluhan",
      "Hari Libur",
      "Petunjuk",
    ]);
    expect(wb.getWorksheet("Hari Libur")?.getRow(2).getCell(1).numFmt).toBe("@");
  });
});
