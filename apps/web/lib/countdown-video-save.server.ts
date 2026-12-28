/**
 * apps/web/lib/countdown-video-save.server.ts — ⏳ SAVING THE COUNTDOWN VIDEO'S SET-UP (photos · order · line · shape).
 *
 * The one writer of the couple's columns on `event_countdown_videos`. Called by `POST /api/countdown-video/[eventId]`
 * (op `save`). Every save is gated by the SAME three answers the page draws from:
 *
 *   1. the viewer hosts this event (`viewerHostsThisEvent`);
 *   2. the event is on Event Ultra (`eventUltraActive`, the shipped gate — no new flag);
 *   3. the countdown is OPEN today (`countdownVideoWindow`: one calendar month before the event date, Manila, until
 *      the event's last day ends).
 *
 * Each photo must be one this event may use (`countdownRefAllowed`); anything else is refused, never silently dropped,
 * so a tampered list cannot point the canvas at a stranger's photo.
 *
 * The write runs on the viewer's OWN session: RLS (`couple_insert` · `couple_update`) and the column grants hold it to
 * the couple's columns, and `updated_by` must be the viewer. The finished-file columns are written by the service role
 * only (the file upload, a later PR).
 */
import 'server-only';
import { EVENT_DAYS_COLUMNS } from '@/lib/event-date-words';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { logQueryError } from '@/lib/supabase/error-detect';
import { eventEntitlementClient, viewerHostsThisEvent } from '@/lib/event-entitlement-client.server';
import { eventUltraActive } from '@/lib/event-ultra-gates';
import { manilaTodayISO } from '@/lib/event-board';
import { isCountdownShape, COUNTDOWN_CAPTION_MAX } from '@/lib/countdown-video';
import { countdownVideoWindow } from '@/lib/countdown-video-window';
import { countdownRefAllowed, parseCountdownSetup } from '@/lib/countdown-video-photos';
import { countdownVideoHref } from '@/lib/memories-keepsakes';

const COUNTDOWN_SAVE_EVENT_COLUMNS =
  `${EVENT_DAYS_COLUMNS}, our_photos` as const;

export type CountdownSaveResult = { ok: true } | { ok: false; reason: string };

const REFUSED: CountdownSaveResult = { ok: false, reason: "We couldn't save that. Try again." };

export async function saveCountdownSetup(eventId: string, raw: unknown): Promise<CountdownSaveResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, reason: 'Sign in again, then save.' };
  if (!(await viewerHostsThisEvent(eventId))) return { ok: false, reason: 'Only a host of this event can save this.' };

  const input = parseCountdownSetup(raw);
  if (!input || !isCountdownShape(input.shape)) return REFUSED;
  if (input.captionTooLong) return { ok: false, reason: `Keep the line to ${COUNTDOWN_CAPTION_MAX} letters.` };

  const service = await eventEntitlementClient(eventId);
  const [ultra, eventRes] = await Promise.all([
    eventUltraActive(service, eventId),
    service
      .from('events')
      .select(COUNTDOWN_SAVE_EVENT_COLUMNS)
      .eq('event_id', eventId)
      .maybeSingle(),
  ]);
  if (!ultra) return { ok: false, reason: 'The countdown video comes with Event Ultra.' };
  if (eventRes.error || !eventRes.data) {
    if (eventRes.error) logQueryError('CountdownVideo.save.event', eventRes.error, { event_id: eventId }, 'will_throw');
    return REFUSED;
  }
  const ev = eventRes.data as Record<string, unknown>;
  const window = countdownVideoWindow({
    eventDate: ev.event_date as string | null,
    eventEndDate: ev.event_end_date as string | null,
    precision: ev.event_date_precision as string | null,
    today: manilaTodayISO(),
  });
  if (window.state !== 'open') return { ok: false, reason: 'The countdown video is not open for this event today.' };

  const ourPhotos = Array.isArray(ev.our_photos) ? ev.our_photos.filter((s): s is string => typeof s === 'string') : [];
  if (!input.photos.every((p) => countdownRefAllowed(p.ref, eventId, ourPhotos))) {
    return { ok: false, reason: 'One of those photos is not from this event. Add it again.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('event_countdown_videos').upsert(
    {
      event_id: eventId,
      photos: input.photos,
      ordered_by_hand: input.orderedByHand,
      caption: input.caption,
      shape: input.shape,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'event_id' },
  );
  if (error) {
    logQueryError('CountdownVideo.save', error, { event_id: eventId }, 'will_throw');
    return REFUSED;
  }
  revalidatePath(countdownVideoHref(eventId));
  return { ok: true };
}
