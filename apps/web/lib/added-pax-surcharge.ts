/**
 * added-pax-surcharge.ts — the ONE rule for guests above the count a price was
 * quoted against. PURE (only `formatCount`, itself pure).
 *
 * ── WHY IT LEFT `lib/pax.ts` (2026-09-22) ──────────────────────────────────
 * `lib/pax.ts` imports the admin Supabase client, so nothing that must stay
 * pure — and nothing a plain `node:test` file can load — could import the rule
 * from there. `lib/quote-from-service-card.ts` needed it to price the "Added
 * guests" line off a service card's own `base_pax` / `added_pax_price_php` /
 * `added_pax_block`. The alternative was a second copy of a money rule, which
 * agrees on the day it is written and drifts at the first change. Moved
 * verbatim; `lib/pax.ts` re-exports it under the same name, so every existing
 * importer is unchanged.
 */
import { formatCount } from './format-number';

/**
 * The vendor surcharge (PHP) for the live pax above the count their base price
 * was quoted against: ceil((livePax - quoteBase) / block) * ratePhp.
 * Returns 0 when no rate, no base, or pax is at/below the base — i.e. the owner
 * fallback "no rate → no extra charge". Pure; mirrors the customer floor+block
 * model (computePaxPriceCentavos).
 */
export function computeAddedPaxSurcharge(params: {
  livePax: number | null;
  quoteBasePax: number | null;
  ratePhp: number | null;
  block?: number | null;
}): number {
  const { livePax, quoteBasePax, ratePhp } = params;
  const block = params.block && params.block > 0 ? params.block : 1;
  if (!ratePhp || ratePhp <= 0) return 0;
  if (livePax == null || quoteBasePax == null) return 0;
  const extra = livePax - quoteBasePax;
  if (extra <= 0) return 0;
  return Math.ceil(extra / block) * ratePhp;
}

/** The couple alone: a list may hold fewer names today than on the day they asked. */
const THE_COUPLE = 2;

/** A count somebody gave, or null. One no larger than the hosts' own names came from those names, wherever it is kept. */
export function countSomebodyGave(count: number | null | undefined, hostNames: number): number | null {
  return count != null && count > Math.max(THE_COUPLE, hostNames) ? count : null;
}

/**
 * The guests the agreed price covers: the count on the booking, else the count they asked with, and never fewer than the
 * service card says its price covers. null = nobody agreed on a number, so nothing can be charged for "added" guests.
 */
export function agreedGuestBase(i: { onBooking: number | null; asked: number | null; cardCovers: number | null; hostNames: number }): number | null {
  const given = countSomebodyGave(i.onBooking, i.hostNames) ?? countSomebodyGave(i.asked, i.hostNames);
  if (given === null) return i.cardCovers;
  return Math.max(given, i.cardCovers ?? 0);
}

/** The couple's yes or no to a guest-count change, and the count it was for. */
export type GuestCountAnswer = { guests: number; said: 'yes' | 'no'; at: string | null };

/**
 * Was TODAY'S count answered already? Only the LATEST answer for the booking counts: a count that comes back after
 * another answer is a new question (52 yes → 45 yes → 52 owes the difference again; 52 no → 60 yes → 52 is a drop).
 * A held price is an answer too. Its time is in the audit, which may miss a row: then a hold still silences a rise, and
 * a drop only while the couple agreed to nothing, so a price that became too high is never kept quiet.
 */
export function countIsAnswered(i: { livePax: number; delta: number; held: { guests: number; at: string | null } | null; answers: readonly GuestCountAnswer[] }): boolean {
  const time = (at: string | null) => (at ? Date.parse(at) : 0) || 0;
  const last = [...i.answers].sort((a, b) => time(b.at) - time(a.at))[0];
  const lastIsNow = last?.guests === i.livePax;
  if (i.held?.guests !== i.livePax) {
    // A hold for another count that came later is the latest answer, so an older yes or no no longer speaks.
    return lastIsNow && !(i.held && time(i.held.at) > time(last!.at));
  }
  if (!last || lastIsNow) return true;
  if (time(i.held.at) > 0) return time(i.held.at) > time(last.at);
  return i.delta > 0 || !i.answers.some((a) => a.said === 'yes');
}

/** What a change in the count is, for the shop: ask the couple · it was asked and waits · a changed quote says it better. */
export type PaxChangeState = 'ask' | 'waiting' | 'no_number' | 'not_booked';

/** The sentence the couple reads and agrees to. */
export function guestCountChangeWords(p: { livePax: number; quoteBasePax: number; ratePhp: number; block: number; delta: number; agreedBefore: number }, peso: (n: number) => string): { title: string; description: string } {
  const per = p.block > 1 ? `each ${formatCount(p.block)} added guests` : 'each added guest';
  // Said so the sum can be followed: a drop gives back part of what was agreed for the added guests.
  const before = p.agreedBefore === 0 ? '' : ` ${peso(p.agreedBefore)} was agreed for added guests before.`;
  return {
    title: `Guest count: ${formatCount(p.livePax)} guests now`,
    description: `${formatCount(p.livePax)} guests now. The price covers ${formatCount(p.quoteBasePax)} guests, and ${peso(p.ratePhp)} for ${per} above that.${before} The difference: ${p.delta > 0 ? '+' : '−'}${peso(Math.abs(p.delta))}.`,
  };
}
