import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { eventClockOf } from '@/lib/event-clock.server';
import { guestSafeKeyForCapture, loadGuestBlurGate, type CaptureSourceTable } from '@/lib/papic-guest-blur-gate';
import { displayUrlForStoredAsset } from '@/lib/uploads';

/** One shot, named the way the galleries name it (`lib/guest-live-gallery.ts`). */
export type OneShot = { id: string; sourceTable: CaptureSourceTable };

/** As long as the galleries' own addresses. */
const URL_TTL_SECONDS = 60 * 60;

type Row = {
  kind: string | null;
  thumb_r2_key: string | null;
  display_r2_key: string | null;
  poster_r2_key: string | null;
  clip_web_r2_key: string | null;
  guest_id?: string | null;
  paparazzi_seats?: { guest_id: string | null } | null;
};

/**
 * 🖼 A FRESH ADDRESS FOR ONE SHOT THIS GUEST'S HUB ALREADY DRAWS (27 Dec 2026). The galleries' addresses end after an hour,
 * and a page left open keeps the ones it was drawn with. This answers for one shot, by the same rules as the two reads
 * the page is drawn from (`getGuestLiveGallery`, `readOwnShots`) and nothing wider:
 *
 *   · "Memories of you": a photo they are tagged in, while the Hub shows that gallery (the day and the day after it);
 *   · "Your shots": a photo, or a video whose web copy is ready, that they took;
 *   · clean and not hidden, through the blur gate, and the same small copy. `clip`: the video itself, only of their own.
 *
 * `'gone'`: not theirs to see (any more). `null`: the read failed.
 * 🔒 `lib/a-photo-left-open-still-shows.test.ts` runs it beside the page's own read.
 */
export async function freshShotAddress(eventId: string, guestId: string, shot: OneShot, clip = false): Promise<string | 'gone' | null> {
  const admin = createAdminClient();
  const seat = shot.sourceTable === 'papic_photos';
  const [tag, row, event] = await Promise.all([
    admin
      .from('photo_tags')
      .select('source_id')
      .eq('event_id', eventId)
      .eq('guest_id', guestId)
      .eq('source_table', shot.sourceTable)
      .eq('source_id', shot.id)
      .is('removed_at', null)
      .limit(1),
    seat
      ? admin
          .from('papic_photos')
          .select('kind:photo_type, thumb_r2_key, display_r2_key, poster_r2_key, clip_web_r2_key, paparazzi_seats(guest_id)')
          .eq('event_id', eventId)
          .eq('photo_id', shot.id)
          .eq('moderation_state', 'clean')
          .is('hidden_at', null)
          .maybeSingle()
      : admin
          .from('papic_guest_captures')
          .select('kind:media_type, thumb_r2_key, display_r2_key, poster_r2_key, clip_web_r2_key, guest_id')
          .eq('event_id', eventId)
          .eq('capture_id', shot.id)
          .eq('moderation_state', 'clean')
          .is('hidden_at', null)
          .maybeSingle(),
    admin.from('events').select(EVENT_CLOCK_COLUMNS).eq('event_id', eventId).maybeSingle(),
  ]);
  for (const r of [tag, row, event]) if (r.error) console.error('[supabase-error] lib/fresh-shot-address.server.ts', r.error);
  if (tag.error || row.error || event.error) return null;
  const r = row.data as unknown as Row | null;
  if (!r) return 'gone';

  const own = (seat ? r.paparazzi_seats?.guest_id : r.guest_id) === guestId;
  const video = r.kind === 'clip';
  if (!own) {
    const day = event.data ? eventClockOf(event.data).day : 'inactive';
    const shown = (tag.data ?? []).length > 0 && (day === 'live' || day === 'post');
    if (!shown || video || clip) return 'gone';
  }
  if (video ? !r.clip_web_r2_key : clip) return 'gone';

  const stored = clip ? r.clip_web_r2_key : video ? (r.poster_r2_key ?? r.thumb_r2_key) : (r.thumb_r2_key ?? r.display_r2_key);
  const which = { sourceTable: shot.sourceTable, sourceId: shot.id };
  const blurGate = await loadGuestBlurGate(admin, eventId, [which]);
  if (blurGate.failed) return null;
  // A video that needs a blur has no safe form, and then its still is not shown either (`readOwnShots`).
  if (video && !guestSafeKeyForCapture(blurGate, which, r.clip_web_r2_key, 'display')) return 'gone';
  const safe = guestSafeKeyForCapture(blurGate, which, stored, clip ? 'display' : 'thumb');
  if (!safe) return 'gone';
  return await displayUrlForStoredAsset(safe, { ttlSeconds: URL_TTL_SECONDS });
}
