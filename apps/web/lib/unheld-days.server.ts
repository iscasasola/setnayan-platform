import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { CONFIRMED_VENDOR_STATUSES } from '@/lib/events';
import { manilaDayKey } from '@/lib/manila-clock';
import { acquireSchedulePoolsForBooking } from '@/lib/schedule-pools';
import { unheldBookings, unheldDayWords, type ConfirmedBookingRow, type UnheldBooking } from '@/lib/unheld-days';

/** How many confirmed bookings one visit looks at, and how many of them it tries to hold. */
const LOOK_LIMIT = 200;
const HOLD_LIMIT = 10;

export type UnheldDayLine = UnheldBooking & { text: string };

/**
 * 📅 Holds the day of every confirmed booking of THIS shop that never had one, and answers the lines for those that could
 * not be held. One bounded read; for a shop whose days are all held that is all it does. Asked twice at the same time it
 * holds one seat (`acquire_schedule_pools`: ON CONFLICT … DO NOTHING). A read that failed says nothing, and is logged.
 *
 * `vendorProfileId` is the signed-in person's own shop, as the page has already read it; the bookings come from it, never
 * from the address.
 */
export async function holdUnheldDays(vendorProfileId: string, eventId?: string): Promise<UnheldDayLine[]> {
  try {
    const admin = createAdminClient();
    const today = manilaDayKey();
    let query = admin
      .from('event_vendors')
      .select('vendor_id, event_id, event_vendor_package_id, events!event_vendors_event_id_fkey!inner(event_date, event_date_precision), vendor_schedule_pool_bookings(released_at)')
      .eq('marketplace_vendor_id', vendorProfileId)
      .not('deposit_acknowledged_at', 'is', null)
      .is('archived_at', null)
      .in('status', [...CONFIRMED_VENDOR_STATUSES])
      .eq('events.event_date_precision', 'day')
      .gte('events.event_date', today);
    if (eventId) query = query.eq('event_id', eventId);
    const { data, error } = await query.order('deposit_acknowledged_at', { ascending: false }).limit(LOOK_LIMIT);
    if (error) {
      console.error('[holdUnheldDays] the bookings could not be read', vendorProfileId, error.message);
      return [];
    }
    const lines: UnheldDayLine[] = [];
    let tried = 0;
    for (const b of unheldBookings((data ?? []) as unknown as ConfirmedBookingRow[], today)) {
      if (!b.givenBack && tried >= HOLD_LIMIT) continue;
      let answer: Parameters<typeof unheldDayWords>[0] = 'given_back';
      if (!b.givenBack) {
        tried += 1;
        const hold = await acquireSchedulePoolsForBooking(admin, b.eventId, b.eventVendorId);
        answer = hold.status;
        if (hold.status === 'error' || hold.status === 'not_authorized') console.error('[holdUnheldDays] the day could not be held', b.eventVendorId, hold);
      }
      const text = unheldDayWords(answer);
      if (text) lines.push({ ...b, text });
    }
    return lines;
  } catch (e) {
    console.error('[holdUnheldDays] failed', vendorProfileId, e);
    return [];
  }
}
