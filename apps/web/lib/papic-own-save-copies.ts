/**
 * lib/papic-own-save-copies.ts — the copies behind My shots' "Save to Photos" (owner 14 Dec 2026).
 * Read by `app/api/papic/my-shots-save/route.ts`.
 */
import { createAdminClient } from '@/lib/supabase/admin';
import { SAVE_ALL_READ, readOwnSaveAll } from '@/lib/guest-save-all.server';

/**
 * 📲 SAVE TO PHOTOS — the copy My shots hands the phone's share sheet for a shot this phone no longer holds. A photo is
 * FULL SIZE while its full-size file is kept (owner 16 July 2026), after that the smaller copy, and `full` says which, so
 * the sheet can say it before the press. A video is its web copy.
 *
 * The list and its rules are the story's own "Save all" (`readOwnSaveAll`: clean, not hidden, blur-gated, and a full-size
 * file only ever by the address that takes the place it was taken out of it), so the two saves cannot disagree. Here only
 * what this guest took, with either camera. Each is keyed by BOTH ids: the server's (`id`, what the earlier shots carry)
 * and the phone's (`clientId`, what this visit's shots carry).
 *
 * `null` means only that a read failed.
 */
export type OwnSaveCopy = { id: string; clientId: string | null; media: 'photo' | 'clip'; full: boolean; url: string };

export async function readOwnSaveCopies(eventId: string, guestId: string): Promise<OwnSaveCopy[] | null> {
  try {
    const admin = createAdminClient();
    const [guest, ids] = await Promise.all([
      admin.from('guests').select('qr_token').eq('event_id', eventId).eq('guest_id', guestId).is('deleted_at', null).maybeSingle(),
      admin
        .from('papic_guest_captures')
        .select('capture_id, client_capture_id')
        .eq('event_id', eventId)
        .eq('guest_id', guestId)
        .not('client_capture_id', 'is', null)
        .order('captured_at', { ascending: false })
        .limit(SAVE_ALL_READ),
    ]);
    const error = guest.error ?? ids.error;
    if (error) {
      console.error('[supabase-error] lib/papic-own-save-copies.ts · from:guests/papic_guest_captures.select', error);
      return null;
    }
    const token = (guest.data as { qr_token?: string } | null)?.qr_token;
    const all = token ? await readOwnSaveAll(eventId, guestId, token) : null;
    if (!all) return null;
    const phoneId = new Map((ids.data ?? []).map((r) => [r.capture_id as string, r.client_capture_id as string]));
    return all.items
      .filter((i) => i.mine)
      .map((i) => {
        const id = i.key.slice(i.key.indexOf(':') + 1);
        return { id, clientId: phoneId.get(id) ?? null, media: i.media, full: i.full, url: i.url };
      });
  } catch {
    return null;
  }
}
