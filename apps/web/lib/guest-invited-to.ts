/**
 * lib/guest-invited-to.ts — WHO IS INVITED TO WHICH PART OF THE CELEBRATION, AND HOW MANY (owner 30 Nov 2026:
 * "people are invited depending on the part of celebration … I need to be able to see everybody who will go to each
 * part and get their individual counts" · "this also applies to the services each supplier sets their chapter to").
 *
 * ONE reader for three screens: the Guests ≡ "Invited to" row, its counts, and the booked supplier's chapter list
 * (`vendors/_components/booked-body.tsx`). A guest is invited to the parts the guest card shows
 * (`guests.invited_to_blocks`, kept to the known parts); only a row whose column was not read at all falls back to
 * its role's default (`defaultInvitedToForRole`) — a saved empty list is "none", exactly as the card draws it.
 *
 * Pure: no React, no I/O. 🔒 lib/the-list-filters-by-invited-part.test.ts
 */
import { INVITED_TO_BLOCKS, countsTowardEvent, defaultInvitedToForRole, type GuestRole, type InvitedToBlock } from '@/lib/guests';

export type InvitedToGuest = {
  role: string;
  invited_to_blocks?: readonly string[] | null;
};

export function isInvitedToBlock(v: unknown): v is InvitedToBlock {
  return typeof v === 'string' && (INVITED_TO_BLOCKS as readonly string[]).includes(v);
}

/** The parts this guest is invited to — what the guest card draws. */
export function effectiveInvitedTo(g: InvitedToGuest): InvitedToBlock[] {
  if (g.invited_to_blocks == null) return defaultInvitedToForRole(g.role as GuestRole);
  return g.invited_to_blocks.filter(isInvitedToBlock);
}

/** Does the pick show this guest? `null` → everyone. */
export function invitedToMatches(g: InvitedToGuest, part: InvitedToBlock | null | undefined): boolean {
  if (part == null) return true;
  return effectiveInvitedTo(g).includes(part);
}

/**
 * How many people a set of parts holds: coming (attending), counted toward the event, invited to ANY of the parts —
 * each person once. The same rows the list counts (a +1 seat is its own row).
 */
export function invitedHeadcount(
  guests: readonly (InvitedToGuest & {
    rsvp_status: string;
    entry_source?: string | null;
    passed_away?: boolean | null;
    represented_by_guest_id?: string | null;
  })[],
  parts: readonly InvitedToBlock[],
): number {
  return guests.filter(
    (g) => countsTowardEvent(g) && g.rsvp_status === 'attending' && effectiveInvitedTo(g).some((p) => parts.includes(p)),
  ).length;
}
