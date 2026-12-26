/**
 * lib/work-credits.ts — 🤝 THEY WORKED OUR EVENT: a credit, not a booking.
 *
 * For 30 days after the event the hosts may name a shop that worked it (`lib/after-the-day-adds.ts` counts the days, as
 * it does for photos). The shop says yes or no. A yes names the shop in the Story and lets it add its own photos there.
 * No price, no plan, no reminder; a review only when the hosts press "Leave a review".
 *
 * WHERE SETNAYAN CONNECTED THEM (owner, 26 Dec 2026) the yes is "Register this as a booking": the normal booking fee, on
 * the last quote sent before the event ended. Until that fee is settled there is no booking, and the hosts read only
 * "Not listed yet" — never a word about the shop's fee. A shop never met here is free, as before.
 *
 * The rules live in the database (migrations 20271407538216 and 20271408058269: `work_credit_host` · `work_credit_shop` ·
 * `work_credit_register` · `work_credit_price`). Each answers one
 * word, and this file says it in a sentence. PURE — no I/O.
 */

import type { AgreeGiftBasis } from './agree-gifts';
import type { FeeDisclosure } from './booking-fee-disclosure';
import { OVERDUE_FEE_STOPS_NEW_BOOKINGS } from './booking-fee-lock';

export type WorkCreditStatus = 'asked' | 'accepted' | 'declined' | 'removed' | 'waiting' | 'booked' | 'lapsed';

/** 💬 Rule 1, said only to a shop Setnayan did not connect to the event. One place, so it is easy to change. */
export const NO_FEE_LINE = 'It is not a booking and there is no fee.';

/** One credit as the hosts' list draws it. */
export type HostCredit = { creditId: string; shopId: string; name: string; status: Exclude<WorkCreditStatus, 'removed' | 'booked'>; reviewed: boolean; /** The shop entered this price and waits for the hosts' yes. Centavos. */ priceAsk: number | null };

/** One credit as the shop's list draws it. */
export type ShopCredit = {
  creditId: string;
  eventId: string;
  eventName: string;
  date: string | null;
  status: 'asked' | 'accepted' | 'waiting';
  /** The 30 days are running: an ask can be answered yes, and photos can be added. */
  open: boolean;
  /** Setnayan connected them: the yes is a booking. Null = rule 1, free. `'unread'` = we could not read which. */
  deal: ShopCreditDeal | 'unread' | null;
};

/** The booking behind a credit, as the shop reads it. Nothing here is ever sent to the hosts. */
export type ShopCreditDeal = {
  /** "You and the couple met on Setnayan: your quote of 3 May." */
  reason: string;
  price: { state: 'ready' | 'none' | 'asked' | 'checking'; text: string | null; centavos: number | null; fromQuote: boolean };
  fee: FeeDisclosure | null;
  /** The last day to pay, said before the yes and again on the bill. Null when nothing is billed. */
  lastDay: string | null;
  gifts: AgreeGiftBasis | null;
  /** Said plainly when the couple's Papic, or adding photos, is off. */
  papicOff: string | null;
  /** Waiting for the fee: where to pay, and whether the money was sent already. */
  payHref: string | null;
  sent: boolean;
};

/** Said when the hosts press an older "add" button after the last day (`workedOurEventFirst`). */
export const WORKED_OUR_EVENT_FIRST = 'Your event is over. Add this supplier on your Suppliers page, under “They worked our event”.';

/** What the hosts' group needs. `rows` null = the read was refused, never "none". */
export type HostCreditsFace = { canAdd: boolean; until: string | null; rows: readonly HostCredit[] | null };

const LATE = 'The 30 days after the event have passed.';

/** The hosts' function → what is said. `ok` false = nothing was saved. */
export function hostCreditWords(answer: string | null | undefined, shop: string): { ok: boolean; text: string } {
  switch (answer) {
    case 'added':
    case 'again':
      return { ok: true, text: `${shop} was asked. We tell you when they answer.` };
    case 'removed':
      return { ok: true, text: `${shop} is off your list.` };
    case 'review':
      return { ok: true, text: `${shop} can be reviewed now.` };
    case 'already':
      return { ok: false, text: `${shop} is already on this list.` };
    case 'booked':
      return { ok: false, text: `${shop} is already booked for this event.` };
    case 'declined':
      return { ok: false, text: `${shop} said they did not work this event.` };
    case 'not_yet':
      return { ok: false, text: 'You can add them once the event is over.' };
    case 'over':
      return { ok: false, text: `${LATE} Suppliers can no longer be added.` };
    case 'no_date':
      return { ok: false, text: 'Set the event’s date first.' };
    case 'no_shop':
      return { ok: false, text: 'That shop can’t be added right now.' };
    case 'checking':
      return { ok: false, text: 'We are still finishing this one. Try again tomorrow.' };
    case 'price_yes':
      return { ok: true, text: `Saved. ${shop} was told.` };
    case 'price_no':
      return { ok: true, text: `Saved. ${shop} was asked for the right price.` };
    case 'too_many':
      return { ok: false, text: 'That’s the most this list can hold.' };
    case 'gone':
      return { ok: false, text: 'That changed while you were here. Reload the page.' };
    case 'not_host':
      return { ok: false, text: 'Only the hosts can do this.' };
    default:
      return { ok: false, text: 'We couldn’t save that. Nothing changed — please try again.' };
  }
}

/** The shop's function → what is said. */
export function shopCreditWords(answer: string | null | undefined): { ok: boolean; text: string } {
  switch (answer) {
    case 'accepted':
      return { ok: true, text: 'Accepted. You can add your photos now.' };
    case 'declined':
      return { ok: true, text: 'Done. Your shop is not named for this event.' };
    case 'already':
      return { ok: false, text: 'This was already answered.' };
    case 'registered':
    case 'waiting':
      return { ok: true, text: 'Registered. Pay the booking fee below and your shop is listed.' };
    case 'booked_now':
      return { ok: true, text: 'Done. Your shop is on their event now.' };
    case 'register':
      return { ok: true, text: 'You and the couple met on Setnayan, so this is a booking. Read it below before you say yes.' };
    case 'price_sent':
      return { ok: true, text: 'Sent. The hosts are asked if that is the price.' };
    case 'price_check':
      return { ok: true, text: 'Setnayan is checking the price. You can answer once that is done.' };
    case 'price_set':
      return { ok: false, text: 'The price is already set. If it is wrong, press “This price is wrong”.' };
    case 'price_waiting':
      return { ok: false, text: 'The hosts have not said yes to the price yet.' };
    case 'no_price':
    case 'bad_price':
      return { ok: false, text: 'Enter the price of this booking first.' };
    case 'checking':
      return { ok: false, text: 'You sent a payment for this. We check it first, within 24 hours.' };
    case 'no_proof':
      return { ok: false, text: 'That changed while you were here. Reload the page.' };
    case 'bookings_closed':
      return { ok: false, text: 'Setnayan is not taking bookings right now. Please try again later.' };
    case 'fee_overdue':
      return { ok: false, text: `A booking fee is overdue. ${OVERDUE_FEE_STOPS_NEW_BOOKINGS}` };
    case 'no_shop':
      return { ok: false, text: 'Your shop is not on Find right now, so it can’t be listed. Check your papers and your shop’s page first.' };
    case 'booked':
      return { ok: false, text: 'Your shop is already booked for this event.' };
    case 'taken':
      return { ok: false, text: 'The event already has a supplier booked for this. Setnayan was told and will look at it.' };
    case 'gift_none':
      return { ok: false, text: 'Pick at least 1 gift for the couple.' };
    case 'gift_needs_stock':
      return { ok: false, text: 'You have none of that gift left. Pick another one.' };
    case 'gift_over_limit':
    case 'gift_too_many':
      return { ok: false, text: 'That is more than your gift limit. Take one off.' };
    case 'gift_unknown_pack':
      return { ok: false, text: 'That gift can’t be given now. Pick another one.' };
    case 'over':
      return { ok: false, text: `${LATE} This can no longer be accepted.` };
    case 'gone':
      return { ok: false, text: 'The hosts took this back.' };
    default:
      return { ok: false, text: 'We couldn’t save that. Nothing changed — please try again.' };
  }
}

/** The line under a shop's name on the hosts' list. */
export function hostCreditLine(status: HostCredit['status']): string {
  if (status === 'accepted') return 'In your Story';
  if (status === 'waiting') return 'Not listed yet';
  if (status === 'lapsed') return 'Not listed';
  return status === 'asked' ? 'Waiting for their answer' : 'They said they did not work this event';
}

/** One row of the admin's "Credits to look at", as the database returns it. */
export type CreditLookRow = {
  credit_id: string;
  event_id: string;
  vendor_profile_id: string;
  status: string;
  asked_at: string;
  found_at: string | null;
  saved_at: string | null;
  chat_at: string | null;
  quote_at: string | null;
  quote_centavos: number | string | null;
  lock_asked_at: string | null;
  joined_at: string | null;
  typed_at: string | null;
  price_centavos: number | string | null;
  price_from: string | null;
  price_confirmed_at: string | null;
  price_doubt_at: string | null;
  price_doubt_note: string | null;
  held_up: string | null;
};

/** What a person must look at on a credit that is a booking. Null = nothing: only what came before is listed. */
export function creditTrouble(r: CreditLookRow, money: (centavos: number) => string): string | null {
  const all = [
    r.price_doubt_at ? `the shop says its quote is not the price${r.price_doubt_note ? `: “${r.price_doubt_note}”` : ''}` : null,
    r.price_from === 'shop' && r.price_centavos != null ? `the shop entered ${money(Number(r.price_centavos))}, ${r.price_confirmed_at ? 'the hosts said yes' : 'the hosts have not answered'}` : null,
    r.held_up === 'taken' ? 'the event already has a supplier booked for this' : null,
    r.held_up === 'booking' ? 'the fee is paid but the booking could not be made' : null,
    r.held_up === 'gift' ? 'booked, but the gift could not be given' : null,
  ].filter((x): x is string => x !== null);
  return all.length ? all.join(' · ') : null;
}

/** "You and the couple met on Setnayan: your quote of 3 May." A shop's own client reads about the quote, not the meeting. */
export function metLine(metBy: string, day: string | null, ownClient: boolean): string {
  const what = metBy === 'quote' ? 'your quote' : metBy === 'ask' ? 'they asked to book you' : 'your chat';
  const when = day ? (metBy === 'ask' ? ` on ${day}` : ` of ${day}`) : '';
  return ownClient ? `This was arranged on Setnayan: ${what}${when}.` : `You and the couple met on Setnayan: ${what}${when}.`;
}

/** What came before the credit, oldest first, each with its day. */
export function creditReasons(r: CreditLookRow, day: (iso: string) => string, money: (centavos: number) => string): string[] {
  const all: Array<[string | null, string]> = [
    [r.found_at, 'found on Setnayan'],
    [r.saved_at, 'saved from search'],
    [r.typed_at, 'typed by hand, same shop'],
    [r.joined_at, 'joined from the hosts’ link'],
    [r.chat_at, 'chat opened'],
    [r.quote_at, r.quote_centavos == null ? 'quoted' : `quoted ${money(Number(r.quote_centavos))}`],
    [r.lock_asked_at, 'asked to book'],
  ];
  return all
    .filter((x): x is [string, string] => x[0] !== null)
    .sort((a, b) => Date.parse(a[0]) - Date.parse(b[0]))
    .map(([at, words]) => `${words} ${day(at)}`);
}
