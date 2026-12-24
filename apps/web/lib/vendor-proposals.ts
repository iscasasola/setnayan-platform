/**
 * Proposal merge-token resolver — Vendor Portal data-link program ③
 * (corpus 03_Strategy/Vendor_Portal_Event_Data_Link_2026-06-13.md § 3.3).
 *
 * Deterministic string substitution over data the vendor is ALREADY
 * authorized to read (the Brief + catering-metrics RPCs). Unresolvable
 * tokens render as an explicit placeholder — never silently blank, never
 * guessed (admit-unknown house rule). Zero LLM.
 */
import { QUOTE_CANCELLED_WORD } from './cancelled-quote';

export const PROPOSAL_TOKENS = [
  'couple_name',
  'event_date',
  'venue_name',
  'venue_address',
  'guest_count',
  'guest_count_expected',
  'guest_count_ceiling',
  'meal_breakdown',
  'table_count',
  'my_slot',
  'call_time',
  'package_name',
  'package_price',
  'business_name',
] as const;

export type ProposalTokenKey = (typeof PROPOSAL_TOKENS)[number];

export const TOKEN_HINTS: Record<ProposalTokenKey, string> = {
  couple_name: "The couple's display name",
  event_date: 'Event date (long form)',
  venue_name: 'Venue name',
  venue_address: 'Venue address',
  guest_count: 'Confirmed attending guests',
  guest_count_expected: 'Confirmed + maybes',
  guest_count_ceiling: 'If every pending guest shows',
  meal_breakdown: 'Meal mix, e.g. "61 beef · 44 chicken" (food suppliers)',
  table_count: 'Tables on the seat plan',
  my_slot: 'Your earliest key slot on the day-of timeline',
  call_time: 'Suggested setup/call time',
  package_name: 'The attached package name',
  package_price: 'The attached package price',
  business_name: 'Your business name',
};

export const UNRESOLVED = '⟨not yet shared by couple⟩';

/** Replace every {{token}} in the body; unknown or missing → explicit chip. */
export function resolveTokens(
  body: string,
  values: Partial<Record<ProposalTokenKey, string | null | undefined>>,
): string {
  return body.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_m, raw: string) => {
    const key = raw.toLowerCase() as ProposalTokenKey;
    const v = values[key];
    return v != null && String(v).trim().length > 0 ? String(v) : UNRESOLVED;
  });
}

/**
 * RE-EXPORTED from `lib/php.ts` (2026-09-20). This module and
 * `lib/journal-spotlights.ts` each defined their own `formatCentavos`, testing
 * "is it whole?" two different ways and both capping at
 * `maximumFractionDigits: 2` — the `₱837.5` spelling PR #5744's suite calls out.
 * One definition now; the name stays here for this module's importers.
 */
export { formatCentavosPhp as formatCentavos } from './php';

export type ProposalLineItem = {
  label: string;
  detail?: string | null;
  amount_centavos: number | null;
  /*
   * 🧭 HOW THE LINE WAS PRICED (owner 12 Nov, quote money PR-1 — no schema change, they ride in the `line_items` JSON):
   * the service card it came from, its basis and rate, so a revision re-opens a per-pax line AS per-pax (it used to
   * flatten to its stored amount), and the offer a line is — so a revised quote keeps it. All optional: every quote
   * written before them reads exactly as it did. Kept by `lineStructureOf` (lib/quote-line-structure.ts) on send.
   */
  card_id?: string | null;
  basis?: 'flat' | 'per_pax' | 'per_hour';
  /** per_pax: the rate per guest · per_hour: the base price. */
  rate_centavos?: number;
  incl_hours?: number;
  extra_hour_centavos?: number;
  /** `vendor_offers.public_id` — the offer's own named line, or a gift that came from it. */
  offer_id?: string | null;
  /**
   * 🧾 `vendor_offers.public_id` on the "Discount" line when that discount WAS a card's offer, filled in untouched
   * (OWN-01, 14 Nov): the offer's uses are counted from it, so a "first N couples" offer closes at N
   * (migration 20271346038449). Not an offer line — a revision keeps it as the Discount it is.
   */
  from_offer_id?: string | null;
};

export type ProposalStatus =
  | 'draft'
  | 'sent'
  | 'viewed'
  | 'accepted'
  | 'declined'
  | 'expired'
  | 'superseded';

/**
 * ⏳ A QUOTE'S STATUS, NOW — expiry wins everywhere (walkthrough 29 Nov, N9: the supplier's Quotes panel said "Sent"
 * while the chat said "Quotation expired"). The row only turns `expired` when somebody opens the chat (the
 * `expire_lapsed_quotes` RPC in `lib/chat-pin-facts.server.ts`), so every screen asks THIS instead of trusting the
 * stored word: a live quote (sent · viewed) past its `valid_until` (Manila day) is expired, unless it is a legacy row
 * whose date was never shown to the couple. Every other status is what it says.
 */
export type QuoteExpiryFacts = { status: string; valid_until: string | null; valid_until_legacy?: boolean | null };

export function isQuoteLapsed(q: QuoteExpiryFacts, todayPh: string): boolean {
  return (q.status === 'sent' || q.status === 'viewed') && !!q.valid_until && q.valid_until_legacy !== true && q.valid_until < todayPh;
}

export function quoteStatusNow<S extends string>(q: QuoteExpiryFacts & { status: S }, todayPh: string): S | 'expired' {
  return isQuoteLapsed(q, todayPh) ? 'expired' : q.status;
}

export const PROPOSAL_STATUS_LABEL: Record<ProposalStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  viewed: 'Viewed',
  accepted: 'Accepted',
  declined: 'Declined',
  expired: 'Expired',
  // #8: retired because the vendor sent a newer proposal for this event.
  superseded: 'Superseded',
};

/** The status word a screen prints: "Cancelled" when its booking was (lib/cancelled-quote.ts), else the label above. */
export function proposalStatusWord(status: ProposalStatus, cancelled: boolean): string {
  return cancelled ? QUOTE_CANCELLED_WORD : PROPOSAL_STATUS_LABEL[status];
}

/**
 * The line a PRINTED quote carries when it is not a live offer. The status badge sits in the bar that print hides, so
 * a declined, expired or superseded quote printed exactly like a live one (coordinator walk, 2026-10-23). A live quote
 * (sent · viewed) and an accepted one (its "Accepted on …" line prints) carry none.
 */
export function proposalPaperStatus(status: ProposalStatus, cancelled = false): string | null {
  if (cancelled) return `${QUOTE_CANCELLED_WORD} — this quote no longer stands`;
  switch (status) {
    case 'draft':
      return 'Draft — not sent yet';
    case 'declined':
    case 'expired':
    case 'superseded':
      return `${PROPOSAL_STATUS_LABEL[status]} — this quote no longer stands`;
    default:
      return null;
  }
}

export const PROPOSAL_STATUS_TONE: Record<ProposalStatus, string> = {
  draft: 'bg-ink/5 text-ink/60',
  sent: 'bg-warn-100 text-warn-900',
  viewed: 'bg-warn-100 text-warn-900',
  accepted: 'bg-success-100 text-success-900',
  declined: 'bg-danger-100 text-danger-800',
  expired: 'bg-ink/5 text-ink/50',
  superseded: 'bg-ink/5 text-ink/50',
};
