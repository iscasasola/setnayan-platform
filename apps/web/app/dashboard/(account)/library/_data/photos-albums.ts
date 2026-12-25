import { logoPlaysFor } from '@/lib/logo-plays.server';
import 'server-only';
import { cache } from 'react';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { displayUrlsForStoredAssets } from '@/lib/uploads';
import { getGuestLiveGallery } from '@/lib/guest-live-gallery';
import { resolveEffectiveVisibility } from '@/lib/launch-save-the-date';
import { eventAlbumHref } from '@/lib/event-board';
import { getSwitcherData, type SwitcherEvent } from '@/app/_components/account-switcher/get-switcher-data';

/**
 * Library › Photos & Videos — cross-event album aggregation.
 *
 * One album card per event the user is part of (OWNED + ATTENDED — owner chose
 * "include attended now" 2026-06-22). Each album carries a combined photo+clip
 * count and up to ~4 presigned thumbnail keys for a peek strip.
 *
 * Two read paths, by role:
 *
 *  • OWNED (role 'couple') — read under the user's RLS session (couple policies
 *    on papic_photos + papic_guest_captures), reusing the EXACT visibility filter
 *    from lib/papic-gallery.ts: drop moderation_state='nsfw_blocked', drop
 *    hidden_at, drop any expired rows (expires_at in the past — now vestigial). Clip
 *    thumbnail = poster_r2_key ?? r2_object_key. Both tables counted per event.
 *
 *  • ATTENDED (role 'guest') — RLS does NOT let a guest read those tables, so we
 *    MIRROR lib/guest-live-gallery.ts via the admin client: resolve the user's
 *    guest_id for the event (event_members.guest_id, the bind the join flow
 *    writes), then surface ONLY the photos the user is TAGGED in, gated to
 *    moderation_state='clean' + not hidden (getGuestLiveGallery applies exactly
 *    this). PRIVACY-CRITICAL: an attended album shows only the user's own tagged,
 *    clean photos — never untagged or unmoderated rows.
 *
 * Every per-event fetch is wrapped in try/catch and degrades to count 0 / no
 * thumbnails so a single bad event never throws the Library page.
 */

const THUMBS_PER_ALBUM = 4;
/** Cap rows scanned per owned table — count is approximate beyond this. */
const OWNED_SCAN_LIMIT = 500;

export type Album = {
  event: SwitcherEvent;
  role: 'couple' | 'guest';
  /** Combined photos + clips visible to the user for this event. 0 when the read failed — see `countMeasured`. */
  count: number;
  /**
   * False when this event's photos could not be read (#7909 follow-up, walk 18 Nov 2026): `count` is then 0 only so the
   * album cards keep their shape — a count is SHOWN as "couldn't count", never as 0 and never as a blank.
   */
  countMeasured: boolean;
  /** Up to THUMBS_PER_ALBUM presigned thumbnail URLs (newest first). */
  thumbs: { url: string; isClip: boolean }[];
  /**
   * Landing slug — populated ONLY when the event is effectively PUBLIC (a
   * stranger with the link can actually load the page). Anchors the Facebook
   * share link; a private/unlisted event stays null so no dead-link share card
   * is ever offered. See getPhotosAlbums().
   *
   * ⚠ NOT A NAVIGATION VALUE. This answers "may we broadcast a link to this?",
   * not "where may THIS PERSON go?". `href` below is the second question.
   */
  slug: string | null;
  /** The event's logo moves and the animation is on (`logoPlaysFor`) — the
   *  card's mark plays it (owner 2026-09-29, "all logos should animate if
   *  animation is active"). No read for a logo that does not move. */
  markPlays: boolean;
  /**
   * Where the card opens FOR THIS USER — `lib/event-board.eventAlbumHref`, the
   * one place that answers "where may this member_type go".
   *
   * NULL is a real, renderable state: an invited person whose host has not
   * opened a public address yet has nowhere to be sent, and the card says so
   * rather than pointing at the host-only studio. Before 2026-08-13 this card
   * built ONE destination for both roles and a guest pressed her own thumbnails
   * into a 404.
   */
  href: string | null;
};

export type PhotosAlbumsData = {
  albums: Album[];
  /** False when the event list behind these albums was never read. */
  albumsMeasured: boolean;
  /** First album with a public slug — anchors the top "Share to Facebook" card. */
  shareEvent: { displayName: string; slug: string } | null;
};

type ThumbRef = { key: string; isClip: boolean; capturedAt: string };

/** OWNED: count both Papic tables + collect newest thumbnail keys (RLS session). */
async function loadOwnedAlbum(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
): Promise<{ count: number; refs: ThumbRef[]; measured: boolean }> {
  const now = Date.now();

  const [seatRes, guestRes] = await Promise.all([
    supabase
      .from('papic_photos')
      .select('r2_object_key, poster_r2_key, display_r2_key, thumb_r2_key, photo_type, captured_at, moderation_state, hidden_at, expires_at')
      .eq('event_id', eventId)
      .order('captured_at', { ascending: false })
      .limit(OWNED_SCAN_LIMIT),
    supabase
      .from('papic_guest_captures')
      .select('r2_object_key, poster_r2_key, display_r2_key, thumb_r2_key, media_type, captured_at, moderation_state, hidden_at')
      .eq('event_id', eventId)
      .order('captured_at', { ascending: false })
      .limit(OWNED_SCAN_LIMIT),
  ]);

  // Graceful-degrade: a missing table/column (pre-migration) → empty, never crash.
  const seatRows = seatRes.error ? [] : seatRes.data ?? [];
  const guestRows = guestRes.error ? [] : guestRes.data ?? [];

  // Same visibility filter as lib/papic-gallery.ts.
  const visibleSeat = seatRows.filter(
    (r) =>
      r.moderation_state === 'clean' &&
      !r.hidden_at &&
      (!r.expires_at || new Date(r.expires_at as string).getTime() > now),
  );
  const visibleGuest = guestRows.filter(
    // 🧼 'clean' only — what the screen passed (relay 2026-10-23).
    (r) => r.moderation_state === 'clean' && !r.hidden_at,
  );

  // Prefer the cheap thumb derivative for the album strip, then the existing
  // poster (clips) / original (photos). Pre-migration rows fall back — no break.
  const seatRefs: ThumbRef[] = visibleSeat.map((r) => {
    const isClip = r.photo_type === 'clip';
    const key =
      (r.thumb_r2_key as string | null) ??
      (isClip ? (r.poster_r2_key as string | null) : (r.r2_object_key as string | null)) ??
      (r.r2_object_key as string | null);
    return { key: key ?? '', isClip, capturedAt: r.captured_at as string };
  });
  const guestRefs: ThumbRef[] = visibleGuest.map((r) => {
    const isClip = (r.media_type as string | undefined) === 'clip';
    const key =
      (r.thumb_r2_key as string | null) ??
      (isClip ? (r.poster_r2_key as string | null) : (r.r2_object_key as string | null)) ??
      (r.r2_object_key as string | null);
    return { key: key ?? '', isClip, capturedAt: r.captured_at as string };
  });

  const refs = [...seatRefs, ...guestRefs]
    .filter((r) => r.key)
    .sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime());

  // A refused read is not "no photos": the count is unmeasured, and says so where it is shown.
  return { count: visibleSeat.length + visibleGuest.length, refs: refs.slice(0, THUMBS_PER_ALBUM), measured: !seatRes.error && !guestRes.error };
}

/**
 * ATTENDED: resolve the user's guest_id for the event, then reuse
 * getGuestLiveGallery — which returns ONLY the user's tagged, clean,
 * non-hidden photos (privacy gate). Returns count + thumb refs (no clips:
 * the guest live read is photos-only by design).
 */
async function loadAttendedAlbum(
  userId: string,
  eventId: string,
): Promise<{ count: number; refs: ThumbRef[]; measured: boolean }> {
  const admin = createAdminClient();
  const { data: member, error: memberError } = await admin
    .from('event_members')
    .select('guest_id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .maybeSingle();

  const guestId = (member?.guest_id as string | null | undefined) ?? null;
  if (memberError) {
    logQueryError('photos-albums.attended.event_members', memberError, { event_id: eventId }, 'graceful_degrade');
    return { count: 0, refs: [], measured: false };
  }
  if (!guestId) return { count: 0, refs: [], measured: true };

  const gallery = await getGuestLiveGallery(eventId, guestId, THUMBS_PER_ALBUM);
  // `null` from the live gallery means the read FAILED, and only that (lib/guest-live-gallery.ts).
  if (!gallery) return { count: 0, refs: [], measured: false };

  // getGuestLiveGallery already presigns its URLs; surface them directly as
  // legacy_url refs so the shared presign step passes them through unchanged.
  const refs: ThumbRef[] = gallery.photos.map((p) => ({
    key: p.url,
    isClip: false,
    capturedAt: '',
  }));
  return { count: gallery.total, refs, measured: true };
}

/**
 * ⚡ ONE READ PER REQUEST (2026-10-23, the speed pass): `cache()`d by user, so the Memories page can START it
 * beside the wall it waits on (`library/page.tsx`), and the shelf and the Albums view — both drawn on the Albums
 * view — share one answer instead of reading it twice.
 */
export const getPhotosAlbums = cache(async function getPhotosAlbums(userId: string): Promise<PhotosAlbumsData> {
  const { events, eventsMeasured } = await getSwitcherData(userId);

  // Public-landing slugs (for the Facebook share link) — best-effort under the
  // user's RLS session; degrades to no-slug if the column/policy is unavailable.
  // PRIVACY/CORRECTNESS: only an EFFECTIVELY-PUBLIC event contributes a slug. A
  // share link is broadcast to the world, so an unlisted/private (or
  // scheduled-but-not-yet-due) event would hand out a link that lands the
  // recipient on a locked/404 page. resolveEffectiveVisibility is the same
  // gate app/[slug] renders through, so the share card and the page agree.
  //
  // The SAME read also collects the raw address (`addressByEvent`) for the
  // card's own link. These are two different questions and only one of them is
  // gated on effective-public: a broadcast share link must not reach an
  // unlisted wedding, but an INVITED PERSON opening her own album may — that
  // page is hers to see. Conflating them would strip the link from every
  // invited card on an unlisted event.
  const supabase = await createClient();
  const slugByEvent = new Map<string, string>();
  const addressByEvent = new Map<string, string>();
  if (events.length > 0) {
    try {
      const { data: slugRows } = await createAdminClient()
        .from('events')
        .select('event_id, slug, landing_page_visibility, scheduled_launch_at, std_launched_at')
        .in('event_id', events.map((e) => e.event_id));
      for (const row of slugRows ?? []) {
        const slug = (row.slug as string | null) ?? null;
        if (!slug) continue;
        addressByEvent.set(row.event_id as string, slug);
        const effective = resolveEffectiveVisibility({
          landing_page_visibility: row.landing_page_visibility as
            | 'public'
            | 'unlisted'
            | 'private'
            | null,
          scheduled_launch_at: row.scheduled_launch_at as string | null,
          std_launched_at: row.std_launched_at as string | null,
        });
        if (effective === 'public') slugByEvent.set(row.event_id as string, slug);
      }
    } catch {
      /* slug unavailable — share card hides */
    }
  }

  const albums: Album[] = await Promise.all(
    events.map(async (event) => {
      let count = 0;
      let countMeasured = false;
      let refs: ThumbRef[] = [];
      try {
        const loaded =
          event.role === 'couple'
            ? await loadOwnedAlbum(supabase, event.event_id)
            : await loadAttendedAlbum(userId, event.event_id);
        count = loaded.count;
        countMeasured = loaded.measured;
        refs = loaded.refs;
      } catch {
        // One bad event never breaks the page — an empty album whose count says it could not be counted.
        count = 0;
        countMeasured = false;
        refs = [];
      }

      let thumbs: { url: string; isClip: boolean }[] = [];
      try {
        const urls = await displayUrlsForStoredAssets(refs.map((r) => r.key));
        thumbs = urls.map((url, i) => ({ url, isClip: refs[i]?.isClip ?? false }));
      } catch {
        thumbs = [];
      }

      const markPlays = await logoPlaysFor(event.event_id, event.monogram_custom_svg);

      return {
        event,
        role: event.role,
        count,
        countMeasured,
        thumbs,
        markPlays,
        slug: slugByEvent.get(event.event_id) ?? null,
        href: eventAlbumHref({
          event_id: event.event_id,
          slug: addressByEvent.get(event.event_id) ?? null,
          member_type: event.role,
        }),
      };
    }),
  );

  // Owned first (getSwitcherData already orders is_primary desc, date asc within
  // its events array), then attended — stable-partition preserves that order.
  const owned = albums.filter((a) => a.role === 'couple');
  const attended = albums.filter((a) => a.role === 'guest');
  const ordered = [...owned, ...attended];

  const shareAlbum = ordered.find((a) => a.slug);
  const shareEvent = shareAlbum
    ? { displayName: shareAlbum.event.display_name, slug: shareAlbum.slug as string }
    : null;

  return { albums: ordered, shareEvent, albumsMeasured: eventsMeasured };
});
