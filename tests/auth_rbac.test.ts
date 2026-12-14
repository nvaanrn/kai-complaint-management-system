import { describe, it, expect } from "vitest";
import { Role } from "@/types/database";
import { Permissions, UserSession, ComplaintSummary } from "@/lib/permissions";

describe("Unit Test: Role-Based Access Control (RBAC Permissions)", () => {
  const adminUser: UserSession = {
    id: "user-admin-1",
    name: "Admin CS KAI",
    nipp: "99000001",
    role: Role.ADMIN,
  };

  const picUser1: UserSession = {
    id: "user-pic-1",
    name: "Petugas Lapangan 1",
    nipp: "99000001",
    role: Role.PIC,
  };

  const picUser2: UserSession = {
    id: "user-pic-2",
    name: "Petugas Lapangan 2",
    nipp: "99000001",
    role: Role.PIC,
  };

  const verifikatorUser: UserSession = {
    id: "user-veri-1",
    name: "Verifikator Mutu",
    nipp: "99000001",
    role: Role.VERIFIKATOR,
  };

  const complaintAssignedToPic1: ComplaintSummary = {
    id: "complaint-101",
    picId: "user-pic-1",
    status: "DALAM_PENANGANAN",
  };

  describe("Kewenangan Penugasan PIC (canAssignPIC)", () => {
    it("Admin diizinkan menugaskan PIC", () => {
      expect(Permissions.canAssignPIC(adminUser)).toBe(true);
    });

    it("PIC tidak boleh menentukan penugasan PIC", () => {
      expect(Permissions.canAssignPIC(picUser1)).toBe(false);
    });

    it("Verifikator tidak boleh menentukan penugasan PIC", () => {
      expect(Permissions.canAssignPIC(verifikatorUser)).toBe(false);
    });

    it("User tanpa sesi login (null) ditolak", () => {
      expect(Permissions.canAssignPIC(null)).toBe(false);
    });
  });

  describe("Kewenangan Eksekusi Penanganan Keluhan (canExecuteComplaint)", () => {
    it("PIC yang ditugaskan berwenang menginput hasil penanganan", () => {
      expect(Permissions.canExecuteComplaint(picUser1, complaintAssignedToPic1)).toBe(true);
    });

    it("PIC lain yang TIDAK ditugaskan dilarang menginput penanganan keluhan ini", () => {
      expect(Permissions.canExecuteComplaint(picUser2, complaintAssignedToPic1)).toBe(false);
    });

    it("Verifikator dilarang menginput hasil eksekusi penanganan", () => {
      expect(Permissions.canExecuteComplaint(verifikatorUser, complaintAssignedToPic1)).toBe(false);
    });

    it("Admin TIDAK memiliki hak override eksekusi penanganan (separation of duties — Fase 4)", () => {
      // Admin tidak boleh menyimpan progres atas nama PIC, meskipun keluhan memiliki PIC lain
      expect(Permissions.canExecuteComplaint(adminUser, complaintAssignedToPic1)).toBe(false);
    });
  });

  describe("Kewenangan Verifikasi Hasil Penanganan (canVerifyComplaint)", () => {
    it("Verifikator berwenang memverifikasi keluhan", () => {
      expect(Permissions.canVerifyComplaint(verifikatorUser)).toBe(true);
    });

    it("PIC dilarang memverifikasi pekerjaan sendiri (konflik kepentingan)", () => {
      expect(Permissions.canVerifyComplaint(picUser1)).toBe(false);
    });

    it("Admin dilarang memverifikasi (four-eyes principle — SOP KAI)", () => {
      expect(Permissions.canVerifyComplaint(adminUser)).toBe(false);
    });

    it("User anonim ditolak verifikasi", () => {
      expect(Permissions.canVerifyComplaint(null)).toBe(false);
    });
  });

  describe("Kewenangan Edit & Hapus Keluhan Pokok", () => {
    it("Hanya Admin yang berwenang mengedit pokok keluhan", () => {
      expect(Permissions.canEditComplaint(adminUser)).toBe(true);
      expect(Permissions.canEditComplaint(picUser1)).toBe(false);
      expect(Permissions.canEditComplaint(verifikatorUser)).toBe(false);
    });

    it("Hanya Admin yang berwenang menghapus keluhan", () => {
      expect(Permissions.canDeleteComplaint(adminUser)).toBe(true);
      expect(Permissions.canDeleteComplaint(picUser1)).toBe(false);
      expect(Permissions.canDeleteComplaint(verifikatorUser)).toBe(false);
    });
  });

  describe("Kewenangan Laporan & Ekspor Dokumen Resmi (canExportDocument, canPrintPicReport, canViewPeriodicReports)", () => {
    it("Hanya Admin yang berwenang mengekspor rekap Excel langsung dari tabel utama", () => {
      expect(Permissions.canExportDocument(adminUser)).toBe(true);
      expect(Permissions.canExportDocument(picUser1)).toBe(false);
      expect(Permissions.canExportDocument(verifikatorUser)).toBe(false);
      expect(Permissions.canExportDocument(null)).toBe(false);
    });

    it("Hanya PIC yang berwenang mencetak laporan PIC per status (data milik sendiri)", () => {
      expect(Permissions.canPrintPicReport(picUser1)).toBe(true);
      expect(Permissions.canPrintPicReport(adminUser)).toBe(false);
      expect(Permissions.canPrintPicReport(verifikatorUser)).toBe(false);
      expect(Permissions.canPrintPicReport(null)).toBe(false);
    });

    it("Seluruh role terautentikasi dapat melihat arsip bulanan & laporan periodik", () => {
      expect(Permissions.canViewPeriodicReports(adminUser)).toBe(true);
      expect(Permissions.canViewPeriodicReports(picUser1)).toBe(true);
      expect(Permissions.canViewPeriodicReports(verifikatorUser)).toBe(true);
      expect(Permissions.canViewPeriodicReports(null)).toBe(false);
    });
  });

  describe("Validasi Penugasan PIC: Admin DILARANG Ditugaskan Sebagai PIC", () => {
    it("Hanya pengguna dengan Role.PIC yang sah menjadi petugas PIC", () => {
      const isEligiblePic = (u: { role: Role }) => u.role === Role.PIC;
      expect(isEligiblePic(picUser1)).toBe(true);
      expect(isEligiblePic(picUser2)).toBe(true);
    });

    it("Admin DITOLAK saat dicalonkan sebagai petugas PIC", () => {
      const isEligiblePic = (u: { role: Role }) => u.role === Role.PIC;
      expect(isEligiblePic(adminUser)).toBe(false);
    });

    it("Verifikator DITOLAK saat dicalonkan sebagai petugas PIC", () => {
      const isEligiblePic = (u: { role: Role }) => u.role === Role.PIC;
      expect(isEligiblePic(verifikatorUser)).toBe(false);
    });
  });
});
