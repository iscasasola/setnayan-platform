/**
 * lib/supplier-today.ts — WHAT THE SUPPLIER'S PHONE "TODAY" SHOWS FIRST (pure).
 *
 * Owner-APPROVED 2026-10-01 (DECISION_LOG "THE SUPPLIER PHONE APP — APPROVED,
 * WITH THE THREE RECOMMENDED ANSWERS"; `Setnayan/prototypes/
 * supplier_app_simple_2026-10-01_fable.html`, frame 1 "Today"): the shop line →
 * ONE Next card (one button) → three numbers (new inquiries · events this week ·
 * ₱ owed to you) → the next three events. Nothing else above the fold.
 *
 * 🔑 THE SAME METHOD AS THE HOST'S PHONE HOME (`lib/home-first-screen.ts`), and
 * the card itself was the SAME component (`next-card.tsx`, deleted with the Next card by THE ONE BUILD) — this
 * file only decides which of the Today page's EXISTING things is first:
 *
 *   run_day  → a booked event is TODAY (owner answer 2: "Run the day" is a
 *              Next card, and on an event day it is THE Next card)
 *   answer   → the oldest answer this shop owes (the Needs-your-answer desk,
 *              already ordered oldest-waiting-first by `fetchVendorOverviewData`
 *              — never re-sorted here) — except a date-change request, which
 *              is first whenever one waits (`nextAnswerOf`: a 3-day deadline)
 *   unread   → the desk could not be fully read and shows nothing: never
 *              "all caught up" over a list that did not load
 *   setup    → the first-steps rail's current step (an unapproved shop)
 *   findable → the shop is approved but no couple can find it
 *   tomorrow → a booked event is tomorrow
 *   fee      → a booking fee is due to Setnayan
 *   payday   → money still to come in from booked customers
 *   clear    → nothing is waiting
 *
 * Everything the card does not show stays on the page, one tap below
 * ("See everything") — the desk with its answer-in-place forms, the fee bills,
 * the nudges, Ongoing and Upcoming. Nothing was removed.
 *
 * ⚠ THE DESTINATION IS NOT A STRING HERE. `target` is data; the page's
 * `supplier-today-first-screen.tsx` turns it into an `href:` literal where
 * `lint-port-no-lost-controls` can see it (the host learned this on its guided
 * flow's door).
 */
import { manilaDayKey } from '@/lib/manila-clock';
import { supplierChatHref } from '@/lib/upcoming-schedule-door';
import type { UpcomingEventRow, WhatsNewCard } from '@/lib/vendor-overview';
import { feeDueStage, feePesos, sentRowCopy, type DueFeeBill, type FeeDisclosure } from '@/lib/booking-fee-disclosure';
import { feeEnforcementSentence } from '@/lib/event-access-stage';
import { formatCount } from '@/lib/format-number';
import { dayMonth, formatLongDate } from '@/lib/format-date';
import { formatCentavosPhp, formatPhp } from '@/lib/php';
import { manilaDay } from '@/lib/maker-renewals';
import { waitingAge } from '@/lib/waiting-age';
import { changeOrderAmountPhrase } from '@/lib/change-order-notice';
import { dateChangeWhen } from '@/lib/date-change';

export type SupplierNextKind =
  | 'run_day'
  | 'answer'
  | 'unread'
  | 'setup'
  | 'findable'
  | 'tomorrow'
  | 'fee'
  | 'payday'
  | 'clear';

/** The order the Next card is decided in — the first that applies wins. */
export const SUPPLIER_NEXT_ORDER: readonly SupplierNextKind[] = [
  'run_day',
  'answer',
  'unread',
  'setup',
  'findable',
  'tomorrow',
  'fee',
  'payday',
  'clear',
];

/** Where the one button goes — resolved to an `href` literal by the component. */
export type SupplierNextTarget =
  | { to: 'thread'; threadId: string }
  /** A picked client's page (B1 §6 page ids: `?tab=details|chat|quote|payments|schedule|hub`). */
  | { to: 'card'; eventId: string; tab: 'details' | 'chat' | 'quote' | 'payments' | 'schedule' | 'hub' }
  | { to: 'review'; reviewId: string }
  | { to: 'proposals' }
  | { to: 'contracts' }
  | { to: 'event-hub' }
  | { to: 'fee'; orderId: string; referenceCode?: string | null }
  | { to: 'payday' }
  | { to: 'customers' }
  | { to: 'dates' }
  | { to: 'day'; date: string }
  | { to: 'today' }
  /** A door another module already decided (first steps, findability, an upcoming row). */
  | { to: 'given'; href: string };

export type SupplierNext = {
  kind: SupplierNextKind;
  title: string;
  body: string;
  action: string;
  target: SupplierNextTarget;
};

export type SupplierNextInput = {
  /** The oldest answer owed — `needsAnswer[0]` — or null. */
  answer: WhatsNewCard | null;
  /** When that answer started waiting (`cardTimestamp`), for "Waiting 2 h". */
  answerSince: Date | null;
  /** The desk's booking-ask / deposit read did not reach the end. */
  deskIncomplete: boolean;
  /** The next booked events, soonest first (`upcoming`). */
  upcoming: readonly UpcomingEventRow[];
  /** The first-steps rail's current step, when the rail is showing. */
  setupStep: { title: string; body: string; cta: string | null; href: string | null } | null;
  /** Why couples cannot find the shop, when that notice is showing. */
  findability: { title: string; body: string; cta: { label: string; href: string } | null } | null;
  /** The first booking fee due, with its already-worded copy. */
  fee: { bill: DueFeeBill; copy: FeeDisclosure } | null;
  /** Money still to come in, or null when it was not measured. */
  owedPhp: number | null;
  now: number;
};

function waitedLine(since: Date | null, now: number): string | null {
  if (!since) return null;
  const w = waitingAge(since.toISOString(), now);
  if (!w) return null;
  // `waitingAge` speaks in lower case for a meta line; a sentence starts upper.
  return `${w.label.charAt(0).toUpperCase()}${w.label.slice(1)}.`;
}

/** "answer within 2 days" · "answer today" · "the 3 days are up" — the request's own deadline. */
function dueLine(dueAt: string, now: number): string {
  const hours = Math.ceil((new Date(dueAt).getTime() - now) / 3_600_000);
  if (!Number.isFinite(hours) || hours <= 0) return 'the 3 days are up';
  if (hours < 24) return 'answer today';
  const days = Math.ceil(hours / 24);
  return `answer within ${days} day${days === 1 ? '' : 's'}`;
}

/**
 * 🗓 WHICH ANSWER IS NEXT. The desk is oldest-waiting-first, and the Next card
 * has always been its first row — EXCEPT a date-change request (owner
 * 2026-10-01): it carries a 3-day deadline after which the couple may release
 * the booking, so it is the Next card whenever one is waiting (the soonest
 * deadline first). Nothing is re-sorted on the desk itself.
 */
export function nextAnswerOf<T extends { kind: string }>(needsAnswer: readonly T[]): T | null {
  const dated = needsAnswer.filter((c) => c.kind === 'date_change') as Array<T & { dueAt?: string }>;
  if (dated.length > 0) return [...dated].sort((a, b) => String(a.dueAt).localeCompare(String(b.dueAt)))[0]!;
  return needsAnswer[0] ?? null;
}

/** The asker's name on an inquiry — null for the stand-in "New customer". */
function inquiryName(card: Extract<WhatsNewCard, { kind: 'inquiry' }>): string | null {
  const d = (card.descriptor ?? '').trim();
  return d && d !== 'New customer' ? d : null;
}

function join(parts: Array<string | null | undefined>): string {
  return parts.filter((p): p is string => Boolean(p && p.trim())).join(' · ');
}

/**
 * One desk card → the Next card. Every kind the desk calls an ANSWER has a line
 * here; the closed kinds (lapsed ask · passed meeting · dispute) never reach it
 * because `splitDesk` files them under "Nothing to answer".
 *
 * 🔒 The button OPENS the place the answer is given — the thread, the customer
 * card, the review — it never answers by itself. The desk's own answer-in-place
 * forms stay on the page below, exactly as shipped, with the booking fee shown
 * BEFORE Agree.
 */
export function answerNext(card: WhatsNewCard, since: Date | null, now: number): SupplierNext {
  const waited = waitedLine(since, now);
  switch (card.kind) {
    case 'inquiry':
      // 🧑‍🤝‍🧑 WHO ASKS IS NAMED (owner 2026-09-08 — `descriptor` IS the event's name, "New customer" only when it
      // has none); the simpler Today puts the name in the title and their own words on the line.
      return {
        kind: 'answer',
        title: inquiryName(card) ? `Reply to ${inquiryName(card)}` : 'Reply to a new inquiry',
        body: card.messageExcerpt
          ? `“${card.messageExcerpt}”` + (waited ? ` ${waited}` : '')
          : join([inquiryName(card) ? null : card.descriptor, card.eventDate ? formatLongDate(card.eventDate) : null, card.paxAtInquiry ? `~${formatCount(card.paxAtInquiry)} guests` : null]) + (waited ? `. ${waited}` : '.'),
        action: 'Reply',
        // 🚪 THE ONE OPEN PATH (#38): an ask opens the client on its Chat page; only a card that cannot name its event
        // keeps the bare thread.
        target: card.eventId ? { to: 'card', eventId: card.eventId, tab: 'chat' } : { to: 'thread', threadId: card.threadId },
      };
    case 'message':
      return {
        kind: 'answer',
        title: `Reply to ${card.coupleName}`,
        body: card.excerpt ? `“${card.excerpt}”${waited ? ` ${waited}` : ''}` : waited ?? 'They are waiting on your reply.',
        action: 'Reply',
        // Unread → the client's Chat page (#38).
        target: { to: 'card', eventId: card.eventId, tab: 'chat' },
      };
    case 'lock_request':
      return {
        kind: 'answer',
        // The approved words (prototype frame 1/3: "Agree to this booking", button
        // "Agree"). The couple's name moves to the body so the card still says whose.
        title: 'Agree to this booking',
        body: join([card.coupleName, card.eventDate ? formatLongDate(card.eventDate) : null, 'Agree before the window closes']) + '.',
        action: 'Agree',
        target: { to: 'card', eventId: card.eventId, tab: 'details' },
      };
    case 'lock':
      return {
        kind: 'answer',
        title: `Confirm ${card.coupleName}’s payment`,
        body: join([card.eventDate ? formatLongDate(card.eventDate) : null, 'They logged a payment to you']) + '.',
        action: 'Check the payment',
        target: { to: 'card', eventId: card.eventId, tab: 'quote' },
      };
    case 'later_payment':
      return {
        kind: 'answer',
        title: `Confirm ${card.coupleName}’s payment`,
        body: join([formatPhp(card.amountPhp), 'They logged a payment to you']) + '.',
        action: 'Check the payment',
        target: { to: 'card', eventId: card.eventId, tab: 'payments' },
      };
    case 'change_order':
      return {
        kind: 'answer',
        title: 'Answer a change',
        body: join([card.coupleName, changeAskPhrase(card)]) + '.',
        action: 'Answer',
        target: { to: 'card', eventId: card.eventId, tab: 'schedule' },
      };
    case 'booking_end':
      return {
        kind: 'answer',
        title: `${card.coupleName} asked to end the booking`,
        body: `Read why and answer, ${dueLine(card.answerUntil, now)}.`,
        action: 'Answer',
        target: { to: 'card', eventId: card.eventId, tab: 'details' },
      };
    case 'date_change':
      return {
        kind: 'answer',
        title: 'Date change request',
        body: `${card.coupleName} asks to move from ${card.fromDate ? dateChangeWhen(card.fromDate, card.fromPrecision) : 'their date'} to ${dateChangeWhen(card.proposedDate, card.proposedPrecision)}. Move, or unlock your service — ${dueLine(card.dueAt, now)}.`,
        action: 'Answer',
        // 🗓 THE ONE BUILD A8: Move · Unlock are answered on the client's Details (`ClientDayAnswers`), not on Today.
        target: { to: 'card', eventId: card.eventId, tab: 'details' },
      };
    case 'delete_request':
      return {
        kind: 'answer',
        title: 'A couple wants to remove an event',
        body: 'Only you can release it. Read what they asked first.',
        action: 'Answer',
        // 🔴 WAS the customer card's details — a page that has never carried
        // this answer (`vendorAgreeToDeletion` is mounted by Today alone), so
        // the button opened a card with nothing to press. The answer is given
        // on this page, in its own row; the button goes to it (2026-10-08).
        // 🗓 THE ONE BUILD A8 (8 Nov): the answer moved to the client's Details (`ClientDayAnswers`) — the row jumps there.
        target: { to: 'card', eventId: card.eventId, tab: 'details' },
      };
    case 'mark_complete':
      return {
        kind: 'answer',
        title: `${card.eventName} has finished`,
        body: 'Confirm you delivered your service — that is what opens your review.',
        action: 'Confirm it',
        target: { to: 'card', eventId: card.eventId, tab: 'details' },
      };
    case 'review':
      return {
        kind: 'answer',
        title: `Reply to ${card.coupleName}’s review`,
        body: card.quote ? `“${card.quote}”` : 'One public reply, shown under their review.',
        action: 'Reply',
        target: { to: 'review', reviewId: card.reviewId },
      };
    case 'meeting':
      return {
        kind: 'answer',
        title: `${card.coupleName} proposed a time`,
        body: card.label + (waited ? `. ${waited}` : '.'),
        action: 'Answer',
        target: { to: 'card', eventId: card.eventId, tab: 'schedule' },
      };
    case 'quote_draft':
      return {
        kind: 'answer',
        title: 'Send your quote',
        body: join([card.title, card.totalCentavos != null ? formatCentavosPhp(card.totalCentavos) : null]) + '. You wrote it and never sent it.',
        action: 'Send quote',
        target: { to: 'proposals' },
      };
    case 'contract_draft':
      return {
        kind: 'answer',
        title: 'Send your contract',
        body: `${card.title}. You drafted it and never sent it.`,
        action: 'Send contract',
        target: { to: 'contracts' },
      };
    case 'lock_request_lapsed':
    case 'dispute':
    case 'report':
      // Closed lines — never an answer (`deskDisposition`). Kept total so a
      // future disposition change cannot render an empty card.
      return {
        kind: 'answer',
        title: card.kind === 'report' ? 'A problem was reported' : card.kind === 'dispute' ? 'A delivery delay was flagged' : 'A booking window closed',
        body: 'Nothing to answer — it is listed below.',
        action: 'See it',
        target: { to: 'today' },
      };
  }
}

/**
 * ONE card, always — the first that applies in `SUPPLIER_NEXT_ORDER`.
 */
export function pickSupplierNext(input: SupplierNextInput): SupplierNext {
  const first = input.upcoming[0] ?? null;
  if (first && first.inDays <= 0) {
    // 🌑 The prototype's dark card (`supplier_easy_dashboard_2026-10-14_fable.html`, moment "Event day"): the
    // eyebrow says "Today", the title is the event, the line is where and how many — the Event Hub is the button.
    return {
      kind: 'run_day',
      title: first.eventName,
      body: join([first.place, first.guests ? `${formatCount(first.guests)} guests` : null]) || 'Your schedule, list and headcount are in the Event Hub.',
      action: 'Run the day',
      target: { to: 'event-hub' },
    };
  }
  if (input.answer) return answerNext(input.answer, input.answerSince, input.now);
  if (input.deskIncomplete) {
    return {
      kind: 'unread',
      title: 'Some answers couldn’t load',
      body: 'This list may be missing a booking ask or a payment. Nothing is lost.',
      action: 'Try again',
      target: { to: 'today' },
    };
  }
  if (input.setupStep) {
    return {
      kind: 'setup',
      title: input.setupStep.title,
      body: input.setupStep.body,
      action: input.setupStep.cta ?? 'Continue',
      target: input.setupStep.href ? { to: 'given', href: input.setupStep.href } : { to: 'today' },
    };
  }
  if (input.findability) {
    return {
      kind: 'findable',
      title: input.findability.title,
      body: input.findability.body,
      action: input.findability.cta?.label ?? 'See why',
      target: input.findability.cta ? { to: 'given', href: input.findability.cta.href } : { to: 'today' },
    };
  }
  if (first && first.inDays === 1) {
    return {
      kind: 'tomorrow',
      title: `${first.eventName} is tomorrow`,
      body: join([first.place, 'Check the plan before the day']) + '.',
      action: 'See the day',
      target: { to: 'given', href: first.href },
    };
  }
  if (input.fee) {
    return {
      kind: 'fee',
      title: input.fee.copy.headline,
      body: input.fee.copy.detail,
      action: 'Pay the fee',
      target: { to: 'fee', orderId: input.fee.bill.orderId, referenceCode: input.fee.bill.referenceCode ?? null },
    };
  }
  if (input.owedPhp !== null && input.owedPhp > 0) {
    return {
      kind: 'payday',
      title: `${formatPhp(input.owedPhp)} still to come in`,
      body: 'From your booked customers’ payment plans.',
      action: 'See money in',
      target: { to: 'payday' },
    };
  }
  // 🧘 Nothing waiting (prototype: "Nothing waiting · Next: <booking> · See the month"). The next booking is
  // named when there is one; the button opens the month, where a quiet day is planned.
  const nb = input.upcoming[0] ?? null;
  return {
    kind: 'clear',
    title: 'Nothing waiting',
    body: nb ? `Next: ${nb.eventName} · ${shortDay(nb.date) ?? formatLongDate(nb.date)}.` : 'No bookings yet. New inquiries land here the moment a couple asks.',
    action: 'See the month',
    target: { to: 'dates' },
  };
}

/* ─── THE THREE NUMBERS ──────────────────────────────────────────────────── */

/** How many upcoming rows the overview reads (`fetchVendorOverviewData` — next 5). */
export const UPCOMING_READ_CAP = 5;

/**
 * Booked events in the next seven days (today included).
 *
 * ⚠ The overview reads only the next five booked events. When all five fall
 * inside the week the true number may be higher, so it says "5+" — never a
 * count that is quietly capped.
 */
export function eventsThisWeek(upcoming: readonly UpcomingEventRow[]): string {
  const n = upcoming.filter((r) => r.inDays >= 0 && r.inDays <= 6).length;
  if (n >= UPCOMING_READ_CAP && upcoming.length >= UPCOMING_READ_CAP) return `${formatCount(n)}+`;
  return formatCount(n);
}

/**
 * ₱ still owed to the shop — booked installments not yet confirmed. `null` when
 * the payday read was refused or short: the tile then prints "—", never ₱0.
 */
export function owedToYouPhp(
  earnings: { confirmedPhp: number; expectedPhp: number; paydayMeasured: boolean } | null,
): number | null {
  if (!earnings || !earnings.paydayMeasured) return null;
  return Math.max(0, earnings.expectedPhp - earnings.confirmedPhp);
}

/* ─── THE QUEUE — the Next card's place in it, and what is "Also waiting" ───
 *
 * Supplier dashboard redesign S-PR1 (corpus
 * `SUPPLIER_DASHBOARD_REDESIGN_2026-10-08_fable.md` § 2 "Today" + § 3; prototype
 * `supplier_dashboard_2026-10-08_fable.html` frames 01 · 02 · 15 · 31):
 *
 *   ONE Next card ("1 of 3") → three numbers → Coming up (3) → Also waiting
 *   (the rest of the queue) → one Shop row.
 *
 * `pickSupplierNext` above is UNCHANGED — the nine rules, in their order. This
 * section only says how the card is drawn (tone · icon · the second, grey
 * button) and which of the page's existing things sit under "Also waiting".
 *
 * 🔑 THE ASKS ARE NUMBERED; THE DOORS ARE NOT. "1 of 3" counts the answers this
 * shop owes customers (the desk, oldest first) — the same count as the
 * "waiting on you" number beside it. The rules that are not a customer's ask
 * (finish setting up · couples can't find you · a credit is about to expire ·
 * couples can't see where to pay you) are rows under the asks with no number:
 * each appears whenever its rule applies and it is not the Next card itself, so
 * none of them can be hidden by a busier rule above it.
 *
 * 💸 THE BOOKING FEE IS NOT ONE OF THOSE ROWS. `pickSupplierNext` knows ONE
 * bill (the first), and only when nothing above it applies; a shop can owe
 * several. Today therefore keeps the shipped `<BookingFeeBills>` — every unpaid
 * bill, each with its own Pay — which `the-fee-finds-the-supplier.test.ts`
 * holds on this page (owner 2026-09-20: "i never saw the payment screen to pay
 * us"). The page leaves out only the bill the Next card is already showing.
 */

/** One colour per meaning (`components/action-button.tsx`), named here as data. */
export type SupplierTone = 'brand' | 'ok' | 'info' | 'warn' | 'danger' | 'neutral';
export type SupplierIcon = 'reply' | 'check' | 'play' | 'send' | 'calendar' | 'wallet' | 'retry' | 'forward' | 'people' | 'eye';

/*
  🟧 THE MAIN BUTTON IS TERRACOTTA, WHATEVER IT DOES (owner 2026-10-12, "APPROVE ALL" look call 1: "every MAIN action
  button is terracotta — the meaning colours of the 2026-10-07 button rule (blue Ask, green Book/Pay) end for main
  buttons; the word says what it does"). So every main verb below is `brand` — Reply, Agree, Pay and Try again alike
  — and only the ICON still says what kind of press it is. The grey second button is drawn by the page (`neutral`).
*/
const ANSWER_LOOK: Record<WhatsNewCard['kind'], { tone: SupplierTone; icon: SupplierIcon }> = {
  inquiry: { tone: 'brand', icon: 'reply' },
  message: { tone: 'brand', icon: 'reply' },
  review: { tone: 'brand', icon: 'reply' },
  lock_request: { tone: 'brand', icon: 'check' },
  lock: { tone: 'brand', icon: 'check' },
  mark_complete: { tone: 'brand', icon: 'check' },
  later_payment: { tone: 'brand', icon: 'check' },
  change_order: { tone: 'brand', icon: 'check' },
  booking_end: { tone: 'brand', icon: 'forward' },
  date_change: { tone: 'brand', icon: 'check' },
  // Removing an event: the Next button only OPENS the answer (its row, where "Agree to remove it" is the delete look).
  delete_request: { tone: 'brand', icon: 'forward' },
  meeting: { tone: 'brand', icon: 'calendar' },
  quote_draft: { tone: 'brand', icon: 'send' },
  contract_draft: { tone: 'brand', icon: 'send' },
  lock_request_lapsed: { tone: 'brand', icon: 'forward' },
  dispute: { tone: 'brand', icon: 'forward' },
  report: { tone: 'brand', icon: 'forward' },
};

const RULE_LOOK: Record<Exclude<SupplierNextKind, 'answer'>, { tone: SupplierTone; icon: SupplierIcon }> = {
  run_day: { tone: 'brand', icon: 'play' },
  unread: { tone: 'brand', icon: 'retry' },
  setup: { tone: 'brand', icon: 'forward' },
  findable: { tone: 'brand', icon: 'forward' },
  tomorrow: { tone: 'brand', icon: 'calendar' },
  fee: { tone: 'brand', icon: 'wallet' },
  payday: { tone: 'brand', icon: 'wallet' },
  clear: { tone: 'brand', icon: 'people' },
};

/** The Next card's main button — its colour and its icon. */
export function nextLook(kind: SupplierNextKind, answer: WhatsNewCard | null): { tone: SupplierTone; icon: SupplierIcon } {
  if (kind === 'answer') return answer ? ANSWER_LOOK[answer.kind] : { tone: 'brand', icon: 'forward' };
  return RULE_LOOK[kind];
}

/**
 * The second, grey button (the plan: "Their brief / Chat"). A card whose main
 * button opens the CHAT gets the customer's brief; on an event day it is that
 * event's chat. `null` when there is no second place to go.
 *
 * ⚠ NO "Chat" WITHOUT A THREAD ID. A booking ask, a logged payment, a meeting
 * and a date change carry the event, not the thread, and a bare client route
 * only reaches the chat by a redirect (`the-upcoming-row-opens-the-customer-
 * card.test.ts`: "a bare route IS the chat" — by accident). A grey button that
 * lands somewhere by accident is worse than none, so those cards have one
 * button until the desk reads carry the thread.
 */
export type SupplierNextSecond =
  | { label: 'Their brief'; to: 'card'; eventId: string }
  | { label: 'Chat'; to: 'given'; href: string };

export function nextSecond(next: SupplierNext, answer: WhatsNewCard | null, upcoming: readonly UpcomingEventRow[]): SupplierNextSecond | null {
  if (next.kind === 'run_day') {
    const first = upcoming[0];
    return first?.threadHref && first.threadHref !== first.href ? { label: 'Chat', to: 'given', href: first.threadHref } : null;
  }
  if (next.kind !== 'answer' || !answer) return null;
  // A pre-accept inquiry has no customer card yet — the thread is the whole brief.
  if (answer.kind === 'message' && answer.eventId) return { label: 'Their brief', to: 'card', eventId: answer.eventId };
  return null;
}

/**
 * The few words after the Next card's eyebrow — "waiting 2 h" (prototype frame
 * 01: "Next · waiting 2 h"). Only for an ask whose own line does not already
 * say it: an inquiry, a reply owed and a meeting carry "Waiting 2 h." in the
 * body, and a date change carries its deadline there. `null` otherwise — the
 * card never says one thing twice.
 */
export function nextMeta(answer: WhatsNewCard | null, since: Date | null, now: number): string | null {
  if (!answer || !since) return null;
  if (answer.kind === 'inquiry' || answer.kind === 'message' || answer.kind === 'meeting' || answer.kind === 'date_change') return null;
  return waitingAge(since.toISOString(), now)?.label ?? null;
}

/**
 * 🗝 THE TWO ANSWERS GIVEN ONLY ON TODAY. Every other answer has a second home
 * (the thread, the customer card, the reviews page, the Customers folds). These
 * two are mounted by no other page — measured 2026-10-08: `vendorAnswerDateChange`
 * and `vendorAgreeToDeletion` / `vendorDeclineDeletion` are imported by Today
 * alone. A date change is answered ON the Next card (prototype frame 31: Move ·
 * Unlock · Chat); a delete request, when it is the Next card, also keeps its
 * row under "Also waiting", open, so the card's button has somewhere to land.
 */
export const ANSWERED_ONLY_ON_TODAY: readonly WhatsNewCard['kind'][] = [];
/*
  ⤴ EMPTIED BY THE ONE BUILD (A8, 8 Nov 2026 — owner v112 "Jump": a Today row jumps to its page). The two answers above
  now live on the client's Details (`app/vendor-dashboard/_components/client-day-answers.tsx`, mounted by the Clients
  page), so no answer is given only on Today any more. 🔒 app/vendor-dashboard/_components/today-rows-jump.test.ts
*/

export type SupplierWaitingAsk = {
  card: WhatsNewCard;
  /** The same words the Next card would say for this ask. */
  label: string;
  line: string;
  /** "2 of 3" — its place among the asks. */
  position: number;
  /** Starts open: it is the Next card's own ask, and it is answered here. */
  open: boolean;
};

export type SupplierWaitingDoorId = 'setup' | 'findable' | 'credit' | 'gift' | 'payout';

export type SupplierWaitingDoor = {
  id: SupplierWaitingDoorId;
  label: string;
  line: string;
  target: SupplierNextTarget;
  /** A small grey button of its own on the row (prototype "Where couples pay you … Set up"). */
  button?: string | null;
};

export type SupplierWaiting = {
  /** How many answers this shop owes customers. */
  total: number;
  /** "1 of 3" for the Next card, or null when the Next card is not one of the asks (or it is the only one). */
  counter: string | null;
  /** The Next card's own ask — skipped from the rows unless it is answered only here. */
  nextAskId: string | null;
  asks: SupplierWaitingAsk[];
  doors: SupplierWaitingDoor[];
};

export function supplierWaiting(args: {
  next: SupplierNext;
  /** The Needs-your-answer half of the desk, oldest waiting first (never re-sorted here). */
  needsAnswer: readonly WhatsNewCard[];
  since: (card: WhatsNewCard) => Date | null;
  setupStep: SupplierNextInput['setupStep'];
  findability: SupplierNextInput['findability'];
  /** The credit-about-to-expire notice (`todayCreditNotice`) — it has no rule above, so it is always a row. */
  credit: { title: string; body: string; href: string } | null;
  /** Couples cannot see where to pay this shop (`PayoutMethodNudge`'s rule) — no rule above either. */
  payout: { title: string; body: string; href: string; button?: string | null } | null;
  /** 🎁 A plan Setnayan gave ends within the week (`giftDoorWords`) — a row; tap opens Your plan. */
  gift?: { title: string; body: string; href: string } | null;
  now: number;
}): SupplierWaiting {
  const { next, needsAnswer, now } = args;
  const nextAsk = next.kind === 'answer' ? nextAnswerOf(needsAnswer) : null;
  const total = needsAnswer.length;
  // The Next ask is number 1; the rest keep the desk's own order after it.
  const ordered = nextAsk ? [nextAsk, ...needsAnswer.filter((c) => c.id !== nextAsk.id)] : [...needsAnswer];
  const asks: SupplierWaitingAsk[] = [];
  ordered.forEach((card, i) => {
    const isNext = nextAsk !== null && card.id === nextAsk.id;
    // The Next card already says it — unless its answer is given only on this
    // page and the card itself cannot take it (a delete request).
    if (isNext && card.kind !== 'delete_request') return;
    const said = answerNext(card, args.since(card), now);
    asks.push({ card, label: said.title, line: said.body, position: i + 1, open: isNext });
  });

  const doors: SupplierWaitingDoor[] = [];
  if (args.setupStep && next.kind !== 'setup') {
    doors.push({
      id: 'setup',
      label: args.setupStep.title,
      line: args.setupStep.body,
      target: args.setupStep.href ? { to: 'given', href: args.setupStep.href } : { to: 'today' },
    });
  }
  if (args.findability && next.kind !== 'findable') {
    doors.push({
      id: 'findable',
      label: args.findability.title,
      line: args.findability.body,
      target: args.findability.cta ? { to: 'given', href: args.findability.cta.href } : { to: 'today' },
    });
  }
  if (args.credit) {
    doors.push({ id: 'credit', label: args.credit.title, line: args.credit.body, target: { to: 'given', href: args.credit.href } });
  }
  if (args.gift) {
    doors.push({ id: 'gift', label: args.gift.title, line: args.gift.body, target: { to: 'given', href: args.gift.href } });
  }
  if (args.payout) {
    doors.push({ id: 'payout', label: args.payout.title, line: args.payout.body, target: { to: 'given', href: args.payout.href }, button: args.payout.button ?? null });
  }

  return {
    total,
    counter: nextAsk && total > 1 ? `1 of ${formatCount(total)}` : null,
    nextAskId: nextAsk?.id ?? null,
    asks,
    doors,
  };
}

/**
 * The first number — "waiting on you". `null` when the desk could not be fully
 * read AND shows nothing: the tile then says "couldn't load", never 0. A short
 * read that still found some says "2+", never a count that is quietly short.
 */
export function waitingOnYou(count: number, deskIncomplete: boolean): string | null {
  if (!deskIncomplete) return formatCount(count);
  return count > 0 ? `${formatCount(count)}+` : null;
}


/* ─── THE SIMPLER TODAY (owner APPROVE 2026-10-14) ──────────────────────────────────────────────────────────────
 *
 * Corpus DECISION_LOG 2026-10-14 ✅ "APPROVE: THE SIMPLER SUPPLIER DASHBOARD"; prototype
 * `Setnayan/prototypes/supplier_easy_dashboard_2026-10-14_fable.html` (SCREENS.today · nextCard · the Also-waiting
 * list). `pickSupplierNext` above is UNCHANGED — the nine rules, in their order: an overdue fee never jumps ahead of
 * a couple's ask (the prototype drew it first; the brief kept LIVE's order). What follows is only how each thing is
 * SAID: the couple's initials on the card, the short row words, one icon per row, and the doors' plain words.
 */

/** "Rolando & Carmen" → "RC" · "The Cruz wedding" → "CW" · "A couple" → null (no stand-in initials). */
export function initialsOf(name: string | null | undefined): string | null {
  const n = (name ?? '').trim();
  if (!n || /^a (couple|celebration)$/i.test(n)) return null;
  const caps = n
    .split(/\s+/)
    .filter((w) => /^[A-Z]/.test(w) && !/^(The|A|An)$/.test(w))
    .map((w) => w[0]!);
  return caps.length ? caps.slice(0, 2).join('') : null;
}

/** Whose card it is — the circle before the Next card's title. Only an ask that names a couple has one. */
export function nextWho(next: SupplierNext, answer: WhatsNewCard | null): string | null {
  if (next.kind !== 'answer' || !answer) return null;
  switch (answer.kind) {
    case 'lock_request':
    case 'lock':
    case 'later_payment':
    case 'change_order':
    case 'booking_end':
    case 'date_change':
    case 'message':
    case 'meeting':
    case 'review':
    case 'lock_request_lapsed':
      return initialsOf(answer.coupleName);
    case 'delete_request':
      return initialsOf(answer.coupleName);
    case 'mark_complete':
    case 'dispute':
    case 'report':
      return initialsOf(answer.eventName);
    case 'inquiry':
      return initialsOf(inquiryName(answer));
    default:
      return null;
  }
}

/** "adds ₱12,000 to the total", or the change's own name when it moves no money. */
export function changeAskPhrase(card: { title: string | null; deltaPhp: number }): string {
  return changeOrderAmountPhrase(card.deltaPhp) || card.title?.trim() || 'they propose a change';
}

/** The icon a row wears (the prototype's round icon, `ICON_BY`) — named as data; the component draws it. */
export type TodayRowIcon = 'run' | 'chat' | 'calendar' | 'calx' | 'peso' | 'clock' | 'file' | 'star' | 'help' | 'shop' | 'chart' | 'scan' | 'people' | 'check' | 'remove' | 'gear' | 'image' | 'bell' | 'tag';

export type TodayRowWords = {
  label: string;
  line: string;
  icon: TodayRowIcon;
  /** A state on the row ("2 d", "Lapsed") — a Badge, never pressed. */
  pill?: { word: string; tone: 'wait' | 'quiet' | 'no' } | null;
  /** The line's colour: `warn` for a deadline, `danger` for something gone wrong. */
  lineTone?: 'warn' | 'danger' | null;
  /**
   * A row that is only a DOOR (a quote or contract you never sent, a dispute Setnayan is looking at): no answer
   * is given on Today, so the row opens the place it is given. Absent → the row folds open in place.
   */
  door?: SupplierNextTarget | null;
};

const WEEKDAY3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** `2026-12-26` → "Sat 26 Dec" (the prototype's `shortDate`) — a civil date, read without ICU or a clock zone. */
export function shortDay(iso: string | null | undefined): string | null {
  const dm = dayMonth(iso?.slice(0, 10));
  if (!iso || !dm) return null;
  if (iso.length < 10) return dm; // only a year or a month is known
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return `${WEEKDAY3[d.getUTCDay()]} ${dm}`;
}

/** A date change's date, short ("Sun 25 Oct") when it is a day; the request's own words for a month or a year. */
export function dateChangeShort(date: string, precision: 'day' | 'month' | 'year'): string {
  return (precision === 'day' ? shortDay(date) : null) ?? dateChangeWhen(date, precision);
}

/** Whole days left on a deadline, rounded up — "2 d". Null once it has passed. */
function daysLeft(dueAt: string, now: number): number | null {
  const ms = new Date(dueAt).getTime() - now;
  if (!Number.isFinite(ms) || ms <= 0) return null;
  return Math.ceil(ms / 86_400_000);
}

/**
 * 📋 ONE ROW UNDER "ALSO WAITING" — its few words. The prototype's labels ("Date change", "Cancel request",
 * "Mark it done", "Reply to a review", "Finish quote draft", "Contract draft", "Ask lapsed", "Dispute open"), each
 * with who and when on the line. The answer under the row is the shipped one, unchanged.
 */
export function todayRowWords(card: WhatsNewCard, now: number): TodayRowWords {
  switch (card.kind) {
    case 'inquiry':
      return {
        label: inquiryName(card) ? `Reply to ${inquiryName(card)}` : 'Reply to a new inquiry',
        line: join([card.messageExcerpt ? `“${card.messageExcerpt}”` : null, card.eventDate ? shortDay(card.eventDate) : null]),
        icon: 'chat',
      };
    case 'message':
      return { label: `Reply to ${card.coupleName}`, line: card.excerpt ? `“${card.excerpt}”` : 'They are waiting on your reply', icon: 'chat' };
    case 'lock_request':
      return { label: 'Agree to this booking', line: join([card.coupleName, shortDay(card.eventDate)]), icon: 'check', lineTone: 'warn' };
    case 'lock':
      return { label: 'Confirm a payment', line: join([card.coupleName, shortDay(card.eventDate), 'they logged it']), icon: 'peso', lineTone: 'warn' };
    case 'later_payment':
      return { label: 'Confirm a payment', line: join([card.coupleName, `they logged ${formatPhp(card.amountPhp)}`]), icon: 'peso', lineTone: 'warn' };
    case 'change_order':
      return { label: 'Answer a change', line: join([card.coupleName, changeAskPhrase(card)]), icon: 'file', lineTone: 'warn' };
    case 'booking_end': {
      const left = daysLeft(card.answerUntil, now);
      return {
        label: 'Asked to end a booking',
        line: join([card.coupleName, shortDay(card.eventDate)]),
        icon: 'remove',
        lineTone: 'warn',
        pill: { word: left === null ? 'Due' : `${formatCount(left)} d`, tone: left === null ? 'no' : 'wait' },
      };
    }
    case 'date_change': {
      const left = daysLeft(card.dueAt, now);
      return {
        label: 'Date change',
        line: `${card.coupleName} · ${card.fromDate ? dateChangeShort(card.fromDate, card.fromPrecision) : 'their date'} → ${dateChangeShort(card.proposedDate, card.proposedPrecision)}`,
        icon: 'calendar',
        lineTone: 'warn',
        pill: { word: left === null ? 'Due' : `${formatCount(left)} d`, tone: left === null ? 'no' : 'wait' },
      };
    }
    case 'delete_request':
      return { label: 'Cancel request', line: join([card.coupleName ?? null, shortDay(card.eventDate), 'they asked to remove it']), icon: 'remove', lineTone: 'warn' };
    case 'mark_complete':
      return { label: 'Mark it done', line: join([card.eventName, shortDay(card.eventDate)]), icon: 'check' };
    case 'review':
      return { label: 'Reply to a review', line: join([card.coupleName, card.rating ? `${card.rating} ★` : null]), icon: 'star' };
    case 'meeting':
      return { label: `${card.coupleName} proposed a time`, line: join([card.label, card.scheduledAt ? shortDay(manilaDay(Date.parse(card.scheduledAt))) : null]), icon: 'calendar' };
    case 'quote_draft':
      return {
        label: 'Finish quote draft',
        line: join([card.title, card.totalCentavos != null ? formatCentavosPhp(card.totalCentavos) : null]),
        icon: 'file',
        door: { to: 'proposals' },
      };
    case 'contract_draft':
      return { label: 'Contract draft', line: card.title, icon: 'file', door: { to: 'contracts' } };
    case 'lock_request_lapsed':
      return { label: 'Ask lapsed', line: join([card.coupleName, shortDay(card.eventDate), 'released']), icon: 'clock', pill: { word: 'Lapsed', tone: 'quiet' } };
    case 'report':
      return {
        label: 'They reported a problem',
        line: join([card.eventName, card.about, 'Setnayan is looking']),
        icon: 'help',
        lineTone: 'danger',
        door: card.threadHref ? { to: 'given', href: card.threadHref } : { to: 'card', eventId: card.eventId, tab: 'details' },
      };
    case 'dispute':
      return {
        label: 'Dispute open',
        line: join([card.eventName, 'Setnayan is looking']),
        icon: 'help',
        lineTone: 'danger',
        door: card.threadHref ? { to: 'given', href: card.threadHref } : { to: 'card', eventId: card.eventId, tab: 'details' },
      };
  }
}

/**
 * 🔘 THE NEXT CARD'S GREY SECOND BUTTON, IN THE SIMPLER TODAY. On top of `nextSecond` (Chat on an event day, Their
 * brief on a reply owed): a new inquiry or a reply with a date gets **See the day** (the Dates day — is it free?),
 * a booking ask gets **Chat** when its thread is known, and a fee gets **See the event** (the customer card, where
 * the lock is said). Null when none applies.
 */
export type TodayNextSecond = SupplierNextSecond | { label: 'See the day'; to: 'given'; href: string } | { label: 'See the event'; to: 'card'; eventId: string };

export function todayNextSecond(
  next: SupplierNext,
  answer: WhatsNewCard | null,
  upcoming: readonly UpcomingEventRow[],
  fee: { bill: DueFeeBill } | null,
): TodayNextSecond | null {
  const live = nextSecond(next, answer, upcoming);
  if (live) return live;
  if (next.kind === 'fee' && fee?.bill.eventId) return { label: 'See the event', to: 'card', eventId: fee.bill.eventId };
  if (next.kind !== 'answer' || !answer) return null;
  if (answer.kind === 'inquiry' && answer.eventDate?.length === 10) {
    return { label: 'See the day', to: 'given', href: `/vendor-dashboard/customers?seg=dates&day=${answer.eventDate}` };
  }
  if (answer.kind === 'lock_request' && answer.threadId) {
    return { label: 'Chat', to: 'given', href: supplierChatHref(answer.eventId, answer.threadId) };
  }
  return null;
}

/** The doors' plain words (prototype: "Where couples pay you · Add GCash or a bank" · "Credits expiring · ₱X · Sat 31 Oct"). */
export const PAYOUT_DOOR_WORDS = { title: 'Where couples pay you', body: 'Add GCash or a bank' } as const;

export function creditDoorWords(creditPhp: number, tierExpiresAt: string | null): { title: string; body: string } {
  return {
    title: 'Credits expiring',
    body: join([formatPhp(creditPhp), tierExpiresAt ? shortDay(manilaDayKey(tierExpiresAt)) : null]),
  };
}

/* ─── THE SHOP ROW AND "HOW IS BUSINESS" ─────────────────────────────────────────────────────────────────────── */

/**
 * The Shop row's state pill: Not sent (unverified, nothing with Setnayan) · Checking (documents with Setnayan) · Live ·
 * Not yet (approved, hidden). 🛑 W1-B36 (live walk, 18 Nov 2026): the row said "Checking" before anything was sent.
 */
export type ShopPill = 'Not sent' | 'Checking' | 'Live' | 'Not yet';

export function shopPillOf(input: { verified: boolean; findable: boolean; docsWithSetnayan: boolean }): ShopPill {
  if (!input.verified) return input.docsWithSetnayan ? 'Checking' : 'Not sent';
  return input.findable ? 'Live' : 'Not yet';
}

/** "couples can find you" · "send your documents to get Verified" · "Setnayan is checking your documents" · "not shown yet". */
export function shopStateWords(input: { pill: ShopPill; docsWithSetnayan: boolean }): string {
  if (input.pill === 'Not sent') return 'send your documents to get Verified';
  if (input.pill === 'Checking') return input.docsWithSetnayan ? 'Setnayan is checking your documents' : 'send your documents to get Verified';
  return input.pill === 'Live' ? 'couples can find you' : 'not shown yet';
}

/**
 * "312 looked · 14 asked" — the last 28 days: page views (`readTodayViews`, one head count) and new inquiries
 * (counted off the threads the desk already read). The prototype says "booked"; a booked count would be one more
 * request on the busiest supplier screen, so the line says the two figures Today already pays for — the Insights
 * row it opens has the whole funnel. Null when the views were not read: the row then shows no number, never 0.
 */
export function businessLine(f: { views: number | null; asked: number | null }): string | null {
  if (f.views === null) return null;
  return join([`${formatCount(f.views)} looked`, f.asked === null ? null : `${formatCount(f.asked)} asked`]);
}

/* ─── 💸 THE FEE ROWS ─────────────────────────────────────────────────────────────────────────────────────────── */

/**
 * One unpaid booking fee as a Today row (prototype `feeBillRows`): "Booking fee · Cruz wedding" over
 * "₱4,250 · due Tue 20 Oct" — or "overdue since Sat 10 Oct", or "due today". The amount is the bill's own, to the
 * centavo (`feePesos`), never a typed figure. The tone is the escalation `feeDueCopy` decides (`feeDueStage`).
 */
export function feeRowCopy(bill: DueFeeBill, todayPh: string): FeeDisclosure {
  const sent = sentRowCopy(bill, bill.coupleName?.trim() ? `Booking fee · ${bill.coupleName.trim()}` : 'Booking fee');
  if (sent) return sent;
  if (bill.refused) {
    const copy = feeRowCopy({ ...bill, refused: null }, todayPh);
    return { ...copy, detail: `${copy.detail}. ${bill.refused}` };
  }
  const stage = feeDueStage(bill.dueOn, todayPh);
  const when = bill.dueOn ? shortDay(bill.dueOn) : null;
  if (bill.afterEvent) {
    return {
      headline: bill.coupleName?.trim() ? `Booking fee · ${bill.coupleName.trim()}` : 'Booking fee',
      detail: join([feePesos(bill.amountPhp), when ? `last day to pay ${when}` : null]),
      tone: 'due',
    };
  }
  const detail =
    stage === 'overdue'
      ? join([feePesos(bill.amountPhp), when ? `overdue since ${when}` : 'overdue'])
      : stage === 'last_day'
        ? join([feePesos(bill.amountPhp), 'due today'])
        : join([feePesos(bill.amountPhp), when ? `due ${when}` : null]);
  return {
    headline: bill.coupleName?.trim() ? `Booking fee · ${bill.coupleName.trim()}` : 'Booking fee',
    detail,
    tone: stage === 'overdue' || stage === 'last_day' ? 'overdue' : 'due',
  };
}

/**
 * 🔒 THE LOCK, SAID ONCE UNDER THE BILLS — the gate's own sentence (`feeEnforcementSentence`, handed
 * `resolveFeeEnforcement()`'s answer). Enforced: the event is locked from the yes until the fee settles, whatever
 * the due date (checklist D2 X1 — the prototype drew it only when overdue, which is not what the gate does), so it
 * is said whenever a bill is on screen. Not enforced: said only once a bill is overdue, as the overdue bill always has.
 */
export function feeLockLine(all: readonly DueFeeBill[], todayPh: string, enforced: boolean): string | null {
  const bills = all.filter((b) => !b.afterEvent); // registered after the event: no booking yet, so nothing is locked
  if (bills.length === 0) return null;
  if (enforced) return feeEnforcementSentence({ enforced });
  return bills.some((b) => feeDueStage(b.dueOn, todayPh) === 'overdue') ? feeEnforcementSentence({ enforced }) : null;
}

/* ─── NEEDS YOU TODAY (THE ONE BUILD A6 · A7 · A10, v113) ───────────────────────────────────────────────────────────
 *
 * ONE list under "Needs you today · N · 12 MN – 12 MN": one row per thing waiting, in the app's own words
 * (`todayRowWords`), and EVERY ROW JUMPS to the page where it is answered (owner v112 HOLD answer: *"Jump"* — overrides
 * DL 2026-10-28 "EVERYTHING IN PLACE" for Today's rows). Nothing is answered on Today any more: the Next card's priority
 * (`pickSupplierNext`, LIVE's nine rules) became the ROW ORDER, and its doors became rows.
 */

/** The Show dropdown's values (A10) — the kinds `todayRowWords` already names; no "Access requests" (owner Q7: no source). */
export type TodayNeedKind = 'inquiries' | 'bookings' | 'payments' | 'meetings' | 'messages' | 'quotes' | 'reviews' | 'documents';

export const TODAY_SHOW_OPTIONS: ReadonlyArray<{ key: 'all' | TodayNeedKind; label: string }> = [
  { key: 'all', label: 'Everything' },
  { key: 'inquiries', label: 'Inquiries' },
  { key: 'bookings', label: 'Bookings' },
  { key: 'payments', label: 'Payments' },
  { key: 'meetings', label: 'Meetings' },
  { key: 'messages', label: 'Messages' },
  { key: 'quotes', label: 'Quotes & contracts' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'documents', label: 'Documents' },
];

/** Which Show value a desk card belongs to. */
export function needKindOf(kind: WhatsNewCard['kind']): TodayNeedKind {
  switch (kind) {
    case 'inquiry':
      return 'inquiries';
    case 'message':
      return 'messages';
    case 'lock':
    case 'later_payment':
      return 'payments';
    case 'meeting':
      return 'meetings';
    case 'quote_draft':
    case 'contract_draft':
      return 'quotes';
    case 'review':
      return 'reviews';
    case 'lock_request':
    case 'date_change':
    case 'change_order':
    case 'booking_end':
    case 'delete_request':
    case 'mark_complete':
    case 'lock_request_lapsed':
    case 'dispute':
    case 'report':
      return 'bookings';
  }
}

/**
 * Where a desk card's row JUMPS — the page its answer is given on. The row's own door when it has one (a quote or
 * contract never sent, a dispute), else the place `answerNext` already sends that kind; a closed line (a lapsed ask)
 * opens the client's Details. A logged payment opens the client's Payment page (Confirm received · Not received).
 * Never `{ to: 'today' }`: a Today row that pointed back at Today would be a door onto itself.
 */
export function todayRowTarget(card: WhatsNewCard, now: number): SupplierNextTarget {
  const words = todayRowWords(card, now);
  if (words.door) return words.door;
  if (card.kind === 'lock') return { to: 'card', eventId: card.eventId, tab: 'payments' };
  if (card.kind === 'lock_request_lapsed') return { to: 'card', eventId: card.eventId, tab: 'details' };
  return answerNext(card, null, now).target;
}

export type TodayNeed = {
  key: string;
  kind: TodayNeedKind | null;
  label: string;
  line: string;
  icon: TodayRowIcon;
  pill?: TodayRowWords['pill'];
  lineTone?: 'warn' | 'danger' | null;
  target: SupplierNextTarget;
};

/** A desk card → its Needs-you row. */
export function todayNeedOf(card: WhatsNewCard, now: number): TodayNeed {
  const w = todayRowWords(card, now);
  return {
    key: card.id,
    kind: needKindOf(card.kind),
    label: w.label,
    line: w.line,
    icon: w.icon,
    pill: w.pill ?? null,
    lineTone: w.lineTone ?? null,
    target: todayRowTarget(card, now),
  };
}

/** A door (`supplierWaiting().doors`) → its row. Credit, gift and where-couples-pay are payments; the rest stand alone. */
export function doorNeed(d: SupplierWaitingDoor): TodayNeed {
  const icon: Record<SupplierWaitingDoorId, TodayRowIcon> = { setup: 'check', findable: 'shop', credit: 'clock', gift: 'clock', payout: 'peso' };
  return {
    key: `door-${d.id}`,
    kind: d.id === 'payout' || d.id === 'credit' ? 'payments' : null,
    label: d.label,
    line: d.line,
    icon: icon[d.id],
    lineTone: 'warn',
    target: d.target,
  };
}
