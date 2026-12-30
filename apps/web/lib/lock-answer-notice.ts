/**
 * WHAT THE SUPPLIER IS TOLD AFTER THEY ANSWER A BOOKING ASK.
 *
 * 🔴 WHY THIS FILE EXISTS. `vendorAgreeToLock` / `vendorDeclineLock` end with
 * `redirect('/vendor-dashboard?lock_agree=<status>')`. Until this module, a grep
 * of the whole app for `lock_agree` returned exactly ONE hit — that redirect.
 * NOTHING READ IT. So every refusal the RPC can return landed as a page reload
 * with the request card still sitting there, and a supplier who pressed Agree
 * and was refused saw the same page, the same card, and no message at all.
 * Success is self-evident (the card disappears); every failure was
 * indistinguishable from a dead button.
 *
 * 🔑 THE STATUS LIST IS NOT HAND-KEPT. `vendor_agree_to_lock` and
 * `vendor_decline_lock` are the authority, and
 * `tests/db/every-lock-answer-has-a-sentence.db.test.ts` reads their REPLAYED
 * bodies, extracts every `jsonb_build_object('status', '<x>' …)` literal, and
 * fails if any of them has no sentence here. Add a status in SQL and the guard
 * tells you; it cannot go quiet.
 *
 * 🗣 PLAIN ENGLISH, AND ACTIONABLE. The reader is a shop owner, not an
 * engineer: every line says what happened and what they can do about it. No
 * status codes, no table names.
 */

import { formatPhp } from '@/lib/php';
import { askToAddTheGift } from '@/lib/agree-gifts';
import { whoPaysTheBookingFee } from '@/lib/shop-money-people';
import { BOOKINGS_CLOSED_SUPPLIER_MESSAGE } from './bookings-open';
import { HOLD_WORDS } from './service-plan-hold';
import { payPath } from './pay-path';
import { OVERDUE_FEE_STOPS_NEW_BOOKINGS } from './booking-fee-lock';

/** Whether the notice is good news, a refusal, or a nothing-changed. */
export type LockAnswerTone = 'ok' | 'refused' | 'noop';

export type LockAnswerNotice = {
  tone: LockAnswerTone;
  text: string;
  /**
   * A door the sentence asks the supplier to go through (the booking-fee pay hub when the couple's news waits on it).
   * Drawn where the page has no Pay of its own (the thread); Today and the customer card already draw the new bill
   * with its Pay right under the sentence (`BookingFeeBills`), so they say the sentence and let that Pay be the door.
   */
  door?: { label: string; href: string };
  /** Draw the door on EVERY surface, the customer card too — where no other control on the page goes there (the gift). */
  doorEverywhere?: boolean;
};

/** Extra facts the RPC hands back alongside a refusal. */
export type LockAnswerContext = {
  /** `resolve_others_first` — how many other couples are waiting on this date. */
  competing?: number | null;
  /**
   * `ok` — the yes left a BILLED, UNPAID booking fee (`vendorAgreeToLock`'s `feeBilledUnpaid`; it rides the redirect
   * as `&fee=held`, read by `lockAgreeFeeHeld`). Since 9 Dec 2026 the couple is told at the yes all the same
   * (decision 4, option B); this only says the supplier's fee is due.
   */
  feeHeld?: boolean;
  /**
   * 💳 RW-38 (walk 13 Nov 2026): is the unpaid fee gating THIS event's details and day-of tools right now
   * (`resolveFeeEnforcement` — the env switch AND `platform_settings.fee_unlocks_event_enforced`)? Read by the page,
   * never assumed; absent = not gating, and the notice then claims no gate.
   */
  feeLocksEvent?: boolean;
  /** `ok` with a bill somebody else pays (`&fee=theirs`): that person's name, and the client's. No door to pay is drawn. */
  feePayer?: string | null;
  bookedWith?: string | null;
  /** 💳 Where "Pay the booking fee" goes: that fee's pay page when known (`lockAgreePayHref`), else the list. */
  payHref?: string;
  /**
   * `hall_taken` (owner 2026-10-14 🏛, prototype "A + B asked, A taken") — which of the card's halls are already taken
   * that day, and which of the shop's halls are free to offer instead (`vendor_card_halls_on`, read before the yes).
   * `schedule_full` reuses `taken` for the full team schedules' names (`fullSchedulesOfAsk`).
   */
  halls?: { taken: string[]; free: string[] } | null;
  /** `price_changed` — what the booking comes to now (`priceNowOf`); unknown → the sentence names no amount. */
  priceNow?: number | null;
  /**
   * `service_on_hold` (owner 2026-11-06, SERVICES LIFE CYCLE) — the name of the asked-for service the PLAN holds, read
   * live by the customer card (`heldServiceOfAsk`). Unknown → the sentence says "the service they asked for".
   */
  heldService?: string | null;
  /**
   * 🎁 `gift_needed` (owner 20–21 Nov) — the "Your gifts" store with the gift chosen and the way back, built by the
   * action (`giftStoreHref`) and read back through `lockAgreeGiftBuy`. Absent → the store with no way back.
   */
  giftBuy?: string | null;
  /** The iPhone app (store shell) sells nothing: the gift door opens Your gifts without a Buy word. */
  storeShell?: boolean;
};

/** The answer as somebody who may not buy for the shop reads it: the same refusal, and who can add the gift. */
export function lockAnswerFor(notice: LockAnswerNotice | null, mayBuy: boolean, buyers?: string): LockAnswerNotice | null {
  if (mayBuy || !notice?.door?.href.startsWith('/vendor-dashboard/shop/promote')) return notice;
  return { ...notice, text: `${notice.text} ${askToAddTheGift(buyers)}`, door: undefined };
}

/** The store door the action sent back (`&gift_buy=`), only if it is the store's own address. */
export function lockAgreeGiftBuy(raw: unknown): string | null {
  return typeof raw === 'string' && /^\/vendor-dashboard\/shop\/promote(\?[A-Za-z0-9_=&%.\-]*)?#gifts$/.test(raw) ? raw : null;
}

/** The redirect's hall names (`&taken=` · `&free=`), one spelling written by `vendorAgreeToLock` and read here. */
export function lockAgreeHallsParam(halls: { taken: string[]; free: string[] }): string {
  const enc = (a: string[]) => encodeURIComponent(a.join('|'));
  return `&taken=${enc(halls.taken)}&free=${enc(halls.free)}`;
}
/** Read `?taken=` / `?free=` back — null when the answer was not about halls. */
export function lockAgreeHalls(taken: unknown, free: unknown): { taken: string[]; free: string[] } | null {
  const list = (v: unknown) => (typeof v === 'string' && v ? v.split('|').map((x) => x.trim()).filter(Boolean).slice(0, 12) : []);
  const t = list(taken);
  return t.length > 0 ? { taken: t, free: list(free) } : null;
}
const andList = (a: string[]) => (a.length <= 1 ? (a[0] ?? '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const orList = (a: string[]) => (a.length <= 1 ? (a[0] ?? '') : `${a.slice(0, -1).join(', ')} or ${a[a.length - 1]}`);

/** The redirect's `fee` value when the yes left a billed, unpaid fee — the one spelling, written and read here. */
export const LOCK_AGREE_FEE_HELD = 'held';
/** Read `?fee=` back: true only for the one spelling `vendorAgreeToLock` writes. */
export function lockAgreeFeeHeld(raw: unknown): boolean {
  return raw === LOCK_AGREE_FEE_HELD;
}
/** The redirect's `fee` value when the person who said yes is not the one the fee is billed to: only that person can open it. */
export const LOCK_AGREE_FEE_THEIRS = 'theirs';
/** RW-38: the booking stands for the couple whatever the supplier owes us. */
export const BOOKING_STANDS = 'You took the booking — it stands for the couple whatever happens.';
/** RW-38: what is owed, plainly. */
export const FEE_DUE = 'Your Setnayan booking fee for it is due.';
/** ⏳ True since 9 Dec 2026 (decision 4, option B): the couple hears the yes at once, billed fee or not. */
export const COUPLE_TOLD_AT_THE_YES = 'The couple has been told.';
/** ⏳ When it falls due (decision 4 + d6c0c64f (a)): 7 days after the couple's first payment. */
export const FEE_DUE_AFTER_FIRST_PAYMENT = 'It falls due 7 days after the couple’s first payment.';
/** Where the supplier pays when no one fee is known — the shipped booking-fee hub (each due bill has its Pay there). */
const PAY_THE_FEE_HREF = '/vendor-dashboard/booking-fees';
/** The redirect's search param that names the fee the yes just left (`payLaterHref` writes it). */
export const LOCK_AGREE_REF_PARAM = 'ref';
/** An order reference as the pay page takes it: letters, digits and dashes, nothing that could leave the site. */
const ORDER_REFERENCE = /^[A-Za-z0-9][A-Za-z0-9-]{3,63}$/;
/**
 * 💳 "Pay the booking fee" opens THAT fee's pay page when the redirect names it (`?ref=`, plan #8939 § 8 item 1), else
 * the list. The value is never trusted as posted: only a plain order reference becomes a link.
 */
export function lockAgreePayHref(raw: unknown): string {
  return typeof raw === 'string' && ORDER_REFERENCE.test(raw.trim()) ? payPath(raw.trim()) : PAY_THE_FEE_HREF;
}

const AGREE: Record<string, (ctx: LockAnswerContext) => LockAnswerNotice> = {
  // ⏳ The couple is told at the yes, billed fee or not (decision 4, option B). `ctx.feeHeld` now means only "the yes
  // left a billed, unpaid fee" — so the supplier is told it is due, when, and given the Pay door to THAT fee.
  ok: (ctx) =>
    ctx.feePayer
      ? {
          tone: 'ok',
          text: `You’re booked${ctx.bookedWith ? ` with ${ctx.bookedWith}` : ''}. ${COUPLE_TOLD_AT_THE_YES} ${whoPaysTheBookingFee(ctx.feePayer)}`,
        }
      : ctx.feeHeld
      ? {
          tone: 'ok',
          // RW-38 (walk 13 Nov 2026): the couple is never hurt by the supplier's fee (DECISION_LOG 2026-11-12) — the
          // booking stands; what the unpaid fee gates is the SUPPLIER's side, said only when the live gate is on.
          text: ctx.feeLocksEvent
            ? `${BOOKING_STANDS} ${COUPLE_TOLD_AT_THE_YES} ${FEE_DUE} ${FEE_DUE_AFTER_FIRST_PAYMENT} Paying it opens this event’s details and day-of tools.`
            : `${BOOKING_STANDS} ${COUPLE_TOLD_AT_THE_YES} ${FEE_DUE} ${FEE_DUE_AFTER_FIRST_PAYMENT}`,
          door: { label: 'Pay the booking fee', href: ctx.payHref ?? PAY_THE_FEE_HREF },
        }
      : {
          tone: 'ok',
          text: 'You took the booking. The couple has been told. They pay you with the payment details in your shop.',
        },
  already: () => ({
    tone: 'noop',
    text: 'You had already agreed to this one — nothing changed.',
  }),
  // The price moved between the page and the press (`vendor_agree_to_price`): nothing was booked, the ask still waits.
  price_changed: (ctx) => ({
    tone: 'refused',
    text: `The price changed${ctx.priceNow ? ` to ${formatPhp(ctx.priceNow)}` : ''} since you opened this. Please check it and answer again.`,
  }),
  not_requested: () => ({
    tone: 'noop',
    text: 'There is nothing to answer here — this couple has not asked you to take the booking.',
  }),
  not_pending: () => ({
    tone: 'refused',
    text: 'This request is already closed, so it can no longer be agreed to. If they still want you, ask them to send the booking again.',
  }),
  expired: () => ({
    tone: 'refused',
    text: 'This request ran out of time before it was answered, so it has closed. If the couple still wants you, ask them to send it again.',
  }),
  group_taken: () => ({
    tone: 'refused',
    text: 'The couple has already booked someone else for this job, so the request is closed. Nothing you can do here.',
  }),
  resolve_others_first: (ctx) => ({
    tone: 'refused',
    text:
      (ctx.competing && ctx.competing > 0
        ? `${ctx.competing} other ${ctx.competing === 1 ? 'couple is' : 'couples are'} still waiting on you for that same date. `
        : 'Other couples are still waiting on you for that same date. ') +
      'Answer them first — take one or turn the rest down — then come back and agree to this one. Nobody should be left hanging.',
  }),
  slot_full: () => ({
    tone: 'refused',
    text: 'That time slot is already full on that date, so this booking cannot be added to it. Raise the slot\u2019s capacity in your calendar if you can take more, or turn this one down.',
  }),
  daily_limit_reached: () => ({
    // The card's own "Bookings per day" (vendor_services.daily_capacity) is
    // already used up on that date — counted by the same number the couple's
    // ask and the bench search use. No number is printed: the RPC decides it.
    tone: 'refused',
    text: 'That date already has as many bookings for this service as your “Bookings per day” allows, so this one cannot be added. If you can take more, raise “Bookings per day” on this service; if not, turn this one down so the couple can look elsewhere.',
  }),
  // 🚪 Bookings are closed on Setnayan (owner 2026-11-02, `lib/bookings-open.ts`, door 6) — said by the app, not the RPC.
  bookings_closed: () => ({
    tone: 'refused',
    text: BOOKINGS_CLOSED_SUPPLIER_MESSAGE,
  }),
  not_verified: () => ({
    tone: 'refused',
    text: 'Setnayan has not approved your shop yet, so a couple cannot book you. Finish your shop verification and this booking can go through.',
  }),
  // 🧭 The card this ask names is on a PLAN hold (owner 2026-11-06, SERVICES LIFE CYCLE (5)) — said by the app before
  // the RPC, and by the trigger `a_held_service_takes_no_booking` if anything reaches it anyway.
  // The door rides along for surfaces with no pill of their own (Today's status line); the customer card draws the
  // "Pick which stay on" pill in place of Agree instead, and its red line carries no link.
  service_on_hold: (ctx) => ({
    tone: 'refused',
    text: HOLD_WORDS.refusedYes(ctx.heldService),
    door: { label: HOLD_WORDS.door, href: '/vendor-dashboard/services#stay-on' },
  }),
  // 💸 A TOP-UP ELSEWHERE IS OVERDUE (owner 2026-11-12, top-up rule 4 — "they cannot accept a new booking until they
  // have settled"). Only an OVERDUE top-up carries over; a held one never does. Said by the app before the RPC.
  top_up_owed: () => ({
    tone: 'refused',
    text: 'A booking fee top-up from a past event is still unsettled, so a new booking cannot be accepted yet. Settle it and this booking can go through — your conversation with the couple stays open.',
    door: { label: 'Booking fees', href: '/vendor-dashboard/booking-fees' },
  }),
  // ⛔ ONE OF THIS SHOP'S BOOKING FEES IS OVERDUE (owner 9 Dec 2026, DECISION_LOG d6c0c64f (b): "cannot say yes to a new
  // booking until it is paid"). Said by the app before the RPC (`bookingShopHasOverdueFee`), and by the trigger
  // `event_vendors_refuse_yes_while_fee_overdue` if anything reaches it anyway. The door is the bills, where each has Pay.
  fee_overdue: () => ({
    tone: 'refused',
    text: `A booking fee is overdue, so this booking cannot be accepted yet. ${OVERDUE_FEE_STOPS_NEW_BOOKINGS} Pay it and this booking can go through — your conversation with the couple stays open.`,
    door: { label: 'Pay the booking fee', href: PAY_THE_FEE_HREF },
  }),
  // ⬜ The ask's day is one the shop CLOSED on its calendar (owner 2026-11-14, "Grey: no ask, no book") — said by the
  // app before the RPC (`closedDayOfAsk`). The ask may predate the closure; the couple is not booked.
  day_closed: () => ({
    tone: 'refused',
    text: 'You closed this date on your calendar, so this booking cannot be taken. Open the date again in Dates if you can take it, or turn this one down so the couple can look elsewhere.',
    door: { label: 'Dates', href: '/vendor-dashboard/customers?seg=dates' },
  }),
  // 📶 EXPO MODE (owner 2026-11-24, team-clash rule 1 — "only the holder can book them"): a teammate holds this day, so
  // the database refused the yes (`event_vendors_respect_offline_holds`). Nothing was booked; the ask stays open.
  date_held: () => ({
    tone: 'refused',
    text: 'A teammate is holding this date for expo mode, so only they can take this booking until they let it go. Nothing was booked — the couple’s ask stays open.',
    door: { label: 'Dates', href: '/vendor-dashboard/customers?seg=dates' },
  }),
  // 📊 RENTED BY THE PIECE (Availability plan step 4, owner ruling 2): the supplier says how many pieces at the yes.
  pieces_needed: () => ({
    tone: 'refused',
    text: 'This card rents by the piece, so say how many you can give. Open this client in Clients, type the number, then agree. Nothing was booked yet.',
  }),
  // The pieces asked would go past what the card has that day (`set_booked_quantity`, all or nothing).
  pieces_full: () => ({
    tone: 'refused',
    text: 'You don’t have that many pieces free on that date, so this booking was not taken. Agree to fewer, or turn this one down.',
    door: { label: 'Dates', href: '/vendor-dashboard/customers?seg=dates' },
  }),
  hall_taken: (ctx) => {
    const taken = ctx.halls?.taken ?? [];
    const free = ctx.halls?.free ?? [];
    const what = taken.length > 0 ? `${andList(taken)} ${taken.length === 1 ? 'is' : 'are'} booked that day` : 'A hall this card uses is booked that day';
    return {
      tone: 'refused',
      text:
        `${what}, so this booking cannot be held. ` +
        (free.length > 0 ? `Offer ${orList(free)} instead — ${free.length === 1 ? 'it is' : 'they are'} free that day — or turn this one down.` : 'Every hall is taken that day — turn this one down so the couple can look elsewhere.'),
    };
  },
  // 👥 A TEAM SCHEDULE this booking uses is already full that day (walk 22 Nov 2026, `fullSchedulesOfAsk`) — said by the
  // app before the RPC, by the deposit gate's own count. The names ride `?taken=` like the halls'.
  schedule_full: (ctx) => {
    const full = ctx.halls?.taken ?? [];
    const what = full.length > 0 ? `${andList(full)} ${full.length === 1 ? 'is' : 'are'} already full that day` : 'A schedule this card uses is already full that day';
    return {
      tone: 'refused',
      text: `${what}, so this booking cannot be taken. If you can take more that day, raise how many a day it takes in Dates; if not, turn this one down so the couple can look elsewhere.`,
      door: { label: 'Dates', href: '/vendor-dashboard/customers?seg=dates' },
    };
  },
  // 📅 The schedules this booking uses could not be read (`fullSchedulesOfAsk` answered `null`): no yes on a guess.
  date_not_checked: () => ({
    tone: 'refused',
    text: 'We couldn’t check the date just now, so nothing was booked. Please try again.',
  }),
  // 🎁 EVERY BOOKING NEEDS AT LEAST 1 GIFT (owner 20 Nov), and out of a gift you buy it then come back (21 Nov).
  // Refused BEFORE the yes (a dry run), so nothing was booked.
  gift_needed: (ctx) => ({
    tone: 'refused',
    text: 'Every booking needs at least 1 gift. Nothing was booked yet.',
    door: ctx.storeShell
      ? { label: 'Your gifts ›', href: '/vendor-dashboard/shop/promote#gifts' }
      : { label: 'Buy one ›', href: ctx.giftBuy ?? '/vendor-dashboard/shop/promote#gifts' },
    doorEverywhere: true,
  }),
  gift_refused: () => ({
    tone: 'refused',
    text: 'The gift you picked can’t go on this booking — pick another and agree again. Nothing was booked yet.',
  }),
  // The person who pressed does not have this client (`mayChangeClient`) — said by the app before anything is written.
  not_your_client: () => ({
    tone: 'refused',
    text: 'This client isn’t given to you, so nothing was booked. The Account Manager who has them, or a Shop Manager, can say yes.',
  }),
  error: () => ({
    tone: 'refused',
    text: 'That did not go through. Nothing changed — please try again.',
  }),
};

const DECLINE: Record<string, (ctx: LockAnswerContext) => LockAnswerNotice> = {
  ok: () => ({
    tone: 'ok',
    text: 'You turned this booking down. The couple has been told, with your reason if you left one.',
  }),
  already: () => ({
    tone: 'noop',
    text: 'You had already turned this one down — nothing changed.',
  }),
  already_agreed: () => ({
    tone: 'refused',
    text: 'You already agreed to this booking, so it can no longer be turned down here. If you truly cannot do it, message the couple — cancelling a booking is their move to make.',
  }),
  not_requested: () => ({
    tone: 'noop',
    text: 'There is nothing to answer here — this couple has not asked you to take the booking.',
  }),
  not_pending: () => ({
    tone: 'refused',
    text: 'This request is already closed, so there is nothing left to turn down.',
  }),
  expired: () => ({
    tone: 'refused',
    text: 'This request ran out of time before it was answered, so it has closed on its own.',
  }),
  error: () => ({
    tone: 'refused',
    text: 'That did not go through. Nothing changed — please try again.',
  }),
};

/** Every status `vendor_agree_to_lock` can answer with, as this file knows them. */
export const LOCK_AGREE_STATUSES = Object.keys(AGREE);
/** Every status `vendor_decline_lock` can answer with, as this file knows them. */
export const LOCK_DECLINE_STATUSES = Object.keys(DECLINE);

/**
 * The sentence for an AGREE answer. An unknown status falls back to the generic
 * refusal rather than to silence — the whole defect this file fixes is a
 * refusal that says nothing, and a status nobody wrote a line for is still a
 * refusal the supplier has to be told about.
 */
export function lockAgreeNotice(
  status: string | null | undefined,
  ctx: LockAnswerContext = {},
): LockAnswerNotice | null {
  if (!status) return null;
  return (AGREE[status] ?? AGREE.error!)(ctx);
}

/** The sentence for a DECLINE answer. Same unknown-status rule as above. */
export function lockDeclineNotice(
  status: string | null | undefined,
  ctx: LockAnswerContext = {},
): LockAnswerNotice | null {
  if (!status) return null;
  return (DECLINE[status] ?? DECLINE.error!)(ctx);
}

/**
 * WHERE AN ANSWER LANDS (2026-09-19). The Overview has always been the only
 * reader of `?lock_agree=` / `?lock_decline=`; since the supplier can now answer
 * from the accepted quote card in a thread, the thread page reads them too, and
 * the forms there post `return_to` so the supplier stays in the conversation
 * they answered from.
 *
 * 🔒 ONLY A SUPPLIER THREAD PATH IS HONOURED. `return_to` is posted by the
 * browser; anything else — an absolute URL, a `//host`, a path with a query or a
 * traversal — falls back to the Overview, which is where these actions have
 * always gone. This is an allowlist of one shape, never a denylist.
 */
const THREAD_RETURN = /^\/vendor-dashboard\/messages\/[A-Za-z0-9_-]{1,80}$/;
/**
 * …and the supplier's CUSTOMER CARD (2026-10-12, pair P2): the ask is answered
 * there too (`clients/[eventId]/_components/booking-ask-panel.tsx`), and until
 * now its forms posted no `return_to`, so a supplier who pressed Agree on the
 * card was thrown to the Overview. The card reads `?lock_agree=` itself. Same
 * one-shape rule: the bare card path, an event id of id characters, no query.
 */
const CLIENT_CARD_RETURN = /^\/vendor-dashboard\/clients\/[A-Za-z0-9-]{1,64}$/;

export function lockAnswerReturnTo(raw: unknown): string {
  return typeof raw === 'string' && (THREAD_RETURN.test(raw) || CLIENT_CARD_RETURN.test(raw)) ? raw : '/vendor-dashboard';
}
