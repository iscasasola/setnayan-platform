/**
 * ⭐ HOW MANY REVIEWS A SHOP HAS — ONE FACT, ONE READER (walkthrough 29 Nov, item 2). SetnaProd's Today said 3
 * reviews while Shop › Analytics' part stars said "Your first review lands here." (none of the three was rated part by
 * part) and Your page › Reviews said "No reviews yet" (it counted only the trusted ones, booked through Setnayan). A
 * screen that shows PART of the reviews said "none" about all of them. Every shop screen that says whether reviews exist reads `readShopReviewTotals`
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
 * The words for a place that shows only PART of the reviews (a 12-month chart, the part stars, the replies, the pinned
 * couple's review) when that part is empty. If the shop has reviews, it names them and says what is missing HERE —
 * never "your first review" to a shop with three. With none at all (or an unread total) it is the place's own line.
 */
export function reviewsEmptyHereLine(t: ShopReviewTotals | null, noneAtAll: string, missingHere: string): string {
  if (t === null || shopHasNoReviews(t)) return noneAtAll;
  return `${shopReviewTotalsLine(t)} · ${missingHere}`;
}
