/**
 * my-list.ts — THE RULES OF MY LIST, the Suppliers cart (owner 3 Dec 2026, "Approve it"; DECISION_LOG 2026-12-03
 * "OWNER APPROVED"; drawing `prototypes/suppliers_simplest_2026-12-02/` S7 · E1 · E4).
 *
 *   Photo & Video 4                                   [Compare]
 *     Alon Films       🔒 Pay the reservation fee        ★  ›
 *     Habi Photo Co.   Quote in · ₱…                      ☆  ›
 *     Lente Co.        Asked · waiting                    ☆  ›
 *   Florist 2
 *     Hardin Florals   Not asked yet                      ★  ›
 *   Booked 3 · Casa Verde, Hain Catering…
 *   1 not asked yet                     [Ask your set for a quote]
 *
 * Pure: no React, no database. It decides NOTHING about money — an amount on a line is the quote the standing already
 * carries (`lib/supplier-standing.ts`, the one ladder), the set's total is the shell's tally (`lib/suppliers-shell.ts`),
 * and "booked" is the bench's own `isBookedView` (`BOOKED_EVENT_VENDOR_STATUSES` underneath). Every rule here is run
 * by `my-list.test.ts`.
 */
import { WORKED_YOUR_EVENT } from './registered-after';
import type { ShortlistFolder, ShortlistVendor } from './shortlist-taxonomy';
import type { SupplierStanding } from './supplier-standing';
import { isBookedView } from './booked-status';
import { THREAD_STAGE_LABEL } from './vendor-thread-stage';
import { isUnavailableOnDate } from './bench-card-actions';
import { askEndedOf, askLine, coupleAskEndedLine } from './booking-ask-words';
import type { LockRequestState } from './lock-request-state';
import { routes } from './routes';
import { formatPhp, formatPhpRounded } from './php';
import type { HomeMoneyRead } from './home-facts';

/** A refused money read on the Suppliers tab: said, never ₱0. */
export const TO_PAY_UNREAD = 'Couldn’t read what’s to pay';
import { formatCount } from './format-number';
import { leftLine } from './left-supplier';
import type { ClaimStanding } from './claim-access-asks';
import { JOINED_NOT_LET_IN_LINE, JOINED_WAITING_LINE, joinedLine, ownRecordLine, type InviteStatusByVendorId } from './supplier-invite-status';
import { BOOK_STATUS_NO_PRICE } from './your-team-rows';

/** Where one supplier stands, as the cart says it — one per row, in this order of weight. */
export type ListState = 'booked' | 'to_pay' | 'quote_in' | 'asked' | 'said_no' | 'not_asked';

/** The drawing's colour per state, as a JOB (the component maps each to a token): orange = pay now · green = a
 *  quote is in · amber = waiting · grey = not asked. */
export const LIST_STATE_TONE: Readonly<Record<ListState, 'pay' | 'good' | 'wait' | 'quiet'>> = {
  to_pay: 'pay',
  quote_in: 'good',
  asked: 'wait',
  said_no: 'quiet',
  not_asked: 'quiet',
  booked: 'good',
};

export type ListRow = {
  /** They joined and stand at the door: the row opens the hosts' answer, not their own record of them. */
  waitsForYou?: true;
  vendorId: string;
  name: string;
  photoUrl: string | null;
  tile: string;
  /** The plan group a ★ is kept under (`event_build_picks.plan_group_id`). Null → this row cannot carry a ★. */
  planGroupId: string | null;
  state: ListState;
  /** The one status line ("Quote in · ₱12,000", "Not asked yet"). */
  line: string;
  /** In the set (★). A locked deal or a booking is in the set already and cannot be taken out (the README's Q5). */
  starred: boolean;
  starLocked: boolean;
  /** Where a press goes: the card while nobody asked, the chat once asked, the Pay page while a fee waits. */
  href: string;
  /** The marketplace shop — what Ask for a quote writes to. Null for a supplier added by hand (no shop to ask). */
  marketplaceVendorId: string | null;
  /** The chat — where the row's unread count is read from (the bench's own `benchUnreadFrom`). */
  threadId: string | null;
  /** Their chat, whatever `href` leads to: a booked row's `href` is its next payment, never "Open chat". */
  chatHref?: string | null;
  /** The supplier's calendar says they are taken on the date: "Taken on Dec 12" under the line (calendar truth). */
  takenOn: string | null;
  /** A supplier the couple added by hand: where their claim link stands (`supplierInviteStatus`). `unread` = the read
   *  failed — said, never drawn as no link. Null → not a self-added row, or no link sent. */
  link: { key: string; line: string; tone: 'warn' | 'danger' | 'ok' } | 'unread' | null;
  /** A self-added supplier: what the couple typed is their record, not a booking (owner 2026-10-10). */
  ownRecord: string | null;
  /** No shop on Setnayan, and a payment is logged: the row still opens the hosts’ record. */
  ownPaid?: boolean;
  /** Their quote, when one is in (`quoteOf`) — the figure S8 and the set strip read; null = no quote yet. */
  quotePhp: number | null;
};

export type ListGroup = { tile: string; label: string; rows: ListRow[] };

export type MyListView = {
  /** Categories with a supplier still in play, in the bench's own order. */
  groups: ListGroup[];
  /** The Booked row at the end: every booked supplier, by name. */
  booked: ListRow[];
  /** Everyone on the list (the switch's badge). */
  count: number;
  /** Who the checkout asks: the ★ ones not asked yet, or — with no ★ yet — everyone not asked yet (Q4). */
  askTargets: ListRow[];
  /** Is there a set yet (any ★, a booking counts)? */
  hasSet: boolean;
};

/** The words — the drawing's, said once. */
export const LIST_WORDS = {
  notAsked: 'Not asked yet',
  /** They asked, then withdrew it: asking again is the same press as a first ask. */
  takenBack: 'Taken back · ask again',
  asked: 'Asked · waiting',
  /** ✍ Live walk M13 (9 Dec 2026): the supplier ACCEPTED the inquiry (`chat_threads.inquiry_status`) — their answer
   *  is said, never "Asked · waiting" as if they had not. */
  /** A line of a package that was asked for: the ask is the package's. */
  askedInPackage: (name: string) => `${name} · Asked`,
  /** The supplier declined the inquiry. Their chat, where the row leads, has "See similar suppliers". */
  saidNo: 'They said no · look for another',
  askAccepted: 'Said yes · waiting for their quote',
  quoteIn: 'Quote in',
  toPay: 'Pay the reservation fee',
  /** 💸 Money is owed, and it is not the reservation fee (paid, or none is due now). */
  stillToPay: 'Booked · still to pay',
  booked: THREAD_STAGE_LABEL.booked,
  bookedNoPrice: BOOK_STATUS_NO_PRICE,
  /** They joined through the hosts' link and stand at the door: the hosts' yes is next. */
  waitsForYou: 'Waiting for your yes',
  /** 🤝 Registered after the event (`lib/registered-after.ts`). */
  worked: WORKED_YOUR_EVENT,
  leaveReview: 'Leave a review',
  askSet: 'Ask your set for a quote',
  askAll: 'Ask both for a quote',
  noSet: 'Star one per category to build your set.',
  noPrices: 'No prices yet',
  unread: 'Couldn’t read',
  estimate: 'estimate',
  takenThatDay: 'Booked that day',
  empty: 'Your list is empty',
  emptyLine: 'Add the service cards you like. Then ask them for a quote in one press.',
  emptyNobodyListed: 'Add the suppliers you already have.',
  goFind: 'Go to the Find',
} as const;

/** The quote amount the standing carries — the stage segment's own figure, never computed here. */
export function quoteOf(standing: SupplierStanding | null | undefined): number | null {
  for (const s of standing?.segments ?? []) if (s.kind === 'stage' && s.stage === 'quoted') return s.amountPhp;
  return null;
}

function quotedIn(standing: SupplierStanding | null | undefined): boolean {
  if (standing?.needsYou) return true;
  return (standing?.segments ?? []).some((s) => s.kind === 'stage' && s.stage === 'quoted');
}

/** One supplier's state. Booking outranks a fee due; a fee due outranks a quote; a quote outranks a wait. */
export function listStateOf(args: {
  v: Pick<ShortlistVendor, 'status' | 'threadId'> & { inquiryStatus?: string | null };
  standing: SupplierStanding | null | undefined;
  payDue: boolean;
  /** Part of a package that was asked for and not answered: the ask outranks an older quote. */
  inAskedPackage?: boolean;
}): ListState {
  if (args.payDue) return 'to_pay';
  if (isBookedView(args.v)) return 'booked';
  if (args.inAskedPackage) return 'asked';
  if (quotedIn(args.standing)) return 'quote_in';
  if (args.v.threadId) return args.v.inquiryStatus === 'declined' ? 'said_no' : 'asked';
  return 'not_asked';
}

export function listLineOf(state: ListState, quotePhp: number | null): string {
  switch (state) {
    case 'to_pay':
      return LIST_WORDS.toPay;
    case 'booked':
      return LIST_WORDS.booked;
    case 'quote_in':
      return quotePhp != null ? `${LIST_WORDS.quoteIn} · ${formatPhp(quotePhp)}` : LIST_WORDS.quoteIn;
    case 'asked':
      return LIST_WORDS.asked;
    case 'said_no':
      return LIST_WORDS.saidNo;
    default:
      return LIST_WORDS.notAsked;
  }
}

/**
 * The row's line, saying how a booking ask stands in the words Build and the supplier's card use (owner 2026-10-10:
 * "ask, agree, decline, lapse, withdraw all show on both pages in the same words"). A booking or a fee due outranks
 * the ask; an ask that ended outranks a quote, because the quote is no longer what is next.
 */
export function askAwareLineOf(
  state: ListState,
  lockState: LockRequestState | null | undefined,
  quotePhp: number | null,
  inquiryStatus: string | null | undefined = null,
): string {
  if (state === 'booked' || state === 'to_pay') return listLineOf(state, quotePhp);
  const ended = askEndedOf(lockState);
  if (ended) return coupleAskEndedLine(ended);
  if (lockState === 'requested') return askLine('requested', 'couple');
  if (state === 'asked' && inquiryStatus === 'accepted') return LIST_WORDS.askAccepted;
  if (state === 'not_asked' && inquiryStatus === 'withdrawn') return LIST_WORDS.takenBack;
  return listLineOf(state, quotePhp);
}

/** One press per row: what is next for this supplier. */
export function listHrefOf(args: {
  eventId: string;
  state: ListState;
  v: Pick<ShortlistVendor, 'vendorId' | 'threadId' | 'href'>;
  cardHref: string | null;
  payHref: string | null;
}): string {
  const { eventId, state, v } = args;
  // Something still owed with no reservation fee due: the booking's own payments, where every payment due is.
  if (state === 'to_pay') return args.payHref ?? routes.dashboard.vendors.workspace(eventId, v.vendorId);
  if (state === 'booked') return routes.dashboard.vendors.workspace(eventId, v.vendorId);
  if (v.threadId) return routes.dashboard.messages.detail(eventId, v.threadId);
  return args.cardHref ?? v.href;
}

export function buildMyList(args: {
  eventId: string;
  folders: readonly ShortlistFolder[];
  standings: Readonly<Record<string, SupplierStanding>>;
  /** vendor_id → the Pay page (`teamRows`' own pay action — the one derivation). */
  payHrefByVendorId: Readonly<Record<string, string>>;
  /** 🔢 Bookings with money still owed, from the ONE money reader (`owedVendorIdsOf`, `lib/event-to-pay.server.ts`):
   *  every payment due, not only a reservation fee (owner 6 Dec 2026). Absent → only the Pay links mark a row. */
  owedVendorIds?: ReadonlySet<string>;
  /** 🧾 Suppliers with no shop on Setnayan and a payment the hosts logged (`own_paid`) → what is still owed; null = the
   *  money could not be read. Their row says that, never "Pay the reservation fee", and opens the hosts' own record. */
  ownPaidOwedPhp?: ReadonlyMap<string, number | null>;
  /** 🚪 Suppliers with no shop here whom the hosts left → what was paid; null = this person doesn't see payments, or unread.
   *  "You left · ₱10,000 paid", and the row opens the hosts' own record, where "We still have them" stands. */
  leftPaidPhp?: ReadonlyMap<string, number | null>;
  /** 📦 Lines of a booked package → "part of <package>" (`lib/package-part.ts`). */
  partOfByVendorId?: Readonly<Record<string, string>>;
  /** Booked with no price written (`teamRows`' own answer): the row says so, and asks for no payment. */
  noPriceVendorIds?: ReadonlySet<string>;
  /** 🤝 Bookings registered after the event → their review page, or null once it is written (`teamRows`' own answer). */
  registeredAfter?: Readonly<Record<string, string | null>>;
  /** The ★ picks (`event_build_picks`). */
  starredVendorIds: ReadonlySet<string>;
  /** vendor_id → the grown card's address (`?service=`), when the supplier has a card. */
  cardHrefByVendorId?: Readonly<Record<string, string | null>>;
  /** "Taken on Dec 12" (`takenOnWords`) on a committed day; null → the bench's own fallback words. */
  takenOnLabel?: string | null;
  /** The claim links' read (`readInviteStatusByVendorId`): null = refused, undefined = not read. */
  inviteStatusByVendorId?: InviteStatusByVendorId;
  /** Suppliers whose own service card is up (`serviceCardByVendorId`) — "Now on Setnayan — their own card" is only
   *  true once it exists. */
  ownCardVendorIds?: ReadonlySet<string>;
  /**
   * 🚪 Who waits for the hosts' yes, and who was answered no (`readClaimStandings`, the asks themselves). Undefined for
   * somebody who can't answer, and when the read failed: nothing is claimed then.
   */
  claimStandings?: ReadonlyMap<string, ClaimStanding>;
  /** Rows of a package that was asked for and not answered (`readAskedPackages`). */
  askedPackages?: ReadonlyMap<string, { bookingId: string; name: string }>;
}): MyListView {
  const groups: ListGroup[] = [];
  const booked: ListRow[] = [];
  const seen = new Set<string>();
  for (const f of args.folders) {
    for (const t of f.tiles) {
      const rows: ListRow[] = [];
      for (const v of t.vendors) {
        if (seen.has(v.vendorId)) continue;
        seen.add(v.vendorId);
        const standing = args.standings[v.vendorId];
        const payHref = args.payHrefByVendorId[v.vendorId] ?? null;
        const pack = args.askedPackages?.get(v.vendorId);
        const state = listStateOf({ v, standing, inAskedPackage: pack !== undefined, payDue: payHref != null || (args.owedVendorIds?.has(v.vendorId) ?? false) || args.ownPaidOwedPhp?.get(v.vendorId) === null });
        const owedPhp = args.ownPaidOwedPhp?.get(v.vendorId);
        const ownPaid = owedPhp !== undefined;
        const left = args.leftPaidPhp?.has(v.vendorId) === true;
        const locked = state === 'booked' || state === 'to_pay';
        const review = state === 'booked' ? args.registeredAfter?.[v.vendorId] : undefined;
        const inAsk = state === 'asked' ? pack : undefined;
        const partOf = state === 'booked' ? args.partOfByVendorId?.[v.vendorId] : undefined;
        const link = notSentAnyMore(left, linkOf(v, args.inviteStatusByVendorId, args.ownCardVendorIds?.has(v.vendorId) === true, args.claimStandings?.get(v.vendorId)));
        const atTheDoor = !left && !locked && v.marketplaceVendorId == null && args.claimStandings?.get(v.vendorId) === 'waiting';
        const row: ListRow = {
          vendorId: v.vendorId,
          name: v.name,
          photoUrl: v.photoUrl,
          tile: t.tile,
          planGroupId: v.planGroupId,
          state,
          line: askAwareLineOf(state, v.lockRequestState, quoteOf(standing), v.inquiryStatus),
          // The main row says how the booking ask stands; the package's other lines say whose ask they are in.
          ...(inAsk && v.lockRequestState !== 'requested' ? { line: LIST_WORDS.askedInPackage(inAsk.name) } : {}),
          ...(state === 'to_pay' && payHref === null ? { line: LIST_WORDS.stillToPay } : {}),
          ...(ownPaid && state === 'to_pay' ? { line: owedPhp === null ? TO_PAY_UNREAD : `${formatPhp(owedPhp)} still to pay` } : {}),
          ...(partOf ? { line: `${LIST_WORDS.booked} · ${partOf}` } : {}),
          ...(review === undefined ? {} : { line: review === null ? LIST_WORDS.worked : `${LIST_WORDS.worked} · ${LIST_WORDS.leaveReview}` }),
          ...(state === 'booked' && args.noPriceVendorIds?.has(v.vendorId) ? { line: LIST_WORDS.bookedNoPrice } : {}),
          ...(atTheDoor ? { line: LIST_WORDS.waitsForYou, waitsForYou: true as const } : {}),
          ...(left ? { line: leftLine(args.leftPaidPhp?.get(v.vendorId) ?? null) } : {}),
          starred: locked || args.starredVendorIds.has(v.vendorId),
          starLocked: locked,
          href: (atTheDoor ? routes.dashboard.accessRequests(args.eventId) : null) ?? review ?? (left ? routes.dashboard.vendors.workspace(args.eventId, v.vendorId) : null) ?? (inAsk ? routes.dashboard.vendors.packages.detail(args.eventId, inAsk.bookingId) : null) ?? listHrefOf({ eventId: args.eventId, state, v, cardHref: args.cardHrefByVendorId?.[v.vendorId] ?? null, payHref }),
          marketplaceVendorId: v.marketplaceVendorId,
          threadId: v.threadId,
          chatHref: v.threadId ? routes.dashboard.messages.detail(args.eventId, v.threadId) : null,
          // A booking outranks the calendar: only a supplier still in play is said to be taken.
          // The card's own predicate (`isUnavailableOnDate`): a couple's own pending ask is never "taken".
          takenOn: state !== 'booked' && !left && isUnavailableOnDate(true, v) ? (args.takenOnLabel ?? LIST_WORDS.takenThatDay) : null,
          // A link sent before the hosts left asks nothing any more; one that was answered still says so.
          link,
          ownRecord: v.marketplaceVendorId == null && !left && !atTheDoor ? ownRecordLine(state === 'booked' || ownPaid) : null,
          ...(ownPaid ? { ownPaid } : {}),
          quotePhp: quoteOf(standing),
        };
        if (state === 'booked') booked.push(row);
        else rows.push(row);
      }
      if (rows.length > 0) groups.push({ tile: t.tile, label: t.label, rows });
    }
  }
  const all = [...groups.flatMap((g) => g.rows), ...booked];
  const hasSet = all.some((r) => r.starred);
  const notAsked = groups.flatMap((g) => g.rows).filter((r) => r.state === 'not_asked' && r.line !== LIST_WORDS.takenBack && r.marketplaceVendorId != null);
  const askTargets = hasSet ? notAsked.filter((r) => r.starred) : notAsked;
  return { groups, booked, count: all.length, askTargets, hasSet };
}

/** A self-added row's link line — the bench's rule: a hand-added supplier, or one who joined through the link. */
export function linkOf(
  v: Pick<ShortlistVendor, 'vendorId' | 'marketplaceVendorId'>,
  statuses: InviteStatusByVendorId | undefined,
  hasOwnCard: boolean,
  standing?: ClaimStanding,
): ListRow['link'] {
  if (statuses === undefined) return null;
  if (statuses === null) return v.marketplaceVendorId == null ? 'unread' : null;
  const s = statuses[v.vendorId];
  if (!s) return null;
  if (v.marketplaceVendorId != null && s.key !== 'joined') return null;
  return { key: s.key, line: s.key !== 'joined' ? s.line : joinedWords(v, hasOwnCard, standing), tone: s.tone };
}

/** What is said of somebody who joined: how the hosts' answer stands where that is known, else the link's own line. */
function joinedWords(v: Pick<ShortlistVendor, 'marketplaceVendorId'>, hasOwnCard: boolean, standing: ClaimStanding | undefined): string {
  if (v.marketplaceVendorId == null && standing === 'waiting') return JOINED_WAITING_LINE;
  if (v.marketplaceVendorId == null && standing === 'not_let_in') return JOINED_NOT_LET_IN_LINE;
  return joinedLine(hasOwnCard);
}

/** The hosts left a supplier who has no shop here: only that they joined is still worth saying. */
function notSentAnyMore(left: boolean, link: ListRow['link']): ListRow['link'] {
  return left && link !== null && link !== 'unread' && link.key !== 'joined' ? null : link;
}

/** "1 not asked yet" — beside the checkout. */
export function notAskedWords(n: number): string {
  return `${formatCount(n)} not asked yet`;
}

/** "Booked 3 · Casa Verde, Hain Catering…" — the Booked row's own line. */
export function bookedRowWords(booked: readonly Pick<ListRow, 'name'>[]): string {
  const names = booked.slice(0, 2).map((r) => r.name).join(', ');
  return `${formatCount(booked.length)} · ${names}${booked.length > 2 ? '…' : ''}`;
}

/** The checkout's words (Q4): a set asks its ★; no set asks everyone not asked yet. */
export function askWords(hasSet: boolean, n: number): string {
  if (hasSet) return LIST_WORDS.askSet;
  if (n === 2) return LIST_WORDS.askAll;
  return `Ask ${formatCount(n)} for a quote`;
}

/** The facts line under the title: "2 quotes in · 1 to pay" — read from the rows My list draws. Nothing waiting → null. */
/**
 * "2 quotes in · ₱… to pay". 🔢 "To pay" is ONE number (owner 6 Dec 2026): the SAME figure as the event's Today —
 * `readEventToPay` (`resolveEventMoney` → `stillOwed`), formatted the same way — never a count of rows here.
 * `toPay`: the reader's `now` ('hidden' = not shared → absent; null = the read failed → said, never ₱0).
 */
export function listWaitsWords(view: Pick<MyListView, 'groups'>, toPay: HomeMoneyRead): string | null {
  const rows = view.groups.flatMap((g) => g.rows);
  const quotes = rows.filter((r) => r.state === 'quote_in').length;
  const pay =
    toPay === 'hidden' ? null : toPay === null ? TO_PAY_UNREAD : toPay.owing > 0 ? `${formatPhpRounded(toPay.owing)} to pay` : null;
  const parts = [
    quotes > 0 ? `${formatCount(quotes)} ${quotes === 1 ? 'quote' : 'quotes'} in` : null,
    pay,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/* ── THE SET STRIP'S TOTAL (drawing S7) ─────────────────────────────────── */

/** "₱… of your ₱… budget" — the set's total against the event's ONE budget target. */
export type SetStripTotal = {
  /** The figure, or a sentence when there is none — never ₱0. */
  words: string;
  /** Marked "estimate": a ★ counted at a quote or a "from" (not agreed), or a price missing. */
  estimate: boolean;
};

/** The event's budget target as one reader has it: a number, none set, a failed read, or not shared with this seat. */
export type SetBudget = number | null | 'unread' | 'hidden';

/**
 * The strip's total line. `knownPhp` is the tally's (`buildTally`: booked at what was agreed, each ★ not booked yet
 * at its quote, else its card's "from"). `budgetPhp` is `events_host.estimated_budget_centavos` in pesos — null when
 * none is set, 'unread' when the read failed (said, never "no budget"), 'hidden' for a seat without Budget & payments (left out).
 * Nothing priced → "No prices yet", never ₱0.
 */
export function setStripTotalOf(args: {
  knownPhp: number;
  unpriced: number;
  budgetPhp: SetBudget;
  /** A ★ not booked yet is in the total. */
  hasCandidates: boolean;
}): SetStripTotal {
  const estimate = args.knownPhp > 0 && (args.hasCandidates || args.unpriced > 0);
  if (args.budgetPhp === 'hidden') {
    // A price this seat may not read looks like no price: a total is said only when every one is known.
    return args.knownPhp > 0 && args.unpriced === 0 ? { words: formatPhp(args.knownPhp), estimate } : { words: '', estimate: false };
  }
  const budget =
    args.budgetPhp === 'unread'
      ? `budget: ${LIST_WORDS.unread}`
      : args.budgetPhp != null
        ? args.knownPhp > 0
          ? `of your ${formatPhp(args.budgetPhp)} budget`
          : `your budget ${formatPhp(args.budgetPhp)}`
        : 'no budget set';
  const words =
    args.knownPhp > 0
      ? `${formatPhp(args.knownPhp)}${args.budgetPhp != null && args.budgetPhp !== 'unread' ? ' ' : ' · '}${budget}`
      : `${LIST_WORDS.noPrices} · ${budget}`;
  return { words, estimate };
}
