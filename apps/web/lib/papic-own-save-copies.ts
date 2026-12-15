/**
 * lib/papic-own-save-copies.ts — the served copies behind My shots' "Save to Photos" (owner 14 Dec 2026).
 * Read by `app/api/papic/my-shots-save/route.ts`; the same gates as `readOwnShots` (lib/guest-live-gallery.ts).
 */
import { createAdminClient } from '@/lib/supabase/admin';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { loadGuestBlurGate, guestSafeKeyForCapture } from '@/lib/papic-guest-blur-gate';

/** Presigned for an hour, as every guest read of these copies. */
const URL_TTL_SECONDS = 60 * 60;

/**
 * 📲 SAVE TO PHOTOS — the copy My shots hands the phone's share sheet for a shot this phone no longer holds (owner
 * 14 Dec 2026: "Papic photos don't land in the guest's own phone Photos app"). The guest's OWN captures on this event
 * (`papic_guest_captures.guest_id` = the session), photos AND clips, under the same gates as `readOwnShots`: clean, not
 * hidden, through the blur gate — a photo as its display copy (the largest copy a guest is served; the original as
 * taken stays the phone's own, which the sheet prefers while it still holds it), a clip as its web copy (no blurred
 * form exists for a clip, so one that needs blurring is left out). Each is keyed by BOTH ids: the server's (`id`,
 * what the earlier shots carry) and the phone's (`clientId`, what this visit's shots carry).
 *
 * Same contract as `readOwnShots`: `null` means only that the read failed. Seat shots (`papic_photos`) are not here:
 * their sheet saves the copy it already shows.
 */
export const SAVE_COPIES_READ = 200;
export type OwnSaveCopy = { id: string; clientId: string | null; media: 'photo' | 'clip'; url: string };

export async function readOwnSaveCopies(eventId: string, guestId: string): Promise<OwnSaveCopy[] | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('papic_guest_captures')
      .select('capture_id, client_capture_id, media_type, thumb_r2_key, tile_r2_key, display_r2_key, clip_web_r2_key, captured_at')
      .eq('event_id', eventId)
      .eq('guest_id', guestId)
      .eq('moderation_state', 'clean')
      .is('hidden_at', null)
      .order('captured_at', { ascending: false })
      .limit(SAVE_COPIES_READ);
    if (error) {
      console.error('[supabase-error] lib/guest-live-gallery.ts · from:papic_guest_captures.select (save copies)', error);
      return null;
    }
    type Row = {
      capture_id: string;
      client_capture_id: string | null;
      media_type: string | null;
      thumb_r2_key: string | null;
      tile_r2_key: string | null;
      display_r2_key: string | null;
      clip_web_r2_key: string | null;
    };
    const rows = (data ?? []) as Row[];
    if (rows.length === 0) return [];
    const gate = await loadGuestBlurGate(
      admin,
      eventId,
      rows.map((r) => ({ sourceTable: 'papic_guest_captures' as const, sourceId: r.capture_id })),
    );
    if (gate.failed) return null;
    const copies = await Promise.all(
      rows.map(async (r): Promise<OwnSaveCopy | null> => {
        const clip = r.media_type === 'clip';
        const stored = clip ? r.clip_web_r2_key : (r.display_r2_key ?? r.tile_r2_key ?? r.thumb_r2_key);
        const key = guestSafeKeyForCapture(gate, { sourceTable: 'papic_guest_captures', sourceId: r.capture_id }, stored, 'display');
        if (!key) return null;
        const url = await displayUrlForStoredAsset(key, { ttlSeconds: URL_TTL_SECONDS });
        return url ? { id: r.capture_id, clientId: r.client_capture_id, media: clip ? 'clip' : 'photo', url } : null;
      }),
    );
    return copies.filter((c): c is OwnSaveCopy => c !== null);
  } catch {
    return null;
  }
}
