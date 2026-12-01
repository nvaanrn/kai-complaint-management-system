import { describe, it, expect } from "vitest";
import {
  buildSourceList,
  getSourceDisplayMeta,
  matchesSourceFilter,
  resolveComplaintSourceName,
  VALID_SOURCES,
} from "@/lib/sources";

const OFFICIAL = [...VALID_SOURCES, "WhatsApp Center KAI"];

describe("pengelompokan sumber keluhan (Master Data)", () => {
  it("nama resmi dicocokkan tanpa membedakan huruf besar/kecil", () => {
    expect(resolveComplaintSourceName("whatsapp center kai", OFFICIAL)).toBe("WhatsApp Center KAI");
    expect(resolveComplaintSourceName("  Contact Center 121 ", OFFICIAL)).toBe("Contact Center 121");
  });

  it("nama lama dipetakan ke nama resmi, bukan dilebur ke Lainnya", () => {
    expect(resolveComplaintSourceName("Telepon", OFFICIAL)).toBe("Contact Center 121");
    expect(resolveComplaintSourceName("Email", OFFICIAL)).toBe("Email Resmi KAI");
  });

  it("nama yang tidak dikenal dipertahankan, kosong menjadi Lainnya", () => {
    expect(resolveComplaintSourceName("Sumber Dinonaktifkan", OFFICIAL)).toBe("Sumber Dinonaktifkan");
    expect(resolveComplaintSourceName("", OFFICIAL)).toBe("Lainnya");
    expect(resolveComplaintSourceName(null, OFFICIAL)).toBe("Lainnya");
  });

  it("tanpa daftar master memakai enam sumber bawaan", () => {
    expect(resolveComplaintSourceName("Telepon")).toBe("Contact Center 121");
    expect(buildSourceList([], undefined)).toEqual([...VALID_SOURCES]);
    expect(buildSourceList([], [])).toEqual([...VALID_SOURCES]);
  });

  it("daftar sumber memuat sumber baru dan nama lama yang masih dipakai keluhan", () => {
    const list = buildSourceList(["WhatsApp Center KAI", "Sumber Lama", "Telepon", "Sumber Lama"], OFFICIAL);
    expect(list.slice(0, 7)).toEqual(OFFICIAL);
    expect(list).toContain("Sumber Lama");
    expect(list.filter((n) => n === "Sumber Lama")).toHaveLength(1);
    expect(list.length).toBe(8);
  });

  it("filter aktif yang tidak ada di daftar tetap dipertahankan sebagai pilihan", () => {
    expect(buildSourceList([], OFFICIAL, "Sumber X")).toContain("Sumber X");
    expect(buildSourceList([], OFFICIAL, "ALL")).toEqual(OFFICIAL);
  });

  it("filter tabel dan hitungan grafik selalu sama dan jumlah kelompok sama dengan total", () => {
    const data = ["WhatsApp Center KAI", "Telepon", "Contact Center 121", "Sumber Lama", "", "whatsapp center kai"];
    const list = buildSourceList(data, OFFICIAL);
    const counts = list.map((name) => ({
      name,
      chart: data.filter((d) => resolveComplaintSourceName(d, OFFICIAL).toLowerCase() === name.toLowerCase()).length,
      table: data.filter((d) => matchesSourceFilter(d, name, OFFICIAL)).length,
    }));
    for (const c of counts) expect(c.table).toBe(c.chart);
    expect(counts.reduce((a, c) => a + c.chart, 0)).toBe(data.length);
    expect(counts.find((c) => c.name === "WhatsApp Center KAI")?.chart).toBe(2);
    expect(counts.find((c) => c.name === "Contact Center 121")?.chart).toBe(2);
  });

  it("filter ALL meloloskan semua", () => {
    expect(matchesSourceFilter("apa saja", "ALL", OFFICIAL)).toBe(true);
    expect(matchesSourceFilter("Telepon", "Email Resmi KAI", OFFICIAL)).toBe(false);
  });

  it("sumber bawaan memakai metadata lama, sumber baru mendapat warna tetap", () => {
    expect(getSourceDisplayMeta("Contact Center 121").color).toBe("bg-amber-600");
    const a = getSourceDisplayMeta("WhatsApp Center KAI");
    expect(a.color).toMatch(/^bg-[a-z]+-600$/);
    expect(getSourceDisplayMeta("WhatsApp Center KAI")).toEqual(a);
  });
});
