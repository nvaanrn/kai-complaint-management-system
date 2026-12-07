import crypto from "crypto";
import { promises as fs } from "fs";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { Permissions } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { MonthlyReportStatus } from "@/types/database";
import { resolveMonthlyArchivePaths } from "@/lib/monthlyArchive";
import { isValidPeriodKey } from "@/lib/periodReports";

export async function GET(
  _req: NextRequest,
  context: { params: { period: string } }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!Permissions.canViewPeriodicReports(user)) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const period = context.params?.period;
  if (!isValidPeriodKey(period)) {
    return NextResponse.json({ error: "Format periode tidak valid." }, { status: 400 });
  }

  const record = await prisma.monthlyReport.findUnique({
    where: { period },
    select: { status: true, sha256: true, storageKey: true },
  });

  if (!record || record.status !== MonthlyReportStatus.SUCCESS) {
    return NextResponse.json(
      { error: "Arsip laporan bulanan tidak ditemukan atau belum siap." },
      { status: 404 }
    );
  }

  try {
    const paths = resolveMonthlyArchivePaths(period);
    const fileBuffer = await fs.readFile(paths.xlsxPath);

    if (record.sha256) {
      const actualHash = crypto.createHash("sha256").update(fileBuffer).digest("hex");
      if (actualHash !== record.sha256) {
        return NextResponse.json(
          { error: "Integritas berkas arsip tidak cocok (SHA-256 mismatch)." },
          { status: 500 }
        );
      }
    }

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${paths.fileName}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Gagal membaca berkas arsip bulanan:", error);
    return NextResponse.json(
      { error: "Berkas arsip bulanan tidak tersedia di penyimpanan server." },
      { status: 404 }
    );
  }
}
