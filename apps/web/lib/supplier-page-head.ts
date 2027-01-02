import { isBookedStatus } from '@/lib/booked-status';

/**
 * THE HEAD OF A SUPPLIER'S PAGE: its state and its price (25 Dec 2026).
 *
 * The page opens for a supplier the hosts are still deciding on, and its head said "Booked" with the shop's listed
 * starting price, over a section that said "Not booked yet" with the accepted quote. One rule for both words.
 */
export type SupplierHeadState = 'booked' | 'asked' | 'not_booked';

export function supplierHeadState(status: string | null | undefined, awaitingSupplier: boolean): SupplierHeadState {
  if (awaitingSupplier) return 'asked';
  return isBookedStatus(status) ? 'booked' : 'not_booked';
}

/**
 * Before the booking, the price is the accepted quote, then the price on the hosts' own list, then the shop's listed one,
 * which is only a starting price. `null` = the page's own agreed total stands (booked, or nothing better is known).
 */
export function priceBeforeBooking(i: {
  state: SupplierHeadState;
  acceptedQuotePhp: number | null;
  listPricePhp: number;
  listedPhp: number;
  /** What the listed price is for one of, when it isn't the price of the whole. */
  listedPer?: string;
}): { php: number; from: boolean; per?: string } | null {
  if (i.state === 'booked') return null;
  if (i.acceptedQuotePhp != null && i.acceptedQuotePhp > 0) return { php: i.acceptedQuotePhp, from: false };
  if (i.listPricePhp > 0) return { php: i.listPricePhp, from: false };
  return i.listedPhp > 0 ? { php: i.listedPhp, from: true, ...(i.listedPer ? { per: i.listedPer } : {}) } : null;
}
