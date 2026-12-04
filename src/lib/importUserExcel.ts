import ExcelJS from "exceljs";
import {
  UserRole,
  validateUserName,
  validateUserNipp,
  validateUserRole,
} from "@/lib/userRules";

export const USER_IMPORT_MAX_ROWS = 500;
export const USER_IMPORT_MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

export interface UserImportPreviewRow {
  rowNumber: number;
  nipp: string;
  name: string;
  role: UserRole | string;
  valid: boolean;
  error?: string;
  warning?: string;
}

export type UserImportParseResult =
  | {
      ok: true;
      sheetName: string;
      rows: UserImportPreviewRow[];
      validCount: number;
      invalidCount: number;
      warningCount: number;
      hasIgnoredPasswordColumn: boolean;
    }
  | {
      ok: false;
      error: string;
    };

interface CellTextResult {
  text: string;
  fromNumberCell: boolean;
  precisionLost: boolean;
}

function normalizeHeaderKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function extractPrimitiveText(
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
 * Untuk sel NIPP yang telanjur disimpan Excel sebagai angka (>15 digit / desimal),
 * flag precisionLost ditandai agar dapat ditolak dengan pesan yang jelas.
 */
function readCellAsText(cell: ExcelJS.Cell): CellTextResult {
  return extractPrimitiveText(cell.value);
}

const NIPP_HEADERS = new Set(["nipp", "nip"]);
const NAME_HEADERS = new Set(["nama", "namalengkap", "name", "fullname"]);
const ROLE_HEADERS = new Set(["role", "peran", "jabatan"]);
const PASSWORD_HEADERS = new Set(["password", "sandi", "katasandi", "passwordhash"]);

export async function parseUserImportWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  options?: { existingNipps?: Iterable<string> }
): Promise<UserImportParseResult> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as Parameters<ExcelJS.Xlsx["load"]>[0]);
  } catch {
    return {
      ok: false,
      error: "File tidak dapat dibaca sebagai Excel (.xlsx) yang valid.",
    };
  }

  const ws = workbook.getWorksheet("Data User") ?? workbook.worksheets[0];
  if (!ws) {
    return { ok: false, error: "File Excel tidak memiliki worksheet." };
  }

  const headerRow = ws.getRow(1);
  let nippCol: number | null = null;
  let nameCol: number | null = null;
  let roleCol: number | null = null;
  let hasIgnoredPasswordColumn = false;

  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const key = normalizeHeaderKey(readCellAsText(cell).text);
    if (!key) return;
    if (NIPP_HEADERS.has(key) && nippCol === null) nippCol = colNumber;
    else if (NAME_HEADERS.has(key) && nameCol === null) nameCol = colNumber;
    else if (ROLE_HEADERS.has(key) && roleCol === null) roleCol = colNumber;
    else if (PASSWORD_HEADERS.has(key)) hasIgnoredPasswordColumn = true;
  });

  if (nippCol === null || nameCol === null || roleCol === null) {
    return {
      ok: false,
      error: "Header kolom tidak lengkap. Pastikan baris pertama memiliki kolom: NIPP, Nama, dan Role.",
    };
  }

  const existingSet = new Set(
    Array.from(options?.existingNipps ?? [], (n) => String(n).trim()).filter(Boolean)
  );
  const seenInFile = new Map<string, number>();
  const rows: UserImportPreviewRow[] = [];

  for (let rowNumber = 2; rowNumber <= ws.rowCount; rowNumber++) {
    const row = ws.getRow(rowNumber);
    const nippInfo = readCellAsText(row.getCell(nippCol));
    const nameInfo = readCellAsText(row.getCell(nameCol));
    const roleInfo = readCellAsText(row.getCell(roleCol));

    if (!nippInfo.text && !nameInfo.text && !roleInfo.text) {
      continue;
    }

    if (rows.length >= USER_IMPORT_MAX_ROWS) {
      return {
        ok: false,
        error: `Jumlah baris melebihi batas maksimal ${USER_IMPORT_MAX_ROWS} pengguna per impor.`,
      };
    }

    const errors: string[] = [];
    let warning: string | undefined;

    let cleanNipp = nippInfo.text;
    if (nippInfo.precisionLost) {
      errors.push(
        "Sel NIPP tersimpan sebagai angka (>15 digit/desimal) di Excel sehingga presisi rusak. Ubah format kolom NIPP ke Teks (@) lalu isi ulang."
      );
    } else {
      const nippCheck = validateUserNipp(nippInfo.text);
      if (!nippCheck.valid) {
        errors.push(nippCheck.error);
      } else {
        cleanNipp = nippCheck.value;
        if (nippInfo.fromNumberCell) {
          warning =
            "Sel NIPP berformat angka di Excel; pastikan tidak ada angka 0 di depan yang hilang.";
        }
      }
    }

    let cleanName = nameInfo.text;
    const nameCheck = validateUserName(nameInfo.text);
    if (!nameCheck.valid) {
      errors.push(nameCheck.error);
    } else {
      cleanName = nameCheck.value;
    }

    const normalizedRole = roleInfo.text.trim().toUpperCase();
    const roleCheck = validateUserRole(normalizedRole);
    const cleanRole: UserRole | string = roleCheck.valid ? roleCheck.value : roleInfo.text;
    if (!roleCheck.valid) {
      errors.push("Role harus salah satu dari: ADMIN, PIC, atau VERIFIKATOR.");
    }

    if (cleanNipp && !nippInfo.precisionLost) {
      const firstRow = seenInFile.get(cleanNipp);
      if (firstRow !== undefined) {
        errors.push(`NIPP duplikat di file (sama dengan baris ${firstRow}).`);
      } else {
        seenInFile.set(cleanNipp, rowNumber);
      }

      if (existingSet.has(cleanNipp)) {
        errors.push("NIPP sudah terdaftar di sistem.");
      }
    }

    const valid = errors.length === 0;
    rows.push({
      rowNumber,
      nipp: cleanNipp,
      name: cleanName,
      role: cleanRole,
      valid,
      ...(errors.length > 0 ? { error: errors.join(" ") } : {}),
      ...(valid && warning ? { warning } : {}),
    });
  }

  if (rows.length === 0) {
    return {
      ok: false,
      error: "Tidak ada baris data pengguna yang ditemukan pada file Excel.",
    };
  }

  const validCount = rows.filter((r) => r.valid).length;
  const invalidCount = rows.length - validCount;
  const warningCount = rows.filter((r) => Boolean(r.warning)).length;

  return {
    ok: true,
    sheetName: ws.name,
    rows,
    validCount,
    invalidCount,
    warningCount,
    hasIgnoredPasswordColumn,
  };
}
