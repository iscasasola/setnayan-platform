import 'server-only';
import { knownEventDay, onEventDate } from '@/lib/event-date-words';

import type { SupabaseClient } from '@supabase/supabase-js';
import { packageCalled } from '@/lib/client-words';
import { postThreadSystemLine } from '@/lib/chat-system-line.server';
import { emitShopNotice } from '@/lib/shop-notice.server';
import { supplierChatHref } from '@/lib/upcoming-schedule-door';

/**
 * THE SHOP IS TOLD THAT THE HOSTS CANCELLED — a line in the chat and a notice in the app (`booking_cancelled` is
 * app-only: owner 2026-10-11, "we manage without emails"). One place for a single supplier and for a package. Called
 * after the booking is gone, and best-effort: nothing here may undo the cancel.
 *
 * “Confirmed” and not “made”: a booking whose first payment the shop answered “Not received” ends here too.
 *
 * With no name on file it is the event's own name, never a piece of the host's email address: the reader is a shop.
 */
export async function tellShopBookingCancelled(
  admin: SupabaseClient,
  { eventId, vendorProfileId, hostUserId, packageName }: { eventId: string; vendorProfileId: string; hostUserId: string; packageName?: string },
): Promise<void> {
  // 💬 THE CHAT SAYS IT TOO (walk, 24 Dec 2026): it went on ending with "Booked · The booking is confirmed."
  await postThreadSystemLine(admin, {
    eventId,
    vendorProfileId,
    body: packageName ? `Package released by the hosts: ${packageName} · no payment was confirmed` : 'Booking cancelled by the hosts · no payment was confirmed',
  });
  try {
    const [{ data: host }, { data: event }, { data: thread }, { data: shop }] = await Promise.all([
      admin.from('users').select('display_name').eq('user_id', hostUserId).maybeSingle(),
      admin.from('events').select('display_name, event_date, event_date_precision').eq('event_id', eventId).maybeSingle(),
      admin.from('chat_threads').select('thread_id').eq('event_id', eventId).eq('vendor_profile_id', vendorProfileId).maybeSingle(),
      admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', vendorProfileId).maybeSingle(),
    ]);
    const userId = (shop as { user_id: string | null } | null)?.user_id;
    if (!userId) return;
    const ev = event as { display_name: string; event_date: string | null; event_date_precision: string | null } | null;
    const who = (host as { display_name: string | null } | null)?.display_name?.trim() || ev?.display_name || 'A host';
    const on = onEventDate(ev?.event_date, ev?.event_date_precision, 'en-PH');
    const day = on ? ` ${on}` : '';
    // Only a chosen day was held on the calendar, so only that day opens again.
    const opens = knownEventDay(ev?.event_date, ev?.event_date_precision) ? ' and the date is open on your calendar again' : '';
    const what = packageName ? `booking of your ${packageCalled(packageName)}` : 'booking with you';
    const threadId = (thread as { thread_id: string } | null)?.thread_id;
    await emitShopNotice({
      vendorProfileId,
      userId,
      type: 'booking_cancelled',
      title: `${who} cancelled their ${what}`,
      body: `${who} cancelled their ${what} for ${ev?.display_name ?? 'their event'}${day}. This happened before any payment was confirmed — your soft hold has been released${opens}.`,
      relatedUrl: threadId ? supplierChatHref(eventId, threadId) : '/vendor-dashboard',
      eventId,
    });
  } catch (e) {
    console.error(`[tellShopBookingCancelled] notice failed for event_id=${eventId} vendor_profile_id=${vendorProfileId}:`, e);
  }
}
