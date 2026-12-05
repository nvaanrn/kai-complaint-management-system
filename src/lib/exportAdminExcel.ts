import ExcelJS from "exceljs";
import { HOURS_PER_DAY, MasterDataLists, hoursToDays } from "@/lib/masterDataRules";
import { HolidayItem, formatHolidayDate } from "@/lib/holidayRules";

/** Data user yang boleh diekspor (tanpa password, hash, atau counter login). */
export interface ExportableUserRow {
  nipp: string;
  name: string;
  role: string;
  isActive: boolean;
  mustChangePassword: boolean;
  lockedUntil: string | null;
  createdAt: string;
}

export interface AdminExcelExportOptions {
  filenamePrefix?: string;
  now?: Date;
}

export interface ExcelExportResult {
  workbook: ExcelJS.Workbook;
  buffer: Awaited<ReturnType<ExcelJS.Xlsx["writeBuffer"]>>;
  fileName: string;
}

interface ColumnSpec {
  header: string;
  width: number;
  align?: "left" | "center" | "right";
  numFmt?: string;
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

function buildWibDateSuffix(now: Date): string {
  // Format YYYY-MM-DD di zona waktu WIB (Asia/Jakarta) agar tanggal nama file sesuai waktu lokal KAI.
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return ymd.replace(/-/g, "");
}

function formatWibDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const formatted = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${formatted} WIB`;
}

function formatUserLockStatus(lockedUntil: string | null, nowMs: number): string {
  if (!lockedUntil) return "Normal";
  const until = new Date(lockedUntil);
  if (!Number.isFinite(until.getTime()) || until.getTime() <= nowMs) return "Normal";
  return `Terkunci (s.d. ${formatWibDateTime(until)})`;
}

function appendStyledSheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  columns: ColumnSpec[],
  rows: ReadonlyArray<ReadonlyArray<string | number>>
): ExcelJS.Worksheet {
  const ws = workbook.addWorksheet(sheetName);
  ws.columns = columns.map((col, idx) => ({
    header: col.header,
    key: `c${idx}`,
    width: col.width,
  }));

  columns.forEach((col, idx) => {
    if (col.numFmt) {
      ws.getColumn(idx + 1).numFmt = col.numFmt;
    }
  });

  const headerRow = ws.getRow(1);
  headerRow.height = 24;
  for (let colIdx = 1; colIdx <= columns.length; colIdx++) {
    const cell = headerRow.getCell(colIdx);
    const spec = columns[colIdx - 1];
    cell.font = { name: "Arial", size: 9.5, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    cell.alignment = {
      horizontal: spec.align ?? "left",
      vertical: "middle",
      wrapText: true,
    };
    cell.border = {
      top: { style: "thin", color: { argb: "FF1E3A8A" } },
      left: { style: "thin", color: { argb: "FF3B82F6" } },
      bottom: { style: "thin", color: { argb: "FF1E3A8A" } },
      right: { style: "thin", color: { argb: "FF3B82F6" } },
    };
  }

  rows.forEach((rowValues, rowIdx) => {
    const excelRow = ws.addRow([...rowValues]);
    const isEven = rowIdx % 2 === 1;
    let maxLines = 1;

    columns.forEach((spec, colIdx) => {
      const cell = excelRow.getCell(colIdx + 1);
      const val = rowValues[colIdx];
      if (spec.numFmt) {
        cell.numFmt = spec.numFmt;
      }
      cell.font = { name: "Arial", size: 9, color: { argb: "FF0F172A" } };
      cell.alignment = {
        horizontal: spec.align ?? "left",
        vertical: "middle",
        wrapText: true,
      };
      cell.border = THIN_BORDER;
      if (isEven) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }

      if (typeof val === "string" && val.length > 0) {
        const approxCharsPerLine = Math.max(10, spec.width - 4);
        const lines = val
          .split("\n")
          .reduce((acc, line) => acc + Math.max(1, Math.ceil(line.length / approxCharsPerLine)), 0);
        if (lines > maxLines) maxLines = lines;
      }
    });

    excelRow.height = Math.max(20, maxLines * 14);
  });

  ws.views = [{ state: "frozen", ySplit: 1, showGridLines: true }];
  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  };

  return ws;
}

async function finalizeWorkbook(
  workbook: ExcelJS.Workbook,
  filenamePrefix: string,
  now: Date
): Promise<ExcelExportResult> {
  const buffer = await workbook.xlsx.writeBuffer();
  const fileName = `${filenamePrefix}_${buildWibDateSuffix(now)}.xlsx`;

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  }

  return { workbook, buffer, fileName };
}

/**
 * Ekspor daftar pengguna ke Excel (.xlsx) TANPA kolom password, hash, maupun counter login.
 * Kolom NIPP disimpan dan diformat sebagai teks (@) agar nol di depan dan NIPP >15 digit tidak rusak.
 */
export async function exportUsersToExcel(
  users: readonly ExportableUserRow[],
  options: AdminExcelExportOptions = {}
): Promise<ExcelExportResult> {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const filenamePrefix = options.filenamePrefix || "Data_User_SPKP";

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PT Kereta Api Indonesia (Persero) - SPKP";
  workbook.created = now;
  workbook.modified = now;

  const columns: ColumnSpec[] = [
    { header: "NIPP", width: 22, align: "left", numFmt: "@" },
    { header: "Nama", width: 32, align: "left" },
    { header: "Role", width: 16, align: "center" },
    { header: "Status", width: 14, align: "center" },
    { header: "Wajib Ganti Password", width: 22, align: "center" },
    { header: "Status Kunci", width: 28, align: "left" },
    { header: "Tanggal Dibuat", width: 24, align: "left" },
  ];

  // Hanya menyalin field publik yang aman; field password/hash tidak pernah dibaca atau ditulis.
  const rows = users.map((user) => [
    String(user.nipp ?? ""),
    String(user.name ?? ""),
    String(user.role ?? ""),
    user.isActive ? "Aktif" : "Nonaktif",
    user.mustChangePassword ? "Ya" : "Tidak",
    formatUserLockStatus(user.lockedUntil, nowMs),
    formatWibDateTime(user.createdAt),
  ]);

  appendStyledSheet(workbook, "Data User", columns, rows);

  return finalizeWorkbook(workbook, filenamePrefix, now);
}

/**
 * Ekspor seluruh Master Data (Wilayah Operasional, Kategori Keluhan, Sumber Keluhan, dan Hari Libur)
 * ke dalam satu file Excel (.xlsx) dengan worksheet terpisah.
 */
export async function exportMasterDataToExcel(
  masterData: MasterDataLists,
  holidays: readonly HolidayItem[] = [],
  options: AdminExcelExportOptions = {}
): Promise<ExcelExportResult> {
  const now = options.now ?? new Date();
  const filenamePrefix = options.filenamePrefix || "Master_Data_SPKP";

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PT Kereta Api Indonesia (Persero) - SPKP";
  workbook.created = now;
  workbook.modified = now;

  const simpleMasterColumns: ColumnSpec[] = [
    { header: "Nama", width: 36, align: "left" },
    { header: "Status", width: 14, align: "center" },
    { header: "Dipakai (Keluhan)", width: 18, align: "center" },
  ];

  appendStyledSheet(
    workbook,
    "Wilayah Operasional",
    simpleMasterColumns,
    masterData.areas.map((item) => [
      item.name,
      item.isActive ? "Aktif" : "Nonaktif",
      item.usageCount,
    ])
  );

  appendStyledSheet(
    workbook,
    "Kategori Keluhan",
    [
      { header: "Nama", width: 34, align: "left" },
      { header: "Target SLA (Hari Kerja)", width: 24, align: "center" },
      { header: "Deskripsi", width: 44, align: "left" },
      { header: "Status", width: 14, align: "center" },
      { header: "Dipakai (Keluhan)", width: 18, align: "center" },
    ],
    masterData.categories.map((item) => [
      item.name,
      hoursToDays(item.slaHours ?? HOURS_PER_DAY),
      item.description ?? "",
      item.isActive ? "Aktif" : "Nonaktif",
      item.usageCount,
    ])
  );

  appendStyledSheet(
    workbook,
    "Sumber Keluhan",
    simpleMasterColumns,
    masterData.sources.map((item) => [
      item.name,
      item.isActive ? "Aktif" : "Nonaktif",
      item.usageCount,
    ])
  );

  appendStyledSheet(
    workbook,
    "Hari Libur",
    [
      { header: "Tanggal", width: 16, align: "center", numFmt: "@" },
      { header: "Hari & Tanggal", width: 28, align: "left" },
      { header: "Keterangan", width: 40, align: "left" },
    ],
    holidays.map((item) => [
      String(item.date ?? ""),
      formatHolidayDate(item.date),
      item.name,
    ])
  );

  return finalizeWorkbook(workbook, filenamePrefix, now);
}

/**
 * Unduh template Excel (.xlsx) untuk impor user.
 * Kolom NIPP diformat sebagai teks (@) hingga 500 baris agar nol di depan dan NIPP >15 digit tidak rusak.
 */
export async function downloadUserImportTemplate(
  options: AdminExcelExportOptions = {}
): Promise<ExcelExportResult> {
  const now = options.now ?? new Date();
  const filenamePrefix = options.filenamePrefix || "Template_Impor_User_SPKP";

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PT Kereta Api Indonesia (Persero) - SPKP";
  workbook.created = now;
  workbook.modified = now;

  const ws = appendStyledSheet(
    workbook,
    "Data User",
    [
      { header: "NIPP", width: 22, align: "left", numFmt: "@" },
      { header: "Nama", width: 32, align: "left" },
      { header: "Role", width: 16, align: "center" },
    ],
    []
  );

  // Format sel NIPP baris 2..501 sebagai teks (@) agar Excel tidak mengubah angka NIPP menjadi angka/ilmiah.
  for (let r = 2; r <= 501; r++) {
    ws.getCell(r, 1).numFmt = "@";
  }

  appendStyledSheet(
    workbook,
    "Petunjuk",
    [
      { header: "Kolom", width: 16, align: "left" },
      { header: "Aturan Pengisian", width: 56, align: "left" },
      { header: "Contoh", width: 24, align: "left", numFmt: "@" },
    ],
    [
      ["NIPP", "Wajib angka 8 sampai 18 digit. Pastikan sel berformat Teks (@) agar nol di depan tidak hilang.", "0087459010"],
      ["Nama", "Nama lengkap pengguna, maksimal 100 karakter.", "Budi Santoso"],
      ["Role", "Isi salah satu: ADMIN, PIC, atau VERIFIKATOR.", "PIC"],
      ["Password", "Tidak perlu diisi. Password awal diambil dari konfigurasi server dan wajib diganti saat login pertama.", "(otomatis dari server)"],
    ]
  );

  return finalizeWorkbook(workbook, filenamePrefix, now);
}

/**
 * Unduh template Excel (.xlsx) untuk impor Master Data (Wilayah, Kategori, Sumber, dan Hari Libur).
 */
export async function downloadMasterDataImportTemplate(
  options: AdminExcelExportOptions = {}
): Promise<ExcelExportResult> {
  const now = options.now ?? new Date();
  const filenamePrefix = options.filenamePrefix || "Template_Impor_Master_Data_SPKP";

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PT Kereta Api Indonesia (Persero) - SPKP";
  workbook.created = now;
  workbook.modified = now;

  appendStyledSheet(
    workbook,
    "Wilayah Operasional",
    [{ header: "Nama", width: 36, align: "left" }],
    []
  );

  appendStyledSheet(
    workbook,
    "Kategori Keluhan",
    [
      { header: "Nama", width: 34, align: "left" },
      { header: "Target SLA (Hari Kerja)", width: 24, align: "center" },
      { header: "Deskripsi", width: 44, align: "left" },
    ],
    []
  );

  appendStyledSheet(
    workbook,
    "Sumber Keluhan",
    [{ header: "Nama", width: 36, align: "left" }],
    []
  );

  const wsHoliday = appendStyledSheet(
    workbook,
    "Hari Libur",
    [
      { header: "Tanggal", width: 16, align: "center", numFmt: "@" },
      { header: "Keterangan", width: 40, align: "left" },
    ],
    []
  );
  for (let r = 2; r <= 501; r++) {
    wsHoliday.getCell(r, 1).numFmt = "@";
  }

  appendStyledSheet(
    workbook,
    "Petunjuk",
    [
      { header: "Sheet / Kolom", width: 28, align: "left" },
      { header: "Aturan Pengisian", width: 58, align: "left" },
      { header: "Contoh", width: 26, align: "left", numFmt: "@" },
    ],
    [
      ["Wilayah Operasional > Nama", "Wajib diisi, maksimal 100 karakter, tidak boleh duplikat.", "Daop 3 Cirebon"],
      ["Kategori Keluhan > Nama", "Wajib diisi, maksimal 100 karakter, tidak boleh duplikat.", "Keterlambatan Kereta"],
      ["Kategori Keluhan > Target SLA", "Bilangan bulat 1 sampai 30 (hari kerja; 1 hari = 24 jam).", "2"],
      ["Kategori Keluhan > Deskripsi", "Opsional, maksimal 500 karakter.", "Keluhan jadwal keberangkatan"],
      ["Sumber Keluhan > Nama", "Wajib diisi, maksimal 100 karakter, tidak boleh duplikat.", "WhatsApp Resmi KAI"],
      ["Hari Libur > Tanggal", "Wajib format YYYY-MM-DD (teks @ atau tanggal Excel).", "2026-08-17"],
      ["Hari Libur > Keterangan", "Wajib diisi, maksimal 120 karakter.", "HUT Kemerdekaan RI"],
    ]
  );

  return finalizeWorkbook(workbook, filenamePrefix, now);
}
