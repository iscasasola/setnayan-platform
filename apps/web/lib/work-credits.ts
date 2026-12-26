/**
 * lib/work-credits.ts — 🤝 THEY WORKED OUR EVENT: a credit, not a booking.
 *
 * For 30 days after the event the hosts may name a shop that worked it (`lib/after-the-day-adds.ts` counts the days, as
 * it does for photos). The shop says yes or no. A yes names the shop in the Story and lets it add its own photos there.
 * No price, no plan, no fee, no reminder; a review only when the hosts press "Leave a review".
 *
 * The rules live in the database (migration 20271407538216: `work_credit_host` · `work_credit_shop`). Each answers one
 * word, and this file says it in a sentence. PURE — no I/O.
 */

export type WorkCreditStatus = 'asked' | 'accepted' | 'declined' | 'removed';

/** One credit as the hosts' list draws it. */
export type HostCredit = { creditId: string; shopId: string; name: string; status: Exclude<WorkCreditStatus, 'removed'>; reviewed: boolean };

/** One credit as the shop's list draws it. */
export type ShopCredit = {
  creditId: string;
  eventId: string;
  eventName: string;
  date: string | null;
  status: 'asked' | 'accepted';
  /** The 30 days are running: an ask can be answered yes, and photos can be added. */
  open: boolean;
};

/** What the hosts' group needs. `rows` null = the read was refused, never "none". */
export type HostCreditsFace = { canAdd: boolean; until: string | null; rows: readonly HostCredit[] | null };

const LATE = 'The 30 days after the event have passed.';

/** The hosts' function → what is said. `ok` false = nothing was saved. */
export function hostCreditWords(answer: string | null | undefined, shop: string): { ok: boolean; text: string } {
  switch (answer) {
    case 'added':
    case 'again':
      return { ok: true, text: `${shop} was asked. They show in your Story once they say yes.` };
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
  return status === 'asked' ? 'Waiting for their yes' : 'They said they did not work this event';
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
};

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
