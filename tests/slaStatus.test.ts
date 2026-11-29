import { describe, it, expect } from "vitest";
import { evaluateComplaintSla } from "@/lib/slaStatus";
import { ComplaintStatus, VerificationResult } from "@/types/database";

const wib = (text: string) => new Date(`${text.replace(" ", "T")}:00+07:00`);

describe("evaluateComplaintSla", () => {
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
});
