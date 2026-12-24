import { describe, it, expect } from "vitest";
import {
  isUserRole,
  validateUserName,
  validateUserNipp,
  validateUserRole,
  validateCreateUserInput,
  validateUpdateUserInput,
  validatePasswordFormat,
  getDefaultPassword,
  listDefaultPasswords,
  validateNewPassword,
  checkSelfProtection,
  PASSWORD_MAX_BYTES,
} from "../src/lib/userRules";

describe("validasi nama, NIPP, role", () => {
  it("nama dirapikan dan dibatasi panjangnya", () => {
    expect(validateUserName("  Budi   Santoso ")).toEqual({ valid: true, value: "Budi Santoso" });
    expect(validateUserName("   ").valid).toBe(false);
    expect(validateUserName(123).valid).toBe(false);
    expect(validateUserName("a".repeat(101)).valid).toBe(false);
    expect(validateUserName("a".repeat(100)).valid).toBe(true);
  });

  it("NIPP hanya angka 5-12 digit dan di-trim", () => {
    expect(validateUserNipp(" 9987459001 ")).toEqual({ valid: true, value: "9987459001" });
    expect(validateUserNipp("12345")).toEqual({ valid: true, value: "12345" });
    expect(validateUserNipp("1".repeat(12))).toEqual({ valid: true, value: "1".repeat(12) });
    expect(validateUserNipp("1234").valid).toBe(false);
    expect(validateUserNipp("1".repeat(13)).valid).toBe(false);
    expect(validateUserNipp("99874590AB").valid).toBe(false);
    expect(validateUserNipp(9987459001).valid).toBe(false);
    expect(validateUserNipp("").valid).toBe(false);
  });

  it("role hanya ADMIN, PIC, VERIFIKATOR", () => {
    expect(isUserRole("PIC")).toBe(true);
    expect(isUserRole("pic")).toBe(false);
    expect(isUserRole("SUPERADMIN")).toBe(false);
    expect(validateUserRole("VERIFIKATOR")).toEqual({ valid: true, value: "VERIFIKATOR" });
    expect(validateUserRole(undefined).valid).toBe(false);
  });
});

describe("validateCreateUserInput", () => {
  it("menerima input lengkap yang valid", () => {
    expect(validateCreateUserInput({ nipp: "9987459004", name: " Sari ", role: "PIC" })).toEqual({
      valid: true,
      value: { nipp: "9987459004", name: "Sari", role: "PIC" },
    });
  });

  it("menolak bila salah satu bidang tidak valid", () => {
    expect(validateCreateUserInput({ nipp: "abc", name: "Sari", role: "PIC" }).valid).toBe(false);
    expect(validateCreateUserInput({ nipp: "9987459004", name: "", role: "PIC" }).valid).toBe(false);
    expect(validateCreateUserInput({ nipp: "9987459004", name: "Sari", role: "X" }).valid).toBe(false);
    expect(validateCreateUserInput({}).valid).toBe(false);
  });
});

describe("validateUpdateUserInput", () => {
  it("hanya mengembalikan bidang yang dikirim", () => {
    expect(validateUpdateUserInput({ name: " Dewi " })).toEqual({ valid: true, value: { name: "Dewi" } });
    expect(validateUpdateUserInput({ isActive: false })).toEqual({ valid: true, value: { isActive: false } });
    expect(validateUpdateUserInput({})).toEqual({ valid: true, value: {} });
  });

  it("menolak nilai yang tidak valid", () => {
    expect(validateUpdateUserInput({ isActive: "false" }).valid).toBe(false);
    expect(validateUpdateUserInput({ role: "ROOT" }).valid).toBe(false);
    expect(validateUpdateUserInput({ nipp: "12" }).valid).toBe(false);
    expect(validateUpdateUserInput({ name: "" }).valid).toBe(false);
  });
});

describe("password", () => {
  it("format dasar: panjang, spasi tepi, batas byte bcrypt", () => {
    expect(validatePasswordFormat("password123").valid).toBe(true);
    expect(validatePasswordFormat("short").valid).toBe(false);
    expect(validatePasswordFormat(" password123").valid).toBe(false);
    expect(validatePasswordFormat("password123 ").valid).toBe(false);
    expect(validatePasswordFormat("").valid).toBe(false);
    expect(validatePasswordFormat("a".repeat(PASSWORD_MAX_BYTES)).valid).toBe(true);
    expect(validatePasswordFormat("a".repeat(PASSWORD_MAX_BYTES + 1)).valid).toBe(false);
    // karakter multibyte dihitung per byte, bukan per karakter
    expect(validatePasswordFormat("é".repeat(37)).valid).toBe(false);
  });

  it("password awal: per role mengalahkan yang umum, null bila tidak ada", () => {
    const env = { DEFAULT_PASSWORD: "password123", DEFAULT_PASSWORD_ADMIN: "adminawal99" };
    expect(getDefaultPassword("ADMIN", env)).toBe("adminawal99");
    expect(getDefaultPassword("PIC", env)).toBe("password123");
    expect(getDefaultPassword("PIC", {})).toBeNull();
    expect(getDefaultPassword("PIC", { DEFAULT_PASSWORD: "   " })).toBeNull();
  });

  it("password awal yang tidak memenuhi format dianggap belum terkonfigurasi", () => {
    expect(getDefaultPassword("PIC", { DEFAULT_PASSWORD: "pendek" })).toBeNull();
  });

  it("daftar password awal tanpa duplikat", () => {
    expect(listDefaultPasswords({ DEFAULT_PASSWORD: "password123" })).toEqual(["password123"]);
    expect(
      listDefaultPasswords({ DEFAULT_PASSWORD: "password123", DEFAULT_PASSWORD_ADMIN: "adminawal99" }).sort()
    ).toEqual(["adminawal99", "password123"]);
    expect(listDefaultPasswords({})).toEqual([]);
  });

  it("password baru: tidak boleh NIPP atau password awal", () => {
    const ctx = { nipp: "9987459001", forbidden: ["password123"] };
    expect(validateNewPassword("KeretaApi#2026", ctx)).toEqual({ valid: true, value: "KeretaApi#2026" });
    expect(validateNewPassword("9987459001", ctx).valid).toBe(false);
    expect(validateNewPassword("password123", ctx).valid).toBe(false);
    expect(validateNewPassword("pendek", ctx).valid).toBe(false);
    expect(validateNewPassword("password123", { nipp: "9987459001" }).valid).toBe(true);
  });
});

describe("checkSelfProtection", () => {
  it("Admin tidak boleh menonaktifkan akun sendiri", () => {
    expect(checkSelfProtection("a", "a", { isActive: false })).not.toBeNull();
  });

  it("Admin tidak boleh menurunkan role akun sendiri", () => {
    expect(checkSelfProtection("a", "a", { role: "PIC" })).not.toBeNull();
    expect(checkSelfProtection("a", "a", { role: "VERIFIKATOR" })).not.toBeNull();
  });

  it("mempertahankan ADMIN atau mengaktifkan diri sendiri diizinkan", () => {
    expect(checkSelfProtection("a", "a", { role: "ADMIN" })).toBeNull();
    expect(checkSelfProtection("a", "a", { isActive: true })).toBeNull();
    expect(checkSelfProtection("a", "a", {})).toBeNull();
  });

  it("terhadap akun orang lain tidak ada pembatasan", () => {
    expect(checkSelfProtection("a", "b", { isActive: false, role: "PIC" })).toBeNull();
  });
});