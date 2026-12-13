/**
 * 📸 The words for how long full-size originals are kept (pure; the read is `papic-originals-kept.server.ts`).
 *
 * Days → whole months: the hold is built in calendar-month steps (92 ≈ 3 months, + 92 ≈ 6, + 273 ≈ 12), so dividing by
 * an average month and rounding names the month count the catalogue meant. 🔒 lib/papic-originals-kept.test.ts
 */
const AVERAGE_MONTH_DAYS = 30.44;

export function originalsKeptMonths(totalDays: number): number {
  return Math.max(1, Math.round(totalDays / AVERAGE_MONTH_DAYS));
}

/** "3 months" · "12 months" — or the honest "Couldn’t read how long" when the read failed. */
export function originalsKeptWords(months: number | null): string {
  if (months === null) return 'Couldn’t read how long';
  return `${months} ${months === 1 ? 'month' : 'months'}`;
}
