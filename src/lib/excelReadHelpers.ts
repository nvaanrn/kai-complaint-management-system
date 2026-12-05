import ExcelJS from "exceljs";
import { utcDateToKey } from "@/lib/holidayRules";

export interface CellTextResult {
  text: string;
  fromNumberCell: boolean;
  precisionLost: boolean;
}

export function normalizeHeaderKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function extractPrimitiveText(
  val: unknown,
  fromNumberCell = false,
  precisionLost = false
): CellTextResult {
  if (val === null || val === undefined) {
    return { text: "", fromNumberCell, precisionLost };
  }
  if (typeof val === "string") {
    return { text: val.trim(), fromNumberCell, precisionLost };
  }
  if (typeof val === "number") {
    const lost = !Number.isFinite(val) || !Number.isInteger(val) || !Number.isSafeInteger(val);
    return { text: String(val), fromNumberCell: true, precisionLost: lost };
  }
  if (typeof val === "boolean") {
    return { text: val ? "true" : "false", fromNumberCell, precisionLost };
  }
  if (val instanceof Date) {
    return { text: val.toISOString(), fromNumberCell, precisionLost };
  }
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      const joined = obj.richText
        .map((part) => (part && typeof part === "object" ? String((part as { text?: unknown }).text ?? "") : ""))
        .join("");
      return { text: joined.trim(), fromNumberCell, precisionLost };
    }
    if ("result" in obj) {
      return extractPrimitiveText(obj.result, fromNumberCell, precisionLost);
    }
    if ("text" in obj) {
      return extractPrimitiveText(obj.text, fromNumberCell, precisionLost);
    }
    if ("error" in obj) {
      return { text: "", fromNumberCell, precisionLost: false };
    }
  }
  return { text: String(val).trim(), fromNumberCell, precisionLost };
}

/**
 * Membaca nilai sel Excel sebagai TEKS.
 * Untuk sel angka (>15 digit / desimal), flag precisionLost ditandai agar pemanggil dapat menolak.
 */
export function readCellAsText(cell: ExcelJS.Cell): CellTextResult {
  return extractPrimitiveText(cell.value);
}

/**
 * Membaca sel tanggal Excel menjadi kunci YYYY-MM-DD bila berupa objek Date Excel,
 * atau teks ter-trim untuk divalidasi oleh validateHolidayDate.
 */
export function readExcelDateKey(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return utcDateToKey(val);
  }
  if (val && typeof val === "object" && "result" in val) {
    const res = val.result;
    if (res instanceof Date && !Number.isNaN(res.getTime())) {
      return utcDateToKey(res);
    }
  }
  return readCellAsText(cell).text;
}
