import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { postThreadSystemLine } from '@/lib/chat-system-line.server';
import { MANILA_TZ } from '@/lib/manila-clock';
import { emitNotification } from '@/lib/notification-emit';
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
      admin.from('events').select('display_name, event_date').eq('event_id', eventId).maybeSingle(),
      admin.from('chat_threads').select('thread_id').eq('event_id', eventId).eq('vendor_profile_id', vendorProfileId).maybeSingle(),
      admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', vendorProfileId).maybeSingle(),
    ]);
    const userId = (shop as { user_id: string | null } | null)?.user_id;
    if (!userId) return;
    const ev = event as { display_name: string; event_date: string | null } | null;
    const who = (host as { display_name: string | null } | null)?.display_name?.trim() || ev?.display_name || 'A host';
    const day = ev?.event_date
      ? ` on ${new Date(ev.event_date).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric', timeZone: MANILA_TZ })}`
      : '';
    const what = packageName ? `booking of your ${packageName} package` : 'booking with you';
    const threadId = (thread as { thread_id: string } | null)?.thread_id;
    await emitNotification({
      userId,
      type: 'booking_cancelled',
      title: `${who} cancelled their ${what}`,
      body: `${who} cancelled their ${what} for ${ev?.display_name ?? 'their event'}${day}. This happened before any payment was confirmed — your soft hold has been released and the date is open on your calendar again.`,
      relatedUrl: threadId ? supplierChatHref(eventId, threadId) : '/vendor-dashboard',
      eventId,
    });
  } catch (e) {
    console.error(`[tellShopBookingCancelled] notice failed for event_id=${eventId} vendor_profile_id=${vendorProfileId}:`, e);
  }
}
