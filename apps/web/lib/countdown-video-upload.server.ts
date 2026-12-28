import 'server-only';
import { EVENT_DAYS_COLUMNS } from '@/lib/event-date-words';

import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import { eventUltraActive } from '@/lib/event-ultra-gates';
import { manilaTodayISO } from '@/lib/event-board';
import { logQueryError } from '@/lib/supabase/error-detect';
import { countdownVideoWindow } from '@/lib/countdown-video-window';
import { createAdminClient } from '@/lib/supabase/admin';
import { hostCameraSeat, readHostCamera } from '@/lib/papic-cameras';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { resolveStillRef } from '@/lib/papic-display-ref';
import { countdownRefAllowed } from '@/lib/countdown-video-photos';
import { COUNTDOWN_PHOTOS_ASKED } from '@/lib/countdown-video';
import { countdownOverflowCharge } from '@/lib/countdown-video-credits';
import { PAPIC_COUNTDOWN_FOLDER } from '@/lib/papic-cameras-pure';
import { COUNTDOWN_LIBRARY_CHECKED, type CountdownLibraryPhoto, type CountdownLibraryRead } from '@/lib/countdown-video-dupes';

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
        .select(EVENT_DAYS_COLUMNS)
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

/** Every key a seat's `countdown/` folder under this event can hold — the folder `isPapicCountdownKey` prices by. */
function countdownPricedKeyPattern(eventId: string): string {
  return `%papic/event-${eventId}/seat-%/${PAPIC_COUNTDOWN_FOLDER}/%`;
}

/**
 * ⏳ HOW MANY MORE PHOTOS MAY STILL BE PRICED AT THE COUNTDOWN RATE (controller review of #8846, 9 Dec 2026). The 1-credit
 * price buys photos FOR THE COUNTDOWN — at most `COUNTDOWN_PHOTOS_ASKED` per event, ever — not a whole library at the
 * countdown rate. Counted from what was already CHARGED at that rate: every recorded photo whose key sits in
 * a seat's `countdown/` folder (the folder `isPapicCountdownKey` prices by), hidden or not. null = it could not be counted (callers refuse).
 */
export async function countdownPricedPhotosLeft(eventId: string): Promise<number | null> {
  try {
    // A COUNT only — no media key leaves the database (the screening guard's line: nothing here is shown to anyone).
    // The pattern is a seat's `countdown/` folder under this event; anything it over-counts errs toward the full price.
    const { count, error } = await createAdminClient()
      .from('papic_photos')
      .select('photo_id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .like('r2_object_key', countdownPricedKeyPattern(eventId));
    if (error || typeof count !== 'number') {
      if (error) logQueryError('countdownPricedPhotosLeft', error, { event_id: eventId }, 'will_throw');
      return null;
    }
    return Math.max(0, COUNTDOWN_PHOTOS_ASKED - count);
  } catch {
    return null;
  }
}

/**
 * The whole server answer to "may this photo be priced at the countdown rate?" — asked by `/api/upload` before it
 * grants the `countdown/` folder AND again by the record step before it applies the price (a URL handed out while
 * there was room cannot be spent after the room is gone). Fails closed: a failed read is 'unread', never 'open'.
 */
export async function countdownPricedUploadAllowed(eventId: string): Promise<'open' | 'closed' | 'full' | 'unread'> {
  const [open, left] = await Promise.all([countdownUploadsOpen(eventId), countdownPricedPhotosLeft(eventId)]);
  if (open !== 'open') return open;
  if (left === null) return 'unread';
  return left > 0 ? 'open' : 'full';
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

/**
 * ⏳ The event's Papic library photos a new countdown pick is checked against BEFORE it is uploaded (the duplicate check,
 * lib/countdown-video-dupes.ts): a photo the couple already has is offered for free instead of spending a credit.
 *
 *   · photos only (not clips), shown (not hidden), clean, original still kept, newest first, at most
 *     `COUNTDOWN_LIBRARY_CHECKED`; only ones the countdown may use (`countdownRefAllowed`: the event's own library);
 *   · read as the couple (`eventEntitlementClient`, RLS), like the rest of the page;
 *   · each is printed in the browser from its small copy (`resolveStillRef`: the 320 px thumb when it exists) and drawn
 *     in the countdown from its original, signed as every countdown photo is.
 *
 * `ok: false` = the read failed: the page says the library could not be checked, never "nothing matches". Never throws.
 */
export async function readCountdownLibrary(eventId: string): Promise<CountdownLibraryRead> {
  try {
    const supabase = await eventEntitlementClient(eventId);
    const { data, error } = await supabase
      .from('papic_photos')
      .select('r2_object_key, thumb_r2_key, display_r2_key, tile_r2_key, photo_type, full_res_dropped_at, captured_at')
      .eq('event_id', eventId)
      .eq('photo_type', 'photo')
      .is('hidden_at', null)
      .is('full_res_dropped_at', null)
      .eq('moderation_state', 'clean')
      .order('captured_at', { ascending: false })
      .limit(COUNTDOWN_LIBRARY_CHECKED);
    if (error) {
      logQueryError('readCountdownLibrary', error, { event_id: eventId }, 'graceful_degrade');
      return { ok: false, photos: [] };
    }
    const rows = ((data ?? []) as Record<string, unknown>[]).filter(
      (r) => typeof r.r2_object_key === 'string' && countdownRefAllowed(r.r2_object_key, eventId, []),
    );
    const photos = await Promise.all(
      rows.map(async (r): Promise<CountdownLibraryPhoto | null> => {
        const ref = r.r2_object_key as string;
        const still = resolveStillRef(r as Parameters<typeof resolveStillRef>[0]) ?? ref;
        const [thumbUrl, url] = await Promise.all([
          displayUrlForStoredAsset(still).catch(() => null),
          displayUrlForStoredAsset(ref).catch(() => null),
        ]);
        if (!thumbUrl || !url) return null;
        return { ref, thumbUrl, url, takenAt: typeof r.captured_at === 'string' ? r.captured_at : null };
      }),
    );
    return { ok: true, photos: photos.filter((p): p is CountdownLibraryPhoto => p !== null) };
  } catch {
    return { ok: false, photos: [] };
  }
}

/**
 * 💰 THIS PHOTO'S PLACE AMONG THE EVENT'S COUNTDOWN-PRICED PHOTOS, read AFTER its row is written (1 = the first). Oldest
 * first by when the row was written (`created_at`), ties broken by photo id, so two uploads judging themselves always
 * agree on who is 60th and who is 61st. COUNTS only — no media key leaves the database. null = it could not be read.
 */
export async function countdownPricedRank(eventId: string, photoId: string): Promise<number | null> {
  try {
    const admin = createAdminClient();
    const { data: me, error: meErr } = await admin
      .from('papic_photos')
      .select('created_at')
      .eq('photo_id', photoId)
      .eq('event_id', eventId)
      .maybeSingle();
    const at = (me as { created_at?: unknown } | null)?.created_at;
    if (meErr || typeof at !== 'string') {
      if (meErr) logQueryError('countdownPricedRank.row', meErr, { event_id: eventId }, 'graceful_degrade');
      return null;
    }
    const priced = () =>
      admin
        .from('papic_photos')
        .select('photo_id', { count: 'exact', head: true })
        .eq('event_id', eventId)
        .like('r2_object_key', countdownPricedKeyPattern(eventId));
    const [before, tied] = await Promise.all([
      priced().lt('created_at', at),
      priced().eq('created_at', at).lte('photo_id', photoId),
    ]);
    if (before.error || tied.error || typeof before.count !== 'number' || typeof tied.count !== 'number') {
      const err = before.error ?? tied.error;
      if (err) logQueryError('countdownPricedRank.count', err, { event_id: eventId }, 'graceful_degrade');
      return null;
    }
    return before.count + tied.count;
  } catch {
    return null;
  }
}

/** What the after-the-write check did: within the cap · charged the difference · could not charge it · could not tell. */
export type CountdownOverflowOutcome = 'within' | 'charged' | 'unpaid' | 'unread';

/**
 * 💰 THE PRICE CAP, HELD AFTER THE WRITE (controller follow-up to #8846, 10 Dec 2026). Called by `recordSeatCapture`
 * once a countdown-priced photo's row exists: a photo ranked past `COUNTDOWN_PHOTOS_ASKED` pays the difference between
 * the price it would have paid without the countdown and the countdown price (`countdownOverflowCharge`), booked by the
 * same reserve the record function spends with (`papic_reserve_capture_split`, service role: the camera's own credits
 * first, then the event pot).
 *
 * ⚠ AFTER, never before, the row: the row already exists, so a process that dies before this runs leaves a photo that
 * paid the countdown price, never credits spent on a photo that does not exist. A pot that cannot cover the difference
 * keeps the photo (it was paid for at the price the couple was shown) and is logged — there is no refund helper to
 * undo the record (`papic_release_capture_split` is dropped), and taking a paid photo away would be worse. Never throws.
 */
export async function settleCountdownOverflow(args: {
  seatId: string;
  eventId: string;
  photoId: string;
  fullCost: number;
  chargedCost: number;
}): Promise<CountdownOverflowOutcome> {
  try {
    const rank = await countdownPricedRank(args.eventId, args.photoId);
    if (rank === null) return 'unread';
    const extra = countdownOverflowCharge({ rank, fullCost: args.fullCost, chargedCost: args.chargedCost });
    if (extra <= 0) return 'within';
    const { data, error } = await createAdminClient().rpc('papic_reserve_capture_split', {
      p_seat_id: args.seatId,
      p_event_id: args.eventId,
      p_cost: extra,
    });
    const row = (Array.isArray(data) ? data[0] : data) as { ok?: boolean } | null | undefined;
    if (error || row?.ok !== true) {
      logQueryError(
        'settleCountdownOverflow',
        error ?? { message: `photo ${rank} is past the countdown price cap and the difference could not be booked` },
        { event_id: args.eventId },
        'graceful_degrade',
      );
      return 'unpaid';
    }
    return 'charged';
  } catch {
    return 'unread';
  }
}
