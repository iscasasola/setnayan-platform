/**
 * lib/bundle-card-row.ts — the bundle card row's two words (Build 6 · Lane D; owner 11 Nov 2026: a bundle card wears the
 * service card row — "off/delete refused while any booking of it is open", and the delete warning first).
 * PURE: no I/O. 🔒 app/vendor-dashboard/shop/bundle-cards-wear-the-card-row.test.ts
 */
import { formatCount } from './format-number';
import type { SavePackageResult } from '@/app/vendor-dashboard/packages/actions';

/** The house warning's lines — what deleting a bundle does (its cards are untouched; nothing booked can be deleted). */
export const BUNDLE_DELETE_WARNING = ['The bundle leaves your shop and couples stop seeing it.', 'Its service cards stay as they are.'] as const;

/** Said whenever the bookings of a package could not be counted: nothing is saved, taken offline or deleted. */
export const BOOKINGS_UNCHECKED = 'We couldn’t check if a couple has booked this. Try again.';

/** Why this bundle may not go offline or be deleted right now — null when it may. An unread count is never "none". */
export function bundleHoldLine(openBookings: number | null): string | null {
  if (openBookings === null) return BOOKINGS_UNCHECKED;
  if (openBookings > 0) return `${formatCount(openBookings)} ${openBookings === 1 ? 'booking shows' : 'bookings show'} this bundle — it stays online.`;
  return null;
}

/**
 * What the bundle card's row says when its one call (`bundleCardRow`) is refused — null when it landed. A refused
 * GO ONLINE names EVERY missing item, one per line (owner 10 Nov: "a refusal to go online names every missing item"):
 * `setPackageActive` returns all of `validatePackageDraft`'s problems, never the first.
 */
export function bundleRowRefusal(res: SavePackageResult): string | null {
  if (res.status === 'ok') return null;
  if (res.status === 'invalid') return res.problems.map((p) => p.message).join('\n');
  if (res.status === 'frozen' && res.changed.includes('has_bookings')) return 'A couple asked for or booked this bundle, so it can’t be deleted.';
  if (res.status === 'frozen') return 'A couple’s booking shows this bundle — it stays online.';
  if (res.status === 'error') return res.message;
  return 'That change could not be saved.';
}
