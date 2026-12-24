import { loadEnvConfig } from "@next/env";
import { PrismaClient } from "@prisma/client";
import { ensureMonthlyReportsCatchUp } from "../src/lib/monthlyArchive";

loadEnvConfig(process.cwd());

const prisma = new PrismaClient();

async function main() {
  console.log("📅 Menjalankan penjadwal / catch-up arsip laporan bulanan SIDOKPP (WIB)...");
  try {
    const result = await ensureMonthlyReportsCatchUp({
      now: new Date(),
      actorId: null,
    });
    console.log("Periode jatuh tempo:", result.duePeriods.length ? result.duePeriods.join(", ") : "(tidak ada)");
    console.log("Berhasil dibuat:", result.created.length ? result.created.join(", ") : "(tidak ada)");
    console.log("Dilewati (sudah ada):", result.skipped.length ? result.skipped.join(", ") : "(tidak ada)");
    if (result.failed.length > 0) {
      console.error("Gagal:", result.failed);
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("❌ Kesalahan saat menjalankan arsip bulanan:", err);
  process.exit(1);
});
