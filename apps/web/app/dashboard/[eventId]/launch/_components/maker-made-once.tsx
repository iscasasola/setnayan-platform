import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import { cache, type ReactNode } from 'react';
import { createClient } from '@/lib/supabase/server';
import { readHubDraft } from '@/lib/hub-draft-store';
import { overlayHubDraftEvent, type HubDraft } from '@/lib/hub-draft';
import { resolveHero } from '@/lib/event-hero';
import { DraftsAsYouGo } from '../../website/editor/_components/drafts-as-you-go';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { renderableImageSrc } from '@/lib/event-card-art';
import { resolveEventPoster } from '@/lib/event-poster.server';
import { resolveEventMonogramSvg } from '@/lib/monogram-svg-safe';
import { bespokeSvgToDataUri } from '@/lib/bespoke-monogram-shared';
import { logoPlaysFor } from '@/lib/logo-plays.server';
import { resolveMonogram } from '@/lib/monogram';
import { canonicalRevealId, fetchRevealConfig } from '@/lib/reveal-config';
import { REVEAL_NONE, revealAllowedFor } from '@/lib/reveal-access';
import { INVITE_THEMES, normalizeThemeId, type InviteThemeId } from '@/lib/invite-themes';
import { revealMaterialsFor } from '@/lib/reveal-materials';
import { makerLogoOpening } from '@/lib/maker-logo-opening';
import { sanitizeRolePalette } from '@/lib/mood-board';
import { veilColorFromPalette } from '@/lib/site-palette';
import { mainColoursOf } from '@/lib/main-colours';
import { themeSeedPalette } from '@/lib/theme-colours';
import { STD_THRESHOLD_DAYS } from '@/lib/invitation-widgets';
import { resolveRevealStages, type RevealStage } from '@/lib/reveal-stages';
import { resolveRevealEffects, revealTuneHouse } from '@/lib/std-reveal-effects';
import { REVEAL_LIBRARY } from '@/app/[slug]/_components/reveal/reveal-templates';
import { EventPoster } from '@/app/_components/event-poster';
/* ⚡ The Maker never draws the hero's own uploader (it hands in the Cover Scene's rows) — the lazy door keeps it out of
   the Maker's first load (`file-upload-lazy.tsx`). */
import { FileUpload } from '@/app/_components/file-upload-lazy';
import { PaidMark } from '@/app/_components/paid-mark';
import { makerProMark, paidMarkLabel } from '@/lib/paid-mark';
import { HubDraftField } from '../../website/_components/hub-draft-bar';
import { removeHeroPhoto, uploadHeroPhoto } from '../../website/hero-photo/actions';
/* ⚡ The Logo studio and the Reveal picker load when Details opens them — never with
   the Maker (`details-lazy.tsx`). The Hero's picker stays: a tap on the hero scene opens it. */
import { MakerLogoDoor, MakerRevealPicker } from './details-lazy';
import { MakerHeroDesignPicker } from './maker-hero-design';
import { MiniTour } from '@/app/_components/mini-tour';
import type { HubSectionCanvas } from '@/lib/hub-canvas';
import { eventOwnsAnimatedMonogram } from '@/lib/animated-monogram';
import { SafeForm } from '@/app/dashboard/[eventId]/_components/safe-form';

/**
 * THE MADE-ONCE GROUP — Logo · Hero · Reveal (Event Hub Maker Phase 6).
 *
 * 🖼 Each opens as a PAGE in the Maker's body (owner 2026-09-25: *"we do not
 * want a pop up for details, logo, hero, reveal and love story"*): the Hero and
 * Reveal panels below are the CONTROLS beside their page (the guest page, drawn
 * by `MakerWork`), and the Logo panel IS its page — the studio itself.
 *
 * The left group of the bar edits the three whole-event things ONCE; every stage
 * and the poster derive from them (owner 2026-09-24/25). Each panel reads the
 * couple's DRAFT laid over the live row (`overlayHubDraftEvent`, the same overlay
 * the `?editor=1` preview uses), so what the panel says is what the canvas shows.
 *
 * 💾 NOTHING HERE WRITES LIVE. Every control posts to the draft:
 *   · Hero   — `uploadHeroPhoto` / `removeHeroPhoto` with `<HubDraftField />`
 *              (their draft door, `draftHero`);
 *   · Reveal — `hubDraftAction` intent=save (`maker-reveal.tsx`);
 *   · Logo   — `hubDraftAction` intent=save, AUTOSAVED (`maker-logo.tsx`).
 * Guests see none of it until Apply, and Apply is where Pro is checked.
 *
 * 🔒 STORE SHELL: no price anywhere; Pro-only controls are hidden, not locked —
 * the hero upload, every opening but "No reveal". A couple who already owns Pro
 * keeps what they own (the web-bought rule is enforced at Apply: "Apply on the web").
 */

const EVENT_SELECT =
  'event_id, display_name, event_date, venue_name, event_type, monogram_text, monogram_color, invite_theme, std_background, role_palette, landing_page_hero_image_url, landing_page_hero_video_r2_key, std_reveal_template, reveal_stages, std_reveal_effects, monogram_custom_svg, monogram_studio_config, monogram_uploaded_svg';

type MadeOnceRow = {
  event_id: string;
  display_name: string | null;
  event_date: string | null;
  venue_name: string | null;
  event_type: string;
  monogram_text: string | null;
  monogram_color: string | null;
  invite_theme: string | null;
  std_background: unknown;
  role_palette: unknown;
  landing_page_hero_image_url: string | null;
  landing_page_hero_video_r2_key: string | null;
  std_reveal_template: string | null;
  reveal_stages: unknown;
  std_reveal_effects: unknown;
  monogram_custom_svg: string | null;
  monogram_studio_config: unknown;
  monogram_uploaded_svg: string | null;
};

type MadeOnce =
  | { ok: true; live: MadeOnceRow; drafted: MadeOnceRow; draft: HubDraft | null }
  | { ok: false };

/**
 * One read for all three panels (cached per request). A failed read is `ok:false`
 * and each panel SAYS it could not load — never an empty panel that reads as
 * "you have no hero".
 */
const loadMadeOnce = cache(async (eventId: string): Promise<MadeOnce> => {
  try {
    const supabase = await createClient();
    const [{ data, error }, draft] = await Promise.all([
      supabase.from('events').select(EVENT_SELECT).eq('event_id', eventId).maybeSingle(),
      readHubDraft(supabase, eventId),
    ]);
    if (error || !data) {
      if (error) console.error('[supabase-error] launch/_components/maker-made-once.tsx · from:events.select', error);
      return { ok: false };
    }
    const live = data as unknown as MadeOnceRow;
    return { ok: true, live, drafted: overlayHubDraftEvent(live, draft), draft };
  } catch (e) {
    console.error('[maker-made-once] read failed:', e instanceof Error ? e.message : e);
    return { ok: false };
  }
});

function CouldNotLoad({ what }: { what: string }) {
  return (
    <p role="alert" className="px-1 text-[13px] text-terracotta-700">
      Your {what} could not be loaded just now. Nothing was changed — please reopen this in a moment.
    </p>
  );
}

const themeOf = (raw: string | null): InviteThemeId => normalizeThemeId(raw) ?? 'house';

/* ═══════════════════════════════════════════════════════════════════════════
   HERO
   ═══════════════════════════════════════════════════════════════════════════ */

export async function MakerHeroPanel({
  eventId,
  ownsPro,
  storeShell,
  proShell = storeShell,
  heroCanvas = {},
  liveHeroCanvas = {},
  coverScene = null,
}: {
  eventId: string;
  ownsPro: boolean;
  storeShell: boolean;
  /**
   * 🍎 The store shell FOR PRO TRYING only (the editor's `proShell`): false where Apple sells Pro at Apply, so a Pro
   * control is tried in the draft as on the web. Defaults to `storeShell` — the store shell's rule before In-App
   * Purchase. Prices, pitches and tours keep `storeShell`.
   */
  proShell?: boolean;
  /**
   * 🖼 THE SECOND DOOR TO THE COVER SCENE'S BACKGROUND (owner-approved 2026-10-15, "Hero folded in"): the SAME rows
   * the toolbar draws for the Cover Scene (`stage-panel/cover-words-background.tsx`, through the lazy
   * `SceneBackgroundRow` door), handed in by the page. Two doors, one value — its Upload pick IS the hero photo, so
   * the old photo picker is that adapter's Upload source and is not drawn a second time here.
   */
  coverScene?: ReactNode;
  /**
   * 🎴 The hero row's canvas, draft over live, and the live one — the Design
   * dropdown reads its design off it and writes the whole canvas back
   * (`maker-hero-design.tsx`). The page hands them in from the same
   * `overlayHubDraftWidgets` read every other hero control uses.
   */
  heroCanvas?: HubSectionCanvas;
  liveHeroCanvas?: HubSectionCanvas;
}) {
  const m = await loadMadeOnce(eventId);
  if (!m.ok) return <CouldNotLoad what="hero" />;
  const { drafted } = m;
  const hero = resolveHero(drafted);
  const heroSrc = renderableImageSrc(await displayUrlForStoredAsset(hero.photoRef).catch(() => null));
  const poster = await resolveEventPoster(
    {
      event_id: drafted.event_id,
      display_name: drafted.display_name ?? '',
      event_date: drafted.event_date,
      venue_name: drafted.venue_name,
      event_type: drafted.event_type,
      monogram_text: drafted.monogram_text,
      monogram_color: drafted.monogram_color,
      invite_theme: drafted.invite_theme,
      std_background: drafted.std_background,
      role_palette: drafted.role_palette,
    },
    heroSrc,
  ).catch(() => null);
  const markSvg = resolveEventMonogramSvg(drafted);
  // ▶ The poster's logo plays as it will for guests (owner 2026-09-29).
  const markPlays = await logoPlaysFor(eventId, markSvg);
  const returnTo = `/dashboard/${eventId}/launch?tool=hero`;
  const canUpload = ownsPro || !proShell;
  const photoMark = makerProMark({ owns: ownsPro, storeShell: proShell });

  return (
    <section className="flex flex-col gap-3 px-1" data-made-once="hero">
      {/* No "made once, shown everywhere" line (owner 2026-10-05: no captions under controls). */}

      {/* 🎴 Design 1 The Card · 2 The Marquee · 3 The Crest · 4 The Letter —
          one dropdown; a starting point whose every part is tap-to-edit on
          the canvas (owner 2026-09-26). First visit: its own mini-tour. */}
      <MiniTour tourKey="customer_hero_designs_v1" storeShell={storeShell} />
      <MakerHeroDesignPicker eventId={eventId} canvas={heroCanvas} liveCanvas={liveHeroCanvas} />

      <div className="flex items-start gap-3">
        <div className="relative aspect-[3/4] w-32 shrink-0 overflow-hidden rounded-md shadow-sm" data-made-once-poster="">
          {poster ? (
            <EventPoster
              poster={poster}
              markText={resolveMonogram(drafted).text}
              markSvgUri={markSvg ? bespokeSvgToDataUri(markSvg) : null}
              markSvg={markSvg}
              markPlays={markPlays}
            />
          ) : (
            <p className="p-2 text-[11px] text-ink/60">The poster preview could not be drawn.</p>
          )}
        </div>
        <div className="min-w-0 space-y-1">
          <p className="text-[14px] font-semibold text-ink" data-made-once-hero-kind={hero.kind}>
            {hero.kind === 'photo' ? 'Your photo' : 'Your invitation card'}
          </p>
          {/* No caption lines here (owner 2026-10-05: no captions under controls) —
              the cover shows above the sheet, and the ✓ Apply count says it is drafted. */}
        </div>
      </div>

      {/* 🖼 Two doors, one value: the Cover Scene's own rows when the page hands them in; the hero photo's form only
          where it does not (a surface without the Maker's draft action). Never both. */}
      {coverScene ? (
        <div data-same-field="cover_scene" className="flex flex-col gap-2">
          {coverScene}
        </div>
      ) : canUpload ? (
        <SafeForm action={uploadHeroPhoto} className="flex flex-col gap-2 rounded-md bg-raised/70 px-3 py-3">
          {photoMark ? (
            <PaidMark state={photoMark} word="PLUS" label={paidMarkLabel(photoMark, 'the full Event Hub')} text="Full Event Hub" size="xs" />
          ) : null}
          <HubDraftField />
          <input type="hidden" name="event_id" value={eventId} />
          <input type="hidden" name="return_to" value={returnTo} />
          <FileUpload
            bucket="media"
            pathPrefix={`events/${eventId}/landing-page-hero`}
            name="hero_image_url"
            unsavedHint="it goes into your draft in a moment"
            multiple={false}
            maxSizeMB={10}
            acceptedTypes={['image/jpeg', 'image/jpg', 'image/png', 'image/webp']}
            currentValue={hero.photoRef}
            initialDisplayUrls={hero.photoRef && heroSrc ? { [hero.photoRef]: heroSrc } : undefined}
            label="Hero photo"
            /* No `help` line here — FileUpload already prints its own
               "JPEG · JPG · PNG · WEBP · UP TO 10 MB" line from
               `acceptedTypes` + `maxSizeMB` above. A second, differently
               worded copy of the same limit ("JPG, PNG or WebP up to 10 MB.")
               used to render right under it — phone-polish sweep, 2026-09-26. */
          />
          {/* ✍ The uploaded photo drafts itself (owner 2026-10-05: no Save in a step) — ◆ above says it is Pro. */}
          <DraftsAsYouGo />
        </SafeForm>
      ) : null}

      {hero.kind === 'photo' ? (
        <SafeForm action={removeHeroPhoto}>
          <HubDraftField />
          <input type="hidden" name="event_id" value={eventId} />
          <input type="hidden" name="return_to" value={returnTo} />
          <button
            type="submit"
            className="sn-press inline-flex min-h-10 items-center rounded-full bg-ink/5 px-4 text-[13px] font-semibold text-ink hover:bg-ink/10"
          >
            Use the invitation card instead
          </button>
        </SafeForm>
      ) : null}
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   REVEAL
   ═══════════════════════════════════════════════════════════════════════════ */

export async function MakerRevealPanel({
  eventId,
  ownsPro,
  storeShell,
  proShell = storeShell,
  part = 'all',
}: {
  eventId: string;
  ownsPro: boolean;
  storeShell: boolean;
  /** 🍎 The store shell FOR PRO TRYING only — see `MakerHeroPanel`. Defaults to `storeShell`. */
  proShell?: boolean;
  /** Which part of the picker (Details: the openings in the navigator, the rest on the right). */
  part?: 'all' | 'options' | 'settings';
}) {
  const m = await loadMadeOnce(eventId);
  if (!m.ok) return <CouldNotLoad what="reveal" />;
  const config = await fetchRevealConfig().catch(() => null);
  const theme = themeOf(m.drafted.invite_theme);
  const materials = revealMaterialsFor(theme);
  const themeOpening = INVITE_THEMES[theme].opening;
  const allowed: Partial<Record<string, boolean>> = config?.templates ?? {};
  const openings = REVEAL_LIBRARY.filter((t) => allowed[t.id] !== false).map((t) => ({
    id: t.id,
    label: t.label,
    blurb: t.blurb,
  }));
  /* ↪️ A retired opening (four-flap · two-flaps · church doors) is ticked as the new reveal it now plays. */
  const current =
    m.drafted.std_reveal_template === REVEAL_NONE ? REVEAL_NONE : canonicalRevealId(m.drafted.std_reveal_template);
  /* 🎭 WHAT PLAYS WHEN NOTHING IS CHOSEN — asked of the guest page's OWN rule (`revealAllowedFor`,
     the one `RevealMount` asks), never re-stated here. The theme's opening is only where it
     STARTS: an opening the Reveal Studio has switched off does not play — the house default (or
     the first opening still on) plays instead — so the panel must not ring, or name as "your
     theme's opening", a card that is not on its own strip. (Seen 2026-10-08: Cyber Neon's
     opening is "Two-flap top", switched off in the Reveal Studio; the strip offered Sheer veil
     alone, yet the panel was told the default was Two-flap top.) */
  const playsByDefault = revealAllowedFor({
    ownsPro: true,
    chosenTemplate: themeOpening === REVEAL_NONE ? null : themeOpening,
    adminDefault: config?.defaultTemplate ?? null,
    isStaffPreview: false,
    allowed: config?.templates ?? null,
  });
  return (
    <MakerRevealPicker
      eventId={eventId}
      current={current}
      drafted={m.drafted.std_reveal_template !== m.live.std_reveal_template}
      themeName={INVITE_THEMES[theme].name}
      /* What plays when nothing is chosen — the guest page's own rule
         (`site-body.tsx`): the theme's opening, or for Classic the Reveal
         Studio's house default (`revealAllowedFor`: chosen ?? admin default ?? four-flap). */
      defaultOpening={playsByDefault}
      defaultIsTheme={themeOpening !== REVEAL_NONE && playsByDefault === themeOpening}
      dressing={materials?.name ?? null}
      openings={
        /* 🔒 Store shell, not owning Pro: every opening is a Pro control, so it
           is HIDDEN — the panel offers "No reveal" alone. 🍎 Unless Apple sells Pro at Apply (`proShell` false):
           then every opening is TRIED, ◆-marked, as on the web. */
        proShell && !ownsPro ? [] : openings
      }
      ownsPro={ownsPro}
      storeShell={proShell}
      stdWindowDays={STD_THRESHOLD_DAYS}
      stages={resolveRevealStages(m.drafted.reveal_stages)}
      stagesDrafted={
        resolveRevealStages(m.drafted.reveal_stages).join() !== resolveRevealStages(m.live.reveal_stages).join()
      }
      effects={resolveRevealEffects(m.drafted.std_reveal_effects)}
      effectsDrafted={
        JSON.stringify(resolveRevealEffects(m.drafted.std_reveal_effects)) !==
        JSON.stringify(resolveRevealEffects(m.live.std_reveal_effects))
      }
      /* Where each fine-tune slider rests until the couple moves it — the
         Reveal Studio's house look, read once above. */
      tuneHouse={revealTuneHouse(config)}
      /* 🎨 The veil's colour rows open the one picker on the five main colours (owner 2026-10-08). */
      mainColours={mainColoursOf(m.drafted.role_palette, theme)}
      /* 🧵 The veil's colour while none is chosen — the guest page's own (`revealVeilColor`: the Mood Board's, else ivory). */
      veilShown={veilColorFromPalette(sanitizeRolePalette(m.drafted.role_palette))}
      part={part}
    />
  );
}

/**
 * Where the reveal plays, drafted over live — the Reveal PAGE previews the first
 * of them in the Maker's body. The same cached read as the panels; a failed read
 * falls back to the Save the Date alone (the rule a never-chosen event keeps).
 */
export async function readMakerRevealStages(eventId: string): Promise<readonly RevealStage[]> {
  const m = await loadMadeOnce(eventId);
  return m.ok ? resolveRevealStages(m.drafted.reveal_stages) : resolveRevealStages(null);
}

/* ═══════════════════════════════════════════════════════════════════════════
   LOGO
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * 🔤 The faces the logo's text layers are set in — the SAME opening the Logo
 * panel below draws (drafted over live, `makerLogoOpening`), read through the
 * same per-request `loadMadeOnce`, so it costs no second read. For the font
 * dropdowns' "In use" (`hubFontsInUse`). A logo that could not be read counts
 * no faces (the dropdowns then mark fewer, never a guessed one).
 */
export async function readMakerLogoFonts(eventId: string): Promise<string[]> {
  const m = await loadMadeOnce(eventId);
  if (!m.ok) return [];
  return makerLogoOpening(m.drafted).layers.flatMap((l) => (l.kind === 'text' && l.font ? [l.font] : []));
}

export async function MakerLogoPanel({
  eventId,
  storeShell = false,
  proShell = storeShell,
  add = null,
}: {
  eventId: string;
  storeShell?: boolean;
  /** 🍎 The store shell FOR PRO TRYING only — see `MakerHeroPanel`. Defaults to `storeShell`. */
  proShell?: boolean;
  /** ⬆ `?add=image` — the logo sheet's "Upload your own": the editor opens on Add a layer with Image marked. */
  add?: 'image' | null;
}) {
  const m = await loadMadeOnce(eventId);
  if (!m.ok) return <CouldNotLoad what="logo" />;
  /* 🛑 The couple's own logo and initials, never a sample (owner 2026-09-27):
     their layers, else their mark or upload as one layer, else their initials —
     `lib/maker-logo-opening.ts`. Opening writes nothing (the page's save gate). */
  const opening = makerLogoOpening(m.drafted);
  /* Each layer's motion plays for guests with the Animated Monogram (Event
     Pro includes it) — the same gate as every moving mark (`HeroMonogram`). */
  const ownsMotion = await eventEntitlementClient(eventId)
    .then((ent) => eventOwnsAnimatedMonogram(ent, eventId))
    .catch(() => false);
  /* 🎨 The five main colours as Look › Colours shows them — the board's, else the worn theme's own
     (`themeSeedPalette`, the resolver's empty-board answer). Only the new Maker's Colour row uses them. */
  const board = sanitizeRolePalette(m.drafted.role_palette ?? {});
  const mainColours = (board.reception ?? []).length > 0 ? board.reception! : themeSeedPalette(themeOf(m.drafted.invite_theme)).reception;
  return (
    <MakerLogoDoor
      eventId={eventId}
      opening={opening}
      motionMark={makerProMark({ owns: ownsMotion, storeShell: proShell })}
      mainColours={mainColours}
      add={add}
    />
  );
}
