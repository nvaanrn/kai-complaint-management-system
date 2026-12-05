"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { Role } from "@/types/database";
import {
  MasterKind,
  MasterActionResult,
  MasterItemInput,
  MASTER_LABELS,
  isMasterKind,
  validateMasterName,
  validateSlaDays,
  daysToHours,
  normalizeDescription,
  isProtectedMasterItem,
  decideDeleteAction,
  normalizeMasterName,
} from "@/lib/masterDataRules";
import {
  dateKeyToUtcDate,
  utcDateToKey,
  validateHolidayDate,
  validateHolidayName,
} from "@/lib/holidayRules";

function fail(error: string, code: string): MasterActionResult<never> {
  return { success: false, error, code };
}

async function adminGuard(): Promise<MasterActionResult<never> | null> {
  const user = await getCurrentUser();
  if (!user) {
    return fail("Sesi tidak valid. Silakan login kembali.", "UNAUTHENTICATED");
  }
  if (user.role !== Role.ADMIN) {
    return fail("Hanya Admin yang berwenang mengelola data master.", "FORBIDDEN");
  }
  return null;
}

function delegate(kind: MasterKind): any {
  switch (kind) {
    case "area":
      return prisma.operationalArea;
    case "source":
      return prisma.complaintSource;
    case "category":
      return prisma.complaintCategoryMaster;
  }
}

async function countUsage(kind: MasterKind, id: string): Promise<number> {
  const where =
    kind === "area" ? { areaId: id } : kind === "source" ? { sourceId: id } : { categoryId: id };
  return prisma.complaint.count({ where });
}

function mapError(error: any): MasterActionResult<never> {
  if (error?.code === "P2002") {
    return fail("Nama tersebut sudah dipakai. Gunakan nama lain (huruf besar/kecil dianggap sama).", "DUPLICATE");
  }
  console.error("Kesalahan pengelolaan data master:", error);
  return fail("Terjadi kesalahan saat memproses data master.", "INTERNAL_ERROR");
}

// 1. Tambah data master (Admin)
export async function createMasterItem(
  kind: MasterKind,
  input: { name: string; slaDays?: number; description?: string | null }
): Promise<MasterActionResult> {
  const denied = await adminGuard();
  if (denied) return denied;
  if (!isMasterKind(kind)) return fail("Jenis data master tidak valid.", "VALIDATION_ERROR");

  const name = validateMasterName(input?.name);
  if (!name.valid) return fail(name.error as string, "VALIDATION_ERROR");

  const data: Record<string, unknown> = { name: name.value };
  if (kind === "category") {
    const sla = validateSlaDays(input.slaDays);
    if (!sla.valid) return fail(sla.error as string, "VALIDATION_ERROR");
    data.slaHours = daysToHours(sla.value);
    data.description = normalizeDescription(input.description);
  }

  try {
    const item = await delegate(kind).create({ data });
    revalidatePath("/dashboard");
    return { success: true, data: { id: item?.id }, message: `${MASTER_LABELS[kind]} berhasil ditambahkan.` };
  } catch (error) {
    return mapError(error);
  }
}

// 2. Ubah data master: nama, status aktif, dan (untuk kategori) target SLA serta deskripsi (Admin)
export async function updateMasterItem(
  kind: MasterKind,
  id: string,
  input: MasterItemInput
): Promise<MasterActionResult> {
  const denied = await adminGuard();
  if (denied) return denied;
  if (!isMasterKind(kind)) return fail("Jenis data master tidak valid.", "VALIDATION_ERROR");

  try {
    const existing = await delegate(kind).findUnique({ where: { id } });
    if (!existing) return fail("Data tidak ditemukan.", "NOT_FOUND");

    const protectedItem = isProtectedMasterItem(kind, existing.name);
    const data: Record<string, unknown> = {};

    if (input.name !== undefined) {
      const name = validateMasterName(input.name);
      if (!name.valid) return fail(name.error as string, "VALIDATION_ERROR");
      if (name.value !== existing.name) {
        if (protectedItem) {
          return fail("Kategori bawaan sistem tidak dapat diganti namanya.", "PROTECTED");
        }
        data.name = name.value;
      }
    }

    if (input.isActive !== undefined) {
      if (protectedItem && input.isActive === false) {
        return fail("Kategori bawaan sistem tidak dapat dinonaktifkan.", "PROTECTED");
      }
      data.isActive = Boolean(input.isActive);
    }

    if (kind === "category") {
      if (input.slaDays !== undefined) {
        const sla = validateSlaDays(input.slaDays);
        if (!sla.valid) return fail(sla.error as string, "VALIDATION_ERROR");
        data.slaHours = daysToHours(sla.value);
      }
      if (input.description !== undefined) {
        data.description = normalizeDescription(input.description);
      }
    }

    if (Object.keys(data).length === 0) {
      return { success: true, message: "Tidak ada perubahan." };
    }

    await delegate(kind).update({ where: { id }, data });
    revalidatePath("/dashboard");
    return { success: true, message: `${MASTER_LABELS[kind]} berhasil diperbarui.` };
  } catch (error) {
    return mapError(error);
  }
}

// 3. Hapus data master (Admin). Data yang sudah dipakai keluhan dinonaktifkan, bukan dihapus.
export async function deleteMasterItem(
  kind: MasterKind,
  id: string
): Promise<MasterActionResult<{ deleted?: boolean; deactivated?: boolean; usageCount?: number }>> {
  const denied = await adminGuard();
  if (denied) return denied;
  if (!isMasterKind(kind)) return fail("Jenis data master tidak valid.", "VALIDATION_ERROR");

  try {
    const existing = await delegate(kind).findUnique({ where: { id } });
    if (!existing) return fail("Data tidak ditemukan.", "NOT_FOUND");

    if (isProtectedMasterItem(kind, existing.name)) {
      return fail("Kategori bawaan sistem tidak dapat dihapus.", "PROTECTED");
    }

    const usageCount = await countUsage(kind, id);

    if (decideDeleteAction(usageCount) === "DEACTIVATE") {
      await delegate(kind).update({ where: { id }, data: { isActive: false } });
      revalidatePath("/dashboard");
      return {
        success: true,
        data: { deactivated: true, usageCount },
        message: `Data sudah dipakai ${usageCount} keluhan sehingga tidak dihapus, melainkan dinonaktifkan. Riwayat keluhan tetap utuh.`,
      };
    }

    await delegate(kind).delete({ where: { id } });
    revalidatePath("/dashboard");
    return { success: true, data: { deleted: true, usageCount: 0 }, message: "Data berhasil dihapus." };
  } catch (error) {
    return mapError(error);
  }
}

export interface MasterImportInputItem {
  kind: MasterKind | "holiday";
  rowNumber?: number;
  name: string;
  slaDays?: number;
  description?: string | null;
  date?: string;
}

export interface MasterImportResult {
  importedCount: number;
  breakdown: {
    areas: number;
    categories: number;
    sources: number;
    holidays: number;
  };
}

const MAX_MASTER_IMPORT_ROWS = 500;

// 4. Impor massal data master (wilayah, kategori, sumber, hari libur) dari pratinjau Excel (Admin)
export async function importMasterData(
  items: MasterImportInputItem[]
): Promise<MasterActionResult<MasterImportResult>> {
  const denied = await adminGuard();
  if (denied) return denied;

  if (!Array.isArray(items) || items.length === 0) {
    return fail("Tidak ada data master yang dikirim untuk diimpor.", "VALIDATION_ERROR");
  }
  if (items.length > MAX_MASTER_IMPORT_ROWS) {
    return fail(`Maksimal ${MAX_MASTER_IMPORT_ROWS} data dalam sekali impor.`, "VALIDATION_ERROR");
  }

  const areas: Array<{ name: string }> = [];
  const sources: Array<{ name: string }> = [];
  const categories: Array<{ name: string; slaHours: number; description: string | null }> = [];
  const holidays: Array<{ dateKey: string; name: string }> = [];

  const seenByKind: Record<MasterKind, Record<string, number>> = {
    area: {},
    source: {},
    category: {},
  };
  const seenHolidays: Record<string, number> = {};
  const rowErrors: string[] = [];

  for (let i = 0; i < items.length; i++) {
    const raw = items[i];
    const rowLabel = typeof raw?.rowNumber === "number" && raw.rowNumber > 0 ? raw.rowNumber : i + 1;
    const kind = raw?.kind;

    if (kind === "holiday") {
      const dateCheck = validateHolidayDate(raw?.date);
      if (!dateCheck.valid) {
        rowErrors.push(`Hari Libur baris ${rowLabel}: ${dateCheck.error}`);
        continue;
      }
      const nameCheck = validateHolidayName(raw?.name);
      if (!nameCheck.valid) {
        rowErrors.push(`Hari Libur baris ${rowLabel}: ${nameCheck.error}`);
        continue;
      }
      if (seenHolidays[dateCheck.value] !== undefined) {
        rowErrors.push(
          `Hari Libur baris ${rowLabel}: tanggal ${dateCheck.value} duplikat dengan baris ${seenHolidays[dateCheck.value]}.`
        );
        continue;
      }
      seenHolidays[dateCheck.value] = rowLabel;
      holidays.push({ dateKey: dateCheck.value, name: nameCheck.value });
      continue;
    }

    if (!isMasterKind(kind)) {
      rowErrors.push(`Baris ${rowLabel}: jenis data master tidak valid.`);
      continue;
    }

    const nameCheck = validateMasterName(raw?.name);
    if (!nameCheck.valid) {
      rowErrors.push(`${MASTER_LABELS[kind]} baris ${rowLabel}: ${nameCheck.error}`);
      continue;
    }

    if (isProtectedMasterItem(kind, nameCheck.value)) {
      rowErrors.push(`${MASTER_LABELS[kind]} baris ${rowLabel}: kategori bawaan sistem tidak dapat diimpor ulang.`);
      continue;
    }

    const dupKey = nameCheck.value.toLowerCase();
    if (seenByKind[kind][dupKey] !== undefined) {
      rowErrors.push(
        `${MASTER_LABELS[kind]} baris ${rowLabel}: nama '${nameCheck.value}' duplikat dengan baris ${seenByKind[kind][dupKey]}.`
      );
      continue;
    }
    seenByKind[kind][dupKey] = rowLabel;

    if (kind === "category") {
      const slaCheck = validateSlaDays(raw?.slaDays);
      if (!slaCheck.valid) {
        rowErrors.push(`Kategori Keluhan baris ${rowLabel}: ${slaCheck.error}`);
        continue;
      }
      categories.push({
        name: nameCheck.value,
        slaHours: daysToHours(slaCheck.value),
        description: normalizeDescription(raw?.description),
      });
    } else if (kind === "area") {
      areas.push({ name: nameCheck.value });
    } else {
      sources.push({ name: nameCheck.value });
    }
  }

  if (rowErrors.length > 0) {
    const preview = rowErrors.slice(0, 3).join(" | ");
    const suffix = rowErrors.length > 3 ? ` (dan ${rowErrors.length - 3} baris bermasalah lainnya)` : "";
    return fail(`${preview}${suffix}`, "VALIDATION_ERROR");
  }

  try {
    const duplicates: string[] = [];

    const checkExistingMaster = async (kind: MasterKind, list: Array<{ name: string }>) => {
      if (list.length === 0) return;
      const existingRows: Array<{ name: string }> = await delegate(kind).findMany({
        select: { name: true },
      });
      const existingSet = new Set(
        existingRows.map((r) => normalizeMasterName(r.name).toLowerCase())
      );
      for (const item of list) {
        if (existingSet.has(item.name.toLowerCase())) {
          duplicates.push(`${MASTER_LABELS[kind]}: ${item.name}`);
        }
      }
    };

    await checkExistingMaster("area", areas);
    await checkExistingMaster("category", categories);
    await checkExistingMaster("source", sources);

    if (holidays.length > 0) {
      const existingHolidays = await prisma.holiday.findMany({
        where: { date: { in: holidays.map((h) => dateKeyToUtcDate(h.dateKey)) } },
        select: { date: true },
      });
      for (const h of existingHolidays) {
        duplicates.push(`Hari Libur: ${utcDateToKey(h.date)}`);
      }
    }

    if (duplicates.length > 0) {
      const listed = duplicates.slice(0, 5).join(", ");
      const extra = duplicates.length > 5 ? ` (dan ${duplicates.length - 5} lainnya)` : "";
      return fail(`Data berikut sudah terdaftar di sistem: ${listed}${extra}.`, "DUPLICATE");
    }

    await prisma.$transaction(async (tx) => {
      for (const item of areas) {
        await tx.operationalArea.create({ data: { name: item.name } });
      }
      for (const item of categories) {
        await tx.complaintCategoryMaster.create({
          data: {
            name: item.name,
            slaHours: item.slaHours,
            description: item.description,
          },
        });
      }
      for (const item of sources) {
        await tx.complaintSource.create({ data: { name: item.name } });
      }
      for (const item of holidays) {
        await tx.holiday.create({
          data: {
            date: dateKeyToUtcDate(item.dateKey),
            name: item.name,
          },
        });
      }
    });

    revalidatePath("/dashboard");
    const importedCount = areas.length + categories.length + sources.length + holidays.length;
    return {
      success: true,
      data: {
        importedCount,
        breakdown: {
          areas: areas.length,
          categories: categories.length,
          sources: sources.length,
          holidays: holidays.length,
        },
      },
      message: `Berhasil mengimpor ${importedCount} data master baru.`,
    };
  } catch (error) {
    return mapError(error);
  }
}
