import { knownEventDay } from '@/lib/event-date-words';
import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { toolIsClosed } from '@/lib/part-closed.server';
import { getCurrentUser } from '@/lib/auth';
import { eventEntitlementClient, viewerHostsThisEvent } from '@/lib/event-entitlement-client.server';
import Link from 'next/link';
import { studioHubHref } from '@/lib/studio-hub';
import { isStoreShellRequest } from '@/lib/request-platform';
import { resolveProfileByEvent, surfaceEnabled } from '@/lib/event-type-profile';
import { notFound, redirect } from 'next/navigation';
import { after } from 'next/server';
import { ArrowLeft, Check, Eye, Sparkles, Stamp } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { eventHubPartActive } from '@/lib/couple-website-pro';
import { logQueryError } from '@/lib/supabase/error-detect';
import { sanitizeRolePalette } from '@/lib/mood-board';
import {
  sealColorFromPalette,
  veilColorFromPalette,
  stdAccentFromPalette,
  paletteSwatches,
} from '@/lib/site-palette';
import { isChineseWedding } from '@/lib/chinese-wedding';
import { RED_GOLD_PALETTE } from '@/lib/feel-palettes';
import { manilaToday, summarizeStdViews } from '@/lib/std-views';
import { fallbackSeedFromPublicId, sanitizeWaxSealConfig } from '@/lib/wax-seal/types';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { siteMediaServeRef, siteMediaServeRefs } from '@/lib/site-media-ref';
import { resolveStdFilmContent } from '@/lib/save-the-date-content';
import { resolveMonogram } from '@/lib/monogram';
import { type StdLockup } from '@/app/[slug]/_components/save-the-date-film';
import { resolveStdTheme } from '@/lib/std-themes';
import { resolveRevealEffects } from '@/lib/std-reveal-effects';
import { stdFilmOnMain, stdFollowLegibility } from '@/lib/std-backgrounds';
import { parseSiteBackground } from '@/lib/ombre';
import { themeColours } from '@/lib/theme-colours';
import { mainGroundStillFor } from '@/app/[slug]/_lib/main-ground-layer';
import { resolveHubTheme } from '@/app/[slug]/_lib/hub-look';
import { resolveStdMedia, stdNsfwDisplayStatus, stdVideoNeedsScreen } from '@/lib/std-media';
import { loadStdNsfwVerdict } from '@/lib/std-video-gate';
import { resolveStdFinalizedVenues } from '@/lib/std-venues';
import { canonicalRevealId, fetchRevealConfig } from '@/lib/reveal-config';
import {
  NO_REVEAL,
  type RevealTemplate,
  type RevealChoice,
} from '@/app/[slug]/_components/reveal/reveal-templates';
import { readV2Sku } from '@/lib/v2/sku-catalog-v2';
import { PRICE_UNREAD } from '@/lib/php';
import { resolveServiceSellability } from '@/lib/v2-catalog';
import { formatPhp } from '@/lib/orders';
import { fetchPlatformSettings } from '@/lib/platform-settings';
import { InlineCheckoutDrawer } from '@/app/dashboard/[eventId]/_components/inline-checkout-drawer';
import {
  eventOwnsStdOpenings,
  STD_PREMIUM_OPENINGS_SERVICE_KEY,
} from '@/lib/std-openings';
import { StdBuilderClient } from './_components/StdBuilderClient';
import { LaunchStdButton } from './_components/launch-std-button';
import { FeatureUsCard } from '@/app/dashboard/[eventId]/_components/feature-us-card';
import { resolveEventMonogramSvg } from '@/lib/monogram-svg-safe';
import { resolveEventMonogram, type HeroMonogramRow } from '@/lib/hero-monogram-data';
import { StudioBuyHero } from '@/app/dashboard/[eventId]/studio/_components/studio-buy-hero';
import { addOnHeroCopy } from '@/lib/add-ons-catalog';

// 2026-06-19 — builder redesign: the 5-step builder (1 Background [+ theme:
// fonts/colours] · 2 Content · 3 Video/Gallery · 4 Music · 5 Opening/reveal) +
// a live preview that updates in real time, and ONE Render button that saves
// everything in a single write. The old per-field form rows (each with their own
// Save button + redirect) are replaced by this client-driven builder; server
// still resolves the initial data + presigned media URLs.

export const metadata = { title: 'Save the Date' };

/* Name + promise from the one record every Studio row already reads, so a buy
   page can never give a couple a second account of one product. It throws on an
   unknown key rather than rendering a hero with no product name on it. */
const STD_HERO = addOnHeroCopy('save-the-date');

type Props = {
  params: Promise<{ eventId: string }>;
};

function coerceTemplate(v: unknown): RevealChoice | null {
  if (v === NO_REVEAL) return NO_REVEAL; // the couple's explicit "No Reveal"
  // ↪️ A retired opening is shown as the new reveal it now plays (lib/reveal-config-pure.ts RETIRED_REVEAL_IDS).
  return canonicalRevealId(v);
}

export default async function SaveTheDatePage({ params }: Props) {
  const { eventId } = await params;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  // 🚪 A non-host gets the layout's own answer, never a crash (`viewerHostsThisEvent`, lib/event-entitlement-client.server.ts).
  if (!(await viewerHostsThisEvent(eventId))) notFound();
  if (await toolIsClosed(eventId, 'invitations')) return <PartClosed part="invitations" />;
  // Every paid-feature read on this page asks "does THIS EVENT hold it?" (owner
  // 2026-10-02) — the one host-facing resolver, never the visitor's own session.
  const ent = await eventEntitlementClient(eventId);

  // Event-type backstop (0053): Save-the-Date is a WEDDING surface — 15 of the
  // 16 live event types do not enable it. The Studio/Suite grid already filters
  // the card (AddOnEntry.surface), but the route itself was open to anyone with
  // the URL. Mirrors the monogram guard.
  const profile = await resolveProfileByEvent(eventId);
  if (!surfaceEnabled(profile, 'save_the_date')) redirect(`/dashboard/${eventId}`);

  const { data: event, error: eventError } = await supabase
    .from('events')
    .select(
      'public_id, slug, display_name, event_date, event_date_precision, venue_name, venue_address, venue_latitude, venue_longitude, ceremony_venue_address, ceremony_venue_latitude, ceremony_venue_longitude, ceremony_type, secondary_ceremony_type, love_story, monogram_text, monogram_color, monogram_style, monogram_font_key, monogram_frame_key, monogram_custom_svg, monogram_uploaded_svg, monogram_motion_key, monogram_studio_config, role_palette, wax_seal_config, std_reveal_template, std_reveal_effects, std_invitation_launch_date, std_theme, std_film_date, std_film_venue_name, std_film_venue_city, std_film_ceremony_name, std_film_story, std_film_accent_hex, std_background, site_bg_color, invite_theme, std_media, our_photos, site_bg_music_enabled, site_bg_music_r2_key, landing_page_hero_image_url, date_candidates, date_mode, landing_page_visibility, std_launched_at, scheduled_launch_at',
    )
    .eq('event_id', eventId)
    .maybeSingle();
  if (eventError) {
    logQueryError(
      'SaveTheDatePage.event',
      eventError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }

  // SEC-3: gated on read — events.monogram_* are host-writable via PostgREST.
  const markSvg = resolveEventMonogramSvg(event);

  /* ── THE COUPLE MUST SEE WHAT THEIR GUESTS SEE (2026-09-20) ───────────────
   * This builder mounts the SAME <SaveTheDateFilm> the guest page mounts — but
   * it never passed `animatedMonogram` or `studioAnim`, so the film fell to its
   * static <img> branch here while guests watched the monogram draw itself in.
   * The one screen built for previewing the Save-the-Date could not preview the
   * paid feature, and the couple who bought it had no way to see it working.
   *
   * Resolved through `resolveEventMonogram` — the shared resolver that already
   * carries the paid ANIMATED_MONOGRAM gate — so an unpaid couple sees exactly
   * what their guests currently get (static), not a teaser of something that is
   * not live. Same inputs, same component, same result: that is the property.
   */
  const heroMonogram = await resolveEventMonogram(
    ent,
    eventId,
    event ? (event as unknown as HeroMonogramRow) : null,
  );

  // The couple's onboarding lockup — the film's mark when there's no markSvg
  // (owner 2026-06-19 logo precedence). Mirrors the live page's stdLockupFor.
  const lockup: StdLockup = {
    design: {
      monogram_style: event?.monogram_style ?? null,
      monogram_font_key: event?.monogram_font_key ?? null,
      monogram_frame_key: event?.monogram_frame_key ?? null,
    },
    monogram: resolveMonogram({
      display_name: event?.display_name ?? '',
      monogram_text: event?.monogram_text ?? null,
      monogram_color: event?.monogram_color ?? null,
      monogram_font_key: event?.monogram_font_key ?? null,
      monogram_style: event?.monogram_style ?? null,
      monogram_frame_key: event?.monogram_frame_key ?? null,
    }),
  };

  const palette = sanitizeRolePalette(event?.role_palette);
  const waxColor = sealColorFromPalette(palette);
  const veilColor = veilColorFromPalette(palette);
  // Chinese (Tsinoy) overlay — primary OR secondary rite (the common church-primary
  // + Chinese-secondary case). Gates the red/gold accent SUGGESTION below.
  const isChinese = isChineseWedding({
    ceremony_type: event?.ceremony_type ?? null,
    secondary_ceremony_type: event?.secondary_ceremony_type ?? null,
  });
  // Film accent: the couple's manual override (std_film_accent_hex) wins; the
  // builder shows the Mood-Board-derived default beneath it when they haven't
  // set one ("From your Mood Board"). Mirrors the live page's stdAccentColor.
  //
  // Chinese default: when the couple hasn't set a manual accent AND their Mood
  // Board is empty (no swatch), a Chinese event's default becomes the auspicious
  // red/gold deep red instead of brand mulberry — a one-tap-ready SUGGESTION that
  // matches the published page's fallback. PURE default: never written to the DB;
  // a manual override or any real palette swatch always wins. (event.std_film_accent_hex
  // = the override; stdAccentHex below mirrors it.)
  const accentDefault =
    isChinese && !event?.std_film_accent_hex && paletteSwatches(palette).length === 0
      ? RED_GOLD_PALETTE[0]! // #7A1F2B — auspicious deep red
      : stdAccentFromPalette(palette);
  const sealConfig = sanitizeWaxSealConfig(event?.wax_seal_config);
  const sealFallbackSeed = fallbackSeedFromPublicId(event?.public_id);
  const hasMintedSeal = sealConfig !== null;
  const chosenTemplate = coerceTemplate(event?.std_reveal_template);
  const themeId = resolveStdTheme(event?.std_theme);
  const effects = resolveRevealEffects(event?.std_reveal_effects);
  /* 🎞 THE FILM WEARS THE MAIN BACKGROUND (Look restudy row 6, owner-approved 2026-10-08) — the preview here shows
     what guests see: the main background's picture (`mainGroundStillFor`, the guest page's own resolution, the
     couple's draft laid over live as on the Maker's canvas), else the page colour; their Readability on it. */
  const hubTheme =
    (await resolveHubTheme({ event_id: eventId, display_name: event?.display_name ?? null, invite_theme: event?.invite_theme ?? null }).catch(() => null))
      ?.theme ?? 'house';
  const { data: heroRow, error: heroRowError } = await supabase
    .from('invitation_widgets')
    .select('config_json')
    .eq('event_id', eventId)
    .eq('widget_type', 'hero')
    .maybeSingle();
  // Refused: the preview wears the page colour instead of the main background's picture — a preview only; nothing is
  // written from it, and the guest page resolves its own.
  if (heroRowError) logQueryError('SaveTheDatePage.heroRow', heroRowError, { event_id: eventId }, 'graceful_degrade');
  const pageBg = parseSiteBackground((event as { site_bg_color?: unknown } | null)?.site_bg_color);
  const filmOnMain = stdFilmOnMain({
    still: await mainGroundStillFor({
      theme: hubTheme,
      heroConfig: (heroRow as { config_json?: unknown } | null)?.config_json ?? null,
      event: { event_id: eventId, landing_page_hero_image_url: event?.landing_page_hero_image_url ?? null, role_palette: event?.role_palette },
      viewerIsHost: true,
      tryOn: true,
    }).catch(() => null),
    pageColour: pageBg ? (pageBg.kind === 'plain' ? pageBg.hex : pageBg.ombre.base) : themeColours(hubTheme, event?.role_palette).colours.canvas,
    legibility: stdFollowLegibility(event?.std_background),
  });
  const stdMedia = resolveStdMedia(event?.std_media, eventId);
  // SEC-6 — the screening verdict is a SEPARATE, host-unwritable column bound to
  // the media it judged. The couple sees its status; they cannot set it. A
  // verdict that no longer binds (they swapped the video) reads as 'pending'.
  // Own query (see loadStdNsfwVerdict) so a deploy that lands ahead of the
  // migration degrades to "being reviewed" instead of blanking the builder.
  const stdNsfwVerdict = await loadStdNsfwVerdict(supabase, eventId);
  const stdNsfwStatus = stdNsfwDisplayStatus(stdMedia, stdNsfwVerdict, eventId);
  // OPPORTUNISTIC HEAL (cron-free, the repo idiom). screenStdVideo is fired
  // fire-and-forget from saveAllStdContent, so a dropped screen — a cold lambda,
  // an R2 hiccup, a killed request — would otherwise leave a legitimate video
  // dark forever, with nothing to retry it. Fail-CLOSED means "invisible", not
  // "harmless". This re-fires it from the couple's own builder, which is exactly
  // where someone is asking "why isn't my video showing yet?". Bounded by
  // stdVideoNeedsScreen's 10-minute attempt throttle and idempotent (the screen
  // re-checks the same predicate and writes conditionally on the media).
  if (
    stdVideoNeedsScreen(stdMedia, stdNsfwVerdict, eventId) &&
    stdMedia.videoKey &&
    stdMedia.posterKey
  ) {
    const videoKey = stdMedia.videoKey;
    const posterR2Key = stdMedia.posterKey;
    after(async () => {
      const { screenStdVideo } = await import('@/lib/nsfw-screen');
      await screenStdVideo({ eventId, videoKey, posterR2Key }).catch(() => {});
    });
  }
  const stdMediaVideoUrl =
    stdMedia.type === 'video' && stdMedia.videoKey
      ? await displayUrlForStoredAsset(stdMedia.videoKey)
      : null;
  // Poster still of the saved video → the preview film's blurred letterbox fill.
  const stdMediaPosterUrl =
    stdMedia.type === 'video' && stdMedia.posterKey
      ? await displayUrlForStoredAsset(stdMedia.posterKey)
      : null;

  const [ownsOpenings, openingsRead, settings, revealConfig, openingsSellability, websiteProRead, ownsHubPro] =
    await Promise.all([
      eventOwnsStdOpenings(ent, eventId),
      readV2Sku(STD_PREMIUM_OPENINGS_SERVICE_KEY).catch(() => ({ record: null, readFailed: true })),
      fetchPlatformSettings(supabase),
      fetchRevealConfig(),
      // The Cinematic Reveal is bundle-only (2026-07-22): once its catalog row is
      // is_active=false, the standalone drawer would dead-end at checkout, so we
      // gate on real sellability and upsell Event Pro instead. Reads DB
      // is_active → self-heals through the migration-push window.
      resolveServiceSellability(STD_PREMIUM_OPENINGS_SERVICE_KEY),
      readV2Sku('COUPLE_WEBSITE_PRO').catch(() => ({ record: null, readFailed: true })),
      // The couple's OWN photo / film / song are Event Pro (owner
      // 2026-09-24). The one host-facing resolver (service client, host of THIS
      // event), as the save action's gate reads it, so a co-host who did not
      // place the order sees the same answer the save gives.
      // 💎 The Save-the-Date's own film is the Reveal part's (owner 2026-10-22, gate 3).
      eventHubPartActive(ent, eventId, 'reveal'),
    ]);
  const openingsPricePhp = openingsRead.record?.price_php ?? null;
  const openingsStandaloneSellable = openingsSellability === 'sellable';
  const websiteProPricePhp = websiteProRead.record?.price_php ?? null;
  /* I-03 (final check): a failed price read never falls through to "part of Event Pro" — that claim is about how the
     opening is sold, and a read that failed knows nothing about it. */
  const openingsPriceUnread = openingsStandaloneSellable && openingsRead.readFailed;
  const websiteProPriceText =
    websiteProPricePhp != null ? formatPhp(websiteProPricePhp) : websiteProRead.readFailed ? PRICE_UNREAD : null;

  // Presigned media — resolved server-side once; passed as initial content to
  // the client builder (so presigned URLs never expire mid-session).
  const bgMusicUrl =
    event?.site_bg_music_enabled && event.site_bg_music_r2_key
      ? await displayUrlForStoredAsset(siteMediaServeRef(event.site_bg_music_r2_key))
      : null;
  // 🔒 Couple-writable website refs are held to the public bucket before they
  // are signed (lib/site-media-ref.ts) — never a signed link into a private one.
  const heroPhotoUrl = await displayUrlForStoredAsset(
    siteMediaServeRef(event?.landing_page_hero_image_url),
  );
  const ourPhotoRefs = siteMediaServeRefs(event?.our_photos);
  const ourPhotoUrls = (
    await Promise.all(ourPhotoRefs.map((ref) => displayUrlForStoredAsset(ref)))
  ).filter((u): u is string => Boolean(u));
  const galleryUrls = ourPhotoUrls.length ? ourPhotoUrls : heroPhotoUrl ? [heroPhotoUrl] : [];

  // Content snapshot (std_film_*) overrides live event columns when set —
  // lets the couple finalize their film content independently of subsequent
  // edits to the event date/venue/story.
  const stdDate =
    typeof event?.std_film_date === 'string' ? event.std_film_date.slice(0, 10) : null;
  const stdVenueName: string | null = event?.std_film_venue_name ?? null;
  const stdVenueCity: string | null = event?.std_film_venue_city ?? null;
  const stdAccentHex: string | null = event?.std_film_accent_hex ?? null;

  // Save-the-Date view counter (iteration 0024) — the couple's own readout.
  // Reads the daily rollup via the couple session (RLS: member of this event);
  // counts are unique-per-day and exclude the couple's own visits.
  //
  // ⚠ A REFUSED READ USED TO PRINT "0 total · 0 last 7 days · 0 today".
  // ⚠ Supabase RESOLVES with { error } rather than throwing, `?? []` summed an
  // ⚠ empty list to three zeroes, and the couple read that nobody had opened
  // ⚠ the save-the-date they had just sent out. A zero here is a claim about
  // ⚠ other people's behaviour; an unread count is not zero.
  const stdViewsToday = manilaToday();
  const { data: stdViewRows, error: stdViewsError } = await supabase
    .from('event_std_views')
    .select('view_date, views')
    .eq('event_id', eventId);
  if (stdViewsError) {
    logQueryError(
      'SaveTheDatePage.views',
      stdViewsError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  const stdViewsMeasured = !stdViewsError && stdViewRows !== null;
  const stdViews = stdViewsMeasured
    ? summarizeStdViews(
        stdViewRows as Array<{ view_date: string; views: number }>,
        stdViewsToday,
      )
    : null;
  const stdCeremonyName: string | null = event?.std_film_ceremony_name ?? null;
  const stdStory: string | null = event?.std_film_story ?? null;

  // STD wedding-date options = the couple's ONBOARDING date choices, or the
  // locked/priority date once they've settled on one (owner 2026-06-19 — the
  // date can only be one of their chosen dates, never free-typed). When a date
  // is locked (event_date) that's the single option; otherwise the specific-mode
  // candidates; window-mode (no specific picks) → none → "set it in Date Selection".
  const rawCandidates = Array.isArray(event?.date_candidates) ? event.date_candidates : [];
  const dateCandidates = (rawCandidates as unknown[]).filter(
    (d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d),
  );
  // 📅 Only a month or a year picked is no single option: its stored first day is never offered as the film's date.
  const knownDay = knownEventDay(event?.event_date, event?.event_date_precision);
  const dateOptions: string[] = knownDay
    ? [knownDay]
    : event?.date_mode === 'specific'
      ? Array.from(new Set(dateCandidates))
      : [];

  // Ceremony + reception venues auto-fill from the couple's FINALIZED bookings
  // (event_vendors). Each falls back to its manual override then the event venue.
  // (Same resolution as the live page.)
  const finalizedVenues = await resolveStdFinalizedVenues(supabase, eventId, event ?? {});
  const ceremonyVenue = finalizedVenues.ceremony ?? stdCeremonyName;
  const receptionVenue = finalizedVenues.reception ?? stdVenueName ?? event?.venue_name ?? null;
  const receptionCity = stdVenueCity ?? event?.venue_address ?? null;

  const content = resolveStdFilmContent({
    displayName: event?.display_name ?? '',
    monogramText: event?.monogram_text,
    monogramSvg: markSvg,
    dateIso: stdDate ?? event?.event_date ?? null,
    datePrecision: stdDate ? 'day' : event?.event_date_precision,
    launchDateIso: event?.std_invitation_launch_date,
    ceremonyVenue,
    receptionVenue,
    receptionCity,
    loveStory: stdStory ?? event?.love_story,
    publicId: event?.public_id ?? eventId,
    musicUrl: bgMusicUrl,
    galleryUrls,
  });

  const launchDate =
    typeof event?.std_invitation_launch_date === 'string'
      ? event.std_invitation_launch_date.slice(0, 10)
      : '';

  // Launched = the couple has taken their Save-the-Date live. Only then is it a
  // finished, shareable creation, so the Feature-Us opt-in appears only after
  // launch (and the app-side publish gate still holds it until after the
  // wedding).
  const stdLaunched =
    Boolean(event?.std_launched_at) || event?.landing_page_visibility === 'public';

  // ── Social Sharing & Featuring Program (migration 20261203000000) — the live
  // (un-revoked) consent row for THIS event's singular Save-the-Date, so the
  // opt-in card flips to its "already allowed" state. artifact_ref='' keys on
  // the event's singular save_the_date. RLS couple policy scopes the read;
  // degrade to null on a drifted DB (the table may post-date this deploy).
  const { data: stdShareConsent } = stdLaunched
    ? await supabase
        .from('marketing_share_consents')
        .select('consent_id, credit_mode')
        .eq('event_id', eventId)
        .eq('artifact_type', 'save_the_date')
        .eq('artifact_ref', '')
        .is('revoked_at', null)
        .order('consented_at', { ascending: false })
        .limit(1)
        .maybeSingle()
        .then((r) => (r.error ? { data: null } : r))
    : { data: null };


  // 🔒 The Save-the-Date film is free planning and stays; its two upsells (the
  // cinematic-openings unlock and Event Pro) are prices, and the App Store /
  // Play Store shell shows none (guideline 3.1.1; lib/store-shell.ts).
  const storeShell = await isStoreShellRequest();
  return (
    <section className="space-y-8">
      {/* 🍎 "Back to add-ons" opens the More menu — not in the iPhone app (#6725), where it only re-opened Home. */}
      {storeShell ? null : (
        <Link
          href={studioHubHref(eventId)}
          className="inline-flex items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/10 hover:text-ink"
        >
          <ArrowLeft aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
          Back to add-ons
        </Link>
      )}

      {/*
        ⚖ NAME AND PROMISE, BUT NO PRICE — AND THE ABSENCE IS THE DECISION.
        The brief asked every buy page to open with "product name, one-line
        promise, price". Measured, this page does not have *a* price: the film itself is FREE and only the
        cinematic opening is paid, so a price at the top would put a charge on
        the thing that costs nothing.
        Hoisting one of them above the fold would say the page costs that, which
        is the opposite of honest. So the figures stay beside the exact thing
        each one buys, and the hero does the half it can do truthfully.
      */}
      <StudioBuyHero productName={STD_HERO.label} promise={STD_HERO.blurb} />

      {/* Save-the-Date views — unique per day, the couple's own visits excluded. */}
      <section className="sn-tile flex flex-wrap items-center gap-x-7 gap-y-2 px-5 py-4">
        <div className="flex items-center gap-2">
          <Eye aria-hidden className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
          <span className="sn-eye">
            Save-the-Date views
          </span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-2xl font-semibold tabular-nums">
            {stdViews ? stdViews.total.toLocaleString() : '—'}
          </span>
          <span className="text-xs text-ink/55">total</span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-lg font-semibold tabular-nums">
            {stdViews ? stdViews.last7.toLocaleString() : '—'}
          </span>
          <span className="text-xs text-ink/55">last 7 days</span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-lg font-semibold tabular-nums">
            {stdViews ? stdViews.today.toLocaleString() : '—'}
          </span>
          <span className="text-xs text-ink/55">today</span>
        </div>
        <p className="w-full text-[11px] text-ink/45">
          {stdViews
            ? 'Counted once per visitor per day · your own visits aren’t counted.'
            : 'We couldn’t read your view count just now — this does not mean nobody has opened it. Reload in a moment.'}
        </p>
      </section>

      {/* Premium openings unlock */}
      {ownsOpenings ? (
        <div className="flex items-center gap-3 rounded-2xl border border-success-300 bg-success-50/60 px-5 py-4">
          <Check aria-hidden className="h-5 w-5 shrink-0 text-success-600" strokeWidth={2.5} />
          <p className="text-sm text-success-800">
            <span className="font-medium">Cinematic openings unlocked.</span> Your chosen opening
            lifts to reveal your page on your live site.
          </p>
        </div>
      ) : storeShell ? null /* 🔒 no price, no unlock in the App Store / Play Store shell — lib/store-shell.ts */ : openingsPriceUnread ? (
        <p role="status" className="text-sm text-ink/70">
          {PRICE_UNREAD} of the cinematic opening. Reload to try again.
        </p>
      ) : openingsStandaloneSellable && openingsPricePhp != null && openingsPricePhp > 0 ? (
        <section className="space-y-3 rounded-2xl border border-mulberry/20 bg-mulberry/5 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <Sparkles
              aria-hidden
              className="mt-0.5 h-5 w-5 shrink-0 text-mulberry"
              strokeWidth={1.75}
            />
            <div className="space-y-1">
              <h2 className="font-serif text-lg italic">Make your opening play live</h2>
              <p className="max-w-prose text-sm text-ink/70">
                Your film is free. Add a{' '}
                <span className="font-medium text-ink">cinematic opening</span> — a veil or
                envelope that lifts to reveal your page — and it plays for every guest who opens
                your link.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink/65">
              One price for your wedding ·{' '}
              <span className="font-mono text-base text-ink">{formatPhp(openingsPricePhp)}</span>
            </p>
            <InlineCheckoutDrawer
              eventId={eventId}
              serviceKey={STD_PREMIUM_OPENINGS_SERVICE_KEY}
              displayName={`Save-the-Date Cinematic Openings${
                event?.display_name ? ` · ${event.display_name}` : ''
              }`}
              originalPriceCentavos={String(Math.round(openingsPricePhp * 100))}
              settings={settings}
              triggerLabel="Unlock the openings"
              triggerClassName="inline-flex w-full items-center justify-center gap-2 rounded-md bg-mulberry px-4 py-2 text-sm font-medium text-cream hover:bg-mulberry-600 disabled:opacity-70 sm:w-auto"
            />
          </div>
        </section>
      ) : (
        // Bundle-only: the cinematic opening comes with Event Pro. Upsell it
        // (a real, working buy surface) rather than a standalone checkout that
        // would be rejected — owners already hit the "unlocked" branch above.
        <section className="space-y-3 rounded-2xl border border-mulberry/20 bg-mulberry/5 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <Sparkles
              aria-hidden
              className="mt-0.5 h-5 w-5 shrink-0 text-mulberry"
              strokeWidth={1.75}
            />
            <div className="space-y-1">
              <h2 className="font-serif text-lg italic">The cinematic opening is part of Event Pro</h2>
              <p className="max-w-prose text-sm text-ink/70">
                Your film is free. The{' '}
                <span className="font-medium text-ink">cinematic opening</span> — plus Editorial
                PRO and every premium touch across your site — comes with Event Pro.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink/65">
              One unlock for your whole Event Hub
              {websiteProPriceText != null ? (
                <>
                  {' '}
                  ·{' '}
                  <span className="font-mono text-base text-ink">
                    {websiteProPriceText}
                  </span>
                </>
              ) : null}
            </p>
            <Link
              href={`/dashboard/${eventId}/studio/website-pro`}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-mulberry px-4 py-2 text-sm font-medium text-cream hover:bg-mulberry-600 sm:w-auto"
            >
              Unlock Event Pro
            </Link>
          </div>
        </section>
      )}

      {/* Three-step live builder */}
      <StdBuilderClient
        eventId={eventId}
        slug={event?.slug ?? null}
        ownsReveal={ownsOpenings}
        ownsPro={ownsHubPro}
        initialContent={content}
        initialThemeId={themeId}
        initialLaunchDate={launchDate}
        initialRevealTemplate={chosenTemplate}
        initialEffects={effects}
        initialBackground={filmOnMain.background}
        initialUploadUrl={filmOnMain.imageUrl}
        initialMedia={stdMedia}
        initialNsfwStatus={stdNsfwStatus}
        initialVideoUrl={stdMediaVideoUrl}
        initialPosterUrl={stdMediaPosterUrl}
        galleryCount={ourPhotoUrls.length}
        initialFilmDate={stdDate}
        dateOptions={dateOptions}
        initialFilmVenueName={stdVenueName}
        initialFilmVenueCity={stdVenueCity}
        initialFilmCeremonyName={stdCeremonyName}
        initialFilmStory={stdStory}
        initialFilmAccentColor={stdAccentHex}
        initialAccentDefault={accentDefault}
        isChinese={isChinese}
        displayName={event?.display_name ?? ''}
        dateIso={knownDay}
        markSvg={markSvg}
        animatedMonogram={heroMonogram?.animatedMonogram ?? false}
        studioAnim={heroMonogram?.studioAnim}
        lockup={lockup}
        waxColor={waxColor}
        sealConfig={sealConfig}
        sealFallbackSeed={sealFallbackSeed}
        veilColor={veilColor}
        petalsColor={revealConfig.petalsColor}
        veilLook={revealConfig.veil}
        effectLook={revealConfig.effects}
        allowedTemplates={revealConfig.templates}
      />

      {/* Launch — private until the couple goes live (owner 2026-06-20) */}
      <LaunchStdButton
        eventId={eventId}
        slug={event?.slug ?? null}
        initialLaunched={stdLaunched}
        initialScheduledAt={
          typeof event?.scheduled_launch_at === 'string'
            ? event.scheduled_launch_at
            : null
        }
      />

      {/* ── Feature-us opt-in (Social Sharing Program) — once the couple has
          taken their Save-the-Date live it's a finished, shareable creation.
          Opt-in, default off; the app-side gate still holds it until after the
          wedding. ── */}
      {stdLaunched ? (
        <FeatureUsCard
          eventId={eventId}
          artifactType="save_the_date"
          artifactRef=""
          alreadyConsented={stdShareConsent ?? null}
          revalidatePath={`/dashboard/${eventId}/studio/save-the-date`}
        />
      ) : null}

      {/* Wax seal */}
      <div className="pt-2">
        <Link
          href={`/dashboard/${eventId}/studio/save-the-date/stamp`}
          className="inline-flex items-center gap-2 rounded-full bg-mulberry px-5 py-2.5 text-sm font-semibold text-cream shadow-sm transition hover:bg-mulberry-600"
        >
          <Stamp aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          {hasMintedSeal ? 'Re-make your wax seal' : 'Make your wax seal'}
        </Link>
      </div>
    </section>
  );
}
