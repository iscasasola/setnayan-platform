/**
 * quote-from-service-card.ts — ONE SERVICE CARD (or several) BECOMES THE QUOTE
 * BEING WRITTEN: its lines, its crew and travel, its discount, its payment
 * schedule and terms. PURE — no database, no `server-only`, no clock of its own.
 *
 * ── THE DEFECT THIS CLOSES (owner, 2026-09-22) ─────────────────────────────
 * *"The quotation maker in the vendor chatbox … can load 1 or multiple service
 * cards combined."* It could not. The builder's only seed was
 * `loadPackageLinesForQuote` → `vendor_packages`, and production holds ZERO
 * packages and ZERO proposal templates (`select count(*) from vendor_packages`
 * → 0, 2026-09-22), so the "Start from a package" picker never rendered for a
 * real shop and every quote was typed from a blank line. The thing suppliers
 * DO author — the service card — carried everything a line needs and none of
 * it reached the quote.
 *
 * ── WHAT A CARD CARRIES, AND WHERE EACH PART LANDS ─────────────────────────
 *   · price by basis (fixed / per_pax / per_hour) ……… the card's priced line
 *   · price brackets by pax ……………………………………… the fixed line picks the bracket for the count
 *   · base_pax + added_pax_price_php / added_pax_block … an "Added guests" line above the base
 *   · inclusions ………………………………………………………… ₱0 "Complimentary" lines (the freebie move)
 *   · add-ons the supplier ticked ………………………………… priced lines
 *   · discounts (early booking judged on the EVENT DATE) … the Discount field, WITH ITS REASON
 *   · crew_meal_required / crew_meal_included / crew_size … the crew control's opening state
 *   · transport_included / transport_flat_fee_php ………… the transport control's opening state
 *   · payment schedule + the seq-0 reservation terms ……… the self-balancing schedule
 *   · last-minute surcharge inside its window ………………… a surcharge line, named
 *   · recommended lead time ……………………………………… a warning, never a block
 *
 * ⚖ OWNER, 2026-09-22, verbatim: *"apply the discount"* — the card's discount is
 * APPLIED to the quote (not merely suggested), labelled with its reason, and
 * the supplier may still edit it. `pickBestDiscount` decides WHICH one and
 * whether this couple qualifies (an early-booking rung only survives when the
 * event date is far enough out) — this file does not re-derive that rule.
 *
 * 🔑 NO MONEY IS COMPUTED HERE THAT IS NOT ALREADY COMPUTED SOMEWHERE ELSE.
 * Lines are handed to the builder in the SAME `QuoteSeedLine` shape the package
 * seed uses, so `resolvePackageLine` prices them; the schedule is handed over
 * as `InstallmentDraft`s so `resolveSchedule` balances it; the discount is
 * `pickBestDiscount`'s own `savingsPhp`; the added-guest surcharge is
 * `computeAddedPaxSurcharge`. A second resolver here would agree on the day it
 * was written and drift at the first pricing change.
 *
 * ⚠ THE CREW MEAL'S PER-HEAD PRICE IS NOT ON THE CARD. The card says whether a
 * crew meal is required and whether it is included; it does not price one. So
 * the price per head opens empty for the supplier to type, rather than a number this file would have had to invent (owner,
 * 2026-08-31: "don't guess").
 *
 * ⚠ DAILY CAPACITY IS NOT DECIDED HERE. Whether the card still has a booking
 * left on the date needs the bookings table; a pure module cannot know. The
 * caller reads it and the screen says so. Nothing here pretends to.
 */

import { knownEventDay, lastPossibleEventDay } from './event-date-words';
import { bracketsFor, flatPriceFor } from '@/lib/price-brackets';
import { computeAddedPaxSurcharge } from '@/lib/added-pax-surcharge';
import type { InstallmentDraft, AutoBalanceMeta } from '@/lib/proposal-payment-schedule';
import { cardCrewAndTravel, waysFollowTheCards, waysTheCardsAgreeOn, type QuoteWays } from '@/lib/package-line-pricing';
import { needsTheEventDay, pickBestDiscount, type BestDiscount } from '@/lib/vendor-service-public';
import type {
  VendorServiceDiscount,
  VendorServiceInclusion,
  VendorServicePriceBracket,
  VendorServiceRow,
} from '@/lib/vendor-services';

/* ── The seed shape the builder already consumes ─────────────────────────── */

/**
 * One seeded line for the Proposal Maker — the SAME shape the package seed
 * (`loadPackageLinesForQuote`) hands over, so the builder needs no second
 * import path. Peso-facing, like the editor's inputs.
 */
export type QuoteSeedLine = {
  label: string;
  basis: 'flat' | 'per_pax' | 'per_hour';
  free: boolean;
  flatPhp: number;
  ratePhp: number;
  minPax: number;
  basePhp: number;
  inclHours: number;
  extraPhp: number;
  /**
   * 🏷 The service card this line came from (owner 12 Nov: an offer comes off ITS card's lines only). Its price, its
   * surcharges, its inclusions and its ticked add-ons all carry it; a typed line has none.
   */
  cardId?: string | null;
};

/** The card's discount, as applied to the quote — with the reason the supplier reads. */
export type QuoteSeedDiscount = {
  /** Pesos off, `pickBestDiscount`'s own `savingsPhp`. */
  php: number;
  /** "Booked 6+ months ahead · −10%" / "₱2,000 off · bundle" — `BestDiscount.label`. */
  reason: string;
  type: BestDiscount['type'];
  /** 🏷 When the winner is one of the shop's Offer Maker offers — so the quote's "Apply an offer" never offers it twice. */
  offerId?: string | null;
};

export type QuoteSeedSchedule = {
  manual: InstallmentDraft[];
  autoBalance: AutoBalanceMeta | null;
  /** The seq-0 reservation terms, joined for the terms line. Null when none stated. */
  terms: string | null;
};

export type QuoteSeedWarning =
  /** The event is nearer than the card's `recommended_lead_time_months`; with no exact day, even the last day it can be. */
  | { kind: 'lead_time'; recommendedMonths: number; monthsAway: number; dayPicked: boolean }
  /** Inside the card's last-minute window: the surcharge line was added. */
  | { kind: 'last_minute'; pct: number; endMonths: number }
  /** 📅 The card has a last-minute charge, and the hosts have not picked the exact day: no line was added. */
  | { kind: 'last_minute_waits' }
  /** 📅 A better discount of the card depends on the event day, and the hosts have not picked the exact one. */
  | { kind: 'day_not_picked' }
  /** 👥 More than one of the card's brackets fits the guest count: the first in its list was taken, and the shop is told. */
  | { kind: 'two_prices'; cardId: string; pax: number; pricesPhp: number[] };

export type ServiceCardQuoteSeed = {
  lines: QuoteSeedLine[];
  /** What the picked cards say together of the crew meal and the transport (`waysTheCardsAgreeOn`). */
  ways: QuoteWays;
  /** The crew the first card to speak of it states — for a couple who feeds the crew themselves. */
  crewSize: number | null;
  discount: QuoteSeedDiscount | null;
  schedule: QuoteSeedSchedule | null;
  warnings: QuoteSeedWarning[];
  /** The cards' names joined — the auto-title the builder offers. */
  title: string;
};

/* ── Inputs ──────────────────────────────────────────────────────────────── */

/** The card columns this file reads. A subset of `VendorServiceRow`. */
export type ServiceCardForQuote = Pick<
  VendorServiceRow,
  | 'vendor_service_id'
  | 'pricing_basis'
  | 'starting_price_php'
  | 'per_pax_price_php'
  | 'min_pax'
  | 'hour_base_php'
  | 'min_hours'
  | 'extra_hour_php'
  | 'base_pax'
  | 'added_pax_price_php'
  | 'crew_size'
  | 'crew_meal_required'
  | 'crew_meal_included'
  | 'transport_included'
  | 'transport_flat_fee_php'
  | 'recommended_lead_time_months'
  | 'last_minute_end_months'
  | 'last_minute_surcharge_pct'
> & {
  /** `added_pax_block` is not on `VendorServiceRow`; 1 when absent. */
  added_pax_block?: number | null;
};

export type ServiceCardAddon = { id: number; label: string; from_price_php: number | null };

/** One row of `vendor_service_payment_schedules`, the columns the seed reads. */
export type ServiceCardScheduleRow = {
  seq: number;
  label: string;
  amount_kind: 'percent' | 'fixed';
  percent_bps: number | null;
  amount_centavos: number | null;
  due_anchor: 'on_lock' | 'before_event' | null;
  due_offset_days: number | null;
  cancellation_terms: string | null;
  downpayment_non_refundable: boolean;
  refund_window_days: number | null;
  no_show_forfeit: boolean;
};

export type CardForQuoteInput = {
  card: ServiceCardForQuote;
  /**
   * The name the line and the title carry — resolved by the CALLER through
   * `cardKindLabeller` (a card's kind may be the shop's own coverage word).
   * ⚠ Never `title ?? 'Untitled service'`: both live cards have a NULL title.
   */
  label: string;
  inclusions: readonly VendorServiceInclusion[];
  brackets: readonly VendorServicePriceBracket[];
  discounts: readonly VendorServiceDiscount[];
  addons: readonly ServiceCardAddon[];
  /** Add-on ids the supplier ticked. Untouched add-ons stay off the quote. */
  chosenAddonIds: readonly number[];
  schedule: readonly ServiceCardScheduleRow[];
};

export type QuoteFromCardsInput = {
  cards: readonly CardForQuoteInput[];
  /** The count the builder is pricing against (the live count by default). */
  pax: number;
  hours: number;
  /** `events.event_date` (YYYY-MM-DD) or null, with how much of it the hosts chose: a month is stored as its first day. */
  eventDate: string | null;
  eventDatePrecision: string | null;
  /** The render's one clock — injected, never `Date.now()` in here. */
  now: Date;
};

/* ── Helpers ─────────────────────────────────────────────────────────────── */

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Whole months between `now` and the event date; null when there is no date. */
export function monthsUntil(eventDate: string | null, now: Date): number | null {
  if (!eventDate) return null;
  const d = new Date(`${eventDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const ms = d.getTime() - now.getTime();
  return ms / (1000 * 60 * 60 * 24 * 30.4375);
}

/** The bracket that holds `pax`, or null. Brackets are inclusive on both ends; `max_pax` null = open. */
export function bracketFor(
  brackets: readonly VendorServicePriceBracket[],
  pax: number,
): VendorServicePriceBracket | null {
  return bracketsFor(brackets, pax)[0] ?? null;
}

function priceLine(card: ServiceCardForQuote, label: string, brackets: readonly VendorServicePriceBracket[], pax: number): QuoteSeedLine {
  const basis = card.pricing_basis === 'per_pax' || card.pricing_basis === 'per_hour' ? card.pricing_basis : 'flat';
  return {
    label,
    basis,
    free: false,
    flatPhp: basis === 'flat' ? num(flatPriceFor(card.starting_price_php, brackets, pax).php) : num(card.starting_price_php),
    ratePhp: num(card.per_pax_price_php),
    minPax: num(card.min_pax),
    basePhp: num(card.hour_base_php),
    inclHours: num(card.min_hours),
    extraPhp: num(card.extra_hour_php),
  };
}

/** The peso figure a discount is measured against — the same anchor the card advertises. */
export function discountAnchorPhp(card: ServiceCardForQuote, brackets: readonly VendorServicePriceBracket[], pax: number): number | null {
  if (card.pricing_basis === 'per_pax') {
    const rate = num(card.per_pax_price_php);
    return rate > 0 ? rate * Math.max(pax, num(card.min_pax)) : null;
  }
  if (card.pricing_basis === 'per_hour') {
    const base = num(card.hour_base_php);
    return base > 0 ? base : null;
  }
  const flat = num(flatPriceFor(card.starting_price_php, brackets, pax).php);
  return flat > 0 ? flat : null;
}

/** The seq-0 reservation policy as one readable line, or null when nothing is stated. */
export function termsLine(rows: readonly ServiceCardScheduleRow[]): string | null {
  const dp = rows.find((r) => r.seq === 0) ?? rows[0];
  if (!dp) return null;
  const parts: string[] = [];
  if (dp.cancellation_terms?.trim()) parts.push(dp.cancellation_terms.trim());
  if (dp.downpayment_non_refundable) parts.push(`${dp.label || 'First payment'} non-refundable`);
  if (dp.refund_window_days != null && dp.refund_window_days > 0) parts.push(`refund window ${dp.refund_window_days} days`);
  if (dp.no_show_forfeit) parts.push('no-show forfeits the first payment');
  return parts.length ? parts.join(' · ') : null;
}

/**
 * The card's schedule rows → the builder's drafts. Every stored row is a MANUAL
 * installment (the auto "Final balance" is the resolver's, never a stored row);
 * the auto balance is left to the builder's default so the schedule still pays
 * to ₱0 when the card's rows do not sum to 100 %.
 */
export function scheduleFromCard(rows: readonly ServiceCardScheduleRow[]): QuoteSeedSchedule | null {
  const sorted = [...rows].sort((a, b) => num(a.seq) - num(b.seq));
  const manual: InstallmentDraft[] = [];
  for (const r of sorted) {
    const due = r.due_anchor === 'before_event' ? 'before_event' : 'on_lock';
    const offsetDays = Math.max(0, Math.round(num(r.due_offset_days)));
    const label = (r.label ?? '').trim() || (r.seq === 0 ? 'First payment' : `Payment ${r.seq}`);
    if (r.amount_kind === 'percent' && r.percent_bps != null && num(r.percent_bps) > 0) {
      manual.push({ label, kind: 'percent', amountPhp: null, percent: num(r.percent_bps) / 100, due, offsetDays });
    } else if (r.amount_centavos != null && num(r.amount_centavos) > 0) {
      manual.push({ label, kind: 'fixed', amountPhp: Math.round(num(r.amount_centavos)) / 100, percent: null, due, offsetDays });
    }
  }
  if (manual.length === 0) return null;
  return { manual, autoBalance: null, terms: termsLine(rows) };
}

/* ── The seed ────────────────────────────────────────────────────────────── */

/**
 * Everything the loaded card(s) put on the quote. Several cards COMBINE: every
 * card contributes its priced line, its freebies and its ticked add-ons; the
 * crew / transport / discount / schedule come from the cards in order (the
 * first card that states a thing wins — one quote has one schedule).
 */
export function quoteFromServiceCards(input: QuoteFromCardsInput): ServiceCardQuoteSeed {
  const pax = Math.max(0, Math.round(num(input.pax)));
  const lines: QuoteSeedLine[] = [];
  const warnings: QuoteSeedWarning[] = [];
  const said: ReturnType<typeof cardCrewAndTravel>[] = [];
  let discount: QuoteSeedDiscount | null = null;
  let schedule: QuoteSeedSchedule | null = null;
  // 📅 TWO READINGS OF ONE DATE, both here (owner 2 Jan 2027, "Wait for the exact day"). What changes the PRICE, a discount
  // or the last-minute charge, asks the exact day. The lead-time warning asks the LAST day it can still be: it speaks only
  // when even that one is too near, never from a month's stand-in first day.
  const day = knownEventDay(input.eventDate, input.eventDatePrecision);
  const monthsAway = monthsUntil(day, input.now);
  const monthsAtMost = monthsUntil(lastPossibleEventDay(input.eventDate, input.eventDatePrecision), input.now);

  for (const c of input.cards) {
    const card = c.card;
    const label = c.label.trim() || 'Service';

    // 1 · the price, as the card sells it (bracket for the count when it has one)
    const base: QuoteSeedLine = { ...priceLine(card, label, c.brackets, pax), cardId: card.vendor_service_id };
    lines.push(base);
    const { fits } = base.basis === 'flat' ? flatPriceFor(null, c.brackets, pax) : { fits: [] };
    if (fits.length > 0) warnings.push({ kind: 'two_prices', cardId: card.vendor_service_id, pax, pricesPhp: fits });

    // 2 · guests above the base the price covers (the card's own added-pax rule)
    const surcharge = computeAddedPaxSurcharge({
      livePax: pax,
      quoteBasePax: card.base_pax ?? null,
      ratePhp: card.added_pax_price_php ?? null,
      block: card.added_pax_block ?? 1,
    });
    if (surcharge > 0 && card.base_pax != null) {
      lines.push({ ...base, label: `Added guests · ${pax - card.base_pax} over ${card.base_pax}`, basis: 'flat', flatPhp: surcharge });
    }

    // 3 · last-minute surcharge, only inside the card's own window, and only for a day the hosts picked
    const hasLastMinuteCharge = card.last_minute_end_months != null && num(card.last_minute_surcharge_pct) > 0;
    if (hasLastMinuteCharge && monthsAway == null && !warnings.some((w) => w.kind === 'last_minute_waits')) {
      warnings.push({ kind: 'last_minute_waits' });
    }
    if (hasLastMinuteCharge && monthsAway != null && monthsAway <= num(card.last_minute_end_months)) {
      const pct = num(card.last_minute_surcharge_pct);
      const anchor = discountAnchorPhp(card, c.brackets, pax) ?? 0;
      lines.push({ ...base, label: `${LAST_MINUTE_LINE}${pct}%`, basis: 'flat', flatPhp: Math.round((anchor * pct) / 100) });
      warnings.push({ kind: 'last_minute', pct, endMonths: num(card.last_minute_end_months) });
    }

    // 4 · what the card includes, as freebies
    for (const inc of [...c.inclusions].sort((a, b) => num(a.sort_order) - num(b.sort_order))) {
      lines.push({ ...base, label: inc.label, basis: 'flat', free: true, flatPhp: 0 });
    }

    // 5 · the add-ons the supplier ticked
    for (const a of c.addons) {
      if (!c.chosenAddonIds.includes(a.id)) continue;
      lines.push({ ...base, label: a.label, basis: 'flat', free: false, flatPhp: num(a.from_price_php) });
    }

    // 6 · crew and travel: the card's flags open the controls in the right state
    said.push(cardCrewAndTravel(card));

    // 7 · the discount this couple qualifies for, applied with its reason
    if (!discount) {
      const anchor = discountAnchorPhp(card, c.brackets, pax);
      // With no exact day, a rung or a season is ADVERTISED only: applying it would promise what the day may not earn.
      // The best of the others still applies, and the shop is told that one waits.
      const best = pickBestDiscount(day ? c.discounts : c.discounts.filter((d) => !needsTheEventDay(d)), anchor, { eventDate: day, now: input.now });
      if (best && best.savingsPhp > 0) {
        discount = { php: best.savingsPhp, reason: best.label, type: best.type, offerId: best.offerId ?? null };
      }
      const waiting = day ? null : pickBestDiscount(c.discounts.filter(needsTheEventDay), anchor, { now: input.now });
      if (waiting && waiting.savingsPhp > (best?.savingsPhp ?? 0) && !warnings.some((w) => w.kind === 'day_not_picked')) {
        warnings.push({ kind: 'day_not_picked' });
      }
    }

    // 8 · the card's payment schedule and reservation terms
    if (!schedule) schedule = scheduleFromCard(c.schedule);

    // 9 · lead time — a warning, never a block
    if (monthsAtMost != null && card.recommended_lead_time_months != null && monthsAtMost < num(card.recommended_lead_time_months)) {
      warnings.push({ kind: 'lead_time', recommendedMonths: num(card.recommended_lead_time_months), monthsAway: monthsAtMost, dayPicked: day != null });
    }
  }

  return {
    lines,
    ways: waysTheCardsAgreeOn(said),
    crewSize: said.find((w) => w.crew)?.crew?.size ?? null,
    discount,
    schedule,
    warnings,
    title: input.cards.map((c) => c.label.trim()).filter(Boolean).join(' + '),
  };
}

const LAST_MINUTE_LINE = 'Last-minute surcharge · ';
/** A kept quote that holds what a card filled in from the exact day: its last-minute line, or a
 * discount with its reason (a reason the shop typed counts too: the line only asks them to look). */
export function fromTheEventDay(draft: { lines: readonly { label: string }[]; discountPhp: number; discountReason: string | null }): boolean {
  return draft.lines.some((l) => l.label.startsWith(LAST_MINUTE_LINE)) || (draft.discountPhp > 0 && Boolean(draft.discountReason));
}

/* ── The builder's side: what a seed changes in the draft, and what it leaves ── */

/** The builder's editable pieces a card seed may touch. Peso-facing, like the inputs. */
export type QuoteDraftForSeed = {
  ways: QuoteWays;
  /** How the cards picked before this press opened the two lines: what still reads so was not set by hand. */
  opened: QuoteWays;
  discountPhp: number;
  /** The couple has booked a crew-meal service — the builder's `offset` case. */
  coupleProvidesCrewMeal: boolean;
};

export type QuoteDraftAfterSeed = {
  lines: QuoteSeedLine[];
  ways: QuoteWays;
  opened: QuoteWays;
  discountPhp: number;
  /** The reason beside the Discount field, and the detail on the couple's Discount line. Null = typed by hand. */
  discountReason: string | null;
  schedule: InstallmentDraft[] | null;
  terms: string | null;
  title: string;
};

/** How the two lines open: what the cards say, except that hosts who booked their own crew meal open "client
 *  provides" — with the crew a card states, and never a price per head: it comes off the total, so the shop types it. */
export function openingWays(said: QuoteWays, coupleProvidesCrewMeal: boolean, crewSize: number | null = null): QuoteWays {
  return coupleProvidesCrewMeal ? { ...said, crew: { mode: 'offset', size: crewSize ?? 0, perHeadPhp: 0 } } : said;
}

/**
 * APPLY A CARD SEED TO THE DRAFT — the one place that decides what the card
 * overrides and what the supplier keeps. Pure, so the builder cannot get it
 * wrong in JSX and a test can execute every branch.
 *
 *   · lines           — REPLACED by the seed (the same contract the package seed has had since
 *                       2026-07-13: "seeds the line items — you can still edit each one")
 *   · ways            — crew meal and transport follow the picked cards (`waysFollowTheCards`) until the supplier sets
 *                       one by hand; then that one stays. Cards that disagree or say nothing leave it unsaid.
 *                       ⚖ A couple who booked a crew-meal service keeps `offset`, whatever the
 *                       card says: their booking is the newer fact.
 *   · discount        — the card's, WITH its reason (owner 2026-09-22: "apply the discount");
 *                       a card with no applicable discount leaves the field as it was and the
 *                       reason empty — a hand-typed figure is never silently zeroed.
 *   · schedule/terms  — the card's rows when it has any; else the draft keeps its own.
 */
export function applyCardSeedToDraft(seed: ServiceCardQuoteSeed, draft: QuoteDraftForSeed): QuoteDraftAfterSeed {
  const opened = openingWays(seed.ways, draft.coupleProvidesCrewMeal, seed.crewSize);
  return {
    lines: seed.lines,
    ways: waysFollowTheCards(draft.ways, draft.opened, opened),
    opened,
    discountPhp: seed.discount ? seed.discount.php : draft.discountPhp,
    discountReason: seed.discount ? seed.discount.reason : null,
    schedule: seed.schedule ? seed.schedule.manual : null,
    terms: seed.schedule?.terms ?? null,
    title: seed.title,
  };
}
