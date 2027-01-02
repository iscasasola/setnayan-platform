/**
 * claim-access-asks.ts — the shape of a supplier waiting to be let in, and the
 * one sentence the approval card says (owner 2026-10-20). Pure, so the client
 * card and the server read share it; the read is `claim-access-asks.server.ts`.
 */

import { formatCount } from '@/lib/format-number';

export type ClaimAccessAsk = {
  requestId: string;
  /** The shop's name — or, before they have one, the name the couple gave them. */
  name: string;
  /** "Coordinator", "Photographer"… — the couple's own category for the record. */
  categoryLabel: string;
  /** The coordinator trade: Approve gives them the same access as the couple. */
  coordinator: boolean;
  createdAt: string;
};

/** Where one supplier who joined through the link stands with the hosts: waiting for their yes, or answered no. */
export type ClaimStanding = 'waiting' | 'not_let_in';

/**
 * 🚪 Said by the asks themselves, never guessed from the link: a link stays "joined" for good, after a no as well. Keyed
 * by the hosts' record. A waiting ask outranks an earlier no; a yes, a withdrawn ask and anything unread say nothing.
 */
export function claimStandingsOf(
  rows: ReadonlyArray<{ event_vendor_id: string | null; status: string; decisions: unknown }>,
): ReadonlyMap<string, ClaimStanding> {
  const out = new Map<string, ClaimStanding>();
  for (const r of rows) {
    if (!r.event_vendor_id) continue;
    if (r.status === 'pending') out.set(r.event_vendor_id, 'waiting');
    else if (r.status === 'answered' && (r.decisions as { access?: unknown } | null)?.access === 'declined' && !out.has(r.event_vendor_id)) {
      out.set(r.event_vendor_id, 'not_let_in');
    }
  }
  return out;
}

/** What Approve does: it books them (owner, 13 Dec 2026) and opens the event — a coordinator gets the hosts' own access. */
export function claimAskLine(ask: Pick<ClaimAccessAsk, 'coordinator'>): string {
  return ask.coordinator
    ? 'Approve books them and gives them the same access as you.'
    : 'Approve books them: they see what a booked supplier sees.';
}

/** The short line under "<shop> joined from your link", wherever the answer is one press away. */
export const CLAIM_ASK_SHORT_LINE = 'Approve books them and lets them in';

/** The doorway's one line for N waiting asks. */
export function claimAsksDoorwayTitle(asks: ReadonlyArray<Pick<ClaimAccessAsk, 'name'>>): string | null {
  if (asks.length === 0) return null;
  if (asks.length === 1) return `${asks[0]!.name} joined from your link`;
  return `${formatCount(asks.length)} suppliers joined from your link`;
}
