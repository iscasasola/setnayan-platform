import type { SetnayanMark } from '@/lib/setnayan-mark-by-plan';
import type { InvitationChapter } from '@/lib/invitation-chapters';
import type { HubPartId } from '@/lib/hub-parts';
// Shared row/data types for the public event-website route (`app/[slug]`).
// Extracted verbatim from `app/[slug]/page.tsx` (OPEN-BROWSE PR1 — zero-
// behavior extraction) so the `_components/` split can share them without
// circular imports. OPEN-BROWSE PR2 adds the `_lib/loaders.ts` return types
// (EventMedia · LiveLayerData · GuestContext) — all type-only imports, so the
// module stays value-free for the client components that import from it.
import type { EventVisibility } from '@/lib/event-visibility';
import type { GuestRole } from '@/lib/guests';
import type { RoamManifest } from '@/lib/live-studio-roam';
import type { GuestPickCamera } from '@/lib/live-studio-guest-pick';
import type { WallTile } from '@/lib/live-wall-logic';
import type { MonogramConfig } from '@/lib/monogram';
import type { MonogramMotionKey } from '@/lib/monogram-motion';
import type { StudioAnim } from '@/app/_components/studio-reveal-player';
import type { ScheduleBlockRow } from '@/lib/schedule';
import type { EventVenue } from '@/lib/event-venues';
import type { RsvpBackdropConfig } from '@/lib/spatial-backdrop';
import type { GuestLiveGallery, GuestOwnShots } from '@/lib/guest-live-gallery';
import type { EventVendorCredit } from '@/lib/event-vendor-credits';
import type { PapicStyle } from '@/lib/papic-photo-styles';
import type { PapicFaceMode } from '@/lib/papic-face-mode';
import type { GuestHubData } from '../_components/guest-hub-card';
import type { PapicMark } from '@/lib/papic-photo-mark';

/** Panood Watch-Live data for the day-of page (shown whenever a watch URL is
 *  staged — single-cam Panood live is free for every host).
 *
 *  DUAL-STREAM (2026-07-26): a couple may also be live on Facebook. `embedUrl` /
 *  `watchUrl` are NULLABLE because Facebook can be the only destination they
 *  published — in that case there is no player, just the link. `facebookUrl` is
 *  a LINK-OUT ONLY: facebook.com is deliberately absent from next.config.ts
 *  frame-src, so it is never an iframe src. Both values come out of
 *  lib/watch-live-links.ts, which re-validates them on every render. */
export type WatchLiveData = {
  embedUrl: string | null;
  watchUrl: string | null;
  roam?: RoamManifest;
  facebookUrl?: string | null;
  /**
   * Wave 10 · side cameras a guest may switch to, served PEER-TO-PEER from the
   * operator's phone rather than broadcast to YouTube. Populated only when the flag
   * is on, the host enabled guest-pick, and `canPublishMultiCam` says the event is
   * entitled — so an un-entitled event's browser is never told these exist.
   * `eventId` rides along because the WebRTC signaling topic is keyed on it.
   */
  guestCameras?: GuestPickCamera[];
  eventId?: string;
};
/** Live Photo Wall data threaded into the day-of page (LIVE_WALL owners only). */
export type LiveWallData = {
  tiles: WallTile[];
  count: number;
  caption: { text: string; author: string } | null;
  /** The currently-armed Papic Challenge + answer count, or null when none is
   *  armed. `challengeMeasured: false` means the read was refused — unknown,
   *  never "none" (see WallChallengeRead in lib/live-wall.ts). */
  challenge: { missionId: string; prompt: string; answeredCount: number; expiresAt: string | null } | null;
  challengeMeasured: boolean;
};

export type EventRow = {
  event_id: string;
  public_id: string;
  display_name: string;
  event_date: string | null;
  /**
   * The LAST day, for a celebration that spans several (`events.event_end_date`).
   *
   * 🔴 IT WAS BEING READ BEFORE IT WAS BEING SELECTED. `page.tsx` has cast for
   * this field since the day-of lifecycle learned about ranges — and the event
   * shell's select never named the column, so the cast resolved `undefined`
   * every time and the multi-day arm of `getLifecyclePhase` has never once run.
   * Latent only because production holds no ranged celebration (measured
   * 2026-08-27: 5 events, 0 with an end date). Now selected, and typed here so
   * the next reader cannot cast their way past it.
   */
  event_end_date?: string | null;
  /**
   * How much of `event_date` the hosts have decided: 'year' · 'month' · 'day'
   * (`events.event_date_precision`, NOT NULL, default 'year'). For a year or a
   * month the date column holds a PLACEHOLDER day — never print it as a day
   * (`greetingWhen`, `lib/join-door-meta.ts`). Optional: a caller that never
   * read the column (a fixture) keeps the day, as before.
   */
  event_date_precision?: string | null;
  /** The organiser closed this celebration out (`events.cleared_at`). Day-of
   *  surfaces are over once it is set, whatever the calendar says. Selected for
   *  the same reason as the field above. */
  cleared_at?: string | null;
  venue_name: string | null;
  venue_address: string | null;
  venue_latitude: number | null;
  venue_longitude: number | null;
  /** True when the precise location is closed because the viewer has not
   *  replied yet (lib/venue-disclosure.ts). The NAME is still present. */
  venue_withheld?: boolean;
  /** 🏛💒 The event's venues — ceremony and reception (or one, when they are the
   *  same place) — from `lib/event-venues.ts`. Attached by page.tsx; withheld
   *  with the rest of the precise location (`withheldVenue`). Absent on a path
   *  that never loaded them, in which case the venue_* columns above answer. */
  venues?: EventVenue[];
  slug: string;
  // Event type (events.event_type). Drives event-type-adaptive guest copy —
  // weddings keep "wedding", other types read "event" — now that non-wedding
  // types can enable the website surface.
  event_type?: string | null;
  // Ceremony faith (events.ceremony_type, iteration 0043). Read on the public
  // site so faith-specific guest guidance can fill an empty section — e.g. the
  // INC dress-code empty state surfaces the Church's modest-attire expectation
  // even when the host hasn't authored a dress code yet.
  ceremony_type?: string | null;
  // Secondary/overlay ceremony (events.secondary_ceremony_type, iteration 0043).
  // Read on the public site so the Chinese (Tsinoy) overlay fires on the common
  // church-primary + Chinese-secondary case — the guest-facing tea-ceremony card
  // gates on isChineseWedding(event), which unions primary + secondary.
  secondary_ceremony_type?: string | null;
  // Couple's mood-board palette (events.role_palette JSONB, iteration 0010).
  // Read here to skin the public site's --color-* tokens via buildSitePaletteVars
  // in `loadGuestLook`, which `[slug]/layout.tsx` wears for every page. Shape is Partial<Record<PaletteKey, string[]>>; typed
  // unknown + sanitized at use so a thin/absent palette degrades to defaults.
  role_palette?: unknown;
  // Website Pro net-new manual site colours (events.site_bg_color /
  // site_button_color · #rrggbb hex · migration 20270930244819). Override the
  // Mood-Board-derived --color-cream / --color-mulberry tokens on the guest
  // site (`[slug]/layout.tsx` paints them on every page of the guest tree via
  // `proSiteVarsFor`). NULL = inert. ⚠ owner 2026-09-25 "drop the numbers" /
  // bg-colour fix: `site_bg_color` is FREE and applies for every event now,
  // and `site_button_color` joined it 2026-09-28 (the free-vs-Pro redraw).
  /** Pahina art direction (migration 20271003190000). 'candlelight' flips the
   *  guest site to the dark direction; absent/'daylight' = today's look. */
  site_art_direction?: 'daylight' | 'candlelight' | null;
  /** The theme the couple chose on their invite door (events.invite_theme,
   *  migration 20271219583821). The SITE wears it too since 2026-09-22 — read
   *  it through `resolveHubLook`, never raw: the Pro unlock and the
   *  weddings-only fence both gate it, and either can lapse after a save. */
  invite_theme?: string | null;
  site_bg_color?: string | null;
  site_button_color?: string | null;
  // Couple's love story (events.love_story JSONB, written at onboarding; also
  // feeds Pakanta). Rendered on the pre-event paths (Save the Date teaser ·
  // RSVP · Event) via <OurStory>; NOT on the post-event Editorial. Typed
  // unknown + tolerated at use (partial/absent → section hides).
  love_story?: unknown;
  // Chosen-lockup design columns — selected at the top of this route (line ~124)
  // and threaded into HeroMonogram so the public hero draws the couple's real
  // mark (bar/duo/script/infinity/framed), not just initials.
  monogram_style?: string | null;
  monogram_font_key?: string | null;
  monogram_frame_key?: string | null;
  // Accent colour for the lockup (events.monogram_color) — used by resolveMonogram
  // for the badge ring / initials and the STD film's onboarding-lockup fallback.
  monogram_color?: string | null;
  // Couple's explicit monogram-text override (events.monogram_text, already in
  // the SELECT) — the Save-the-Date film's monogram letters when set, else
  // derived from the display name. See lib/save-the-date-content.ts (P2).
  monogram_text?: string | null;
  // The couple's bespoke mark SVG (uploaded outranks AI/Cipher) — pressed into
  // the Save-the-Date reveal's wax seal (0024 §3). Sanitized at generation time.
  monogram_custom_svg?: string | null;
  monogram_uploaded_svg?: string | null;
  // The couple-minted wax-seal recipe (candle-stamp maker, 0024 §3) — deterministic
  // config rendered client-side by paintWaxSeal. Unknown + sanitized at use.
  wax_seal_config?: unknown;
  // The couple's chosen Save-the-Date opening reveal (events.std_reveal_template,
  // migration 20270113257561) — overrides the admin house default. (PR4 P4)
  std_reveal_template?: string | null;
  // Couple's reveal effect toggles {butterflies,petals} (events.std_reveal_effects).
  // NULL → app defaults (butterflies off, petals on).
  std_reveal_effects?: unknown;
  // Where the couple has the reveal play (events.reveal_stages, 2026-09-25) —
  // resolved by `resolveRevealStages`; NULL = the Save the Date only.
  reveal_stages?: unknown;
  // When the full invitation goes live (events.std_invitation_launch_date) —
  // drives the STD film's close beat + the second add-to-calendar VEVENT. (PR4 P3)
  std_invitation_launch_date?: string | null;
  // Visual theme for the film (lib/std-themes · 2026-06-18). NULL = 'moodboard'.
  std_theme?: string | null;
  // Step-1 background choice {kind, value} (events.std_background · 2026-06-19).
  std_background?: unknown;
  // Step-3 media choice {type, videoKey?, posterKey?, fit?} (events.std_media · 2026-06-19).
  std_media?: unknown;
  // The NSFW verdict for that media, BOUND to it (events.std_media_nsfw · SEC-6
  // 2026-07-26). Host-unwritable; a verdict that no longer matches std_media is
  // stale and the video does not play. See lib/std-media.ts.
  std_media_nsfw?: unknown;
  // Manual STD venue override (reception fallback when no finalized booking).
  std_film_venue_name?: string | null;
  std_film_venue_city?: string | null;
  // Manual STD ceremony venue (fallback when no finalized ceremony booking).
  std_film_ceremony_name?: string | null;
  /** The ceremony's typed street address (20271252997367) — closes with venue_address (`withheldVenue`). */
  ceremony_venue_address?: string | null;
  /** The ceremony's own map pin (20271263730696) — closes with it (`withheldVenue`). */
  ceremony_venue_latitude?: number | string | null;
  ceremony_venue_longitude?: number | string | null;
  // Manual STD film accent hex override (null = follow Mood Board → mulberry).
  std_film_accent_hex?: string | null;
  // TRUE only for the Maria & Jose public-tour sample event. Used to suppress the
  // Save-the-Date view beacon so tour traffic never inflates the sample's stats.
  is_sample?: boolean | null;
  // Open-browse PR5 (owner 2026-07-23): FALSE = livestream + Live Photo Wall are
  // guests-only; TRUE = couple opted the ANONYMOUS live-media render public.
  live_media_public?: boolean | null;
  // Open-browse PR7 master switch (council verdict 2026-07-22): FALSE (default)
  // = today's phase-gated site; TRUE = the open-browse site where lifecycle
  // phases are spotlights, not gates. Read by resolveSiteBodyPlan's openBrowse
  // input. Dormant in prod (DEFAULT FALSE); flipped by the couple board (PR9) /
  // new-event default (PR11).
  website_open_browse?: boolean | null;
  // The couple's phase pin (DAY-33 · owner 2026-07-02). `launch_mode='manual'`
  // plus a `manual_phase` holds the site on that face for every visitor;
  // resolved by `manualLaunchPhase` in lib/invitation-widgets.ts.
  launch_mode?: string | null;
  manual_phase?: string | null;
  // The guest-list edit deadline + its finalize stamp (Adaptive Pax Pricing,
  // owner decision ⑥ 2026-06-13). Together they answer "is the list closed?"
  // for the invitation half of the hub — see lib/guest-list-closed.ts. Absent
  // on both = a list that never closes on its own.
  guest_list_edit_deadline?: string | null;
  guest_count_locked_at?: string | null;
  // JSONB column populated by the host via /dashboard/[eventId]/website/photo-moments.
  // Shape: { intro_copy: string, moments: [{ time_label, title, note, mode }] }.
  // Unknown / empty shapes degrade gracefully in PhotoMomentsWidget — the
  // widget renders polite fallback copy when no moments are curated.
  photo_moments_config: unknown;
  // Host-curated dress code (CLAUDE.md 2026-05-22 PR #382). Stored as JSONB so a
  // brand-new event gets `{}` and the renderer's empty-state branch fires.
  // The Mood Board's dress code (studio/mood-board/dress-code-actions.ts) stamps this shape.
  dress_code_config?: {
    title?: string;
    description?: string;
    dos?: string[];
    donts?: string[];
    palette?: { name: string; hex: string }[];
    /** 👗 The outfit figure — shown unless `false` (owner 2026-09-30). */
    show_figure?: boolean;
  } | null;
  // Landing page visibility lever from PR #381 — ‹public, unlisted, private›.
  // Private renders <PrivateLanding> for non-guest visitors.
  landing_page_visibility?: EventVisibility | null;
  // r2://-tagged ref to the hero photo uploaded via
  // /dashboard/[eventId]/website/hero-photo (migration 20260605020000).
  // Null = render the monogram-only hero (legacy/default behavior).
  // Display URL resolved via displayUrlForStoredAsset() before render.
  landing_page_hero_image_url?: string | null;
  // Host-curated note to guests (Increment A.1). TEXT column shipped
  // 20260912000000; edited at /dashboard/[eventId]/website/special-message.
  // Blank → SpecialMessageWidget renders nothing (section hides).
  special_message?: string | null;
  // Which RSVP-form questions this couple still asks (events.rsvp_ask_config,
  // Event Hub Maker "what do you want to ask your guests?" — owner 2026-09-25).
  // Unknown + sanitised at use via lib/rsvp-ask.ts; an absent key means "still
  // asked", so an event that never opens the panel is unchanged.
  rsvp_ask_config?: unknown;
  // "Where to get tickets" — the organizer's own ticket page (events.ticket_url,
  // owner 2026-09-29). Drawn only while the event is Public, and only through
  // `publicTicketUrl` (lib/ticket-url.ts), which re-reads it through the parser.
  ticket_url?: string | null;
  // Host-curated gift / registry note (Increment A.3). TEXT column shipped
  // 20260918000000; edited at /dashboard/[eventId]/website/what-to-bring.
  // Blank → WhatToBringWidget renders nothing (section hides).
  what_to_bring?: string | null;
  // 🗂 The host's "Accept gifts?" (events.gifts_on, owner 2026-10-02 — changed
  // in the Maker's Your info). false = no E-Gifts part anywhere; null = on.
  gifts_on?: boolean | null;
  /** 🔘 The Logo switch (`logoSwitchedOff`, owner 2026-10-15): false ⇒ the cover draws no logo. */
  logo_wanted?: boolean | null;
  // Couple-curated photo gallery (Increment A.4). JSONB array of r2:// refs
  // shipped 20260919000000; edited at /dashboard/[eventId]/website/our-photos.
  // Refs resolved to presigned display URLs (ourPhotoUrls) before render;
  // empty → OurPhotosWidget renders nothing (section hides). Distinct from the
  // guest-tagged your_photos widget.
  our_photos?: string[] | null;
  // Looping hero video + background music chrome (Increment B). r2:// refs
  // shipped in the lifecycle foundation (20260912000000); edited at
  // /dashboard/[eventId]/website/site-chrome. The hero video, when present,
  // replaces the still hero photo; bg music plays only when enabled + a track
  // is set (resolved to presigned URLs before render).
  landing_page_hero_video_r2_key?: string | null;
  site_bg_music_enabled?: boolean | null;
  site_bg_music_r2_key?: string | null;
};

// ---------------------------------------------------------------------------
// Loader return types (OPEN-BROWSE PR2 — `_lib/loaders.ts`). Shapes mirror the
// values page.tsx's inline data block produced; the components' own prop types
// are untouched (these must stay assignable to them).
// ---------------------------------------------------------------------------

/** Auto-filled ceremony + reception venue names (finalized bookings ?? manual
 *  ?? event) + reception city, for the STD film's venue beats. */
export type StdVenues = {
  ceremony: string | null;
  reception: string | null;
  /** The Save-the-Date's OWN city/area field only (`stdFilmOwnCity`) — never
   *  the street address. This object is not gated; the film's mount adds the
   *  address back through `stdFilmPlaceLine` for a viewer allowed it. */
  receptionCity: string | null;
};

/** `loadMedia` — hero/photos/monogram/Save-the-Date media resolution, shared
 *  verbatim by every render branch (PrivateLanding included). */
export type EventMedia = {
  monogram: MonogramConfig;
  animatedMonogram: MonogramMotionKey | false;
  proWatermarkHidden: boolean;
  /** 🏷 The event plan's Setnayan mark (Build 6 Lane L): Free watermark · Event Plus quiet · Event Pro none. */
  setnayanMark: SetnayanMark;
  /** 💎 The Event Pro parts this event holds, as the viewer is shown it (every part when it holds everything). */
  hubParts: readonly HubPartId[];
  bespokeSvg: string | null;
  studioAnim: StudioAnim;
  heroPhotoUrl: string | null;
  heroVideoUrl: string | null;
  bgMusicUrl: string | null;
  stdVideoUrl: string | null;
  stdVideoPosterUrl: string | null;
  stdVenues: StdVenues;
  /** The Event Hub's venues — ceremony + reception, UN-withheld (page.tsx
   *  withholds them per viewer). `lib/event-venues.ts`. */
  eventVenues: EventVenue[];
  ourPhotoUrls: string[];
  ownsStdReveal: boolean;
};

/** `loadLiveLayer` — public schedule + RSVP-era backdrop config + live-window
 *  Watch-Live / Live Photo Wall + the anonymous event-day chrome inputs. */
export type LiveLayerData = {
  /**
   * LAU-33 · TRUE when the live-wall read was ATTEMPTED and failed. Distinct
   * from `liveWall === null`, which also means "not owned" and "mirror off" —
   * those three were one value, so a failure rendered as a setting.
   */
  liveWallUnreadable?: boolean;
  scheduleBlocks: ScheduleBlockRow[];
  /** ✉ The invitation's chapters (Step 5, `readInvitationChapters`); null = the read failed (the page draws as before). */
  invitationChapters: InvitationChapter[] | null;
  backdropConfig: RsvpBackdropConfig | null;
  liveWall: LiveWallData | null;
  watchLive: WatchLiveData | null;
  /** Has the couple staged a broadcast the page can ANNOUNCE before the day?
   *  `watchLive` is the player and exists only inside the live window; this is
   *  the single fact the "we'll be streaming" notice needs, and it is read in
   *  every phase the notice can be drawn in. FALSE during and after the day —
   *  the player, and then the recap, say it better. */
  broadcastPlanned: boolean;
  publicCandidCameraActive: boolean;
  /** The host's Papic switch, read on ANY day — the menu's camera slot follows
   *  the SWITCH, not the calendar (owner 2026-08-03). Distinct from
   *  `publicCandidCameraActive`, which stays live-window-only for the day-of bar. */
  hostCameraOpen: boolean;
  publicAlbumHref: string | null;
};

/** Inline Papic guest camera mount data (mirrors the /papic/guest route). */
/**
 * The inline guest camera's props, resolved by `loadGuestContext`.
 *
 * 🔑 THE ONLY DECLARATION OF THIS SHAPE. `loaders.ts` used to re-declare it
 * inline — two copies of one shape, which is the same disease as the bug that
 * brought this file's `capApplies` field into existence: one rule written twice
 * drifts, and the copy that drifts is the one nobody re-read.
 */
export type GuestPapicCamera = {
  /** 🏷 The small mark on this event's photo copies — the Setnayan mark, or the
   *  couple's monogram on a Pro event (lib/papic-photo-mark-of-event.ts). */
  photoMark: PapicMark;
  /** 📷 Pro dress for the inline camera — the SAME entitlement as /papic/guest (Logo & QR part or Full Pro). */
  dressPro: boolean;
  /** The server-stamped owner tag of THIS guest at THIS event — every queued
   *  shot carries it, so a shot can never record as another pass
   *  (lib/papic-upload/owner-tag.server.ts). Null when the seal is missing. */
  uploadOwner: string | null;
  /** 🔒 The guest's saved answer to "Can the hosts feature your shots?" — null = never asked (the camera asks first),
   *  'unread' = the read failed (shots stay private; the camera does not ask a question it cannot remember). */
  shareChoice: boolean | null | 'unread';
  initialRemaining: number;
  /** 🔌 A4-66: the spent count could not be read — the counter says so instead of the full allowance. */
  remainingUnread?: boolean;
  total: number;
  termsAccepted: boolean;
  /** Does the per-guest ceiling actually bind here? Mirrors BOTH disjuncts of
   *  `v_unlimited` in papic_record_guest_capture. */
  capApplies: boolean;
  /** True once the shared pot crosses its soft-stop line — "running low".
   *
   *  🔒 THE POT'S BALANCE IS NOT IN THIS SHAPE, DELIBERATELY (owner-locked,
   *  PRIV-1). `poolRemaining: number | null` used to sit here and reached the
   *  browser inside the RSC payload of a PUBLIC page. This camera's reader is a
   *  guest holding an invite link, never an event member, and the couple's
   *  remaining credits are the couple's money. `poolLow` is the warning — what
   *  the guest needs so they can wind down — and carries no figure.
   */
  poolLow: boolean;
  /** The pot is already empty at open — the camera says so before a shot is lost (owner 2026-10-13). */
  poolEmpty: boolean;
  /** Her number is a sponsor's bigger share — see `GuestQuota.sponsorShare`. */
  sponsorShare: boolean;
  eventStyle: PapicStyle;
  faceMode: PapicFaceMode;
};

/** "Your seat" inline wayfinding map (free 2D seat plan). */
export type GuestSeatMap = {
  targetTableId: string;
  /** The venue floor plan, as SVG markup, the guest's table marked YOU
   *  (`seatPlanPreviewSvg`) — drawn on the server, so no client code. */
  plan: string;
  /** 🧭 The guest's own seat picture — the map with the walk from the entrance, and the 3D room (owner, 5 Dec 2026:
   *  "Yes, use it"). `loadYourSeatPicture`, plus the room's address (`sceneUrl`, null when the 3D room is not open) and
   *  the avatar maker's. Null: the room could not be read — the block falls back to `plan`. */
  picture?: (import('@/lib/your-seat-picture.server').YourSeatPicture & { sceneUrl: string | null; avatarHref: string | null }) | null;
};

/**
 * `loadGuestContext` — THE ONLY loader that may select guest columns; requires
 * a verified guest session as a parameter. Discriminated so the orchestrator
 * keeps its exact control flow: `not_found` → PublicLanding
 * reason="invalid_invite" · `unconfirmed_tba` → the /welcome redirect ·
 * `ready` → the full guest render context.
 */
export type GuestContext =
  | { kind: 'not_found' }
  | { kind: 'unconfirmed_tba' }
  | {
      kind: 'ready';
      guest: GuestRow;
      qrSvg: string;
      invitationUrl: string;
      papicGuestActive: boolean;
      guestRollCameraReady: boolean;
      seatPassActive: boolean;
      guestLiveGallery: GuestLiveGallery | null;
      /** The shots THIS guest took — live/post window only; null = the read failed. */
      guestOwnShots: GuestOwnShots | null;
      /** 🖼 Before the day with "Let guests shoot now" on: the Gallery holds this guest's own shots only (owner 2026-10-14). */
      earlyOwnShots: boolean;
      /** The couple's "Shared gallery" switch is on (`events.pool_gallery_open`, gated). */
      poolGalleryOpen: boolean;
      needsFaceEnroll: boolean;
      papicGuest: GuestPapicCamera | null;
      guestHubData: GuestHubData;
      seatMap: GuestSeatMap | null;
      rsvpFaceMode: PapicFaceMode;
      /** May this guest be asked "Want to be tagged in the photos?" at all —
       *  false when the couple declined face tagging (`resolveFaceTagging`). */
      faceTaggingAskable: boolean;
      /** The face screen may open now: askable AND the guest capture window is
       *  open (the selfie is taken on the day — owner 2026-09-30). */
      faceStepOpen: boolean;
      eventVendorCredits: EventVendorCredit[];
    };

export type GuestRow = {
  guest_id: string;
  first_name: string;
  last_name: string;
  /** Their extra roles — "may they send a proxy" reads them with `role` (`holdsARole`). Absent on an older read. */
  extra_roles?: GuestRole[] | null;
  /** 🧍 A role holder's proxy link and the name they typed — the reader's own row (`loadGuestOwnRow`). */
  represented_by_guest_id?: string | null;
  proxy_named_by_guest?: string | null;
  /** 🧍 Who this guest stands in for, or who stands in for them (`readGuestStandIn`). Absent on a stand-in's drawing. */
  stand_in?: import('@/lib/guest-proxy').GuestStandIn;
  /** The other formal name parts (`lib/formal-name.ts`) — the place card prints them. */
  name_prefix?: string | null;
  middle_name?: string | null;
  name_suffix?: string | null;
  display_name: string | null;
  role: GuestRole;
  /** 👗 What the couple marked them as wearing on the guest list (gown · suit · neutral) — `guestAttireOf`. Absent on an older read. */
  attire?: string | null;
  /** 👤 The "Atty. (Woman)" pick (`guests.gender`: woman · man · null) — never printed; `guestNamePartsOf`. Absent on an older read. */
  gender?: string | null;
  side: 'bride' | 'groom' | 'both';
  group_category: string;
  plus_one_of_guest_id: string | null;
  plus_one_mode: 'full' | 'limited' | null;
  /** Whether the host has allowed THIS guest to bring someone. The reply card
   *  was not missing a name box so much as missing this fact — it had no way to
   *  know the guest was entitled to one. Selected in loaders.ts. */
  plus_one_allowed: boolean;
  /** How MANY extra seats, 0–4 (owner 2026-09-21). Optional so a read that
   *  predates it falls back to the boolean's one — see `plusOneSeats`. */
  plus_one_count?: number | null;
  /** The guest's seat rows, oldest first, with the name on each (null = still
   *  TBA) — one reply box per seat (owner 2026-09-21). Absent when not read. */
  plus_one_seats?: {
    guest_id: string;
    name: string | null;
    /** The seat's own name parts and answers, so its reply boxes open on what
     *  is stored (owner 2026-09-29: name · meal · dietary per plus-one). */
    first?: string | null;
    last?: string | null;
    /** The seat's other name parts — five boxes, like every name (owner 2026-09-30). */
    prefix?: string | null;
    middle?: string | null;
    suffix?: string | null;
    meal?: string | null;
    dietary?: string | null;
    /** 🔒 This seat's person linked their own account — their name is theirs
     *  (owner 2026-09-29, OWNER ANSWERS (10)); the reply shows it read-only. */
    linked?: boolean;
    /** The seat's own reply — `attending` once its bringer ticked "They're coming" (owner 2026-10-25); the reply's
     *  tick reopens ticked only then. */
    rsvp_status?: string | null;
  }[];
  /** The name the host recorded for the +1, mirrored here so the host's own
   *  list chips stop reading "+ TBA" once the guest names them. */
  plus_one_name: string | null;
  rsvp_status: 'pending' | 'attending' | 'declined' | 'maybe';
  meal_preference: string | null;
  dietary_restrictions: string | null;
  /** The guest's OWN contact details — how the host reaches them. Both were
   *  host-typed-only until 2026-08-21: the host's page has an Email and a
   *  Mobile box and NOTHING anywhere let the guest supply either, so a host
   *  who did not already have a number had to go and ask for it. */
  email: string | null;
  mobile: string | null;
  /** The GUEST's own message to the couple. NOT `guests.notes`, which is the
   *  couple's PRIVATE note about this guest and must never reach this type —
   *  it used to, and the guest's RSVP overwrote it (fixed 2026-08-06). */
  guest_note: string | null;
  /** 💌 The HOSTS' note TO this guest (owner 2026-10-20) — drawn on their own Me, under Your role, and nowhere else.
   *  Read only by `loadGuestOwnRow` (this reader's own row). Optional: absent before its migration, and on every
   *  hand-built row. Not `notes` (the couple's private note, which never reaches this type). */
  host_note_for_guest?: string | null;
  custom_tags: string[];
  qr_token: string;
  photo_url: string | null;
  photo_source: 'oauth_google' | 'selfie' | 'couple_upload' | null;
  /** The guest's own "Want to be tagged in the photos?" answer (owner
   *  2026-09-29): null never answered · true yes · false no thanks. Optional so
   *  a fixture or a read that predates it asks rather than assumes. */
  face_tagging_wanted?: boolean | null;
};
