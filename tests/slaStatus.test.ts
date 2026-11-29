import { describe, it, expect } from "vitest";
import { evaluateComplaintSla, formatSlaSummaryLines } from "@/lib/slaStatus";
import { exportComplaintsToExcel } from "@/lib/exportExcel";
import { ComplaintStatus, Role, VerificationResult } from "@/types/database";

const wib = (text: string) => new Date(`${text.replace(" ", "T")}:00+07:00`);

describe("evaluateComplaintSla & formatSlaSummaryLines", () => {
  it("menampilkan status Tepat Waktu saat keluhan aktif masih sebelum tenggat efektif", () => {
    const res = evaluateComplaintSla(
      {
        slaHours: 48,
        slaStartAt: wib("2026-11-23 09:00"),
        slaDeadlineInitial: wib("2026-11-25 09:00"),
        slaDeadline: wib("2026-11-25 09:00"),
        status: ComplaintStatus.DALAM_PENANGANAN,
        verifications: [],
      },
      { now: wib("2026-11-24 15:00") }
    );

    expect(res.hasSla).toBe(true);
    expect(res.targetLabel).toBe("2 hari kerja");
    expect(res.isExtended).toBe(false);
    expect(res.status).toBe("ON_TIME");
    expect(res.statusLabel).toBe("Tepat Waktu");
    expect(res.rejectionCount).toBe(0);
  });

  it("menghitung keterlambatan dalam hari kerja (melewati akhir pekan dan libur)", () => {
    // Tenggat Kamis 26 Nov 2026 09:00, selesai Selasa 1 Des 2026 10:00, Senin 30 Nov libur
    // Jumat 27 Nov = +1 hari kerja, Sabtu/Minggu skip, Senin 30 Nov libur skip, Selasa 1 Des 10:00 = +2 hari kerja
    const res = evaluateComplaintSla(
      {
        slaHours: 24,
        slaStartAt: wib("2026-11-25 09:00"),
        slaDeadlineInitial: wib("2026-11-26 09:00"),
        slaDeadline: wib("2026-11-26 09:00"),
        status: ComplaintStatus.TERVERIFIKASI,
        completedAt: wib("2026-12-01 10:00"),
        verifications: [{ result: VerificationResult.APPROVED, verifiedAt: wib("2026-12-01 10:00") }],
      },
      { holidays: ["2026-11-30"] }
    );

    expect(res.status).toBe("OVERDUE");
    expect(res.lateWorkingDays).toBe(2);
    expect(res.statusLabel).toBe("Melewati Batas (+2 hari kerja)");
  });

  it("menandai tenggat diperpanjang dan menghitung jumlah penolakan dari riwayat verifikasi", () => {
    const res = evaluateComplaintSla(
      {
        slaHours: 24,
        slaStartAt: wib("2026-11-23 09:00"),
        slaDeadlineInitial: wib("2026-11-24 09:00"),
        slaDeadline: wib("2026-11-27 14:00"),
        status: ComplaintStatus.TERVERIFIKASI,
        completedAt: wib("2026-11-27 11:00"),
        verifications: [
          { result: VerificationResult.APPROVED, verifiedAt: wib("2026-11-27 11:00") },
          { result: VerificationResult.REJECTED, verifiedAt: wib("2026-11-25 14:00") },
          { result: VerificationResult.REJECTED, verifiedAt: wib("2026-11-24 10:00") },
        ],
      }
    );

    expect(res.isExtended).toBe(true);
    expect(res.status).toBe("ON_TIME");
    expect(res.rejectionCount).toBe(2);

    const lines = formatSlaSummaryLines(res);
    expect(lines.some((l) => l.startsWith("Target SLA: 1 hari kerja"))).toBe(true);
    expect(lines.some((l) => l.startsWith("Tenggat Awal:"))).toBe(true);
    expect(lines.some((l) => l.startsWith("Tenggat Efektif:"))).toBe(true);
    expect(lines.some((l) => l === "Status SLA: Tepat Waktu")).toBe(true);
    expect(lines.some((l) => l === "Penolakan: 2x")).toBe(true);
  });

  it("menangani keluhan lama tanpa snapshot SLA secara aman", () => {
    const res = evaluateComplaintSla({
      status: ComplaintStatus.BELUM_DITANGANI,
      verifications: [],
    });

    expect(res.hasSla).toBe(false);
    expect(res.targetLabel).toBe("-");
    expect(res.status).toBe("NO_SLA");
    expect(res.statusLabel).toBe("Belum Dihitung");
    expect(res.rejectionCount).toBe(0);
  });

  it("ekspor Excel menampilkan target SLA, tenggat awal/efektif, status SLA, dan jumlah penolakan di kolom Keterangan", async () => {
    const { workbook } = await exportComplaintsToExcel([
      {
        id: "c-sla-1",
        complaintNumber: "CMP-2026-099",
        date: wib("2026-11-23 09:00"),
        customerName: "Penumpang Uji",
        source: "Telepon",
        description: "AC tidak dingin di gerbong eksekutif",
        status: ComplaintStatus.TERVERIFIKASI,
        correctiveAction: "Perbaikan kompresor AC",
        preventiveAction: "Pemeriksaan rutin sebelum dinas",
        notes: "Catatan tambahan",
        picId: "pic-1",
        pic: { id: "pic-1", name: "Budi", nipp: "9987459002", role: Role.PIC },
        slaHours: 48,
        slaStartAt: wib("2026-11-23 09:00"),
        slaDeadlineInitial: wib("2026-11-25 09:00"),
        slaDeadline: wib("2026-11-26 14:00"),
        completedAt: wib("2026-11-26 11:00"),
        verifications: [
          {
            id: "v-2",
            result: VerificationResult.APPROVED,
            feedback: "Disetujui",
            verifiedAt: wib("2026-11-26 11:00"),
            verifier: { name: "Verif", role: Role.VERIFIKATOR },
          },
          {
            id: "v-1",
            result: VerificationResult.REJECTED,
            feedback: "Kurang jelas",
            verifiedAt: wib("2026-11-24 14:00"),
            verifier: { name: "Verif", role: Role.VERIFIKATOR },
          },
        ],
        createdAt: wib("2026-11-23 09:00"),
      },
    ]);

    const ws = workbook.getWorksheet("FR.SM.TI.033.001")!;
    const ket = ws.getCell("J8").value?.toString() ?? "";
    expect(ket).toContain("CMP-2026-099");
    expect(ket).toContain("Target SLA: 2 hari kerja");
    expect(ket).toContain("Tenggat Awal:");
    expect(ket).toContain("Tenggat Efektif:");
    expect(ket).toContain("Status SLA: Tepat Waktu");
    expect(ket).toContain("Penolakan: 1x");
  });
});
