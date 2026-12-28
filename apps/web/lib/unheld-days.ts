import type { PoolAcquireResult } from '@/lib/schedule-pools';

/**
 * 📅 A CONFIRMED BOOKING WHOSE DAY IS NOT HELD. The pure half: which bookings are looked at, and what the shop reads.
 *
 * A confirmed payment holds the booking's day in the shop's calendar. When that did not happen, the shop's next visit
 * holds it (`lib/unheld-days.server.ts`). Nothing is held over a day that is full or closed, nothing is cancelled, and
 * the couple is told nothing: the shop reads one line, with the door to that day.
 */

export type ConfirmedBookingRow = {
  vendor_id: string;
  event_id: string;
  event_vendor_package_id: string | null;
  events: { event_date: string | null; event_date_precision: string | null } | null;
  vendor_schedule_pool_bookings: { released_at: string | null }[] | null;
};

export type UnheldBooking = {
  eventVendorId: string;
  eventId: string;
  day: string;
  /** It had a seat that was given back on purpose: it is told, never held again by itself. */
  givenBack: boolean;
};

/** Of these confirmed bookings, the coming ones without a live seat, nearest day first. A line of a package counts the seats of all its lines. */
export function unheldBookings(rows: ConfirmedBookingRow[], today: string): UnheldBooking[] {
  const packagesHeld = new Set<string>();
  const packagesGivenBack = new Set<string>();
  for (const r of rows) {
    if (!r.event_vendor_package_id) continue;
    for (const s of r.vendor_schedule_pool_bookings ?? []) (s.released_at ? packagesGivenBack : packagesHeld).add(r.event_vendor_package_id);
  }
  const out: UnheldBooking[] = [];
  for (const r of rows) {
    const day = r.events?.event_date?.slice(0, 10) ?? null;
    if (!day || r.events?.event_date_precision !== 'day' || day < today) continue;
    const seats = r.vendor_schedule_pool_bookings ?? [];
    const pkg = r.event_vendor_package_id;
    if (seats.some((s) => !s.released_at) || (pkg && packagesHeld.has(pkg))) continue;
    out.push({ eventVendorId: r.vendor_id, eventId: r.event_id, day, givenBack: seats.length > 0 || Boolean(pkg && packagesGivenBack.has(pkg)) });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * What is read after the hold was tried. `null` = nothing to say: it is held now, takes no seat, or was not checked.
 * The shop reads "your calendar"; where the hosts read it too, the shop is named, and so is the day.
 */
export function unheldDayWords(answer: PoolAcquireResult['status'] | 'given_back', both?: { shop: string; day: string }): string | null {
  const notHeld = both ? `This booking’s date, ${both.day}, isn’t held in ${both.shop}’s calendar` : 'This booking’s date isn’t held in your calendar';
  switch (answer) {
    case 'full':
      return `${notHeld}: that day is already full.`;
    case 'blocked':
    case 'locked':
      return `${notHeld}: that day is closed.`;
    case 'whitelist':
      return `${notHeld}: ${both ? 'they approve bookings on that day themselves' : 'you approve bookings on that day yourself'}.`;
    case 'given_back':
      return `${notHeld}.`;
    default:
      return null;
  }
}

/** The day itself on the shop's Dates. */
export const dayDoor = (day: string) => ({ label: 'Open the day', href: `/vendor-dashboard/customers?seg=dates&day=${day}` });
