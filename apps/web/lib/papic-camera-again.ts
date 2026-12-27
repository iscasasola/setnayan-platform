import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readEventPoolStatus } from '@/lib/papic-event-pool';
import { fetchGuestQuota } from '@/lib/papic-guest';
import type { CameraAgain, CameraShutFor } from '@/lib/papic-live-look';

/**
 * 🔁 MAY A CAMERA THAT IS SHUT START AGAIN? (27 Dec 2026.) The shut camera promises "Your camera starts again the moment
 * they do"; it now asks, inside the look request it already sends once a minute (`/api/papic/event-look`).
 *
 * 💸 CHEAP WHILE NOTHING CHANGED: a thousand guests may wait at once, so the one read that can still say "shut" comes
 * first and ends it — the event's pool for `credits`, this guest's own limit for `host`. Only a camera that may start
 * reads its whole count (`fetchGuestQuota`, as the page does at open).
 *
 * 🔒 It opens a screen, never a right: every shot is still judged by the record step. PRIV-1: the pool's figure never
 * leaves here. A read that failed is null, never "open": the camera stays as it is and asks again.
 * `admin` MUST be the service client; `guestId` null = a seat camera, which has no limit of its own on this screen.
 */
export async function readCameraAgain(admin: SupabaseClient, eventId: string, guestId: string | null, shutFor: CameraShutFor): Promise<CameraAgain | null> {
  if (shutFor === 'credits') {
    const pool = await readEventPoolStatus(admin, eventId);
    if (!pool.ok) return null;
    if (pool.status.applies && pool.status.remainingPoints <= 0) return { again: false };
    if (!guestId) return { again: true };
  } else {
    if (!guestId) return { again: false };
    const limit = await admin.rpc('papic_guest_spend_ceiling', { p_guest_id: guestId });
    if (limit.error) return unread('papic_guest_spend_ceiling', limit.error, guestId);
    if (typeof limit.data === 'number') {
      if (limit.data <= 0) return { again: false };
      const spent = await admin.rpc('papic_guest_ceiling_spend', { p_guest_id: guestId });
      if (spent.error || typeof spent.data !== 'number') return unread('papic_guest_ceiling_spend', spent.error, guestId);
      // Opened, and this guest has used it all already: the camera says that, not "not opened yet".
      if (spent.data >= limit.data) return { again: false, usedUp: limit.data };
    }
  }
  const q = await fetchGuestQuota(admin, eventId, guestId);
  return {
    again: true,
    count: { remaining: q.remaining, total: q.total, capApplies: q.capApplies, poolLow: q.poolLow, poolEmpty: q.poolEmpty, countUnread: q.countUnread === true },
  };
}

function unread(what: string, error: unknown, guestId: string): null {
  logQueryError(`readCameraAgain.${what}`, error, { guest_id: guestId }, 'graceful_degrade');
  return null;
}
