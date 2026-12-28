import { isBookedStatus } from './booked-status';

/**
 * 🤝 AN AGREED PRICE STANDS (owner, 9 and 11 Sep 2026): from the shop's yes on, or once a payment is confirmed, the
 * booked price moves only by a change both sides said yes to. The database decides (`tg_an_agreed_price_is_not_moved`);
 * this is the same question for the page, so the price is drawn as fixed instead of in a box that refuses. A booking with
 * no price yet may still get its first one, and a supplier the hosts typed themselves is theirs to price.
 * 🛡 tests/db/an-agreed-price-stands.db.test.ts holds the two to one answer.
 */
export function agreedPriceStands(b: {
  fromShop: boolean;
  totalPhp: number | string | null;
  status: string | null;
  lockAgreedAt: string | null;
  hasConfirmedPayment: boolean;
}): boolean {
  if (!b.fromShop || !(Number(b.totalPhp ?? 0) !== 0)) return false;
  return b.hasConfirmedPayment || (b.lockAgreedAt !== null && isBookedStatus(b.status));
}

export const AGREED_PRICE_LINE = 'You both agreed to this price. It changes only when you both say yes to a change.';
export const AGREED_PRICE_REFUSED = 'You both agreed to this price, so it was not changed. Ask for a change instead.';
export const ASK_AGAIN_WORDS = 'You took this booking back. Ask the supplier again: their answer books it.';

/** The words for a refusal of the database about an agreed price, or null when it is another one. */
export function agreedPriceWords(message: string | null | undefined): string | null {
  const m = message ?? '';
  return m.includes('AGREED_PRICE_STANDS') ? AGREED_PRICE_REFUSED : m.includes('ASK_AGAIN') ? ASK_AGAIN_WORDS : null;
}
