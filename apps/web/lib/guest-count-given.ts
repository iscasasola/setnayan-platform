import { isHonoreeRole } from '@/lib/role-groups';
import type { GuestRole } from '@/lib/guests';

/** One event, with the first names on its list and its members. */
export type GivenCountRow = {
  event_id: string;
  estimated_pax: number | null;
  final_pax: number | null;
  guest_count_locked_at: string | null;
  guests: { guest_id: string; role: string | null }[] | null;
  event_members: { guest_id: string | null; member_type: string | null }[] | null;
};

/** Did nobody give a guest count? No number, no closed list, and only the hosts' own names (the people the day is for, and co-hosts). */
export function nobodyGaveACount(e: GivenCountRow): boolean {
  if (e.estimated_pax != null || e.final_pax != null || e.guest_count_locked_at != null) return false;
  const hosts = new Set((e.event_members ?? []).filter((m) => m.member_type === 'couple' && m.guest_id).map((m) => m.guest_id));
  return (e.guests ?? []).every((g) => isHonoreeRole(g.role as GuestRole) || hosts.has(g.guest_id));
}

/** The couple alone: a list may hold fewer names today than on the day they asked. */
const THE_COUPLE = 2;

/**
 * The count kept from the day they asked (`chat_threads.pax_at_inquiry`), where nobody gave a number since. It counted
 * whoever was on the list, so a count no larger than the hosts' own names came from those names and is no count. A larger
 * one was given by somebody, and it stands. `hostNames` = the hosts' names on the list; undefined = a count was given.
 */
export function askedCountOf(atInquiry: number | null | undefined, hostNames: number | undefined): number | null {
  if (atInquiry == null) return null;
  return hostNames !== undefined && atInquiry <= Math.max(THE_COUPLE, hostNames) ? null : atInquiry;
}

/**
 * The counts a per-guest price may use, for the maker, its cards and the send. With nobody's number there is no live
 * count, only what they gave when they asked.
 */
export function pricedCounts(
  counts: { live: number | null | undefined; atInquiry: number | null | undefined },
  hostNames: number | undefined,
): { live: number | null; atInquiry: number | null } {
  return { live: hostNames === undefined ? (counts.live ?? null) : null, atInquiry: askedCountOf(counts.atInquiry, hostNames) };
}

/**
 * What the sender says the quote bills, held to the same line: with no count, only the supplier's own minimum counts.
 * A quote that says no count at all (the chat's cards: amounts the supplier typed, or a sent quote changed) stays as it is.
 */
export function heldPax<P extends { live: number; min: number; billed: number }>(pax: P | null | undefined, atInquiry: number | null, hostNames: number | undefined): P | null {
  if (!pax || hostNames === undefined || askedCountOf(atInquiry, hostNames) !== null) return pax ?? null;
  return { ...pax, live: 0, billed: pax.min };
}
