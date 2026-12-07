import { WORKING_CALENDAR } from "@/config/workingCalendar";

const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const WIB_OFFSET_MS = WORKING_CALENDAR.utcOffsetHours * MS_PER_HOUR;

export const MAX_CATCHUP_MONTHS = 24;

export type ManualReportMode = "daily" | "weekly";

export interface WibDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
  dayOfWeek: number; // 0 = Minggu .. 6 = Sabtu
}

export interface PeriodRange {
  start: Date;
  end: Date;
  label: string;
  rangeLabel: string;
}

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export function getWibDateParts(date: Date): WibDateParts {
  const shifted = new Date(date.getTime() + WIB_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    dayOfWeek: shifted.getUTCDay(),
  };
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toWibDateKey(date: Date): string {
  const p = getWibDateParts(date);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

export function toWibPeriodKey(date: Date): string {
  const p = getWibDateParts(date);
  return `${p.year}-${pad2(p.month)}`;
}

export function isValidDateKey(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split("-").map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() + 1 === m &&
    check.getUTCDate() === d
  );
}

export function isValidPeriodKey(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  if (!/^\d{4}-\d{2}$/.test(raw)) return false;
  const [y, m] = raw.split("-").map(Number);
  return y >= 2000 && y <= 2100 && m >= 1 && m <= 12;
}

export function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function wibStartOfDay(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) - WIB_OFFSET_MS);
}

export function wibEndOfDay(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999) - WIB_OFFSET_MS);
}

export function formatIndonesianDate(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day));
  return `${DAY_NAMES[d.getUTCDay()]}, ${day} ${MONTH_NAMES[month - 1]} ${year}`;
}

export function formatPeriodLabel(period: string): string {
  if (!isValidPeriodKey(period)) return period;
  const [y, m] = period.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

export function getDailyReportRange(dateKey: string): PeriodRange {
  if (!isValidDateKey(dateKey)) {
    throw new Error("Format tanggal harus YYYY-MM-DD.");
  }
  const [y, m, d] = dateKey.split("-").map(Number);
  const formatted = formatIndonesianDate(y, m, d);
  return {
    start: wibStartOfDay(y, m, d),
    end: wibEndOfDay(y, m, d),
    label: `Laporan Harian (${dateKey})`,
    rangeLabel: `${formatted} (00:00 - 23:59 WIB)`,
  };
}

/**
 * Rentang minggu kalender (Senin 00:00 WIB s.d. Minggu 23:59 WIB) yang memuat dateKey.
 */
export function getWeeklyReportRange(dateKey: string): PeriodRange {
  if (!isValidDateKey(dateKey)) {
    throw new Error("Format tanggal acuan harus YYYY-MM-DD.");
  }
  const [y, m, d] = dateKey.split("-").map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d));
  const dow = utcDay.getUTCDay(); // 0=Min, 1=Sen .. 6=Sab
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;

  const mondayUtc = new Date(utcDay.getTime() + offsetToMonday * MS_PER_DAY);
  const sundayUtc = new Date(mondayUtc.getTime() + 6 * MS_PER_DAY);

  const sy = mondayUtc.getUTCFullYear();
  const sm = mondayUtc.getUTCMonth() + 1;
  const sd = mondayUtc.getUTCDate();

  const ey = sundayUtc.getUTCFullYear();
  const em = sundayUtc.getUTCMonth() + 1;
  const ed = sundayUtc.getUTCDate();

  const startKey = `${sy}-${pad2(sm)}-${pad2(sd)}`;
  const endKey = `${ey}-${pad2(em)}-${pad2(ed)}`;

  return {
    start: wibStartOfDay(sy, sm, sd),
    end: wibEndOfDay(ey, em, ed),
    label: `Laporan Mingguan (${startKey} s.d. ${endKey})`,
    rangeLabel: `${formatIndonesianDate(sy, sm, sd)} s.d. ${formatIndonesianDate(ey, em, ed)} (WIB)`,
  };
}

export function getMonthlyReportRange(period: string): PeriodRange {
  if (!isValidPeriodKey(period)) {
    throw new Error("Format periode harus YYYY-MM.");
  }
  const [y, m] = period.split("-").map(Number);
  const lastDay = lastDayOfMonth(y, m);
  return {
    start: wibStartOfDay(y, m, 1),
    end: wibEndOfDay(y, m, lastDay),
    label: `Laporan Bulanan ${formatPeriodLabel(period)}`,
    rangeLabel: `1 - ${lastDay} ${MONTH_NAMES[m - 1]} ${y} (WIB)`,
  };
}

/** Waktu jadwal otomatis arsip bulanan: hari terakhir bulan pukul 23:59:00 WIB. */
export function getMonthCloseTriggerAtWib(period: string): Date {
  if (!isValidPeriodKey(period)) {
    throw new Error("Format periode harus YYYY-MM.");
  }
  const [y, m] = period.split("-").map(Number);
  const lastDay = lastDayOfMonth(y, m);
  return new Date(Date.UTC(y, m - 1, lastDay, 23, 59, 0, 0) - WIB_OFFSET_MS);
}

export function isMonthlyPeriodDue(period: string, now: Date = new Date()): boolean {
  if (!isValidPeriodKey(period)) return false;
  return now.getTime() >= getMonthCloseTriggerAtWib(period).getTime();
}

function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const zeroBased = year * 12 + (month - 1) + delta;
  return {
    year: Math.floor(zeroBased / 12),
    month: (zeroBased % 12) + 1,
  };
}

/**
 * Mengembalikan daftar periode YYYY-MM yang sudah jatuh tempo (akhir bulan 23:59 WIB <= now)
 * untuk dijalankan oleh penjadwal maupun mekanisme catch-up.
 */
export function listDueMonthlyPeriods(params: {
  earliestDate?: Date | null;
  now?: Date;
  maxMonths?: number;
}): string[] {
  const now = params.now ?? new Date();
  const maxMonths = Math.max(1, params.maxMonths ?? MAX_CATCHUP_MONTHS);
  const nowParts = getWibDateParts(now);

  const currentPeriod = `${nowParts.year}-${pad2(nowParts.month)}`;
  const prev = addMonths(nowParts.year, nowParts.month, -1);
  const prevPeriod = `${prev.year}-${pad2(prev.month)}`;

  // Tentukan periode akhir yang sudah tutup (bulan berjalan jika sudah >= 23:59 WIB hari terakhir, else bulan lalu).
  const endYm = isMonthlyPeriodDue(currentPeriod, now)
    ? { year: nowParts.year, month: nowParts.month }
    : prev;

  let startYm: { year: number; month: number };
  if (params.earliestDate) {
    const ep = getWibDateParts(params.earliestDate);
    startYm = { year: ep.year, month: ep.month };
  } else {
    // Jika belum ada data keluhan sama sekali, cukup cek bulan berjalan bila tepat di 23:59 akhir bulan.
    if (isMonthlyPeriodDue(currentPeriod, now)) {
      startYm = { year: nowParts.year, month: nowParts.month };
    } else {
      return [];
    }
  }

  // Batasi agar tidak memindai lebih dari maxMonths ke belakang.
  const minAllowed = addMonths(endYm.year, endYm.month, -(maxMonths - 1));
  if (startYm.year * 12 + startYm.month < minAllowed.year * 12 + minAllowed.month) {
    startYm = minAllowed;
  }

  const periods: string[] = [];
  let cursor = { ...startYm };
  while (cursor.year * 12 + cursor.month <= endYm.year * 12 + endYm.month) {
    const key = `${cursor.year}-${pad2(cursor.month)}`;
    if (isMonthlyPeriodDue(key, now)) {
      periods.push(key);
    }
    cursor = addMonths(cursor.year, cursor.month, 1);
  }

  // Jaga agar bulan lalu tidak terlewat jika earliestDate ada di bulan ini & baru tutup.
  void prevPeriod;
  return periods;
}
