import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";

describe("Keamanan Login & Kelengkapan Backup Database (Tahap 8.1)", () => {
  it("1. Tombol quick-fill uji coba di halaman login hanya aktif pada mode development", () => {
    const loginSrc = readFileSync(
      join(process.cwd(), "src/app/login/page.tsx"),
      "utf-8"
    );

    expect(loginSrc).toContain('process.env.NODE_ENV === "development"');
    expect(loginSrc).toMatch(/if\s*\(\s*!IS_DEV_MODE\s*\)\s*return/);
    expect(loginSrc).toMatch(/\{IS_DEV_MODE\s*&&\s*\(/);
  });

  it("2. Skrip backup-db.ts mencakup seluruh model yang ada di prisma/schema.prisma", () => {
    const schemaSrc = readFileSync(
      join(process.cwd(), "prisma/schema.prisma"),
      "utf-8"
    );
    const backupSrc = readFileSync(
      join(process.cwd(), "scripts/backup-db.ts"),
      "utf-8"
    );

    const modelMatches = Array.from(schemaSrc.matchAll(/^model\s+(\w+)\s+\{/gm)).map(
      (m) => m[1]
    );
    expect(modelMatches.length).toBeGreaterThan(0);

    for (const modelName of modelMatches) {
      expect(backupSrc).toContain(`${modelName}:`);
    }
  });
});
