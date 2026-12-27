import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { ownShotSaveUrl } from '@/app/[slug]/_components/own-shot-save-url';
import { blurGateKey, guestSafeKeyForCapture, loadGuestBlurGate, type CaptureSourceTable } from '@/lib/papic-guest-blur-gate';
import type { OwnSave, OwnSaves } from '@/lib/guest-save-all';

/** The most one list holds, as the "Download my photos" zip. */
export const SAVE_ALL_READ = 500;
/** Ids asked for in one address. */
const IDS_AT_ONCE = 100;

type Row = {
  sourceTable: CaptureSourceTable;
  id: string;
  mine: boolean;
  isClip: boolean;
  orig: string | null;
  display: string | null;
  clipWeb: string | null;
  dropped: string | null;
  at: string | null;
};
type Raw = {
  photo_id?: string;
  capture_id?: string;
  kind: string | null;
  r2_object_key: string | null;
  display_r2_key: string | null;
  clip_web_r2_key: string | null;
  full_res_dropped_at: string | null;
  captured_at: string | null;
};

const rowOf = (r: Raw, sourceTable: CaptureSourceTable, mine: boolean): Row => ({
  sourceTable,
  id: (sourceTable === 'papic_photos' ? r.photo_id : r.capture_id) as string,
  mine,
  isClip: r.kind === 'clip',
  orig: r.r2_object_key,
  display: r.display_r2_key,
  clipWeb: r.clip_web_r2_key,
  dropped: r.full_res_dropped_at,
  at: r.captured_at,
});

const CAPTURE = 'capture_id, kind:media_type, r2_object_key, display_r2_key, clip_web_r2_key, full_res_dropped_at, captured_at' as const;
const PHOTO = 'photo_id, kind:photo_type, r2_object_key, display_r2_key, clip_web_r2_key, full_res_dropped_at, captured_at' as const;

/**
 * 📸 EVERYTHING "SAVE ALL" SAVES (owner 16 July 2026: full resolution). The photos this guest is in and the photos and
 * videos they took, with either camera, each once and newest first — by the rules of the two addresses that hand the files
 * over (`/papic/me/[token]/photo`, and `/api/papic/my-shots-save` for a video), so what is counted is what is saved:
 *
 *   · clean and not hidden; a photo they said "not me" to is left out;
 *   · one that needs a blur is saved as its blurred copy, or left out when there is none (a video always) — their own too;
 *   · a photo is full size while its original is kept; a video is the web copy they watch, and waits until it has one.
 *
 * `more`: there are older ones than the list holds, and the page says so.
 * No address of a file is made here: only which ones, and in what size. `null`: a read failed. Never a short list.
 */
export async function readOwnSaveAll(eventId: string, guestId: string, qrToken: string): Promise<OwnSaves | null> {
  try {
    const admin = createAdminClient();
    const refused = (what: string, error: unknown) => {
      console.error(`[supabase-error] lib/guest-save-all.server.ts · ${what}`, error);
      return null;
    };
    const [captures, seat, tags] = await Promise.all([
      admin
        .from('papic_guest_captures')
        .select(CAPTURE)
        .eq('event_id', eventId)
        .eq('guest_id', guestId)
        .eq('moderation_state', 'clean')
        .is('hidden_at', null)
        .order('captured_at', { ascending: false })
        .limit(SAVE_ALL_READ + 1),
      admin
        .from('papic_photos')
        .select(`${PHOTO}, paparazzi_seats!inner(guest_id)`)
        .eq('event_id', eventId)
        .eq('paparazzi_seats.guest_id', guestId)
        .eq('moderation_state', 'clean')
        .is('hidden_at', null)
        .order('captured_at', { ascending: false })
        .limit(SAVE_ALL_READ + 1),
      admin
        .from('photo_tags')
        .select('source_table, source_id')
        .eq('event_id', eventId)
        .eq('guest_id', guestId)
        .is('removed_at', null)
        .order('created_at', { ascending: false })
        .limit(SAVE_ALL_READ + 1),
    ]);
    if (captures.error) return refused('from:papic_guest_captures.select (own)', captures.error);
    if (seat.error) return refused('from:papic_photos.select (own)', seat.error);
    if (tags.error) return refused('from:photo_tags.select', tags.error);

    const rows = new Map<string, Row>();
    const add = (r: Row) => {
      const key = blurGateKey(r.sourceTable, r.id);
      if (!rows.has(key)) rows.set(key, r);
    };
    for (const r of (captures.data ?? []) as unknown as Raw[]) add(rowOf(r, 'papic_guest_captures', true));
    for (const r of (seat.data ?? []) as unknown as Raw[]) add(rowOf(r, 'papic_photos', true));

    // Photos of them that they did not take themselves.
    const others = (table: CaptureSourceTable) =>
      (tags.data ?? []).filter((t) => t.source_table === table && !rows.has(blurGateKey(table, t.source_id as string))).map((t) => t.source_id as string);
    const chunks = (ids: string[]) => Array.from({ length: Math.ceil(ids.length / IDS_AT_ONCE) }, (_, i) => ids.slice(i * IDS_AT_ONCE, (i + 1) * IDS_AT_ONCE));
    const reads = await Promise.all([
      ...chunks(others('papic_guest_captures')).map(async (ids) => ({
        table: 'papic_guest_captures' as const,
        ...(await admin.from('papic_guest_captures').select(CAPTURE).eq('event_id', eventId).in('capture_id', ids).eq('media_type', 'photo').eq('moderation_state', 'clean').is('hidden_at', null).limit(IDS_AT_ONCE)),
      })),
      ...chunks(others('papic_photos')).map(async (ids) => ({
        table: 'papic_photos' as const,
        ...(await admin.from('papic_photos').select(PHOTO).eq('event_id', eventId).in('photo_id', ids).eq('photo_type', 'photo').eq('moderation_state', 'clean').is('hidden_at', null).limit(IDS_AT_ONCE)),
      })),
    ]);
    for (const r of reads) {
      if (r.error) return refused(`from:${r.table}.select (of them)`, r.error);
      for (const row of (r.data ?? []) as unknown as Raw[]) add(rowOf(row, r.table, false));
    }

    const all = [...rows.values()].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
    const list = all.slice(0, SAVE_ALL_READ);
    if (list.length === 0) return { items: [], more: false };
    const blurGate = await loadGuestBlurGate(admin, eventId, list.map((r) => ({ sourceTable: r.sourceTable, sourceId: r.id })));
    if (blurGate.failed) return null;

    const items = list.flatMap((r): OwnSave[] => {
      const which = { sourceTable: r.sourceTable, sourceId: r.id };
      const full = !r.isClip && Boolean(r.orig) && !r.dropped;
      const stored = r.isClip ? r.clipWeb : full ? r.orig : r.display;
      const given = guestSafeKeyForCapture(blurGate, which, stored, 'display');
      if (!given) return [];
      const url = r.isClip
        ? `/api/papic/my-shots-save?event=${encodeURIComponent(eventId)}&fresh=${encodeURIComponent(r.id)}&src=${r.sourceTable === 'papic_photos' ? 'seat' : 'guest'}&clip=1`
        : ownShotSaveUrl(qrToken, { id: r.id, sourceTable: r.sourceTable });
      return [{ key: blurGateKey(r.sourceTable, r.id), media: r.isClip ? 'clip' : 'photo', mine: r.mine, full: full && given === stored, url }];
    });
    return { items, more: all.length > list.length || (tags.data ?? []).length > SAVE_ALL_READ };
  } catch {
    return null;
  }
}
