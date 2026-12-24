/**
 * Konfigurasi autentikasi SIDOKPP (login dengan NIPP).
 * Format NIPP KAI: hanya angka, minimal 5 digit dan maksimal 12 digit.
 */
export const NIPP_MIN_LENGTH = 5;
export const NIPP_MAX_LENGTH = 12;

export const NIPP_REGEX = new RegExp(`^\\d{${NIPP_MIN_LENGTH},${NIPP_MAX_LENGTH}}$`);

export function isValidNipp(value: string): boolean {
  return NIPP_REGEX.test(value);
}

// Kunci akun sementara setelah gagal login berulang.
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_DURATION_MINUTES = 15;
