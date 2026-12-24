import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import { ComplaintData, MonthlyReportStatus } from "@/types/database";
import { exportComplaintsToExcel } from "@/lib/exportExcel";
import {
  formatPeriodLabel,
  getMonthlyReportRange,
  isMonthlyPeriodDue,
  isValidPeriodKey,
  listDueMonthlyPeriods,
} from "@/lib/periodReports";

export const DEFAULT_MONTHLY_STORAGE_DIR = path.join(
  process.cwd(),
  "storage",
  "monthly-reports"
);

const PENDING_STALE_MS = 5 * 60 * 1000;

export interface MonthlyArchivePaths {
  storageKey: string;
  fileName: string;
  xlsxPath: string;
  snapshotPath: string;
}

export interface MonthlyArchiveSnapshot {
  period: string;
  periodLabel: string;
  generatedAt: string;
  creatorName?: string;
  managementRep?: string;
  complaintCount: number;
  complaints: ComplaintData[];
}

export interface MonthlyCatchUpResult {
  duePeriods: string[];
  created: string[];
  skipped: string[];
  failed: Array<{ period: string; error: string }>;
}

export function resolveMonthlyArchivePaths(
  period: string,
  storageDir: string = DEFAULT_MONTHLY_STORAGE_DIR
): MonthlyArchivePaths {
  if (!isValidPeriodKey(period)) {
    throw new Error("Format periode arsip bulanan tidak valid.");
  }
  const baseName = `Laporan_Bulanan_${period}`;
  const fileName = `${baseName}.xlsx`;
  const resolvedRoot = path.resolve(storageDir);
  const xlsxPath = path.resolve(resolvedRoot, fileName);
  const snapshotPath = path.resolve(resolvedRoot, `${baseName}.json`);

  if (!xlsxPath.startsWith(resolvedRoot + path.sep) && xlsxPath !== path.join(resolvedRoot, fileName)) {
    throw new Error("Path arsip tidak valid.");
  }

  return {
    storageKey: `monthly-reports/${fileName}`,
    fileName,
    xlsxPath,
    snapshotPath,
  };
}

export async function queryComplaintsInRange(start: Date, end: Date): Promise<ComplaintData[]> {
  const rows = await prisma.complaint.findMany({
    where: {
      date: {
        gte: start,
        lte: end,
      },
    },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    include: {
      pic: {
        select: { id: true, name: true, nipp: true, role: true },
      },
      complaintCategory: {
        select: { id: true, name: true, slaHours: true },
      },
      verifications: {
        orderBy: { verifiedAt: "desc" },
        include: {
          verifier: {
            select: { name: true, role: true },
          },
        },
      },
    },
  });

  return rows as unknown as ComplaintData[];
}

function formatWibDocDate(date: Date): string {
  return date.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

async function tryClaimPeriod(
  period: string,
  now: Date,
  actorId: string | null
): Promise<boolean> {
  const existing = await prisma.monthlyReport.findUnique({
    where: { period },
    select: { id: true, status: true, createdAt: true },
  });

  if (!existing) {
    try {
      await prisma.monthlyReport.create({
        data: {
          period,
          status: MonthlyReportStatus.PENDING,
          generatedById: actorId,
        },
      });
      return true;
    } catch (error: unknown) {
      if ((error as { code?: string } | null)?.code === "P2002") {
        return false;
      }
      throw error;
    }
  }

  if (existing.status === MonthlyReportStatus.SUCCESS) {
    return false;
  }

  const isStalePending =
    existing.status === MonthlyReportStatus.PENDING &&
    now.getTime() - existing.createdAt.getTime() < PENDING_STALE_MS;

  if (isStalePending) {
    return false;
  }

  const claimed = await prisma.monthlyReport.updateMany({
    where: { period, status: existing.status },
    data: {
      status: MonthlyReportStatus.PENDING,
      error: null,
      generatedById: actorId,
    },
  });

  return claimed.count > 0;
}

async function generateAndPersistMonthlyArchive(
  period: string,
  now: Date,
  actorId: string | null,
  storageDir: string,
  creatorName?: string,
  managementRep?: string
): Promise<void> {
  const range = getMonthlyReportRange(period);
  const complaints = await queryComplaintsInRange(range.start, range.end);
  const paths = resolveMonthlyArchivePaths(period, storageDir);

  await fs.mkdir(path.dirname(paths.xlsxPath), { recursive: true });

  const resolvedCreator = creatorName?.trim() || "Sistem SIDOKPP (Otomatis)";
  const resolvedMr = managementRep?.trim() || "Ir. Bambang Triyono (MR)";

  // Dokumen resmi KAI (FR.SM/TI/033.001) — tanpa ringkasan SLA.
  const excelResult = await exportComplaintsToExcel(complaints, {
    documentDate: formatWibDocDate(now),
    creatorName: resolvedCreator,
    managementRep: resolvedMr,
    pageInfo: "1 dari 1",
    filenamePrefix: `Laporan_Bulanan_${period}`,
  });

  const binaryBuffer = Buffer.from(excelResult.buffer);
  const sha256 = crypto.createHash("sha256").update(binaryBuffer).digest("hex");

  const snapshot: MonthlyArchiveSnapshot = {
    period,
    periodLabel: formatPeriodLabel(period),
    generatedAt: now.toISOString(),
    creatorName: resolvedCreator,
    managementRep: resolvedMr,
    complaintCount: complaints.length,
    complaints,
  };

  await fs.writeFile(paths.xlsxPath, binaryBuffer);
  await fs.writeFile(paths.snapshotPath, JSON.stringify(snapshot), "utf-8");

  await prisma.monthlyReport.update({
    where: { period },
    data: {
      status: MonthlyReportStatus.SUCCESS,
      storageKey: paths.storageKey,
      sha256,
      error: null,
      generatedAt: now,
      generatedById: actorId,
    },
  });
}

/**
 * Menjalankan pembuatan arsip bulanan otomatis dan catch-up untuk setiap bulan
 * yang telah melewati akhir bulan 23:59 WIB dan belum berstatus SUCCESS.
 */
export async function ensureMonthlyReportsCatchUp(options?: {
  now?: Date;
  actorId?: string | null;
  storageDir?: string;
  targetPeriods?: string[];
  creatorName?: string;
  managementRep?: string;
}): Promise<MonthlyCatchUpResult> {
  const now = options?.now ?? new Date();
  const actorId = options?.actorId ?? null;
  const storageDir = options?.storageDir ?? DEFAULT_MONTHLY_STORAGE_DIR;

  let duePeriods: string[];
  if (options?.targetPeriods) {
    duePeriods = options.targetPeriods.filter(
      (p) => isValidPeriodKey(p) && isMonthlyPeriodDue(p, now)
    );
  } else {
    const earliest = await prisma.complaint.aggregate({
      _min: { date: true },
    });
    duePeriods = listDueMonthlyPeriods({
      earliestDate: earliest._min.date,
      now,
    });
  }

  const created: string[] = [];
  const skipped: string[] = [];
  const failed: Array<{ period: string; error: string }> = [];

  for (const period of duePeriods) {
    const claimed = await tryClaimPeriod(period, now, actorId);
    if (!claimed) {
      skipped.push(period);
      continue;
    }

    try {
      await generateAndPersistMonthlyArchive(
        period,
        now,
        actorId,
        storageDir,
        options?.creatorName,
        options?.managementRep
      );
      created.push(period);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal membuat arsip bulanan.";
      await prisma.monthlyReport
        .update({
          where: { period },
          data: {
            status: MonthlyReportStatus.FAILED,
            error: msg.slice(0, 1000),
          },
        })
        .catch(() => {});
      failed.push({ period, error: msg });
    }
  }

  return { duePeriods, created, skipped, failed };
}

export async function readMonthlyArchiveSnapshot(
  period: string,
  storageDir: string = DEFAULT_MONTHLY_STORAGE_DIR
): Promise<MonthlyArchiveSnapshot | null> {
  const paths = resolveMonthlyArchivePaths(period, storageDir);
  try {
    const raw = await fs.readFile(paths.snapshotPath, "utf-8");
    const parsed = JSON.parse(raw) as MonthlyArchiveSnapshot;
    if (parsed && Array.isArray(parsed.complaints)) {
      return parsed;
    }
  } catch {
    // Jika file snapshot JSON belum tersedia, rekonstruksi bacaan dari database berdasarkan rentang bulan.
  }

  const range = getMonthlyReportRange(period);
  const complaints = await queryComplaintsInRange(range.start, range.end);
  return {
    period,
    periodLabel: formatPeriodLabel(period),
    generatedAt: new Date().toISOString(),
    complaintCount: complaints.length,
    complaints,
  };
}

export async function readMonthlyArchiveComplaintCount(
  period: string,
  storageDir: string = DEFAULT_MONTHLY_STORAGE_DIR
): Promise<number | null> {
  try {
    const paths = resolveMonthlyArchivePaths(period, storageDir);
    const raw = await fs.readFile(paths.snapshotPath, "utf-8");
    const parsed = JSON.parse(raw) as { complaintCount?: unknown };
    return typeof parsed.complaintCount === "number" ? parsed.complaintCount : null;
  } catch {
    return null;
  }
}

export function verifyCronSecret(
  authHeader: string | null,
  customHeader: string | null,
  envSecret: string | undefined
): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  const expected = envSecret?.trim();
  if (!expected) {
    return { ok: false, status: 503, error: "CRON_SECRET belum dikonfigurasi di server." };
  }

  let provided = "";
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    provided = authHeader.slice(7).trim();
  } else if (customHeader) {
    provided = customHeader.trim();
  }

  if (!provided) {
    return { ok: false, status: 401, error: "Kredensial cron tidak ditemukan." };
  }

  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 401, error: "Kredensial cron tidak valid." };
  }

  return { ok: true };
}
