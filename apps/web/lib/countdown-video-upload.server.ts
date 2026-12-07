import 'server-only';

import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import { eventUltraActive } from '@/lib/event-ultra-gates';
import { manilaTodayISO } from '@/lib/event-board';
import { logQueryError } from '@/lib/supabase/error-detect';
import { countdownVideoWindow } from '@/lib/countdown-video-window';
import { createAdminClient } from '@/lib/supabase/admin';
import { hostCameraSeat, readHostCamera } from '@/lib/papic-cameras';

/**
 * ⏳ MAY A PHOTO BE UPLOADED FOR THE COUNTDOWN VIDEO RIGHT NOW? (owner, 8 Dec 2026: a countdown upload costs 1 Papic
 * credit, `PAPIC_COUNTDOWN_PHOTO_COST`.) Asked by `/api/upload`'s seat branch BEFORE it puts a file in the seat's
 * `countdown/` folder, because that folder is what prices the record at the countdown rate. The same two facts as the
 * page: Event Ultra (`eventUltraActive`) and the countdown window open today in Manila (`countdownVideoWindow`).
 *
 *   'open'   — Event Ultra, and the window is open;
 *   'closed' — not Ultra, no set day, not open yet, or past;
 *   'unread' — a read failed: the route refuses (503) rather than guess either way.
 */
export async function countdownUploadsOpen(eventId: string): Promise<'open' | 'closed' | 'unread'> {
  try {
    const supabase = await eventEntitlementClient(eventId);
    const [eventRes, ultra] = await Promise.all([
      supabase
        .from('events')
        .select('event_date, event_end_date, event_date_precision')
        .eq('event_id', eventId)
        .maybeSingle(),
      eventUltraActive(supabase, eventId),
    ]);
    if (eventRes.error || !eventRes.data) {
      if (eventRes.error) logQueryError('countdownUploadsOpen.event', eventRes.error, { event_id: eventId });
      return 'unread';
    }
    if (!ultra) return 'closed';
    const ev = eventRes.data as { event_date: string | null; event_end_date: string | null; event_date_precision: string | null };
    const win = countdownVideoWindow({
      eventDate: ev.event_date,
      eventEndDate: ev.event_end_date,
      precision: ev.event_date_precision,
      today: manilaTodayISO(),
    });
    return win.state === 'open' ? 'open' : 'closed';
  } catch {
    return 'unread';
  }
}

/** The host's own camera for adding countdown photos, and what it can still spend. */
export type CountdownUploadSeat = {
  /** The camera's token once it is this host's; null → the first pick claims it (`startAddingPhotos`). */
  token: string | null;
  /**
   * Credits this camera can still spend — the presign gate's OWN question (`papic_capture_points_available`: the seat's
   * own credits + the event's one pool), so the number said is the number the server refuses at. null = it could not be
   * read (said as "Couldn't check", never 0 and never free).
   */
  pot: number | null;
};

/**
 * ⏳ The countdown's upload seat — read exactly as Memories reads it (`readHostCamera` → `hostCameraSeat` →
 * `papic_capture_points_available`), but it never MINTS: the Memories render mints a host's camera, and the countdown's
 * only door is Memories. Never throws.
 */
export async function readCountdownUploadSeat(eventId: string, userId: string): Promise<CountdownUploadSeat> {
  try {
    const admin = createAdminClient();
    const hostCam = await readHostCamera(admin, eventId, userId);
    if (hostCam.readFailed) logQueryError('readCountdownUploadSeat.camera', { message: 'host camera read refused' }, { event_id: eventId }, 'graceful_degrade');
    const seat = hostCameraSeat(hostCam.pick);
    const mine = hostCam.pick?.kind === 'mine' ? hostCam.pick.seat : null;
    const token = mine && mine.claimer_user_id === userId ? (mine.claim_qr_token ?? null) : null;
    if (!seat?.seat_id) return { token, pot: null };
    const { data: left, error } = await admin.rpc('papic_capture_points_available', {
      p_seat_id: seat.seat_id,
      p_event_id: eventId,
    });
    if (error) logQueryError('readCountdownUploadSeat.pot', error, { event_id: eventId }, 'graceful_degrade');
    return { token, pot: typeof left === 'number' ? Math.max(0, left) : null };
  } catch {
    return { token: null, pot: null };
  }
}
