/**
 * WHICH BOOKING A CONVERSATION'S DEAL IS ABOUT.
 *
 * One event can hold several rows with one shop: a package and the services inside it are rows of their own, and a row
 * the hosts took away stays, archived. A conversation has one, for both sides, picked the same way:
 *   1. the booking for a service the current quotation was written for;
 *   2. else one that is booked, before one that is only listed;
 *   3. else the shop's own row, before a service a package covers;
 *   4. else the oldest.
 */
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';

export type ChatBookingRow = {
  vendor_id: string;
  service_id: string | null;
  package_role: string | null;
  status: string;
  created_at: string;
};

const BOOKED: ReadonlySet<string> = new Set(BOOKED_EVENT_VENDOR_STATUSES);

export function pickChatBooking(rows: readonly ChatBookingRow[], quotedServiceIds: readonly string[]): string | null {
  const quoted = new Set(quotedServiceIds);
  const rank = (r: ChatBookingRow): number[] => [
    r.service_id !== null && quoted.has(r.service_id) ? 0 : 1,
    BOOKED.has(r.status) ? 0 : 1,
    r.package_role === 'covered' ? 1 : 0,
    Date.parse(r.created_at),
  ];
  const before = (a: ChatBookingRow, b: ChatBookingRow): number => {
    const [x, y] = [rank(a), rank(b)];
    for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return x[i]! - y[i]!;
    return a.vendor_id < b.vendor_id ? -1 : 1;
  };
  return [...rows].sort(before)[0]?.vendor_id ?? null;
}
