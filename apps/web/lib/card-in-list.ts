/**
 * S6 · THE SERVICE CARD, ONCE IT IS IN THE LIST — owner-approved drawing `prototypes/suppliers_simplest_2026-12-02/`
 * (3 Dec 2026):
 *
 *   ✓ In your list · Quote in · ₱… · until Dec 10
 *   ⫿ Compare with 3 others in Photo & Video ›        (when the category has others, and this one is not booked)
 *   ★ Put in my set                                    (not once booked or a fee is due — the set holds them already)
 *   ✕ Take off my list                                 (same)
 *                                    [ See the quote in chat ]   ← its one main button, by state:
 *
 *   Not in list → ＋ Add to list · Not asked → Ask for a quote · Asked → Open chat · Quote in → See the quote in chat ·
 *   Deal locked → Pay the reservation fee · Booked → Open chat
 *
 * Pure. Nothing here re-decides a rule: the state is My list's own `listStateOf`, the line its `askAwareLineOf`, a fee
 * due the Booked row's rule (a booking at `contracted` whose deposit step still needs the couple), booked
 * `isBookedStatus` (`BOOKED_EVENT_VENDOR_STATUSES`). The read is `lib/card-in-list.server.ts`.
 */
import { isBookedStatus } from './booked-status';
import { depositNeedsAction, depositStepHref, type DepositStep } from './deposit-pay-step';
import type { LockRequestState } from './lock-request-state';
import { askAwareLineOf, listStateOf, quoteOf, type ListState } from './my-list';
import { routes } from './routes';
import { formatCount } from './format-number';
import type { SupplierStanding } from './supplier-standing';

export const CARD_LIST_WORDS = {
  inList: 'In your list',
  add: 'Add to list',
  ask: 'Ask for a quote',
  openChat: 'Open chat',
  seeQuote: 'See the quote in chat',
  pay: 'Pay the reservation fee',
  putInSet: 'Put in my set',
  inSet: 'In your set · take out',
  takeOff: 'Take off my list',
} as const;

/** One supplier's list row on the couple's event, as the read found it. */
export type CardListRow = {
  /** `event_vendors.vendor_id`. */
  vendorId: string;
  /** The raw `event_vendors.status`. */
  status: string;
  lockRequestState: LockRequestState | null;
  /** The chat with this shop on this event, if anyone wrote. */
  threadId: string | null;
  /** That chat's `inquiry_status` — "Said yes · waiting for their quote" once they accepted (live walk M13). */
  inquiryStatus?: string | null;
  /** The ★'s group; null → this row cannot carry a ★. */
  planGroupId: string | null;
};

export type CardInListFacts = {
  eventId: string;
  /** Null → not in the list. */
  row: CardListRow | null;
  standing: SupplierStanding | null;
  /** Read only for a booking at `contracted` (as the page reads it); null otherwise. */
  depositStep: DepositStep | null;
  /** The category My list draws this supplier under, and how many OTHERS wait in it (not booked). */
  category: { tile: string; label: string; others: number } | null;
  starOn: boolean;
};

export type CardMain =
  | { kind: 'add'; label: string }
  /** The shop page's own Inquire — the same press "Choose this service" was. */
  | { kind: 'ask'; label: string }
  | { kind: 'chat' | 'quote' | 'pay'; label: string; href: string };

export type CardInList =
  | { inList: false; main: CardMain }
  | {
      inList: true;
      state: ListState;
      line: string;
      main: CardMain;
      compare: { words: string; href: string } | null;
      star: { on: boolean; planGroupId: string; vendorId: string } | null;
      canRemove: boolean;
      vendorId: string;
    };

export function compareWords(others: number, label: string): string {
  return `Compare with ${formatCount(others)} other${others === 1 ? '' : 's'} in ${label}`;
}

export function cardInListOf(f: CardInListFacts): CardInList {
  const row = f.row;
  if (!row) return { inList: false, main: { kind: 'add', label: CARD_LIST_WORDS.add } };
  const payDue = row.status === 'contracted' && f.depositStep != null && depositNeedsAction(f.depositStep);
  const state = listStateOf({
    v: { status: isBookedStatus(row.status) ? 'locked' : 'considering', threadId: row.threadId, inquiryStatus: row.inquiryStatus ?? null },
    standing: f.standing,
    payDue,
  });
  const chat = row.threadId ? routes.dashboard.messages.detail(f.eventId, row.threadId) : null;
  const workspace = routes.dashboard.vendors.workspace(f.eventId, row.vendorId);
  const main: CardMain =
    state === 'to_pay'
      ? { kind: 'pay', label: CARD_LIST_WORDS.pay, href: depositStepHref(f.eventId, row.vendorId) }
      : state === 'booked'
        ? { kind: 'chat', label: CARD_LIST_WORDS.openChat, href: chat ?? workspace }
        : state === 'quote_in' && chat
          ? { kind: 'quote', label: CARD_LIST_WORDS.seeQuote, href: chat }
          : chat
            ? { kind: 'chat', label: CARD_LIST_WORDS.openChat, href: chat }
            : { kind: 'ask', label: CARD_LIST_WORDS.ask };
  // Booked or a fee due: the set holds them already, and taking them off is the cancel flow, not this card.
  const settled = state === 'booked' || state === 'to_pay';
  return {
    inList: true,
    state,
    line: askAwareLineOf(state, row.lockRequestState, quoteOf(f.standing), row.inquiryStatus ?? null),
    main,
    compare:
      !settled && f.category && f.category.others > 0
        ? { words: compareWords(f.category.others, f.category.label), href: routes.dashboard.vendors.compareInList(f.eventId, f.category.tile) }
        : null,
    star: !settled && row.planGroupId ? { on: f.starOn, planGroupId: row.planGroupId, vendorId: row.vendorId } : null,
    canRemove: !settled,
    vendorId: row.vendorId,
  };
}

/** The read's answer, drawn: 'unread' stays said ("Couldn't read your list"), never a not-in-list card. */
export function cardInListViewOf(read: CardInListFacts | 'unread'): CardInList | 'unread' {
  return read === 'unread' ? 'unread' : cardInListOf(read);
}
