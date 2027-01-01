/**
 * 🔢 A DAY IS FULL FROM THE YES ON, NOT FROM THE FIRST PAYMENT (walk 31 Dec 2026).
 *
 * A client the shop agreed to holds the service's "Bookings per day" at once, and takes a seat on the schedule only with
 * the first payment. The calendars counted seats alone. So a shop that takes one a day read "Free" on a day it had
 * already agreed to, while its own yes, and the couple's search, refused that day.
 *
 * ONE RULE: the refusal is `service_cards_unbookable_on`'s, the count the yes and Find use. This file decides nothing; it
 * only turns "these services are refused that day" into "this schedule is full that day". Pure; the read is
 * `agreed-full-days.server.ts`.
 */
import type { CalendarBlockInput } from './vendor-customers';

export type RefusedCards = {
  /** The shop's bookable services. */
  cards: { id: string; category: string | null }[];
  /** Day → the services refused that day. Only days the shop has agreed to something on. */
  byDay: Map<string, Set<string>>;
};
type Pool = { poolId: string; capacity: number; serviceIds?: readonly string[]; hallServiceIds?: readonly string[]; categories?: readonly string[] };
export type FullDay = { poolId: string; day: string };

/** A schedule is full on a day when every service on it is refused. A schedule with no service is never said full. */
export function fullPoolDays(read: RefusedCards, pools: readonly Pool[]): FullDay[] {
  if (read.byDay.size === 0) return [];
  const own = new Map(pools.map((p) => [p.poolId, new Set([...(p.serviceIds ?? []), ...(p.hallServiceIds ?? [])])]));
  const placed = new Set([...own.values()].flatMap((s) => [...s]));
  const out: FullDay[] = [];
  for (const p of pools) {
    const cards = read.cards.filter((c) => own.get(p.poolId)!.has(c.id) || (!placed.has(c.id) && c.category !== null && (p.categories ?? []).includes(c.category)));
    if (cards.length === 0) continue;
    for (const [day, refused] of read.byDay) if (cards.every((c) => refused.has(c.id))) out.push({ poolId: p.poolId, day });
  }
  return out;
}

/** As the month builder reads it: booked through Setnayan, so full, never closed (`setnayan_booking`). No name is in it. */
export const fullDaysAsBlocks = (full: readonly FullDay[]): (CalendarBlockInput & { source: 'setnayan_booking' })[] =>
  full.map((f) => ({ poolId: f.poolId, source: 'setnayan_booking', startDate: f.day, endDate: f.day }));

/** As the add sheet counts them: every seat of the schedule is taken. */
export const fullDaysAsSeats = (full: readonly FullDay[], pools: readonly Pool[]): { poolId: string; bookedDate: string }[] =>
  full.flatMap((f) => Array.from({ length: Math.max(1, pools.find((p) => p.poolId === f.poolId)?.capacity ?? 1) }, () => ({ poolId: f.poolId, bookedDate: f.day })));
