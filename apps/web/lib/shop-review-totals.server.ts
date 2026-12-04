import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { countReviewsForVendor } from '@/lib/reviews';
import { readGuestReviewStats } from '@/lib/guest-reviews';
import { logQueryError } from '@/lib/supabase/error-detect';
import type { ShopReviewTotals } from '@/lib/shop-review-totals';

/**
 * ⭐ THE ONE READ of how many reviews a shop has (walkthrough 29 Nov, item 2; words in `lib/shop-review-totals.ts`).
 * Couples' reviews through the session (`vendor_reviews` is public read); guests' through the service role (the guest
 * table has no anon grant — `readGuestReviewStats`, the stats view Today's guest group reads). Either refused → null:
 * the screen says it could not read, never "No reviews yet".
 */
export async function readShopReviewTotals(
  session: SupabaseClient,
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<ShopReviewTotals | null> {
  const [hosts, guests] = await Promise.all([
    countReviewsForVendor(session, vendorProfileId).catch((err: unknown) => {
      logQueryError('readShopReviewTotals.hosts', err instanceof Error ? err : new Error(String(err)), { vendorProfileId }, 'graceful_degrade');
      return null;
    }),
    readGuestReviewStats(admin, vendorProfileId),
  ]);
  if (hosts === null || guests === null) return null;
  return { hosts, guests: guests.count };
}
