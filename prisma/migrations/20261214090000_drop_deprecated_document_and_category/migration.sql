-- Pembersihan Opsi B: menghapus tabel, relasi, dan kolom deprecated
-- (Document, DocumentCounter, DocumentStatus, ComplaintCategory, serta AuditAction penerbitan dokumen lama)

-- 1. Lepas foreign key dan kolom deprecated di tabel Complaint
ALTER TABLE `Complaint` DROP FOREIGN KEY `Complaint_documentId_fkey`;
DROP INDEX `Complaint_category_idx` ON `Complaint`;
ALTER TABLE `Complaint` DROP COLUMN `category`, DROP COLUMN `documentId`;

-- 2. Hapus foreign key lalu hapus tabel Document dan DocumentCounter
ALTER TABLE `Document` DROP FOREIGN KEY `Document_parentDocumentId_fkey`;
ALTER TABLE `Document` DROP FOREIGN KEY `Document_createdById_fkey`;
DROP TABLE IF EXISTS `Document`;
DROP TABLE IF EXISTS `DocumentCounter`;

-- 3. Bersihkan AuditLog aksi penerbitan dokumen lama lalu persempit ENUM action
DELETE FROM `AuditLog` WHERE `action` IN ('GENERATE_DOCUMENT', 'REVISE_DOCUMENT');
ALTER TABLE `AuditLog` MODIFY COLUMN `action` ENUM('CREATE_COMPLAINT', 'UPDATE_COMPLAINT', 'ASSIGN_PIC', 'SAVE_PROGRESS', 'SUBMIT_VERIFICATION', 'VERIFY_APPROVED', 'VERIFY_REJECTED', 'REQUEST_REOPEN', 'APPROVE_REOPEN', 'REJECT_REOPEN', 'DELETE_COMPLAINT') NOT NULL;
