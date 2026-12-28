import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { eventDateWords } from '@/lib/event-date-words';
import { FEE_SETTLED_STATUSES } from '@/lib/event-access-stage';
import { postThreadSystemLine } from '@/lib/chat-system-line.server';
import { manilaDayKey } from '@/lib/manila-clock';
import { acquireSchedulePoolsForBooking } from '@/lib/schedule-pools';
import { unheldBookings, unheldDayWords, type ConfirmedBookingRow } from '@/lib/unheld-days';

/** One booking whose picked day could not be held: what its shop reads, and the same words with the shop named. */
export type SeatNotHeld = { shopId: string; toShop: string; named: string };

type BookedLine = ConfirmedBookingRow & { vendor_name: string | null; status: string; marketplace_vendor_id: string };

/**
 * 📅 THE PICKED DAY TAKES ITS SEAT. While only a month was chosen, a booking took no seat in the shop's schedules. The
 * moment the hosts pick the day, the same bookings whose day the calendar blocks take it: a first payment recorded, or
 * a settled booking fee (`events_booked_dates_follow_the_event`). A booking that already holds a seat moved with the
 * event; one whose seat was given back on purpose is not held again (`unheldBookings`).
 *
 * Asked by `updateEventDate` only, after the hosts' own write went through: that is the check of who is acting. The day
 * is saved already, so nothing here undoes it; a day that could not be held is told to both sides.
 * One after another: two lines of one package weigh the same schedules.
 */
export async function holdPickedDay(eventId: string): Promise<SeatNotHeld[]> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('event_vendors')
      .select('vendor_id, event_id, vendor_name, status, marketplace_vendor_id, event_vendor_package_id, events!event_vendors_event_id_fkey!inner(event_date, event_date_precision), vendor_schedule_pool_bookings(released_at)')
      .eq('event_id', eventId)
      .not('marketplace_vendor_id', 'is', null)
      .is('archived_at', null)
      .in('status', [...BOOKED_EVENT_VENDOR_STATUSES]);
    if (error) {
      console.error('[holdPickedDay] the bookings could not be read', eventId, error.message);
      return [];
    }
    const lines = (data ?? []) as unknown as BookedLine[];
    const unheld = unheldBookings(lines, manilaDayKey()).filter((b) => !b.givenBack);
    if (unheld.length === 0) return [];

    // Agreed, with nothing recorded as paid: its day is held only by a settled fee.
    const agreed = unheld.filter((b) => lines.find((l) => l.vendor_id === b.eventVendorId)?.status === 'contracted').map((b) => b.eventVendorId);
    const settled = new Set<string>();
    if (agreed.length > 0) {
      const { data: fees, error: feeError } = await admin.from('booking_fee_charges').select('event_vendor_id, status').in('event_vendor_id', agreed);
      if (feeError) console.error('[holdPickedDay] the fees could not be read', eventId, feeError.message);
      for (const f of (fees ?? []) as { event_vendor_id: string; status: string }[]) if (FEE_SETTLED_STATUSES.has(f.status)) settled.add(f.event_vendor_id);
    }

    const out: SeatNotHeld[] = [];
    for (const b of unheld) {
      if (agreed.includes(b.eventVendorId) && !settled.has(b.eventVendorId)) continue;
      const hold = await acquireSchedulePoolsForBooking(admin, eventId, b.eventVendorId);
      if (hold.status === 'error' || hold.status === 'not_authorized') console.error('[holdPickedDay] the day could not be held', b.eventVendorId, hold);
      const line = lines.find((l) => l.vendor_id === b.eventVendorId)!;
      const toShop = unheldDayWords(hold.status);
      const named = unheldDayWords(hold.status, { shop: line.vendor_name?.trim() || 'the supplier', day: eventDateWords(b.day, 'day') });
      if (!toShop || !named) continue;
      const shopId = line.marketplace_vendor_id;
      // Once per shop and reason: two lines of one package are one booking to both sides.
      if (out.some((o) => o.shopId === shopId && o.toShop === toShop)) continue;
      out.push({ shopId, toShop, named });
      // In their chat, where the hosts and the shop both read it, whichever door picked the day. Once: the line names
      // the shop and the day, so the same day picked again finds it there.
      const said = await admin.from('chat_messages').select('message_id', { count: 'exact', head: true }).eq('event_id', eventId).eq('vendor_profile_id', shopId).eq('sender_role', 'system').eq('body', named);
      if (said.error) console.error('[holdPickedDay] the chat could not be read', eventId, said.error.message);
      if (!said.error && !said.count) await postThreadSystemLine(admin, { eventId, vendorProfileId: shopId, body: named });
    }
    return out;
  } catch (e) {
    console.error('[holdPickedDay] failed', eventId, e);
    return [];
  }
}
