/**
 * Tahap 4.5c: hitung ulang tenggat SLA keluhan LAMA dengan aturan HARI KERJA.
 *
 * - Default DRY-RUN: hanya mencetak tabel sebelum/sesudah. Database baru ditulis jika memakai --apply.
 * - Idempoten: hanya keluhan yang nilainya berbeda dari hasil hitung yang ditulis. Jalankan ulang
 *   (misalnya setelah daftar hari libur resmi dari mentor diisi) tidak menimbulkan perubahan ganda.
 * - Keluhan BARU (slaStartAt = saat dicatat, dibuat oleh alur hari kerja) dilewati agar tenggat awalnya
 *   tidak berubah. Tambahkan --semua untuk ikut menghitung ulang keluhan baru.
 * - slaStartAt keluhan lama TIDAK diubah (hanya diisi dari createdAt jika kosong).
 * - Semua penulisan berjalan dalam satu transaksi dan dicatat di ComplaintAuditLog.
 *
 * Jalankan dari folder proyek (BACKUP database lewat phpMyAdmin dulu sebelum --apply):
 *   npx --yes tsx scripts/recalc-sla-working-days.ts
 *   npx --yes tsx scripts/recalc-sla-working-days.ts --apply
 */
import { PrismaClient } from "@prisma/client";
import { loadEnvConfig } from "@next/env";
import { computeSlaSnapshot } from "../src/lib/slaSnapshot";
import { computeExtensionDeadline } from "../src/lib/slaExtension";

loadEnvConfig(process.cwd());

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const INCLUDE_NEW = process.argv.includes("--semua");
const AUDIT_ACTION = "RECALC_SLA_WORKING_DAYS";
const NEW_FLOW_TOLERANCE_MS = 60 * 1000; // slaStartAt ~ createdAt = dicatat lewat alur hari kerja

function wib(d: Date | null | undefined): string {
  if (!d) return "-";
  return new Date(d.getTime() + 7 * 60 * 60 * 1000).toISOString().replace("T", " ").slice(0, 16);
}

function sameTime(a: Date | null | undefined, b: Date): boolean {
  return !!a && a.getTime() === b.getTime();
}

function iso(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}

async function main() {
  console.log(APPLY ? "MODE: --apply (MENULIS ke database)\n" : "MODE: DRY-RUN (tidak menulis apa pun)\n");

  const holidayRows = await prisma.holiday.findMany({ select: { date: true }, orderBy: { date: "asc" } });
  const holidays = holidayRows.map((h) => h.date.toISOString().slice(0, 10));
  console.log(`Hari libur dipakai: ${holidays.length}${holidays.length ? " (" + holidays.join(", ") + ")" : ""}`);

  const complaints = await prisma.complaint.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      complaintCategory: { select: { name: true, slaHours: true } },
      slaExtensions: { orderBy: { rejectedAt: "asc" } },
    },
  });
  console.log(`Total keluhan: ${complaints.length}\n`);

  const rows: Record<string, string | number>[] = [];
  const ops: any[] = [];
  let toChange = 0;
  let same = 0;
  let skipped = 0;

  for (const c of complaints) {
    const catatan: string[] = [];
    let slaHours = c.slaHours;
    let start = c.slaStartAt;

    const isNewFlow = !!start && Math.abs(start.getTime() - c.createdAt.getTime()) < NEW_FLOW_TOLERANCE_MS;
    const asal = isNewFlow ? "BARU" : "LAMA";

    const base = {
      nomor: c.complaintNumber,
      status: c.status,
      asal,
      mulai: wib(start),
      sla_hari: slaHours != null ? slaHours / 24 : "-",
    };

    if (isNewFlow && !INCLUDE_NEW) {
      skipped++;
      rows.push({ ...base, awal_lama: wib(c.slaDeadlineInitial), awal_baru: "-", efektif_lama: wib(c.slaDeadline), efektif_baru: "-", hasil: "DILEWATI", catatan: "keluhan baru (--semua untuk ikut)" });
      continue;
    }

    if (slaHours == null) {
      slaHours = c.complaintCategory.slaHours;
      catatan.push("slaHours kosong, diisi dari SLA kategori");
    }
    if (start == null) {
      start = c.createdAt;
      catatan.push("slaStartAt kosong, diisi dari createdAt");
    }
    if (slaHours <= 0 || slaHours % 24 !== 0) {
      skipped++;
      rows.push({ ...base, awal_lama: wib(c.slaDeadlineInitial), awal_baru: "-", efektif_lama: wib(c.slaDeadline), efektif_baru: "-", hasil: "LEWATI", catatan: `slaHours ${slaHours} bukan kelipatan 24, perlu keputusan manual` });
      continue;
    }
    if (slaHours !== c.complaintCategory.slaHours) {
      catatan.push(`SLA kategori sekarang ${c.complaintCategory.slaHours / 24} hari (snapshot dipertahankan)`);
    }

    const snap = computeSlaSnapshot(start, slaHours, holidays);
    const last = c.slaExtensions[c.slaExtensions.length - 1];
    const effective = last
      ? computeExtensionDeadline(last.rejectedAt, last.extraWorkingDays, holidays)
      : snap.slaDeadline;
    if (last) catatan.push(`${c.slaExtensions.length} perpanjangan, efektif dari penolakan terakhir`);

    const changed =
      c.slaHours !== slaHours ||
      !sameTime(c.slaStartAt, start) ||
      !sameTime(c.slaDeadlineInitial, snap.slaDeadlineInitial) ||
      !sameTime(c.slaDeadline, effective);

    rows.push({
      ...base,
      sla_hari: slaHours / 24,
      mulai: wib(start),
      awal_lama: wib(c.slaDeadlineInitial),
      awal_baru: wib(snap.slaDeadlineInitial),
      efektif_lama: wib(c.slaDeadline),
      efektif_baru: wib(effective),
      hasil: changed ? "UBAH" : "SAMA",
      catatan: catatan.join("; "),
    });

    if (!changed) {
      same++;
      continue;
    }
    toChange++;
    ops.push(
      prisma.complaint.update({
        where: { id: c.id },
        data: {
          slaHours,
          slaStartAt: start,
          slaDeadlineInitial: snap.slaDeadlineInitial,
          slaDeadline: effective,
        },
      }),
      prisma.complaintAuditLog.create({
        data: {
          complaintId: c.id,
          action: AUDIT_ACTION,
          oldValue: {
            slaHours: c.slaHours,
            slaStartAt: iso(c.slaStartAt),
            slaDeadlineInitial: iso(c.slaDeadlineInitial),
            slaDeadline: iso(c.slaDeadline),
          },
          newValue: {
            slaHours,
            slaStartAt: iso(start),
            slaDeadlineInitial: iso(snap.slaDeadlineInitial),
            slaDeadline: iso(effective),
            holidaysUsed: holidays.length,
          },
          actorId: null,
        },
      })
    );
  }

  console.table(rows);
  console.log(`\nRingkasan: ${toChange} diubah, ${same} sudah sama, ${skipped} dilewati.`);

  if (!APPLY) {
    console.log("DRY-RUN selesai. Tidak ada data yang ditulis. Tambahkan --apply setelah backup dan pemeriksaan tabel di atas.");
    return;
  }
  if (toChange === 0) {
    console.log("Tidak ada yang perlu ditulis.");
    return;
  }
  await prisma.$transaction(ops);
  console.log(`Selesai: ${toChange} keluhan diperbarui dan dicatat di ComplaintAuditLog (${AUDIT_ACTION}).`);
}

main()
  .catch((e) => {
    console.error("Gagal:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
