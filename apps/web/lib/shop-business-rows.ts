import { formatCount } from '@/lib/format-number';

/**
 * 📊 SHOP › BUSINESS — the two drawn rows' words (five-tab drawing `supplier_five_tabs_2026-12-01`, frame
 * `shop-business`: "Booked · 2 events this month", "Portfolio · 8 photos opened this week"). Since 15 Dec 2026 the row
 * reads "Booked this month · 2 events since the 1st", so it is told apart from the carousel's Booked card (last 30 days). PURE: the numbers come
 * from `readBusinessRows` (`shop-business-rows.server.ts`); here only the sentence. null = the read was refused —
 * said as "Couldn’t read", never 0.
 */
export const BUSINESS_ROW_UNREAD = 'Couldn’t read';

export function bookedLine(n: number | null): string {
  if (n === null) return BUSINESS_ROW_UNREAD;
  return `${formatCount(n)} ${n === 1 ? 'event' : 'events'} since the 1st`;
}

export function portfolioLine(n: number | null): string {
  if (n === null) return BUSINESS_ROW_UNREAD;
  return `${formatCount(n)} ${n === 1 ? 'photo' : 'photos'} opened this week`;
}

/** The first Manila day of the month that `manilaToday` (`YYYY-MM-DD`) is in, as an instant (`+08:00`). */
export function manilaMonthStartIso(manilaToday: string): string {
  return `${manilaToday.slice(0, 8)}01T00:00:00+08:00`;
}
