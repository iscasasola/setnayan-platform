// Cached domain loaders for the public event-website route (`app/[slug]`).
//
// OPEN-BROWSE PR2 (council build plan §3 row 2,
// Guest_Event_Website_Open_Browse_Council_Verdict_2026-07-22.md): the ~900-line
// inline data-resolution block of `page.tsx`, split into `React.cache`'d domain
// loaders. Every moved block is verbatim from page.tsx — same queries, same
// fallbacks, same error handling — re-homed here with parameters threaded in.
//
// The benefit is PER-REQUEST dedup + orchestrator shrinkage, NOT cross-route
// sharing — do NOT import these loaders from other routes (`cache()` scopes to
import { knownEventDay } from '@/lib/event-date-words';
import { loadYourSeatPicture } from '@/lib/your-seat-picture.server';
import { readWhole } from '@/lib/read-whole';
import { venueSceneUrl } from '@/lib/your-seat-room';
import { guestAvatarsEnabled } from '@/lib/venue-avatars';
import { shownTableRows } from '@/lib/table-auto-name.server';
import { SITE_URL } from '@/lib/feature-pages/seo';
// a single server request; the loaders assume this route's gating has already
// run).
//
// HARD RULE (council row 2 + PR1 handover): `cookies()`, `readGuestSession()`
// and `createClient()` (the cookie-scoped Supabase server client) are NEVER
// called inside these cached functions — React.cache must not capture
// per-request cookie access. The orchestrator reads cookies/sessions and passes
// the results IN as arguments. The service-role admin client is cookie-free and
// safe to use here (`loadEventShell` creates its own so its cache key stays
// slug-only — see its doc block).
import { eventSetnayanMark } from '@/lib/setnayan-mark-by-plan.server';
import type { SetnayanMark } from '@/lib/setnayan-mark-by-plan';
import { entourageProxyNames, readGuestStandIn } from '@/lib/guest-proxy.server';
import { entourageWithProxies } from '@/lib/guest-proxy';
import { plusOneSeats } from '@/lib/guests';
import { isPlaceholderSeat } from '@/lib/extra-seats';
import { linkedSeatIds } from './plus-one-seats.server';
import { cache } from 'react';
import { linkedProfileNamesForEvent } from '@/lib/linked-profile-names';
import { wearProfileNames } from '@/lib/formal-name';
import { resolveAlbumDoor } from './album-door.server';
import { opensTheHostsPages, standingOnEvent } from '@/lib/events';
import { after } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { noteEventStamp, rememberedEventRead } from '@/lib/event-shared-reads';
import { startAhead } from '@/lib/start-ahead';
import { askedOnce } from '@/lib/request-once';
import { EVENT_ROW_ONCE_EXTRA_COLUMNS, eventRowOnce, holdEventRow, withoutOnceExtras } from '@/lib/event-row-once';
import { logQueryError } from '@/lib/supabase/error-detect';
import { loadRoleNames } from '@/lib/role-names.server';
import { withHeldDraftedRoleNames } from '@/lib/drafted-role-names';
import type { RoleNames } from '@/lib/role-names';
import { loadNameStyle } from '@/lib/name-style.server';
import { parseMenu, type MenuMoment } from '@/lib/print-pieces';
import type { NameStyle } from '@/lib/name-style';
import {
  buildEntourage,
  ENTOURAGE_COLUMNS,
  ENTOURAGE_COUPLE_FIELDS,
  ENTOURAGE_PARENT_FIELDS,
  ENTOURAGE_ROLES,
  MARCH_GUEST_FIELDS,
  MARCH_ROLES,
  type EntourageGroup,
  type EntourageGuestRow,
} from '@/lib/entourage';
import { marchSections, marchTray, printedSectionOrder } from '@/lib/march-sections';
import { replayMarch, type MarchStep } from '@/lib/march-drag';
import { printedRowsAsDrafted } from '@/lib/march-draft-print';
import { resolveMonogram } from '@/lib/monogram';
import { eventAnimatedMonogramActive } from '@/lib/animated-monogram';
import { dressedTheme, paletteColourVars } from '@/lib/theme-colours';
import { RESERVED_SLUGS } from '@/lib/reserved-slugs';
import { withPickedDate } from '@/lib/event-anchor';
import type { InviteTheme, InviteThemeId } from '@/lib/invite-themes';
import { ombreLook, ombreRamp, parseSiteBackground } from '@/lib/ombre';
import { compositeOver } from '@/lib/hub-legibility';
import { hubButtonPage, resolveHubButtons, type HubButtonsLook } from '@/lib/hub-buttons';
import { siteFontLook } from '@/lib/site-role-look';
import { pageWordBase, pinPlateInk, pinWordInks, proSiteVarsFor } from './pro-site-vars';
import { hubOwnershipFor, proPlanActiveFor, resolveHubTheme, websiteProActiveFor } from './hub-look';
import { HUB_PART_IDS, type HubPartId } from '@/lib/hub-parts';
import { eventPapicGuestActive } from '@/lib/papic-guest';
import { isDataPrivacyControlActive } from '@/lib/data-privacy-controls';
import { resolveFaceTagging } from '@/lib/face-tagging-gate';
import { guestCaptureGate, GUEST_CAPTURE_GATE_COLUMNS } from '@/lib/papic-guest-window';
import { guestReusesAccountFace } from '@/lib/account-face-profile';
import { dayOfFaceCatchShows, type FaceTaggingWish } from '@/lib/face-tagging-wish';
import { selfieUpdatePromptShows, type FaceReferenceSlot } from '@/lib/face-selfie-update';
import { resolveGuestCamera } from '@/lib/papic-limited';
import { seatRuleAndRoomFor } from '@/lib/guests-may-see-seats';
import { resolveProfile, resolveRoleSetForEvent, surfaceEnabled } from '@/lib/event-type-profile';
import { parentNamesOffered } from '@/lib/details-your-event';
import { parentNamesOf, type ParentNames } from '@/lib/parent-names';
import { fetchEgiftMethodsRead, isPabuyaPublicRouteEnabled } from '@/lib/egift';
import { readOpenWishCount } from '@/lib/wish-list.server';
import { DEFAULT_STUDIO_ANIM, heroMarkSvg } from '@/lib/hero-monogram-data';
import { sanitizeStudioConfig, markAnimationSwitchedOff } from '@/lib/monogram-studio-shared';
import type { StudioAnim } from '@/app/_components/studio-reveal-player';
import {
  resolveMonogramMotion,
  type MonogramMotionKey,
} from '@/lib/monogram-motion';
import { fetchPublicScheduleBlocks, type ScheduleBlockRow } from '@/lib/schedule';
import { isCoordinatorPrepReleaseEnabled } from '@/lib/coordinator-prep-release';
import { isGuestNowTriggerEnabled } from '@/lib/guest-now-trigger';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { siteMediaServeRef, siteMediaServeRefs } from '@/lib/site-media-ref';
import { resolveHero } from '@/lib/event-hero';
import { resolveStdMedia, stdVideoNeedsGrandfatherHeal } from '@/lib/std-media';
import { loadStdNsfwVerdict, stdVideoServeUrls } from '@/lib/std-video-gate';
import { loadVenueBookings, resolveEventVenues, standingVenueBookings } from '@/lib/event-venues';
import { stdFilmOwnCity, withheldPlaces } from '@/lib/venue-disclosure';
import { eventStdOpeningsActive } from '@/lib/std-openings';
import { parseRsvpBackdropConfig, type RsvpBackdropConfig } from '@/lib/spatial-backdrop';
import { readHubDraftForHostPreview } from '@/lib/hub-draft-store';
import type { HubDraft } from '@/lib/hub-draft';
import { getWallSnapshot, guestWallMirrorActive } from '@/lib/live-wall';
import { getGuestLiveGallery, getGuestOwnShots, OWN_SHOTS_SHOWN } from '@/lib/guest-live-gallery';
import { papicPoolGalleryActive } from '@/lib/papic-pool-gate';
import { fetchEventVendorCredits } from '@/lib/event-vendor-credits';
import { youTubeEmbedUrl } from '@/lib/panood-watch';
import { readEventWatchUrls, resolveWatchLinks } from '@/lib/watch-live-links';
import {
  applyGuestPick,
  fetchRoamViewerState,
  liveStudioRoamEnabled,
  selectFeaturedZone,
} from '@/lib/live-studio-roam';
import { canPublishMultiCam, limitPublishedManifest } from '@/lib/live-studio-publish';
import { fetchGuestPickCameras, shouldOfferGuestPick } from '@/lib/live-studio-guest-pick';
import { fetchAssignments, fetchFloorPlan, fetchTables } from '@/lib/seating';
import { seatPlanPreviewSvg } from '@/lib/seat-plan-preview-svg';
import { resolveEventOwnerSlug, publicEventPath } from '@/lib/public-event-url';
import { buildInvitationUrl, renderInvitationQrSvg } from '@/lib/qr';
import { resolveEventQrLook } from '@/lib/qr-look.server';
import type { DayOfPhase } from '@/lib/day-of-mode';
import type { GuestSessionPayload } from '@/lib/guest-session';
import {
  type InvitationWidgetRow,
  isWidgetType,
} from '@/lib/invitation-widgets';
import { pickNextScheduleBlock, type GuestHubData } from '../_components/guest-hub-card';
import type {
  EventMedia,
  GuestContext,
  GuestPapicCamera,
  GuestRow,
  GuestSeatMap,
  LiveLayerData,
  LiveWallData,
  WatchLiveData,
} from './types';
import { readInvitationChapters } from '@/lib/invitation-chapters.server';
import { wholeSlug } from '@/lib/whole-slug';

/** The service-role Supabase client the orchestrator creates once per request
 *  and threads into every loader — a stable per-request reference, so it is a
 *  well-behaved `React.cache` key component. */
type AdminClient = ReturnType<typeof createAdminClient>;

// Soft-404 fix (SEO). ANY streaming boundary on this route commits an HTTP 200
// BEFORE the page body runs, so a notFound() thrown in the body renders the 404
// UI while the status stays 200 — a Google soft-404, and every junk top-level
// URL an indexable 200. generateMetadata resolves before the stream starts on
// Next 15.1, so the slug lookup happens HERE: a miss throws notFound()
// pre-stream and the response is a real 404. React cache() dedupes the read —
// the page body reuses the same single DB roundtrip.
//
// ⚠ THIS COMMENT USED TO SAY "this route has a loading.tsx". It does not — that
// file was deleted by 04c03063d for exactly the reason above, and the sentence
// then sat here for months describing the opposite of what the code does. The
// rule it was protecting is real and still binding: NO route-level loading.tsx
// at `[slug]/` or `[slug]/hub/`. The blank-white-screen fix (2026-08-05) is a
// `<Suspense>` INSIDE page.tsx, placed AFTER every notFound()/redirect, so the
// status is settled before the first flush and this stays true.
//
// (PR2 note: this is page.tsx's `fetchEventBySlug`, re-homed as the event-shell
// loader. It creates its OWN admin client so the cache key stays the slug alone
// — generateMetadata and the page body must keep sharing one DB roundtrip; an
// admin-client parameter would fork the key per call site.)
/**
 * 1️⃣ THE ONE READ OF THE EVENT (2026-10-12 — `lib/event-row-once.ts`).
 *
 * A guest view read this same row eleven times: once here, and once more for
 * every fact somebody wanted from it. This asks for the shell's own columns
 * AND the extras those readers want in ONE request, leaves the whole row in
 * hand for the rest of the render (`holdEventRow`), and gives the page back
 * the shell's columns only — the row the page hands around is exactly the row
 * it always was (no extra key: `loadLiveLayer` tells a host's drafted backdrop
 * from a guest's by `'rsvp_backdrop' in event`, and nothing new reaches a
 * component).
 *
 * 🔑 ONE UNKNOWN COLUMN CANNOT TAKE THE PAGE DOWN. If the database does not
 * know one of the extras (42703 — a deploy ahead of its migration, the case
 * every one of those separate reads was written for), the shell is read alone,
 * exactly as before, nothing is held, and every reader asks for itself as it
 * always did. Any OTHER failure is returned as it is — the caller throws, as
 * it always has; it is never retried into a database that is refusing.
 *
 * `columns` is typed as itself for both requests, so the row keeps the type its
 * literal select always gave it.
 */
function theOneEventRead(admin: AdminClient, slug: string) {
  const read = <S extends string>(columns: S) => admin.from('events').select(columns).ilike('slug', wholeSlug(slug)).maybeSingle();
  return {
    /** The row as the database gave it — the extras included when `held` — and nothing held yet. */
    async select<S extends string>(columns: S) {
      const whole = await read(`${columns}, ${EVENT_ROW_ONCE_EXTRA_COLUMNS.join(', ')}` as S);
      if (whole.error) return whole.error.code === '42703' ? { ...(await read(columns)), held: false } : { ...whole, held: false };
      return { ...whole, held: whole.data !== null };
    },
  };
}

/**
 * 🗂 THE SHELL, REMEMBERED UNDER THE EVENT'S STAMP (2026-10-18 · `lib/event-shared-reads.ts`).
 *
 * One small read first — `event_public_stamp(slug)`: which event this address
 * names, and the value its public rows are at — then the shell row from the
 * data cache filed under `[event, rev, slug]`. A write to the event moves the
 * rev, so the next view reads the row again; nothing is "fresh enough".
 *
 * 🔑 KEPT ONLY WHEN IT IS PROVABLY THE STAMPED EVENT'S ROW: a clean read, with
 * the extras, whose `event_id` is the one the stamp named. Anything else — a
 * refusal, no row, the 42703 shell-alone path, a slug that moved between the
 * two reads — is handed back exactly as read and never filed. No stamp (the
 * function missing, a refusal, no row, two events matching) → the read the
 * page always made, alone.
 *
 * Every caller of `loadEventShell` gets this (the layout, the metadata, the
 * guest tree's other pages, the Maker's canvas): the row is the same for every
 * viewer and the rev is read in the same request. Only the guest page itself
 * opens the rest of its reads to the cache (`openSharedEventReads`).
 */
async function eventStampBySlug(admin: AdminClient, slug: string): Promise<{ eventId: string; rev: number } | 'none' | null> {
  try {
    const { data, error } = await admin.rpc('event_public_stamp', { p_slug: wholeSlug(slug) });
    if (error) {
      // Not a failure of the page: it reads the row directly, as it always did — but on the record.
      logQueryError('loadEventShell stamp', error, { slug }, 'graceful_degrade');
      return null;
    }
    // ⚡ NO EVENT HAS THIS ADDRESS (wave 5 speed pass, 2026-11-15): the stamp ANSWERED with zero rows, and it asks
    // exactly the question the direct read asks (`events.slug ILIKE p_slug`, `20271275959355`) — so the direct read
    // could only come back empty too. Say so now instead of asking again: one round trip fewer on every shop address
    // (a shop is reached only after this misses) and every 404. A refused or failed stamp is still `null` → the direct
    // read, exactly as before; two matching rows still go to the direct read, which answers that case as it always did.
    if (Array.isArray(data) && data.length === 0) return 'none';
    if (!Array.isArray(data) || data.length !== 1) return null;
    const row = data[0] as { event_id?: unknown; rev?: unknown };
    const rev = typeof row.rev === 'string' ? Number(row.rev) : row.rev;
    if (typeof row.event_id !== 'string' || typeof rev !== 'number' || !Number.isSafeInteger(rev)) return null;
    return { eventId: row.event_id, rev };
  } catch {
    return null;
  }
}

async function readEventShellRow<R extends { data: unknown; error: { message: string } | null; held: boolean }>(
  admin: AdminClient,
  slug: string,
  direct: () => Promise<R>,
): Promise<Omit<R, 'held'>> {
  const stamp = await eventStampBySlug(admin, slug);
  if (stamp === 'none') return { data: null, error: null } as unknown as Omit<R, 'held'>;
  let read: R;
  if (!stamp) read = await direct();
  else {
    noteEventStamp(stamp.eventId, stamp.rev);
    read = await rememberedEventRead<R>(
      // The deployment is part of the key (`rememberedEventRead`), so a changed column list is a new key.
      { eventId: stamp.eventId, rev: stamp.rev, key: `shell-v1:${slug}` },
      direct,
      (r) => !r.error && r.held && (r.data as { event_id?: unknown } | null)?.event_id === stamp.eventId,
      (r) => r.data,
      (row) => ({ data: row, error: null, count: null, status: 200, statusText: 'OK', held: true }) as unknown as R,
    );
  }
  // The one read leaves the whole row in hand for the rest of the render (`holdEventRow`) — a
  // remembered row exactly like one just read — and gives the page back the shell's own columns only.
  const { held, ...rest } = read;
  if (rest.data && held) {
    const row = rest.data as Record<string, unknown>;
    if (typeof row.event_id === 'string') holdEventRow(row.event_id, row, slug);
    return { ...rest, data: withoutOnceExtras(row) as R['data'] };
  }
  return rest;
}

export const loadEventShell = cache(async (slug: string) => {
  const admin = createAdminClient();
  const { data, error } = await readEventShellRow(admin, slug, () =>
    theOneEventRead(admin, slug).select(
      'event_id, public_id, display_name, event_date, event_end_date, cleared_at, event_date_precision, venue_name, venue_address, venue_latitude, venue_longitude, event_type, ceremony_type, secondary_ceremony_type, gender_separation, slug, monogram_text, monogram_color, monogram_style, monogram_font_key, monogram_frame_key, monogram_motion_key, monogram_custom_svg, monogram_uploaded_svg, monogram_studio_config, photo_moments_config, landing_page_visibility, scheduled_launch_at, dress_code_config, landing_page_hero_image_url, special_message, what_to_bring, our_photos, landing_page_hero_video_r2_key, site_bg_music_enabled, site_bg_music_r2_key, role_palette, site_art_direction, invite_theme, site_bg_color, site_button_color, site_button_style, site_roles, site_font_key, site_magic_traveller, love_story, wax_seal_config, std_reveal_template, std_reveal_effects, reveal_stages, std_invitation_launch_date, std_theme, std_background, std_media, std_film_venue_name, std_film_venue_city, std_film_ceremony_name, ceremony_venue_address, ceremony_venue_latitude, ceremony_venue_longitude, std_film_accent_hex, is_sample, live_media_public, website_open_browse, launch_mode, manual_phase, guest_list_edit_deadline, guest_count_locked_at, rsvp_ask_config, style_preferences, ticket_url, logo_wanted, papic_uploads_open, gifts_on, date_candidates',
    ),
  );
  // A FAILED READ IS NOT A MISSING EVENT (2026-08-05).
  //
  // The error used to be discarded, so a database hiccup returned `data = null`
  // — indistinguishable from "no event has this slug". Every caller reads that
  // as a miss and calls notFound(), which tells a guest standing at the venue
  // that their invitation link is wrong, offers them a sign-in button for a
  // site that is working fine, and tells Google the page does not exist.
  //
  // Throwing routes to the route's error boundary instead, which says "having
  // trouble loading, try again" and offers a retry. The distinction only ever
  // matters when something is already broken, which is exactly when a guest
  // most needs to be told the truth about which thing broke.
  if (error) {
    throw new Error(`loadEventShell: could not read the event for "${slug}": ${error.message}`);
  }
  // 📅 ONE PICKED DATE IS THE DATE (owner 2026-10-08) — an older fixed-date
  // event holding its one picked day in `date_candidates` reads it as the date
  // on the Event Hub cover, exactly as Home does (`withPickedDate`).
  return data ? withPickedDate(data) : data;
});

/** The event row as `loadEventShell` returns it (the loosely-typed service-
 *  client row page.tsx has always flowed) — the `event` parameter every other
 *  loader takes, so loader bodies stay verbatim against the original inline
 *  block. Renderers keep typing it as `EventRow` (./types) at the prop
 *  boundary, exactly as before. */
export type EventShellRow = NonNullable<Awaited<ReturnType<typeof loadEventShell>>>;

// `proSiteVarsFor` — moved to `./pro-site-vars` (owner 2026-09-25 bg-colour
// fix) so its couple's-colours math is a small, pure module a test can import
// directly, without this file's own request-scoped import graph. Re-exported
// here (imported above) so it stays a named export of `loaders.ts` too, for
// any existing caller.
export { proSiteVarsFor };

/** The couple's look, resolved for the guest-tree layout. */
export type GuestLook = {
  /** A painted theme, already gated by `resolveHubTheme` — never 'house'. */
  theme: Exclude<InviteThemeId, 'house'> | null;
  /** Pahina's dark art direction, or null for daylight (today's page). */
  art: 'candlelight' | null;
  /** The couple's colour, for the theme material's `color-mix`. */
  accent: string;
  /** Mood-board palette with the Pro colours and face layered on top, or null. */
  vars: Record<string, string> | null;
  /** 🎨 The worn theme's colours as the Mood Board dresses them (`themeColours`) — for what is measured, not painted. */
  colours: InviteTheme['palette'];
  /**
   * 🌈 The couple's OMBRÉ (`lib/ombre.ts`), as the `background-image` the
   * page's paper paints in place of the theme's loop — or null for a plain
   * colour, a palette or nothing. Free (owner 2026-09-25: plain or ombré).
   */
  ombre: string | null;
  /**
   * 🔘 LOOK › BUTTONS (`lib/hub-buttons.ts`, owner 2026-10-04): the attributes
   * and custom properties the scope wears so every guest button takes the
   * host's shape, fill and colour — or null when nothing was chosen. Kept OUT of
   * `vars` on purpose: `vars` also answers "did the couple recolour the page?"
   * (`resolveThemeGround`'s `ownColours`), and a button is not the page.
   */
  buttons: HubButtonsLook | null;
  /** 🔤 The marks of the fonts the couple chose (`siteFontLook` → the scope's `data-hub-roles`), or null — nothing new is worn. */
  roles: string | null;
};

/**
 * THE COUPLE'S LOOK, ONCE PER REQUEST — for `[slug]/layout.tsx`, which wears it
 * on behalf of EVERY page of the guest tree.
 *
 * Owner, 2026-09-25: *"event hub has the different menus that are not editable.
 * but they should still adapt to their theme"* — and, on putting it at the top
 * of every guest page, *"yes place it there."*
 *
 * 🔑 NO SECOND EVENT READ. It goes through `loadEventShell(slug)`, the same
 * `cache()`d row the layout's announcement and every page body already read, so
 * a page that never looked at the theme before pays nothing for the event. The
 * Pro check is `websiteProActiveFor` — cached per event id and shared with
 * `loadMedia` and the theme gate.
 *
 * ⛔ THE GATES ARE THE PAGE'S, NOT RE-DERIVED. A slug that `page.tsx` would not
 * render as an event — reserved, missing, or a type whose `website` surface is
 * off (it falls through to a SUPPLIER's page there) — gets no look at all, so a
 * vendor page can never be painted in some couple's colours.
 *
 * 🔒 AND NOTHING HERE IS NEWS TO A STRANGER. Palette, theme, art direction and
 * Pro colours are exactly what `private-landing.tsx` has always painted for
 * anyone holding the link to a private event. What the private landing does NOT
 * show — the couple's reveal photo — is never resolved: `resolveHubTheme` signs
 * no URL.
 */
export const loadGuestLook = cache(async (slug: string): Promise<GuestLook | null> => {
  if (!slug || RESERVED_SLUGS.has(slug)) return null;
  const event = await loadEventShell(slug);
  if (!event?.event_id) return null;
  if (!surfaceEnabled(await resolveProfile(event.event_type), 'website')) return null;

  const [hub, proActive] = await Promise.all([
    resolveHubTheme(event),
    websiteProActiveFor(event.event_id).catch(() => false),
  ]);
  return guestLookFrom(event, hub, proActive);
});

/**
 * The look for ONE event row, from a theme ALREADY resolved through the one
 * theme gate (`resolveHubTheme`) — pure, no reads. `loadGuestLook` above calls
 * it for every guest; `app/[slug]/page.tsx` calls it for the host's canvas with
 * the DRAFT laid over the row (`HostDraftLook`), resolving the theme through the
 * same gate first, with `proActive` true: a couple TRIES a Pro colour in the
 * draft and pays at Apply, so the canvas shows what they tried.
 */
export function guestLookFrom(
  event: EventShellRow,
  hub: Awaited<ReturnType<typeof resolveHubTheme>>,
  proActive: boolean,
): GuestLook {

  /* 🎨 THE MOOD BOARD PALETTE DRESSES THE THEME (owner 2026-10-05, DECISION_LOG
     "THE MOOD BOARD PALETTE IS THE PRIORITY") — through the ONE resolver every
     picture of a theme reads (`lib/theme-colours.ts`), so the Maker's tiles and
     the prints cannot paint a colour this page does not. */
  const palette = paletteColourVars(event.role_palette, hub.theme);
  const pro = proSiteVarsFor(event, proActive, hub.theme);
  // Byte-safety, as the shell always had it: with no Pro colours the bag IS the
  // palette's; with some, they are spread over it (the couple's own pick wins).
  let vars = pro ? { ...(palette ?? {}), ...pro } : palette;

  /* 🌈 THE OMBRÉ (owner 2026-09-25: "plain color or like apples ombe style").
     `site_bg_color` holds either a plain hex — `buildCustomSiteColorVars`
     above reads that shape and nothing else — or an encoded ombré spec, read
     here through the ONE reader (`parseSiteBackground`). FREE, like the plain
     colour: no entitlement is consulted. Its vars are the paper moved into the
     ramp and the legibility answer measured over the WHOLE ramp with the
     theme's own inks (`ombreLook`), spread LAST so the words follow the
     ground the couple chose. The CSS itself travels as `ombre` for the scope's
     paper to paint in place of the theme's loop. */
  const background = parseSiteBackground(event.site_bg_color);
  // 🎨 Every measurement below is made on the theme as the Mood Board dresses it.
  const dressed = dressedTheme(hub.theme, event.role_palette);
  let ombre: string | null = null;
  // Everything the ombré paints behind the words: its ramp, under the veil it baked in.
  let ramp: string[] = [];
  if (background?.kind === 'ombre') {
    const look = ombreLook(dressed, background.ombre);
    ombre = look.css;
    vars = { ...(vars ?? {}), ...look.vars };
    const { color, opacity } = look.legibility.scrim;
    ramp = ombreRamp(background.ombre).map((stop) => compositeOver(color, opacity, stop));
  }

  /* 🎨 THE NAMES' DOMINANT IS MEASURED ON THE BOARD'S PAPER (`buildSitePaletteVars`) — over a page colour of the
     couple's own, a blend or Candlelight that paper is gone, so the names keep the page's measured ink. */
  if (vars && '--hub-names-ink' in vars && (background || event.site_art_direction === 'candlelight')) {
    const { '--hub-names-ink': _overAnotherPaper, ...rest } = vars;
    void _overAnotherPaper;
    vars = rest;
  }

  /* 🔤 THE WORDS FOLLOW THE PAPER (2026-10-08, live: a dark ombré over a light
     Mood Board painted "Reply to the invitation" 1.4 : 1). The button's fill —
     its label is the page's paper — and the accent's steps were sized against
     the paper the theme or the board drew; the couple's background has just
     replaced that paper. Each is re-measured on the paper the page ends with
     and moved only if it no longer reads (`pinWordInks`). A look whose paper
     never moved is the same object, untouched. */
  vars = pinWordInks(
    vars,
    pageWordBase(hub.theme, palette, event.site_art_direction === 'candlelight' ? 'candlelight' : null),
    ramp,
  );

  /* 🔤 THE COUPLE'S FOUR FONTS (owner 2026-10-08, round 5 — `lib/site-role-look.ts`): Names · Headings · Text ·
     Labels & buttons, layered LAST so a font the couple chose is the one worn. Nothing chosen → `{}` and no mark:
     the bag is exactly what it was. Free — no entitlement is read. */
  const fonts = siteFontLook(event.site_font_key, (event as { site_roles?: unknown }).site_roles);
  if (Object.keys(fonts.vars).length > 0) vars = { ...(vars ?? {}), ...fonts.vars };

  // 🔒 LAST: the plate keeps an ink that reads on the plate paper every layer
  // above left it with (owner 2026-09-30, "I cannot see the venues properly" —
  // a dark theme's light plate ink met a mood-board palette's light plate).
  const painted = vars && Object.keys(vars).length > 0 ? pinPlateInk(vars, hub.theme) : null;
  /* 🔘 LOOK › BUTTONS — measured against the page AS IT PAINTS (`painted`:
     palette → the couple's colours → ombré), so an Outline is drawn only where
     its colour reads on that paper and those plates, and a fill's label is the
     legibility rule's. Free: no entitlement is read. */
  const buttons = resolveHubButtons({
    style: event.site_button_style,
    /* 🔘 The palette's — a stored `site_button_color` is no longer read (owner 2026-10-08; `pro-site-vars.ts`). */
    colour: null,
    theme: dressed,
    page: hubButtonPage(dressed, painted),
  });

  return {
    theme: hub.theme === 'house' ? null : hub.theme,
    art: event.site_art_direction === 'candlelight' ? 'candlelight' : null,
    accent: hub.accent,
    vars: painted,
    buttons,
    colours: dressed.palette,
    roles: fonts.marks,
    ombre,
  };
}

/**
 * Host-membership check for THIS event — event_members (V1 couple membership)
 * OR event_moderators (iteration 0048 multi-host invite path). Verbatim the
 * query pair page.tsx ran inline at BOTH the private-mode gate and the
 * `?phase=` preview gate — the page's only literally-duplicated read, so a
 * private event previewed by its host with a phase param now costs one pair of
 * queries instead of two (the React.cache dedup this PR exists for).
 *
 * The caller resolves the viewer via the cookie-scoped client and passes the
 * user id IN — auth/cookie reads never happen inside a cached loader.
 */
/**
 * Host-membership check for THIS event.
 *
 * 🔴 It used to select `member_type` and NEVER COMPARE IT, returning
 * `Boolean(memberRow)` — and `event_members` is the event's people table, not a
 * host table, so a guest who scanned the event QR counted as a host. See
 * `host-scope.ts` for the full note and the shared definition.
 */

/**
 * Is this viewer one of the COUPLE on this event?
 *
 * The narrow twin of `loadHostMembership`, and deliberately the exact question
 * `app/dashboard/[eventId]/website/editor/page.tsx` asks before it redirects:
 * `event_members.member_type = 'couple'`. Two copies of a rule is how the
 * ribbon and the editor came to disagree about the same person in the first
 * place, so this reads the same column with the same value rather than
 * inventing a second notion of "can edit".
 *
 * ⚖ It grants NOTHING. It is only ever consulted after host membership has
 * already been confirmed, and its answer can only remove the edit doorway from
 * the ribbon. The editor's own gate stays the boundary.
 *
 * Cached per (event, user) like its sibling, so a host who triggers both pays
 * one extra query for the whole render.
 */
export const loadCoupleMembership = cache(
  async (admin: AdminClient, eventId: string, userId: string): Promise<boolean> => {
    const { data } = await admin
      .from('event_members')
      .select('member_type')
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .eq('member_type', 'couple')
      .maybeSingle();
    return Boolean(data);
  },
);

/** One read of the person's standing per request (`standingOnEvent`, lib/events.ts), whoever asks. */
const loadStanding = cache((admin: AdminClient, eventId: string, userId: string) => standingOnEvent(admin, userId, eventId));

/**
 * The hosts' own look at their page: a host, or a seat whose Event Hub part is open. `userId` is the signed-in person;
 * the part is asked as them, so this one is not `cache()`d (the hard rule above) — a host never reaches that question.
 */
export const loadHostMembership = async (admin: AdminClient, eventId: string, userId: string): Promise<boolean> =>
  opensTheHostsPages(createClient, eventId, await loadStanding(admin, eventId, userId));

/** On the event's team at all, whatever their seat opens: their own looks are not visitors, and they never leave as a guest. */
export const loadTeamMembership = async (admin: AdminClient, eventId: string, userId: string): Promise<boolean> =>
  (await loadStanding(admin, eventId, userId)) !== null;

/**
 * 💾 THE HOST'S DRAFT — for the Event Hub Maker's own preview, never a guest's.
 *
 * Event Hub Maker Phase 2 (owner 2026-09-24: edits are a draft guests do not see
 * until Apply). The page calls this ONLY for `?editor=1`, with the viewer's user
 * id resolved outside (no cookie read in a cached loader), and it answers null
 * unless that viewer passes the SAME host check `?editor=1` already uses. The
 * page then lays the draft over its own copies of the event row and the widget
 * rows (`lib/hub-draft.ts` overlays — new objects; the `cache()`d rows other
 * readers share are never mutated). Every guest request skips this entirely, so
 * guest HTML is unchanged byte-for-byte.
 */
export const loadHostPreviewDraft = async (admin: AdminClient, eventId: string, userId: string): Promise<HubDraft | null> =>
  (await loadHostMembership(admin, eventId, userId)) ? loadDraftOnce(admin, eventId) : null;

const loadDraftOnce = cache((admin: AdminClient, eventId: string) => readHubDraftForHostPreview(admin, eventId));

/**
 * ⛔ `loadVendorBooking` USED TO LIVE HERE AND HAS MOVED to
 * `lib/booked-supplier.ts`. Do not add it back: three surfaces need it — this
 * route's lock screen, its supplier doorway and `/{slug}/print` — and this
 * module's own header says its loaders must not be imported from other routes.
 * Two of the three had drifted into asking whether a LINK existed rather than
 * whether the couple had BOOKED anybody, which admits a 'shortlisted' reuse row
 * the couple has not locked. It is one read and one predicate now, and it is
 * still React.cache'd — keyed on (eventId, userId) rather than on a client
 * instance, so every surface in one request shares the single query.
 */

/* 📣 `loadDayOfBroadcast` LIVED HERE — the layout's read of the coordinator's announcement. Gone with EV1
   (2026-10-28): the layout reads no viewer any more (so the Event Hub under it can be cached), and the card asks
   `GET /{slug}/announcement`, which reads through `_lib/latest-announcement.server.ts` (one remembered answer per
   event, the guests-only gate per phone). */

/**
 * Per-event widget registry from migration 20260607030000_invitation_widgets.sql.
 * Drives which widgets render on this page and in what order. Every event
 * has 12 rows after the backfill; pre-backfill events fall back to "render
 * everything" via widgetShouldRender() returning true for missing rows
 * through the always-on path. See lib/invitation-widgets.ts for the
 * canonical widget catalog + sort/filter helpers.
 *
 * Read via the admin client (same as the events SELECT in loadEventShell) —
 * this page is rendered for anonymous public visitors too, who have no RLS
 * session. The admin client is fine here: invitation_widgets rows carry no
 * PII + the only data the renderer cares about is is_visible + display_order
 * + widget_type. No row-level filter is applied on read — we render this
 * event's widgets only because we already constrained event_id below.
 */
export const loadWidgets = cache(
  async (admin: AdminClient, eventId: string): Promise<InvitationWidgetRow[]> => {
    const { data: widgetsRaw, error } = await admin
      .from('invitation_widgets')
      .select(
        'widget_id, event_id, widget_type, display_order, is_visible, is_always_on, tier, config_json, created_at, updated_at, mode, audience',
      )
      .eq('event_id', eventId);

    // AN EMPTY WIDGET LIST IS NOT A THINNER PAGE — IT IS A BLANK ONE.
    //
    // `widgetShouldRender(null)` is FALSE, so a missing row does not hide one
    // section, it hides the section. With no rows at all, `heroShouldRender`,
    // `greetingShouldRender`, `qrCardShouldRender` and the RSVP gate ALL go
    // false together: the couple's names and date, the welcome line, the
    // guest's own entry QR and the RSVP form vanish in one go, with nothing on
    // screen saying anything went wrong. The guest concludes the couple never
    // filled their invitation in.
    //
    // And that state is not reachable any other way: **every event in
    // production has exactly 16 widget rows, 4 of them always-on** — they are
    // seeded at creation, so an empty list can only mean the read failed. The
    // error used to be discarded, which turned a one-second database hiccup
    // into an invitation that looked abandoned.
    //
    // Throwing hands it to app/[slug]/error.tsx, which tells the guest their
    // link is fine and offers a retry — the honest answer, and a recoverable
    // one, where a blank page is neither.
    if (error) {
      throw new Error(`loadWidgets: could not read the invitation for ${eventId}: ${error.message}`);
    }

    const widgets: InvitationWidgetRow[] = ((widgetsRaw ?? []) as Array<
      Omit<InvitationWidgetRow, 'widget_type'> & { widget_type: string }
    >)
      .filter((row): row is InvitationWidgetRow => isWidgetType(row.widget_type))
      .map((row) => row as InvitationWidgetRow);
    return widgets;
  },
);

/**
 * Hero / photos / monogram / Save-the-Date media resolution — everything the
 * page needs BEFORE the private gate (PrivateLanding consumes the monogram
 * quartet), shared verbatim by all render branches. Sequential awaits are
 * preserved exactly as the inline block ran them.
 */
export const loadMedia = cache(
  async (
    admin: AdminClient,
    event: EventShellRow,
    /** 🏛 The host's DRAFTED venue cards (their canvas only; null for every guest). */
    draftedVenueChoices: unknown = null,
  ): Promise<EventMedia> => {
    const monogram = resolveMonogram(event);
    /* ⏩ STARTED TOGETHER, AWAITED WHERE THEY ALWAYS WERE (`lib/start-ahead.ts`).
       None of these needs another's answer; in single file each waited for the
       one above it. Same reads, same count, the same lines receive them. */
    const proWatermarkHiddenAhead = startAhead(proPlanActiveFor(event.event_id)); // 💎 the Pro PLAN's perk (2026-11-19)
    /* 🏷 The plan's Setnayan mark (Build 6 Lane L — `eventSetnayanMark`, the shipped Pro + Plus readers). */
    const setnayanMarkAhead = startAhead(eventSetnayanMark(admin, event.event_id));
    /* 💎 …and what the event holds PART BY PART (owner 2026-10-22) — the page's per-part gates (Decorations → Style,
       Scrub → Motion) read this; the footer above stays everything. One cached read shared with the theme gate. */
    const hubPartsAhead = startAhead(hubOwnershipFor(event.event_id).then((o): HubPartId[] => (o.full ? [...HUB_PART_IDS] : [...o.parts])));
    /* 1️⃣ The Venue scene's stored choices come from the scene rows this view reads
       anyway (`loadWidgets` — `cache()`d, the page awaits this same read) instead
       of a second, one-row read of the same table. The rows as STORED: the host's
       drafted choices still arrive on their own, as `draftedVenueChoices`. */
    const venueSceneConfig = loadWidgets(admin, event.event_id).then(
      (scenes) => scenes.find((scene) => scene.widget_type === 'venue_map')?.config_json ?? null,
    );
    const venueBookingsAhead = startAhead(
      loadVenueBookings(admin, event.event_id, draftedVenueChoices ?? undefined, venueSceneConfig),
    );
    const ownsStdRevealAhead = startAhead(eventStdOpeningsActive(admin, event.event_id));

    // Paid ANIMATED_MONOGRAM upgrade (₱999 · "Your initials, drawn live").
    // When the event owns it, the monogram hero circle ANIMATES on load with
    // the couple's chosen Motion Library signature (lib/monogram-motion.ts ·
    // events.monogram_motion_key · NULL → 'draw') instead of rendering static.
    // Resolved once here via the admin client (this page renders for anonymous
    // visitors with no RLS session) + threaded into the hero render branches
    // below as `MonogramMotionKey | false` — false = static circle. Degrades to
    // `false` on any orders-table shape error — see lib/animated-monogram.ts.
    // The separate 0004 monogram_hero_upgrade widget path is untouched.
    const ownsAnimatedMonogram = await eventAnimatedMonogramActive(
      admin,
      event.event_id,
    );
    /* Owned is not the same as ON: "Use Static Image" keeps a paid mark still
     * for guests (owner 2026-09-20). This loader calls the paid gate directly
     * rather than going through resolveEventMonogram, so it must ask too — a
     * gate that asks "owned?" and not "switched off?" plays a mark the couple
     * chose to keep still. */
    const animatedMonogram: MonogramMotionKey | false =
      ownsAnimatedMonogram && !markAnimationSwitchedOff(event.monogram_studio_config)
        ? resolveMonogramMotion(event.monogram_motion_key)
        : false;

    // Paid COUPLE_WEBSITE_PRO upgrade (retired/unbundled · the single website-Pro unlock).
    // V1 perk: when ACTIVE (admin-approved), the couple's wedding site sheds the
    // freemium "Powered by Setnayan · setnayan.com" footer watermark. Resolved
    // once here via the admin client (anonymous public path, no RLS session) and
    // threaded into every render branch as a plain boolean → the InvitationShell
    // footer drops the watermark line. Graceful-degrades to `false` (= keep the
    // watermark, the safe default) on any orders-table shape error — see
    // lib/couple-website-pro.ts. The free baseline website keeps the watermark.
    //
    // 🔑 Through the per-request cache, because `[slug]/layout.tsx` asks the SAME
    // question to dress every page of the tree (`loadGuestLook` below), and so
    // does the theme gate. Three readers, one order lookup. `admin` is unused
    // for it now — the cached reader builds its own so its key is the id alone.
    const proWatermarkHidden = await proWatermarkHiddenAhead;
    // Never throws: each plan read inside it falls back to "not held" (the free watermark).
    const setnayanMark: SetnayanMark = await setnayanMarkAhead;
    const hubParts = await hubPartsAhead.catch((): HubPartId[] => []);
    /* ⛔ THE COUPLE'S PRO COLOURS AND FACE ARE NO LONGER RESOLVED HERE. They used
       to ride out of this loader as `siteColorVars` and be painted by the ONE
       page that went through InvitationShell — so `/find-seat`, `/seat`, `/hub`,
       `/everyone` and the rest never wore them. They are painted by the
       guest-tree layout now (`proSiteVarsFor` + `loadGuestLook`, below), which
       wraps every page. */

    // Setnayan-AI bespoke monogram (Phase 2 of the monogram overhaul). When the
    // couple applied a bespoke mark (events.monogram_custom_svg — sanitized at
    // generation time, lib/bespoke-monogram-engine.ts), it REPLACES the
    // typographic circle on the hero. ANIMATED_MONOGRAM owners get a gentle
    // bloom-in entrance (glyph-level Motion Library signatures need letterform
    // strokes, so the bespoke mark uses the container-level entrance instead).
    // The couple's own UPLOAD outranks the AI/Cipher mark (owner rule 2026-06-15),
    // which outranks the lettered lockup — one effective mark feeds the hero.
    // SEC-3: gated on read — events.monogram_* are host-writable via PostgREST.
    /* WITH the couple's ink: this loader already selects `role_palette`, so an
     * uploaded mark stamped data-ink="palette" is repainted in their reception
     * colour on the guest site. A caller without the palette gets the file's
     * own colours — the safe degrade, never black (lib/monogram-ink.ts).
     * `heroMarkSvg` is that call, shared with the invite doors' crest so the
     * RSVP draws the same logo as this hero (owner 2026-09-28). */
    const bespokeSvg = heroMarkSvg(event);

    // The reveal the couple designed in the Vector Studio "Animate the reveal" panel
    // (monogram_studio_config.anim) — the SOURCE for how the bespoke mark animates on
    // the hero + the Save-the-Date film (owner 2026-06-23 unification). Defaulted when
    // untuned; gated on ANIMATED_MONOGRAM ownership downstream (HeroMonogram).
    const studioCfg = sanitizeStudioConfig(event.monogram_studio_config);
    const studioAnim: StudioAnim =
      studioCfg?.anim
        ? { kind: studioCfg.anim.kind, dur: studioCfg.anim.dur, smooth: studioCfg.anim.smooth, delay: studioCfg.anim.delay }
        : DEFAULT_STUDIO_ANIM;

    // Resolve the hero photo's display URL up-front so it's available to both
    // PublicLanding (anonymous browsers) and InvitationSite (guest-cookie
    // visitors). Resolves to a presigned 24h GET URL when the host has uploaded
    // a photo via /dashboard/[eventId]/website/hero-photo (migration
    // 20260605020000); otherwise returns null and both renderers fall back to
    // the monogram-only hero.
    //
    // 🔒 Every couple-writable website ref below goes through `siteMediaServeRef`
    // first: the resolver signs ANY bucket it is named, and this page is public,
    // so a value naming a private bucket (payment proofs, chat files, IDs) must
    // resolve to nothing — never to a signed link. The database refuses such a
    // value too (events_site_media_names_only_the_public_bucket).
    //
    // 🖼 THE ONE HERO (Maker Phase 6): the photo and the clip come from
    // `resolveHero` — the same answer the home board's poster, the Post Event
    // cover and Prints & Tickets read, so the hero and the poster cannot disagree.
    const hero = resolveHero(event);
    const heroPhotoUrl = await displayUrlForStoredAsset(hero.photoRef);

    // Hero video + background music chrome (Increment B · §6.2). The video, when
    // present, plays full-bleed behind the monogram instead of the still photo
    // (the photo becomes its poster). Music resolves only when the couple has
    // both enabled it AND set a track. Both resolve to presigned 24h URLs here
    // and thread into the render paths like heroPhotoUrl.
    //
    // SEC-6 (D16): the hero video is a couple-uploaded clip that NOTHING screens
    // — no poster, no verdict, no gate — so it does not reach a guest until it
    // goes through the same screen-and-seal spine as std_media. The still photo
    // (already its poster) shows instead. See lib/guest-hero-video.ts.
    const heroVideoUrl = await displayUrlForStoredAsset(hero.guestVideoRef);
    // The couple's song plays whenever they've ENABLED it + set a track
    // (events.site_bg_music_*). The Save-the-Date Music step sets both on upload.
    // (owner 2026-06-19: an uploaded song must just play — the old extra gate on
    // the redundant std_reveal_effects.music veil flag, which the veil canvas
    // ignores anyway, was blocking it even after upload.)
    const bgMusicUrl =
      event.site_bg_music_enabled && event.site_bg_music_r2_key
        ? await displayUrlForStoredAsset(siteMediaServeRef(event.site_bg_music_r2_key))
        : null;

    // 🎞 The Save the Date film no longer keeps a background of its own (Look restudy row 6, owner 2026-10-08):
    // it wears the MAIN background, resolved where the page's own is (`site-body.tsx`, `mainGroundStillFor`).

    // Step-3 Save-the-Date media (events.std_media). The couple's closing beat is
    // either their photo gallery (default) or an uploaded video.
    //
    // SEC-6 — ONE function decides AND emits. `stdVideoServeUrls` resolves the
    // row strictly (a ref that is not this event's own r2:// upload is not a
    // video), requires an `approved` verdict from the host-unwritable
    // events.std_media_nsfw column, and then presigns the SEALED copies the
    // screen made of the bytes it classified — never `std_media.videoKey`.
    //
    // That last part is the round-two fix. `displayUrlForStoredAsset` returns any
    // non-`r2://` value VERBATIM as a URL, so calling it with a host-writable ref
    // let a URL-shaped R2 key ("http:/evil.example/…") be fingerprinted as an
    // object here and resolved as a foreign origin by the browser. Nothing on
    // this path may pass std_media through that helper again.
    //
    // The verdict is read in its OWN query (loadStdNsfwVerdict) so a deploy that
    // lands ahead of the migration degrades to "gallery beat", not a 404.
    const stdMedia = resolveStdMedia(event.std_media, event.event_id);
    const stdVerdict =
      stdMedia.type === 'video' ? await loadStdNsfwVerdict(admin, event.event_id) : null;
    const stdServe =
      stdMedia.type === 'video' && stdVerdict
        ? await stdVideoServeUrls(stdMedia, stdVerdict, event.event_id)
        : null;
    /**
     * CUTOVER HEAL — the narrowest possible public-path trigger, and a decaying
     * one.
     *
     * The SEC-6 migration carries the one already-serving production video
     * across as approved, but SQL cannot HEAD an R2 object, so it cannot know a
     * fingerprint and cannot write the sealed refs the serve path requires. The
     * marker row therefore lands NOT serving (fail-closed by construction) and
     * needs one pass of the screen to fingerprint, classify the poster and seal.
     *
     * Every other heal in this feature fires from a dashboard, which would mean
     * a real couple's live page sits on their photo gallery until somebody logs
     * in. `stdVideoNeedsGrandfatherHeal` is true ONLY for a row carrying the
     * service-role marker that is not yet serving, so this fires for exactly one
     * row in the world, at most once per throttle window, and never again once
     * that row is sealed. It runs in after(), so it costs this response nothing.
     */
    if (
      stdMedia.type === 'video' &&
      stdVerdict &&
      stdVideoNeedsGrandfatherHeal(stdMedia, stdVerdict, event.event_id) &&
      stdMedia.videoKey &&
      stdMedia.posterKey
    ) {
      const healEventId = event.event_id as string;
      const videoKey = stdMedia.videoKey;
      const posterR2Key = stdMedia.posterKey;
      after(async () => {
        const { screenStdVideo } = await import('@/lib/nsfw-screen');
        await screenStdVideo({ eventId: healEventId, videoKey, posterR2Key }).catch(() => {});
      });
    }
    const stdVideoUrl = stdServe?.videoUrl ?? null;
    // The video's poster frame (client-extracted on upload, then sealed with it).
    // Resolved ONLY in "fit to screen" mode (std_media.fit === 'fit'), where the
    // full-screen video beat fills the letterbox bars with a BLURRED STILL of it
    // — a 2nd <video> for that backdrop won't play on iOS (one-video-at-a-time),
    // so a static image is the iOS-safe fill (owner 2026-06-21 "still black
    // screens on top and bottom"). "fill" (the default) needs no poster.
    const stdVideoPosterUrl = stdServe && stdMedia.fit === 'fit' ? stdServe.posterUrl : null;

    // Save-the-Date ceremony + reception venues (0024 · 2026-06-19). AUTO-FILLED
    // from the couple's FINALIZED vendor bookings (event_vendors); the reception
    // falls back to the couple's manual builder entry (std_film_venue_*) then the
    // event's free-text venue. Ceremony = the finalized booking, else the couple's
    // manual ceremony venue (std_film_ceremony_name, owner 2026-06-19). The film
    // shows whichever venues resolved.
    //
    // 🏛💒 ONE READ FOR BOTH (2026-09-27 · lib/event-venues.ts). The same pick
    // also resolves the Event Hub's two venues (`eventVenues`) — ceremony and
    // reception, each with the address and pin on record — so the film and the
    // Venue scene cannot name different places. `eventVenues` is UN-WITHHELD:
    // page.tsx hands it to `withheldVenue`, which closes each address and pin
    // for a viewer who has not replied, exactly as it closes the event's own.
    const venueBookings = await venueBookingsAhead;
    const venueColumns = {
      event_type: (event as { event_type?: string | null }).event_type ?? null,
      venue_name: event.venue_name,
      venue_address: event.venue_address,
      venue_latitude: event.venue_latitude,
      venue_longitude: event.venue_longitude,
      std_film_ceremony_name: event.std_film_ceremony_name as string | null,
      std_film_venue_name: event.std_film_venue_name as string | null,
      ceremony_venue_address: (event as { ceremony_venue_address?: string | null }).ceremony_venue_address ?? null,
      // 📍 The ceremony's own pin (20271263730696) — guests' Directions open it.
      ceremony_venue_latitude: (event as { ceremony_venue_latitude?: number | string | null }).ceremony_venue_latitude ?? null,
      ceremony_venue_longitude: (event as { ceremony_venue_longitude?: number | string | null }).ceremony_venue_longitude ?? null,
    };
    const standingVenues = standingVenueBookings(venueBookings, venueColumns);
    const stdVenues = {
      ceremony:
        standingVenues.ceremony?.name ?? (event.std_film_ceremony_name as string | null) ?? null,
      reception:
        standingVenues.reception?.name ??
        (event.std_film_venue_name as string | null) ??
        event.venue_name,
      // 🔒 THE STD's OWN CITY ONLY — never the street address (2026-09-27 ·
      // lib/venue-disclosure.ts). This object reaches every viewer un-gated;
      // the address fallback happens at the film's mount, from the event the
      // page already withheld or opened (`stdFilmPlaceLine`).
      receptionCity: stdFilmOwnCity({
        std_film_venue_city: event.std_film_venue_city as string | null,
        venue_address: event.venue_address,
      }),
    };
    const resolvedVenues = resolveEventVenues(venueBookings, venueColumns);
    // 🏛📷 Each venue card's picture (owner 2026-09-30), signed here beside the
    // other site media. The ref was already checked against the supplier's
    // CURRENT public photos or this event's own upload folder
    // (`applyVenueChoices`), and the signer refuses anything outside the public
    // media bucket. A picture is not the address: a public shop photo (or the
    // couple's own) names no more than the venue NAME a guest already reads
    // before replying, so `withheldVenue` leaves it on the card.
    const eventVenues = await Promise.all(
      resolvedVenues.map(async (v) => ({
        ...v,
        photoUrl: v.photo ? await displayUrlForStoredAsset(siteMediaServeRef(v.photo)).catch(() => null) : null,
      })),
    );

    // Resolve the couple-curated "Our photos" gallery (Increment A.4) to display
    // URLs up-front so both render paths share the result. events.our_photos is a
    // JSONB array of asset refs; empty/absent → empty array → OurPhotosWidget
    // renders nothing. Each ref goes through displayUrlForStoredAsset, which
    // presigns `r2://` refs AND passes plain http(s)/relative URLs through
    // unchanged — so seeded/legacy URLs (e.g. /demo/...) render too, matching how
    // the hero photo already tolerates legacy URLs. 🔒 Held to the public
    // bucket first (siteMediaServeRefs), like the hero above.
    const ourPhotoRefs = siteMediaServeRefs(event.our_photos);
    const ourPhotoUrls = (
      await Promise.all(ourPhotoRefs.map((ref) => displayUrlForStoredAsset(ref)))
    ).filter((u): u is string => Boolean(u));

    // The Save-the-Date's OWN media beats — background music, the closing video, and
    // the photo gallery — unlock with the Cinematic Reveal (STD_PREMIUM_OPENINGS ₱999 ·
    // owner 2026-07-10 "these 3 will unlock when they purchase the save the date
    // reveal"). Free STD = the text-only content film (monogram · names · date · venues
    // · sentiment · calendar); owning the Reveal lights up the couple's own music,
    // video, and photos. This gate is SCOPED TO THE STD FILM ONLY — the couple's full
    // website (later lifecycle phases) still shows their photos/music free.
    const ownsStdReveal = await ownsStdRevealAhead;

    return {
      monogram,
      animatedMonogram,
      proWatermarkHidden,
      setnayanMark,
      hubParts,
      bespokeSvg,
      studioAnim,
      heroPhotoUrl,
      heroVideoUrl,
      bgMusicUrl,
      stdVideoUrl,
      stdVideoPosterUrl,
      stdVenues,
      eventVenues,
      ourPhotoUrls,
      ownsStdReveal,
    };
  },
);

/** The public schedule — asked once the one platform switch its filter turns on has answered. */
export async function readPublicSchedule(
  admin: AdminClient,
  eventId: string,
): Promise<{ scheduleBlocks: ScheduleBlockRow[]; scheduleUnreadable: boolean }> {
  /* 📋 A FAILED PROGRAM READ IS NOT A BROKEN PAGE (#8907 review 1): it threw through the loader and took the whole
     Event Hub down with it. Now the page draws, with no program, and says "Couldn't load the program" where the
     program stands (`scheduleUnreadable`) — never an empty day that reads as "nothing planned". */
  try {
    return { scheduleBlocks: await fetchPublicScheduleBlocks(admin, eventId, await isCoordinatorPrepReleaseEnabled()), scheduleUnreadable: false };
  } catch (err) {
    console.error('[supabase-error] app/[slug]/_lib/loaders.ts · readPublicSchedule', err);
    return { scheduleBlocks: [], scheduleUnreadable: true };
  }
}

/** The reply card's backdrop as stored — read only when the row in hand does not already carry it. */
async function readStoredBackdrop(admin: AdminClient, eventId: string) {
  // From the row the render already holds (`lib/event-row-once.ts`); else this read, as before.
  return eventRowOnce(admin, eventId, 'rsvp_backdrop', () =>
    admin.from('events').select('rsvp_backdrop').eq('event_id', eventId).maybeSingle(),
  );
}

/**
 * The watch links, and — when Live Studio is on — the cameras a guest may roam.
 * `loadLiveLayer`'s own block, lifted out whole so it can LEAVE beside the
 * loader's other reads (it needs none of their answers). Nothing inside it
 * changed: the same reads in the same order, and a failure is never an error
 * on the page — it comes back as `watchLiveUnreadable` (#8907 review 1).
 */
async function readWatchLive(
  admin: AdminClient,
  event: EventShellRow,
): Promise<{ watchLive: WatchLiveData | null; watchLiveUnreadable: boolean }> {
  let watchLive: WatchLiveData | null = null;
  /* 📺 A FAILED READ IS NOT "NO BROADCAST" (#8907 review 1): the page still never errors, but it says the stream could
     not be loaded where the player would stand — the live wall's own rule (`liveWallUnreadable`). */
  let watchLiveUnreadable = false;
  // ⭐ THE PLAYER FOLLOWS THE BROADCAST, NOT THE CALENDAR (owner-ruled
  // 2026-09-02). `dayOfPhase` is pure calendar arithmetic — event date,
  // timezone, now — and knows nothing about whether a broadcast is actually
  // running. A stream genuinely on air was hidden from guests whenever the
  // date said it wasn't the day, which is exactly backwards for a couple
  // testing their setup, or streaming an event on a date the record hasn't
  // caught up to.
  //
  // SAFE WITHOUT NEW STATE: `endPanoodBroadcast` already clears
  // `panood_watch_url` the moment the host stops. A set watch URL therefore
  // already means "on air right now" and self-clears when the broadcast
  // ends — no calendar gate is needed to keep this trustworthy. Resolved on
  // EVERY render, regardless of phase.
  //
  // The Roam side-camera manifest follows the SAME rule and the same
  // reasoning: `limitPublishedManifest` already reduces an un-entitled event
  // to one camera, so a free single-cam host gets their stream and nothing
  // more — the paywall below is unchanged, not a new gate added here.
  //
  // ⛔ NOTHING ELSE FOLLOWS. The Live Photo Wall mirror below keeps its
  // original live-window rule — it is on-the-day chrome about BEING AT the
  // event, not about being on air.
  try {
    const watchUrls = await readEventWatchUrls(admin, event.event_id, {
      onUnreadable: () => {
        watchLiveUnreadable = true;
      },
    });
    // DUAL-STREAM (owner-approved 2026-07-26). resolveWatchLinks re-validates
    // BOTH stored URLs on every render — `events` UPDATE RLS is ROW-level and
    // the anon key is public, so a forged value must degrade to "no link"
    // rather than reach an iframe src or an href. Returns null when neither
    // side is usable, which is byte-for-byte the old behaviour.
    watchLive = resolveWatchLinks(watchUrls);
    // Live Studio ROAM (flag-dark, default OFF): when the couple owns a
    // multi-camera Roam broadcast, the public manifest (events.live_studio_roam_manifest,
    // mirrored non-secret) turns the single embed into a camera/zone picker. The
    // featured zone becomes the fallback embedUrl so every existing `watchLive`
    // gate keeps firing even for a Roam-only event (no CAST watch URL). When the
    // flag is off (prod default), this whole block is skipped and CAST behavior
    // is byte-for-byte unchanged. Graceful-degrades to [] pre-migration.
    if (liveStudioRoamEnabled()) {
      // GUEST-PICK (Wave 2, owner-locked): the host's switch is honored HERE, by
      // omission. Off → applyGuestPick reduces the manifest to the single channel
      // Channel 1 is carrying, so the other channels' video ids are never sent to
      // the browser and the picker's `length > 1` guard hides itself. Hiding the
      // buttons while shipping the ids would only look like enforcement.
      const { manifest, guestPickEnabled } = await fetchRoamViewerState(admin, event.event_id);

      // ⭐ THE PAYWALL, SECOND INDEPENDENT ENFORCEMENT (owner-locked 2026-07-25
      // · § 4d "rehearse free, pay to broadcast"). The write gate lives in
      // mirrorRoamManifest; this is the READ gate, and it exists because
      // SETTINGS PERSIST WHILE PERMISSION DOES NOT. An entitlement that lapses,
      // is refunded or is revoked after the mirror ran would otherwise leave a
      // fully published multi-cam stream up until something happened to rewrite
      // the column. Re-asking here means a free event is reduced to one channel
      // on EVERY render — same posture as resolveOverlays re-asking on every
      // frame of the program surface.
      //
      // ⚠ DO NOT DELETE THIS AS "REDUNDANT WITH THE WRITE GATE". `events` UPDATE
      // RLS is ROW-level (couple_can_update_event), so a host can PATCH
      // live_studio_roam_manifest straight through PostgREST with the public anon
      // key, bypassing every server action. This read is what makes that
      // pointless. See lib/live-studio-publish.ts for the full threat note.
      //
      // ADMIN client on purpose: `orders` RLS is purchaser-scoped, so the
      // anon/session client would read "not owned" for a couple who genuinely
      // paid and strip their multi-cam mid-wedding. Fail-closed inside
      // canPublishMultiCam; the lookup is skipped entirely for a
      // zero-or-one-channel (free single-cam) manifest, so the free path pays
      // nothing for the gate.
      // ⭐ ONE ANSWER, TWO CONSUMERS. Resolve the entitlement ONCE and let both the
      // YouTube manifest and the Wave 10 side-camera roster read the same boolean.
      // The zero-or-one-channel shortcut is preserved for the free single-cam path
      // — but a free event with side cameras must still be asked, or guest-pick
      // would be the one paid capability you could get without paying.
      const needsEntitlement = manifest.length > 1 || guestPickEnabled;
      const multiCamOwned = needsEntitlement
        ? await canPublishMultiCam(admin, event.event_id)
        : true;

      const publishable = limitPublishedManifest(manifest, multiCamOwned);
      const roam = applyGuestPick(publishable, guestPickEnabled);

      // WAVE 10 · GUEST-PICK AT ₱0 — side cameras served peer-to-peer from the
      // operator's phone. Deliberately NOT part of the manifest: they have no
      // YouTube id (they are never broadcast), and parseRoamManifest drops
      // idless entries by design.
      //
      // Three gates, all of which must pass, and all of which already exist:
      //   • guestPickEnabled — the host's own switch (Wave 2)
      //   • multiCamOwned    — THE paywall, the same helper that reduced the
      //                        manifest one line above (§ 4d). Not a second rule.
      //   • a camera that is live, claimed AND still beating on the zone
      //     (inside fetchGuestPickCameras, via the controller's own
      //     resolveChannelStatus — a stored 'live' is not liveness)
      // Enforced by OMISSION, matching the manifest: a guest whose event fails any
      // gate is never told a side camera exists, so nothing on their page can open
      // a connection to one.
      const guestCameras = shouldOfferGuestPick({
        // Already inside `if (liveStudioRoamEnabled())`; passed explicitly so the
        // gate reads as the complete rule rather than a partial one.
        flagEnabled: true,
        guestPickEnabled,
        multiCamOwned,
      })
        ? await fetchGuestPickCameras(admin, event.event_id)
        : [];

      const featured = selectFeaturedZone(roam);
      if (featured) {
        try {
          watchLive = {
            embedUrl: youTubeEmbedUrl(featured.videoId),
            watchUrl: `https://www.youtube.com/watch?v=${featured.videoId}`,
            roam,
            // Carried through deliberately: a couple who published a Facebook
            // link AND owns Roam must not lose the Facebook door just because
            // the picker replaced the single embed.
            facebookUrl: watchLive?.facebookUrl ?? null,
          };
        } catch {
          // invalid featured id — keep any CAST watchLive as-is
        }
      }

      // Attach the side cameras to whatever director's cut we ended up with —
      // the Roam featured zone above, or the plain CAST embed resolved earlier.
      // ⚠ ONLY when one exists: guest-pick's entire failure story is "fall back to
      // the director's cut", so offering side cameras with nothing to fall back to
      // would build the one broken state this wave is meant to avoid.
      if (watchLive && guestCameras.length > 0) {
        watchLive = { ...watchLive, guestCameras, eventId: event.event_id };
      }
    }
  } catch {
    watchLive = null;
    watchLiveUnreadable = true;
  }
  return { watchLive, watchLiveUnreadable };
}

/**
 * The guests' mirror of the live photo wall — asked on the day only.
 * `loadLiveLayer`'s own block, lifted out whole so it can leave beside the
 * loader's other reads. A refused read is still "unreadable", never "no wall".
 */
async function readGuestWallMirror(
  admin: AdminClient,
  event: EventShellRow,
): Promise<{ liveWall: LiveWallData | null; liveWallUnreadable: boolean }> {
  let liveWall: LiveWallData | null = null;
  let liveWallUnreadable = false;
  try {
    // LIVE_WALL ownership reads off orders.status via eventOwnsSku() (PR4
    // dead-unlock repair, 2026-06-15) — bundle-aware, so a Media Pack buyer's
    // day-of page surfaces the wall mirror. The old
    // event_software_activations_v2 reads had no payment-path writer (their
    // only writer, verify_and_activate_manual_payment, has zero callers).
    // guestWallMirrorActive fuses that ownership check with the couple's
    // own answer to "does the wall also play on my guests' phones?" — the
    // question this surface asked for nine months without ever reading the
    // setting that was built to answer it.
    const mirrorOn = await guestWallMirrorActive(admin, event.event_id);
    if (mirrorOn) {
      const snap = await getWallSnapshot(event.event_id, null, { limit: 12 });
      liveWall = {
        tiles: snap.tiles,
        count: snap.count,
        caption: snap.caption
          ? { text: snap.caption.text, author: snap.caption.author }
          : null,
        challenge: snap.challenge,
        challengeMeasured: snap.challengeMeasured,
      };
    }
  } catch (err) {
    // Bound, logged AND surfaced. The error was previously discarded
    // entirely, so this failure had no symptom anywhere — not on the page,
    // not in Sentry. A log line alone would still have changed no pixel.
    console.error('[live-wall] guest mirror read failed:', err);
    liveWall = null;
    liveWallUnreadable = true;
  }
  return { liveWall, liveWallUnreadable };
}

/**
 * Day-of layer — public schedule, the RSVP-era spatial backdrop, the live
 * window's Watch-Live + Live Photo Wall mirrors, and the anonymous event-day
 * chrome inputs. All branch on `dayOfPhase`, which the orchestrator computes
 * (it depends on the host `?phase=` preview gate) and passes in.
 *
 * (PR2 delta: the inline block built `backdrop` as a rendered
 * `<SpatialBackdrop/>` node — the loader returns the parsed CONFIG and the
 * orchestrator wraps it in JSX, preserving the same truthiness guard.)
 */
export const loadLiveLayer = cache(
  async (
    admin: AdminClient,
    event: EventShellRow,
    dayOfPhase: DayOfPhase,
  ): Promise<LiveLayerData> => {
    // Schedule blocks fetched here (hoisted from the InvitationSite-only
    // branch as of 2026-05-23) so PublicLanding can also render the
    // Schedule widget. fetchPublicScheduleBlocks already takes the admin
    // client + event_id and returns only the rows the host has marked
    // public — safe to show to anonymous visitors.
    /* ⏩ Started beside the schedule, awaited where it always was (`lib/start-ahead.ts`):
       "is the host's camera open?" is asked on every path below and needs nothing from them. */
    const hostCameraOpenAhead = startAhead(eventPapicGuestActive(admin, event.event_id));
    /* ⏩ SIDE BY SIDE (2026-10-12). This loader asked five things one after
       another — the schedule, the reply card's backdrop, the watch links, the
       wall, the album door — and none of them needs another's answer: measured
       in production as the page's slowest phase (`live-layer`, 356 ms warm,
       1,982 ms cold). They now LEAVE together and are still AWAITED exactly
       where they were, in the same order, so every answer, every fallback and
       the place a refused read is handled are what they were
       (`lib/start-ahead.ts`; counted in `lib/guest-page-reads.test.ts`).
       The one read that DOES depend on another stays behind it: on the day the
       album door is asked only when the wall is not showing. */
    const beforeTheDay = dayOfPhase === 'pre' || dayOfPhase === 'inactive';
    const draftedBackdrop = event as { rsvp_backdrop?: unknown };
    const scheduleAhead = startAhead(readPublicSchedule(admin, event.event_id));
    /* ✉ The invitation's chapters (Step 5) — beside the schedule, one indexed read, cached with the page's own reads. */
    const chaptersAhead = startAhead(readInvitationChapters(admin, event.event_id));
    const backdropAhead =
      beforeTheDay && !('rsvp_backdrop' in draftedBackdrop) ? startAhead(readStoredBackdrop(admin, event.event_id)) : null;
    const watchAhead = startAhead(readWatchLive(admin, event));
    const wallAhead = dayOfPhase === 'live' ? startAhead(readGuestWallMirror(admin, event)) : null;
    const albumDoorAhead = dayOfPhase === 'live' ? null : startAhead(resolveAlbumDoor(event));

    const { scheduleBlocks, scheduleUnreadable } = await scheduleAhead;
    const invitationChapters = await chaptersAhead;


    // Spatial backdrop (Wedding_Website_Effects_and_Editing_Spec_2026-06-11
    // §2.1b) — the AI-generated world behind the RSVP page. SEPARATE tolerant
    // read instead of a column on the main events select: on a DB where
    // migration 20261105000000 hasn't applied yet, an unknown column in the
    // MAIN select would error the whole fetch and 404 every wedding page —
    // here it just degrades to "no backdrop". RSVP-era only (pre/inactive):
    // the live day-of page stays lean for weak venue WiFi, and the post-event
    // page belongs to the editorial treatment.
    let backdropConfig: RsvpBackdropConfig | null = null;
    // 💾 A HOST'S DRAFT (Event Hub Maker Phase 2) rides in on the event row the
    // page overlaid for `?editor=1` (`overlayHubDraftEvent`). `loadEventShell`'s
    // select never names this column, so for every guest the key is ABSENT and
    // the tolerant read below runs exactly as before.
    if (beforeTheDay && 'rsvp_backdrop' in draftedBackdrop) {
      backdropConfig = parseRsvpBackdropConfig(draftedBackdrop.rsvp_backdrop);
    } else if (backdropAhead) {
      const { data: backdropRow, error: backdropError } = await backdropAhead;
      if (backdropError) console.error('[supabase-error] app/[slug]/_lib/loaders.ts · from:events.select', backdropError);
      backdropConfig = backdropError
        ? null
        : parseRsvpBackdropConfig(
            (backdropRow as { rsvp_backdrop?: unknown } | null)?.rsvp_backdrop,
          );
    }

    // Live Photo Wall mirror (owner 2026-06-12: "photo wall live and the
    // gallery must be on the on-the-day part"). Only during the live window
    // (which the host phase-preview can force), only when the event owns
    // LIVE_WALL — the same activation door as /wall/[eventId]. Reads the SAME
    // screened feed the venue projector renders (wall-safe derivatives only),
    // capped to the newest dozen so a busy wall doesn't presign hundreds per
    // page view. Wall trouble must never break the wedding page → try/null.
    // 🔑 LAU-33 · `null` was doing the work of two states. It means "not owned /
    // mirror off" AND it meant "the read failed", so a refused read rendered
    // byte-identically to a deliberate off-state and the section just was not
    // there. This sibling keeps every existing reader of `liveWall` unchanged
    // (including publicAlbumHref, which routes the "Photos" button off it)
    // while letting the page tell the truth. See lib/live-wall-read-state.ts.
    // Panood Watch-Live (owner 2026-06-12: "panood … must be on the on-the-day
    // part") — when the couple staged their watch link (events.panood_watch_url,
    // migration 20261122000000), the live page leads with the broadcast for the
    // loved ones watching from afar. youtube-nocookie embed; the URL was
    // normalize-or-rejected at save time. Owner model 2026-06-26: single-cam
    // Panood live is FREE for any host, so the embed is NO LONGER gated on
    // PANOOD_SYSTEM — the presence of the watch URL is the only condition. The
    // PANOOD_SYSTEM SKU gates the PAID multi-camera control-room + broadcast
    // overlays upgrade (built at studio/panood/broadcast). (The LIVE_WALL gate
    // below is unchanged.)
    const { watchLive, watchLiveUnreadable } = await watchAhead;
    const broadcastPlanned = watchLive !== null;

    // Live Photo Wall mirror (owner 2026-06-12: "photo wall live and the
    // gallery must be on the on-the-day part"). Only during the live window
    // (which the host phase-preview can force), only when the event owns
    // LIVE_WALL — the same activation door as /wall/[eventId]. Reads the SAME
    // screened feed the venue projector renders (wall-safe derivatives only),
    // capped to the newest dozen so a busy wall doesn't presign hundreds per
    // page view. Wall trouble must never break the wedding page → try/null.
    //
    // Kept on the calendar rule while the player above is not: this is
    // on-the-day chrome about BEING AT the event, not about a broadcast being
    // on air.
    const { liveWall, liveWallUnreadable } = wallAhead
      ? await wallAhead
      : { liveWall: null as LiveWallData | null, liveWallUnreadable: false };

    // Event-day chrome for the no-guest PublicLanding paths (owner 2026-06-28 —
    // unify the three event-day views so an anonymous open / host `?phase=event`
    // preview shares the same bottom bar a real guest sees). The candid camera
    // surfaces only during the live window when the couple's PAPIC_GUEST camera
    // is open; the public album points at the Live Photo Wall during the day and
    // the recap after. One cheap read, and only in the live window.
    // THE HOST'S SWITCH, asked unconditionally.
    //
    // Owner, 2026-08-03: "the papic service will always run but the host of the
    // event has the power to allow use and not allow use." So the gate is the
    // SWITCH, not the calendar — and the menu's camera slot needs to know the
    // switch's real state on every day, not just the wedding day, so it can be
    // drawn LOCKED with an honest reason rather than silently vanishing.
    const hostCameraOpen = await hostCameraOpenAhead;
    // The day-of BAR keeps its original live-window rule: that surface is the
    // on-the-day chrome and has no meaning before it. Only the menu slot follows
    // the switch alone.
    const publicCandidCameraActive = dayOfPhase === 'live' ? hostCameraOpen : false;
    // During the live window the Live Photo Wall is already mirrored INLINE on
    // this page (the #live-photo-wall section below), so "Photos" anchors to it —
    // NOT to `/[slug]/live-wall`, which is a JSON poll-feed route handler (the
    // LiveWallBlock's freshness endpoint), never a navigable page. After the day,
    // it points at the viewable recap album.
    //
    // ⚠ THE SECOND HALF OF THAT SENTENCE USED TO ASK THE CALENDAR, NOT THE
    // ALBUM. It read `dayOfPhase === 'post' ? /recap : null`, with no check
    // that the couple had published anything — so an ANONYMOUS visitor to the
    // invitation address tapped "Photos" during the T+36h→T+60h window and
    // landed on "The recap isn't ready yet", and after T+60h the button went
    // dark forever even once the album WAS published. The rooms footer on the
    // same event applied the correct rule the whole time. One decision now,
    // shared by all three surfaces — see `album-door.server.ts`.
    //
    // The live-wall branch is untouched: during the day "Photos" anchors to the
    // wall mirrored inline on this page, which is a different destination.
    const publicAlbumHref = liveWall
      ? `${publicEventPath(event.slug)}#live-photo-wall`
      : ((await (albumDoorAhead ?? resolveAlbumDoor(event)))?.href ?? null);

    return {
      scheduleBlocks,
      scheduleUnreadable,
      invitationChapters,
      backdropConfig,
      liveWall,
      liveWallUnreadable,
      watchLive,
      watchLiveUnreadable,
      broadcastPlanned,
      publicCandidCameraActive,
      hostCameraOpen,
      publicAlbumHref,
    };
  },
);

/**
 * The facts the two guest doorways need — the 3D walk-through of the reception
 * and the money-gift page. Each is read the way the DESTINATION reads it, which
 * is the whole point: a door is only honest if the page behind it would let
 * this viewer in.
 *
 *   · the 3D room → the event TYPE has seating AND the couple has PUBLISHED the
 *     floor plan. Those are the two questions `public_venue_scene` asks before
 *     it answers `{published:false}`; asking them here is what stops us handing
 *     a guest a link to "The 3D venue isn't ready yet".
 *   · the money gift → the rollout switch is on AND at least one destination is
 *     enabled, counted through `fetchEgiftMethods(admin, id, {enabledOnly:true})`
 *     — the same function, the same service-role client and the same filter the
 *     public page uses. "Is there anything behind this door" must be answered by
 *     the reader that will actually stand there, not by a cheaper query that
 *     might be permitted differently. Skipped entirely while the switch is off,
 *     so a dark flag costs nothing.
 *
 * ⚠ The VISIBILITY half of the money-gift page's gate is deliberately NOT here:
 * it needs the guest-session cookie and the viewer's account, and cookie reads
 * may never enter a `React.cache`'d loader (the hard rule at the top of this
 * file). The orchestrator answers it and passes it to `resolveGuestDoorways`.
 */
export const loadDoorwayFacts = cache(
  async (
    admin: AdminClient,
    eventId: string,
    eventType: string | null,
  ): Promise<{
    seatingSurfaceEnabled: boolean;
    seatingPublished: boolean;
    /** 🏛 A room plan is posted (`event_floor_plan` has the event's row): `public_venue_scene` reads its seat rule through
     *  that row, so without it the 3D room answers `{published:false}` even on the day. */
    venueRoomPosted: boolean;
    pabuyaRouteEnabled: boolean;
    enabledEgiftCount: number;
    openWishCount: number;
    /** 🎁 The ways to give could not be read (#8907 review 1) — then `enabledEgiftCount` is 0 but it is not "no gifts". */
    egiftsUnreadable: boolean;
  }> => {
    const seatingSurfaceEnabled = surfaceEnabled(
      await resolveProfile(eventType ?? 'wedding'),
      'seating',
    );
    const pabuyaRouteEnabled = isPabuyaPublicRouteEnabled();
    /* 🏛 THE 3D ROOM'S OWN SECOND QUESTION (walkthrough #9046 C4): `public_venue_scene` asks the seat rule THROUGH the
       event's `event_floor_plan` row (`SELECT guests_may_see_seats(…) FROM event_floor_plan`), so a couple who only
       added tables — no room plan row — got "No 3D room for this event" behind a door that said "Walk the room in 3D".
       The seat rule's own read already fetches that row (`seatRuleAndRoomFor`): no extra request, no extra depth; a read
       that fails offers no door (never a dead end). */
    const [seatRule, egifts] = await Promise.all([
      seatingSurfaceEnabled ? seatRuleAndRoomFor(admin, eventId) : Promise.resolve({ seats: false, room: false }),
      pabuyaRouteEnabled
        ? fetchEgiftMethodsRead(admin, eventId, { enabledOnly: true })
        : Promise.resolve({ methods: [], read: true }),
    ]);
    const seatingPublished = seatRule.seats;
    const venueRoomPosted = seatRule.seats && seatRule.room;
    const enabledEgiftCount = egifts.methods.length;
    /* 🎁 The wish list's open wishes (owner 2026-10-08) — ONE count, event-level, asked at most
       once per render (`readOpenWishCount`), and SKIPPED ENTIRELY when a guest could not be
       shown a list anyway. The fact that decides the skip is one this loader has already
       loaded: `enabledEgiftCount` — it is zero when the gift route is dark, when the host
       answered "Accept gifts? No" (`fetchEgiftMethods` folds `events.gifts_on` in) and when no
       way to give is switched on. So an event without E-Gifts pays nothing for the wish list.
       A count that could not be read is none — the door then simply does not mention a list. */
    const openWishes = enabledEgiftCount > 0 ? await readOpenWishCount(admin, eventId) : null;
    return {
      seatingSurfaceEnabled,
      seatingPublished,
      venueRoomPosted,
      pabuyaRouteEnabled,
      enabledEgiftCount,
      openWishCount: openWishes ?? 0,
      egiftsUnreadable: !egifts.read,
    };
  },
);

/** Has this guest been checked in? The row as stored — the caller reads it exactly as it always did. */
async function readGuestCheckin(admin: AdminClient, eventId: string, guestId: string) {
  return admin
    .from('guest_checkins')
    .select('checked_in_at')
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .maybeSingle();
}

/** What this guest said about being tagged in photos — the stored answer. */
async function readFaceTaggingWish(admin: AdminClient, guestId: string) {
  return admin.from('guests').select('face_tagging_wanted').eq('guest_id', guestId).maybeSingle();
}

/** This guest's first scan, ever. */
async function readFirstScan(admin: AdminClient, guestId: string) {
  return admin
    .from('scan_events')
    .select('scanned_at')
    .eq('guest_id', guestId)
    .order('scanned_at', { ascending: true })
    .limit(1)
    .maybeSingle();
}

/**
 * The two answers of a guest's own row that used to be read BESIDE it — one
 * request each — and now ride in the same read (`loadGuestOwnRow`).
 */
const GUEST_OWN_ANSWER_COLUMNS = ['face_tagging_wanted', 'ugc_terms_accepted_at'] as const;
/**
 * 💌 …and the hosts' note TO this guest (`host_note_for_guest`, owner 2026-10-20 — `lib/guest-host-note.ts`), which
 * stays ON the row (Me draws it under Your role). It rides in the same tolerant half: a database that does not know it
 * yet (42703) reads the row without it, and Me simply has no note — never "we couldn't find your invitation". This is
 * the ONLY guest-page read of that column, and it is the reader's own row: no other guest's view can carry it.
 */
const GUEST_OWN_TOLERANT_COLUMNS = [...GUEST_OWN_ANSWER_COLUMNS, 'host_note_for_guest'] as const;
/**
 * 🧍 …and a role holder's proxy link and the name they typed (owner 2026-10-27, `lib/guest-proxy.server.ts`) — tolerant
 * like the note: a database without them reads the row without them, and the guest is simply drawn as themselves.
 */
const GUEST_OWN_PROXY_COLUMNS = ['represented_by_guest_id', 'proxy_named_by_guest'] as const;

/**
 * 1️⃣ THE GUEST'S OWN ROW — its own `cache()`d loader (2026-10-12), read by
 * `loadGuestContext` below and by nobody else.
 *
 * 🔒 Still reachable only with a verified session's guest id (the context
 * loader passes the session it was handed, already checked against THIS
 * event). Nothing ABOUT the guest leaves before `loadGuestContext` has seen
 * the row and taken its two early returns.
 *
 * ── TWO ANSWERS RIDE ALONG ────────────────────────────────────────────────
 * `face_tagging_wanted` and `ugc_terms_accepted_at` are columns of this same
 * row; each was a second request for it. They are asked for here and handed
 * to the context loader SEPARATELY (`answers`) — the guest row the page gets
 * is the row it always was. If the database does not know one of them (42703,
 * a deploy ahead of its migration — the case their separate, tolerant reads
 * were written for) the row is read alone, exactly as before, `answers` is
 * null, and the context loader sends those two reads itself, with their own
 * fallbacks. Any OTHER failure is the row's own failure, returned as it is.
 */
/**
 * 🪪 Which of this event's guest rows are LINKED to an account with a profile name (owner 2026-12-03 — the profile is
 * the real name; the couple's typing is a nickname at most). ONE read per render, shared by the viewer's own row,
 * their +1 seats, the entourage and the march (`wearProfileNames`). A failed read is `{}` — every row as typed.
 */
export const linkedNamesOnce = cache((admin: AdminClient, eventId: string) => linkedProfileNamesForEvent(admin, eventId));

export const loadGuestOwnRow = cache(async (admin: AdminClient, guestId: string) => {
  const read = <S extends string>(columns: S) =>
    admin.from('guests').select(columns).eq('guest_id', guestId).is('deleted_at', null).maybeSingle();
  const select = async <S extends string>(columns: S) => {
    const whole = await read(`${columns}, ${[...GUEST_OWN_TOLERANT_COLUMNS, ...GUEST_OWN_PROXY_COLUMNS].join(', ')}` as S);
    if (whole.error) {
      return whole.error.code === '42703' ? { ...(await read(columns)), answers: null } : { ...whole, answers: null };
    }
    if (!whole.data) return { ...whole, answers: null };
    const { face_tagging_wanted, ugc_terms_accepted_at, ...own } = whole.data as unknown as Record<string, unknown>;
    return {
      ...whole,
      data: own as unknown as NonNullable<typeof whole.data>,
      answers: {
        face_tagging_wanted: (face_tagging_wanted as boolean | null | undefined) ?? null,
        ugc_terms_accepted_at: (ugc_terms_accepted_at as string | null | undefined) ?? null,
      },
    };
  };
  return select(
    'guest_id, first_name, last_name, name_prefix, middle_name, name_suffix, display_name, role, attire, gender, extra_roles, side, group_category, plus_one_of_guest_id, plus_one_mode, plus_one_name_confirmed_at, plus_one_allowed, plus_one_count, plus_one_name, rsvp_status, meal_preference, dietary_restrictions, guest_note, custom_tags, qr_token, photo_url, photo_source, email, mobile',
  );
});

/**
 * Guest-scoped context — THE ONLY loader that may select guest columns.
 *
 * Structurally unreachable without a verified guest session: the session is a
 * REQUIRED parameter (never read from cookies here — the orchestrator reads the
 * cookie via readGuestSession() and only calls this after its `!session` and
 * `session.event_id !== event.event_id` branches have already returned the
 * anonymous PublicLanding). The runtime guard below enforces the same invariant
 * defensively; it is unreachable through page.tsx.
 *
 * Returns a discriminated union so the orchestrator keeps its exact control
 * flow (and query behavior): `not_found` → PublicLanding reason="invalid_invite"
 * (no further guest reads run, as before); `unconfirmed_tba` → the /welcome
 * redirect (the redirect() itself stays in the orchestrator — a thrown redirect
 * must not be cached); `ready` → the full guest render context.
 */
export const loadGuestContext = cache(
  async (
    admin: AdminClient,
    event: EventShellRow,
    session: GuestSessionPayload,
    dayOfPhase: DayOfPhase,
    slug: string,
    /* The public schedule, as a PROMISE (2026-10-12): the one thing this loader
       takes from the day-of layer, and only for the hub card's "Coming up" at the
       very end. Handed in unanswered, this loader no longer has to wait for the
       whole layer before asking anything — the page starts it beside the layer. */
    scheduleBlocksAhead: PromiseLike<Awaited<ReturnType<typeof fetchPublicScheduleBlocks>>>,
  ): Promise<GuestContext> => {
    if (session.event_id !== event.event_id) {
      // Defensive invariant — the orchestrator's wrong-event branch returns
      // before this loader is ever called. Never reachable in page.tsx.
      throw new Error('loadGuestContext called with a session for another event');
    }

    // The guest's own row (and the two answers that ride in with it).
    // 🪪 The event's linked profile names ride BESIDE the row read (same event, nothing about this guest) — never a serial round-trip.
    const linkedAhead = linkedNamesOnce(admin, event.event_id); // a `cache()`d read: it starts here, and never rejects (a failed read is `{}`)
    const ownRead = loadGuestOwnRow(admin, session.guest_id);
    const { data: guestAsTyped, error: guestError } = await ownRead;
    const ownAnswers = (await ownRead).answers;

    // Same distinction as loadEventShell: `not_found` renders "we couldn't find
    // that invitation", which is a real accusation to make at someone holding a
    // printed QR — and it was also what a failed read produced, because the
    // error was discarded and a broken query returns `data = null` too. The
    // guest whose row is genuinely gone still gets told so; the guest whose
    // read merely failed gets told to try again.
    if (guestError) {
      throw new Error(
        `loadGuestContext: could not read guest ${session.guest_id}: ${guestError.message}`,
      );
    }
    if (!guestAsTyped) {
      return { kind: 'not_found' };
    }
    // 🪪 A seat its own person has linked wears their profile's name ("Not Indalecio?", never "Not Fred?") — asked
    // only once the row is known to be theirs, like every other read about the guest (owner 2026-12-03).
    const guest = wearProfileNames([guestAsTyped], await linkedAhead)[0]!;

    // TBA +1 still hasn't confirmed their name — re-route them to onboarding.
    const isUnconfirmedTba =
      guest.plus_one_of_guest_id !== null &&
      !guest.plus_one_name_confirmed_at &&
      (!guest.first_name || guest.first_name.toLowerCase() === 'tba');
    if (isUnconfirmedTba) {
      return { kind: 'unconfirmed_tba' };
    }

    const appUrl = SITE_URL;
    // Encode the guest's QR + shareable link at the canonical form — nested /u/
    // under the cutover flag, bare root otherwise (owner resolve self-noops OFF).
    /* ⏩ SIDE BY SIDE (2026-10-12). From here this loader asked more than a
       dozen things about THIS guest one after another — their QR's look, the
       camera, their gallery, their face step, whether they have arrived, their
       first scan, the suppliers' credits — and almost none of them needs
       another's answer. Each of the reads below now LEAVES here, as soon as
       the guest's row is known to be theirs, and is still AWAITED exactly where
       it always was, under the same condition, inside the same `try` — so every
       answer and every fallback is unchanged. Nothing here leaves before the
       two early returns above: a cookie whose guest is gone, and a plus-one who
       has not confirmed their name, still cost the one read they did.
       (`lib/start-ahead.ts`; counted per viewer in `lib/guest-page-reads.test.ts`.) */
    const galleryWindowAhead = dayOfPhase === 'live' || dayOfPhase === 'post';
    const qrLookAhead = startAhead(resolveEventQrLook(admin, event.event_id, event));
    const papicGuestActiveAhead = startAhead(eventPapicGuestActive(admin, event.event_id));
    const guestCameraAhead =
      guest.rsvp_status !== 'declined' ? startAhead(resolveGuestCamera(admin, event.event_id, guest.guest_id)) : null;
    const liveGalleryAhead = galleryWindowAhead ? startAhead(getGuestLiveGallery(event.event_id, guest.guest_id)) : null;
    const ownShotsAhead = galleryWindowAhead ? startAhead(getGuestOwnShots(event.event_id, guest.guest_id, OWN_SHOTS_SHOWN)) : null;
    const faceTaggingAhead = startAhead(resolveFaceTagging(admin, event.event_id));
    // Their answer about tagging rode in with their row; read on its own only when it could not.
    const faceWishAhead = ownAnswers
      ? Promise.resolve({ data: { face_tagging_wanted: ownAnswers.face_tagging_wanted }, error: null })
      : startAhead(readFaceTaggingWish(admin, guest.guest_id));
    const faceEnrollmentOnAhead = startAhead(isDataPrivacyControlActive('face_enrollment'));
    const checkinAhead = galleryWindowAhead ? startAhead(readGuestCheckin(admin, event.event_id, guest.guest_id)) : null;
    const firstScanAhead = startAhead(readFirstScan(admin, guest.guest_id));
    const vendorCreditsAhead = startAhead(fetchEventVendorCredits(event.event_id));
    // 🧍 Who this guest stands in for — or who stands in for them (`readGuestStandIn`).
    const standInAhead = startAhead(
      readGuestStandIn(admin, event.event_id, guest as { guest_id: string; represented_by_guest_id?: string | null; proxy_named_by_guest?: string | null }),
    );

    /* 🪑 The seat leaves FIRST of the five (2026-12-08): it is the deepest — its row, then the table's shown name and the
       map — and it needs only the doorway answer the page already started (`loadDoorwayFacts`, the same `cache()`d
       promise the line below awaits). Its own reads, conditions and fallbacks are unchanged. */
    const seatAhead = startAhead((async () => {
      const doorway = await loadDoorwayFacts(admin, event.event_id, event.event_type ?? null);
      const seatPassActive = doorway.seatingSurfaceEnabled && doorway.seatingPublished;
      const canonicalSlug = event.slug ?? slug;
      // Guest Hub Card — seat assignment for THIS guest only (one targeted query;
      // the hub card needs the table label without loading the full floor plan).
      // A read that ANSWERED with no assignment leaves tableLabel null — "not
      // seated yet" — safe for every event whether or not the seating editor has
      // been used.
      //
      // 🔌 A REFUSED read is NOT "not seated yet" (the honest-read rule —
      // lib/guests.ts): both errors are bound and raise `guestSeatUnreadable`, and
      // the seat surfaces (SeatDoorLine on Details and on Me) say "Couldn't load
      // your seat" with a Reload instead of drawing what a guest with no table
      // sees. This is the honest state the /hub seat tile carried (2026-11-02,
      // audit #34) before /hub folded into the event page's tabs.
      //
      // 🪑 Read ONLY when guests may see their seats (`doorway.seatingPublished`
      // is `guestsMaySeeSeatsFor` — on the event's day, or early by the couple's
      // switch). Every reader of `tableLabel` downstream (the hub card's seat
      // tile, YourSeatBlock, the door line, the keepsake) then withholds the
      // table before the day without each having to ask — and an unread seat is
      // only ever reported where a seat may be shown.
      let guestTableLabel: string | null = null;
      let guestTableId: string | null = null;
      let guestSeatUnreadable = false;
      let seatMapReadsAhead: Promise<
        [
          Awaited<ReturnType<typeof fetchTables>>,
          Awaited<ReturnType<typeof fetchFloorPlan>>,
          Awaited<ReturnType<typeof fetchAssignments>>,
          Awaited<ReturnType<typeof loadYourSeatPicture>> | null,
        ]
      > | null = null;
      if (doorway.seatingPublished) try {
        const { data: assignmentRow, error: seatAssignmentErr } = await admin
          .from('event_seat_assignments')
          .select('table_id')
          .eq('event_id', event.event_id)
          .eq('guest_id', guest.guest_id)
          .maybeSingle();
        if (seatAssignmentErr) {
          guestSeatUnreadable = true;
          logQueryError('loadGuestContext.seatAssignment', seatAssignmentErr, { event_id: event.event_id }, 'graceful_degrade');
        }
        if (assignmentRow?.table_id) {
          guestTableId = assignmentRow.table_id as string;
          // The map's four reads need only a table — they leave beside the table's shown name (awaited below, under
          // the same `guestTableLabel` condition and inside the same `try`, so a refused read is still "no map").
          seatMapReadsAhead = startAhead(
            Promise.all([
              fetchTables(admin, event.event_id),
              fetchFloorPlan(admin, event.event_id),
              fetchAssignments(admin, event.event_id),
              // 🧭 The guest's own map + 3D room (`loadYourSeatPicture`, the one "Your seat" reads). A failed read keeps the plan.
              loadYourSeatPicture(admin, event.event_id).catch((err: unknown) => {
                console.error('[supabase-error] loaders: loadYourSeatPicture (the hub keeps the printed plan)', err);
                return null;
              }),
            ]),
          );
          // 🪑 The name the table SHOWS — a linked unit's shared name included (the ONE reader, `tableDisplayNames`,
          // lib/table-auto-name.ts). A refused read is "unreadable", never a guessed name.
          const { data: shownRows, error: seatTableErr } = await shownTableRows(admin, event.event_id);
          if (seatTableErr) {
            guestSeatUnreadable = true;
            logQueryError('loadGuestContext.seatTable', seatTableErr, { event_id: event.event_id }, 'graceful_degrade');
          }
          guestTableLabel = (shownRows ?? []).find((t) => t.table_id === assignmentRow.table_id)?.table_label ?? null;
        }
      } catch {
        // Graceful degrade — seating tables may not exist yet on all installs.
        // (Never a throw: the invitation still draws. But a throw is a failed
        // read too, so it says "couldn't load" — never "not seated yet".)
        guestTableLabel = null;
        guestTableId = null;
        guestSeatUnreadable = true;
      }

      // "Your table" on the day's Welcome — the venue floor plan, read-only, with
      // the guest's own table marked YOU (owner 2026-10-01, DECISION_LOG "THE DAY
      // GUEST PAGES — APPROVED, WITH ANSWERS"; prototype the_day_guest_phone frame
      // 2a). Drawn by THE seat plan's own renderer (`lib/seat-plan-preview-svg.ts`,
      // the plan Prints & Tickets and the A3 print draw — P1b), from the same three
      // reads: tables, the floor plan's elements, and who sits where (filled chairs
      // = seated; counts only, never a name). It REPLACES the entrance→table
      // wayfinding map this block used to draw. Free — no paid gate. The
      // empty-chart case still shows nothing (tables.length > 0 guard).
      let seatMap: GuestSeatMap | null = null;
      // (A table id is what started the map's reads, so `seatMapReadsAhead` is set whenever this holds.)
      if (guestTableId && guestTableLabel && seatMapReadsAhead) {
        try {
          const [seatTables, seatFloor, seatAssignments, seatPicture] = await seatMapReadsAhead;
          if (seatTables.length > 0) {
            const seatedByTable = new Map<string, number>();
            for (const a of seatAssignments) {
              if (a.table_id) seatedByTable.set(a.table_id, (seatedByTable.get(a.table_id) ?? 0) + 1);
            }
            seatMap = {
              picture: seatPicture
                ? {
                    ...seatPicture,
                    // The room's address only behind its own door's rule (`room-links.ts`: seating on + seats shown + a room
                    // plan posted — without one the 3D switch could only answer "We couldn't open the 3D room").
                    sceneUrl: seatPassActive && doorway.venueRoomPosted ? venueSceneUrl(canonicalSlug, guest.qr_token) : null,
                    avatarHref: guestAvatarsEnabled() ? `/${canonicalSlug}/avatar` : null,
                  }
                : null,
              targetTableId: guestTableId,
              plan: seatPlanPreviewSvg({
                tables: seatTables,
                floorPlan: seatFloor,
                seatedByTable,
                mode: 'moodboard',
                palette: [],
                youTableId: guestTableId,
                fluid: true,
              }),
            };
          }
        } catch {
          seatMap = null;
        }
      }
      return { guestTableLabel, guestSeatUnreadable, seatMap };
    })());

    const ownerSlug = await resolveEventOwnerSlug(admin, event.event_id);
    // Encode the DB-canonical slug (event.slug), not the raw URL param (matched
    // case-insensitively), so the QR + link match the canonical everywhere else.
    const canonicalSlug = event.slug ?? slug;
    const qrSvg = await renderInvitationQrSvg({
      appUrl,
      slug: canonicalSlug,
      qrToken: guest.qr_token,
      // The event's look (lib/qr-look.ts): the Setnayan mark for a free event,
      // the couple's own logo · shape · pattern · ink on Event Pro.
      look: await qrLookAhead,
      ownerSlug,
    });
    const invitationUrl = buildInvitationUrl({ appUrl, slug: canonicalSlug, qrToken: guest.qr_token, ownerSlug });

    // Papic guest camera (PAPIC_GUEST) — when the couple owns the pack, give the
    // cookie-bearing guest a floating "be a candid camera" CTA into /papic/guest.
    // Gated, admin read, graceful-degrade so the anonymous public path is untouched.
    const papicGuestActive = await papicGuestActiveAhead;

    // Papic LIMITED roll camera (owner 2026-06-26: "the custom QR of the guests
    // will automatically have their papic camera and gallery"). When this guest
    // has a live, PAID roll camera under the event's Limited snapshot, surface a
    // floating CTA into the guest-QR camera bridge (/papic/me/[qr_token]) — the
    // bridge resolves the seat + reuses the existing /papic/seat capture surface.
    // Only the 'ready' (paid + active) state lights the CTA; the bridge itself
    // shows the "payment under review" / not-ready states. Admin read, graceful.
    let guestRollCameraReady = false;
    if (guest.rsvp_status !== 'declined') {
      try {
        const cam = await (guestCameraAhead ?? resolveGuestCamera(admin, event.event_id, guest.guest_id));
        guestRollCameraReady = cam.status === 'ready';
      } catch {
        guestRollCameraReady = false;
      }
    }

    // Custom-QR seat pass (CUSTOM_QR_GUEST · seat-finding PR4) — when the couple
    // owns the branded-QR SKU, the cookie-bearing guest gets a "Your seat pass"
    // entry into /[slug]/seat (their exact seat + arrival bloom). Gated, admin
    // read, graceful-degrade; ADDITIVE alongside the find-my-table link (a
    // separate INDOOR_BLUEPRINT surface, left untouched). The pass route does its
    // own gating too, so this link only controls whether we advertise it here.
    //
    // 🔑 ONE SEAT LINK, AND ONLY WHERE A SEAT EXISTS (owner 2026-09-21). The
    // custom QR is FREE (2026-09-06, FREE_FOR_ALL_SKUS), so ownership alone now
    // says "yes" for every event — including a trip, a dinner or a hangout,
    // whose /seat page is notFound() by `surfaceEnabled(…, 'seating')`. The
    // link must ask the destination's own questions: does this kind seat
    // people, and has the couple published the seating? Same two facts the
    // room footer's "Find your seat" uses (room-links.ts), from the same
    // cached loader.
    //
    // 💰 2026-09-27 ("FIND YOUR SEAT, REDESIGNED" (5), owner "ok to all"): the
    // link now opens `/find-seat` — the table, the map and the on-screen door
    // pass are FREE, so ownership is no longer one of its questions. Only the
    // PRINTED branded QR cards stay paid (`/[slug]/seat`, `eventOwnsCustomQrGuest`).
    const doorway = await loadDoorwayFacts(admin, event.event_id, event.event_type ?? null);
    const seatPassActive = doorway.seatingSurfaceEnabled && doorway.seatingPublished;

    // Per-guest gallery (owner 2026-06-12: "the gallery must be on the on-the-day
    // part") — the photos THIS guest is tagged in. Shown through the LIVE window
    // AND the post-event grace (Invite/Join v2): a no-login guest keeps access
    // until ~24h after the wedding (dayOfPhase 'post') so they can download, then
    // it closes for them (account-holders keep theirs forever in the Collection
    // hub). Guest-session-scoped; clean-screened captures only.
    const guestLiveGallery =
      dayOfPhase === 'live' || dayOfPhase === 'post'
        ? await (liveGalleryAhead ?? getGuestLiveGallery(event.event_id, guest.guest_id))
        : null;

    // 📸 The Gallery's other two halves (owner 2026-10-01, "THE EVENT HUB IS
    // FULL SCREEN WITH ONE EXIT…"): the shots THIS guest took, and — only when
    // the couple's shipped "Shared gallery" switch is on — a way into everyone's.
    // That switch is `events.pool_gallery_open`, behind its env flag + the DPO
    // control (`papicPoolGalleryActive`, which costs no read while the flag is
    // off). Never a second "share the whole gallery" setting.
    const galleryWindow = dayOfPhase === 'live' || dayOfPhase === 'post';
    /* 🖼 EARLY SHOOTING GETS "YOUR SHOTS" BEFORE THE DAY (owner 2026-10-14,
       DECISION_LOG 🖼, "Only their own shots"): when the host has "Let guests
       shoot now" on and the guest camera gate is OPEN before the day, this guest
       may see the shots THEY took — and nothing else: no "Photos of you", no
       everyone's, no public chapters until the day. The SAME early flag and the
       SAME gate the camera uses (`guestCaptureGate`), read from the event's one
       row (`eventRowOnce` — the gate columns ride the shell's read, no request). */
    /* ⚡ THE GUEST'S OWN SECTIONS LEAVE TOGETHER (2026-12-08, walk F7: a guest's hub 2–4 s; production's timing line
       put a median 203 ms in `guest-context`). The five blocks below — their own shots, the face step, the inline camera,
       the seat (with its map) and their plus-one seats — each asked its reads only after the block above had finished,
       and none needs another's answer. Each is now its own `async` block, started here in the order it always ran and
       awaited together below, in that same order: every read, condition, fallback and thrown error is the block's own,
       unchanged — only the waiting in single file is gone. Nothing here writes. 🛡 lib/guest-hub-speed.test.ts */
    const shotsAhead = startAhead((async () => {
      let earlyOwnShots = false;
      if (!galleryWindow && guest.rsvp_status !== 'declined') {
        const { data: earlyRow, error: earlyErr } = await eventRowOnce(admin, event.event_id, GUEST_CAPTURE_GATE_COLUMNS, () =>
          admin
            .from('events')
            .select(GUEST_CAPTURE_GATE_COLUMNS)
            .eq('event_id', event.event_id)
            .maybeSingle(),
        );
        if (earlyErr) console.error('[supabase-error] app/[slug]/_lib/loaders.ts · from:events.select(early own shots)', earlyErr);
        const e = earlyRow as { event_date?: string | null; event_date_precision?: string | null; event_end_date?: string | null; papic_guest_capture_early?: boolean | null; papic_window_start?: string | null; papic_window_end?: string | null; date_mode?: string | null; date_months?: string[] | null } | null;
        earlyOwnShots =
          !earlyErr &&
          e?.papic_guest_capture_early === true &&
          guestCaptureGate({
            earlyAllowed: e.papic_guest_capture_early,
            eventDate: e.event_date,
            eventDatePrecision: e.event_date_precision,
            eventEndDate: e.event_end_date,
            dateMode: e.date_mode,
            dateMonths: e.date_months,
            windowStart: e.papic_window_start,
            windowEnd: e.papic_window_end,
          }).state === 'open';
      }
      const [guestOwnShots, poolGalleryOpen] = earlyOwnShots
        ? [await getGuestOwnShots(event.event_id, guest.guest_id, OWN_SHOTS_SHOWN), false]
        : galleryWindow
        ? await Promise.all([
            ownShotsAhead ?? getGuestOwnShots(event.event_id, guest.guest_id, OWN_SHOTS_SHOWN),
            (async () => {
              if (!(await papicPoolGalleryActive())) return false;
              const { data: poolRow, error: poolErr } = await eventRowOnce(admin, event.event_id, 'pool_gallery_open', () =>
                admin
                  .from('events')
                  .select('pool_gallery_open')
                  .eq('event_id', event.event_id)
                  .maybeSingle(),
              );
              if (poolErr) console.error('[supabase-error] app/[slug]/_lib/loaders.ts · from:events.select(pool_gallery_open)', poolErr);
              return !poolErr && poolRow?.pool_gallery_open === true;
            })(),
          ])
        : [null, false];
      return { earlyOwnShots, guestOwnShots, poolGalleryOpen };
    })());

    const faceAhead = startAhead((async () => {
      // "Register your face if you haven't yet" — day-of catch for a guest who
      // skipped the optional RSVP selfie. Shown across the WHOLE pre-event window
      // (not just the day) so guests enroll early — but only when this event has
      // candid capture ON as a purchase, the guest hasn't declined, and they have NO
      // active enrollment. Self-hides the moment they add a selfie.
      //
      // ⚠ THE `eventOwnsPapicSeats()` HALF WAS DEAD AND IS REMOVED (2026-07-30) —
      // `PAPIC_SEATS` is `is_active = false` in prod, zero orders ever, retired by the
      // 2026-07-29 two-type lock. It could never be true, so it was buying every
      // guest page-load an extra orders read for a guaranteed `false`.
      //
      // ── WIDENED 2026-07-30 (owner: "widen it") — and gated on the control that
      //    actually governs the capability, not on a purchase. ───────────────────
      //
      // It used to require an ACTIVE `PAPIC_GUEST` pack, so a guest at an event on
      // the free pool — every event, since the grant is armed at creation — was
      // never offered enrollment even though their photos were being taken.
      //
      // ⚠ TWO CORRECTIONS TO THE PRIOR NOTE HERE, both verified in code rather than
      // taken from the register:
      //   • Auto face-matching is NOT dormant. `lib/face-match.ts` is a working
      //     matcher, and it needs no hosted model because the DESCRIPTORS ARE
      //     EXTRACTED CLIENT-SIDE and posted with the capture
      //     (api/papic/guest-capture/route.ts:244,540). So an enrollment does buy
      //     the guest something today.
      //   • The `face_enrollment` data-privacy control is ACTIVE in prod (approved
      //     2026-07-16), i.e. the DPO already signed the capability off.
      //
      // So the honest gate is the capability's OWN control — the very one
      // `face-match.ts:52` checks before it will match or persist a descriptor. Ask
      // for a selfie only where a selfie can actually be used, and if the DPO ever
      // revokes the control the prompt disappears on its own. That is
      // disclose-then-enable mechanised instead of hand-held.
      //
      // `faceMode` still decides the ASK's shape downstream (christening/debut are
      // forced mode_b), and RA 10173 consent is captured by the enroll UI itself.
      //
      // ⚖ AND IT DEPENDS ON THE GUEST'S OWN WISH (owner 2026-09-29: *"it should
      // only depend if they want to be tagged"*). `guests.face_tagging_wanted`:
      // a stored "No thanks" is never asked again; a guest who never answered is
      // asked the one question first (DayOfFaceEnroll), never shown the selfie
      // unasked. The couple's decline (`resolveFaceTagging().askable`) puts the
      // question to nobody. Read on its own, not in the guest select above: that
      // select THROWS on failure, and a failed wish read must degrade to silence,
      // not to an error page.
      const [faceTagging, { data: wishRow, error: wishError }] = await Promise.all([
        faceTaggingAhead,
        faceWishAhead,
      ]);
      if (wishError) console.error('[supabase-error] app/[slug]/_lib/loaders.ts · from:guests.select(face_tagging_wanted)', wishError);
      const faceTaggingWish: FaceTaggingWish = wishError
        ? null
        : ((wishRow as { face_tagging_wanted?: boolean | null } | null)?.face_tagging_wanted ?? null);
      let needsFaceEnroll = false;
      // How many live selfies this guest holds (Me's row says "two selfies"), and the event-day update prompt.
      let faceSelfieCount = 0;
      let selfieUpdatePrompt = false;
      // 📸 IS THE FACE SCREEN OPEN RIGHT NOW (owner 2026-09-30 — the selfie is
      // taken ON THE DAY): askable, and the guest capture window open — the same
      // resolver the guest camera and the upload route close on. Me's "Face
      // tagging" row offers the selfie only then. A failed read keeps it shut.
      let faceStepOpen = false;
      // The event's first day, from the same gate row (the "Update your selfie" prompt shows on that day only).
      let gateEventDate: string | null = null;
      if (faceTagging.askable) {
        const { data: gateRow, error: gateErr } = await eventRowOnce(admin, event.event_id, GUEST_CAPTURE_GATE_COLUMNS, () =>
          admin
            .from('events')
            .select(GUEST_CAPTURE_GATE_COLUMNS)
            .eq('event_id', event.event_id)
            .maybeSingle(),
        );
        if (gateErr) console.error('[supabase-error] app/[slug]/_lib/loaders.ts · from:events.select(capture gate)', gateErr);
        const g = gateRow as { event_date?: string | null; event_date_precision?: string | null; event_end_date?: string | null; papic_guest_capture_early?: boolean | null; papic_window_start?: string | null; papic_window_end?: string | null; date_mode?: string | null; date_months?: string[] | null } | null;
        gateEventDate = gateErr ? null : knownEventDay(g?.event_date, g?.event_date_precision);
        faceStepOpen =
          !gateErr &&
          Boolean(g) &&
          guestCaptureGate({
            earlyAllowed: g?.papic_guest_capture_early,
            eventDate: g?.event_date,
            eventDatePrecision: g?.event_date_precision,
            eventEndDate: g?.event_end_date,
            dateMode: g?.date_mode,
            dateMonths: g?.date_months,
            windowStart: g?.papic_window_start,
            windowEnd: g?.papic_window_end,
          }).state === 'open';
      }
      if (await faceEnrollmentOnAhead) {
        if (guest.rsvp_status !== 'declined') {
          // Every LIVE reference, by slot: a guest may hold one early and one event-day selfie (owner 13 Dec 2026).
          const { data: liveRows, error: enrollError } = await admin
            .from('guest_face_enrollments')
            .select('slot')
            .eq('event_id', event.event_id)
            .eq('guest_id', guest.guest_id)
            .is('revoked_at', null);
          const liveSlots = enrollError
            ? null
            : ((liveRows ?? []) as Array<{ slot?: string | null }>).map((r): FaceReferenceSlot =>
                r.slot === 'event_day' ? 'event_day' : 'early',
              );
          const liveEnrollment = Boolean(liveSlots && liveSlots.length > 0);
          if (enrollError) console.error('[supabase-error] app/[slug]/_lib/loaders.ts · from:guest_face_enrollments.select', enrollError);
          // A FAILED READ MUST NOT ASK FOR A FACE SCAN AGAIN.
          //
          // The error was discarded, so a failed read produced `null` — the same
          // value as "never enrolled" — and the page asked a guest who had
          // already given their face scan to give it a second time. Of the two
          // ways to be wrong about biometric consent, re-asking is the worse
          // one: it is a fresh collection prompt aimed at someone who already
          // decided, and it reads as though their answer was lost.
          //
          // So this fails toward SILENCE rather than toward asking. A guest who
          // genuinely has not enrolled and misses the prompt on one render sees
          // it on the next; nobody is asked twice for something they gave once.
          needsFaceEnroll = enrollError
            ? false
            : dayOfFaceCatchShows({
                // A failed wish read is silence too — never a re-ask of a "No".
                askable: faceTagging.askable && !wishError,
                // A seat that reuses its account's face here (owner 2026-09-30,
                // "No selfie needed on the day") has nothing to be asked for.
                enrolled: Boolean(liveEnrollment) || (await guestReusesAccountFace(admin, event.event_id, guest.guest_id)),
                wish: faceTaggingWish,
              });
          faceSelfieCount = liveSlots?.length ?? 0;
          // 📸 "LOOKING DIFFERENT TODAY?" (owner 13 Dec 2026, lib/face-selfie-update.ts) — asked once, on the first
          // event day, of a guest with an early selfie and none from today. The answer is read ONLY on that day, for
          // that guest, so every other render pays nothing. 🔒 A failed read is silence, never a re-ask.
          const promptInput = {
            askable: faceTagging.askable && !wishError,
            faceStepOpen,
            eventDate: gateEventDate,
            liveSlots,
            wish: faceTaggingWish,
          };
          if (selfieUpdatePromptShows({ ...promptInput, answered: false })) {
            const { data: answerRow, error: answerErr } = await admin
              .from('guests')
              .select('face_selfie_update_answered_at')
              .eq('event_id', event.event_id)
              .eq('guest_id', guest.guest_id)
              .maybeSingle();
            if (answerErr) console.error('[supabase-error] app/[slug]/_lib/loaders.ts · from:guests.select(face_selfie_update_answered_at)', answerErr);
            selfieUpdatePrompt = selfieUpdatePromptShows({
              ...promptInput,
              answered:
                answerErr || !answerRow
                  ? null
                  : (answerRow as { face_selfie_update_answered_at?: string | null }).face_selfie_update_answered_at != null,
            });
          }
        }
      }
      return { faceTagging, faceTaggingWish, faceWishUnread: Boolean(wishError), needsFaceEnroll, faceStepOpen, faceSelfieCount, selfieUpdatePrompt };
    })());

    const papicAhead = startAhead((async () => {
      // Inline Papic guest camera (PAPIC_GUEST) — mount the SAME capture surface the
      // standalone /papic/guest route uses, but in-context on this guest's own
      // landing page so the camera auto-shows when the couple owns the paid pack (no
      // tap-out required). Gated on the active (admin-approved) entitlement +
      // guest-session identity. Resolve the same data the route does: the per-guest
      // 150-credit quota, the one-time UGC-terms flag, and the block short-circuit.
      // If the guest is blocked, mirror the route and DON'T mount the camera (the
      // floating CTA / route remains as the QR-scan fallback). Admin reads, all
      // gated so the anonymous public path never touches this.
      // ONE declaration of this shape, in ./types — see GuestPapicCamera.
      let papicGuest: GuestPapicCamera | null = null;
      if (papicGuestActive) {
        /* ✂ THE GATE, NOT THE CAMERA (#8907 review 1): since the day template the hub draws no camera — the Camera page
           (`/papic/guest`) is its one home and reads its quota, terms, mark, dress, share choice and face mode itself.
           Here only "is the camera open to THIS guest": Papic on, and the guest not blocked. */
        const { data: blockRow } = await admin
          .from('event_blocked_users')
          .select('id')
          .eq('event_id', event.event_id)
          .eq('blocked_guest_id', guest.guest_id)
          .maybeSingle();
        if (!blockRow) papicGuest = { open: true };
      }
      return papicGuest;
    })());

    const plusOneSeatsAhead = startAhead((async () => {
      /*
        ⚖ Owner 2026-09-21 ("2. yes"): one name box per extra seat on the reply.
        Each box needs its seat and the name already on it, so a guest who named
        three people sees three names, not one. Oldest seat first — the order they
        were given. A failed read degrades to the single-box reply (no seats
        listed), never to "your seats are empty".
      */
      let plusOneSeatRows: GuestRow['plus_one_seats'];
      if (plusOneSeats(guest) > 0) {
        const { data: seatRows, error: seatErr } = await admin
          .from('guests')
          // The shared guest-name columns, not a hand-picked few (lint:dup-rule).
          .select(`${ENTOURAGE_COLUMNS}, plus_one_name_confirmed_at, created_at, meal_preference, dietary_restrictions, rsvp_status`)
          .eq('event_id', event.event_id)
          .eq('plus_one_of_guest_id', guest.guest_id)
          .is('deleted_at', null)
          .order('created_at', { ascending: true })
          .order('guest_id', { ascending: true });
        if (seatErr) {
          logQueryError('loadGuestContext.seats', seatErr, { event_id: event.event_id }, 'graceful_degrade');
        } else {
          const linked = await linkedSeatIds(admin, event.event_id, (seatRows ?? []).map((r) => r.guest_id as string));
          plusOneSeatRows = wearProfileNames(seatRows ?? [], await linkedAhead).map((r) => {
            const placeholder = isPlaceholderSeat({
              guest_id: r.guest_id as string,
              first_name: (r.first_name as string | null) ?? null,
              confirmed_at: (r.plus_one_name_confirmed_at as string | null) ?? null,
            });
            return {
              guest_id: r.guest_id as string,
              name: placeholder ? null : `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim() || null,
              first: placeholder ? null : ((r.first_name as string | null) ?? null),
              last: placeholder ? null : ((r.last_name as string | null) ?? null),
              prefix: placeholder ? null : ((r.name_prefix as string | null) ?? null),
              middle: placeholder ? null : ((r.middle_name as string | null) ?? null),
              suffix: placeholder ? null : ((r.name_suffix as string | null) ?? null),
              meal: (r.meal_preference as string | null) ?? null,
              dietary: (r.dietary_restrictions as string | null) ?? null,
              linked: linked.has(r.guest_id as string),
              // The seat's own reply — the +1 step's "They're coming" reopens ticked only on `attending` (2026-10-25).
              rsvp_status: (r.rsvp_status as string | null) ?? null,
            };
          });
        }
      }
      return plusOneSeatRows;
    })());

    const { earlyOwnShots, guestOwnShots, poolGalleryOpen } = await shotsAhead;
    const { faceTagging, faceTaggingWish, faceWishUnread, needsFaceEnroll, faceStepOpen, faceSelfieCount, selfieUpdatePrompt } = await faceAhead;
    const papicGuest = await papicAhead;
    const { guestTableLabel, guestSeatUnreadable, seatMap } = await seatAhead;

    // Day-of arrival — has THIS guest scanned in at the door yet? A row in
    // guest_checkins (written by the coordinator/kiosk check-in desk) is the
    // signal. We only bother during the live/post window: before the wedding day
    // there is nothing to arrive at, and the read would just be noise. When the
    // guest has checked in, their seat surface (the GuestHubCard seat tile + the
    // inline YourSeatBlock) blooms into a warm personal greeting instead of the
    // neutral "here's your table" copy — closing the check-in → day-of-experience
    // gap (until now check-in only fed the planner's "arrived" counter).
    //
    // Graceful-degrade: the table may not exist (42P01) or lack a column (42703)
    // on installs that pre-date the check-in desk migration — fall back to the
    // normal pre-arrival seat pass rather than failing the page.
    let guestArrived = false;
    if (dayOfPhase === 'live' || dayOfPhase === 'post') {
      try {
        const { data: checkinRow, error: checkinErr } = await (checkinAhead ??
          readGuestCheckin(admin, event.event_id, guest.guest_id));
        if (checkinErr) {
          if (checkinErr.code !== '42P01' && checkinErr.code !== '42703') {
            // Unexpected error — degrade quietly (no bloom) but don't crash.
            guestArrived = false;
          }
        } else {
          guestArrived = Boolean(checkinRow?.checked_in_at);
        }
      } catch {
        guestArrived = false;
      }
    }

    // ── FIRST ARRIVAL vs RETURN ──────────────────────────────────────────
    // `scan_events` is written by every door that mints a guest session and was
    // read by nothing. The EARLIEST row is the whole signal: it does not move
    // when a guest re-scans the card in their hand, and it survives the redeem
    // route's observed DOUBLE-FIRE — prod holds two rows 1.3 seconds apart for
    // ONE arrival — so a count would lie where a minimum does not.
    //
    // ⛔ DO NOT ADD A SECOND CONJUNCT. `rsvp_responded_at` is stamped by three
    // HOST dashboard paths with no guest session in sight (in prod most guests
    // carry it and have never scanned anything, because the couple typed their
    // answers in), and `arrived` is written only by the door crew. Either one
    // would demote a genuine first arrival to "Hi again" — the exact bug.
    // A scan OLDER than the window already IS the proof of a previous visit.
    //
    // ⏱ TWO CLOCKS: `scanned_at` defaults to the database's now(), this runs on
    // the app runtime. The window absorbs ordinary skew, and a database clock
    // running ahead yields a negative difference that stays inside it — i.e. it
    // fails toward "Hello". `scanned_at` is a true instant, so parsing it
    // directly is correct here; the venue-wall-clock helper is for schedule
    // blocks and would INTRODUCE the error it exists to prevent.
    //
    // ↩ FAILS TOWARD TODAY'S COPY: a door that mints a session without writing
    // a scan leaves no evidence, and no evidence means "Hi again".
    //
    // 🔒 AND ONE GUEST NOW CHOOSES THAT ON PURPOSE. A guest who sets
    // `scan_tracking_opt_out` gets no `scan_events` row from any door
    // (lib/scan-trail.ts), so this read finds nothing and they are greeted with
    // "Hi again" every time — including their first. That is the price of the
    // switch, it is stated to the guest in the control itself
    // (_components/scan-trail-notice.tsx), and it is the correct direction: we
    // cannot know it is their first visit without the record they declined.
    const ARRIVAL_WINDOW_MS = 5 * 60 * 1000;
    let guestFirstVisit = false;
    try {
      const { data: firstScan, error: firstScanErr } = await firstScanAhead;
      if (firstScanErr) console.error('[supabase-error] app/[slug]/_lib/loaders.ts · from:scan_events.select', firstScanErr);
      // 🔑 A REJECTED QUERY IS NOT A THROWN ERROR — check the error, or a lost
      // grant reads as "no scan ever" and greets every returning guest as new.
      if (!firstScanErr && firstScan?.scanned_at) {
        const firstAt = Date.parse(firstScan.scanned_at as string);
        guestFirstVisit = Number.isFinite(firstAt) && Date.now() - firstAt < ARRIVAL_WINDOW_MS;
      }
    } catch {
      guestFirstVisit = false;
    }

    const guestHubData: GuestHubData = {
      firstName: guest.first_name,
      displayName:
        (guest.display_name ?? '').trim() ||
        `${guest.first_name} ${guest.last_name}`.trim(),
      rsvpStatus: guest.rsvp_status,
      tableLabel: guestTableLabel,
      seatUnreadable: guestSeatUnreadable,
      seatsOpen: seatPassActive,
      mealPreference: guest.meal_preference,
      dietaryRestrictions: guest.dietary_restrictions,
      // "Coming up" follows the host-set run-of-show pointer when the trigger
      // flag is on (owner directive 2026-07-23); wall-clock inference otherwise.
      // 🔒 No place here: this object is read before the reply is weighed, and nothing draws the next moment's place.
      nextScheduleBlock: pickNextScheduleBlock(withheldPlaces(await scheduleBlocksAhead), {
        preferRunState: isGuestNowTriggerEnabled(),
      }),
      slug,
      isLimitedPlusOne:
        guest.plus_one_of_guest_id !== null && guest.plus_one_mode === 'limited',
      arrived: guestArrived,
      firstVisit: guestFirstVisit,
    };


    // Invite/Join v2 — "vendors who made this day": the couple's booked marketplace
    // vendors, savable to a guest's own account for their future planning. Read
    // server-side (a guest can't read event_vendors under RLS).
    const eventVendorCredits = await vendorCreditsAhead;

    // Effective face-tag mode for the RSVP selfie + day-of enroll surfaces on this
    // page (One-Pool spec §3.4). Resolved server-side via the same helper the
    // capture gates use — christening/debut forced to mode_b, fail-closed to
    // mode_b on a pre-migration DB. Threaded into SelfieCapture so a mode_b guest
    // never has a descriptor computed; the enroll actions null any vector anyway.
    // Same one read as the day-of gate above (`resolveFaceTagging`), so the RSVP
    // card and the catch can never disagree about the couple's decline.
    const rsvpFaceMode = faceTagging.mode;

    const plusOneSeatRows = await plusOneSeatsAhead;

    return {
      kind: 'ready',
      guest: {
        ...guest,
        ...(plusOneSeatRows ? { plus_one_seats: plusOneSeatRows } : {}),
        face_tagging_wanted: faceTaggingWish,
        ...(faceWishUnread ? { face_tagging_unread: true } : null),
        stand_in: await standInAhead,
      },
      qrSvg,
      invitationUrl,
      papicGuestActive,
      guestRollCameraReady,
      seatPassActive,
      guestLiveGallery,
      guestOwnShots,
      poolGalleryOpen,
      earlyOwnShots,
      needsFaceEnroll,
      papicGuest,
      guestHubData,
      seatMap,
      rsvpFaceMode,
      faceTaggingAskable: faceTagging.askable,
      faceStepOpen,
      faceSelfieCount,
      selfieUpdatePrompt,
      eventVendorCredits,
    };
  },
);

/**
 * THE ENTOURAGE, FOR THE INVITATION.
 *
 * Reads only the rows that hold a published entourage role — the allow-list in
 * `lib/entourage.ts`, passed to PostgREST as an `in` filter so a plain guest's
 * name never leaves the database on this path at all. Four columns, no contact
 * details, no RSVP state, no seat.
 *
 * ⚠ A FAILED READ DRAWS NOTHING, AND THAT IS THE HONEST ANSWER HERE — not the
 * blank-page trap `loadWidgets` throws over. A missing entourage section says
 * nothing untrue to a guest; an error plate on somebody's wedding invitation
 * does, and there is no version of "we could not read your entourage" that
 * helps the person reading it. The failure is logged and the rest of the
 * invitation renders exactly as it did.
 *
 * 🔑 THE ROLES COME FROM THE GUEST LIST AND NOWHERE ELSE. `event_sponsors` —
 * the table behind /dashboard/<eventId>/sponsors — held ZERO rows in production
 * when this shipped; see the docblock on `lib/entourage.ts` before adding it as
 * a second source.
 */
/**
 * The couple's Wedding March SECTION order (`events.entourage_section_order`).
 *
 * ⚖ Owner 2026-09-21: the couple arranges the sections themselves.
 *
 * 🔑 ITS OWN QUERY, AND A FAILURE IS "BUILT-IN ORDER", NOT A BROKEN PAGE. This
 * is an arrangement, not content: if it cannot be read the entourage still
 * prints, everybody in it, in the default order. Folding it into the event's
 * main select would let one unreadable preference 404 the whole invitation.
 */
export const loadEntourageSectionOrder = cache(
  async (admin: AdminClient, eventId: string): Promise<string[] | null> => {
    // From the row the render already holds (`lib/event-row-once.ts`); else this read, as before.
    /* ⚡ `cache()` keys on the `admin` OBJECT and every caller builds its own, so it never hit — the Maker sent this
       read three times (speed pass 2026-11-14). `askedOnce` keys on who is asking, so the fallback is one read per
       render; the held row (`eventRowOnce`) still answers first, and a failure still reaches every caller. */
    const { data, error } = await eventRowOnce(admin, eventId, 'entourage_section_order', () =>
      askedOnce(admin, 'events.entourage_section_order', [eventId], () =>
        Promise.resolve(
          admin
            .from('events')
            .select('entourage_section_order')
            .eq('event_id', eventId)
            .maybeSingle(),
        ),
      ),
    );
    if (error) {
      logQueryError('loadEntourageSectionOrder', error, { event_id: eventId }, 'graceful_degrade');
      return null;
    }
    return ((data as { entourage_section_order: string[] | null } | null)?.entourage_section_order) ?? null;
  },
);

/**
 * The couple's own words for roles (`events.role_names`, owner 2026-09-30 —
 * Bridesmaid → "Bride's Crew"). Same posture as the section order above: its
 * own query, and an unreadable value prints the USUAL words, never a broken
 * page. Cached per request, so the entourage, the dress code and the "You are"
 * line all read it once.
 */
export const loadEventRoleNames = cache(
  async (admin: AdminClient, eventId: string): Promise<RoleNames> =>
    // 🏷 On the host's canvas, with the section headings drafted in the Wedding March's Edit laid on (`lib/drafted-role-names.ts`).
    withHeldDraftedRoleNames(eventId, await loadRoleNames(admin, eventId, 'loadEventRoleNames')),
);

/**
 * The event's Name style (`events.print_details.name_style`, owner 2026-09-30
 * — Full · Middle initial · Surname first). Same posture as the role words: its
 * own query, cached per request, and an unreadable value prints Full — the
 * names as they printed before the style existed — never a broken page.
 */
export const loadEventNameStyle = cache(
  async (admin: AdminClient, eventId: string): Promise<NameStyle> =>
    loadNameStyle(admin, eventId, 'loadEventNameStyle'),
);

/**
 * 👪 The parents' names typed for a christening (`lib/parent-names.ts`). Null = none, a type that has none to type (an event that
 * changed its type keeps the names and draws nothing), or a read that failed. ⛔ Only for the event's own people: the caller
 * asks who is looking first, and a passer-by's request never reads them. `drafted` — the host's canvas only.
 */
export const loadParentNames = cache(async (admin: AdminClient, eventId: string, drafted?: unknown): Promise<ParentNames | null> => {
  const [roles, row] = await Promise.all([
    resolveRoleSetForEvent(eventId),
    eventRowOnce(admin, eventId, 'print_details', () => admin.from('events').select('print_details').eq('event_id', eventId).maybeSingle()),
  ]);
  if (row.error) {
    logQueryError('loadParentNames', row.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  return parentNamesOffered(roles) ? parentNamesOf(drafted ?? (row.data as { print_details?: unknown } | null)?.print_details) : null;
});

/**
 * 🍽 THE MENU, FOR A GUEST ON THE DAY (the day template, owner-approved 8 Dec 2026 — PR #8894 PLAN §5.2). The couple
 * writes it once for print (`PrintMenuEditor` → `events.print_details.menu`); this is its guest reader, through the
 * print pieces' own parser (`parseMenu`), so the menu a guest reads is the menu that prints. No new data, no new
 * writer. Served from the event row the render already holds (`eventRowOnce`), so it is not another round trip.
 *
 * Honest: a read that failed is `'failed'` — Details then says "Couldn't load the menu." — and never an empty menu.
 */
export const loadGuestMenu = cache(async (admin: AdminClient, eventId: string): Promise<MenuMoment[] | 'failed'> => {
  const { data, error } = await eventRowOnce(admin, eventId, 'print_details', () =>
    admin.from('events').select('print_details').eq('event_id', eventId).maybeSingle(),
  );
  if (error) {
    logQueryError('loadGuestMenu', error, { event_id: eventId }, 'graceful_degrade');
    return 'failed';
  }
  const details = (data as { print_details?: unknown } | null)?.print_details;
  const raw = details && typeof details === 'object' && !Array.isArray(details) ? (details as { menu?: unknown }).menu : undefined;
  return parseMenu(raw);
});

export const loadEntourage = cache(
  /* `nameStyle` — the host's DRAFTED style, for the Maker's canvas only (owner
     2026-10-01); absent = the style the event has live. */
  async (
    admin: AdminClient,
    eventId: string,
    nameStyle?: NameStyle,
    /* 🚶 The host's DRAFTED march moves — the Maker's canvas only (owner
       2026-10-07, "SIX BUILD QUESTIONS SETTLED" (3)); absent = the live march. */
    marchSteps?: readonly MarchStep[],
  ): Promise<EntourageGroup[]> => {
    const roles = ENTOURAGE_ROLES;
    /* 🚶 Who is in the march's "Not walking" tray (owner 2026-10-06): they still
       PRINT under their role — only the walking order ("You walk Nth",
       `marchPlaceOf`) leaves them out. Unread → nobody marked (they print either way). */
    // Started NOW (a query builder only runs when awaited), beside the guests read — never a serial round-trip.
    const trayRead = Promise.resolve(admin.from('march_not_walking').select('guest_id').eq('event_id', eventId));
    /* ⏩ SIDE BY SIDE (2026-10-12). The section order, the role names and the
       name style are three more facts of the same event that the printed
       entourage needs — each was asked only after the one before it answered,
       behind the guest read. They leave WITH it now and are awaited where they
       were. (On the host's canvas with a drafted march the last two are asked
       only if that draft cannot be printed — left exactly as it was.) */
    const sectionOrderAhead = startAhead(loadEntourageSectionOrder(admin, eventId));
    const linkedAhead = startAhead(linkedNamesOnce(admin, eventId)); // 🪪 beside the guest read, not behind it
    const printsLiveMarch = !marchSteps?.length;
    const roleNamesAhead = printsLiveMarch ? startAhead(loadEventRoleNames(admin, eventId)) : null;
    const nameStyleAhead = printsLiveMarch && !nameStyle ? startAhead(loadEventNameStyle(admin, eventId)) : null;
    const { data, error } = await readWhole(() => admin
      .from('guests')
      /*
        🔑 THE FIVE NAME PARTS, NOT TWO. `name_prefix` / `middle_name` /
        `name_suffix` shipped on 2026-09-10 and nothing displayed them — a
        column the query never names cannot be printed, and the section looked
        correct while dropping "Atty." from a ninong's name.
      */
      // + who is a real COUPLE (owner 2026-09-30): walking together alone prints both full names.
      // (the couple fields carry `represented_by_guest_id` — "… (represented by …)", owner 2026-10-27)
      .select(`${ENTOURAGE_COLUMNS}, ${ENTOURAGE_COUPLE_FIELDS}, ${ENTOURAGE_PARENT_FIELDS}`, { count: 'exact' })
      .eq('event_id', eventId)
      /*
        🔴 A GUEST THE COUPLE REMOVED IS NOT ON THE INVITATION.

        This line was missing when the entourage shipped, and it put two
        REMOVED people back on a real wedding's public page — a best man and a
        principal sponsor the couple had deleted hours earlier. The owner spotted
        it himself ("i can only see 1 indalecio and 1 indalecia"), and the reason
        it read as a pair of duplicate rows rather than as deleted ones is that
        `guests` deletes SOFTLY: the row stays, with `deleted_at` set.

        ⚠ Every other guest read in this repo already filters it — including one
        forty lines up in THIS FILE, and four in lib/guests.ts. This read was the
        only one that did not, so "the convention" was never the problem; missing
        it once was. `a-removed-guest-leaves-the-invitation.test.ts` now fails if
        it goes again.
      */
      .is('deleted_at', null)
      /*
        🔑 BOTH COLUMNS, OR THE SECOND ROLE IS INVISIBLE. `extra_roles` is how a
        guest holds a role BESIDE their main one — and a ring bearer whose main
        role is still the default `guest` lives ONLY there. Filtering on `role`
        alone dropped exactly the people the couple went out of their way to
        mark, and the page would have looked correct while doing it.
      */
      .or(`role.in.(${roles.join(',')}),extra_roles.ov.{${roles.join(',')}}`)
      // The printed order is `comparePrinted`'s. This one only holds the pages apart, by a column the stamp watches — so the read stays remembered.
      .order('guest_id'));
    if (error) {
      logQueryError('loadEntourage', error, { event_id: eventId }, 'graceful_degrade');
      return [];
    }
    // 🪪 Linked rows print their person's profile name (owner 2026-12-03), on every look and the march below.
    const printed = wearProfileNames((data ?? []) as EntourageGuestRow[], await linkedAhead);
    const tray = await trayRead;
    if (tray.error) logQueryError('loadEntourage tray', tray.error, { event_id: eventId }, 'graceful_degrade');
    const out = new Set(((tray.data ?? []) as Array<{ guest_id: string }>).map((r) => r.guest_id));
    /* 🚶 The Maker canvas only: the march as the march editor draws it (live +
       the host's drafted steps, `replayMarch`), written back onto the printed
       rows (`printedRowsAsDrafted`) and printed by the same builder. */
    if (marchSteps?.length) {
      const savedOrder = await sectionOrderAhead;
      const marked = printed.map((r) => (r.guest_id && out.has(r.guest_id) ? { ...r, not_walking: true } : r));
      const drafted = await draftedMarchPrint(admin, eventId, marked, savedOrder, marchSteps, nameStyle);
      if (drafted) return drafted;
    }
    const proxies = await entourageProxyNames(
      admin,
      eventId,
      (data ?? []) as { guest_id?: string | null; represented_by_guest_id?: string | null }[],
      nameStyle ?? (await (nameStyleAhead ?? loadEventNameStyle(admin, eventId))),
    );
    return entourageWithProxies(
      buildEntourage(
        printed.map((r) => (r.guest_id && out.has(r.guest_id) ? { ...r, not_walking: true } : r)),
        await sectionOrderAhead,
        await (roleNamesAhead ?? loadEventRoleNames(admin, eventId)),
        nameStyle ?? (await (nameStyleAhead ?? loadEventNameStyle(admin, eventId))),
      ),
      proxies,
    );
  },
);

/**
 * 🚶 THE MAKER'S WEDDING MARCH (owner 2026-10-06) — never a public read.
 *
 * `walking`: everyone who walks, the couple and their sides too (`MARCH_ROLES`,
 * built with `{ march: true }`), each with `guests.side` for their walk side.
 * `out`: the "Not walking" tray (`march_not_walking`) built the same way —
 * people with a role who do not walk; null when the tray could not be read
 * (never "nobody": an unread tray must not look like an empty one).
 *
 * 🔑 What PRINTS is `loadEntourage` above, unchanged: a person in the tray still
 * prints under their role — only the walking order leaves them out.
 */
export const loadMarch = cache(
  async (
    admin: AdminClient,
    eventId: string,
  ): Promise<{ walking: EntourageGroup[]; out: EntourageGroup[] | null; unread?: true }> => {
    const roles = MARCH_ROLES;
    const [guestRes, trayRes, ownRes, linked] = await Promise.all([
      readWhole(() => admin
        .from('guests')
        // + the parent fields (gender, attire): a parent told by them reads "Mother of the Groom" on the march too, as on every print.
        // + 🏷 the walk row's own group (`MARCH_GUEST_FIELDS`) — the march only; a print never asks it.
        .select(`${MARCH_GUEST_FIELDS}, side, ${ENTOURAGE_PARENT_FIELDS}`, { count: 'exact' })
        .eq('event_id', eventId)
        .is('deleted_at', null)
        .or(`role.in.(${roles.join(',')}),extra_roles.ov.{${roles.join(',')}}`)
        .order('guest_id')),
      admin.from('march_not_walking').select('guest_id').eq('event_id', eventId),
      /* 🏷 The couple's own march groups (owner 2026-10-29). Unread is never "none": a march drawn without them would put
         their walkers back in their role sections — a different march — so it is said like an unread march. */
      admin.from('march_groups').select('group_key, label').eq('event_id', eventId),
      linkedNamesOnce(admin, eventId), // 🪪 beside the guest read
    ]);
    if (ownRes.error) {
      logQueryError('loadMarch own groups', ownRes.error, { event_id: eventId }, 'graceful_degrade');
      return { walking: [], out: null, unread: true };
    }
    if (guestRes.error) {
      logQueryError('loadMarch', guestRes.error, { event_id: eventId }, 'graceful_degrade');
      // `unread`: the march itself was not read — said in the Maker, never drawn as "Nobody walks yet" (2026-10-23).
      return { walking: [], out: null, unread: true };
    }
    if (trayRes.error) logQueryError('loadMarch tray', trayRes.error, { event_id: eventId }, 'graceful_degrade');
    const outIds = trayRes.error ? null : new Set(((trayRes.data ?? []) as Array<{ guest_id: string }>).map((r) => r.guest_id));
    const rows = wearProfileNames((guestRes.data ?? []) as EntourageGuestRow[], linked);
    const [order, names, style] = await Promise.all([
      loadEntourageSectionOrder(admin, eventId),
      loadEventRoleNames(admin, eventId),
      loadEventNameStyle(admin, eventId),
    ]);
    const own = ((ownRes.data ?? []) as Array<{ group_key: string; label: string }>).map((g) => ({ key: g.group_key, label: g.label }));
    const build = (these: EntourageGuestRow[]) => buildEntourage(these, order, names, style, { march: true, own });
    if (!outIds) return { walking: build(rows), out: null };
    return {
      walking: build(rows.filter((r) => !r.guest_id || !outIds.has(r.guest_id))),
      out: build(rows.filter((r) => r.guest_id && outIds.has(r.guest_id))),
    };
  },
);

/** 🚶 The entourage printed with the host's drafted march moves laid on (the Maker's canvas only). */
async function draftedMarchPrint(
  admin: AdminClient,
  eventId: string,
  rows: EntourageGuestRow[],
  savedOrder: string[] | null,
  steps: readonly MarchStep[],
  nameStyle?: NameStyle,
): Promise<EntourageGroup[] | null> {
  const march = await loadMarch(admin, eventId);
  // An unread tray is never drawn as "nobody out" — the canvas keeps the live march.
  if (march.out === null) return null;
  const live = {
    sections: marchSections(march.walking),
    printed: printedSectionOrder([...march.walking, ...march.out], savedOrder),
    out: marchTray(march.out),
  };
  const drafted = printedRowsAsDrafted(rows, replayMarch(live, steps));
  // `sectionOrder` is the couple's saved order (`savedOrder`) with the drafted section moves laid on.
  return buildEntourage(
    drafted.rows,
    drafted.sectionOrder,
    await loadEventRoleNames(admin, eventId),
    nameStyle ?? (await loadEventNameStyle(admin, eventId)),
  );
}
