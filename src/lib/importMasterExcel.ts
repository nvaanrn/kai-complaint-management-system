import ExcelJS from "exceljs";
import {
  DESCRIPTION_MAX_LENGTH,
  MASTER_LABELS,
  MasterDataLists,
  MasterKind,
  isProtectedMasterItem,
  normalizeDescription,
  normalizeMasterName,
  validateMasterName,
  validateSlaDays,
} from "@/lib/masterDataRules";
import {
  HolidayItem,
  isWeekendKey,
  validateHolidayDate,
  validateHolidayName,
} from "@/lib/holidayRules";
import { normalizeHeaderKey, readCellAsText, readExcelDateKey } from "@/lib/excelReadHelpers";

export const MASTER_IMPORT_MAX_ROWS = 500;
export const MASTER_IMPORT_MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

export type MasterImportSheetKind = MasterKind | "holiday";

export const MASTER_IMPORT_LABELS: Record<MasterImportSheetKind, string> = {
  area: MASTER_LABELS.area,
  category: MASTER_LABELS.category,
  source: MASTER_LABELS.source,
  holiday: "Hari Libur",
};

export interface MasterImportPreviewRow {
  kind: MasterImportSheetKind;
  kindLabel: string;
  sheetName: string;
  rowNumber: number;
  name: string;
  slaDays?: number;
  slaRaw?: string;
  description?: string | null;
  date?: string;
  valid: boolean;
  error?: string;
  warning?: string;
}

export type MasterImportParseResult =
  | {
      ok: true;
      sheetsDetected: string[];
      rows: MasterImportPreviewRow[];
      validCount: number;
      invalidCount: number;
      warningCount: number;
      countsByKind: Record<MasterImportSheetKind, { total: number; valid: number; invalid: number }>;
    }
  | {
      ok: false;
      error: string;
    };

const SHEET_NAME_MAP: Record<string, MasterImportSheetKind> = {
  wilayahoperasional: "area",
  wilayah: "area",
  area: "area",
  areas: "area",
  kategorikeluhan: "category",
  kategori: "category",
  category: "category",
  categories: "category",
  sumberkeluhan: "source",
  sumber: "source",
  source: "source",
  sources: "source",
  harilibur: "holiday",
  libur: "holiday",
  holiday: "holiday",
  holidays: "holiday",
};

const IGNORED_SHEETS = new Set(["petunjuk", "panduan", "instructions", "info"]);

const NAME_HEADERS = new Set(["nama", "name", "wilayah", "kategori", "sumber"]);
const SLA_HEADERS = new Set(["targetsla", "targetslaharikerja", "sla", "slahari", "harikerja"]);
const DESC_HEADERS = new Set(["deskripsi", "description"]);
const DATE_HEADERS = new Set(["tanggal", "date", "tgl"]);
const HOLIDAY_NAME_HEADERS = new Set(["keterangan", "nama", "name", "harilibur", "deskripsi"]);

function detectSheetKindByHeaders(ws: ExcelJS.Worksheet, fallbackKind?: MasterImportSheetKind): MasterImportSheetKind | null {
  const keys = new Set<string>();
  ws.getRow(1).eachCell({ includeEmpty: false }, (cell) => {
    const k = normalizeHeaderKey(readCellAsText(cell).text);
    if (k) keys.add(k);
  });

  const hasDate = Array.from(keys).some((k) => DATE_HEADERS.has(k));
  const hasHolidayName = Array.from(keys).some((k) => HOLIDAY_NAME_HEADERS.has(k));
  if (hasDate && hasHolidayName) return "holiday";

  const hasSla = Array.from(keys).some((k) => SLA_HEADERS.has(k));
  if (hasSla) return "category";

  if (fallbackKind) return fallbackKind;
  return null;
}

function findHeaderCols(
  ws: ExcelJS.Worksheet,
  aliases: Record<string, Set<string>>
): Record<string, number | null> {
  const found: Record<string, number | null> = {};
  Object.keys(aliases).forEach((k) => {
    found[k] = null;
  });

  ws.getRow(1).eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const key = normalizeHeaderKey(readCellAsText(cell).text);
    if (!key) return;
    Object.keys(aliases).forEach((field) => {
      if (found[field] === null && aliases[field].has(key)) {
        found[field] = colNumber;
      }
    });
  });

  return found;
}

function worksheetHasDataRows(ws: ExcelJS.Worksheet): boolean {
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    let hasValue = false;
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (readCellAsText(cell).text) hasValue = true;
    });
    if (hasValue) return true;
  }
  return false;
}

export async function parseMasterDataImportWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  options?: {
    existingMasterData?: MasterDataLists;
    existingHolidays?: readonly HolidayItem[];
    fallbackKind?: MasterImportSheetKind;
  }
): Promise<MasterImportParseResult> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as Parameters<ExcelJS.Xlsx["load"]>[0]);
  } catch {
    return {
      ok: false,
      error: "File tidak dapat dibaca sebagai Excel (.xlsx) yang valid.",
    };
  }

  const candidateSheets = workbook.worksheets.filter(
    (ws) => !IGNORED_SHEETS.has(normalizeHeaderKey(ws.name))
  );
  if (candidateSheets.length === 0) {
    return { ok: false, error: "File Excel tidak memiliki worksheet data." };
  }

  const targets: Array<{ ws: ExcelJS.Worksheet; kind: MasterImportSheetKind }> = [];
  for (const ws of candidateSheets) {
    const mapped = SHEET_NAME_MAP[normalizeHeaderKey(ws.name)];
    if (mapped) {
      targets.push({ ws, kind: mapped });
    }
  }

  // Dukungan sheet tunggal dengan nama bebas (mis. "Sheet1")
  if (targets.length === 0 && candidateSheets.length === 1) {
    const inferred = detectSheetKindByHeaders(candidateSheets[0], options?.fallbackKind);
    if (inferred) {
      targets.push({ ws: candidateSheets[0], kind: inferred });
    }
  }

  if (targets.length === 0) {
    return {
      ok: false,
      error:
        "Worksheet tidak dikenali. Gunakan nama sheet 'Wilayah Operasional', 'Kategori Keluhan', 'Sumber Keluhan', atau 'Hari Libur'.",
    };
  }

  const existingNames: Record<MasterKind, Set<string>> = {
    area: new Set(
      (options?.existingMasterData?.areas ?? []).map((i) => normalizeMasterName(i.name).toLowerCase())
    ),
    category: new Set(
      (options?.existingMasterData?.categories ?? []).map((i) => normalizeMasterName(i.name).toLowerCase())
    ),
    source: new Set(
      (options?.existingMasterData?.sources ?? []).map((i) => normalizeMasterName(i.name).toLowerCase())
    ),
  };
  const existingHolidayDates = new Set(
    (options?.existingHolidays ?? []).map((h) => h.date.trim())
  );

  const seenNames: Record<MasterKind, Map<string, number>> = {
    area: new Map(),
    category: new Map(),
    source: new Map(),
  };
  const seenHolidayDates = new Map<string, number>();

  const rows: MasterImportPreviewRow[] = [];
  const sheetsDetected: string[] = [];

  for (const { ws, kind } of targets) {
    sheetsDetected.push(ws.name);
    const hasRows = worksheetHasDataRows(ws);

    if (kind === "holiday") {
      const cols = findHeaderCols(ws, {
        date: DATE_HEADERS,
        name: HOLIDAY_NAME_HEADERS,
      });

      if (cols.date === null || cols.name === null) {
        if (hasRows || targets.length === 1) {
          return {
            ok: false,
            error: `Header pada sheet '${ws.name}' tidak lengkap. Pastikan kolom 'Tanggal' dan 'Keterangan' ada di baris pertama.`,
          };
        }
        continue;
      }

      for (let rowNumber = 2; rowNumber <= ws.rowCount; rowNumber++) {
        const row = ws.getRow(rowNumber);
        const dateKey = readExcelDateKey(row.getCell(cols.date));
        const nameText = readCellAsText(row.getCell(cols.name)).text;

        if (!dateKey && !nameText) continue;
        if (rows.length >= MASTER_IMPORT_MAX_ROWS) {
          return {
            ok: false,
            error: `Jumlah baris melebihi batas maksimal ${MASTER_IMPORT_MAX_ROWS} data per impor.`,
          };
        }

        const errors: string[] = [];
        let cleanDate = dateKey;
        let warning: string | undefined;

        const dateCheck = validateHolidayDate(dateKey);
        if (!dateCheck.valid) {
          errors.push(dateCheck.error || "Tanggal tidak valid.");
        } else {
          cleanDate = dateCheck.value;
          if (isWeekendKey(cleanDate)) {
            warning = "Tanggal jatuh pada akhir pekan (Sabtu/Minggu), sudah bukan hari kerja.";
          }
          const dupRow = seenHolidayDates.get(cleanDate);
          if (dupRow !== undefined) {
            errors.push(`Tanggal duplikat di file (sama dengan baris ${dupRow}).`);
          } else {
            seenHolidayDates.set(cleanDate, rowNumber);
          }
          if (existingHolidayDates.has(cleanDate)) {
            errors.push("Tanggal sudah terdaftar sebagai hari libur.");
          }
        }

        let cleanName = nameText;
        const nameCheck = validateHolidayName(nameText);
        if (!nameCheck.valid) {
          errors.push(nameCheck.error || "Keterangan hari libur wajib diisi.");
        } else {
          cleanName = nameCheck.value;
        }

        const valid = errors.length === 0;
        rows.push({
          kind: "holiday",
          kindLabel: MASTER_IMPORT_LABELS.holiday,
          sheetName: ws.name,
          rowNumber,
          date: cleanDate,
          name: cleanName,
          valid,
          ...(errors.length > 0 ? { error: errors.join(" ") } : {}),
          ...(valid && warning ? { warning } : {}),
        });
      }
      continue;
    }

    // area, category, source
    const cols = findHeaderCols(
      ws,
      kind === "category"
        ? { name: NAME_HEADERS, sla: SLA_HEADERS, description: DESC_HEADERS }
        : { name: NAME_HEADERS }
    );

    if (cols.name === null || (kind === "category" && cols.sla === null)) {
      if (hasRows || targets.length === 1) {
        const expected =
          kind === "category"
            ? "'Nama' dan 'Target SLA (Hari Kerja)'"
            : "'Nama'";
        return {
          ok: false,
          error: `Header pada sheet '${ws.name}' tidak lengkap. Pastikan kolom ${expected} ada di baris pertama.`,
        };
      }
      continue;
    }

    for (let rowNumber = 2; rowNumber <= ws.rowCount; rowNumber++) {
      const row = ws.getRow(rowNumber);
      const nameText = readCellAsText(row.getCell(cols.name)).text;
      const slaText = kind === "category" && cols.sla !== null ? readCellAsText(row.getCell(cols.sla)).text : "";
      const descText =
        kind === "category" && cols.description !== null
          ? readCellAsText(row.getCell(cols.description)).text
          : "";

      if (!nameText && !slaText && !descText) continue;
      if (rows.length >= MASTER_IMPORT_MAX_ROWS) {
        return {
          ok: false,
          error: `Jumlah baris melebihi batas maksimal ${MASTER_IMPORT_MAX_ROWS} data per impor.`,
        };
      }

      const errors: string[] = [];
      let cleanName = nameText;
      const nameCheck = validateMasterName(nameText);
      if (!nameCheck.valid) {
        errors.push(nameCheck.error || "Nama wajib diisi.");
      } else {
        cleanName = nameCheck.value;
        if (isProtectedMasterItem(kind, cleanName)) {
          errors.push("Kategori bawaan sistem tidak dapat diimpor ulang.");
        }
        const key = cleanName.toLowerCase();
        const dupRow = seenNames[kind].get(key);
        if (dupRow !== undefined) {
          errors.push(`Nama duplikat di file (sama dengan baris ${dupRow}).`);
        } else {
          seenNames[kind].set(key, rowNumber);
        }
        if (existingNames[kind].has(key)) {
          errors.push("Nama sudah terdaftar di sistem.");
        }
      }

      let parsedSlaDays: number | undefined;
      let cleanDesc: string | null | undefined;
      if (kind === "category") {
        const trimmedSla = slaText.trim();
        if (!trimmedSla) {
          errors.push("Target SLA wajib diisi (1-30 hari kerja).");
        } else if (!/^-?\d+$/.test(trimmedSla)) {
          errors.push("Target SLA harus berupa bilangan bulat (hari kerja).");
        } else {
          const num = Number(trimmedSla);
          const slaCheck = validateSlaDays(num);
          if (!slaCheck.valid) {
            errors.push(slaCheck.error || "Target SLA tidak valid.");
          } else {
            parsedSlaDays = slaCheck.value;
          }
        }

        if (descText.trim().length > DESCRIPTION_MAX_LENGTH) {
          errors.push(`Deskripsi maksimal ${DESCRIPTION_MAX_LENGTH} karakter.`);
        } else {
          cleanDesc = normalizeDescription(descText);
        }
      }

      rows.push({
        kind,
        kindLabel: MASTER_IMPORT_LABELS[kind],
        sheetName: ws.name,
        rowNumber,
        name: cleanName,
        ...(kind === "category"
          ? { slaDays: parsedSlaDays, slaRaw: slaText, description: cleanDesc ?? null }
          : {}),
        valid: errors.length === 0,
        ...(errors.length > 0 ? { error: errors.join(" ") } : {}),
      });
    }
  }

  if (rows.length === 0) {
    return {
      ok: false,
      error: "Tidak ada baris data yang ditemukan pada file Excel.",
    };
  }

  const countsByKind: Record<MasterImportSheetKind, { total: number; valid: number; invalid: number }> = {
    area: { total: 0, valid: 0, invalid: 0 },
    category: { total: 0, valid: 0, invalid: 0 },
    source: { total: 0, valid: 0, invalid: 0 },
    holiday: { total: 0, valid: 0, invalid: 0 },
  };
  let validCount = 0;
  let invalidCount = 0;
  let warningCount = 0;

  for (const r of rows) {
    countsByKind[r.kind].total += 1;
    if (r.valid) {
      countsByKind[r.kind].valid += 1;
      validCount += 1;
    } else {
      countsByKind[r.kind].invalid += 1;
      invalidCount += 1;
    }
    if (r.warning) warningCount += 1;
  }

  return {
    ok: true,
    sheetsDetected,
    rows,
    validCount,
    invalidCount,
    warningCount,
    countsByKind,
  };
}
