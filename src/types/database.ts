// ==============================================================================
// Enums & Types untuk SIDOKPP (Sistem Dokumentasi Penanganan dan Pengelolaan Keluhan Pelanggan - KAI)
// Murni TypeScript (Decoupled dari Prisma ORM untuk Client & Server UI)
// ==============================================================================

export enum Role {
  ADMIN = "ADMIN",
  PIC = "PIC",
  VERIFIKATOR = "VERIFIKATOR",
}

export enum ComplaintStatus {
  BELUM_DITANGANI = "BELUM_DITANGANI",
  DALAM_PENANGANAN = "DALAM_PENANGANAN",
  MENUNGGU_VERIFIKASI = "MENUNGGU_VERIFIKASI",
  TERVERIFIKASI = "TERVERIFIKASI",
}

export enum VerificationResult {
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
}

export enum ReopenStatus {
  PENDING = "PENDING",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
}

export enum MonthlyReportStatus {
  PENDING = "PENDING",
  SUCCESS = "SUCCESS",
  FAILED = "FAILED",
}

export enum AuditAction {
  CREATE_COMPLAINT = "CREATE_COMPLAINT",
  UPDATE_COMPLAINT = "UPDATE_COMPLAINT",
  ASSIGN_PIC = "ASSIGN_PIC",
  SAVE_PROGRESS = "SAVE_PROGRESS",
  SUBMIT_VERIFICATION = "SUBMIT_VERIFICATION",
  VERIFY_APPROVED = "VERIFY_APPROVED",
  VERIFY_REJECTED = "VERIFY_REJECTED",
  REQUEST_REOPEN = "REQUEST_REOPEN",
  APPROVE_REOPEN = "APPROVE_REOPEN",
  REJECT_REOPEN = "REJECT_REOPEN",
  DELETE_COMPLAINT = "DELETE_COMPLAINT",
}

export interface UserSummary {
  id: string;
  name: string;
  nipp: string;
  role: Role;
}

export interface VerificationData {
  id: string;
  complaintId?: string;
  verifierId?: string;
  result: VerificationResult;
  feedback: string | null;
  cycle?: number;
  verifiedAt: Date | string;
  verifier: {
    name: string;
    role: Role;
  };
}

export interface ReopenRequestData {
  id: string;
  complaintId: string;
  requestedById: string;
  reason: string;
  status: ReopenStatus;
  reviewedById?: string | null;
  adminNotes?: string | null;
  requestedAt: Date | string;
  reviewedAt?: Date | string | null;
  requester?: UserSummary;
  reviewer?: UserSummary | null;
}

export interface SlaExtensionData {
  id: string;
  extraWorkingDays: number;
  rejectedAt: Date | string;
  newDeadline: Date | string;
}

export interface ComplaintData {
  id: string;
  complaintNumber: string;
  date: Date | string;
  customerName: string;
  customerContact?: string | null;
  daopOrStation?: string | null;
  source: string;
  // NEW FIELDS (master references & SLA snapshot)
  areaId?: string | null;          // FK ke OperationalArea (nullable di migration pertama)
  sourceId?: string | null;        // FK ke ComplaintSource (nullable di migration pertama)
  categoryId?: string;             // FK ke ComplaintCategoryMaster (non‑null setelah backfill)
  complaintCategory?: { id: string; name: string; slaHours?: number } | null;
  slaHours?: number | null;               // Snapshot target SLA dalam jam (hari kerja x 24)
  slaStartAt?: Date | string | null;      // Saat SLA mulai dihitung
  slaDeadlineInitial?: Date | string | null; // Deadline awal
  slaDeadline?: Date | string | null;     // Deadline efektif (setelah extend)
  slaExtensions?: SlaExtensionData[];
  rejectionCount?: number;
  description: string;
  status: ComplaintStatus;
  correctiveAction: string | null;
  preventiveAction: string | null;
  proofImageUrl?: string | null;
  notes: string | null;
  picId: string | null;
  pic: UserSummary | null;
  assignedAt?: Date | string | null;
  submittedAt?: Date | string | null;
  completedAt?: Date | string | null;
  submissionCount?: number;
  verifications?: VerificationData[];
  reopenRequests?: ReopenRequestData[];
  createdAt: Date | string;
  updatedAt?: Date | string;
}
