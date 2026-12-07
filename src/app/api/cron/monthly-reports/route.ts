import { NextRequest, NextResponse } from "next/server";
import { ensureMonthlyReportsCatchUp, verifyCronSecret } from "@/lib/monthlyArchive";

async function handleCron(req: NextRequest) {
  const auth = verifyCronSecret(
    req.headers.get("authorization"),
    req.headers.get("x-cron-secret"),
    process.env.CRON_SECRET
  );

  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const result = await ensureMonthlyReportsCatchUp({
      now: new Date(),
      actorId: null,
    });
    return NextResponse.json({
      ok: true,
      executedAt: new Date().toISOString(),
      ...result,
    });
  } catch (error: unknown) {
    console.error("Gagal menjalankan cron laporan bulanan:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses arsip laporan bulanan." },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleCron(req);
}

export async function POST(req: NextRequest) {
  return handleCron(req);
}
