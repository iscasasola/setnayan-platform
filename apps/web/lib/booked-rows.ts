/**
 * booked-rows.ts — WHAT THE BOOKED BODY DRAWS (owner 2026-10-07; corpus
 * `SUPPLIERS_BUILD_PLAN_2026-10-07_fable.md` § PR4; the prototype's Booked
 * mode in `prototypes/suppliers_page_2026-10-07_fable.html`).
 *
 *   Waiting for their yes     the couple asked, the supplier has not answered:
 *                             nothing opens — Nudge · Chat · Withdraw
 *   Booked                    one row each, the ONE next step, and behind a tap
 *                             what they feed across the event and the verbs
 *
 * ── NOTHING HERE IS A NEW STATE ────────────────────────────────────────────
 * This module only RE-SHAPES three answers that already ship:
 *
 *   booked · asked     `teamRows` (`lib/your-team-rows.ts`) — the one place the
 *                      handshake becomes a row. "Waiting for their yes" is its
 *                      `asked` group: couple asks, supplier agrees.
 *   the plan           `computeStepper` (`lib/vendor-service-payment-schedules`)
 *                      over the supplier's own payment plan, frozen at booking
 *                      (`event_vendor_payment_plan`) — the next instalment
 *                      that is still due.
 *   the money          `buildBudgetList` (`lib/budget-page-view.ts`) over the
 *                      one resolver — agreed · paid · owed · the dated payments
 *                      still owed. A budget line item REPLACES a supplier's
 *                      headline there; this module never totals anything.
 *   the words          `cardVerbWords` (`lib/supplier-card-verbs.ts`) — a verb
 *                      says and wears the same thing on a Find card and here.
 *
 * ── A REFUSED MONEY READ IS NOT "NOTHING DUE" ──────────────────────────────
 * `moneyKnown: false` (the supplier group of the ledger did not answer) makes
 * a priced row say that its payments could not be checked. It never says
 * "Paid in full", never names an amount and never offers "Pay" as if something
 * were known to be due.
 *
 * Pure: no React, no I/O, no clock of its own (`now` is a parameter).
 */
import { formatPhp } from '@/lib/php';
import { keysForGroup, suggestedChapters } from '@/lib/trade-chapters';
import type { DefaultChapterKey } from '@/lib/schedule';
import { waitingDueWords } from './payment-day-waits';
import { priceToday } from './price-summary';
import { timesMarkLine, timesMarkOf, type ScheduleMarkFacts } from './supplier-schedule-marks';
import { bookedTimesLines, type BookedTimesLine, type OwnClocks } from './supplier-own-times';
import { lockRequestFuseLabel } from './lock-request-state';
import { cardVerbWords, type CardVerbKey } from './supplier-card-verbs';
import { initialsOf, type SupplierRow } from './budget-page-view';
import { PAYMENTS_NOT_TRACKED } from './registered-after';
import type { PlanProgress } from './vendor-service-payment-schedules';
import { BOOK_PAYMENT_REFUSED, BOOK_STATUS_PAY, type TeamRow, type TeamRowTone } from './your-team-rows';
import { canInviteSupplier } from './supplier-invite-eligibility';
import { dateChangeAnswerLine, dateChangeWhen, type DateChangeView } from './date-change';
import { VENUE_GROUPS, needWhereCount, supplierWhere, type CoveredGroup, type SupplierWhere, type WhereChapter } from './supplier-where';
import { correctionsDetail, correctionsMark, type SupplierCorrections } from './supplier-corrections';

/** What the page knows about one supplier besides their team row. */
export type BookedFacts = {
  /** `event_vendors.vendor_id`. */
  vendorId: string;
  /** The plan group they are booked in (`PLAN_GROUPS[].id`), when placed. */
  groupId: string | null;
  /** The couple added them themselves — they have no shop on Setnayan. */
  own: boolean;
  /** Their shop on Setnayan (`event_vendors.marketplace_vendor_id`), or null. */
  shopId: string | null;
  /** The agreed price NOW, in pesos. Null = no price recorded. */
  pricePhp: number | null;
  /** Their conversation with the couple, when one exists. */
  threadId: string | null;
  /** Money has already moved on this booking (`bookingMoneyMoved`). */
  moneyMoved: boolean;
  /** Deadline of an outstanding ask (`event_vendors.lock_request_expires_at`). */
  lockRequestExpiresAt: string | null;
  /** 📍 The in-house groups this booking also brings ("Catering" with Seda) — `lib/supplier-where.ts`. */
  covered?: readonly CoveredGroup[];
  /** 📍 The in-house groups whose chapters the host changed (`event_vendors.covered_where`). */
  coveredWhere?: Readonly<Record<string, readonly string[]>> | null;
  /**
   * ✏️ What the supplier corrected at the claim door, taken when the couple approved them (`lib/supplier-corrections.ts`,
   * DECISION_LOG 2026-11-07). Present only for the inviting couple; absent = nothing to mark.
   */
  corrections?: SupplierCorrections | null;
  /** The package they were booked with. Given to a host only: the package's page is the hosts' own. */
  packageBookingId?: string | null;
  /** One line of a package that is booked now: it goes with its package, never by itself. */
  inPackage?: boolean;
};

type VerbTone = ReturnType<typeof cardVerbWords>['tone'];

/** A verb the Booked body draws. The first eight are the Find card's own. */
export type BookedVerbKey =
  | Extract<CardVerbKey, 'set_price' | 'pay' | 'payments' | 'record' | 'chat' | 'workspace' | 'nudge' | 'withdraw'>
  /** After the day — the shipped review door (`teamRowOf`'s `review` action). */
  | 'review'
  /** Take a booking back before any money has moved (`cancelBookingAsHost`). */
  | 'cancel'
  /** Money has moved: the shipped door is the dispute, never a delete. */
  | 'dispute';

export type BookedVerb = {
  key: BookedVerbKey;
  label: string;
  tone: VerbTone;
  main?: boolean;
  quiet?: boolean;
  /**
   * The SHORT word on its tile (owner 2026-10-30, "i was hoping this would be a single row" → ONE row of equal tiles:
   * Pay · Chat · Workspace · Report/Cancel). Only where the full word would not fit a fifth of a phone: the tile says
   * "Cancel" / "Report", and `label` stays the button's accessible name ("Cancel booking", "Report a problem").
   */
  tile?: string;
};

/** The three words the Find card does not have. */
const OWN_WORDS: Record<'review' | 'cancel' | 'dispute', { label: string; tone: VerbTone; tile?: string }> = {
  review: { label: 'Review', tone: 'brand' },
  cancel: { label: 'Cancel booking', tone: 'danger', tile: 'Cancel' },
  // The disputes door. NOT "Request refund": Setnayan pays no money back (owner
  // 2026-10-08, "there is no refund. only virtual credits") — a couple and their
  // supplier settle between them, and Setnayan referees the dispute. The words are
  // "Report a problem" (owner 2026-10-14, DECISION_LOG 🧾), the same as the shared
  // workspace door (`DisputeLinkButton`) — one name for one flow.
  dispute: { label: 'Report a problem', tone: 'warn', tile: 'Report' },
};

/**
 * Every MAIN button is terracotta (owner 2026-10-12, look call 1 — the Find
 * card's own `verb()` in `lib/supplier-card-verbs.ts` does the same); a verb
 * that is not the row's main keeps its table colour.
 */
const verb = (key: BookedVerbKey, opts: { main?: boolean; quiet?: boolean } = {}): BookedVerb => ({
  key,
  ...(key === 'review' || key === 'cancel' || key === 'dispute' ? OWN_WORDS[key] : cardVerbWords(key)),
  ...(opts.main ? { main: true, tone: 'brand' as VerbTone } : {}),
  ...(opts.quiet ? { quiet: true } : {}),
});

/** The sentence after "Next:" — or the paid-in-full line that replaces it. */
export type BookedNext =
  /** No price recorded: the buffer cannot count them. */
  | { kind: 'set_price' }
  /**
   * A payment is still owed — the next instalment of the supplier's plan, or a
   * dated line on the ledger. `amountPhp` / `dueDate` are `null` when the plan
   * itself has not resolved one (a share of a total nobody has set, a date
   * hanging on an event day not yet picked) — never guessed.
   */
  | {
      kind: 'due';
      label: string;
      amountPhp: number | null;
      dueDate: string | null;
      /** Open again because the shop gave the money back. */
      toAgree?: true;
      /**
       * The due date has passed — the SAME test the Pay sheet's rows use (`priceSummaryOf`: due and
       * `due_date < priceToday()`), so the row says "was due" exactly when the sheet does (batch-5 walk).
       */
      late: boolean;
    }
  /** Everything agreed has been paid. */
  | { kind: 'paid_in_full'; paidPhp: number }
  /** A sentence that already ships (`teamRowOf`), or the refused-read line. */
  | { kind: 'said'; text: string; needsYou: boolean };

export type BookedRow = {
  vendorId: string;
  name: string;
  /** 🛡 Owner 2026-11-16 (36d74d48): the row says "not yet verified" (the shipped `NotYetVerifiedThreadLine`). */
  notYetVerified: boolean;
  papersRenewing: boolean;
  initials: string;
  logoUrl: string | null;
  /** The category's label ("Reception"). Null when it has none. */
  service: string | null;
  groupId: string | null;
  own: boolean;
  pill: { text: string; tone: TeamRowTone };
  next: BookedNext;
  /** A price is recorded for them. */
  priced: boolean;
  /**
   * What the ledger holds for them — agreed · paid · still owed, in pesos.
   * `null` = unknown: the supplier read was refused, or the ledger has no
   * agreed line for them (a booked supplier with no price). Never 0 for either.
   */
  money: { agreedPhp: number; paidPhp: number; owedPhp: number } | null;
  /** "Used across your event" — where this booking feeds the rest of the app. */
  feeds: readonly string[];
  /** The room-size line — only a venue's row has one (`roomLineFor`). */
  room: RoomLine | null;
  /** The couple asked their suppliers to move the date, and this is theirs. */
  dateAsk: DateAsk | null;
  /** "On site from 8:00 AM · Ingress & setup · from your Schedule" — the Schedule's moment, never a copy. */
  callTime: BookedCallTime | null;
  /**
   * 🕕 THE TWO TIMES, TWO NAMES (owner, DECISION_LOG 16 Nov "SCHEDULE MODEL"; drawing event_pages_today_doors):
   * "Crew call 11:00 AM" (the supplier's own `call_clock`) · "On site from 1:00 PM · arrives 12:00 PM · done 10:00 PM"
   * (the earliest moment YOU tagged them on, then their own arrive/done) — or "No times yet" · "On site from 2:30 PM,
   * from the moments you tagged them on" (`bookedTimesLines`). Null = nobody asked (no lines, never "No times yet").
   */
  times?: BookedTimesLine[] | null;
  /**
   * ✅ The supplier pressed Confirm my times / Seen (`lib/supplier-schedule-marks.ts`, audit G6). `null` = not asked or
   * nothing pressed (no line); `unread` = the read was refused (said, never "not confirmed").
   */
  timesMark?: { kind: 'mark'; line: string; confirmed: boolean } | { kind: 'unread' } | null;
  /** The payment plan's rows, as the Pay sheet holds them (one source) — drawn when the row opens. */
  plan: BookedPlan;
  /**
   * 📍 WHERE they go — the chapters they work (owner 2026-11-01, `lib/supplier-where.ts`). `null` = not drawn (the
   * viewer cannot read the Schedule).
   */
  where: SupplierWhere | null;
  /**
   * 📖 "Which chapters will they serve?" starts here (owner 2026-11-04, prototype frame 5): the event's chapters this
   * trade usually serves (`service_categories.default_chapters`, lib/trade-chapters.ts). Empty = no suggestion.
   */
  suggestWhere: string[];
  verbs: BookedVerb[];
  threadId: string | null;
  /** Set = the row says "See the package". Null for a supplier booked on their own, and for anybody but a host. */
  packageBookingId: string | null;
  /**
   * 🔗 Not on Setnayan yet (`canInviteSupplier`: no shop, `marketplace_vendor_id` null) — the Team row is the ONE door to
   * their claim link (plan "Sync: … Move its door to the Team row. Until they join, the host enters their times.").
   */
  invite: boolean;
  /**
   * ♡ After the day, for a HOST (never a coordinator) and a booked shop on Setnayan: the service this booking names
   * and whether they already keep it as a favorite (owner 2026-11-06, prototype §E). Absent = no heart.
   * Decided by `offerHostFavorites` (lib/favorites.server.ts) in `BookedSlot`.
   */
  favorite?: { shopId: string; serviceId: string | null; on: boolean } | null;
  /**
   * ✏️ "Name updated by the supplier" — the mark and the ⓘ's lines (`correctionsMark` / `correctionsDetail`). Null =
   * nothing the supplier corrected (or a viewer who is not the inviting couple).
   */
  updated: { mark: string; detail: string[] } | null;
};

/**
 * 📅 THE CALL TIME, FROM THE SCHEDULE (owner 2026-10-27, "call times live in the Schedule"; the approved Booked Team
 * row: *"Call time 10:00 AM · Bride & groom prep · from your Schedule"*). `set` = the earliest moment the supplier is
 * tagged on (`earliestTaggedBlock`, the one rule) · `none` = on no moment yet · `unread` = the Schedule read was
 * refused — never drawn as "no call time".
 */
export type BookedCallTime =
  | { kind: 'set'; clock: string; moment: string }
  | { kind: 'none' }
  | { kind: 'unread' };

/** One instalment, as the Team row's fold draws it. */
export type BookedPlanRow = {
  label: string;
  /** Null = the plan has not resolved an amount (a share of a total nobody set) — never guessed. */
  amountPhp: number | null;
  dueDate: string | null;
  /** "30 days before the event" while it waits for the event's day (`waitingDueWords`). */
  waits?: string | null;
  /** Paid once, and open again because the shop gave the money back. */
  toAgree?: true;
  /** paid = they confirmed it · pending = recorded, waiting on them · due = still to pay. */
  state: 'paid' | 'pending' | 'due';
  /** The instalment the Next line names. */
  next: boolean;
  late: boolean;
};

/**
 * THE PAYMENT PLAN ON THE TEAM ROW — the SAME rows the Pay sheet opens on (`readBookedPlans` → `computeStepper`, the
 * supplier's own plan frozen at booking), so the row, its Pay sheet and the Budget's Next line read one source.
 *   plan     the supplier's plan (`estimated` = Setnayan's pencilled-in 50/50, said so)
 *   ledger   no plan, but the Budget ledger knows what was paid and what is still dated as owed
 *   unread   neither could be read — said, never drawn as "nothing to pay"
 *   null     nothing to show (no price yet, or nothing dated)
 */
export type BookedPlan =
  | { kind: 'plan'; rows: BookedPlanRow[]; estimated: boolean }
  | { kind: 'ledger'; rows: BookedPlanRow[] }
  | { kind: 'unread' }
  | null;

export type WaitingRow = {
  vendorId: string;
  name: string;
  /** 🛡 Owner 2026-11-16 (36d74d48): the row says "not yet verified" (the shipped `NotYetVerifiedThreadLine`). */
  notYetVerified: boolean;
  papersRenewing: boolean;
  initials: string;
  logoUrl: string | null;
  service: string | null;
  /** The price they were asked at, in pesos. Null = none recorded. */
  pricePhp: number | null;
  /** "3 days left to answer" — the DB's own deadline, or null when it has none. */
  fuse: string | null;
  verbs: BookedVerb[];
  threadId: string | null;
};

export type BookedView = {
  waiting: WaitingRow[];
  booked: BookedRow[];
  /** Booked suppliers with no price recorded. `null` = this seat reads no money, so neither "no price" nor "every price set". */
  unpriced: number | null;
  /** 📍 Booked suppliers on no chapter yet, while the event has chapters ("· 2 need a chapter"). */
  needWhere: number;
};

/** The pill, the sub line and the line under a waiting row — the prototype's words. */
export const WAITING_HEADING = 'Waiting for their yes';
/** 📦 Book's first status (owner 2026-11-17, Q10) — the same words as the team row's (`BOOK_STATUS_ASKED`). */
export const WAITING_PILL = 'Waiting for their answer';
export const WAITING_UNTIL = 'no payments · no shared details · not on their calendar';
/** The ⓘ beside the heading. A waived fee is a completed handshake too. */
export const WAITING_INFO =
  'Booking is a handshake: you ask, they agree. Until the supplier says yes on Setnayan there is no payment record, no shared details and nothing on their calendar. Their yes opens everything for your event.';
/**
 * K2 (owner 2026-11-12, "Yes, build it"): every row under Booked IS booked, and the pinned row already says
 * "Booked", so the plain green "Booked" pill is not drawn. A pill is drawn only when it says something else
 * ("Payment not received", a warn state). Waiting for their yes keeps its own pill.
 */
export function pillSaysMore(pill: { text: string; tone: TeamRowTone }): boolean {
  // 📦 Book's statuses are each drawn now (owner 2026-11-17, drawing v15: "Booked ✓" on every booked row) — only the
  // retired plain "Booked" word stays hidden, should an old row still carry it.
  return !(pill.tone === 'ok' && pill.text === 'Booked');
}
/**
 * 🧾 ONE SAYING PER FACT (owner's phone, 2 Dec 2026: every row said "Waiting for your first payment" twice — the Next
 * line named the payment, the pill said it again; drawing S1 draws one line). The first-payment pill stands down while
 * the row's Next line already speaks of that payment (a dated instalment, the price to set, or the same words); every
 * other pill — refused, under review, paid — still shows.
 */
export function bookedPillShows(pill: { text: string; tone: TeamRowTone }, next: BookedNext): boolean {
  if (!pillSaysMore(pill)) return false;
  if (pill.text !== BOOK_STATUS_PAY) return true;
  if (next.kind === 'due' || next.kind === 'set_price') return false;
  return !(next.kind === 'said' && next.text === pill.text);
}
export const BOOKED_EMPTY = 'Nothing booked yet — book from Find or from your build.';
/** 🔁 Plain words (owner's phone, 2 Dec 2026: "set the price so your buffer can count" was unclear) — what to do, and why,
 *  in words a host uses: the row has no agreed price yet, so the budget cannot count it. The open card's button is
 *  "Set price" (`cardVerbWords`). */
export const NEXT_SET_PRICE = 'add their price so your budget counts it';
/** A seat without Budget & payments: what a booking costs and what is due are the hosts', and never read as "no price". */
export const NEXT_WITH_THE_HOSTS = 'payments are with the hosts';
/** The supplier group of the ledger did not answer. Never "nothing due". */
export const NEXT_MONEY_UNREAD = 'we couldn’t check your payments';

/**
 * WHERE A BOOKING FEEDS THE REST OF THE EVENT — a static map by plan group
 * (owner 2026-10-07: *"once they have locked vendors. this data can be used
 * across the event."*). The prototype's `FEEDS`, keyed by the shipped plan
 * group ids. A group with no entry feeds the Schedule, as drawn.
 */
const FEEDS: Readonly<Record<string, readonly string[]>> = {
  reception_venue: ['Event Hub · venue & city', 'Seat plan · room size', 'Schedule'],
  ceremony_venue: ['Event Hub · ceremony', 'Schedule'],
  catering: ['Guests · headcount', 'Budget'],
  photography: ['Papic & Stories', 'Schedule'],
  coordinator: ['Schedule · they write their part', 'Chats'],
  stylist: ['Mood board', 'Seat plan · table sizes'],
  live_band: ['Schedule · program'],
  host_mc: ['Schedule · program'],
  hair_makeup: ['Schedule · call time'],
  cake: ['Schedule'],
  bridal_car: ['Schedule · travel'],
  guest_shuttle: ['Guests · pick-up'],
  invitations_stationery: ['Guests · invites'],
  photobooth: ['Papic'],
  lights_sound: ['Schedule'],
};
const FEEDS_DEFAULT: readonly string[] = ['Schedule'];

export function feedsFor(groupId: string | null): readonly string[] {
  return (groupId && FEEDS[groupId]) || FEEDS_DEFAULT;
}

/**
 * The verbs of a booked row, main first: the step's verb · Your record (theirs
 * to keep) · Chat · Workspace · the way out.
 */
function bookedVerbs(args: {
  main: BookedVerb;
  own: boolean;
  priced: boolean;
  thread: boolean;
  moneyMoved: boolean;
  inPackage: boolean;
}): BookedVerb[] {
  const out: BookedVerb[] = [args.main];
  if (args.own && args.priced) out.push(verb('record'));
  if (args.thread) out.push(verb('chat'));
  out.push(verb('workspace'));
  // Hard delete only before a payment; after one the shipped door is the dispute.
  // A line of a booked package has "See the package" instead: the package is released on its own page.
  if (args.moneyMoved || !args.inPackage) out.push(verb(args.moneyMoved ? 'dispute' : 'cancel'));
  return out;
}

function bookedRowOf(
  team: TeamRow,
  f: BookedFacts,
  money: SupplierRow | null,
  moneyKnown: boolean,
  plan: PlanProgress | null,
  extra: {
    rooms: ReadonlyMap<string, RoomSizeAnswer> | null | undefined;
    dateChange: DateChangeView | null;
    now: Date | undefined;
    callTimes: ReadonlyMap<string, TaggedMoment> | null | undefined;
    marks: ReadonlyMap<string, ScheduleMarkFacts> | null | undefined;
    crewCalls?: ReadonlyMap<string, OwnClocks> | null | undefined;
    plansKnown: boolean;
    moneyHidden: boolean;
    chapters: readonly WhereChapter[] | null | undefined;
    venues: ReadonlyMap<string, string>;
    tradeChapters: ReadonlyMap<string, readonly DefaultChapterKey[]> | null | undefined;
  },
): BookedRow {
  const thread = f.threadId !== null;
  // A budget line item stands in place of the headline, so an agreed figure on
  // the ledger is a price too — the couple itemised instead of typing a total.
  // 📦 A line of a booked package is priced on the package's main line: no price is asked for here.
  const priced = team.inPackage === true || f.pricePhp != null || (money !== null && !money.noAgreedTotal && money.agreedPhp > 0);
  const base = {
    vendorId: team.vendorId,
    name: team.name,
    notYetVerified: team.notYetVerified,
    papersRenewing: team.papersRenewing,
    // The Budget page's own two letters for a supplier ("Seda Vertis North" →
    // SV) — one circle for one supplier on both screens, as the prototype draws it.
    initials: initialsOf(team.name),
    logoUrl: team.logoUrl,
    service: team.service,
    groupId: f.groupId,
    own: f.own,
    pill: extra.moneyHidden && team.pill.text === BOOK_STATUS_PAY ? { text: 'Booked', tone: 'ok' as const } : team.pill,
    priced,
    money: money ? { agreedPhp: money.agreedPhp, paidPhp: money.paidPhp, owedPhp: money.owedPhp } : null,
    feeds: feedsFor(f.groupId),
    updated: updatedOf(f.corrections),
    room: roomLineFor(f, extra.rooms),
    dateAsk: dateAskFor(extra.dateChange, team.vendorId, extra.now),
    callTime: callTimeFor(extra.callTimes, team.vendorId),
    timesMark: timesMarkFor(extra.marks, f.shopId),
    times: timesFor(callTimeFor(extra.callTimes, team.vendorId), extra.crewCalls, f.shopId),
    plan: team.registeredAfter ? null : planFor(plan, extra.plansKnown, money, moneyKnown, priced, extra.now),
    where:
      extra.chapters === undefined
        ? null
        : supplierWhere({
            vendorId: team.vendorId,
            groupId: f.groupId,
            booked: true,
            chapters: extra.chapters,
            venues: extra.venues,
            covered: f.covered,
            coveredWhere: f.coveredWhere,
          }),
    suggestWhere: extra.chapters ? suggestedChapters(extra.chapters, keysForGroup(f.groupId, extra.tradeChapters)) : [],
    threadId: f.threadId,
    packageBookingId: f.packageBookingId ?? null,
    invite: canInviteSupplier({ marketplace_vendor_id: f.shopId }),
  };
  const withVerbs = (next: BookedNext, main: BookedVerb): BookedRow => ({
    ...base,
    next,
    // A payment on the ledger is money moved too, whichever screen recorded it.
    verbs: bookedVerbs({
      main,
      own: f.own,
      priced,
      thread,
      moneyMoved: f.moneyMoved || (money !== null && money.paidPhp > 0),
      inPackage: f.inPackage ?? false,
    }),
  });
  const said = (text: string, needsYou: boolean): BookedNext => ({ kind: 'said', text, needsYou });
  // One clock for the row and its Pay sheet: Manila's day, from the `now` the caller hands in.
  const today = priceToday(extra.now ?? new Date());
  const isLate = (dueDate: string | null) => dueDate !== null && dueDate.slice(0, 10) < today;

  // After the day — the review window, exactly as `teamRowOf` decided it.
  if (team.action?.kind === 'review') return withVerbs(said(team.next, true), verb('review', { main: true }));
  // 🤝 Registered after the event: no payment is the next step, whatever plan or price stands on the row.
  if (team.registeredAfter) return withVerbs(said(PAYMENTS_NOT_TRACKED, false), verb('payments', { main: true, quiet: true }));
  if (extra.moneyHidden) return withVerbs(said(NEXT_WITH_THE_HOSTS, false), verb('payments', { main: true, quiet: true }));
  if (!priced) return withVerbs({ kind: 'set_price' }, verb('set_price', { main: true }));

  // The shipped first-payment step (`depositStepOf`, through `teamRowOf`).
  const step = team.action?.kind ?? null;
  // "Payment not received" — the supplier said it never arrived. Send it again.
  // Read by its WORDS, not its tone: since 2026-11-17 a first payment still due is a warn pill too
  // ("Waiting for your first payment"), and it must keep its dated instalment line below.
  if (step === 'pay' && team.pill.text === BOOK_PAYMENT_REFUSED) return withVerbs(said(team.next, true), verb('pay', { main: true }));

  // Their plan's next instalment still due. (One waiting on their confirmation
  // is their turn, not the couple's — the next DUE one is the couple's step.)
  //
  // 🛑 NOT THE PENCILLED-IN 50/50. When the supplier sent no plan Setnayan seeds
  // an ESTIMATED split (`is_default_seeded`), and a booking that locked through
  // a quote carries its real schedule in the accepted quote instead
  // (`paymentScheduleSource`, lib/accepted-quote-terms.ts) — so an estimated
  // instalment here could name an amount nobody agreed. It is skipped: the row
  // then says the shipped sentence and the payment door states the amount.
  const instalment = plan && plan.isDefaultSeeded !== true ? (plan.steps?.find((s) => s.state === 'due') ?? null) : null;
  if (instalment) {
    return withVerbs(
      { kind: 'due', label: instalment.label, amountPhp: instalment.amount_php, dueDate: instalment.due_date, late: isLate(instalment.due_date), ...(instalment.to_agree_since ? { toAgree: true as const } : {}) },
      verb('pay', { main: true }),
    );
  }
  // The ledger did not answer: nothing more about their payments is known.
  if (!moneyKnown) return withVerbs(said(NEXT_MONEY_UNREAD, false), verb('payments', { main: true, quiet: true }));

  const due = money?.dues[0] ?? null;
  if (due) {
    return withVerbs(
      { kind: 'due', label: due.label, amountPhp: due.amountPhp, dueDate: due.dueDate, late: isLate(due.dueDate) },
      verb('pay', { main: true }),
    );
  }
  if (step === 'pay') return withVerbs(said(team.next, true), verb('pay', { main: true }));
  // A refused deposit read, or a payment waiting on the supplier's confirmation.
  if (step === 'check' || team.next !== NOTHING_ALL_SET) {
    return withVerbs(said(team.next, false), verb('payments', { main: true, quiet: true }));
  }
  // Money is owed with no date on it: the payment door is the next step.
  // Never "all set" while something is still to pay (walk, 1 Jan 2027): a host would miss it.
  if (money !== null && money.owedPhp > 0) return withVerbs(said(`${formatPhp(money.owedPhp)} still to pay`, false), verb('pay', { main: true }));
  if (money !== null && money.agreedPhp > 0) {
    return withVerbs({ kind: 'paid_in_full', paidPhp: money.paidPhp }, verb('payments', { main: true, quiet: true }));
  }
  return withVerbs(said(team.next, false), verb('payments', { main: true, quiet: true }));
}

/** The row's "updated by the supplier" mark, from the corrections the approval kept. */
function updatedOf(c: SupplierCorrections | null | undefined): BookedRow['updated'] {
  const mark = correctionsMark(c);
  return mark ? { mark, detail: correctionsDetail(c) } : null;
}

/** `teamRowOf`'s own closing sentence — read, never re-typed in a component. */
const NOTHING_ALL_SET = 'nothing — all set';

function waitingRowOf(team: TeamRow, f: BookedFacts, now: Date | undefined): WaitingRow {
  const thread = f.threadId !== null;
  return {
    vendorId: team.vendorId,
    name: team.name,
    notYetVerified: team.notYetVerified,
    papersRenewing: team.papersRenewing,
    initials: initialsOf(team.name),
    logoUrl: team.logoUrl,
    service: team.service,
    pricePhp: f.pricePhp,
    fuse: lockRequestFuseLabel(f.lockRequestExpiresAt, now),
    // Nothing opens until they agree: chase, talk, or take it back.
    verbs: [...(thread ? [verb('nudge'), verb('chat')] : []), verb('withdraw')],
    threadId: f.threadId,
  };
}

/**
 * The Booked body, from the page's own rows.
 *
 * `rows` is `teamRows(...)` — every group; only `asked` and `booked` are drawn
 * here (a supplier the couple is still deciding on lives in Find). `money` is
 * `buildBudgetList(...).suppliers`: `null` = the read was refused. `plans` is
 * each booked supplier's payment plan with its payments folded in; `null` =
 * that read was refused, and the rows then say only what the ledger knows.
 */
export function bookedView(args: {
  rows: readonly TeamRow[];
  facts: readonly BookedFacts[];
  money: readonly SupplierRow[] | null;
  /** The person looking has no Budget & payments on this event (`isDelegateWithoutArea(viewer, 'budget')`). */
  moneyHidden?: boolean;
  plans?: ReadonlyMap<string, PlanProgress> | null;
  /**
   * `readBookedRoomSizes` — each booked venue's stated room size. `null` = that
   * read was refused; `undefined` = nobody asked (no room line is drawn).
   */
  rooms?: ReadonlyMap<string, RoomSizeAnswer> | null;
  /** The event's OPEN date-change request (`readOpenDateChange`), when there is one. */
  dateChange?: DateChangeView | null;
  /**
   * Each booked supplier's call time — the earliest Schedule moment they are tagged on (`bookedCallTimes`).
   * `null` = the Schedule read was refused; `undefined` = nobody asked (no call-time line is drawn).
   */
  callTimes?: ReadonlyMap<string, TaggedMoment> | null;
  /**
   * ✅ Seen / Confirm my times by shop (`readScheduleMarks`). `null` = refused; `undefined` = nobody asked (no line).
   */
  marks?: ReadonlyMap<string, ScheduleMarkFacts> | null;
  /**
   * 🕕 Each booked shop's own call / arrive / done ('HH:MM') by SHOP (`readCrewCalls`). `null` = refused; `undefined` =
   * not asked.
   */
  crewCalls?: ReadonlyMap<string, OwnClocks> | null;
  /**
   * 📍 The event's chapters with who is on each (`readBookedSchedule`). `null` = the Schedule read was refused;
   * `undefined` = nobody asked (no Where is drawn).
   */
  chapters?: readonly WhereChapter[] | null;
  /** 📖 Each coarse category's default chapters (`readTradeChapters`); `null`/`undefined` = no suggestion. */
  tradeChapters?: ReadonlyMap<string, readonly DefaultChapterKey[]> | null;
  now?: Date;
}): BookedView {
  const factsById = new Map(args.facts.map((f) => [f.vendorId, f]));
  const moneyById = new Map((args.money ?? []).map((m) => [m.vendorId, m]));
  const moneyKnown = args.money !== null;
  const fallback = (vendorId: string): BookedFacts => ({
    vendorId,
    groupId: null,
    own: false,
    shopId: null,
    pricePhp: null,
    threadId: null,
    moneyMoved: false,
    lockRequestExpiresAt: null,
  });
  const waiting: WaitingRow[] = [];
  const booked: BookedRow[] = [];
  // Each booked VENUE's name, by its booking — a chapter with no venue typed takes the venue that picked it.
  const venues = new Map<string, string>(
    args.rows.flatMap((r) => {
      const g = factsById.get(r.vendorId)?.groupId;
      return r.group === 'booked' && g && VENUE_GROUPS.has(g) ? [[r.vendorId, r.name] as const] : [];
    }),
  );
  for (const r of args.rows) {
    const f = factsById.get(r.vendorId) ?? fallback(r.vendorId);
    if (r.group === 'asked') waiting.push(waitingRowOf(r, f, args.now));
    else if (r.group === 'booked') {
      booked.push(
        bookedRowOf(r, f, moneyById.get(r.vendorId) ?? null, moneyKnown, args.plans?.get(r.vendorId) ?? null, {
          rooms: args.rooms,
          dateChange: args.dateChange ?? null,
          now: args.now,
          callTimes: args.callTimes,
          marks: args.marks,
          crewCalls: args.crewCalls,
          plansKnown: args.plans !== null,
          moneyHidden: args.moneyHidden === true,
          chapters: args.chapters,
          venues,
          tradeChapters: args.tradeChapters,
        }),
      );
    }
  }
  return { waiting, booked, unpriced: args.moneyHidden === true ? null : booked.filter((b) => !b.priced).length, needWhere: needWhereCount(booked.map((b) => b.where)) };
}

// ═══════════════════════════════════════════════════════════════════════════
// THE ROOM SIZE — only a venue has one
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Owner 2026-10-07: *"ceremony and reception and accomodation has size"* — no
 * other category gets a size line. The shipped plan group ids.
 */
export const ROOM_SIZE_GROUPS: ReadonlySet<string> = new Set(['reception_venue', 'ceremony_venue', 'accommodation']);
/** The one group whose size the seat plan starts from (`lib/venue-room-size.ts`). */
const SEAT_PLAN_GROUP = 'reception_venue';

/** What one supplier's shop answered: a size, or that it holds none. */
export type RoomSizeAnswer = { widthM: number; lengthM: number } | 'not_sent';

export type RoomLine =
  | { kind: 'sent'; widthM: number; lengthM: number; seatPlan: boolean }
  /** `canAsk`: they are on Setnayan and there is a conversation to ask in. */
  | { kind: 'not_sent'; canAsk: boolean }
  /** The read was refused, or their shop did not answer. Never "not sent". */
  | { kind: 'unread' };

/** The one line "Ask them" posts in the couple's conversation with the venue. */
export const ROOM_SIZE_ASK = 'Could you send the room size (width × length)? Our seat plan needs it.';

export function roomLineFor(
  f: Pick<BookedFacts, 'vendorId' | 'groupId' | 'shopId' | 'threadId'>,
  rooms: ReadonlyMap<string, RoomSizeAnswer> | null | undefined,
): RoomLine | null {
  if (rooms === undefined || !f.groupId || !ROOM_SIZE_GROUPS.has(f.groupId)) return null;
  // A venue the couple added themselves has no shop to state a size on.
  if (f.shopId === null) return { kind: 'not_sent', canAsk: false };
  if (rooms === null) return { kind: 'unread' };
  const answer = rooms.get(f.vendorId);
  if (answer === undefined) return { kind: 'unread' };
  if (answer === 'not_sent') return { kind: 'not_sent', canAsk: f.threadId !== null };
  return { kind: 'sent', widthM: answer.widthM, lengthM: answer.lengthM, seatPlan: f.groupId === SEAT_PLAN_GROUP };
}

// ═══════════════════════════════════════════════════════════════════════════
// A PENDING DATE CHANGE — also said on the supplier's own row
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Owner 2026-10-10 (ruling 10): a pending date change also shows on the
 * Suppliers page. The request, its answers and its words are the shipped ones
 * (`lib/date-change.ts`, the Home doorway's own sentences) — this only finds
 * the supplier the row is about.
 */
export type DateAsk = {
  /** "Saturday, July 6, 2030" — the date the couple asked to move to. */
  when: string;
  /** "Deciding · 2 days left" · "Can move to the new date" · … */
  line: string;
  /** They have not answered yet. */
  waiting: boolean;
};

export function dateAskFor(view: DateChangeView | null, vendorId: string, now: Date | undefined): DateAsk | null {
  if (!view) return null;
  const s = view.suppliers.find((x) => x.eventVendorIds.includes(vendorId));
  if (!s) return null;
  return {
    when: dateChangeWhen(view.proposedDate, view.proposedPrecision),
    line: dateChangeAnswerLine(s, (now ?? new Date()).getTime()),
    waiting: s.answer === 'asked',
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// THE CALL TIME AND THE PAYMENT PLAN — what an opened Team row shows
// ═══════════════════════════════════════════════════════════════════════════

/** A supplier's call-time moment, as read from the Schedule. `startAt` is the venue's wall clock in a UTC column. */
export type TaggedMoment = { startAt: string; label: string };

/**
 * "8:00 AM" — the time AS IT IS WRITTEN ON THE SCHEDULE. `start_at` holds the venue's wall clock inside a UTC column
 * (`formatBlockTime`'s rule, `lib/schedule.ts`), so it is read back in UTC, never converted into a zone.
 */
export function bookedClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ');
}

/** ✅ The Team row's "Times confirmed · Nov 2" / "Seen · Nov 2" — keyed by the booking's SHOP (marks are per shop). */
export function timesMarkFor(
  marks: ReadonlyMap<string, ScheduleMarkFacts> | null | undefined,
  shopId: string | null,
): NonNullable<BookedRow['timesMark']> | null {
  if (marks === undefined || !shopId) return null;
  if (marks === null) return { kind: 'unread' };
  const mark = timesMarkOf(marks.get(shopId));
  return mark ? { kind: 'mark', line: timesMarkLine(mark), confirmed: mark.word !== 'Seen' } : null;
}

/**
 * 🕕 The Team row's two times (`bookedTimesLines`) — the supplier's own clocks keyed by the booking's SHOP, beside the
 * earliest moment the couple tagged them on. Null = the Schedule was not asked (no lines at all).
 */
export function timesFor(
  callTime: BookedCallTime | null,
  crewCalls: ReadonlyMap<string, OwnClocks> | null | undefined,
  shopId: string | null,
): BookedTimesLine[] | null {
  if (callTime === null && crewCalls === undefined) return null;
  const own: OwnClocks | null | 'unread' = crewCalls === null ? 'unread' : shopId && crewCalls ? (crewCalls.get(shopId) ?? null) : null;
  const tagged = callTime === null || callTime.kind === 'none' ? null : callTime.kind === 'unread' ? 'unread' : callTime.clock;
  return bookedTimesLines(own, tagged);
}

export function callTimeFor(
  callTimes: ReadonlyMap<string, TaggedMoment> | null | undefined,
  vendorId: string,
): BookedCallTime | null {
  if (callTimes === undefined) return null;
  if (callTimes === null) return { kind: 'unread' };
  const m = callTimes.get(vendorId);
  if (!m) return { kind: 'none' };
  const clock = bookedClock(m.startAt);
  return clock ? { kind: 'set', clock, moment: m.label } : { kind: 'none' };
}

export function planFor(
  plan: PlanProgress | null,
  plansKnown: boolean,
  money: SupplierRow | null,
  moneyKnown: boolean,
  priced: boolean,
  now: Date | undefined,
): BookedPlan {
  const today = priceToday(now ?? new Date());
  const late = (d: string | null) => d !== null && d.slice(0, 10) < today;
  const steps = plan?.steps ?? null;
  if (steps && steps.length > 0) {
    const nextSeq = steps.find((s) => s.state === 'due')?.seq ?? null;
    return {
      kind: 'plan',
      estimated: plan?.isDefaultSeeded === true,
      rows: steps.map((s) => ({
        label: s.label,
        amountPhp: s.amount_php,
        dueDate: s.due_date,
        waits: waitingDueWords(s),
        ...(s.to_agree_since ? { toAgree: true as const } : {}),
        state: s.state,
        next: s.seq === nextSeq,
        late: s.state === 'due' && late(s.due_date),
      })),
    };
  }
  if (!priced) return null;
  // No plan of theirs: what the Budget ledger holds — the money handed over, then each dated payment still owed.
  if (money) {
    const rows: BookedPlanRow[] = [];
    if (money.paidPhp > 0) rows.push({ label: 'Paid so far', amountPhp: money.paidPhp, dueDate: null, state: 'paid', next: false, late: false });
    money.dues.forEach((d, i) =>
      rows.push({ label: d.label, amountPhp: d.amountPhp, dueDate: d.dueDate, state: 'due', next: i === 0, late: late(d.dueDate) }),
    );
    return rows.length > 0 ? { kind: 'ledger', rows } : null;
  }
  // Neither the plan nor the ledger answered — say so; a refused read is never "nothing to pay".
  if (!plansKnown || !moneyKnown) return { kind: 'unread' };
  return null;
}
