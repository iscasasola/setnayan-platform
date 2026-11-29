/**
 * ⭐ HOW MANY REVIEWS A SHOP HAS — ONE FACT, ONE READER (walkthrough 29 Nov, item 2). Today said "3 guest reviews"
 * while Shop › Analytics said "Your first review lands here." and Your page › Reviews said "No reviews yet": Today
 * counts the guests' reviews (`vendor_guest_reviews`), the other two counted only the couples' (`vendor_reviews`) and
 * called that "none". Every shop screen that says whether reviews exist reads `readShopReviewTotals`
 * (`shop-review-totals.server.ts`) and words it here, so "no reviews" is said only when BOTH are zero.
 *
 * Pure (no imports), so the client page editor can word it too.
 */

/** Couples' reviews (`vendor_reviews`) and guests' reviews (`vendor_guest_reviews`, not hidden). Never blended. */
export type ShopReviewTotals = { hosts: number; guests: number };

export const NO_REVIEWS_YET = 'No reviews yet';
export const REVIEWS_UNREAD = 'Your reviews could not be read just now';

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-PH')} ${n === 1 ? one : many}`;

/** true only when the read worked and BOTH kinds are zero. A failed read (null) is never "none". */
export function shopHasNoReviews(t: ShopReviewTotals | null): boolean {
  return t !== null && t.hosts === 0 && t.guests === 0;
}

/** "No reviews yet" · "2 from couples · 3 from guests" · the unread line. */
export function shopReviewTotalsLine(t: ShopReviewTotals | null): string {
  if (t === null) return REVIEWS_UNREAD;
  if (shopHasNoReviews(t)) return NO_REVIEWS_YET;
  const parts: string[] = [];
  if (t.hosts > 0) parts.push(`${plural(t.hosts, 'review', 'reviews')} from couples`);
  if (t.guests > 0) parts.push(`${plural(t.guests, 'review', 'reviews')} from guests`);
  return parts.join(' · ');
}

/**
 * The words for a place that shows ONLY the couples' reviews (a chart of them, the pinned-review pick) when it has
 * none to show. With guest reviews in, it says so instead of "your first review": the shop has reviews.
 */
export function hostsOnlyEmptyLine(t: ShopReviewTotals | null, noneAtAll: string): string {
  if (t === null || t.guests === 0) return noneAtAll;
  return `${plural(t.guests, 'guest review', 'guest reviews')} so far — couples’ reviews show here`;
}
