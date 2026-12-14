import { PrismaClient } from "@prisma/client";
import { loadEnvConfig } from "@next/env";
import * as fs from "fs";
import * as path from "path";

loadEnvConfig(process.cwd());

const prisma = new PrismaClient();

async function backupDatabase() {
  console.log("Memulai proses pencadangan penuh seluruh tabel SPKP dari MySQL via Prisma...\n");

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

  try {
    const [
      users,
      operationalAreas,
      complaintSources,
      complaintCategories,
      holidays,
      complaints,
      slaExtensions,
      verifications,
      reopenRequests,
      documents,
      auditLogs,
      complaintAuditLogs,
      complaintCounters,
      documentCounters,
      monthlyReports,
    ] = await Promise.all([
      prisma.user.findMany(),
      prisma.operationalArea.findMany(),
      prisma.complaintSource.findMany(),
      prisma.complaintCategoryMaster.findMany(),
      prisma.holiday.findMany(),
      prisma.complaint.findMany(),
      prisma.slaExtension.findMany(),
      prisma.verification.findMany(),
      prisma.reopenRequest.findMany(),
      prisma.document.findMany(),
      prisma.auditLog.findMany(),
      prisma.complaintAuditLog.findMany(),
      prisma.complaintCounter.findMany(),
      prisma.documentCounter.findMany(),
      prisma.monthlyReport.findMany(),
    ]);

    const backupData = {
      User: users,
      OperationalArea: operationalAreas,
      ComplaintSource: complaintSources,
      ComplaintCategoryMaster: complaintCategories,
      Holiday: holidays,
      Complaint: complaints,
      SlaExtension: slaExtensions,
      Verification: verifications,
      ReopenRequest: reopenRequests,
      Document: documents,
      AuditLog: auditLogs,
      ComplaintAuditLog: complaintAuditLogs,
      ComplaintCounter: complaintCounters,
      DocumentCounter: documentCounters,
      MonthlyReport: monthlyReports,
    };

    const backupsDir = path.join(process.cwd(), "backups");
    if (!fs.existsSync(backupsDir)) {
      fs.mkdirSync(backupsDir, { recursive: true });
    }

    const filename = `backup_spkp_${timestamp}.json`;
    const filepath = path.join(backupsDir, filename);

    const payload = {
      exportedAt: new Date().toISOString(),
      databaseProvider: "mysql",
      version: "2.0.0",
      data: backupData,
    };

    fs.writeFileSync(filepath, JSON.stringify(payload, null, 2), "utf-8");

    console.log("Pencadangan penuh selesai dengan sukses!");
    console.log(`Berkas tersimpan di: ${filepath}`);
    console.log(
      `Ringkasan: ${users.length} user, ${complaints.length} keluhan, ${verifications.length} verifikasi, ` +
        `${slaExtensions.length} ekstensi SLA, ${reopenRequests.length} reopen, ${holidays.length} libur, ` +
        `${monthlyReports.length} arsip bulanan, ${complaintAuditLogs.length} audit log.`
    );
    console.log("Catatan keamanan: folder backups/ berisi hash password user; jangan dipublikasikan atau di-commit.");
  } catch (err: unknown) {
    console.error("Gagal melakukan backup database:", err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

backupDatabase();
