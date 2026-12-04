import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { parseUserImportWorkbook } from "@/lib/importUserExcel";
import { downloadUserImportTemplate, exportUsersToExcel } from "@/lib/exportAdminExcel";

async function buildWorkbookBuffer(
  build: (wb: ExcelJS.Workbook) => void
): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  build(wb);
  return await wb.xlsx.writeBuffer();
}

describe("Impor Excel User: pembacaan & validasi per baris (Tahap 5.6)", () => {
  it("1. Membaca NIPP sebagai TEKS (menjaga nol di depan dan presisi 18 digit) serta menormalkan role", async () => {
    const buffer = await buildWorkbookBuffer((wb) => {
      const ws = wb.addWorksheet("Data User");
      ws.addRow(["NIPP", "Nama", "Role"]);
      ws.addRow(["0012345678", "Budi   Santoso", "pic"]);
      ws.addRow(["998745900112345678", "Siti Aminah", "Verifikator"]);
      ws.addRow(["9987459009", "Agus Admin", "ADMIN"]);
    });

    const result = await parseUserImportWorkbook(buffer);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.validCount).toBe(3);
    expect(result.invalidCount).toBe(0);
    expect(result.warningCount).toBe(0);
    expect(result.hasIgnoredPasswordColumn).toBe(false);

    expect(result.rows[0]).toMatchObject({
      rowNumber: 2,
      nipp: "0012345678",
      name: "Budi Santoso",
      role: "PIC",
      valid: true,
    });
    expect(result.rows[1]).toMatchObject({
      rowNumber: 3,
      nipp: "998745900112345678",
      name: "Siti Aminah",
      role: "VERIFIKATOR",
      valid: true,
    });
    expect(result.rows[2]).toMatchObject({
      rowNumber: 4,
      nipp: "9987459009",
      name: "Agus Admin",
      role: "ADMIN",
      valid: true,
    });
  });

  it("2. Mengabaikan kolom password di file Excel dan kompatibel dengan file hasil Ekspor Excel", async () => {
    const exported = await exportUsersToExcel([
      {
        nipp: "0099887766",
        name: "Rina Kurnia",
        role: "PIC",
        isActive: true,
        mustChangePassword: true,
        lockedUntil: null,
        createdAt: "2026-12-01T00:00:00.000Z",
      },
    ]);

    const fromExport = await parseUserImportWorkbook(exported.buffer, {
      existingNipps: ["0099887766"],
    });
    expect(fromExport.ok).toBe(true);
    if (fromExport.ok) {
      expect(fromExport.rows[0].valid).toBe(false);
      expect(fromExport.rows[0].error).toContain("sudah terdaftar");
    }

    const withPasswordCol = await buildWorkbookBuffer((wb) => {
      const ws = wb.addWorksheet("Sheet1");
      ws.addRow(["NIPP", "Nama Lengkap", "Role", "Password"]);
      ws.addRow(["9987459011", "Dewi Lestari", "PIC", "rahasiaDariFile"]);
    });

    const parsed = await parseUserImportWorkbook(withPasswordCol);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.hasIgnoredPasswordColumn).toBe(true);
    expect(parsed.validCount).toBe(1);
    expect(JSON.stringify(parsed)).not.toContain("rahasiaDariFile");
  });

  it("3. Memberi peringatan jika sel NIPP angka <=15 digit dan menolak sel NIPP angka >15 digit yang kehilangan presisi", async () => {
    const buffer = await buildWorkbookBuffer((wb) => {
      const ws = wb.addWorksheet("Data User");
      ws.addRow(["NIPP", "Nama", "Role"]);
      // Angka aman <= 15 digit -> tetap terbaca tanpa notasi ilmiah + warning
      ws.addRow([9987459010, "User Angka Aman", "PIC"]);
      // Angka > MAX_SAFE_INTEGER (kehilangan presisi di Excel/JS) -> harus error
      ws.addRow([998745900112345678, "User Angka Terpotong", "PIC"]);
      // RichText dan Formula string tetap terbaca
      ws.addRow([
        { richText: [{ text: "0087" }, { text: "459012" }] },
        "User RichText",
        { formula: '"PIC"', result: "PIC" },
      ]);
    });

    const result = await parseUserImportWorkbook(buffer);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.rows[0].valid).toBe(true);
    expect(result.rows[0].nipp).toBe("9987459010");
    expect(result.rows[0].warning).toContain("berformat angka");

    expect(result.rows[1].valid).toBe(false);
    expect(result.rows[1].error).toContain("presisi rusak");

    expect(result.rows[2].valid).toBe(true);
    expect(result.rows[2].nipp).toBe("0087459012");
    expect(result.rows[2].role).toBe("PIC");
  });

  it("4. Memvalidasi format NIPP, nama, role, duplikat di file, dan NIPP sudah ada di DB per baris", async () => {
    const buffer = await buildWorkbookBuffer((wb) => {
      const ws = wb.addWorksheet("Data User");
      ws.addRow(["NIPP", "Nama", "Role"]);
      ws.addRow(["9987459010", "User Valid", "PIC"]);
      ws.addRow(["123", "", "SUPERADMIN"]);
      ws.addRow(["9987459010", "User Duplikat File", "ADMIN"]);
      ws.addRow(["9987459001", "User Sudah Ada", "ADMIN"]);
      // Baris kosong harus dilewati
      ws.addRow(["", "", ""]);
    });

    const result = await parseUserImportWorkbook(buffer, {
      existingNipps: ["9987459001"],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.rows).toHaveLength(4);
    expect(result.validCount).toBe(1);
    expect(result.invalidCount).toBe(3);

    expect(result.rows[0].valid).toBe(true);
    expect(result.rows[1].valid).toBe(false);
    expect(result.rows[1].error).toContain("NIPP harus berupa angka");
    expect(result.rows[1].error).toContain("Nama wajib diisi");
    expect(result.rows[1].error).toContain("Role harus salah satu");

    expect(result.rows[2].valid).toBe(false);
    expect(result.rows[2].error).toContain("duplikat di file");

    expect(result.rows[3].valid).toBe(false);
    expect(result.rows[3].error).toContain("sudah terdaftar");
  });

  it("5. Menolak file rusak atau header kolom wajib yang tidak lengkap", async () => {
    const badHeaderBuffer = await buildWorkbookBuffer((wb) => {
      const ws = wb.addWorksheet("Data User");
      ws.addRow(["NIPP", "Nama"]);
      ws.addRow(["9987459010", "Tanpa Role"]);
    });

    const resHeader = await parseUserImportWorkbook(badHeaderBuffer);
    expect(resHeader.ok).toBe(false);
    if (!resHeader.ok) {
      expect(resHeader.error).toContain("Header kolom tidak lengkap");
    }

    const corrupt = new TextEncoder().encode("bukan-file-xlsx").buffer;
    const resCorrupt = await parseUserImportWorkbook(corrupt);
    expect(resCorrupt.ok).toBe(false);
  });

  it("6. Template impor Excel memiliki sheet Data User (format NIPP teks @) dan sheet Petunjuk", async () => {
    const template = await downloadUserImportTemplate({
      now: new Date("2026-12-03T05:00:00.000Z"),
    });
    expect(template.fileName).toBe("Template_Impor_User_SPKP_20261203.xlsx");

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(template.buffer);
    const ws = wb.getWorksheet("Data User");
    expect(ws).toBeDefined();
    expect(ws?.getRow(1).getCell(1).value).toBe("NIPP");
    expect(ws?.getRow(2).getCell(1).numFmt).toBe("@");
    expect(wb.getWorksheet("Petunjuk")).toBeDefined();
  });
});
