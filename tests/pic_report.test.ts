import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  complaintFindMany: vi.fn(),
  holidayFindMany: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    complaint: { findMany: mocks.complaintFindMany },
    holiday: { findMany: mocks.holidayFindMany },
  },
}));

import { getPicStatusReport } from "@/app/actions/reports";
import {
  PicReportComplaintSource,
  buildPicStatusReport,
  isPicReportStatusFilter,
} from "@/lib/picReport";
import { Permissions } from "@/lib/permissions";
import { ComplaintStatus, Role, VerificationResult } from "@/types/database";

const wib = (text: string) => new Date(`${text.replace(" ", "T")}:00+07:00`);

const picUser = { id: "pic-1", name: "Budi PIC", nipp: "9987459002", role: Role.PIC };
const adminUser = { id: "admin-1", name: "Admin", nipp: "9987459001", role: Role.ADMIN };
const verifUser = { id: "verif-1", name: "Verif", nipp: "9987459003", role: Role.VERIFIKATOR };

function makeComplaint(
  overrides: Partial<PicReportComplaintSource> = {}
): PicReportComplaintSource {
  return {
    id: "cmp-1",
    complaintNumber: "CMP-2026-001",
    date: wib("2026-11-23 09:00"),
    customerName: "Ibu Ratna",
    customerContact: null,
    daopOrStation: "Daop 1 Jakarta",
    source: "Contact Center 121",
    description: "AC kurang dingin",
    status: ComplaintStatus.DALAM_PENANGANAN,
    picId: "pic-1",
    correctiveAction: null,
    preventiveAction: null,
    notes: null,
    submittedAt: null,
    completedAt: null,
    slaHours: 24,
    slaStartAt: wib("2026-11-23 09:00"),
    slaDeadlineInitial: wib("2026-11-24 09:00"),
    slaDeadline: wib("2026-11-24 09:00"),
    complaintCategory: { name: "Fasilitas Kereta" },
    slaExtensions: [],
    verifications: [],
    ...overrides,
  };
}

describe("Aturan murni laporan PIC per status (Tahap 6 / R5)", () => {
  it("1. Hanya menyertakan keluhan milik PIC sendiri dan menghitung penanda keterlambatan dalam hari kerja", () => {
    const now = wib("2026-12-01 11:00"); // Selasa 1 Des 2026 11:00 WIB
    const holidays = ["2026-11-30"]; // Senin 30 Nov libur

    const complaints: PicReportComplaintSource[] = [
      // Terlambat +2 hari kerja (tenggat Kamis 26 Nov 09:00, Jumat 27 Nov = +1, Sabtu/Minggu skip, Senin 30 Nov libur skip, Selasa 1 Des = +2)
      makeComplaint({
        id: "c-late",
        complaintNumber: "CMP-2026-010",
        status: ComplaintStatus.DALAM_PENANGANAN,
        slaDeadlineInitial: wib("2026-11-26 09:00"),
        slaDeadline: wib("2026-11-26 09:00"),
      }),
      // Terlambat kurang dari 1 hari kerja (tenggat Selasa 1 Des 08:00, now 11:00)
      makeComplaint({
        id: "c-late-hours",
        complaintNumber: "CMP-2026-011",
        status: ComplaintStatus.DALAM_PENANGANAN,
        slaDeadlineInitial: wib("2026-12-01 08:00"),
        slaDeadline: wib("2026-12-01 08:00"),
      }),
      // Tepat waktu + diperpanjang + 1 penolakan
      makeComplaint({
        id: "c-ok",
        complaintNumber: "CMP-2026-012",
        status: ComplaintStatus.TERVERIFIKASI,
        slaDeadlineInitial: wib("2026-11-25 09:00"),
        slaDeadline: wib("2026-12-02 09:00"),
        completedAt: wib("2026-12-01 10:00"),
        verifications: [
          { result: VerificationResult.APPROVED, verifiedAt: wib("2026-12-01 10:00") },
          { result: VerificationResult.REJECTED, verifiedAt: wib("2026-11-26 10:00") },
        ],
      }),
      // Milik PIC lain -> HARUS dibuang
      makeComplaint({
        id: "c-other-pic",
        complaintNumber: "CMP-2026-099",
        picId: "pic-lain",
      }),
      // Belum ada PIC -> HARUS dibuang
      makeComplaint({
        id: "c-unassigned",
        complaintNumber: "CMP-2026-100",
        picId: null,
      }),
    ];

    const allReport = buildPicStatusReport({
      pic: { id: picUser.id, name: picUser.name, nipp: picUser.nipp },
      complaints,
      statusFilter: "ALL",
      holidays,
      now,
    });

    expect(allReport.rows).toHaveLength(3);
    expect(allReport.rows.map((r) => r.complaintNumber)).toEqual([
      "CMP-2026-010",
      "CMP-2026-011",
      "CMP-2026-012",
    ]);
    expect(allReport.summary.total).toBe(3);
    expect(allReport.summary.overdueCount).toBe(2);
    expect(allReport.summary.onTimeCount).toBe(1);
    expect(allReport.summary.overallCounts).toEqual({
      all: 3,
      belumDitangani: 0,
      dalamPenanganan: 2,
      menungguVerifikasi: 0,
      terverifikasi: 1,
    });

    expect(allReport.rows[0].isOverdue).toBe(true);
    expect(allReport.rows[0].lateWorkingDays).toBe(2);
    expect(allReport.rows[0].lateDurationLabel).toBe("Terlambat +2 hari kerja");

    expect(allReport.rows[1].isOverdue).toBe(true);
    expect(allReport.rows[1].lateWorkingDays).toBe(0);
    expect(allReport.rows[1].lateDurationLabel).toBe("Terlambat (< 1 hari kerja)");

    expect(allReport.rows[2].isOverdue).toBe(false);
    expect(allReport.rows[2].isExtended).toBe(true);
    expect(allReport.rows[2].rejectionCount).toBe(1);
    expect(allReport.rows[2].lateDurationLabel).toBe("Tepat Waktu");

    // Filter status TERVERIFIKASI
    const verifiedOnly = buildPicStatusReport({
      pic: { id: picUser.id, name: picUser.name, nipp: picUser.nipp },
      complaints,
      statusFilter: ComplaintStatus.TERVERIFIKASI,
      holidays,
      now,
    });
    expect(verifiedOnly.rows).toHaveLength(1);
    expect(verifiedOnly.rows[0].complaintNumber).toBe("CMP-2026-012");
    expect(verifiedOnly.summary.total).toBe(1);
    expect(verifiedOnly.summary.overallCounts.all).toBe(3);
  });

  it("2. Permissions.canPrintPicReport hanya mengizinkan role PIC", () => {
    expect(Permissions.canPrintPicReport(picUser)).toBe(true);
    expect(Permissions.canPrintPicReport(adminUser)).toBe(false);
    expect(Permissions.canPrintPicReport(verifUser)).toBe(false);
    expect(Permissions.canPrintPicReport(null)).toBe(false);

    expect(isPicReportStatusFilter("ALL")).toBe(true);
    expect(isPicReportStatusFilter(ComplaintStatus.DALAM_PENANGANAN)).toBe(true);
    expect(isPicReportStatusFilter("INVALID")).toBe(false);
  });
});

describe("Server action getPicStatusReport (Tahap 6 / R5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("1. Menolak pengguna yang belum login (UNAUTHENTICATED)", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const res = await getPicStatusReport({ status: "ALL" });
    expect(res.success).toBe(false);
    expect(res.code).toBe("UNAUTHENTICATED");
    expect(mocks.complaintFindMany).not.toHaveBeenCalled();
  });

  it("2. Menolak role ADMIN dan VERIFIKATOR (FORBIDDEN)", async () => {
    for (const actor of [adminUser, verifUser]) {
      mocks.getCurrentUser.mockResolvedValue(actor);
      const res = await getPicStatusReport({ status: "ALL" });
      expect(res.success).toBe(false);
      expect(res.code).toBe("FORBIDDEN");
    }
    expect(mocks.complaintFindMany).not.toHaveBeenCalled();
  });

  it("3. Menolak filter status tidak valid (VALIDATION_ERROR)", async () => {
    mocks.getCurrentUser.mockResolvedValue(picUser);
    const res = await getPicStatusReport({ status: "STATUS_ASAL" });
    expect(res.success).toBe(false);
    expect(res.code).toBe("VALIDATION_ERROR");
    expect(mocks.complaintFindMany).not.toHaveBeenCalled();
  });

  it("4. Memaksa query database where { picId: user.id } untuk PIC dan mengembalikan data laporan", async () => {
    mocks.getCurrentUser.mockResolvedValue(picUser);
    mocks.complaintFindMany.mockResolvedValue([makeComplaint()]);
    mocks.holidayFindMany.mockResolvedValue([
      { id: "h1", date: new Date("2026-12-25T00:00:00.000Z"), name: "Natal" },
    ]);

    const res = await getPicStatusReport({ status: ComplaintStatus.DALAM_PENANGANAN });
    expect(res.success).toBe(true);
    expect(mocks.complaintFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { picId: picUser.id },
      })
    );
    expect(res.data?.pic).toEqual({
      id: picUser.id,
      name: picUser.name,
      nipp: picUser.nipp,
    });
    expect(res.data?.statusFilter).toBe(ComplaintStatus.DALAM_PENANGANAN);
    expect(res.data?.rows).toHaveLength(1);
  });
});

describe("R7 Kop Paten pada komponen Laporan PIC", () => {
  it("PicReportView dan PicReportPdf membaca DOCUMENT_HEADER tanpa prop nomor/versi", () => {
    for (const file of [
      "src/components/dashboard/PicReportView.tsx",
      "src/components/pdf/PicReportPdf.tsx",
    ]) {
      const src = readFileSync(join(process.cwd(), file), "utf-8");
      expect(src).toContain("DOCUMENT_HEADER");
      expect(src).not.toMatch(/documentNumber\??\s*[:=]/);
      expect(src).not.toMatch(/version\??\s*[:=]/);
    }
  });
});
