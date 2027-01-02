'use client';

import { QUOTE_PAY_DETAILS_LATER } from '@/lib/vendor-payment-methods';
import {
  previewGiftForTotal,
  giftQuoteCopy,
  type GiftQuoteBasis,
} from '@/lib/setnayan-gift';
import {
  bookingFeeForecast,
  type BookingFeeStanding,
} from '@/lib/booking-fee-disclosure';
import { BookingFeeNotice } from '@/app/_components/booking-fee-notice';
import {
  papicTopUpForQuote,
  standingForQuoteSwitch,
  defaultQuoteSwitch,
  openingGiftSwitch,
  quoteGiftSwitchCopy,
  type PapicQuoteStanding,
} from '@/lib/papic-on-a-quote';

import { useEffect, useId, useMemo, useRef, useState, useTransition } from 'react';
import { QuotePinnedBar } from '@/app/_components/quote-pinned-bar';
import { ValidUntilPicker } from '@/app/_components/valid-until-picker';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { QuoteCardLines } from '@/app/_components/quote-card-lines';
import { quoteCardState } from '@/lib/quote-card-state';
import { SubmitButton } from '@/app/_components/submit-button';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { deleteWithUndo } from '@/app/_components/undo/delete-with-undo';
import { UndoToastHost } from '@/app/dashboard/[eventId]/guests/_components/undo-toast';
import {
  resolvePackageLine,
  crewChargeCentavos,
  crewCreditCentavos,
  transportChargeCentavos,
  wayLacksItsNumber,
  waysFollowTheCards,
  waysTheCardsAgreeOn,
  type PackageLinePricingRow,
  type QuoteWays,
} from '@/lib/package-line-pricing';
import { formatCentavos, PROPOSAL_STATUS_LABEL, type ProposalLineItem } from '@/lib/vendor-proposals';
import {
  DEFAULT_QUOTE_PLAN,
  resolveSchedule,
  type InstallmentDraft,
  type InstallmentDue,
  type AutoBalanceMeta,
} from '@/lib/proposal-payment-schedule';
import { passedPlanDaysLine } from '@/lib/accepted-quote-terms';
import {
  sendCustomProposalFromChat,
  loadPackageLinesForQuote,
  loadServiceCardLinesForQuote,
  loadCatalogueExtrasForQuote,
  loadSavedQuote,
  saveQuoteAsTemplate,
  type QuoteCatalogueExtra,
  type QuoteSeedLine,
} from '@/app/vendor-dashboard/messages/[threadId]/proposal-actions';
import {
  SAVED_QUOTE_VERSION,
  validDaysOf,
  validUntilFor,
  type SavedQuoteDraft,
} from '@/lib/saved-quote';
import { twoPricesLine } from '@/lib/price-brackets';
import { applyCardSeedToDraft, fromTheEventDay, openingWays, type QuoteSeedWarning } from '@/lib/quote-from-service-card';
import type { QuoteEventBrief } from '@/lib/quote-event-brief';
import { wayLineItems } from '@/lib/quote-receipt';
import type { QuoteRevisionSeed } from '@/lib/quote-revision-seed';
import { formatCount } from '@/lib/format-number';
import { QuoteShopGifts, type QuoteShopGiftsBuy } from '@/app/_components/quote-shop-gifts';
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, Package, Plus, Tag } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import { useOneOpen } from '@/lib/one-open';
import { LockedFeature } from '@/app/_components/lock/locked-feature';
import { appliedOfferNow, offerLineItem, offersForQuote, offersWaitingForTheDay, partsWords, reachWords, type QuoteOfferFit } from '@/lib/quote-offer-door';
import {
  FIRST_OPEN,
  billedPax,
  lineIsOpen,
  needsGuestCount,
  openingPax,
  presetClash,
  quoteMoney,
  seedMinPax,
  sendGate,
  startFromOptions,
  tapLine,
  toggleAll,
  type LineFold,
} from '@/lib/quote-money';
import { firstPaymentOf, giftName, type OfferGift } from '@/lib/offers';
import { cardMakerFromQuote, quoteDraftKey, quoteSentKey, sendStillOpen, QUOTE_CARD_PARAM, QUOTE_SENT_NOTICES } from '@/lib/quote-card-return';
import { parseSavedQuoteDraft } from '@/lib/saved-quote';
import type { QuoteBundleSeed } from '@/lib/quote-from-bundle';
import type { QuoteDoors } from '@/lib/quote-doors';
import type { ShopGiftQuoteBasis } from '@/lib/shop-gifts';
import { NotThroughForm, NotThroughInBar } from '@/app/vendor-dashboard/_components/not-through-form';

/**
 * Vendor Proposal Maker — the in-thread quote editor.
 *
 * Translates prototypes/vendor_proposal_maker_2026-07-10.html into React:
 * per-line pricing bases (Flat / Per pax / Per hour) resolved against the
 * event's pax + coverage hours, freebies (₱0 → "Complimentary"), 6-dot
 * drag-reorder, crew meal (Included / Charge / Offset-credit) + transportation,
 * a discount, and a live total. On send it composes a flat ProposalLineItem[]
 * (centavos) + persists a real vendor_proposals row + posts the in-thread card
 * (sendCustomProposalCore).
 *
 * The line-item / crew / transport money flows through the pure resolver in
 * lib/package-line-pricing.ts; the self-balancing PAYMENT SCHEDULE (§ 8) flows
 * through lib/proposal-payment-schedule.ts — the same pure resolver the server
 * re-runs on send. This component only converts peso-facing inputs to centavos
 * and formats the results.
 *
 * The self-balancing schedule (§ 8) + payment-methods pick (§ 9) — deferred by
 * the first editor PR — ship here: seq-0 = the downpayment/lock, an auto "Final
 * balance" row always pays the plan to ₱0 against the quote total, the crew-meal
 * credit comes off the final first (downpayment protected), and the vendor picks
 * which published payment rails the couple sees. Both persist on the proposal.
 */

type Basis = 'flat' | 'per_pax' | 'per_hour';

type Line = {
  key: string;
  label: string;
  basis: Basis;
  free: boolean;
  flatPhp: number;
  ratePhp: number;
  minPax: number;
  basePhp: number;
  inclHours: number;
  extraPhp: number;
  /**
   * TAPPED OUT ("What's in it · tap to drop", prototype `SCREENS.quote`). A dropped line stays on screen, struck
   * through, with a way back — it is left out of the total and of what is sent, never deleted under the supplier.
   */
  dropped?: boolean;
  /** 🏷 The service card the line came from — an offer comes off its own cards' lines only (owner 12 Nov). */
  cardId?: string | null;
};

/** `mode: null` = nobody has said: the row reads "Choose" and the sent quote says nothing of it. */
type Crew = QuoteWays['crew'];
type Transport = QuoteWays['transport'];

/** A vendor's published payment method, as the picker (§ 9) shows it. */
export type ProposalPaymentMethodOption = {
  id: string;
  label: string;
  methodType: 'bank' | 'qr' | 'link';
  provider: string | null;
  /** Approved + shown → publishable by default; else the vendor can still pick it but it's flagged. */
  publishable: boolean;
};

/**
 * ONE OF THE SHOP'S SERVICE CARDS, as the "Your cards" picker offers it
 * (owner 2026-09-22: *"load 1 or multiple service cards combined"*). The
 * label is the card's title or its kind in the shop's own words — resolved
 * on the server through `cardKindLabeller`, never the raw key.
 */
export type QuoteCardOption = {
  id: string;
  label: string;
  /** "from ₱X" as the card advertises it, or null when unpriced. */
  fromPhp: number | null;
  /** Priced extras on the card; ticking one adds it as a line. */
  addons: { id: number; label: string; fromPhp: number | null }[];
  /** "Comes with" — the kinds this card bundles, as the wizard's links name them. */
  comesWith: string[];
  /** The "comes with" read was refused: the card says so, never an empty bundle (A6-07). */
  comesWithUnread?: boolean;
  /** The card's Setnayan-gift switch — shown, not yet a control on the quote (slice G). */
  giftOn: boolean;
};

/** Said under a picked card when its "comes with" read was refused (A6-07). */
export const COMES_WITH_UNREAD_WORDS = 'We couldn’t read what this card comes with. Try again in a moment.';

/** One manual installment row in the editor (peso/percent-facing). */
type SchedRow = InstallmentDraft & { key: string };

/* ── Pure helpers (peso-facing UI ⇄ centavos resolver) ───────────────────── */

/** Peso → whole centavos. */
const toCentavos = (php: number): number => Math.round((Number(php) || 0) * 100);

/**
 * Centavos → pesos for an INSTALLMENT FIELD, keeping the centavos.
 *
 * ⛔ NOT `Math.round(centavos / 100)`. Both places this is used materialise a
 * resolved centavos figure into a `fixed` installment the couple is later asked
 * to pay, and the value is sent, re-resolved and stored — so rounding here is
 * not a display choice, it is a different amount of money. One named helper
 * rather than the expression twice: a guard can execute a helper, and the app
 * has already shipped a fix to one of two identical inline spellings while the
 * other kept the defect.
 */
const centavosToPesos = (centavos: number): number => Math.round(centavos) / 100;

/** ＋ The cards picker's last row — opens the shipped Card Maker (never a card id: ids are uuids). */
const NEW_CARD_KEY = '__new_card__';

let keySeq = 0;
const nextKey = () => `ln_${Date.now().toString(36)}_${keySeq++}`;

function newLine(free: boolean): Line {
  return {
    key: nextKey(),
    label: free ? 'Freebie' : 'New feature',
    basis: 'flat',
    free,
    flatPhp: free ? 0 : 5000,
    ratePhp: 200,
    // 👥 No per-line minimum any more — the quote has ONE "Bill at least" (owner 12 Nov).
    minPax: 0,
    basePhp: 20000,
    inclHours: 6,
    extraPhp: 2500,
  };
}

/** Map a Line to the resolver's centavos-denominated row shape. */
function lineToRow(l: Line): PackageLinePricingRow {
  return {
    pricing_basis: l.basis === 'flat' ? 'fixed' : l.basis,
    replacement_value_centavos: toCentavos(l.flatPhp),
    per_pax_price_centavos: toCentavos(l.ratePhp),
    // The quote's ONE minimum is already in the billed pax the line is resolved at (`billedPax`).
    min_pax: null,
    hour_base_centavos: toCentavos(l.basePhp),
    min_hours: l.inclHours > 0 ? Math.round(l.inclHours) : null,
    extra_hour_centavos: toCentavos(l.extraPhp),
  };
}

function resolveLineCentavos(l: Line, pax: number, hours: number): number {
  if (l.free || l.dropped) return 0;
  return resolvePackageLine(lineToRow(l), { pax, hours });
}

/** The small "₱X × N pax" / "₱X + Nh extra" caption under a line (prototype capText). */
function basisDetail(l: Line, pax: number, hours: number): string | null {
  if (l.free) return 'Complimentary';
  if (l.basis === 'per_pax') {
    return `${formatCentavos(toCentavos(l.ratePhp))} × ${formatCount(pax)} pax`;
  }
  if (l.basis === 'per_hour') {
    const extra = Math.max(0, hours - (l.inclHours || 0));
    return `${formatCentavos(toCentavos(l.basePhp))} + ${extra}h extra`;
  }
  return null;
}

/* ── One section of the ONE screen (simpler supplier dashboard step 4, 2026-10-14) ───────────────────────────── */

/**
 * A SECTION OF THE QUOTE — an eyebrow and its rows. The quote was a five-step walk (2026-09-22); the approved simpler
 * dashboard draws it as ONE screen (prototype `SCREENS.quote`: Start from · What's in it · From your catalogue · The
 * money · As they see it · Send). Every control the steps held is still here, in the same order, all on view.
 */
function QuoteSection({
  id,
  title,
  hint,
  info,
  action,
  pin = false,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  /** ⓘ The section's help, behind the ONE info dot (`InfoTip`) — the captions moved off the screen (design 12 Nov). */
  info?: string;
  /** One control at the heading's end (the lines' open-all / fold-all icon). */
  action?: React.ReactNode;
  /** The heading pins while its section scrolls (the "Pick service cards" heading, owner 12 Nov). */
  pin?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section data-quote-section={id} aria-label={title} className="pb-2">
      <div
        className={`flex min-h-9 items-center justify-between gap-3 px-4 pt-3 text-[13px] font-semibold text-ink/70${pin ? ' sticky top-0 z-[2] bg-cream pb-1' : ''}`}
        data-quote-section-head={pin ? 'pinned' : ''}
      >
        {info ? (
          <InfoTip label={title} align="start">
            <span className="block max-w-[16rem] text-xs normal-case tracking-normal text-ink/75">{info}</span>
          </InfoTip>
        ) : (
          <span>{title}</span>
        )}
        <span className="flex items-center gap-2">
          {hint ? <span className="text-[12px] font-normal text-ink/55">{hint}</span> : null}
          {action}
        </span>
      </div>
      {children}
    </section>
  );
}

/** The ways to be paid the approved design offers (12 Nov), plus "Custom" — whatever the supplier builds by hand. */
type PlanPreset = 'p20' | 'p30' | 'half' | 'full';
/**
 * The design's plans — each label composed from the plan's own numbers, never typed beside them. A plan is a first
 * payment on booking, an optional second payment a month out, and the auto Final balance (which always pays the rest).
 */
const PLAN_PRESETS: ReadonlyArray<{
  key: PlanPreset;
  label: string;
  percent: number;
  second: { percent: number; days: number } | null;
  finalDays: number;
}> = (
  [
    ['p20', 20, { percent: 40, days: 30 }, 14],
    ['p30', 30, { percent: 35, days: 30 }, 14],
    ['half', 50, null, 7],
    ['full', 100, null, 7],
  ] as const
).map(([key, percent, second, finalDays]) => ({
  key,
  percent,
  second,
  finalDays,
  label:
    percent === 100
      ? 'Full when they book'
      : second
        ? `${percent}% to book · ${second.percent}% · ${100 - percent - second.percent}%`
        : percent === 50
          ? `Half to book · half ${finalDays} days before`
          : `${percent}% to book · rest ${finalDays} days before`,
}));
/** The menu's last row — the rows below are the supplier's own (the Final balance stays auto). */
const PLAN_CUSTOM = 'custom';

/* ── Component ───────────────────────────────────────────────────────────── */

let schedSeq = 0;
const nextSchedKey = () => `sch_${Date.now().toString(36)}_${schedSeq++}`;

/** Ordinal labels for auto-generated installment names (matches the prototype). */
const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];
const ordinalLabel = (i: number) => `${ORDINALS[i] ?? `Payment ${i + 1}`} payment`;

const METHOD_TYPE_LABEL: Record<'bank' | 'qr' | 'link', string> = {
  bank: 'Bank / e-wallet',
  qr: 'QR code',
  link: 'Payment link',
};

const DUE_OPTIONS: ReadonlyArray<[InstallmentDue, string]> = [
  ['on_lock', 'On booking'],
  ['before_event', 'Before event'],
  ['on_event', 'Event day'],
];

export function ProposalMaker({
  threadId,
  requestedPax,
  livePax = null,
  paxKnown = true,
  requestedHours = 8,
  coupleName,
  packages = [],
  cards = [],
  brief = null,
  coupleCrewProvider = null,
  paymentMethods = [],
  viewerPromo = null,
  giftBasis = null,
  feeStanding = null,
  papicStanding = null,
  revision = null,
  savedQuotes = [],
  askedCardId = null,
  todayIso = '',
  eventDate = null,
  labSeed = null,
  shopGifts = null,
  shopGiftsBuy = null,
  labGiftCodes,
  doors = null,
}: {
  /**
   * 🏷🧺 THE QUOTE'S OFFER AND BUNDLE DOORS (owner 11 Nov 2026, "Should the quote get the Offer Maker line and 'Make a
   * new card'?" — *"YES. they can load a bundle also and edit from it."*): the shop's offers and its Bundle Maker
   * bundles, each behind its shared lock — read once on the server (`readQuoteDoors`). Null → neither door is drawn.
   */
  doors?: QuoteDoors | null;
  /** DEV LAB ONLY: gifts already on the quote, so the lab draws the filled block. The thread page never passes it. */
  labGiftCodes?: string[];
  /**
   * 🎁 THE SHOP'S OWN GIFTS (owner 2026-11-04): its gift stock, the live packs and the fee schedule, resolved once on
   * the server (`fetchShopGiftQuoteBasis`). Null → nothing on sale, and the block is not drawn.
   */
  shopGifts?: ShopGiftQuoteBasis | null;
  /** Buying gifts from inside the quote; null where the shop cannot buy here. */
  shopGiftsBuy?: QuoteShopGiftsBuy | null;
  /**
   * DEV LAB ONLY (`/dev/supplier-chat-lab`, no session, no database): what the first open would have read — the lines
   * a card seeds and the catalogue's extras — handed in, so the lab draws a filled quote without a server call. The
   * thread page never passes it (`the-quote-is-one-screen.test.ts`).
   */
  labSeed?: { lines: QuoteSeedLine[]; extras: QuoteCatalogueExtra[]; bundles?: Record<string, QuoteBundleSeed> } | null;
  threadId: string;
  /**
   * The shop's saved quotes (`vendor_proposal_templates`) — "Start from · a saved quote". Empty → the option is not
   * offered at all (owner 2026-10-14: hidden when the supplier has none).
   */
  savedQuotes?: { id: string; name: string }[];
  /** The card this couple asked about (the thread's first interest), when it is one of the shop's active cards. */
  askedCardId?: string | null;
  /** PH civil today (`YYYY-MM-DD`) — "Good for N days" is counted from it. */
  todayIso?: string;
  /** The event day (yyyy-mm-dd) — a Valid until past it is not offered (📅 2026-11-09). */
  eventDate?: string | null;
  /**
   * S5 · "Update this quote": the LIVE quote this builder opens pre-filled
   * from (`seedQuoteRevision`). Present → the builder opens already expanded,
   * its lines, discount, title, note, expiry and payment methods seeded, and a
   * banner says sending REPLACES that quote and the couple must accept again.
   * Null → an empty builder behind the "Build a quote" button, unchanged.
   */
  revision?: QuoteRevisionSeed | null;
  /**
   * The Setnayan gift's basis for THIS thread, or null when this quote will
   * carry no gift (fee off, the card said no, not a Setnayan-sourced client, or
   * one of the supplier's first five free bookings). Resolved once on the
   * server by `giftQuoteBasis`; the browser re-prices it as the total changes.
   *
   * ⛔ NULL MEANS SAY NOTHING — never "0 photos". A count promised on a booking
   * that will not be billed for it is the silent broken promise the owner
   * warned about (DECISION_LOG 2026-09-09).
   */
  giftBasis?: GiftQuoteBasis | null;
  /**
   * WHERE THIS SHOP STANDS ON THE BOOKING FEE for this thread's couple —
   * resolved once on the server by `resolveBookingFeeStanding`, then re-priced
   * in the browser as the total changes.
   *
   * 🔴 OWNER, 2026-09-20: "as a vendor i do not know i have to pay." A supplier
   * deciding what to charge could see the Setnayan GIFT this quote buys their
   * couple and not the FEE that pays for it. Both now sit under the total.
   *
   * ⚠ Unlike `giftBasis`, null is NOT the only silent case and silence is NOT
   * the default: a free-5 booking says it is free, an imported client says it
   * carries no fee, and a failed read says we could not check. Only `silent`
   * (the fee system dark) renders nothing.
   */
  feeStanding?: BookingFeeStanding | null;
  /**
   * HOW MUCH EXCLUSIVE PAPIC THIS BOOKING CAN CARRY — the other half of the
   * owner's 2026-09-20 ruling: *"the maximum additional papic service they can
   * also purchase on top to offer that exclusive deal."*
   *
   * Resolved once on the server by `resolvePapicQuoteStanding`, then re-priced
   * in the browser as the total changes, through the SAME
   * `previewGiftForTotal` the gift block below uses.
   *
   * 🔑 `giftBasis` IS DERIVED FROM THIS ONE READ (`giftBasisFrom`), so the two
   * lines under the total can never be answered against different moments.
   */
  papicStanding?: PapicQuoteStanding | null;
  /**
   * `chat_threads.pax_at_inquiry` — what the couple ASKED with, and what any
   * earlier quote was written against.
   *
   * ⚠ NO LONGER THE SEED. It is the historical figure the header names beside
   * the live one, and the fallback when no live count exists.
   */
  requestedPax: number | null;
  /**
   * What the couple is planning for NOW — and, since 2026-09-09, WHAT THE
   * BUILDER OPENS AT (owner decision; binding prototype
   * `chat_interface_v4_2026-09-09.html` shows the field pre-filled at the live
   * count).
   *
   * 🔑 THIS MOVES MONEY, WHICH IS WHY BOTH NUMBERS STAY ON SCREEN. A quote
   * opened at 170 when the couple asked with 150 is a different price, so the
   * header names the seed AND the inquiry count in every state. Dropping
   * either one is how a supplier quotes against a number nobody agreed to.
   */
  livePax?: number | null;
  /**
   * 👥 The couple gave a count at all (owner screenshot 17 Nov, "Debut 18": "On their list 100" while their event has
   * no estimate, no final count and no guests — the 100 is the page's stand-in seed). False → the row says
   * "No count yet", the same words Details' Agreed now says; the seed still prices the draft (unchanged).
   */
  paxKnown?: boolean;
  requestedHours?: number;
  coupleName?: string | null;
  packages?: { id: string; name: string }[];
  /**
   * THE SHOP'S SERVICE CARDS — the seed every real shop can use. Measured
   * 2026-09-22: production holds 0 packages and 0 templates, so the picker
   * above never rendered for anyone; the two live cards were unreachable.
   * Picking one or several REPLACES the lines with what the cards say and
   * sets crew / travel / discount / schedule from them (`applyCardSeedToDraft`
   * decides exactly what a card overrides and what the supplier keeps).
   */
  cards?: QuoteCardOption[];
  /**
   * STEP 1 · KNOW THE EVENT — what Setnayan can tell the supplier while they
   * price (owner 2026-09-22: "the vendor must see the basic information we can
   * provide to them"). Built on the server by `briefForQuote` from the SAME
   * rows the customer rail shows, plus the stage-1 facts (area, asked-for,
   * budget band, style, locked categories) and — only under an enforced fee —
   * the names of what is withheld. Null → the step shows guests & hours only.
   */
  brief?: QuoteEventBrief | null;
  /** When the couple has booked a crew-meal marketplace service, the provider name (enables the offset banner). */
  coupleCrewProvider?: string | null;
  /** The vendor's published payment methods (§ 9) — the couple sees the picked subset. */
  paymentMethods?: ProposalPaymentMethodOption[];
  /**
   * Creator Economy PR-C — this thread came through a storyteller's chapter and
   * the vendor promised the audience rate below (accepted collab,
   * audience_rate_terms). Surfaces a banner beside the Discount input and
   * labels the composed discount line "Viewer promo — {terms}" so the
   * customer-facing quote reflects the promo. The vendor still types the peso
   * amount (terms are freeform text; Setnayan never computes the discount).
   */
  viewerPromo?: { terms: string; creatorName?: string | null } | null;
}) {
  // OPEN FROM THE START (2026-10-14). The ＋ Tools sheet's "Send a quote" opens this panel, and the quote is the panel
  // — a second "Build a quote" tap behind the first one read as a door that led to another door. Cancel closes the
  // panel itself (see `closePanel`). A revision ("Update this quote") was always opened expanded.
  const [open, setOpen] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  // The pinned bar is portaled out of the form; its controls join it by id (see `QuotePinnedBar`).
  const formRef = useRef<HTMLFormElement>(null);
  const formId = `quote-${useId().replace(/:/g, '')}`;
  /*
    THE OPENING GUEST COUNT — the live one, falling back to the inquiry count.

    ⚠ THIS IS THE NUMBER THE FIRST QUOTE IS PRICED AGAINST, so it is read once,
    here, and named in the header rather than left to be inferred.
  */
  // 👥 No guessed count (supplier walk 24 Nov): null = "no guest count yet", never a typed stand-in (`openingPax`).
  const seedPax = paxKnown ? openingPax(livePax, requestedPax) : null;
  /*
    👥 PAX FOLLOWS THEIR GUEST LIST (owner 12 Nov 2026, verbatim: *"our quotation maker will follow their pax at auto.
    but they will set the minimum count for their pax. it only goes up as their guests go up."*). No guests stepper:
    the count is read live, the supplier sets ONE quote-level "Bill at least", and every per-pax line is priced at
    billed = max(their count, the minimum). A revision opens at the minimum the replaced quote was sent with.
  */
  const [minPax, setMinPax] = useState(() => revision?.minPax ?? 0);
  const pax = billedPax(seedPax ?? 0, minPax);
  const [hours, setHours] = useState(requestedHours);
  // 🪗 One line open at a time, the first open; the heading's icon opens / folds every line (owner 12 Nov).
  const [fold, setFold] = useState<LineFold>(FIRST_OPEN);
  // The lines join the ONE one-open set: opening another dropdown folds them (lib/one-open.ts).
  const linesOpen = fold.mode === 'all' || fold.key !== null;
  useOneOpen(linesOpen, () => setFold({ mode: 'one', key: null }));
  // 📅 An early Send shakes the Valid until row (design 12 Nov); the server refuses a blank one regardless.
  const [validNudge, setValidNudge] = useState(0);
  const validRowRef = useRef<HTMLDivElement>(null);
  // 👥 The "Bill at least" row — an early Send on a per-guest quote with no count brings it into view (walk 24 Nov).
  const minPaxRowRef = useRef<HTMLDivElement>(null);
  const waysRef = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<Line[]>(() =>
    revision && revision.lines.length > 0
      ? revision.lines.map((s) => ({ ...s, key: nextKey() }))
      : [newLine(false)],
  );
  // CHAT-31 (walk 16 Nov 2026): "Update this quote" showed ₱10,500 for an ₱8,750 quote — the stored "Crew meal ₱1,750"
  // came back as a line AND a default charge was added. The rows of an update open with what THAT quote said
  // (`seedQuoteRevision`), its charge in its row and not beside it. Otherwise nothing is said until a card or the
  // supplier says it: the rows read "Choose" and no number is filled in.
  const unsaidWays = openingWays(waysTheCardsAgreeOn([]), Boolean(coupleCrewProvider));
  const [crew, setCrew] = useState<Crew>(revision ? revision.ways.crew : unsaidWays.crew);
  const [transport, setTransport] = useState<Transport>(revision ? revision.ways.transport : unsaidWays.transport);
  /** How the picked cards opened the two rows last: a row that still reads so follows the cards, one set by hand stays. */
  const openedWays = useRef<QuoteWays>(unsaidWays);
  const openWays = (w: QuoteWays) => {
    openedWays.current = w;
    setCrew(w.crew);
    setTransport(w.transport);
  };
  // A revision's negative lines (discount, credit) arrive folded into this one
  // field — see lib/quote-revision-seed.ts for why they cannot seed as lines.
  const [discountPhp, setDiscountPhp] = useState(revision?.discountPhp ?? 0);
  // Self-balancing payment schedule (§ 8). seq-0 = the downpayment/lock; the auto
  // "Final balance" is generated by the resolver, never a stored row.
  // A REVISION CARRIES ITS SCHEDULE (2026-09-20). This used to start from the
  // default below whatever the quote being replaced said, so "Update this
  // quote" reset a supplier's own terms. The seed (`seedScheduleFromStored`,
  // lib/quote-revision-seed.ts) is the replaced quote's schedule in this
  // editor's own draft shape; no seed → the default, as before.
  const [installments, setInstallments] = useState<SchedRow[]>(() =>
    revision?.schedule && revision.schedule.manual.length > 0
      ? revision.schedule.manual.map((d) => ({ ...d, key: nextSchedKey() }))
      : DEFAULT_QUOTE_PLAN.manual.map((d) => ({ ...d, key: nextSchedKey() })),
  );
  const [autoBalanceMeta, setAutoBalanceMeta] = useState<AutoBalanceMeta>(
    () => revision?.schedule?.autoBalance ?? { ...DEFAULT_QUOTE_PLAN.autoBalance },
  );
  // Accepted payment methods (§ 9) — default to every publishable (approved+shown) method.
  const [selectedMethods, setSelectedMethods] = useState<Record<string, boolean>>(() =>
    revision && revision.paymentMethodIds.length > 0
      ? Object.fromEntries(paymentMethods.map((m) => [m.id, revision.paymentMethodIds.includes(m.id)]))
      : Object.fromEntries(paymentMethods.filter((m) => m.publishable).map((m) => [m.id, true])),
  );
  const [validUntil, setValidUntil] = useState(revision?.validUntil ?? '');
  const [title, setTitle] = useState(revision?.title ?? '');
  const [note, setNote] = useState(revision?.note ?? '');
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [seeding, startSeed] = useTransition();
  // "Your cards": which of the shop's cards this quote is built from, which of
  // their add-ons are ticked, and what the last seed said about the event.
  const [pickedCards, setPickedCards] = useState<Record<string, boolean>>(() =>
    Object.fromEntries((revision?.cardIds ?? []).filter((id) => cards.some((c) => c.id === id)).map((id) => [id, true])),
  );
  const [chosenAddons, setChosenAddons] = useState<Record<number, boolean>>({});
  // The reason beside the Discount field ("Booked 3+ months ahead · −10%") — the
  // card's, applied (owner 2026-09-22). Cleared the moment the supplier types
  // over the figure, so a hand-edited discount is never captioned as the card's.
  const [discountReason, setDiscountReason] = useState<string | null>(null);
  // The card's reservation terms, shown under the schedule it seeded.
  const [cardTerms, setCardTerms] = useState<string | null>(null);
  const [cardWarnings, setCardWarnings] = useState<QuoteSeedWarning[]>([]);
  const [cardTitle, setCardTitle] = useState<string>('');
  // WHERE THIS QUOTE STARTED — "Start from" (prototype: card · a saved quote · blank). One key: `card:<id>`,
  // `tpl:<id>`, `blank`, or `revision` for "Update this quote" (which starts from the quote it replaces).
  const [from, setFrom] = useState<string>(revision ? 'revision' : 'blank');
  // Whether the discount's reason is the CARD's (cleared when the figure is retyped) or the supplier's own words.
  const [reasonFromCard, setReasonFromCard] = useState(false);
  // 🏷 APPLY AN OFFER — the offer the supplier applied (its own named line), and the offer the CARD discount already is
  // (the seed's winner), so the same offer is never offered twice. Never applied automatically (prototype frame 6).
  // A REVISION RE-APPLIES the offer its quote carried (owner 12 Nov: "that service's discount stays with it").
  const [appliedOfferId, setAppliedOfferId] = useState<string | null>(() => revision?.offer?.id ?? null);
  // 🎁 The Setnayan gift packs an applied offer put on the quote — taken off again when the offer is removed.
  const [offerGiftCodes, setOfferGiftCodes] = useState<string[]>([]);
  const [cardOfferId, setCardOfferId] = useState<string | null>(() => revision?.discountOfferId ?? null);
  // What the last door did, in one line ("Wedding pair · ₱46,500 · every line stays editable"), or why it could not.
  const [doorNote, setDoorNote] = useState<string | null>(null);
  // FROM YOUR CATALOGUE — the shop's optional package items, read once when the quote first opens.
  const [extras, setExtras] = useState<QuoteCatalogueExtra[]>([]);
  const [extrasOn, setExtrasOn] = useState<Record<string, boolean>>({});
  // The saved quotes this screen can start from — the page's list, plus any saved here.
  const [saved, setSaved] = useState(savedQuotes);
  const [saveName, setSaveName] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const [saving, startSave] = useTransition();
  // "As they see it" — the couple's own quote card, drawn from this draft.
  const [asTheySee, setAsTheySee] = useState(false);
  /*
    THE SETNAYAN GIFT ON THIS QUOTE (owner 2026-09-22: "per-quote switch", and,
    on the switch drawn disabled in the approved prototype: "We want this
    working"). Migration 20271240324859 puts the column on `vendor_proposals`
    and makes `setnayan_gift_offered_on` read the ACCEPTED quote before the
    card — so this control DECIDES the bill rather than describing the card's
    decision.

    It OPENS at what this booking already says (`defaultQuoteSwitch`). `null` —
    no fee on this booking, an imported client, a dark fee system, an
    unreadable ladder — stays null and renders NO switch: there is no question
    to answer, and a switch over a gift that cannot exist is a control that
    does nothing.

    ON A REVISION it opens at the SUPPLIER'S OWN last answer instead of the
    card's — `openingGiftSwitch` asks the current booking whether there is a
    switch at all, and only then lets the replaced quote set its value. Before
    that, every other field in this builder seeded from the revision and this
    one did not, so "Update this quote" silently reset a decision the supplier
    had already made, and nothing errored.
  */
  // 🎁 The packs this quote gives from the shop's own stock — one entry per pack, sent as `shopGiftCodes`.
  const [shopGiftCodes, setShopGiftCodes] = useState<string[]>(() => labGiftCodes ?? []);
  const [giftSwitch, setGiftSwitch] = useState<boolean | null>(() =>
    openingGiftSwitch({
      revisionAnswer: revision?.giftSwitch,
      cardsAnswer: defaultQuoteSwitch(papicStanding ?? { kind: 'silent' }),
    }),
  );

  /*
    Still sitting on what the builder opened with — i.e. the supplier has not
    typed over the seed. Named for the seed, not for "the request", because
    those are no longer the same number.
  */
  /** The live count and the inquiry count actually differ and both are known. */
  const countsDiffer = livePax != null && requestedPax != null && livePax !== requestedPax;

  // 🏷 The quote's card names (the offer's "on <card> only") and the gift names an offer's gifts are drawn with.
  const cardName = (id: string) => cards.find((c) => c.id === id)?.label ?? 'its card';
  const keptOffer = revision?.offer ?? null;
  /** The line that opens first — the first priced line still on the quote. */
  const firstLineKey = items.find((l) => !l.free && !l.dropped)?.key ?? null;
  const giftCtx = {
    packs: shopGifts?.packs ?? [],
    addons: cards.flatMap((c) => c.addons.map((a) => ({ id: a.id, cardId: c.id, label: a.label, fromPhp: a.fromPhp }))),
  };

  // Everything numeric flows through the shared resolver. Rebuilds only when a
  // pricing input changes.
  const { subtotal, afterOffer, discountOff, gross, credit, netPayable, lineItems, offerFits, offersWaiting, appliedOffer, offerReach } = useMemo(() => {
    const crewRow: PackageLinePricingRow = {
      crew_meal_mode: crew.mode,
      crew_size: crew.size > 0 ? Math.round(crew.size) : 0,
      crew_per_head_centavos: toCentavos(crew.perHeadPhp),
    };
    const transportRow: PackageLinePricingRow = {
      transport_mode: transport.mode,
      transport_flat_centavos: toCentavos(transport.flatPhp),
    };

    // The lines on the quote: what is in it (minus any tapped out) and every catalogue extra switched on.
    const extraLines: Line[] = extras
      .filter((x) => extrasOn[x.id])
      .map((x) => ({ ...x.line, key: `x_${x.id}` }));
    const resolved = [...items.filter((l) => !l.dropped), ...extraLines].map((l) => ({ l, c: resolveLineCentavos(l, pax, hours) }));
    const linesSum = resolved.reduce((s, x) => s + x.c, 0);
    // 🏷 THE OFFERS THAT FIT, priced by the Offer Maker's own functions against ONLY the lines of the cards each one
    // reaches (lib/quote-offer-door.ts, owner 12 Nov) — and the applied one, re-priced as the lines move.
    const offerInput =
      doors?.offers.kind === 'read'
        ? {
            offers: doors.offers.offers,
            lines: resolved.map(({ l, c }) => ({ cardId: l.cardId ?? null, amountPhp: c / 100 })),
            today: doors.offers.today,
            eventDate,
            now: new Date(),
            alreadyInDiscount: cardOfferId,
          }
        : null;
    const fits = offerInput ? offersForQuote(offerInput) : [];
    const waiting = offerInput ? offersWaitingForTheDay(offerInput).filter((o) => o.id !== keptOffer?.id || o.id !== appliedOfferId) : [];
    // A revision's offer stays with its quote: re-priced while it fits, at its stored amount once it no longer does.
    const kept: QuoteOfferFit | null =
      keptOffer && appliedOfferId === keptOffer.id
        ? { id: keptOffer.id, name: keptOffer.name, words: (keptOffer.detail ?? '').replace(/ · offer$/, ''), offPhp: keptOffer.offPhp, reachesAll: true, reachIds: [], firstPayment: null, gifts: [] }
        : null;
    const applied = (offerInput ? appliedOfferNow(appliedOfferId, offerInput) : null) ?? kept;
    const reach = applied && applied !== kept ? reachWords(applied, cardName) : null;
    const offerC = applied ? Math.round(applied.offPhp * 100) : 0;
    const charge = crewChargeCentavos(crewRow);
    const trans = transportChargeCentavos(transportRow);
    const cr = crewCreditCentavos(crewRow);
    // 💸 OFFER FIRST, THEN THE TYPED DISCOUNT (owner 12 Nov) — one order, in lib/quote-money.ts.
    const money = quoteMoney({
      linesCentavos: linesSum,
      chargesCentavos: charge + trans,
      offerCentavos: offerC,
      discountCentavos: toCentavos(discountPhp),
      creditCentavos: cr,
    });

    // Compose the persisted itemization. The offer, the discount and the crew-offset credit ride as NEGATIVE lines
    // so the server's re-summed total equals net payable. Each priced line carries its card, basis and rate
    // (lib/quote-line-structure.ts), so a revision re-opens it as it was priced.
    const li: ProposalLineItem[] = [];
    for (const { l, c } of resolved) {
      li.push({
        label: l.label.trim() || 'Line item',
        detail: basisDetail(l, pax, hours),
        amount_centavos: l.free ? null : c,
        ...(l.cardId ? { card_id: l.cardId } : {}),
        ...(l.free
          ? {}
          : l.basis === 'per_pax'
            ? { basis: 'per_pax' as const, rate_centavos: toCentavos(l.ratePhp) }
            : l.basis === 'per_hour'
              ? { basis: 'per_hour' as const, rate_centavos: toCentavos(l.basePhp), incl_hours: Math.max(0, Math.round(l.inclHours)), extra_hour_centavos: toCentavos(l.extraPhp) }
              : { basis: 'flat' as const }),
      });
    }
    // 🎁 AN OFFER'S GIFTS — each a "from offer" Complimentary line (a Setnayan gift pack rides the shop-gift block
    // instead, where the send re-judges it against the stock and the limit).
    if (applied) {
      const names =
        applied === kept
          ? (keptOffer?.giftLabels ?? [])
          : applied.gifts.filter((g) => g.kind !== 'sn').map((g) => giftName(g, giftCtx));
      for (const name of names) li.push({ label: name, detail: `from offer · ${applied.name}`, amount_centavos: null, offer_id: applied.id });
    }
    li.push(...wayLineItems({ crew, transport }));
    // 🏷 An applied offer is ITS OWN NAMED LINE on their quote — never folded into a price (prototype frame 6) — and it
    // comes BEFORE the typed discount (owner 12 Nov: "offer first then typed discount").
    const offerLine = applied && money.offer > 0 ? offerLineItem({ ...applied, offPhp: money.offer / 100 }, reach) : null;
    if (offerLine) li.push(offerLine);
    if (money.discount > 0) {
      // PR-C: on an attributed thread the discount IS the promised viewer
      // promo — label it so the customer quote reflects the chapter deal.
      li.push(
        viewerPromo
          ? {
              label: 'Viewer promo',
              detail: viewerPromo.terms,
              amount_centavos: -money.discount,
            }
          : // 🧾 OWN-01: when this discount IS the card's offer, untouched (a hand-edited figure clears
            // `cardOfferId`), the line names it, so the offer's "first N" count sees this couple.
            {
              ...{ label: 'Discount', detail: discountReason, amount_centavos: -money.discount },
              ...(cardOfferId ? { from_offer_id: cardOfferId } : {}),
            },
      );
    } else if (viewerPromo) {
      // No peso amount entered yet — still reflect the promised promo on the
      // quote as an informational line (null amount renders label+detail only).
      li.push({
        label: 'Viewer promo',
        detail: viewerPromo.terms,
        amount_centavos: null,
      });
    }
    if (crew.mode === 'offset' && cr > 0) {
      li.push({
        label: 'Crew meal — couple provides',
        detail: 'Credit applied to final payment',
        amount_centavos: -cr,
      });
    }
    return {
      subtotal: money.subtotal,
      afterOffer: money.afterOffer,
      discountOff: money.discount,
      gross: money.total,
      credit: cr,
      netPayable: money.net,
      lineItems: li,
      offerFits: fits,
      offersWaiting: waiting,
      appliedOffer: applied ? { ...applied, offPhp: money.offer / 100 } : null,
      offerReach: reach,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cardName / giftCtx read `cards` / `shopGifts`, listed
  }, [items, extras, extrasOn, crew, transport, discountPhp, discountReason, pax, hours, viewerPromo, doors, cards, eventDate, appliedOfferId, cardOfferId, keptOffer, shopGifts]);

  /** A seed's per-guest minimum becomes the quote's ONE "Bill at least" (none stated → the supplier's stays). */
  const takeSeedMin = (lines: readonly { basis: string; minPax: number }[]) => {
    const m = seedMinPax(lines);
    if (m != null) setMinPax(m);
  };

  /*
    🏷 APPLY (OR REMOVE) AN OFFER — only ever the supplier's pick (prototype frame 6: never automatic). Its parts land
    where they belong: the price part is its own named line (the memo above); a lower first payment sets the plan's
    first row (the presets that clash with it grey, with the reason); a Setnayan gift pack rides the shop-gift block,
    where the send re-judges it; the shop's own extras and typed gifts are "from offer" Complimentary lines.
  */
  const applyOffer = (id: string | null) => {
    const fit = id ? (offerFits.find((f) => f.id === id) ?? null) : null;
    const packs = fit && shopGifts ? fit.gifts.flatMap((g: OfferGift) => (g.kind === 'sn' ? [g.code] : [])) : [];
    setShopGiftCodes((codes) => {
      const next = [...codes];
      for (const code of offerGiftCodes) {
        const at = next.indexOf(code);
        if (at >= 0) next.splice(at, 1);
      }
      return [...next, ...packs];
    });
    setOfferGiftCodes(packs);
    setAppliedOfferId(id);
    if (fit?.firstPayment) {
      const fp = fit.firstPayment;
      const totalPhp = gross / 100;
      setInstallments((prev) => [
        {
          key: nextSchedKey(),
          label: 'First payment',
          kind: fp.unit === 'pct' ? 'percent' : 'fixed',
          amountPhp: fp.unit === 'pct' ? null : firstPaymentOf({ firstPayment: fp.value, firstPaymentUnit: 'php' }, totalPhp),
          percent: fp.unit === 'pct' ? fp.value : null,
          due: 'on_lock',
          offsetDays: 0,
        },
        ...prev.slice(1),
      ]);
    }
  };
  /** The applied offer's own first payment — the plan presets that contradict it are greyed with this reason. */
  const offerFirst = appliedOffer?.firstPayment ?? null;

  /**
   * THE GIFT, RE-PRICED AS THEY TYPE — and what it costs them.
   *
   * Owner 2026-09-15, asked whether the composer should show the upside alone:
   * **"show both."** A supplier deciding what to charge could previously see
   * neither: the photo count existed only on the SENT quote, and the charge
   * only on the bill that arrives later.
   *
   * ⚠ PRICED OFF `netPayable`, NOT the subtotal — that is the figure the line
   * items add up to and the figure `sendCustomProposalCore` re-sums to, so the
   * preview and the bill describe the same money. `previewGiftForTotal` runs
   * the SAME `bookingFeePhp` → `setnayanGiftForFee` pair the server and the SQL
   * run; it is deliberately not a local estimate.
   */
  /*
    THE STANDING THIS QUOTE'S SWITCH LEAVES BEHIND — one resolve, read by the
    gift block, the Papic line and the payload, so the composer cannot promise
    photos the switch has turned off (or withhold the ones it turned on).
    `standingForQuoteSwitch` moves ONLY between the two eligible arms; no
    switch conjures a gift out of a waived fee or an unreadable ladder.
  */
  const switchedStanding = useMemo(
    () => (papicStanding ? standingForQuoteSwitch(papicStanding, giftSwitch) : null),
    [papicStanding, giftSwitch],
  );
  const gift = useMemo(
    /*
      ⚠ THE BASIS FOLLOWS THE SWITCH, not the card. A basis reaches the couple's
      promise only on `included` — exactly the server's own rule
      (`giftBasisFrom`) — so switching off withdraws the photo count in the same
      keystroke that stops the bill carrying it.
    */
    () =>
      previewGiftForTotal(
        netPayable,
        switchedStanding ? (switchedStanding.kind === 'included' ? switchedStanding.basis : null) : giftBasis,
      ),
    [netPayable, giftBasis, switchedStanding],
  );
  const giftCopy = giftQuoteCopy(gift, 'supplier', {
    freeWithBadge:
      (switchedStanding?.kind === 'included' || switchedStanding?.kind === 'available') && switchedStanding.freeWithBadge === true,
  });

  /**
   * THE FEE THIS QUOTE WOULD INCUR, re-priced as they type — off the SAME
   * `netPayable` the gift is priced from and the server re-sums to, through the
   * same `bookingFeePhp` the SQL charge is pinned against. Never a local rate.
   */
  const feeCopy = useMemo(
    () => (feeStanding ? bookingFeeForecast(feeStanding, netPayable / 100) : null),
    [feeStanding, netPayable],
  );

  /**
   * THE MAXIMUM EXCLUSIVE PAPIC THIS QUOTE COULD CARRY — priced off the same
   * `netPayable`, through the same `previewGiftForTotal` the gift block uses,
   * so the ceiling and the gift can never disagree.
   */
  const papicCopy = useMemo(
    () => (switchedStanding ? papicTopUpForQuote(switchedStanding, netPayable) : null),
    [switchedStanding, netPayable],
  );

  // Self-balancing schedule — resolved against the quote total (gross, before the
  // crew credit) so the downpayment is a % of the full contract; the credit then
  // comes off the final. Same pure resolver the server re-runs on send.
  const scheduleDraft = useMemo(
    () => ({
      manual: installments.map(
        (r): InstallmentDraft => ({
          label: r.label,
          kind: r.kind,
          amountPhp: r.amountPhp,
          percent: r.percent,
          due: r.due,
          offsetDays: r.offsetDays,
        }),
      ),
      autoBalance: autoBalanceMeta,
      baseCentavos: gross,
      creditCentavos: credit,
    }),
    [installments, autoBalanceMeta, gross, credit],
  );
  const schedule = useMemo(() => resolveSchedule(scheduleDraft), [scheduleDraft]);
  // The generated auto "Final balance" row (last resolved installment), if any.
  const autoRow = schedule.installments.find((r) => r.is_auto_balance) ?? null;
  // A payment of ₱0 has nothing due, so its day is not named (the receipt's rule).
  const passedPlanDays = passedPlanDaysLine(
    schedule.installments.filter((r) => r.amount_centavos > 0).map((r) => ({ due: r.due, offsetDays: r.offset_days })),
    eventDate,
    todayIso,
  );

  const selectedMethodIds = useMemo(
    () => paymentMethods.filter((m) => selectedMethods[m.id]).map((m) => m.id),
    [paymentMethods, selectedMethods],
  );

  const payload = useMemo(
    () =>
      JSON.stringify({
        lineItems,
        validUntil,
        title,
        note,
        schedule: scheduleDraft,
        paymentMethodIds: selectedMethodIds,
        /*
          THE QUOTE'S OWN GIFT SWITCH, sent with it. `null` means this quote
          says nothing and the booking keeps falling back to the service card —
          never "off", which would silently retract a gift the card promises.
        */
        includesSetnayanGift: giftSwitch,
        /*
          WHICH SERVICE CARDS THIS QUOTE WAS BUILT FROM. The builder already
          knows — it loaded them — and until now that was thrown away, so the
          thread had to guess with a timestamp and retired offers no quote ever
          covered (migration 20271243019419).

          An EMPTY array is sent deliberately and means "built from no card", a
          different thing from a quote that never said. Only a quote written by
          an older client omits the field, and that reads as NULL.
        */
        serviceCardIds: cards.filter((c) => pickedCards[c.id]).map((c) => c.id),
        /*
          🎁 THE SHOP'S OWN GIFTS, one code per pack. The send action re-judges them against a fresh read of the
          stock and the limit (`writeQuoteShopGifts`) — this list is a request, never a grant.
        */
        shopGiftCodes,
        /* 👥 What this quote billed against their guest list, and the ONE minimum — `merge_snapshot` (owner 12 Nov). */
        pax: { live: seedPax ?? 0, min: minPax, billed: pax },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cards`/`pickedCards` are read for serviceCardIds as before
    [lineItems, validUntil, title, note, scheduleDraft, selectedMethodIds, giftSwitch, shopGiftCodes, seedPax, minPax, pax],
  );

  /* ── Line mutation helpers ────────────────────────────────────────────── */
  const patchLine = (key: string, patch: Partial<Line>) =>
    setItems((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  // Tap to drop, tap to put back — never a delete (prototype "What's in it · tap to drop").
  const toggleDrop = (key: string) =>
    setItems((prev) => prev.map((l) => (l.key === key ? { ...l, dropped: !l.dropped } : l)));
  /**
   * SWIPE LEFT = DROP, WITH UNDO (house rule 4 Nov; THE ONE BUILD step 4). The drop is the shipped reversible one —
   * the line stays, struck and out of the total — so "commit" writes nothing: the toast's Undo simply puts it back.
   */
  const dropWithUndo = (key: string, label: string) =>
    deleteWithUndo({
      label: `Dropped ${label.trim() || 'a line'}`,
      hide: () => setItems((prev) => prev.map((l) => (l.key === key ? { ...l, dropped: true } : l))),
      restore: () => setItems((prev) => prev.map((l) => (l.key === key ? { ...l, dropped: false } : l))),
      commit: () => ({ ok: true }),
    });
  const moveLine = (fromKey: string, toKey: string) =>
    setItems((prev) => {
      if (fromKey === toKey) return prev;
      const from = prev.findIndex((l) => l.key === fromKey);
      const to = prev.findIndex((l) => l.key === toKey);
      if (from < 0 || to < 0) return prev;
      const next = prev.slice();
      const [moved] = next.splice(from, 1);
      if (!moved) return prev;
      next.splice(to, 0, moved);
      return next;
    });

  /* ── Payment-schedule mutation helpers (§ 8) ──────────────────────────── */
  const patchInstallment = (key: string, patch: Partial<InstallmentDraft>) =>
    setInstallments((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  // A label the vendor hasn't personalized (still one of the auto ordinals).
  const isDefaultLabel = (label: string) =>
    label === 'First payment' || ORDINALS.some((_, i) => label === ordinalLabel(i));
  const removeInstallment = (key: string) =>
    setInstallments((prev) => {
      // Never remove the downpayment (seq 0).
      const idx = prev.findIndex((r) => r.key === key);
      if (idx <= 0) return prev;
      const next = prev.filter((r) => r.key !== key);
      // Re-sequence the auto-ordinal labels so they stay in order; leave any
      // vendor-personalized label untouched.
      return next.map((r, i) => (isDefaultLabel(r.label) ? { ...r, label: ordinalLabel(i) } : r));
    });
  // "Add payment · splits the balance" — materialize the current auto Final
  // balance (post-credit) into a real fixed installment; the resolver then
  // regenerates a fresh (smaller / zero) balance so the plan still nets to ₱0.
  const addPayment = () => {
    if (!autoRow || autoRow.amount_centavos <= 0) return;
    setInstallments((prev) => [
      ...prev,
      {
        key: nextSchedKey(),
        label: ordinalLabel(prev.length),
        kind: 'fixed',
        // 🔴 `Math.round(… / 100)` HERE MOVED THE MONEY. Splitting a balance of
        // ₱11,333.35 materialised ₱11,333, the resolver regenerated a fresh
        // ₱0.35 auto "Final balance", and the couple got a schedule with a
        // 35-centavo line nobody wrote. Exact centavos in, exact centavos out.
        amountPhp: centavosToPesos(autoRow.amount_centavos),
        percent: null,
        due: autoBalanceMeta.due,
        offsetDays: autoBalanceMeta.offsetDays,
      },
    ]);
  };

  async function seedFromPackage(packageId: string) {
    if (!packageId) return;
    startSeed(async () => {
      const seed = await loadPackageLinesForQuote(packageId);
      if (!seed || seed.lines.length === 0) return;
      takeSeedMin(seed.lines);
      setFold(FIRST_OPEN);
      setItems(
        seed.lines.map((s: QuoteSeedLine) => ({
          key: nextKey(),
          label: s.label,
          basis: s.basis,
          free: s.free,
          flatPhp: s.flatPhp,
          ratePhp: s.ratePhp,
          minPax: 0,
          basePhp: s.basePhp,
          inclHours: s.inclHours,
          extraPhp: s.extraPhp,
        })),
      );
      if (seed.crew) setCrew(seed.crew);
      if (seed.transport) setTransport(seed.transport);
    });
  }

  /**
   * RE-SEED FROM THE PICKED CARDS. Every change to the pick or the ticked
   * add-ons re-reads the cards on the server (the event date and the card's
   * sibling rows are read there, never trusted from here) and hands the seed
   * to `applyCardSeedToDraft`, which decides what the card overrides.
   */
  function reseedFromCards(nextPicked: Record<string, boolean>, nextAddons: Record<number, boolean>, fresh = false) {
    const ids = cards.filter((c) => nextPicked[c.id]).map((c) => c.id);
    if (ids.length === 0) {
      setDiscountReason(null);
      setCardOfferId(null);
      setCardTerms(null);
      setCardWarnings([]);
      setCardTitle('');
      openWays(waysFollowTheCards({ crew, transport }, openedWays.current, unsaidWays));
      openedWays.current = unsaidWays;
      return;
    }
    startSeed(async () => {
      const seed = await loadServiceCardLinesForQuote({
        threadId,
        vendorServiceIds: ids,
        chosenAddonIds: Object.entries(nextAddons)
          .filter(([, on]) => on)
          .map(([id]) => Number(id)),
        pax,
        hours,
      });
      if (!seed) return;
      const after = applyCardSeedToDraft(seed, {
        ways: fresh ? openedWays.current : { crew, transport },
        opened: openedWays.current,
        discountPhp,
        coupleProvidesCrewMeal: Boolean(coupleCrewProvider),
      });
      takeSeedMin(after.lines);
      setFold(FIRST_OPEN);
      setItems(after.lines.map((l) => ({ ...l, minPax: 0, key: nextKey() })));
      openWays(after.ways);
      openedWays.current = after.opened;
      setDiscountPhp(after.discountPhp);
      setDiscountReason(after.discountReason);
      setReasonFromCard(after.discountReason != null);
      setCardOfferId(seed.discount?.offerId ?? null);
      if (after.schedule) setInstallments(after.schedule.map((d) => ({ ...d, key: nextSchedKey() })));
      setCardTerms(after.terms);
      setCardWarnings(seed.warnings);
      setCardTitle(after.title);
    });
  }
  const toggleCard = (id: string) => {
    if (id === NEW_CARD_KEY) {
      openCardMaker();
      return;
    }
    const next = { ...pickedCards, [id]: !pickedCards[id] };
    setPickedCards(next);
    reseedFromCards(next, chosenAddons);
  };
  const toggleAddon = (id: number) => {
    const next = { ...chosenAddons, [id]: !chosenAddons[id] };
    setChosenAddons(next);
    reseedFromCards(pickedCards, next);
  };

  /* ── START FROM (card · a saved quote · blank) ─────────────────────────── */

  /** A saved quote, loaded whole: its lines, crew, transport, discount + reason, how they pay, good for, note. */
  function applySavedDraft(d: SavedQuoteDraft) {
    takeSeedMin(d.lines);
    setFold(FIRST_OPEN);
    setItems(d.lines.map((l) => ({ ...l, minPax: 0, key: nextKey() })));
    setCrew(d.crew);
    setTransport(d.transport);
    // What the saved quote names stays when a card is picked next; what it leaves unsaid follows the card.
    openedWays.current = unsaidWays;
    setDiscountPhp(d.discountPhp);
    setDiscountReason(d.discountReason);
    setReasonFromCard(false);
    setCardOfferId(null);
    setInstallments(d.schedule.manual.map((m) => ({ ...m, key: nextSchedKey() })));
    setAutoBalanceMeta(d.schedule.autoBalance);
    setValidUntil(validUntilFor(todayIso, d.validDays));
    setNote(d.note);
  }

  function startFrom(key: string) {
    setFrom(key);
    // A fresh start: no offer carried over from the last one, and the last door's line goes.
    applyOffer(null);
    setDoorNote(null);
    if (key.startsWith('card:')) {
      // One card, fresh — its own lines, terms and discount; more cards can still be added below.
      const id = key.slice(5);
      const nextPicked = { [id]: true };
      setPickedCards(nextPicked);
      setChosenAddons({});
      reseedFromCards(nextPicked, {}, true);
      return;
    }
    openWays(unsaidWays);
    setPickedCards({});
    setChosenAddons({});
    setCardTerms(null);
    setCardWarnings([]);
    setCardTitle('');
    setCardOfferId(null);
    if (key.startsWith('bundle:')) {
      // 🧺 START FROM A BUNDLE — its cards at their lowest, their inclusions, its extra discount and plan, priced by the
      // Bundle Maker's own sums on the server (`loadPackageLinesForQuote` → `quoteSeedFromBundle`). Every line stays
      // editable afterwards.
      const id = key.slice(7);
      startSeed(async () => {
        const got = labSeed?.bundles?.[id] ?? (await loadPackageLinesForQuote(id).catch(() => null))?.bundle ?? null;
        if (!got) {
          setDoorNote('Couldn’t load that bundle just now — try again.');
          return;
        }
        applyBundle(got);
      });
      return;
    }
    if (key.startsWith('tpl:')) {
      const id = key.slice(4);
      startSeed(async () => {
        const got = await loadSavedQuote(id);
        if (!got) return;
        if (got.draft) applySavedDraft(got.draft);
        else {
          if (got.packageSeed && got.packageSeed.lines.length > 0) {
            takeSeedMin(got.packageSeed.lines);
            setFold(FIRST_OPEN);
            setItems(got.packageSeed.lines.map((l) => ({ ...l, minPax: 0, key: nextKey() })));
            if (got.packageSeed.crew) setCrew(got.packageSeed.crew);
            if (got.packageSeed.transport) setTransport(got.packageSeed.transport);
          }
          if (got.note) setNote(got.note);
        }
        if (!title) setCardTitle(got.name);
      });
      return;
    }
    // Blank — one empty line, nothing carried over. No discount is filled in (owner 2026-10-14: offered, never filled).
    setFold(FIRST_OPEN);
    setItems([newLine(false)]);
    setDiscountPhp(0);
    setDiscountReason(null);
    setReasonFromCard(false);
  }

  /** 🧺 A bundle, loaded whole into the quote — the lines are the quote's own from here on. */
  function applyBundle(b: QuoteBundleSeed) {
    takeSeedMin(b.lines);
    setFold(FIRST_OPEN);
    setItems(b.lines.map((l) => ({ ...l, minPax: 0, key: nextKey() })));
    setDiscountPhp(b.discountPhp);
    setDiscountReason(b.discountReason);
    setReasonFromCard(false);
    setInstallments(b.plan.manual.map((m) => ({ ...m, key: nextSchedKey() })));
    setAutoBalanceMeta(b.plan.autoBalance);
    // Its cards are this quote's cards — so the offers that reach them fit, and the quote says which cards it was built from.
    setPickedCards(Object.fromEntries(b.cardIds.filter((id) => cards.some((c) => c.id === id)).map((id) => [id, true])));
    setChosenAddons({});
    setCardTitle(b.name);
    const php = (n: number) => formatCentavos(toCentavos(n));
    setDoorNote(
      b.unpriced.length > 0
        ? `${b.unpriced.join(', ')} ${b.unpriced.length === 1 ? 'has' : 'have'} no price yet — set it on the card.`
        : b.savedTotalPhp != null && b.savedTotalPhp !== b.totalPhp
          ? `${b.name} was saved at ${php(b.savedTotalPhp)}; your card prices now make it ${php(b.totalPhp)}, and the quote starts there.`
          : `${b.name} · ${php(b.totalPhp)} · every line stays editable`,
    );
  }

  /*
    ＋ MAKE A NEW CARD — the shipped Card Maker (`/vendor-dashboard/services/new`, never a second card form). The quote so
    far is kept on this device (`quoteDraftKey`, the saved-quote shape) and comes back with the new card in it.
  */
  function openCardMaker() {
    try {
      window.sessionStorage.setItem(
        quoteDraftKey(threadId),
        JSON.stringify({ draft: draftForSave(), title, minPax, hours, picked: cards.filter((c) => pickedCards[c.id]).map((c) => c.id), offerId: appliedOfferId, cardOfferId }),
      );
    } catch {
      /* a private window keeps nothing — the card still comes back into the quote, on a fresh draft */
    }
    window.location.assign(cardMakerFromQuote(`${window.location.pathname}${window.location.search}`));
  }

  /*
    🧾 RW-24 (walk 13 Nov 2026): KEEP THE QUOTE ACROSS A REFUSED SEND. Send posts and the action redirects with a notice;
    a refusal (an inquiry not yet accepted, no validity date, …) used to come back to an empty maker. The quote as it
    was is kept on this device as Send is pressed, forgotten once the notice says it went, and put back otherwise.
  */
  function keepQuoteOnSend() {
    try {
      window.sessionStorage.setItem(
        quoteSentKey(threadId),
        JSON.stringify({ draft: draftForSave(), title, minPax, hours, picked: cards.filter((c) => pickedCards[c.id]).map((c) => c.id), offerId: appliedOfferId, cardOfferId, replaces: revision?.of.publicId ?? null }),
      );
    } catch {
      /* a private window keeps nothing — the notice still says why */
    }
  }

  /** The quote kept at the last Send, put back when that send did not go. True when one was put back. */
  function restoreQuoteAfterRefusal(): boolean {
    let kept: { draft?: unknown; title?: string; minPax?: number; hours?: number; picked?: string[]; offerId?: string | null; cardOfferId?: string | null; replaces?: string | null } | null = null;
    try {
      const notice = new URLSearchParams(window.location.search).get('notice');
      const raw = window.sessionStorage.getItem(quoteSentKey(threadId));
      if (!raw) return false;
      window.sessionStorage.removeItem(quoteSentKey(threadId));
      if (notice && QUOTE_SENT_NOTICES.has(notice)) return false;
      kept = JSON.parse(raw);
      // The send is known to have landed when the quote it would have replaced is no longer the one on the table: the
      // address may have lost its notice by now, and old numbers must not lie over the quote that stands.
      if (!sendStillOpen(kept?.replaces, revision?.of.publicId)) return false;
    } catch {
      return false;
    }
    const draft = kept ? parseSavedQuoteDraft(kept.draft) : null;
    if (!draft) return false;
    applySavedDraft(draft);
    if (kept?.title) setTitle(kept.title);
    if (typeof kept?.minPax === 'number' && kept.minPax > 0) setMinPax(kept.minPax);
    if (typeof kept?.hours === 'number' && kept.hours > 0) setHours(kept.hours);
    if (kept?.offerId) setAppliedOfferId(kept.offerId);
    // The offer inside the discount keeps its name, so the next Send asks about it again too.
    if (kept?.cardOfferId) setCardOfferId(kept.cardOfferId);
    const picked = (kept?.picked ?? []).filter((id) => cards.some((c) => c.id === id));
    setPickedCards(Object.fromEntries(picked.map((id) => [id, true])));
    setFrom('blank');
    setDoorNote(
      `Your quote is as you left it — it was not sent.${
        // The day may have been opened again since the card filled these in.
        !eventDate && fromTheEventDay(draft) ? ' Their exact day isn’t picked now, so check the last-minute charge and the discount.' : ''
      }`,
    );
    return true;
  }

  /** Back from the Card Maker with `?quote_card=` — the kept draft, then the new card's lines added to it. */
  function returnWithNewCard(cardId: string) {
    let kept: { draft?: unknown; title?: string; minPax?: number; hours?: number; picked?: string[]; offerId?: string | null; cardOfferId?: string | null } | null = null;
    try {
      kept = JSON.parse(window.sessionStorage.getItem(quoteDraftKey(threadId)) ?? 'null');
      window.sessionStorage.removeItem(quoteDraftKey(threadId));
    } catch {
      kept = null;
    }
    // Off the address, so a reload never adds the card twice.
    const u = new URL(window.location.href);
    u.searchParams.delete(QUOTE_CARD_PARAM);
    window.history.replaceState(window.history.state, '', `${u.pathname}${u.search}${u.hash}`);
    const draft = kept ? parseSavedQuoteDraft(kept.draft) : null;
    const kMin = typeof kept?.minPax === 'number' && kept.minPax > 0 ? kept.minPax : minPax;
    const kPax = billedPax(seedPax ?? 0, kMin);
    const kHours = typeof kept?.hours === 'number' && kept.hours > 0 ? kept.hours : hours;
    if (draft) applySavedDraft(draft);
    if (kept?.title) setTitle(kept.title);
    setMinPax(kMin);
    setHours(kHours);
    if (kept?.offerId) setAppliedOfferId(kept.offerId);
    // The offer inside the discount keeps its name, so the next Send asks about it again too.
    if (kept?.cardOfferId) setCardOfferId(kept.cardOfferId);
    const picked = [...(kept?.picked ?? []), cardId].filter((id) => cards.some((c) => c.id === id));
    setPickedCards(Object.fromEntries(picked.map((id) => [id, true])));
    setFrom('blank');
    startSeed(async () => {
      const seed = await loadServiceCardLinesForQuote({ threadId, vendorServiceIds: [cardId], chosenAddonIds: [], pax: kPax, hours: kHours }).catch(() => null);
      if (!seed || seed.lines.length === 0) {
        setDoorNote('Your new card is saved — it could not be added here. Pick it from your cards.');
        return;
      }
      const lines = seed.lines.map((l) => ({ ...l, minPax: 0, key: nextKey() }));
      setItems((prev) => (draft ? [...prev, ...lines] : lines));
      // What the card's date rules did, or wait for, is said here too: a line never comes in silently.
      setCardWarnings((prev) => [...prev, ...seed.warnings.filter((w) => w.kind === 'two_prices' || !prev.some((p) => p.kind === w.kind))]);
      if (!draft) openWays(openingWays(seed.ways, Boolean(coupleCrewProvider), seed.crewSize));
      setDoorNote(`${seed.title || 'Your new card'} is on the quote · every line stays editable`);
    });
  }

  const bundleOptions = doors?.bundles.kind === 'read' ? doors.bundles.bundles : [];
  // 🗂 START FROM, GROUPED (owner 12 Nov): Updating first · SERVICE CARDS · BUNDLES · SAVED QUOTES · Blank last — the
  // headings are PickMenu's own group runs, and the "Bundle ·" / "Saved ·" prefixes are gone (lib/quote-money.ts).
  const startOptions = startFromOptions({ revisionTitle: revision ? revision.of.title : null, cards, bundles: bundleOptions, saved });

  /*
    THE FIRST OPEN. The panel is mounted closed with the thread (one mount, every anchor unique) — so the seed and the
    catalogue are read when the supplier first OPENS it, never on the thread's own load. A fresh quote starts from the
    card the couple asked about (or the shop's only card); "Update this quote" starts from the quote it replaces.
  */
  const firstOpenDone = useRef(false);
  useEffect(() => {
    const panel = rootRef.current?.closest('details');
    const run = () => {
      if (firstOpenDone.current) return;
      firstOpenDone.current = true;
      if (labSeed) {
        setExtras(labSeed.extras);
        takeSeedMin(labSeed.lines);
        setItems(labSeed.lines.map((l) => ({ ...l, minPax: 0, key: nextKey() })));
        setFrom(cards[0] ? `card:${cards[0].id}` : 'blank');
        if (cards[0]) setPickedCards({ [cards[0].id]: true });
        return;
      }
      void loadCatalogueExtrasForQuote().then(setExtras).catch(() => setExtras([]));
      // ＋ Back from the Card Maker with the new card (`?quote_card=`): the kept draft, then the card's lines.
      const newCard = new URLSearchParams(window.location.search).get(QUOTE_CARD_PARAM);
      if (newCard) {
        returnWithNewCard(newCard);
        return;
      }
      if (restoreQuoteAfterRefusal()) return;
      if (revision) return;
      const first = askedCardId && cards.some((c) => c.id === askedCardId) ? askedCardId : cards.length === 1 ? cards[0]!.id : null;
      if (first) startFrom(`card:${first}`);
    };
    if (!panel || panel.open) {
      run();
      return;
    }
    const onToggle = () => {
      if (panel.open) run();
    };
    panel.addEventListener('toggle', onToggle);
    return () => panel.removeEventListener('toggle', onToggle);
    // The first open only — later renders must not re-seed over what the supplier typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Cancel = put the panel away (the ＋ sheet opens it again, as it was). */
  const closePanel = () => {
    const panel = rootRef.current?.closest('details');
    if (panel) panel.open = false;
    else setOpen(false);
  };

  /* ── HOW THEY PAY — the prototype's three plans, one tap each; the rows below stay editable ─────────────────── */
  const planPresetOf = (): PlanPreset | null => {
    const [first, second, ...more] = installments;
    if (!first || more.length > 0) return null;
    if (first.kind !== 'percent' || first.due !== 'on_lock') return null;
    const hit = PLAN_PRESETS.find(
      (p) =>
        p.percent === first.percent &&
        (p.second
          ? second?.kind === 'percent' && second.percent === p.second.percent && second.due === 'before_event' && second.offsetDays === p.second.days
          : !second) &&
        (p.percent === 100 || (autoBalanceMeta.due === 'before_event' && autoBalanceMeta.offsetDays === p.finalDays)),
    );
    return hit?.key ?? null;
  };
  const applyPlanPreset = (key: string) => {
    // "Custom" keeps the rows as they are — they are the supplier's own from here (the Final balance stays auto).
    if (key === PLAN_CUSTOM) return;
    const p = PLAN_PRESETS.find((x) => x.key === key);
    if (!p || presetClash(offerFirst)) return;
    setInstallments([
      { key: nextSchedKey(), label: p.percent === 100 ? 'Full payment' : 'First payment', kind: 'percent', amountPhp: null, percent: p.percent, due: 'on_lock', offsetDays: 0 },
      ...(p.second
        ? [{ key: nextSchedKey(), label: ordinalLabel(1), kind: 'percent' as const, amountPhp: null, percent: p.second.percent, due: 'before_event' as const, offsetDays: p.second.days }]
        : []),
    ]);
    setAutoBalanceMeta((m) => ({ ...m, due: 'before_event', offsetDays: p.finalDays }));
  };
  const planWords = (): string => {
    const preset = planPresetOf();
    return preset ? PLAN_PRESETS.find((p) => p.key === preset)!.label : 'Custom';
  };

  /* ── SAVE THIS QUOTE ─────────────────────────────────────────────────────── */
  const draftForSave = (): SavedQuoteDraft => ({
    v: SAVED_QUOTE_VERSION,
    lines: items
      .filter((l) => !l.dropped)
      .map(({ label, basis, free, flatPhp, ratePhp, basePhp, inclHours, extraPhp }) => ({
        label,
        basis,
        free,
        flatPhp,
        ratePhp,
        // The saved shape keeps a per-line minimum; the quote's ONE minimum rides on its per-pax lines.
        minPax: basis === 'per_pax' ? minPax : 0,
        basePhp,
        inclHours,
        extraPhp,
      })),
    waysSaid: true,
    crew,
    transport,
    discountPhp,
    discountReason,
    schedule: {
      manual: installments.map(({ label, kind, amountPhp, percent, due, offsetDays }) => ({ label, kind, amountPhp, percent, due, offsetDays })),
      autoBalance: autoBalanceMeta,
    },
    validDays: validUntil ? validDaysOf(todayIso, validUntil) : null,
    note,
  });
  const saveQuote = () => {
    const name = (saveName ?? '').trim();
    if (!name) return;
    setSaveState('saving');
    startSave(async () => {
      const res = await saveQuoteAsTemplate({ name, draft: draftForSave() }).catch(() => null);
      if (res && res.ok) {
        setSaved((prev) => [...prev, { id: res.id, name: res.name }]);
        setSaveState('saved');
        setSaveName(null);
      } else {
        setSaveState('failed');
      }
    });
  };

  /** An early Send: bring the Valid until row into view, shake it, and say it is required (design 12 Nov). */
  const nudgeValidUntil = () => {
    setValidNudge((n) => n + 1);
    const row = validRowRef.current;
    if (!row) return;
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (typeof row.animate === 'function' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      row.animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }],
        { duration: 360, easing: 'ease-in-out' },
      );
    }
  };

  /** An early Send on a per-guest quote that bills nobody: bring "Bill at least" into view and focus it. */
  const nudgeGuestCount = () => {
    const row = minPaxRowRef.current;
    if (!row) return;
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  };
  /** 👥 Per-guest lines with no count and no minimum — Send waits (the send core refuses it too). */
  const guestCountMissing = needsGuestCount(lineItems, pax);
  /** 🍽🚚 "Charge" or "Flat fee" chosen with no number: Send waits, and says which number — the chat's own quote's rule. */
  const wayUnsaid = wayLacksItsNumber({ crew, transport });

  /** The couple's card for this draft once sent — the same rule their conversation reads. */
  const coupleCard = quoteCardState({ status: 'sent', isLatest: true, viewer: 'couple' });

  /* ── Styles ───────────────────────────────────────────────────────────── */
  // 44px floor on every field (house rule: ≥ 44 px presses) — the quote is one screen of them now.
  const field =
    'min-h-11 rounded-md border border-ink/15 bg-cream px-2 py-1 text-sm text-ink focus:border-terracotta focus:outline-none';
  const numField = `${field} text-right tabular-nums`;
  // A native select ignores min-height on WebKit (the Safari engine measured 26px) — it gets a real height.
  const selectField = `${field} h-11`;
  const lbl = 'text-[12px] font-medium text-ink/55';

  if (!open) {
    return (
      <div ref={rootRef} className="rounded-xl border border-terracotta/30 bg-terracotta/[0.05] p-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-terracotta/40 bg-cream px-4 text-sm font-medium text-ink hover:border-terracotta"
        >
          <span aria-hidden>🧾</span> Build a quote
        </button>
        <p className="mt-2 text-xs text-ink/55">
          Compose line items with per-line pricing, throw in freebies, and send a priced quote into this chat.
        </p>
      </div>
    );
  }

  return (
    <div ref={rootRef}>
    <NotThroughForm
      ref={formRef}
      id={formId}
      action={sendCustomProposalFromChat}
      saidInBar
      onSubmit={keepQuoteOnSend}
      // data-flow — the Problems list counts open → edit → send → sent here
      // (lib/telemetry/flows.ts, "supplier_quote").
      data-flow="supplier-quote"
      data-quote-one-screen=""
      className="overflow-clip rounded-2xl border border-ink/10 bg-cream shadow-sm"
    >
      <input type="hidden" name="thread_id" value={threadId} />
      {/* ONE Undo toast for the quote — the line drop and the gift rows share it. */}
      <UndoToastHost />
      <input type="hidden" name="payload" value={payload} />


      {/* S5 · UPDATING A QUOTE. Says what sending does — replaces the named
          quote, and the couple must accept again (owner: "they can do updates
          and must be reaccepted"). The earlier quote stays in the thread as
          history; nothing is deleted. */}
      {revision ? (
        <div className="border-b border-terracotta/30 bg-terracotta/[0.06] px-4 py-2.5 text-sm text-ink/80">
          <p>
            <span className="font-semibold text-ink">Updating “{revision.of.title}”</span>
            {revision.of.totalCentavos > 0 ? ` · ${formatCentavos(revision.of.totalCentavos)}` : ''}
            {revision.of.status === 'accepted' ? ' · accepted by the hosts' : ''}
          </p>
          <p className="mt-0.5 text-xs text-ink/60">
            Sending replaces that quote. It stays in the conversation as history, and the hosts
            must review and accept the new one
            {revision.of.status === 'accepted' ? ' — their earlier acceptance no longer stands' : ''}.
          </p>
        </div>
      ) : null}

      {/* ══ THE QUOTE IN THE OWNER'S ELEVEN STEPS (THE ONE BUILD, v113 / B2 §2.2) ═══════════════════════════════════
          Start from · 1 Name · 2 Pick service cards · 3 Content placed · 4 Inclusions (+ From your catalogue) · 5 Gift ·
          6 Travel and crew meal · 7 Discount · 8 Payment schedule · 9 Payment method · 10 Effectivity · 11 Total + Save
          + Send, pinned. Every control is the shipped one, MOVED — nothing redrawn, nothing hidden behind a step. */}
      {/* ── START FROM ── */}
      <QuoteSection id="start" title="Start from">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3" data-quote-start-from="">
          <span className="text-sm text-ink/70">{seeding ? 'Loading…' : bundleOptions.length > 0 ? 'Card · a bundle · a saved quote · blank' : 'Card · a saved quote · blank'}</span>
          <PickMenu
            label="Start this quote from"
            value={from}
            options={startOptions}
            onPick={startFrom}
            dataAttr="data-quote-start-pick"
            className="min-h-11"
          />
        </div>
        {/* 🧺 START FROM A BUNDLE — in the menu above when the shop may make bundles; behind the shared lock, SHOWN. */}
        {doors?.bundles.kind === 'locked' ? (
          <div className="px-4 pb-3" data-quote-bundle-door="locked">
            <LockedFeature
              lock="bundleMaker"
              need={doors.bundles.need}
              lead={<Package aria-hidden className="h-[18px] w-[18px] flex-none text-ink/55" strokeWidth={1.75} />}
              line="Start a quote from one of your bundles"
              data="quote-bundle-lock"
            />
          </div>
        ) : doors?.bundles.kind === 'unread' ? (
          <p role="status" className="px-4 pb-3 text-xs text-ink/60" data-quote-bundle-door="unread">
            Couldn&rsquo;t load your bundles just now — start from a card instead.
          </p>
        ) : null}
        {doorNote ? (
          <p role="status" className="px-4 pb-3 text-[13px] leading-snug text-ink/75" data-quote-door-note="">
            {doorNote}
          </p>
        ) : null}
      {/* Bundle picker (optional) */}
      {packages.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-ink/10 px-4 py-3">
          <span className={lbl}>Start from a package</span>
          <select
            defaultValue=""
            disabled={seeding}
            onChange={(e) => {
              void seedFromPackage(e.target.value);
              e.target.value = '';
            }}
            className={`${selectField} min-w-[10rem]`}
          >
            <option value="" disabled>
              {seeding ? 'Loading…' : 'Choose a bundle…'}
            </option>
            {packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <span className="text-xs text-ink/45">Seeds the line items — you can still edit each one.</span>
        </div>
      ) : null}
      </QuoteSection>
      {/* ── 1 · NAME ── */}
      <QuoteSection id="name" title="Name of the quotation">
          <label className="block px-4 py-3">
            <span className="sr-only">Name of the quotation</span>
            <input
              type="text"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={cardTitle || 'Auto-titled if blank'}
              aria-label="Name of the quotation"
              className={`${field} h-11 w-full`}
            />
          </label>
      </QuoteSection>
      {/* ── 👥 FOLLOWING THEIR GUEST LIST (owner 12 Nov) — no guests stepper: their count is read live, the supplier
          sets ONE "Bill at least", and every per-pax line bills max(their count, the minimum). Hours stay. ── */}
      <QuoteSection
        id="guests"
        title="Following their guest list"
        info="Billed pax is the higher of their list and your minimum. It only goes up as their guests go up — it never drops below your minimum."
      >
        <div className="divide-y divide-ink/10 px-4" data-quote-guests="">
          <div className="flex min-h-[52px] items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-sm text-ink">On their list</span>
              <span className="block text-xs text-ink/55">
                live · changes as they add names
                {countsDiffer ? <> · was {formatCount(requestedPax)} at inquiry</> : null}
              </span>
            </span>
            {/* A count is a figure; "No guest count yet" is words — body size, one line (re-walk 24 Nov, fault 3). */}
            {seedPax != null ? (
              <strong className="font-serif text-lg tabular-nums text-ink" data-quote-live-pax="">
                {formatCount(seedPax)}
              </strong>
            ) : (
              <strong className="shrink-0 whitespace-nowrap text-sm font-semibold text-ink" data-quote-live-pax="none">
                No guest count yet
              </strong>
            )}
          </div>
          <div ref={minPaxRowRef} className="flex min-h-[52px] items-center justify-between gap-3" data-quote-min-pax-row="">
            <span className="min-w-0">
              <span className="block text-sm text-ink">Bill at least</span>
              <span className="block text-xs text-ink/55">your minimum · one for the whole quote</span>
            </span>
            <span className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMinPax((n) => Math.max(0, n - 10))}
                aria-label="Ten fewer"
                className="sn-press inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink/[0.06] text-base text-terracotta-700"
              >
                −
              </button>
              <input
                type="number"
                min={0}
                step={1}
                value={minPax}
                onChange={(e) => setMinPax(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                aria-label="Bill at least"
                data-quote-min-pax=""
                className={`${numField} h-11 w-16 text-center`}
              />
              <button
                type="button"
                onClick={() => setMinPax((n) => n + 10)}
                aria-label="Ten more"
                className="sn-press inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink/[0.06] text-base text-terracotta-700"
              >
                +
              </button>
            </span>
          </div>
          <div className="flex min-h-[52px] items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-sm text-ink">Billed</span>
              <span className="block text-xs text-ink/55">
                {pax === 0
                  ? 'set Bill at least to price per-guest lines'
                  : seedPax == null
                    ? 'your minimum · no count from them yet'
                    : pax > seedPax
                      ? 'your minimum · above their list'
                      : 'their list · at or above your minimum'}
              </span>
            </span>
            {pax === 0 ? (
              <strong className="shrink-0 whitespace-nowrap text-sm font-semibold text-ink" data-quote-billed-pax="none">
                No guest count yet
              </strong>
            ) : (
              <strong className="font-serif text-lg tabular-nums text-ink" data-quote-billed-pax="">
                {formatCount(pax)} <span className="text-xs font-normal text-ink/55">pax</span>
              </strong>
            )}
          </div>
          <div className="flex min-h-[52px] items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-sm text-ink">Hours</span>
              <span className="block text-xs text-ink/55">coverage</span>
            </span>
            <span className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setHours((n) => Math.max(1, n - 1))}
                aria-label="One hour less"
                className="sn-press inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink/[0.06] text-base text-terracotta-700"
              >
                −
              </button>
              <input
                type="number"
                min={1}
                step={1}
                value={hours}
                onChange={(e) => setHours(Number(e.target.value) || 0)}
                aria-label="Hours"
                className={`${numField} h-11 w-14 text-center`}
              />
              <button
                type="button"
                onClick={() => setHours((n) => n + 1)}
                aria-label="One hour more"
                className="sn-press inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink/[0.06] text-base text-terracotta-700"
              >
                +
              </button>
            </span>
          </div>
        </div>
      </QuoteSection>
      {/* ── 2–4 · PICK SERVICE CARDS · CONTENT PLACED · INCLUSIONS ── */}
      {/* 🪗 The heading PINS while the lines scroll, and carries the ONE open-every-line / fold-every-line icon (owner
          12 Nov: "One at a time + expand all" · "On the pinned heading"; the icons are find-thumb-row's). */}
      <QuoteSection
        id="cards"
        title="Pick service cards"
        hint="pick as many"
        pin
        info="Each picked card is one priced line, its inclusions inside it. Tap a line to open it (the open one folds) · swipe left to drop · ⠿ drag to reorder."
        action={
          <button
            type="button"
            onClick={() => setFold(toggleAll)}
            aria-label={fold.mode === 'all' ? 'Fold every line' : 'Open every line'}
            aria-pressed={fold.mode === 'all'}
            data-quote-lines-all={fold.mode === 'all' ? 'open' : 'folded'}
            className="sn-press inline-flex h-11 w-11 items-center justify-center rounded-full text-ink/60 hover:text-ink"
          >
            {fold.mode === 'all' ? (
              <ChevronsDownUp aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.9} />
            ) : (
              <ChevronsUpDown aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.9} />
            )}
          </button>
        }
      >
      {/* 2 · PICK SERVICE CARDS — the shop's service cards seed the quote (owner 2026-09-22), "pick as many" (v113 step 2).
          ONE multi-pick PickMenu (house rule: any set of choices is one dropdown) over the SAME `toggleCard`; each card
          contributes its priced line, its freebies and the add-ons ticked under it. Mounted ONCE, only when the shop has
          a card. ⚖ A card's gift does NOT pre-fill the quote's gift (unruled money — spec §4, owner question). */}
      {/* ＋ MAKE A NEW CARD — the picker's last row (prototype frame 6); a shop with no card yet gets the door alone. */}
      {cards.length > 0 ? (
        <div data-testid="quote-card-picker" className="space-y-2 border-b border-ink/10 px-4 py-3">
          <PickMenu
            label="Pick service cards"
            value={cards.find((c) => pickedCards[c.id])?.id ?? ''}
            picked={cards.filter((c) => pickedCards[c.id]).map((c) => c.id)}
            options={[
              ...cards.map((c) => ({
                key: c.id,
                label: c.label,
                ...(c.fromPhp != null ? { hint: `from ${formatCentavos(toCentavos(c.fromPhp))}` } : {}),
              })),
              { key: NEW_CARD_KEY, label: '＋ Make a new card', hint: 'opens the Card Maker · comes back here with it' },
            ]}
            onPick={(id) => {
              if (!seeding) toggleCard(id);
            }}
            buttonText={
              seeding
                ? 'Loading your card…'
                : cards.filter((c) => pickedCards[c.id]).map((c) => c.label).join(' · ') || 'Pick service cards'
            }
            doneButton
            dataAttr="data-quote-card-pick"
            className="min-h-11 w-full"
          />
          {cards
            .filter((c) => pickedCards[c.id] && c.comesWith.length > 0)
            .map((c) => (
              <div key={`x-${c.id}`} className="flex flex-wrap items-center gap-1.5 pl-1 text-[11px] text-ink/55">
                <span>{c.label}:</span>
                {c.comesWith.map((w) => {
                  // "Comes with" names a KIND; offer the shop's card of that kind when there is one.
                  const other = cards.find((o) => o.id !== c.id && o.label === w && !pickedCards[o.id]);
                  return other ? (
                    <button
                      key={`cw-${other.id}`}
                      type="button"
                      onClick={() => toggleCard(other.id)}
                      disabled={seeding}
                      className="rounded-full border border-dashed border-ink/25 bg-white px-2 py-0.5 hover:border-ink/40"
                    >
                      comes with {other.label} · add
                    </button>
                  ) : (
                    <span key={`cw-${w}`}>comes with {w}</span>
                  );
                })}
              </div>
            ))}
          {cards
            .filter((c) => pickedCards[c.id] && c.comesWithUnread)
            .map((c) => (
              <p key={`xu-${c.id}`} role="alert" data-testid="quote-card-comes-with-unread" className="pl-1 text-sn-xs text-ink/55">
                {c.label}: {COMES_WITH_UNREAD_WORDS}
              </p>
            ))}
          {cardWarnings.some((w) => w.kind !== 'two_prices') ? (
            <p data-testid="quote-card-warnings" className="text-[11px] text-warn-900">
              {cardWarnings
                .filter((w) => w.kind !== 'two_prices')
                .map((w) =>
                  w.kind === 'lead_time'
                    ? `Their date is ${w.dayPicked ? '' : 'at most '}${Math.floor(w.monthsAway)} months out — your card recommends ${w.recommendedMonths}.`
                    : w.kind === 'day_not_picked'
                      ? 'Your discount for some event dates counts once they pick the exact day.'
                      : w.kind === 'last_minute_waits'
                      ? 'Your last-minute charge isn’t added yet: the hosts haven’t picked the exact day.'
                      : `Inside your last-minute window — a ${w.pct}% surcharge line was added.`,
                )
                .join(' ')}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="border-b border-ink/10 px-4 py-3" data-quote-new-card-door="">
          <button
            type="button"
            onClick={openCardMaker}
            className="sn-press inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--m-r-md)] border border-ink/15 text-sm font-medium text-ink"
          >
            <Plus aria-hidden className="h-4 w-4" strokeWidth={2} />
            Make a new card
          </button>
          <p className="mt-1.5 text-xs text-ink/55">Opens the Card Maker · comes back here with it.</p>
        </div>
      )}
      {/* THEIR EVENT — folded under the start: what Setnayan can tell you about this couple, a tap away. */}
      {brief ? (
        <details className="border-t border-ink/10" data-quote-their-event="">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm text-ink/70">Their event</summary>
      {/* THEIR EVENT — the rail's rows plus the stage-1 facts, beside the quote. */}
      {brief ? (
        <div data-testid="quote-event-brief" className="space-y-2 border-b border-ink/10 px-4 py-3">
          <div className="flex items-center justify-between">
            <span className={lbl}>Their event</span>
            <a href={brief.fullBriefHref} className="text-[11px] text-terracotta-700 underline hover:text-terracotta">
              Full brief ›
            </a>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            {brief.rows.map((r) => (
              <div key={r.label} className="contents">
                <dt className="text-[12px] font-medium text-ink/55 pt-0.5">{r.label}</dt>
                <dd className={`text-right ${r.unknown ? 'text-ink/45' : 'text-ink'}`}>
                  {r.value}
                  {r.note ? <span className="text-ink/45"> · {r.note}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
          {brief.withheld ? (
            <p data-testid="quote-brief-withheld" className="text-[11px] text-ink/55">
              <span className="font-medium text-ink/70">{brief.withheld.headline}</span> {brief.withheld.detail}
            </p>
          ) : null}
        </div>
      ) : null}
        </details>
      ) : null}
      {/* Line items — folded but the open one (the first, at the start); the help is behind the heading's ⓘ. */}
      <div className="space-y-2 border-b border-ink/10 p-4" data-quote-lines="">
        {items.map((l) => {
          const cents = resolveLineCentavos(l, pax, hours);
          const isOpen = lineIsOpen(fold, l.key, firstLineKey);
          // 👥 On the card's own price line, while it still says the price the first bracket gave it.
          const twoPrices = cardWarnings.find(
            (w) => w.kind === 'two_prices' && !l.dropped && l.flatPhp === w.pricesPhp[0] && items.find((x) => x.cardId === w.cardId)?.key === l.key,
          );
          return (
            /* SWIPE LEFT = DROP, with Undo (house rule 4 Nov; v113 step 4). The drop is the shipped reversible one:
               struck, left out of the total, "Put back" — never deleted. */
            <SwipeToDelete
              key={l.key}
              label={`Drop ${l.label || 'this line'}`}
              word="Drop"
              disabled={Boolean(l.dropped)}
              onDelete={(close) => {
                close();
                dropWithUndo(l.key, l.label);
              }}
            >
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragKey) moveLine(dragKey, l.key);
                setDragKey(null);
              }}
              data-quote-line={l.dropped ? 'dropped' : 'in'}
              className={`rounded-xl border p-2.5 ${
                l.dropped
                  ? 'border-ink/10 bg-ink/[0.03] opacity-60'
                  : l.free
                    ? 'border-success-300/60 bg-success-100/40'
                    : 'border-ink/10 bg-white'
              } ${dragKey === l.key ? 'opacity-40' : ''}`}
            >
              <div className="flex items-center gap-2">
                <span
                  draggable
                  onDragStart={() => setDragKey(l.key)}
                  onDragEnd={() => setDragKey(null)}
                  role="button"
                  aria-label="Drag to reorder"
                  className="cursor-grab select-none px-0.5 text-lg leading-none text-ink/25"
                >
                  ⠿
                </span>
                <input
                  type="text"
                  value={l.label}
                  onChange={(e) => patchLine(l.key, { label: e.target.value })}
                  aria-label="Line item name"
                  data-quote-line-title=""
                  className={`min-h-11 min-w-0 flex-1 truncate border-none bg-transparent text-sm text-ink focus:outline-none ${l.dropped ? 'line-through' : ''}`}
                />
                {l.free ? (
                  <span className="shrink-0 whitespace-nowrap rounded-full border border-success-300/70 bg-white px-2 py-0.5 text-[10.5px] font-medium text-success-700">
                    Complimentary
                  </span>
                ) : (
                  <span className="shrink-0 whitespace-nowrap font-serif text-base text-ink tabular-nums" data-quote-line-price="">
                    {formatCentavos(cents)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => patchLine(l.key, { free: !l.free })}
                  aria-label="Toggle complimentary"
                  className={`px-1 text-sm ${l.free ? 'text-success-600' : 'text-ink/40 hover:text-ink'}`}
                >
                  🎁
                </button>
                {/* 🪗 Tap to open this line's rows; the open one folds (one open at a time, owner 12 Nov). */}
                {!l.free && !l.dropped ? (
                  <button
                    type="button"
                    onClick={() => setFold((f) => tapLine(f, l.key, firstLineKey))}
                    aria-expanded={isOpen}
                    aria-label={isOpen ? `Fold ${l.label || 'this line'}` : `Open ${l.label || 'this line'}`}
                    data-quote-line-fold={isOpen ? 'open' : 'folded'}
                    className="sn-press inline-flex h-11 w-9 flex-none items-center justify-center text-terracotta-700"
                  >
                    <ChevronDown aria-hidden className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} strokeWidth={2} />
                  </button>
                ) : null}
                {/* A DROPPED line keeps its way back — "Put back" (owner 4 Nov: swipe left drops; no ✕ on the row). */}
                {l.dropped ? (
                  <button
                    type="button"
                    onClick={() => toggleDrop(l.key)}
                    aria-label="Put this line back"
                    aria-pressed
                    className="inline-flex h-11 min-w-11 items-center justify-center rounded-full px-2 text-sm text-ink/45 hover:text-ink"
                  >
                    Put back
                  </button>
                ) : null}
              </div>

              {twoPrices?.kind === 'two_prices' ? (
                <p role="status" data-quote-two-prices="" className="pl-6 text-sn-sm leading-snug text-warn-900">
                  {twoPricesLine(twoPrices.pax, twoPrices.pricesPhp)}
                </p>
              ) : null}
              {!l.free && !l.dropped && !isOpen ? (
                <p className="pl-6 text-xs text-ink/50" data-quote-line-caption="">
                  {basisDetail(l, pax, hours) ?? 'Flat price'}
                </p>
              ) : null}
              {!l.free && !l.dropped && isOpen ? (
                <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-dashed border-ink/10 pl-6 pt-2 text-xs text-ink/60">
                  <select
                    value={l.basis}
                    onChange={(e) => patchLine(l.key, { basis: e.target.value as Basis })}
                    aria-label="Pricing basis"
                    className={selectField}
                  >
                    <option value="flat">Flat</option>
                    <option value="per_pax">Per pax</option>
                    <option value="per_hour">Per hour</option>
                  </select>
                  {l.basis === 'flat' ? (
                    <span className="flex items-center gap-1">
                      ₱
                      <input
                        type="number"
                        min={0}
                        value={l.flatPhp}
                        onChange={(e) => patchLine(l.key, { flatPhp: Number(e.target.value) || 0 })}
                        aria-label="Flat amount"
                        className={`${numField} w-24`}
                      />
                    </span>
                  ) : l.basis === 'per_pax' ? (
                    <>
                      <span className="flex items-center gap-1">
                        ₱
                        <input
                          type="number"
                          min={0}
                          value={l.ratePhp}
                          onChange={(e) => patchLine(l.key, { ratePhp: Number(e.target.value) || 0 })}
                          aria-label="Rate per pax"
                          className={`${numField} w-20`}
                        />
                      </span>
                      <span>/pax · billed {formatCount(pax)}</span>
                    </>
                  ) : (
                    <>
                      <span className="flex items-center gap-1">
                        ₱
                        <input
                          type="number"
                          min={0}
                          value={l.basePhp}
                          onChange={(e) => patchLine(l.key, { basePhp: Number(e.target.value) || 0 })}
                          aria-label="Hour base"
                          className={`${numField} w-24`}
                        />
                      </span>
                      <span>incl</span>
                      <input
                        type="number"
                        min={0}
                        value={l.inclHours}
                        onChange={(e) => patchLine(l.key, { inclHours: Number(e.target.value) || 0 })}
                        aria-label="Included hours"
                        className={`${numField} w-14`}
                      />
                      <span>h · +₱</span>
                      <input
                        type="number"
                        min={0}
                        value={l.extraPhp}
                        onChange={(e) => patchLine(l.key, { extraPhp: Number(e.target.value) || 0 })}
                        aria-label="Extra hour rate"
                        className={`${numField} w-20`}
                      />
                      <span>/hr</span>
                    </>
                  )}
                  <span className="ml-auto text-ink/45">{basisDetail(l, pax, hours)}</span>
                </div>
              ) : null}
            </div>
            </SwipeToDelete>
          );
        })}
        {/* 🎁 An applied offer's gifts — "from offer" Complimentary lines (no switch: the offer gives them). */}
        {lineItems
          .filter((x) => x.offer_id && x.amount_centavos == null)
          .map((x) => (
            <div key={`og-${x.label}`} className="flex min-h-11 items-center gap-2 rounded-xl bg-success-100/40 px-2.5" data-quote-offer-gift="">
              <span className="min-w-0 flex-1 truncate pl-6 text-sm text-ink">{x.label}</span>
              <span className="whitespace-nowrap rounded-full bg-terracotta/10 px-2 py-0.5 text-[10.5px] font-medium text-terracotta-700">from offer</span>
              <span className="whitespace-nowrap text-[10.5px] font-medium text-ink/70">Complimentary</span>
            </div>
          ))}
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={() => setItems((prev) => [...prev, newLine(false)])}
            className="rounded-full border border-dashed border-terracotta/60 px-3 py-1 text-xs text-terracotta-700 hover:border-terracotta"
          >
            + Something else · just for them
          </button>
          <button
            type="button"
            onClick={() => setItems((prev) => [...prev, newLine(true)])}
            className="rounded-full border border-dashed border-success-300 px-3 py-1 text-xs text-success-700 hover:border-success-600"
          >
            🎁 Freebie
          </button>
        </div>
      </div>
      </QuoteSection>

      {/* ── FROM YOUR CATALOGUE: your card's add-ons and your packages' optional items, as switches ─────────── */}
      {extras.length > 0 || cards.some((c) => pickedCards[c.id] && c.addons.length > 0) ? (
        <QuoteSection id="catalogue" title="From your catalogue">
          <div className="px-4 pb-2" data-quote-catalogue="">
            {cards
              .filter((c) => pickedCards[c.id])
              .flatMap((c) => c.addons)
              .map((a) => (
                <div key={`a-${a.id}`} className="flex min-h-[52px] items-center gap-3 border-t border-ink/10 first:border-t-0">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">{a.label}</span>
                    <span className="block text-xs text-ink/55">
                      {a.fromPhp != null ? `+ ${formatCentavos(toCentavos(a.fromPhp))}` : 'no charge'}
                    </span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(chosenAddons[a.id])}
                    aria-label={a.label}
                    disabled={seeding}
                    onClick={() => toggleAddon(a.id)}
                    className={SWITCH_BUTTON}
                  >
                    <SwitchTrack on={Boolean(chosenAddons[a.id])} />
                  </button>
                </div>
              ))}
            {extras.map((x) => (
              <div key={`x-${x.id}`} className="flex min-h-[52px] items-center gap-3 border-t border-ink/10 first:border-t-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink">{x.label}</span>
                  <span className="block text-xs text-ink/55">
                    {x.line.free
                      ? 'no charge'
                      : x.line.basis === 'per_pax'
                        ? `+ ${formatCentavos(toCentavos(x.line.ratePhp))} per guest`
                        : x.line.basis === 'per_hour'
                          ? `+ ${formatCentavos(toCentavos(x.line.basePhp))}`
                          : `+ ${formatCentavos(toCentavos(x.line.flatPhp))}`}
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(extrasOn[x.id])}
                  aria-label={x.label}
                  onClick={() => setExtrasOn((on) => ({ ...on, [x.id]: !on[x.id] }))}
                  className={SWITCH_BUTTON}
                >
                  <SwitchTrack on={Boolean(extrasOn[x.id])} />
                </button>
              </div>
            ))}
          </div>
        </QuoteSection>
      ) : null}

      {/* ── 5 · GIFT — the Setnayan gift switch, the fee it is sized from, the ceiling, and the shop's own gifts ── */}
      <QuoteSection id="gift" title="Gift">
      <div className="space-y-2 border-b border-ink/10 p-4">
        {/* THE SETNAYAN GIFT, while the price is still being decided.
            Sits under the total because that is the number it is derived from
            and the number the supplier is looking at when they decide it.
            Renders ONLY when this booking will really be billed for it —
            `giftCopy` is null otherwise, and silence is the honest rendering of
            "no gift" (never "0 photos"). */}
        {/* WHAT THIS QUOTE WILL COST YOU, beside what it gives your couple.
            Owner 2026-09-15 on the gift: "show both." The fee is the other
            half of that sentence — a supplier pricing a job should see the
            money going out as well as the photos going in. */}
        {/*
          ONE BOX, ROWS INSIDE IT — the shape the approved prototype draws:

            <div class="rows">            ← one border, one radius, overflow hidden
              <div class="row">…fee…</div>
              <div class="row">…Papic…</div>
            </div>

          Each of these four carried its OWN border and `mt-3`, so the composer
          showed the owner FOUR bordered cards with gaps where he expected one
          box divided by hairlines. The row shape without its container is half
          the change, and from outside it reads as nothing having happened —
          the visual weight is all in the borders.

          ⚠ The container is HERE and not in `BookingFeeNotice` because two of
          its four children are not that component: the gift switch and the
          gift block are this file's own markup. The notice takes
          `framed={false}` so it can sit inside; every other surface mounts it
          standalone and is unchanged.

          ⚠ AND IT MUST NOT RENDER EMPTY. All four children can be null at once
          (no fee on this booking, no switch to answer, no gift, no ceiling) and
          a bordered box with nothing in it is a defect the old stack could not
          have — each card was its own `null`.
        */}
        {feeCopy || giftSwitch !== null || giftCopy || papicCopy ? (
          <div
            data-testid="quote-money-rows"
            className="mt-3 divide-y divide-ink/10 overflow-hidden rounded-2xl border"
            style={{ borderColor: 'var(--sn-line)', background: 'var(--sn-surface, #fff)' }}
          >
        <BookingFeeNotice disclosure={feeCopy} framed={false} />

        {/* THE SWITCH THIS QUOTE CARRIES (owner 2026-09-22 — "We want this
            working"). A REAL control: it is written onto the quote and
            `setnayan_gift_offered_on` reads it once the couple accepts
            (20271240324859), overriding the service card.

            🔑 Rendered only where there is a question to answer.
            `defaultQuoteSwitch` returns null on a waived fee, an imported
            client, a dark fee system or an unreadable ladder — and a switch
            over a gift that cannot exist is a control that does nothing. */}
        {giftSwitch !== null ? (
          <label
            id="quote-setnayan-gift-switch"
            data-testid="quote-setnayan-gift-switch"
            className="flex items-start gap-3 bg-mulberry-600/5 px-3 py-2.5"
          >
            <input
              type="checkbox"
              checked={giftSwitch}
              onChange={(e) => setGiftSwitch(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-mulberry-600"
            />
            <span className="min-w-0">
              {/* The words come from the lib, where the share is rendered from
                  its constant — this component must never know the rate. */}
              <span className="block text-sm font-semibold text-mulberry-600">
                {quoteGiftSwitchCopy(papicStanding).label}
              </span>
              <span className="mt-0.5 block text-xs text-ink/60">{quoteGiftSwitchCopy(papicStanding).detail}</span>
            </span>
          </label>
        ) : null}

        {giftCopy ? (
          <div
            data-testid="compose-setnayan-gift"
            className="bg-mulberry-600/5 px-3 py-2.5"
          >
            <p className="text-sm font-semibold text-mulberry-600">{giftCopy.headline}</p>
            <p className="mt-0.5 text-xs text-ink/60">{giftCopy.detail}</p>
          </div>
        ) : null}

        {/* THE MAXIMUM EXCLUSIVE PAPIC DEAL THIS BOOKING CAN CARRY.
            ⚖ Owner 2026-09-20: "the maximum additional papic service they can
            also purchase on top to offer that exclusive deal." Sits LAST
            because it either qualifies the gift block above it ("that is the
            most") or replaces it — measured 2026-09-20, ZERO live service cards
            have the gift switched on, so until now this whole area of the
            composer said nothing at all about Papic. */}
        <BookingFeeNotice
          testId="papic-quote-notice"
          disclosure={papicCopy}
          cta={papicCopy?.cta}
          framed={false}
        />
          </div>
        ) : null}
        {shopGifts ? (
          <QuoteShopGifts
            basis={shopGifts}
            totalCentavos={netPayable}
            codes={shopGiftCodes}
            onChange={setShopGiftCodes}
            buy={shopGiftsBuy}
            cardCount={cards.filter((c) => pickedCards[c.id]).length}
            // CHAT-31: the fee line above reads the SAME standing — a client who did not come from Setnayan carries
            // no fee, so the limit must not call the sized figure "its booking fee".
            feeNotCharged={feeStanding?.kind === 'not_sourced'}
          />
        ) : null}
      </div>
      </QuoteSection>
      {/* ── 6 · TRAVEL AND CREW MEAL ── */}
      <QuoteSection id="travel" title="Travel and crew meal">
      {/* Crew meal & transportation */}
      <div ref={waysRef} className="space-y-2 border-b border-ink/10 p-4">
        {wayUnsaid ? <p className="text-sm text-ink">{wayUnsaid}</p> : null}
        {coupleCrewProvider ? (
          <div className="flex items-center gap-2 rounded-lg border border-success-300/60 bg-success-100/40 px-3 py-2 text-xs text-success-700">
            ✓ The hosts booked <strong>{coupleCrewProvider}</strong> — your crew is covered.
          </div>
        ) : null}

        {/* Crew meal */}
        <div className="rounded-xl border border-ink/10 bg-white p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-ink/70">Crew meal</span>
            <select
              value={crew.mode ?? ''}
              onChange={(e) => setCrew({ ...crew, mode: e.target.value as Crew['mode'] })}
              aria-label="Crew meal handling"
              className={`${selectField} ml-auto`}
            >
              {crew.mode ? null : <option value="" disabled>Choose</option>}
              <option value="included">Included</option>
              <option value="charge">Charge</option>
              <option value="offset">Offset — client provides</option>
            </select>
          </div>
          {crew.mode === 'included' ? (
            <p className="mt-2 pl-1 text-xs text-ink/45">In the line price.</p>
          ) : !crew.mode ? null : (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink/60">
              <input
                type="number"
                min={0}
                value={crew.size || ''}
                onChange={(e) => setCrew({ ...crew, size: Number(e.target.value) || 0 })}
                aria-label="Crew size"
                className={`${numField} w-14`}
              />
              <span>crew · ₱</span>
              <input
                type="number"
                min={0}
                value={crew.perHeadPhp || ''}
                onChange={(e) => setCrew({ ...crew, perHeadPhp: Number(e.target.value) || 0 })}
                aria-label="Per head"
                className={`${numField} w-20`}
              />
              <span>/head</span>
              <span className={`ml-auto ${crew.mode === 'offset' ? 'text-success-700' : 'text-ink'}`}>
                {crew.mode === 'charge'
                  ? formatCentavos(crewChargeCentavos({ crew_meal_mode: 'charge', crew_size: crew.size, crew_per_head_centavos: toCentavos(crew.perHeadPhp) }))
                  : `credit ${formatCentavos(credit)} → final payment`}
              </span>
            </div>
          )}
        </div>

        {/* Transportation */}
        <div className="rounded-xl border border-ink/10 bg-white p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-ink/70">Transportation</span>
            <select
              value={transport.mode ?? ''}
              onChange={(e) => setTransport({ ...transport, mode: e.target.value as Transport['mode'] })}
              aria-label="Transportation handling"
              className={`${selectField} ml-auto`}
            >
              {transport.mode ? null : <option value="" disabled>Choose</option>}
              <option value="included">Included</option>
              <option value="flat">Flat fee</option>
              <option value="distance">By distance</option>
            </select>
          </div>
          {transport.mode === 'flat' ? (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink/60">
              ₱
              <input
                type="number"
                min={0}
                value={transport.flatPhp || ''}
                onChange={(e) => setTransport({ ...transport, flatPhp: Number(e.target.value) || 0 })}
                aria-label="Transport flat fee"
                className={`${numField} w-24`}
              />
              <span className="ml-auto text-ink">
                {formatCentavos(transportChargeCentavos({ transport_mode: 'flat', transport_flat_centavos: toCentavos(transport.flatPhp) }))}
              </span>
            </div>
          ) : transport.mode === 'distance' ? (
            <p className="mt-2 pl-1 text-xs text-ink/45">Quoted after site check.</p>
          ) : !transport.mode ? null : (
            <p className="mt-2 pl-1 text-xs text-ink/45">In the line price.</p>
          )}
        </div>
      </div>
      </QuoteSection>
      {/* ── 🏷 YOUR OFFER (owner 12 Nov: a section of its own, ABOVE Discount — offer first, then the typed discount).
          The shop's running Offer Maker offers that fit this quote, priced by the Offer Maker's own functions against
          ONLY the lines of the cards each one reaches; never automatic (prototype frame 6). Behind the shared lock:
          SHOWN, never hidden. ── */}
      {doors ? (
        <QuoteSection
          id="offer"
          title="Your offer"
          info="Never applied by itself — you pick it. Its % or ₱ comes off only the lines of the cards it reaches, % first, then ₱ off the rest. A lower first payment sets the plan's first payment; a gift is a Complimentary line."
        >
          <div className="space-y-2 px-4 py-3">
            {doors.offers.kind !== 'read' ? (
              doors.offers.kind === 'locked' ? (
                <div data-quote-offer-door="locked">
                  <LockedFeature
                    lock="offerMaker"
                    need={doors.offers.need}
                    lead={<Tag aria-hidden className="h-[18px] w-[18px] flex-none text-ink/55" strokeWidth={1.75} />}
                    line="Apply one of your offers to this quote"
                    data="quote-offer-lock"
                  />
                </div>
              ) : (
                <p role="status" className="text-xs text-ink/60" data-quote-offer-door="unread">
                  Couldn&rsquo;t load your offers just now — the quote works without one.
                </p>
              )
            ) : appliedOffer ? (
              <div className="flex items-center justify-between gap-2 text-sm text-ink/70" data-quote-offer-door="applied">
                <span className="min-w-0">
                  <span className="block text-ink">{appliedOffer.name}</span>
                  <span className="block text-[11px] text-terracotta-700" data-quote-offer-parts="">
                    {[partsWords(appliedOffer), offerReach].filter(Boolean).join(' · ') || 'your offer'}
                  </span>
                </span>
                <span className="flex flex-none items-center gap-1">
                  {appliedOffer.offPhp > 0 ? (
                    <span className="tabular-nums text-success-700" data-quote-offer-off="">
                      −{formatCentavos(toCentavos(appliedOffer.offPhp))}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => applyOffer(null)}
                    aria-label={`Take ${appliedOffer.name} off this quote`}
                    className="sn-press inline-flex min-h-11 items-center px-2 text-[13px] text-terracotta-700 underline"
                  >
                    Remove
                  </button>
                </span>
              </div>
            ) : offerFits.length > 0 ? (
              <div data-quote-offer-door="pick">
                <PickMenu
                  label="Apply an offer"
                  value=""
                  options={offerFits.map((f) => ({
                    key: f.id,
                    label: f.name,
                    hint: [
                      partsWords(f),
                      reachWords(f, cardName),
                      f.offPhp > 0 ? `−${formatCentavos(toCentavos(f.offPhp))} on this quote` : '',
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  }))}
                  onPick={(id) => applyOffer(id)}
                  buttonText={`Apply an offer · ${offerFits.length} ${offerFits.length === 1 ? 'fits' : 'fit'}`}
                  dataAttr="data-quote-offer-pick"
                  className="min-h-11 w-full"
                />
              </div>
            ) : offersWaiting.length > 0 ? null : (
              <p className="text-xs text-ink/55" data-quote-offer-door="none">
                {cardOfferId ? 'Your offer is already in the card discount.' : 'No running offer of yours fits this quote.'}
              </p>
            )}
            {offersWaiting.map((o) => (
              <p key={o.id} className="text-xs text-ink/55" data-quote-offer-waits="">
                {o.name.trim() || 'Your offer'} · counts once they pick the exact day.
              </p>
            ))}
          </div>
        </QuoteSection>
      ) : null}
      {/* ── 7 · DISCOUNT — the supplier's own ₱ figure, taken off AFTER the offer (owner 12 Nov) ── */}
      <QuoteSection id="discount" title="Discount">
      <div className="space-y-2 border-b border-ink/10 bg-cream/70 p-4">
        {/* PR-C — viewer-promo nudge: this inquiry arrived through a storyteller
            chapter whose accepted collab promised the audience rate below. The
            vendor enters the peso value as the Discount; the composed line is
            labeled "Viewer promo" so the couple's quote reflects the deal. */}
        {viewerPromo ? (
          <div className="rounded-lg border border-amber-300/60 bg-amber-50/70 px-3 py-2 text-xs text-ink/80">
            <span className="font-semibold text-ink">Viewer promo promised</span>
            {viewerPromo.creatorName ? (
              <> via {viewerPromo.creatorName}&rsquo;s chapter</>
            ) : null}
            : <span className="font-medium text-ink">{viewerPromo.terms}</span>.
            Enter the peso value below as the discount — it settles off-platform.
          </div>
        ) : null}
        <div className="flex items-center justify-between text-sm text-ink/60">
          <span className="min-w-0">
            <span className="block">{viewerPromo ? 'Discount · viewer promo' : 'Your discount'}</span>
            <span className="block text-[11px] text-ink/45">your own ₱ figure · comes off after the offer</span>
            {discountReason ? (
              <span data-testid="quote-discount-reason" className="block text-[11px] text-terracotta-700">
                {discountReason}
              </span>
            ) : null}
          </span>
          <span className="flex items-center gap-1">
            ₱
            <input
              type="number"
              min={0}
              step={500}
              value={discountPhp}
              onChange={(e) => {
                setDiscountPhp(Number(e.target.value) || 0);
                // A hand-edited figure is the supplier's, not the card's — the card's caption goes with it; the
                // supplier's own reason stays.
                if (reasonFromCard) {
                  setDiscountReason(null);
                  setReasonFromCard(false);
                  setCardOfferId(null);
                }
              }}
              aria-label="Discount"
              className={`${numField} w-24`}
            />
          </span>
        </div>
        {/* THE REASON — the couple reads it beside the discount (prototype "Discount · reason"). Nothing is filled
            in for them: no discount and no reason until the supplier gives one (owner 2026-10-14). */}
        {discountPhp > 0 && !viewerPromo ? (
          <label className="flex items-center justify-between gap-3 text-sm text-ink/60">
            <span>Why</span>
            <input
              type="text"
              maxLength={160}
              value={discountReason ?? ''}
              onChange={(e) => {
                setDiscountReason(e.target.value || null);
                setReasonFromCard(false);
              }}
              aria-label="Why you are giving a discount"
              data-quote-discount-why=""
              className={`${field} h-11 min-w-0 flex-1`}
            />
          </label>
        ) : null}
      </div>
      </QuoteSection>
      {/* ── 💸 WHAT IT COMES TO — Subtotal → the offer's named line (its reach) → Discount → Total (design 12 Nov). ── */}
      <QuoteSection id="sum" title="What it comes to">
      <div className="space-y-1.5 border-b border-ink/10 bg-cream/70 p-4" data-quote-sum="">
        <div className="flex items-baseline justify-between text-sm text-ink/60">
          <span>Subtotal</span>
          <span className="font-serif tabular-nums">{formatCentavos(subtotal)}</span>
        </div>
        {appliedOffer && subtotal - afterOffer > 0 ? (
          <div className="flex items-baseline justify-between gap-2 text-sm text-ink/60" data-quote-sum-offer="">
            <span className="min-w-0">
              {appliedOffer.name}
              <span className="ml-1 text-[11px] text-terracotta-700">· {offerReach ?? 'your offer'}</span>
            </span>
            <span className="tabular-nums text-success-700">−{formatCentavos(subtotal - afterOffer)}</span>
          </div>
        ) : null}
        {discountOff > 0 ? (
          <div className="flex items-baseline justify-between text-sm text-ink/60" data-quote-sum-discount="">
            <span>{viewerPromo ? 'Viewer promo' : 'Discount'}</span>
            <span className="tabular-nums text-success-700">−{formatCentavos(discountOff)}</span>
          </div>
        ) : null}
        <div className="flex items-baseline justify-between border-t border-ink/15 pt-2">
          <span className="text-sm font-medium text-ink">Total</span>
          <span className="font-serif text-2xl text-ink tabular-nums">{formatCentavos(gross)}</span>
        </div>
        {credit > 0 ? (
          <>
            <div className="flex items-baseline justify-between text-xs text-success-700">
              <span>Crew-meal credit → final payment</span>
              <span className="tabular-nums">−{formatCentavos(credit)}</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-ink">Net payable</span>
              <span className="font-serif text-lg text-ink tabular-nums">{formatCentavos(netPayable)}</span>
            </div>
          </>
        ) : null}
      </div>
      </QuoteSection>
      {/* ── 8 · PAYMENT SCHEDULE ── */}
      <QuoteSection
        id="plan"
        title="Payment schedule"
        info={`The first payment is what the hosts pay to lock the date. The final balance always settles the plan to ₱0${credit > 0 ? '; the crew-meal credit comes off it first' : ''}. Pick a plan, or edit the rows to make it Custom.`}
      >
      {/* Payment schedule — self-balancing, pays to ₱0 (§ 8) */}
      <div className="space-y-2 border-b border-ink/10 p-4">
        <div className="flex items-center justify-between">
          <span className="sr-only">Payment schedule</span>
          {schedule.over_by_centavos > 0 ? (
            <span className="text-[11px] font-medium text-warn-900">
              over by {formatCentavos(schedule.over_by_centavos)} — trim a payment
            </span>
          ) : schedule.credit_over_centavos > 0 ? (
            <span className="text-[11px] font-medium text-warn-900">
              credit exceeds the balance — lower a payment
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success-700">
              ✓ balances to ₱0
            </span>
          )}
        </div>

        {/* HOW THEY PAY — the prototype's three plans as ONE dropdown; the plan's own rows below stay editable. */}
        <div className="flex flex-wrap items-center justify-between gap-2" data-quote-plan="">
          <span className="text-sm text-ink/70">How they pay</span>
          {/* A preset that contradicts the applied offer's first payment is greyed, its reason beside it (design 12 Nov);
              "Custom" = the rows below as the supplier set them — the Final balance stays auto. */}
          <PickMenu
            label="How they pay"
            value={planPresetOf() ?? PLAN_CUSTOM}
            options={[
              ...PLAN_PRESETS.map((p) => {
                const clash = presetClash(offerFirst);
                return { key: p.key, label: p.label, ...(clash ? { disabledNote: clash } : {}) };
              }),
              { key: PLAN_CUSTOM, label: 'Custom', hint: 'type each payment' },
            ]}
            buttonText={planWords()}
            onPick={applyPlanPreset}
            dataAttr="data-quote-plan-pick"
            className="min-h-11"
          />
        </div>

        {cardTerms ? (
          <p data-testid="quote-card-terms" className="text-[11px] text-ink/55">
            From your card: {cardTerms}
          </p>
        ) : null}

        {installments.map((r, i) => {
          const resolved = schedule.installments[i];
          const isDown = i === 0;
          return (
            <div key={r.key} className="rounded-xl border border-ink/10 bg-white p-2.5">
              <div className="flex items-center gap-2">
                {isDown ? (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-terracotta/50 bg-terracotta/10 px-2 py-0.5 text-[10px] font-medium text-terracotta-700">
                    🔒 locks
                  </span>
                ) : null}
                {isDown && offerFirst ? (
                  <span className="whitespace-nowrap rounded-full bg-terracotta/10 px-2 py-0.5 text-[10px] font-medium text-terracotta-700" data-quote-first-from-offer="">
                    from offer
                  </span>
                ) : null}
                <input
                  type="text"
                  value={r.label}
                  onChange={(e) => patchInstallment(r.key, { label: e.target.value })}
                  aria-label="Payment name"
                  className="min-h-11 min-w-0 flex-1 border-none bg-transparent text-sm text-ink focus:outline-none"
                />
                {r.kind === 'percent' ? (
                  <span className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={r.percent ?? 0}
                      onChange={(e) => patchInstallment(r.key, { percent: Number(e.target.value) || 0 })}
                      aria-label="Percent of total"
                      className={`${numField} w-16`}
                    />
                    <span className="text-xs text-ink/50">%</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-ink/50">
                    ₱
                    {/* `step` DEFAULTS TO 1 ON type="number", so without this
                        the field declares itself invalid for exactly the
                        centavo amounts the ₱/% toggle and "Add payment" now
                        put into it — and a supplier could not type ₱1,999.95
                        at all. The resolver keeps centavos; the control has to
                        admit them. */}
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={r.amountPhp ?? 0}
                      onChange={(e) => patchInstallment(r.key, { amountPhp: Number(e.target.value) || 0 })}
                      aria-label="Payment amount"
                      className={`${numField} w-24`}
                    />
                  </span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    // Centavo-exact: a 15% row on a centavo-bearing total is
                    // ₱1,999.95, and rounding it to ₱2,000 on a ₱/% tap moved
                    // 5 centavos of a real contract.
                    patchInstallment(r.key, r.kind === 'percent' ? { kind: 'fixed', amountPhp: centavosToPesos(resolved?.raw_centavos ?? 0) } : { kind: 'percent', percent: r.percent ?? 0 })
                  }
                  aria-label="Toggle peso / percent"
                  title={r.kind === 'percent' ? 'Switch to a fixed peso amount' : 'Switch to a percent of the total'}
                  className="rounded-md border border-ink/15 px-1.5 py-0.5 text-[11px] text-ink/60 hover:border-terracotta"
                >
                  {/* Shows the unit a tap SWITCHES TO, not the one already
                      shown next to the input — that was the double "%": a
                      percent row read "20 %" from the input's own suffix,
                      then a second "%" right after it on this button, which
                      read as the same fact printed twice rather than as a
                      control (owner screenshot 2026-09-11). */}
                  {r.kind === 'percent' ? '₱' : '%'}
                </button>
                {!isDown ? (
                  <button
                    type="button"
                    onClick={() => removeInstallment(r.key)}
                    aria-label="Remove payment"
                    className="px-1 text-sm text-ink/40 hover:text-danger-700"
                  >
                    ✕
                  </button>
                ) : null}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-dashed border-ink/10 pl-1 pt-2 text-xs text-ink/60">
                <select
                  value={r.due}
                  onChange={(e) => patchInstallment(r.key, { due: e.target.value as InstallmentDue })}
                  aria-label="Due timing"
                  className={selectField}
                >
                  {DUE_OPTIONS.map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </select>
                {r.due === 'before_event' ? (
                  <>
                    <input
                      type="number"
                      min={0}
                      value={r.offsetDays}
                      onChange={(e) => patchInstallment(r.key, { offsetDays: Number(e.target.value) || 0 })}
                      aria-label="Days before event"
                      className={`${numField} w-14`}
                    />
                    <span>days before</span>
                  </>
                ) : null}
                <span className="ml-auto flex items-center gap-2 tabular-nums">
                  {resolved && resolved.credit_applied_centavos > 0 ? (
                    <span className="text-success-700">−{formatCentavos(resolved.credit_applied_centavos)} credit</span>
                  ) : null}
                  <strong className="font-serif text-sm text-ink">
                    {formatCentavos(resolved?.amount_centavos ?? 0)}
                  </strong>
                </span>
              </div>
            </div>
          );
        })}

        {/* Auto "Final balance" — the resolver's remainder row (pays to ₱0). */}
        {autoRow ? (
          <div className="rounded-xl border border-terracotta/30 bg-terracotta/[0.04] p-2.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-terracotta/50 bg-terracotta/10 px-2 py-0.5 text-[10px] font-medium text-terracotta-700">
                ✦ auto
              </span>
              <span className="min-w-0 flex-1 text-sm text-ink/70">{autoBalanceMeta.label}</span>
              <span className="flex items-center gap-2 tabular-nums">
                {autoRow.credit_applied_centavos > 0 ? (
                  <span className="text-xs text-success-700">−{formatCentavos(autoRow.credit_applied_centavos)} credit</span>
                ) : null}
                <strong className="font-serif text-base text-ink">{formatCentavos(autoRow.amount_centavos)}</strong>
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-dashed border-ink/10 pl-1 pt-2 text-xs text-ink/60">
              <select
                value={autoBalanceMeta.due}
                onChange={(e) => setAutoBalanceMeta((m) => ({ ...m, due: e.target.value as InstallmentDue }))}
                aria-label="Final balance due timing"
                className={selectField}
              >
                {DUE_OPTIONS.map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
              {autoBalanceMeta.due === 'before_event' ? (
                <>
                  <input
                    type="number"
                    min={0}
                    value={autoBalanceMeta.offsetDays}
                    onChange={(e) => setAutoBalanceMeta((m) => ({ ...m, offsetDays: Number(e.target.value) || 0 }))}
                    aria-label="Days before event"
                    className={`${numField} w-14`}
                  />
                  <span>days before</span>
                </>
              ) : null}
              <span className="ml-auto text-ink/45">covers the remainder</span>
            </div>
          </div>
        ) : null}

        {passedPlanDays ? (
          <p className="text-sn-base text-warn-800" data-quote-plan-passed="">
            {passedPlanDays}
          </p>
        ) : null}

        <button
          type="button"
          onClick={addPayment}
          disabled={!autoRow || autoRow.amount_centavos <= 0}
          className="rounded-full border border-dashed border-terracotta/60 px-3 py-1 text-xs text-terracotta-700 enabled:hover:border-terracotta disabled:cursor-not-allowed disabled:opacity-40"
        >
          + Add payment · splits the balance
        </button>
      </div>
      </QuoteSection>
      {/* ── 9 · PAYMENT METHOD — ONE multi-pick PickMenu over the shop's OWN published methods (v113 step 9; no
          hard-coded GCash/BDO/Cash). Untick all to fall back to every approved method, as before. ── */}
      <QuoteSection id="methods" title="Payment method">
      <div className="space-y-2 px-4 py-3" data-quote-methods="">
        <span className={lbl}>Accepted payment methods</span>
        {paymentMethods.length === 0 ? (
          <p className="text-xs text-ink/55">
            No published payment methods yet. Add BDO / GCash / Maya details in your dashboard settings —
            the hosts will pay you directly, off-platform.
          </p>
        ) : (
          <>
            <PickMenu
              label="Accepted payment methods"
              value={paymentMethods.find((m) => selectedMethods[m.id])?.id ?? ''}
              picked={paymentMethods.filter((m) => selectedMethods[m.id]).map((m) => m.id)}
              options={paymentMethods.map((m) => ({
                key: m.id,
                label: m.label,
                hint: `${METHOD_TYPE_LABEL[m.methodType]}${m.publishable ? '' : ' · pending review'}`,
              }))}
              onPick={(id) => setSelectedMethods((s) => ({ ...s, [id]: !s[id] }))}
              buttonText={
                paymentMethods.filter((m) => selectedMethods[m.id]).map((m) => m.label).join(', ') ||
                'Every approved method'
              }
              doneButton
              dataAttr="data-quote-methods-pick"
              className="min-h-11 w-full"
            />
            <p className="text-[11px] text-ink/45">
              Only the methods you tick show on this quote&rsquo;s &ldquo;how to pay.&rdquo; Untick all to fall
              back to every approved method.
            </p>
            <p className="text-sn-sm text-ink/70">{QUOTE_PAY_DETAILS_LATER.shop}</p>
          </>
        )}
      </div>
      </QuoteSection>
      {/* ── 10 · QUOTE EFFECTIVITY ── */}
      <QuoteSection id="effectivity" title="Quote effectivity">
      <div className="space-y-3 px-4 py-3">
          {/* 📅 VALID UNTIL (2026-11-09, "no lifetime quotation"): the one shared picker — 7 / 14 / 30 days / Pick a date,
              none preselected, a choice past the event not offered; required to send (the server refuses blank). */}
          <div
            ref={validRowRef}
            className={`block space-y-1 rounded-xl ${sendGate(validUntil).ready ? '' : 'bg-terracotta/[0.08] p-2'}`}
            data-quote-good-for=""
            data-quote-valid-required={sendGate(validUntil).ready ? 'set' : 'required'}
          >
            {!sendGate(validUntil).ready ? (
              <p className="text-xs font-medium text-terracotta-700" role={validNudge > 0 ? 'alert' : undefined}>
                {validNudge > 0 ? 'Required to send — set a date first' : sendGate(validUntil).caption}
              </p>
            ) : null}
            <ValidUntilPicker
              todayIso={todayIso}
              eventDate={eventDate}
              initial={validUntil || null}
              onChange={(v) => setValidUntil(v ?? '')}
            />
          </div>
        <label className="block space-y-1">
          <span className={lbl}>Note to the hosts (optional)</span>
          <textarea
            rows={2}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="A short message that appears above the quote."
            className={`${field} w-full resize-y`}
          />
        </label>
        {/* SAVE THIS QUOTE — reuse it next time ("Start from · a saved quote"). Saves the prices and terms, never this
            couple: no name, no count, no date (lib/saved-quote.ts). */}
        <div className="flex flex-wrap items-center gap-2 border-t border-ink/10 pt-3" data-quote-save="">
          {saveName === null ? (
            <>
              <span className="min-w-0 flex-1 text-sm text-ink/70">
                {saveState === 'saved'
                  ? 'Saved — it is in Start from now.'
                  : saveState === 'failed'
                    ? 'That did not save. Nothing changed — try again.'
                    : 'Save this quote · reuse it next time'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSaveName(title.trim() || cardTitle || '');
                  setSaveState('idle');
                }}
                className="sn-press inline-flex min-h-11 items-center rounded-full border border-ink/15 px-4 text-sm text-ink hover:border-ink/40"
              >
                Save
              </button>
            </>
          ) : (
            <>
              <input
                type="text"
                maxLength={120}
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                aria-label="Name this saved quote"
                placeholder="Name it"
                className={`${field} h-11 min-w-0 flex-1`}
              />
              <button
                type="button"
                onClick={saveQuote}
                disabled={saving || !saveName.trim()}
                className="sn-press inline-flex min-h-11 items-center rounded-full border border-ink/15 px-4 text-sm font-medium text-ink hover:border-ink/40 disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setSaveName(null)}
                className="inline-flex min-h-11 items-center rounded-full px-3 text-sm text-ink/60"
              >
                Not now
              </button>
            </>
          )}
        </div>
      </div>
      </QuoteSection>

      {/* AS THEY SEE IT — the couple's own quote card, drawn from this draft with the card's own lines component
          (`QuoteCardLines`, shared with the conversation). Nothing is sent by looking. */}
      <div className="border-b border-ink/10 px-4 py-3" data-quote-as-they-see="">
        <button
          type="button"
          onClick={() => setAsTheySee((v) => !v)}
          aria-expanded={asTheySee}
          className="sn-press inline-flex min-h-11 items-center rounded-full border border-ink/15 px-4 text-sm text-ink hover:border-ink/40"
        >
          {asTheySee ? 'Hide what they see' : 'As they see it'}
        </button>
        {asTheySee ? (
          <div className="mt-3 flex justify-center">
            {/* no-card-ok: this IS the couple's quote card (the stream's own frame), reproduced so the supplier sees it as they will. */}
            <div className="w-full max-w-[92%] rounded-xl border border-terracotta/40 bg-terracotta/[0.06] p-3"> {/* no-card-ok: the couple's quote card, as they see it */}
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-terracotta">📄 Quote</p>
              <p className="mt-1 text-sm font-semibold text-ink">{title.trim() || cardTitle || 'Your quote'}</p>
              <p className="text-sm text-ink/70">
                {netPayable > 0 ? formatCentavos(netPayable) : 'Price on request'} · {PROPOSAL_STATUS_LABEL.sent}
              </p>
              <QuoteCardLines items={lineItems} />
              {/* The couple's own buttons, from the same rule their card reads (`quoteCardState`) — drawn, not live. */}
              <div className="mt-2 flex flex-wrap items-center gap-2 opacity-60" aria-hidden>
                <span className="inline-flex h-9 items-center rounded-lg bg-mulberry px-4 text-sm font-medium text-cream">
                  {coupleCard.primary.label}
                </span>
                {coupleCard.offerCounter ? (
                  <span className="inline-flex h-9 items-center rounded-lg border border-mulberry/40 px-4 text-sm font-medium text-mulberry"> {/* no-card-ok: a drawn copy of the couple's Counter-offer pill */}
                    Counter-offer
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* ── 11 · TOTAL + SAVE + SEND, PINNED (v113 step 11). The total that used to head the quote ("What they pay you")
          rides the bar; Save is the shipped "Save this quote · reuse it next time" (it opens its name field above);
          Send is the ONE SubmitButton — the couple still reviews and accepts. "₱X to lock" is INVENTED and not built.
          Sticky to the scrolling page, above the thumb row (safe area included). ── */}
      {/* What Send does — said above the bar, beside the way out of the quote (the bar keeps v113's three). */}
      <div className="space-y-2 px-4 pt-3" data-quote-send-note="">
        {/*
          🔴 THIS SAID "accepting just adds it to their plan" AND THAT IS
          BACKWARDS. Owner, 2026-09-18: *"Plan should only fill at lock. not
          when accepted. accepting it allows the user to test different builds
          properly"* — combinations of different suppliers, compared before any
          of them is committed.

          The shipped behaviour already agreed with him and this one sentence
          did not: `respond_vendor_proposal` upserts `event_vendors` at status
          `shortlisted`, and `event_vendor_line_items` stays empty until Lock.
          Measured on the platform's first real quote — accepted 06:46, budget
          line items 0.

          🔑 A supplier reading the old line would tell a couple their quote was
          "in the plan" the moment it was accepted, and it is not. Nothing was
          broken except what we said about it.
        */}
        <p className="text-xs text-ink/55">
          The quote appears in this chat. The hosts review and accept it —
          accepting shortlists you at this price so they can compare
          combinations of suppliers. It books nothing and pays nothing; their
          plan fills only when they Lock.
        </p>
        <button
          type="button"
          onClick={closePanel}
          aria-label="Cancel, send nothing"
          className="inline-flex h-11 items-center rounded-xl border border-ink/15 px-4 text-sm text-ink/70 hover:border-ink/40"
        >
          Cancel
        </button>
      </div>
      {/* Total · Save · Send quote — drawn into <body> and fixed to the screen's foot (`QuotePinnedBar`): a `sticky` bar
          stuck to the chat tool panel's 55dvh scroll box and floated mid-page (live, 12 Nov 2026). Portaled, so each
          control names the form (`form={formId}`) — outside the form's DOM, an unnamed Send would post nothing. */}
      <QuotePinnedBar formRef={formRef}>
        <NotThroughInBar />
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1" data-quote-answer="">
            <span className="block text-[11px] text-ink/55">Total</span>
            <b className="block truncate font-serif text-lg font-semibold tabular-nums text-ink">{formatCentavos(netPayable)}</b>
          </span>
          <button
            type="button"
            form={formId}
            onClick={() => {
              setSaveName(title.trim() || cardTitle || '');
              setSaveState('idle');
            }}
            className="sn-press inline-flex min-h-11 shrink-0 items-center rounded-full border border-ink/15 px-4 text-sm text-ink hover:border-ink/40"
          >
            Save
          </button>
          {/* 📅 SEND WAITS FOR VALID UNTIL (9 Nov "no lifetime quotation"; design 12 Nov): dimmed until it is set, and an
              early press shakes the row and says why — the server refuses a blank one regardless (`validUntilRefusal`). */}
          {guestCountMissing ? (
            <button
              type="button"
              form={formId}
              onClick={nudgeGuestCount}
              aria-describedby={`${formId}-pax-why`}
              data-quote-send="needs-guest-count"
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-mulberry px-5 text-sm font-semibold text-cream opacity-45"
            >
              Send quote
              <span id={`${formId}-pax-why`} className="sr-only">
                No guest count yet — set Bill at least first
              </span>
            </button>
          ) : wayUnsaid ? (
            <button
              type="button"
              form={formId}
              onClick={() => waysRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              aria-describedby={`${formId}-ways-why`}
              data-quote-send="needs-a-number"
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-mulberry px-5 text-sm font-semibold text-cream opacity-45"
            >
              Send quote
              <span id={`${formId}-ways-why`} className="sr-only">
                {wayUnsaid}
              </span>
            </button>
          ) : sendGate(validUntil).ready ? (
            <SubmitButton
              form={formId}
              pendingLabel="Sending…"
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-mulberry px-5 text-sm font-semibold text-cream hover:bg-mulberry-600"
            >
              Send quote
            </SubmitButton>
          ) : (
            <button
              type="button"
              form={formId}
              onClick={nudgeValidUntil}
              aria-describedby={`${formId}-valid-why`}
              data-quote-send="dim"
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-mulberry px-5 text-sm font-semibold text-cream opacity-45"
            >
              Send quote
              <span id={`${formId}-valid-why`} className="sr-only">
                Set Valid until first — it is required to send
              </span>
            </button>
          )}
        </div>
      </QuotePinnedBar>
    </NotThroughForm>
    </div>
  );
}
