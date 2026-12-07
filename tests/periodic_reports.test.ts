import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import os from "os";
import path from "path";
import crypto from "crypto";
import { promises as fs } from "fs";
import ExcelJS from "exceljs";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  complaintAggregate: vi.fn(),
  complaintFindMany: vi.fn(),
  monthlyFindUnique: vi.fn(),
  monthlyFindMany: vi.fn(),
  monthlyCreate: vi.fn(),
  monthlyUpdate: vi.fn(),
  monthlyUpdateMany: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    complaint: {
      aggregate: mocks.complaintAggregate,
      findMany: mocks.complaintFindMany,
    },
    monthlyReport: {
      findUnique: mocks.monthlyFindUnique,
      findMany: mocks.monthlyFindMany,
      create: mocks.monthlyCreate,
      update: mocks.monthlyUpdate,
      updateMany: mocks.monthlyUpdateMany,
    },
  },
}));

import {
  getDailyReportRange,
  getWeeklyReportRange,
  getMonthlyReportRange,
  isMonthlyPeriodDue,
  listDueMonthlyPeriods,
  isValidDateKey,
  isValidPeriodKey,
} from "@/lib/periodReports";
import {
  ensureMonthlyReportsCatchUp,
  verifyCronSecret,
} from "@/lib/monthlyArchive";
import {
  getManualPeriodReportAction,
  getMonthlyReportPreviewAction,
  listMonthlyReportsAction,
} from "@/app/actions/reports";
import { Permissions } from "@/lib/permissions";
import { DOCUMENT_HEADER } from "@/config/documentTemplate";
import { ComplaintStatus, MonthlyReportStatus, Role } from "@/types/database";

const wib = (text: string) => new Date(`${text.replace(" ", "T")}+07:00`);

const adminUser = { id: "u-admin", name: "Admin", nipp: "9987459001", role: Role.ADMIN };
const picUser = { id: "u-pic", name: "PIC", nipp: "9987459002", role: Role.PIC };
const verifUser = { id: "u-ver", name: "Verif", nipp: "9987459003", role: Role.VERIFIKATOR };

describe("Aturan periode WIB & jadwal otomatis akhir bulan 23:59 WIB (Tahap 7 / R6)", () => {
  it("1. Menghitung rentang harian dan mingguan (Senin-Minggu) dalam WIB secara tepat", () => {
    const daily = getDailyReportRange("2026-12-06");
    expect(daily.start.toISOString()).toBe("2026-12-05T17:00:00.000Z");
    expect(daily.end.toISOString()).toBe("2026-12-06T16:59:59.999Z");

    // 2026-12-06 adalah hari Minggu -> minggu Senin 30 Nov s.d. Minggu 6 Des 2026
    const weekly = getWeeklyReportRange("2026-12-06");
    expect(weekly.start.toISOString()).toBe("2026-11-29T17:00:00.000Z");
    expect(weekly.end.toISOString()).toBe("2026-12-06T16:59:59.999Z");
    expect(weekly.label).toContain("2026-11-30 s.d. 2026-12-06");

    const monthly = getMonthlyReportRange("2026-11");
    expect(monthly.start.toISOString()).toBe("2026-10-31T17:00:00.000Z");
    expect(monthly.end.toISOString()).toBe("2026-11-30T16:59:59.999Z");
  });

  it("2. Memicu arsip bulanan tepat pukul 23:59 WIB di hari terakhir bulan (termasuk tahun kabisat)", () => {
    expect(isMonthlyPeriodDue("2026-11", wib("2026-11-30 23:58:59"))).toBe(false);
    expect(isMonthlyPeriodDue("2026-11", wib("2026-11-30 23:59:00"))).toBe(true);

    // Tahun kabisat 2024 vs non-kabisat 2026
    expect(isMonthlyPeriodDue("2024-02", wib("2024-02-29 23:58:59"))).toBe(false);
    expect(isMonthlyPeriodDue("2024-02", wib("2024-02-29 23:59:00"))).toBe(true);
    expect(isMonthlyPeriodDue("2026-02", wib("2026-02-28 23:59:00"))).toBe(true);
  });

  it("3. listDueMonthlyPeriods mengembalikan semua bulan lampau untuk catch-up dan tidak memasukkan bulan berjalan sebelum 23:59 akhir bulan", () => {
    const due = listDueMonthlyPeriods({
      earliestDate: wib("2026-09-22 10:00:00"),
      now: wib("2026-12-06 22:00:00"),
    });
    expect(due).toEqual(["2026-09", "2026-10", "2026-11"]);

    const dueAtClose = listDueMonthlyPeriods({
      earliestDate: wib("2026-09-22 10:00:00"),
      now: wib("2026-12-31 23:59:05"),
    });
    expect(dueAtClose).toEqual(["2026-09", "2026-10", "2026-11", "2026-12"]);

    expect(isValidDateKey("2026-02-29")).toBe(false);
    expect(isValidDateKey("2024-02-29")).toBe(true);
    expect(isValidPeriodKey("2026-13")).toBe(false);
    expect(isValidPeriodKey("2026-12")).toBe(true);
  });
});

describe("Arsip bulanan otomatis, catch-up, SHA-256, & verifikasi CRON_SECRET", () => {
  let tempDir: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "spkp-monthly-test-"));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  });

  it("1. ensureMonthlyReportsCatchUp membuat arsip Excel resmi (tanpa SLA), menghitung SHA-256, dan melewati bulan yang sudah SUCCESS", async () => {
    mocks.complaintAggregate.mockResolvedValue({
      _min: { date: wib("2026-10-05 09:00:00") },
    });
    // 2026-10 sudah SUCCESS, 2026-11 belum ada
    mocks.monthlyFindUnique
      .mockResolvedValueOnce({ id: "mr-oct", status: MonthlyReportStatus.SUCCESS, createdAt: new Date() })
      .mockResolvedValueOnce(null);
    mocks.monthlyCreate.mockResolvedValue({ id: "mr-nov" });
    mocks.monthlyUpdate.mockResolvedValue({ id: "mr-nov", status: MonthlyReportStatus.SUCCESS });
    mocks.complaintFindMany.mockResolvedValue([
      {
        id: "c-1",
        complaintNumber: "CMP-2026-005",
        date: wib("2026-11-10 08:00:00"),
        customerName: "Penumpang Uji",
        customerContact: null,
        daopOrStation: "Daop 1 Jakarta",
        source: "Email",
        description: "Keluhan AC gerbong",
        status: ComplaintStatus.TERVERIFIKASI,
        correctiveAction: "Perbaikan kompresor",
        preventiveAction: "Pengecekan rutin",
        notes: null,
        picId: "u-pic",
        pic: { id: "u-pic", name: "Budi PIC", nipp: "9987459002", role: Role.PIC },
        verifications: [],
      },
    ]);

    const res = await ensureMonthlyReportsCatchUp({
      now: wib("2026-12-06 22:00:00"),
      actorId: null,
      storageDir: tempDir,
      creatorName: "Petugas Admin Uji",
      managementRep: "Ir. Sudirman (MR)",
    });

    expect(res.duePeriods).toEqual(["2026-10", "2026-11"]);
    expect(res.skipped).toEqual(["2026-10"]);
    expect(res.created).toEqual(["2026-11"]);
    expect(res.failed).toEqual([]);

    const xlsxPath = path.join(tempDir, "Laporan_Bulanan_2026-11.xlsx");
    const fileBuf = await fs.readFile(xlsxPath);
    const expectedSha = crypto.createHash("sha256").update(fileBuf).digest("hex");

    expect(mocks.monthlyUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { period: "2026-11" },
        data: expect.objectContaining({
          status: MonthlyReportStatus.SUCCESS,
          storageKey: "monthly-reports/Laporan_Bulanan_2026-11.xlsx",
          sha256: expectedSha,
          generatedById: null,
        }),
      })
    );

    // Pastikan Excel arsip resmi memakai kop paten (No, Tanggal 12 Oktober 2020, Versi),
    // nama penandatangan Admin/MR tersimpan, dan TIDAK memuat ringkasan SLA
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(fileBuf as unknown as Parameters<ExcelJS.Xlsx["load"]>[0]);
    const ws = wb.getWorksheet("FR.SM.TI.033.001")!;
    expect(ws.getCell("H1").value?.toString()).toContain(DOCUMENT_HEADER.DOCUMENT_NUMBER);
    expect(ws.getCell("H2").value?.toString()).toContain(DOCUMENT_HEADER.DOCUMENT_DATE);
    expect(ws.getCell("H3").value?.toString()).toContain(DOCUMENT_HEADER.VERSION);
    let dumpedText = "";
    ws.eachRow((row) => {
      row.eachCell((cell) => {
        dumpedText += ` ${String(cell.value ?? "")}`;
      });
    });
    expect(dumpedText).toContain("Petugas Admin Uji");
    expect(dumpedText).toContain("Ir. Sudirman (MR)");
    expect(dumpedText).not.toContain("Melewati Batas");
    expect(dumpedText).not.toContain("Target SLA");
  });

  it("2. verifyCronSecret menolak bila CRON_SECRET belum disetel atau token salah, dan menerima Bearer / x-cron-secret yang cocok", () => {
    expect(verifyCronSecret("Bearer abc", null, undefined)).toMatchObject({
      ok: false,
      status: 503,
    });
    expect(verifyCronSecret(null, null, "rahasia-kuat")).toMatchObject({
      ok: false,
      status: 401,
    });
    expect(verifyCronSecret("Bearer salah", null, "rahasia-kuat")).toMatchObject({
      ok: false,
      status: 401,
    });
    expect(verifyCronSecret("Bearer rahasia-kuat", null, "rahasia-kuat")).toEqual({ ok: true });
    expect(verifyCronSecret(null, "rahasia-kuat", "rahasia-kuat")).toEqual({ ok: true });
  });
});

describe("Server actions & RBAC Laporan Periodik (Tahap 7 / R6)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.complaintAggregate.mockResolvedValue({ _min: { date: null } });
    mocks.monthlyFindMany.mockResolvedValue([]);
  });

  it("1. Menolak pengguna belum login, dan mengizinkan seluruh 3 role (Admin, PIC, Verifikator) read-only", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    expect((await listMonthlyReportsAction()).code).toBe("UNAUTHENTICATED");
    expect((await getMonthlyReportPreviewAction("2026-11")).code).toBe("UNAUTHENTICATED");
    expect(
      (await getManualPeriodReportAction({ mode: "daily", dateKey: "2026-12-06" })).code
    ).toBe("UNAUTHENTICATED");

    expect(Permissions.canViewPeriodicReports(null)).toBe(false);
    for (const actor of [adminUser, picUser, verifUser]) {
      expect(Permissions.canViewPeriodicReports(actor)).toBe(true);
      mocks.getCurrentUser.mockResolvedValue(actor);
      const listRes = await listMonthlyReportsAction();
      expect(listRes.success).toBe(true);
    }
  });

  it("2. getManualPeriodReportAction memvalidasi input dan tidak menulis ke tabel arsip MonthlyReport", async () => {
    mocks.getCurrentUser.mockResolvedValue(verifUser);
    const badMode = await getManualPeriodReportAction({ mode: "monthly", dateKey: "2026-12-06" });
    expect(badMode.code).toBe("VALIDATION_ERROR");

    const badDate = await getManualPeriodReportAction({ mode: "daily", dateKey: "2026-02-30" });
    expect(badDate.code).toBe("VALIDATION_ERROR");

    mocks.complaintFindMany.mockResolvedValue([]);
    const ok = await getManualPeriodReportAction({ mode: "weekly", dateKey: "2026-12-06" });
    expect(ok.success).toBe(true);
    expect(ok.data?.periodLabel).toContain("2026-11-30 s.d. 2026-12-06");
    expect(mocks.monthlyCreate).not.toHaveBeenCalled();
    expect(mocks.monthlyUpdate).not.toHaveBeenCalled();
  });
});
