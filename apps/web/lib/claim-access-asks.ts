/**
 * claim-access-asks.ts — the shape of a supplier waiting to be let in, and the
 * one sentence the approval card says (owner 2026-10-20). Pure, so the client
 * card and the server read share it; the read is `claim-access-asks.server.ts`.
 */

import { formatCount } from '@/lib/format-number';

export type ClaimAccessAsk = {
  requestId: string;
  /** The hosts' own record of them (`event_vendors.vendor_id`). */
  recordId: string | null;
  /** The shop's name — or, before they have one, the name the couple gave them. */
  name: string;
  /** "Coordinator", "Photographer"… — the couple's own category for the record. */
  categoryLabel: string;
  /** The coordinator trade: Approve gives them the same access as the couple. */
  coordinator: boolean;
  createdAt: string;
};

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
