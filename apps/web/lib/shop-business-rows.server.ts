import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { manilaDay } from '@/lib/analytics-growing';
import { fetchVendorFunnelTotalsResult } from '@/lib/vendor-funnel';
import { readPhotoViewDays } from '@/lib/vendor-store-graphs.server';
import { topPhotos } from '@/lib/vendor-store-graphs';
import { manilaMonthStartIso } from '@/lib/shop-business-rows';

const DAY_MS = 24 * 60 * 60 * 1000;
/** "This week" — the last 7 Manila days, the Shop face's own rolling week. */
const WEEK_DAYS = 7;

/**
 * 📊 SHOP › BUSINESS — the drawn Booked and Portfolio rows' numbers. Each comes from the fact's ONE reader:
 *   · Booked — `fetchVendorFunnelTotalsResult` (the carousel's funnel; booked = `BOOKED_EVENT_VENDOR_STATUSES`), since
 *     the first Manila day of this month;
 *   · Portfolio — `readPhotoViewDays` → `topPhotos` (the Toolkit photo graph's own ledger read and count), the last 7
 *     Manila days, only photos still on the page.
 * Both start at once. Admin client: the funnel's view count and the photo ledger have no shop grant; only counts
 * leave. null = refused — the row says "Couldn’t read", never 0.
 */
export async function readBusinessRows(
  admin: SupabaseClient,
  vendorProfileId: string,
  pageKeys: readonly string[],
  nowMs: number,
): Promise<{ bookedThisMonth: number | null; photosOpenedThisWeek: number | null }> {
  const today = manilaDay(nowMs);
  const weekFrom = manilaDay(nowMs - (WEEK_DAYS - 1) * DAY_MS);
  const [funnel, views] = await Promise.all([
    fetchVendorFunnelTotalsResult(admin, vendorProfileId, manilaMonthStartIso(today)).catch((err: unknown) => {
      logQueryError('ShopBusiness.booked', err, { vendorProfileId });
      return { totals: null, error: { message: 'threw' } };
    }),
    pageKeys.length === 0
      ? Promise.resolve([] as { photo_key: string; viewed_on: string }[])
      : readPhotoViewDays(admin, vendorProfileId, weekFrom).catch((err: unknown) => {
          logQueryError('ShopBusiness.photoViews', err, { vendorProfileId });
          return null;
        }),
  ]);
  if (funnel.error) logQueryError('ShopBusiness.booked', funnel.error, { vendorProfileId }, 'graceful_degrade');
  return {
    bookedThisMonth: funnel.totals ? funnel.totals.booked : null,
    photosOpenedThisWeek: views === null ? null : topPhotos(views, pageKeys, weekFrom).total,
  };
}
