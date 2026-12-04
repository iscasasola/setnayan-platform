/**
 * S10 · "BOOK BOTH?" AT LOCK — owner-approved drawing `prototypes/suppliers_simplest_2026-12-02/` (3 Dec 2026). It
 * replaces Build's Replace / Add both. When the couple presses Lock in a chat and the category ALREADY has a booking,
 * they are asked once:
 *
 *   Photo & Video already has a booking
 *   Alon Films is booked for Jun 12. Book Habi Photo Co. too?      [Not now]  [🔒 Book both]
 *
 * Not now changes nothing (the quote stays in the chat). It is asked ONLY when the read proved a booking exists: an
 * unread category asks nothing and Lock behaves exactly as it shipped. Pure — the read is
 * `lib/thread-lock-handshake.server.ts`, booked is `BOOKED_EVENT_VENDOR_STATUSES` there.
 */

/** What the chat's lock read found in this supplier's category. */
export type CategoryBooked = {
  /** The category, in the page's own words ("Photo & Video"). */
  categoryLabel: string;
  /** The OTHER suppliers already booked in it — never the one in this chat. */
  bookedNames: readonly string[];
  /** "Jun 12" — the event's day; null when there is none (the line then names no day). */
  dateLabel: string | null;
};

export const BOOK_BOTH_WORDS = {
  notNow: 'Not now',
  bookBoth: 'Book both',
  /** More than one already booked: "Book all three" would be a count to keep true; "Book this one too" is not. */
  bookToo: 'Book this one too',
} as const;

const joinNames = (names: readonly string[]): string =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** The question, or null when there is nothing to ask (no booking proved in the category). */
export function bookBothAskOf(
  booked: CategoryBooked | null | undefined,
  thisName: string | null | undefined,
): { title: string; line: string; confirm: string } | null {
  const names = (booked?.bookedNames ?? []).map((n) => n.trim()).filter((n) => n.length > 0);
  if (!booked || names.length === 0) return null;
  const who = joinNames(names);
  const verb = names.length === 1 ? 'is' : 'are';
  const when = booked.dateLabel ? ` for ${booked.dateLabel}` : '';
  const them = thisName?.trim() ? thisName.trim() : 'this supplier';
  return {
    title: `${booked.categoryLabel} already has a booking`,
    line: `${who} ${verb} booked${when}. Book ${them} too?`,
    confirm: names.length === 1 ? BOOK_BOTH_WORDS.bookBoth : BOOK_BOTH_WORDS.bookToo,
  };
}
