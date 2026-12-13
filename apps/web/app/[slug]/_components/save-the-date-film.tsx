'use client';

/**
 * SaveTheDateFilm — the continuous, self-playing Save-the-Date
 * "film" (PR4 content layer · 0024_Save_the_Date_Content_and_Customization_2026-06-17.md).
 *
 * Renders full-screen (fixed inset-0 z-[50]) so it sits under the RevealOverlay
 * (z-[60]). When the veil or door reveal completes, it dispatches
 * 'std-reveal-done' and the film starts playing — giving the illusion that the
 * reveal literally uncovered the film already in motion beneath it. If no
 * reveal is active the film auto-starts after a short grace period.
 *
 * The 9-beat spine (owner 2026-06-19):
 *   1 monogram · 2 names · 3 wedding date · 4 ceremony venue · 5 reception venue
 *   · 6 "we can't wait to celebrate with you" · 7 "formal invitation to follow ·
 *   arrives XXX" · 8 the couple's video (press play → FULL SCREEN on top of
 *   everything; on end it advances) OR the photo gallery · 9 add-to-calendar.
 * Beats whose data is missing (no date, one venue, no video) are simply skipped.
 *
 * Interaction (owner 2026-06-22): the film auto-plays through the text beats;
 * PRESS pauses and RELEASE continues — that's the whole interaction. No scrub,
 * no scroll, no tap-to-step, no chrome — just the texts, auto-playing.
 * The video beat plays the clip; press pauses it, release resumes.
 * Music auto-plays (the reveal-lift gesture has already unlocked audio).
 *
 * theme system: pass themeId to pick the display FONT (the 5 ids map to fonts;
 * colours come from the Step-1 background + legibility tone).
 *
 * preview mode: pass preview={true} in the builder's small phone frame —
 * disables the 'std-reveal-done' wait, audio autoplay, and the video fullscreen
 * (the video plays inline + muted so it animates in the device frame).
 */

import type * as React from 'react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { CalendarPlus, Music, Volume2, VolumeX } from 'lucide-react';
import { type StdFilmContent } from '@/lib/save-the-date-content';
import { usePrefersReducedMotion } from '@/lib/use-responsive';
import { STD_THEMES, resolveStdTheme, type StdTheme, type StdThemeId } from '@/lib/std-themes';
import { readableTextOn } from '@/lib/site-palette';
import { bespokeSvgToDataUri } from '@/lib/bespoke-monogram-shared';
import { HeroMonogram } from '@/app/_components/hero-monogram';
import { SaveFileLink } from '@/app/_components/save-file-link';
import { CoupleLogo } from '@/app/_components/couple-logo';
import { coupleLogoPlays } from '@/lib/couple-logo-plays';
import { StudioRevealPlayer, type StudioAnim } from '@/app/_components/studio-reveal-player';
import { type MonogramConfig } from '@/lib/monogram';
import type { MonogramMotionKey } from '@/lib/monogram-motion';
import { VEIL_FREE_ATTR } from '@/lib/hub-veil';
import { fitLockupScale, measureLockupInk, type LockupInk } from '@/lib/film-lockup-fit';
import { isAppleTouchDevice } from '@/lib/apple-device';
import { canRequestElementFullscreen } from '@/lib/capacitor';

/**
 * Set an <audio>/<video> volume safely. The HTML spec requires the setter to
 * THROW (`IndexSizeError`) for any value outside [0,1] — every conforming engine
 * (Blink, WebKit, Gecko) throws; none silently clamps. (Desktop Chrome didn't
 * crash here only because those sessions never produced an out-of-range value,
 * not because it clamps.) So we keep the value in range ourselves before every
 * write: clamp finite values to [0,1], and SKIP non-finite ones — a NaN/Infinity
 * (e.g. from a detached/unloaded media element, or a non-monotonic clock making
 * the fade ratio NaN) must NOT reach the setter. A bare `v<0?0:v>1?1:v` would
 * leak NaN straight through (`NaN<0` and `NaN>1` are both false), so the
 * Number.isFinite guard is load-bearing, not decorative. Skipping leaves the
 * volume untouched for that frame — inaudible, and the next frame self-corrects.
 * (Fixes the /[slug] Save-the-Date crossfade crash · Sentry 2026-06-19; the NaN
 * guard closes the residual path the first clamp left open.)
 */
function setVol(el: HTMLMediaElement | null, v: number) {
  if (!el || !Number.isFinite(v)) return;
  el.volume = v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * iOS / iPadOS (WebKit) detection. iOS treats `HTMLMediaElement.volume` as
 * read-only (system volume only) AND won't unmute a clip off a user gesture — so
 * the clip's audio can't be volume-ramped or auto-unmuted there; the video beat
 * keeps it MUTED and offers "Tap for sound" instead. We detect by platform, NOT
 * by the "write volume 0, read it back" probe: iOS can echo back the value you
 * set (looking controllable) while ignoring it for actual output — a false
 * positive that left the warm clip UNMUTED + audible ("the video music plays when
 * the veil is up"). Includes iPadOS, which reports a desktop "Macintosh" UA but is
 * touch-capable.
 */
function isIOSWebKit(): boolean {
  if (typeof navigator === 'undefined') return false;
  return isAppleTouchDevice(navigator.userAgent || '', navigator.maxTouchPoints);
}

/**
 * SILENCE a WARM (off-beat, invisible) clip, and report whether its audio can be
 * ramped in on its beat. The clip is kept PLAYING before its beat so it buffers
 * ahead — but it must be INAUDIBLE the whole time.
 *
 * We ALWAYS `muted = true`: `muted` is the only silence honored on EVERY platform.
 * `volume = 0` alone is NOT enough — iOS ignores volume writes, so an unmuted warm
 * clip plays at full volume under the soundtrack (the repeatedly-reported "video
 * music plays while the veil is up / before the video"). We set `volume = 0` too,
 * as a belt on platforms that honor it, but `muted` is the guarantee. The on-beat
 * path unmutes it again when the clip actually shows (desktop) or keeps it muted +
 * "Tap for sound" (iOS). Returns false on iOS so the beat picks that path.
 */
function silenceWarmClip(v: HTMLVideoElement): boolean {
  v.muted = true; // always — the only silence iOS honors; never leave it audible
  setVol(v, 0); // belt for platforms that honor volume
  return !isIOSWebKit();
}

type Slide = {
  key: string;
  node: ReactNode;
  dur: number;
  /** A UNIQUE entrance animation per beat (owner 2026-06-19 "a unique way to
   *  animate each information"). CSS `animation` shorthand referencing the
   *  keyframes in FILM_ANIM_CSS; replays each time the beat becomes active. */
  anim: string;
};

/**
 * Per-beat entrance keyframes — one distinct motion per piece of information so
 * each beat reveals its own way (bloom · rise · zoom · slide-in L/R · breathe ·
 * blur-in · pop · soft-rise). Injected once via a <style> tag in the film; the
 * active slide applies its `anim` inline (so it re-fires each time the beat is
 * shown). `both` fill-mode holds the final resting state.
 */
const FILM_ANIM_CSS = `
@keyframes stdBloom { from { opacity: 0; transform: scale(.62); filter: blur(6px); } to { opacity: 1; transform: scale(1); filter: blur(0); } }
@keyframes stdRise { from { opacity: 0; transform: translateY(34px); } to { opacity: 1; transform: translateY(0); } }
@keyframes stdZoom { from { opacity: 0; transform: scale(1.32); } to { opacity: 1; transform: scale(1); } }
@keyframes stdSlideL { from { opacity: 0; transform: translateX(-54px); } to { opacity: 1; transform: translateX(0); } }
@keyframes stdSlideR { from { opacity: 0; transform: translateX(54px); } to { opacity: 1; transform: translateX(0); } }
@keyframes stdBreathe { from { opacity: 0; transform: scale(1.1); } 60% { opacity: 1; } to { opacity: 1; transform: scale(1); } }
@keyframes stdBlurIn { from { opacity: 0; filter: blur(12px); letter-spacing: .12em; } to { opacity: 1; filter: blur(0); letter-spacing: normal; } }
@keyframes stdPop { from { opacity: 0; transform: scale(.88); } to { opacity: 1; transform: scale(1); } }
@keyframes stdRiseSoft { from { opacity: 0; transform: translateY(22px); } to { opacity: 1; transform: translateY(0); } }
@media (prefers-reduced-motion: reduce) {
  .std-anim { animation: none !important; }
}
`;

// The film is composed at ONE fixed logical size (a portrait "design canvas")
// and the whole stage is uniformly transform-scaled to fit the screen (owner
// 2026-06-19: "take the maximum width always without causing the texts to
// exceed both width and height, and keep everything at the same size"). So every
// element keeps its proportions and the type/monogram are sized ONCE here — no
// responsive breakpoints (which scaled in steps + fought the transform). The fit
// scale = min(containerW / BASE_W, containerH / BASE_H) — the largest scale that
// fits within BOTH dimensions, i.e. maximum size without overflowing either.
const BASE_W = 440;
const BASE_H = 780;
const FIT_MIN = 0.6;
const FIT_MAX = 2.3;
// The video↔content cross-dissolve duration (owner 2026-06-21 "smoother crossfade
// between the video and the website"). ONE value drives BOTH the audio crossfade
// (equal-power ramp) AND the full-screen clip overlay's opacity fade, so sound and
// picture dissolve together — up from the old unsynced 700ms audio / 500ms visual.
const VIDEO_FADE_MS = 850;
// Cut over to the closing screen this many seconds BEFORE the clip's true end, so
// neither its final frames NOR its trailing audio are ever shown/heard. A phone clip
// often ends on an unflattering frame + stray sound (camera lowering, a hard stop),
// and 'ended' would FREEZE that last frame for the whole VIDEO_FADE_MS dissolve. The
// cut is frame-precise (driven by requestVideoFrameCallback, see the video effect),
// so this trim lands exactly — 0.5s reliably clears the ending. (owner 2026-06-23
// "still a bit of sound from the ending … still a bit showing".) Single tunable knob.
const CLIP_TAIL_TRIM_S = 0.5;

const EASE = 'cubic-bezier(.2,.8,.2,1)';
const ANIM = {
  bloom: `stdBloom 900ms ${EASE} both`,
  rise: `stdRise 800ms ${EASE} both`,
  zoom: `stdZoom 820ms ${EASE} both`,
  slideL: `stdSlideL 820ms ${EASE} both`,
  slideR: `stdSlideR 820ms ${EASE} both`,
  breathe: `stdBreathe 1100ms ease-out both`,
  blurIn: `stdBlurIn 950ms ease-out both`,
  pop: `stdPop 700ms ${EASE} both`,
  riseSoft: `stdRiseSoft 1000ms ease-out both`,
} as const;

/**
 * The couple's ONBOARDING lockup — their chosen monogram design (bar / duo /
 * script / infinity, framed, or the initials circle) from onboarding. The film
 * renders THIS as the mark when they have NO uploaded/lab SVG (owner 2026-06-19:
 * "logo will be from the onboarding, but if they upload or use the monogram lab,
 * it will bypass the onboarding logo"). Reuses HeroMonogram — the one canonical
 * lockup renderer — so the film matches the hero/chrome/QR mark exactly.
 */
/**
 * The film's way out. A CustomEvent rather than a callback prop because the
 * film is mounted by SERVER components (SaveTheDateView ← site-body), so a
 * function cannot cross the boundary. Same pattern the Papic buy sheet already
 * uses for `papic:out-of-shots`. Exported so the listener can never drift from
 * the dispatcher.
 */
export const STD_FILM_EXIT_EVENT = 'std:film-exit';

/**
 * 👆 A PRESS IS AT LEAST 44px ON THE GLASS — WHATEVER THE STAGE'S SCALE.
 *
 * The film is drawn on a fixed BASE_W×BASE_H stage and the whole stage is
 * scaled to fit the screen (`fitScale`). On a phone that scale is BELOW one —
 * 0.85 at 375 wide, 0.73 at 320 — so a control that is 44px tall on the stage
 * was 37px on a 375 phone and 32px on a 320 one (a guest's walk 2026-10-11:
 * "See our page" measured 117×37 and 93×32). This is the height to give a
 * control ON THE STAGE so that it is 44px once scaled; on a screen that scales
 * the stage up it is simply 44.
 */
export const FILM_PRESS_PX = 44;
export function stagePressPx(fitScale: number): number {
  const scale = Number.isFinite(fitScale) && fitScale > 0 ? fitScale : 1;
  return Math.max(FILM_PRESS_PX, Math.ceil(FILM_PRESS_PX / scale));
}

/**
 * 🎬 The film has reached its CLOSE (the last beat, which holds for good). The
 * stage's Auto runner (`stage-autoplay.tsx`) listens for it to carry the stage
 * on to its next scenes — before this, nothing heard the end, so the Save the
 * Date stopped on its close and the names and entourage never followed.
 * Fired once per showing, never in the builder's preview.
 */
export const STD_FILM_CLOSE_EVENT = 'std:film-close';

export type StdLockup = {
  /** events monogram design columns (HeroMonogram reads these). */
  design: {
    monogram_style?: string | null;
    monogram_font_key?: string | null;
    monogram_frame_key?: string | null;
  };
  /** Resolved monogram config (text + colour + chosen face). */
  monogram: MonogramConfig;
};

/**
 * Override a theme's TEXT colours for legibility over a Step-1 background, while
 * keeping its accent button + display font. 'light' tone = light text (the
 * background layer has darkened the photo); 'dark' tone = dark ink (the layer
 * laid a cream wash). null → the theme's own colours, unchanged. Paired with the
 * veil in StdBackgroundLayer (lib/std-backgrounds · resolveStdLegibility).
 */
function applyTextTone(theme: StdTheme, tone: 'light' | 'dark' | null): StdTheme {
  if (!tone) return theme;
  if (tone === 'light') {
    return {
      ...theme,
      outerFg: 'text-[#fbf7f0]',
      accentText: 'text-[#fbf7f0]',
      subtleText: 'text-white/75',
      labelCls: 'font-serif text-sm uppercase tracking-[0.18em] text-white/90',
      scrubFill: 'bg-white',
    };
  }
  return {
    ...theme,
    outerFg: 'text-[#211d18]',
    accentText: 'text-[#211d18]',
    subtleText: 'text-black/65',
    labelCls: 'font-serif text-sm uppercase tracking-[0.18em] text-black/80',
    scrubFill: 'bg-black/70',
  };
}

/**
 * The film's monogram mark — the couple's actual SVG mark (uploaded / Cipher /
 * bespoke) when they have one, rendered as an inert <img> data-URI (object-
 * contain, never clipped); otherwise the typographic initials fallback. Used in
 * the opening monogram beat + the close beat so the film leads + lands on their
 * real mark, matching the reveal.
 */
function FilmMonogram({
  svg,
  text,
  sizeCls,
  textCls,
  textStyle,
  lockup,
  lockupScale,
  fitScale,
  roomW,
  animatedMonogram,
  studioAnim,
  monoReplayKey,
  tone,
  accentHex,
  active = false,
}: {
  svg?: string | null;
  text: string;
  sizeCls: string;
  textCls: string;
  /** Inline colour for the text-initials fallback — the couple's accent hex when
   *  no legibility tone is forcing light/dark text (the svg/lockup marks carry
   *  their own ink, so this only colours path 3). */
  textStyle?: React.CSSProperties;
  /** The onboarding lockup — rendered when there's no uploaded/lab SVG. */
  lockup?: StdLockup | null;
  /** The beat's designed scale for the 80px HeroMonogram so it fills this beat
   *  (the stage's transform-scale handles all responsiveness — no breakpoints).
   *  It is the CEILING: on a screen too narrow for the lockup's ink it comes down
   *  (`fitLockupScale`, B5 2026-10-19). */
  lockupScale: number;
  /** The stage's scale on this screen, and the width the film is drawn into
   *  (screen px) — what `fitLockupScale` fits the ink against. */
  fitScale: number;
  roomW: number;
  /** Paid Animated Monogram motion, or false. Truthy → the lockup animates + a
   *  bespoke mark gets a one-shot bloom entrance. */
  animatedMonogram: MonogramMotionKey | false;
  /** The bespoke-mark reveal designed in the studio panel (config.anim). When the
   *  beat shows a studio/uploaded mark + the couple owns Animated Monogram, the
   *  chosen reveal plays via StudioRevealPlayer. */
  studioAnim?: StudioAnim;
  /** Changes when the active beat changes OR the film first starts — remounts the
   *  mark so its entrance REPLAYS at the moment its beat is shown, not at load. */
  monoReplayKey: string;
  /** Legibility tone over the background — sets the visibility glow. */
  tone: 'light' | 'dark' | null;
  /** The couple's accent = the CTA BUTTON colour. The logo ink uses THIS, not the
   *  monogram's own colour (owner 2026-06-22 "the logo colour will be same as button
   *  colour … do not follow the colour from monogram. we will bypass it"). */
  accentHex: string | null;
  /** Is THIS beat the currently-shown slide? The film mounts every beat at once
   *  (inactive ones just opacity-0), so a live WebGL motion (molten) is gated to
   *  the active beat — only one molten context exists at a time; hidden beats
   *  degrade to the CSS Gold Turn. Default false → safe (no shader while hidden). */
  active?: boolean;
}) {
  // 📐 Where the lockup's ink really reaches (glyph overhang included), measured
  // once laid out and again when the couple's face finishes loading — the scale
  // below comes down only if that ink would cross the screen's edge (B5).
  const lockupRef = useRef<HTMLDivElement>(null);
  const [ink, setInk] = useState<LockupInk | null>(null);
  useEffect(() => {
    if (!lockup || svg) return;
    let live = true;
    const read = () => {
      if (!live) return;
      const next = measureLockupInk(lockupRef.current);
      if (next) setInk((was) => (was && Math.abs(was.left - next.left) < 0.5 && Math.abs(was.right - next.right) < 0.5 ? was : next));
    };
    read();
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.ready.then(read).catch(() => {});
    fonts?.addEventListener?.('loadingdone', read);
    return () => {
      live = false;
      fonts?.removeEventListener?.('loadingdone', read);
    };
  }, [lockup, svg, monoReplayKey, fitScale, roomW]);
  const shownScale = fitLockupScale(lockupScale, fitScale, roomW, ink);

  // The logo ink = the couple's ACCENT (the CTA button colour), NOT the monogram's
  // own colour (owner 2026-06-22). A soft tone-glow still lifts the mark off the
  // background so it stays legible on any background.
  const inkColor = accentHex ?? '#5C2542';
  const glow =
    tone === 'light'
      ? 'drop-shadow(0 0 11px rgba(255,255,255,0.5))'
      : tone === 'dark'
        ? 'drop-shadow(0 2px 6px rgba(0,0,0,0.32))'
        : 'drop-shadow(0 1px 3px rgba(0,0,0,0.16))';

  // 1 · BESPOKE mark (uploaded / studio) — play the reveal the couple DESIGNED in
  //     the studio "Animate the reveal" panel (handwriting/trace/droplet draw-on ·
  //     Gold Turn · Molten Gold), via StudioRevealPlayer. The film beat is the one
  //     big surface that hosts molten's live WebGL → allowWebgl={active} gates it to
  //     the visible beat (one context; hidden beats degrade to the CSS Gold Turn).
  //     Re-keyed by monoReplayKey so it replays when the beat is shown. Non-owners
  //     get the static mark. (owner 2026-06-23 unification)
  if (svg) {
    if (animatedMonogram && studioAnim) {
      return (
        <span aria-hidden className={`${sizeCls} inline-flex items-center justify-center`} style={{ filter: glow }}>
          <StudioRevealPlayer key={monoReplayKey} svg={svg} monogram={text} anim={studioAnim} allowWebgl={active} />
        </span>
      );
    }
    // ▶ Owned but no studio reveal threaded here: a MOVING layered logo still
    // plays (owner 2026-09-29, "all logos should animate if animation is
    // active"); any other mark, or a couple without the animation, is still.
    return (
      <span aria-hidden className={`${sizeCls} inline-flex items-center justify-center`} style={{ filter: glow }}>
        <CoupleLogo
          svg={svg}
          plays={coupleLogoPlays(svg, Boolean(animatedMonogram))}
          place="std-film"
          still={
            // eslint-disable-next-line @next/next/no-img-element
            <img src={bespokeSvgToDataUri(svg)} alt="" className="h-full w-full object-contain" />
          }
        />
      </span>
    );
  }
  // 2 · the couple's onboarding lockup — animate the chosen motion (the paid
  //     Animated Monogram), re-keyed so it plays once each time this beat shows.
  if (lockup) {
    // The logo uses the button/accent colour for EVERY lockup style — bypass the
    // monogram's own colour AND the design's curated ink (owner 2026-06-22) via
    // HeroMonogram's inkOverride (a plain `color` override on monogram is ignored,
    // since HeroMonogram re-resolves ink from the design columns).
    return (
      /* 📐 THE SLOT IS THE SCALED SIZE. `lockupScale` is a transform: it grows
         the ink, never the layout box, so the 80px mark kept reserving 80px while
         painting ~216px — straight over the "Save the Date" label above it (the
         label sat behind the divider rule). The outer box reserves what the mark
         will paint (`sizeCls`, the same box a bespoke mark gets), the inner one
         scales inside it. */
      <div aria-hidden data-film-lockup-slot="" className={`${sizeCls} inline-flex items-center justify-center`}>
        <div
          ref={lockupRef}
          data-film-lockup-ink=""
          className="inline-flex origin-center items-center justify-center"
          style={{ filter: glow, transform: `scale(${shownScale})` }}
        >
          <HeroMonogram
            key={monoReplayKey}
            event={lockup.design}
            monogram={lockup.monogram}
            inkOverride={inkColor}
            animatedMonogram={animatedMonogram}
            bespokeSvg={null}
          />
        </div>
      </div>
    );
  }
  // 3 · last-resort initials (safety net) — unchanged.
  return (
    <div className={textCls} style={textStyle}>
      {text}
    </div>
  );
}

export function SaveTheDateFilm({
  content,
  themeId,
  preview = false,
  fill = false,
  transparent = false,
  canExit = false,
  tone = null,
  lockup = null,
  accentHex = null,
  animatedMonogram = false,
  studioAnim,
}: {
  content: StdFilmContent;
  /** Paid Animated Monogram motion, or false. */
  animatedMonogram?: MonogramMotionKey | false;
  /** The bespoke-mark reveal designed in the studio panel — plays on the monogram
   *  beats for studio/uploaded marks (owner 2026-06-23 unification). */
  studioAnim?: StudioAnim;
  /** Theme override (the display font). Defaults to 'default' (Cormorant). */
  themeId?: StdThemeId;
  /** The film's accent colour (button + accent marks) as a `#rrggbb` hex —
   *  resolved upstream as the couple's manual override ?? their Mood-Board
   *  accent ?? brand mulberry. null → the theme's mulberry Tailwind classes
   *  (the no-hex fallback). Tailwind JIT can't emit a runtime hex, so when set
   *  it's applied as an inline style; the button text is derived contrast-safe. */
  accentHex?: string | null;
  /** The couple's onboarding lockup — the mark shown when there's no uploaded /
   *  monogram-lab SVG (content.monogramSvg). null → text-initials fallback. */
  lockup?: StdLockup | null;
  /** When true, renders as a contained phone-card (for the builder preview).
   *  When false (default), renders full-screen under the reveal overlay. */
  preview?: boolean;
  /** Preview-only: fill the parent (a device frame's screen) instead of a 9:16
   *  card — themed bg fills, portrait stage centered (mirrors the live desktop
   *  layout, so it reads right in both the iPhone and MacBook frames). */
  fill?: boolean;
  /** When true, the film's own stage background is transparent so the Step-1
   *  Background layer behind it shows through (Background replaces the theme bg;
   *  the theme still drives fonts + text/accent colours). 2026-06-19. */
  transparent?: boolean;
  /** Open browse only: offer a way out of the film once it has finished. */
  canExit?: boolean;
  /** Legibility text tone over a Step-1 background (lib/std-backgrounds ·
   *  resolveStdLegibility). 'light' = light text (on a darkened veil), 'dark' =
   *  dark text (on a cream veil), null = use the theme's own text colours. The
   *  veil itself is drawn by StdBackgroundLayer; this keeps the two paired. */
  tone?: 'light' | 'dark' | null;
}) {
  // Honor the OS "reduce motion" setting (SSR-safe, live-updates). When ON we
  // strip the JS-driven motion — RAF auto-advance, music fade ramp, and video/
  // audio autoplay — but NEVER the result: every completion callback still fires
  // and the film still lands on its closing card. React-level branches read this
  // directly; loops (RAF / the video effect) close over `reducedMotionRef` since a
  // hook can't be called inside a frame callback.
  const reducedMotion = usePrefersReducedMotion();
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const base = STD_THEMES.find((t) => t.id === resolveStdTheme(themeId)) ?? STD_THEMES[0]!;
  // When a background sets a tone, override the theme's TEXT colours (not the
  // accent button / font) so names + dates always read; otherwise use the theme.
  const theme = applyTextTone(base, tone);
  const outerBgCls = transparent ? 'bg-transparent' : theme.outerBg;
  const LABEL = theme.labelCls;

  // Accent — the couple's colour for the CTA button + accent marks. The BUTTON
  // always uses the accent (solid fill; its text is derived contrast-safe), so
  // it stays on-brand on any background. The accent MARKS (beat-1 divider +
  // the text-initials fallback) take the accent ONLY when no legibility tone is
  // active — with a photo background + tone, tone wins for readability. When
  // accentHex is null we keep the theme's mulberry Tailwind classes.
  const accentBtnCls = accentHex ? '' : `${theme.accentBg} ${theme.accentFgOnBg}`;
  const accentBtnStyle: React.CSSProperties | undefined = accentHex
    ? { backgroundColor: accentHex, color: readableTextOn(accentHex) }
    : undefined;
  const accentMarkHex = accentHex && tone === null ? accentHex : null;
  const accentMarkStyle: React.CSSProperties | undefined = accentMarkHex
    ? { color: accentMarkHex }
    : undefined;
  const accentMarkCls = accentMarkHex ? '' : theme.accentText;
  const dividerCls = accentMarkHex ? '' : theme.scrubFill;
  const dividerStyle: React.CSSProperties | undefined = accentMarkHex
    ? { backgroundColor: accentMarkHex }
    : undefined;

  // The couple's uploaded video plays as beat 8: pressed it goes FULL SCREEN on
  // top of everything (never auto-plays inline); on end the film advances to the
  // calendar close. Declared above the slides so the beat can bind the ref; the
  // play handler + end/fullscreen wiring live in the effect below.
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const hasVideo = Boolean(content.videoUrl);
  // The video's poster still — present ONLY in "fit to screen" mode (resolved
  // upstream when std_media.fit === 'fit'), where it fills the letterbox bars with
  // a BLURRED IMAGE behind the object-contain clip. A still (not a 2nd <video>)
  // because iOS plays one video at a time, so a video backdrop stayed BLACK on
  // iPhone (owner 2026-06-21). Absent — "fill", the DEFAULT — means the clip is
  // object-cover, edge-to-edge (a slight crop, never black bars).
  const videoPosterUrl = content.videoPosterUrl ?? null;
  // "Was on the video beat last render" — so the orchestration resets the clip
  // to its start (and silences it for the fade-up) only when the guest FIRST
  // reaches the video beat, not on every re-render while it plays.
  const prevOnVideoRef = useRef(false);

  // Active beat + "film has started" — declared ABOVE the slides so each beat's
  // node can key its monogram on `monoReplayKey`. That key changes when the
  // active beat changes OR when the film first starts (reveal-done), so the
  // opening Animated-Monogram REMOUNTS — and its one-shot entrance REPLAYS — at
  // the moment its beat is actually shown, not back at page-load under the veil.
  const [idx, setIdx] = useState(0);
  const [started, setStarted] = useState(false); // flips true when the film first starts (reveal-done) so the opening monogram replays when it's actually shown
  const monoReplayKey = String(idx) + '-' + String(started);

  // The stage's scale on this screen (measured below, where the stage is laid out). Declared HERE because the
  // closing beat's "See our page" — built into the slides just under this line — sizes its press by it.
  const [fitScale, setFitScale] = useState(1);
  // …and the width it is drawn into (screen px; 0 until measured). The monogram beats fit their lockup's ink to it.
  const [roomW, setRoomW] = useState(0);
  const slides: Slide[] = [];

  // 1 — monogram / logo
  slides.push({
    key: 'monogram',
    // The Animated Monogram's lockup/bloom entrance runs ~2.5s; give beat 1 room
    // to play it fully then dwell before advancing. Static mark keeps the 4s beat.
    dur: animatedMonogram ? 6500 : 4000,
    anim: ANIM.bloom,
    node: (
      <div className="flex flex-col items-center gap-3">
        <p className={LABEL}>Save the Date</p>
        <FilmMonogram
          svg={content.monogramSvg}
          text={content.monogram}
          lockup={lockup}
          lockupScale={2.7}
          fitScale={fitScale}
          roomW={roomW}
          sizeCls="h-[13.5rem] w-[13.5rem]"
          textCls={`${theme.fontCls} text-7xl font-medium ${accentMarkCls}`}
          textStyle={accentMarkStyle}
          animatedMonogram={animatedMonogram}
          studioAnim={studioAnim}
          monoReplayKey={monoReplayKey}
          tone={tone}
          accentHex={accentHex}
          active={idx === 0}
        />
        <div className={`h-px w-10 ${dividerCls} opacity-40`} style={dividerStyle} />
      </div>
    ),
  });

  // 2 — names
  slides.push({
    key: 'names',
    dur: 4200,
    anim: ANIM.rise,
    node: (
      <div className="flex flex-col items-center gap-3 text-center">
        <p className={LABEL}>Together with their families</p>
        <h1 className={`${theme.fontCls} text-6xl font-medium italic tracking-tight`}>
          {content.names}
        </h1>
        <p className={`${theme.fontCls} text-xl italic ${theme.subtleText}`}>are getting married</p>
      </div>
    ),
  });

  // 3 — wedding date (no add-to-calendar here — that's the closing beat)
  if (content.dateBig || content.dateLabel) {
    slides.push({
      key: 'date',
      dur: 4800,
      anim: ANIM.zoom,
      node: (
        <div className="flex flex-col items-center gap-4 text-center">
          <p className={LABEL}>Mark your calendars</p>
          {/* ONE date (owner 2026-06-19 "date showed twice"): the long-form is
              the hero; the compact MM.DD.YY is only a fallback when there's no
              long form. */}
          {content.dateLabel ? (
            <div className={`${theme.fontCls} text-6xl font-medium tracking-tight`}>
              {content.dateLabel}
            </div>
          ) : content.dateBig ? (
            <div className={`${theme.fontCls} text-7xl font-medium tracking-tight`}>
              {content.dateBig}
            </div>
          ) : null}
        </div>
      ),
    });
  }

  // 4 — ceremony venue (shown only when the finalized ceremony booking resolved)
  if (content.ceremonyVenue) {
    slides.push({
      key: 'ceremony',
      dur: 4200,
      anim: ANIM.slideL,
      node: (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className={LABEL}>The ceremony</p>
          <p className={`${theme.fontCls} text-xl italic ${theme.subtleText}`}>We&rsquo;ll exchange our vows at</p>
          <h2 className={`${theme.fontCls} text-5xl font-medium`}>{content.ceremonyVenue}</h2>
        </div>
      ),
    });
  }

  // 5 — reception venue ("and we'll celebrate together at …")
  if (content.receptionVenue) {
    slides.push({
      key: 'reception',
      dur: 4200,
      anim: ANIM.slideR,
      node: (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className={LABEL}>The event</p>
          <p className={`${theme.fontCls} text-xl italic ${theme.subtleText}`}>And we&rsquo;ll celebrate together at</p>
          <h2 className={`${theme.fontCls} text-5xl font-medium`}>{content.receptionVenue}</h2>
          {content.receptionCity ? (
            <p className={`${theme.fontCls} text-xl italic ${theme.subtleText}`}>{content.receptionCity}</p>
          ) : null}
        </div>
      ),
    });
  }

  // 6 — the closing sentiment
  const sentimentIdx = slides.length; // this beat's slide index (gates molten WebGL to the active beat)
  slides.push({
    key: 'sentiment',
    dur: 4600,
    anim: ANIM.breathe,
    node: (
      <div className="flex flex-col items-center gap-3 text-center">
        <FilmMonogram
          svg={content.monogramSvg}
          text={content.monogram}
          lockup={lockup}
          lockupScale={1.35}
          fitScale={fitScale}
          roomW={roomW}
          sizeCls="h-24 w-24"
          textCls={`${theme.fontCls} text-3xl font-medium ${accentMarkCls}`}
          textStyle={accentMarkStyle}
          animatedMonogram={animatedMonogram}
          studioAnim={studioAnim}
          monoReplayKey={monoReplayKey}
          tone={tone}
          accentHex={accentHex}
          active={idx === sentimentIdx}
        />
        <p className={`${theme.fontCls} text-4xl font-medium italic leading-tight`}>
          We can&rsquo;t wait to
          <br />
          celebrate with you
        </p>
      </div>
    ),
  });

  // 7 — formal invitation to follow · arrives XXX
  slides.push({
    key: 'invitation',
    dur: 4400,
    anim: ANIM.blurIn,
    node: (
      <div className="flex flex-col items-center gap-3 text-center">
        <p className={LABEL}>Formal invitation to follow</p>
        {content.launchLabel ? (
          <p className={`${theme.fontCls} text-4xl font-medium italic`}>
            Arrives {content.launchLabel}
          </p>
        ) : (
          <p className={`${theme.fontCls} text-2xl italic ${theme.subtleText}`}>
            Watch your inbox
          </p>
        )}
      </div>
    ),
  });

  // 8 — the couple's video (AUTOPLAYS inline) OR the photo gallery
  if (hasVideo) {
    // The video beat holds (dur Infinity) — it AUTOPLAYS (owner 2026-06-19 "the
    // video should autoplay, no more clicking") and plays FULL SCREEN, on top of
    // everything (owner 2026-06-19 "why is the video not full screen"). On the
    // live page the actual <video> is the full-screen overlay rendered in the
    // return below (videoElRef binds there); this beat just holds the label
    // beneath it. In the builder preview the video plays INLINE in the device
    // frame instead (a fixed overlay would escape the frame). It crossfades the
    // soundtrack + advances to the calendar close on its natural end.
    slides.push({
      key: 'video',
      dur: Infinity,
      anim: ANIM.pop,
      node: preview ? (
        <div className="flex w-full max-w-sm flex-col items-center gap-4">
          <p className={LABEL}>Watch our story</p>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption -- couple-uploaded keepsake clip, no caption track */}
          <video
            ref={videoElRef}
            {...{ [VEIL_FREE_ATTR]: '' }}
            src={content.videoUrl ?? undefined}
            playsInline
            preload="auto"
            // Reduced motion: don't autoplay the preview clip either — surface
            // native controls so it's playable on demand, not a frozen frame.
            controls={reducedMotion}
            className="max-h-[520px] w-full rounded-2xl object-contain shadow-lg"
          />
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3">
          <p className={LABEL}>Watch our story</p>
        </div>
      ),
    });
  } else if (content.gallery && content.gallery.length > 0) {
    slides.push({
      key: 'gallery',
      dur: 6500,
      anim: ANIM.zoom,
      node: (
        <div className="flex w-full max-w-xs flex-col items-center gap-3">
          <p className={LABEL}>Until then</p>
          <div className="grid w-full grid-cols-3 gap-1.5">
            {content.gallery.slice(0, 6).map((src, i) => (
              // Presigned URL — raw <img> (next/image would cache the expiry).
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={i}
                src={src}
                alt=""
                loading="lazy"
                className="aspect-square w-full rounded-lg object-cover"
              />
            ))}
          </div>
        </div>
      ),
    });
  }

  // 9 — add to calendar (terminal beat; holds indefinitely). The ICS / Google
  // link carries both the wedding date and the invitation-launch reminder.
  const closeIdx = slides.length; // this beat's slide index (gates molten WebGL to the active beat)
  slides.push({
    key: 'close',
    dur: Infinity,
    anim: ANIM.riseSoft,
    node: (
      <div className="flex flex-col items-center gap-4 text-center">
        <FilmMonogram
          svg={content.monogramSvg}
          text={content.monogram}
          lockup={lockup}
          lockupScale={1.65}
          fitScale={fitScale}
          roomW={roomW}
          sizeCls="h-36 w-36"
          textCls={`${theme.fontCls} text-4xl font-medium ${accentMarkCls}`}
          textStyle={accentMarkStyle}
          animatedMonogram={animatedMonogram}
          studioAnim={studioAnim}
          monoReplayKey={monoReplayKey}
          tone={tone}
          accentHex={accentHex}
          active={idx === closeIdx}
        />
        <p className={LABEL}>Save the date</p>
        {content.dateLabel ? (
          <p className={`${theme.fontCls} text-3xl font-medium italic leading-tight`}>
            {content.dateLabel}
          </p>
        ) : null}
        {/* ⌨️ BOTH CONTROLS IN THIS BEAT WAIT FOR THIS BEAT — see the rule below.
            `idx === closeIdx` is a real mount condition, not a style: every beat
            node is mounted for the whole film behind `pointer-events-none` +
            `aria-hidden`, and NEITHER removes an element from the tab order. A
            control merely *rendered inside* this beat is Tab-reachable from
            frame one — under the veil, before the music, the clip or the gallery
            have played.

            🔴 THAT RULE WAS WRITTEN FOR THE WAY OUT AND NOT APPLIED TO ITS
            NEIGHBOUR. This anchor was gated on the LINK EXISTING and nothing
            else, so it was reachable from frame one while the "See our page"
            button eight lines below it — under a comment stating this exact
            hazard — was correctly gated. MEASURED ON THE LIVE PRODUCTION BUILD
            2026-08-24, before any veil lift: inside an `aria-hidden` beat,
            non-zero size, `tabIndex >= 0`. Keyboard-reachable.

            🔑 THE COMMENT SAT BETWEEN THE TWO BLOCKS, ATTACHED TO THE ONE THAT
            OBEYED IT — so a reader met the unprotected control first and the
            rule second. It is moved ABOVE both, because the rule is about the
            BEAT, not about either button.

            ⚠ The persistent "Add to calendar" chip in the film's chrome is a
            DIFFERENT control and is deliberately NOT gated this way: it is
            gated on `started`, so a guest who leaves early can still take the
            date. This one is the finale, and a finale that is reachable before
            the film has played is not a finale. */}
        {(content.icsHref || content.gcalUrl) && idx === closeIdx ? (
          <div className="mt-1" onClick={(e) => e.stopPropagation()}>
            {content.icsHref ? (
              <SaveFileLink
                href={content.icsHref}
                filename={content.icsFilename}
                className={`inline-flex items-center gap-2 rounded-full ${accentBtnCls} px-6 py-3 text-base font-semibold shadow`}
                style={accentBtnStyle}
              >
                Add to calendar
              </SaveFileLink>
            ) : (
              <a
                href={content.gcalUrl ?? '#'}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-2 rounded-full ${accentBtnCls} px-6 py-3 text-base font-semibold shadow`}
                style={accentBtnStyle}
              >
                Add to calendar
              </a>
            )}
          </div>
        ) : null}
        {/* THE WAY OUT — open browse only, and ONLY once this beat is ACTIVE,
            for the reason stated above. */}
        {canExit && idx === closeIdx ? (
          <div className="mt-5" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent(STD_FILM_EXIT_EVENT))}
              className={`inline-flex items-center gap-1.5 rounded-full border px-5 py-2.5 text-sm font-medium opacity-80 transition-opacity hover:opacity-100 ${theme.outerFg}`}
              style={{ borderColor: 'currentColor', minHeight: stagePressPx(fitScale) }}
            >
              See our page
              <span aria-hidden>↓</span>
            </button>
          </div>
        ) : null}
      </div>
    ),
  });

  const N = slides.length;
  const videoSlideIndex = hasVideo ? slides.findIndex((s) => s.key === 'video') : -1;
  // (idx + started declared above the slides so each monogram beat can key on monoReplayKey.)
  const [playing, setPlaying] = useState(false); // starts paused; unblocks on reveal-done
  const [muted, setMuted] = useState(false);
  // The autoplay policy forced the couple's clip to play MUTED (no recent user
  // gesture by the time the film reaches the video beat — see the video effect).
  // The clip still plays + advances; this just surfaces a one-tap "Tap for sound"
  // control over it so the guest CAN hear the couple's own audio if they want.
  const [videoSoundBlocked, setVideoSoundBlocked] = useState(false);
  // The clip is kept WARM (playing/looping, hidden) before its beat, so it sits at
  // a random MIDDLE frame. Don't reveal the full-screen clip overlay until it has
  // SEEKED back to frame 0 at its beat — otherwise the crossfade shows ~1s of a
  // mid-clip frame before it jumps to the top (owner 2026-06-22). The website/film
  // stays visible through the brief seek, then the clip crossfades in from frame 0.
  const [clipReady, setClipReady] = useState(false);
  // One-time "press & hold to pause" hint (shown a beat after the film starts,
  // then fades for good). The film has no transport chrome, so this is the lone
  // cue that a guest can hold to linger on a beat. Set by start(); see render.
  const [showHoldHint, setShowHoldHint] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  // Fallback timer to reveal the clip even if its 'seeked' never fires.
  const clipRevealTimerRef = useRef(0);
  const idxRef = useRef(0);
  const playingRef = useRef(false);
  const startRef = useRef(0);
  const pauseAtRef = useRef(0);
  const goRef = useRef<(j: number) => void>(() => {});
  // Latest video-slide index for the gesture guards + the video effect (which
  // close over once-built effects).
  const videoSlideIdxRef = useRef(-1);
  videoSlideIdxRef.current = videoSlideIndex;
  // The music↔video crossfade RAF id, held in a ref so the "Tap for sound"
  // handler (outside the effect) can cancel an in-flight fade before it unmutes.
  const videoFadeRef = useRef(0);
  // Whether the clip <video>'s volume is programmatically controllable. iOS Safari
  // ignores volume writes (system volume only) → false; detected during warm-play
  // (silenceWarmClip) and read by the video beat to choose the audio path: a
  // smooth crossfade where volume works (desktop/Android), or the muted + "Tap for
  // sound" fallback where it doesn't (iOS). null until first detected.
  const videoVolCtlRef = useRef<boolean | null>(null);

  // Uniform fit-to-screen scale (owner 2026-06-19). The container is measured;
  // the BASE_W×BASE_H stage is transform-scaled by `fitScale` to the largest
  // size that fits within both dimensions, keeping every element proportional.
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (cw < 2 || ch < 2) return;
      const s = Math.min(cw / BASE_W, ch / BASE_H);
      setFitScale(Math.max(FIT_MIN, Math.min(FIT_MAX, s)));
      setRoomW(cw);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // When does the content start advancing?
  // - Preview: immediately.
  // - A reveal IS active: ONLY once the veil/door is fully lifted ('std-reveal-
  //   done'). The content must NOT play under the veil (owner 2026-06-19) — so
  //   there's no early timer here. (If the reveal can't run — e.g. WebGL fails —
  //   veil-reveal fires 'std-reveal-done' itself, so we never hang.)
  // - No reveal: start after a short grace.
  // The reveal sets window.__stdRevealActive when it will show; we read it after
  // a tick so the reveal has mounted.
  useEffect(() => {
    if (preview) {
      playingRef.current = true;
      setPlaying(true);
      setStarted(true);
      startRef.current = performance.now();
      return;
    }
    const start = () => {
      if (playingRef.current) return;
      playingRef.current = true;
      setPlaying(true);
      setStarted(true);
      startRef.current = performance.now();
      if (!muted && audioRef.current) audioRef.current.play().catch(() => {});
      // One-time "press & hold to pause" cue — a beat after the film begins, then
      // it fades for good (start() is one-time-guarded above). The film has no
      // other chrome, so this is the lone hint that a guest can hold to linger.
      window.setTimeout(() => setShowHoldHint(true), 1600);
      window.setTimeout(() => setShowHoldHint(false), 6400);
    };
    window.addEventListener('std-reveal-done', start, { once: true });
    // No-reveal path only: start after a grace once we know no reveal armed.
    const graceStart = window.setTimeout(() => {
      const revealActive = (window as Window & { __stdRevealActive?: boolean }).__stdRevealActive;
      if (!revealActive) start();
    }, 700);
    return () => {
      window.removeEventListener('std-reveal-done', start);
      clearTimeout(graceStart);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);

  // TRUE only while the one-time 1s ENTRANCE fade-in is in flight, so the video
  // effect's crossfade leaves the music volume alone and the entrance owns it.
  const musicEnteringRef = useRef(false);
  // One-shot guard so the entrance fade runs exactly once.
  const musicEnteredRef = useRef(false);

  // 1-SECOND MUSIC FADE-IN — runs the moment the film starts (the veil lift /
  // `started`), INDEPENDENT of whether the film has a video beat. (The earlier
  // version lived inside the video effect, which early-returns when there's no
  // video — so a music-only / photo-gallery Save-the-Date had its soundtrack
  // primed to volume 0 and never ramped back up = silent on desktop. This effect
  // fixes that.) element.volume ramp works on desktop/Android; iOS locks volume
  // (system-only) so there it just starts cleanly at the lift (no gradual ramp) —
  // and since iOS ignores the volume-0 prime too, the music is never stuck silent.
  useEffect(() => {
    if (!started || preview || muted || musicEnteredRef.current) return;
    const a = audioRef.current;
    if (!a) return;
    musicEnteredRef.current = true;
    // Reduced motion: no gradual fade ramp — the soundtrack just comes up at full
    // volume immediately (the music itself still plays; only the volume animation
    // is removed). Skip the RAF entirely so no frame loop runs.
    if (reducedMotion) {
      setVol(a, 1);
      return;
    }
    musicEnteringRef.current = true;
    const FADE_MS = 1000;
    const t0 = performance.now();
    setVol(a, 0);
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / FADE_MS);
      setVol(a, p * p); // ease-in for a gentle, natural entrance
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setVol(a, 1);
        musicEnteringRef.current = false;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      musicEnteringRef.current = false;
    };
  }, [started, preview, muted, reducedMotion]);

  // RAF player — advances timed slides. The video beat (dur Infinity) holds on
  // a timer; it autoplays and the video effect advances it on 'ended'.
  const closedRef = useRef(false);
  useEffect(() => {
    let raf = 0;
    const go = (j: number) => {
      const k = Math.max(0, Math.min(N - 1, j));
      idxRef.current = k;
      setIdx(k);
      startRef.current = performance.now();
      if (k === N - 1 && N > 1 && !preview && !closedRef.current) {
        closedRef.current = true;
        window.dispatchEvent(new CustomEvent(STD_FILM_CLOSE_EVENT));
      }
    };
    goRef.current = go;

    const loop = (now: number) => {
      // Reduced motion: never auto-advance timed beats — the guest steps through
      // them manually (a press advances one beat; see onPointerDown). The loop
      // itself keeps running but takes no action, so the film waits on each beat
      // instead of running its own clock.
      if (playingRef.current && !reducedMotionRef.current) {
        const dur = slides[idxRef.current]?.dur ?? 4000;
        if (dur !== Infinity && now - startRef.current >= dur) {
          go(idxRef.current + 1);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [N]);

  // Video beat — AUTOPLAY + audio CROSSFADE (owner 2026-06-19). The video plays
  // by itself when its beat is active — with sound when the page still has user
  // activation, else muted (the fallback below keeps it from hanging). The
  // soundtrack CROSSFADES to the video's audio as it
  // plays, then crossfades back to the music when the film returns to the
  // closing screen. On the video's natural end the film advances to the calendar
  // close. The whole experience is already full screen (Fullscreen API on the
  // reveal-lift), so the video plays inline within it.
  useEffect(() => {
    const v = videoElRef.current;
    if (videoSlideIndex < 0 || !v) return;
    const a = audioRef.current;
    const onVideo = idx === videoSlideIndex;

    // Gentle ~700ms audio dissolve between the music and the video. When the
    // music fades to 0 (entering the video) it then PAUSES, so it HOLDS its
    // position and resumes from there afterwards — it must never restart from
    // the beginning (owner 2026-06-19), which a still-playing `loop`-ed track
    // would do by looping back to 0 during a long clip.
    const crossfade = (musicTo: number, videoTo: number, pauseMusicAtEnd = false, durMs = VIDEO_FADE_MS) => {
      cancelAnimationFrame(videoFadeRef.current);
      const m0 = a?.volume ?? 1;
      const v0 = v.volume;
      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / durMs);
        // Equal-power crossfade: the channel fading OUT follows cos, fading IN
        // follows sin (cos²+sin²=1), so perceived loudness stays CONSTANT — no
        // mid-dissolve dip a linear amplitude ramp has — and the ramp eases in/out
        // rather than a linear ramp's abrupt onset/offset.
        const fadeOut = Math.cos((p * Math.PI) / 2); // 1 → 0
        const fadeIn = Math.sin((p * Math.PI) / 2); // 0 → 1
        // While the dedicated 1s ENTRANCE fade owns the music (musicEnteringRef),
        // don't let this crossfade also write the music volume — they'd fight and
        // the 850ms ramp would win, collapsing the 1s entrance to a fast rise.
        if (!musicEnteringRef.current) {
          setVol(a, musicTo <= m0 ? musicTo + (m0 - musicTo) * fadeOut : m0 + (musicTo - m0) * fadeIn);
        }
        setVol(v, videoTo <= v0 ? videoTo + (v0 - videoTo) * fadeOut : v0 + (videoTo - v0) * fadeIn);
        if (p < 1) {
          videoFadeRef.current = requestAnimationFrame(tick);
        } else if (pauseMusicAtEnd && a) {
          a.pause(); // hold the song's position; it resumes here after the video
        }
      };
      videoFadeRef.current = requestAnimationFrame(tick);
    };

    if (reducedMotionRef.current) {
      // Reduced motion: never AUTOPLAY the clip and never warm it / crossfade audio.
      // The clip sits paused on its first frame with native <controls> (added in the
      // render below), so the guest chooses to play it. No music duck, no seek-RAF,
      // no opacity crossfade. We still reveal the overlay on-beat (clipReady) so the
      // poster/first frame is visible, and the 'ended'/tail-cut/'error' listeners
      // below stay attached — so if the guest DOES play it through, the film still
      // advances to the closing card (the flow completes). Off-beat we just pause it.
      v.loop = false;
      v.muted = muted || preview;
      if (onVideo) {
        setClipReady(true);
        setVideoSoundBlocked(false);
      } else {
        v.pause();
      }
      prevOnVideoRef.current = onVideo;
      const onEndedR = () => {
        if (idxRef.current === videoSlideIdxRef.current) goRef.current(videoSlideIdxRef.current + 1);
      };
      const onTimeUpdateR = () => {
        if (idxRef.current !== videoSlideIdxRef.current) return;
        const d = v.duration;
        if (Number.isFinite(d) && d > 1 && d - v.currentTime <= CLIP_TAIL_TRIM_S) {
          v.removeEventListener('timeupdate', onTimeUpdateR);
          goRef.current(videoSlideIdxRef.current + 1);
        }
      };
      const onErrorR = () => {
        if (idxRef.current === videoSlideIdxRef.current) goRef.current(videoSlideIdxRef.current + 1);
      };
      v.addEventListener('ended', onEndedR);
      v.addEventListener('error', onErrorR);
      v.addEventListener('timeupdate', onTimeUpdateR);
      return () => {
        v.removeEventListener('ended', onEndedR);
        v.removeEventListener('error', onErrorR);
        v.removeEventListener('timeupdate', onTimeUpdateR);
      };
    }

    if (onVideo) {
      if (!prevOnVideoRef.current) {
        v.loop = false; // was looping while warm — let it END so the film advances
        setVideoSoundBlocked(false); // fresh beat — the catch below re-flags if blocked
        // The warm clip is at a random MIDDLE frame. Seek to the TOP and keep the
        // overlay HIDDEN until the frame ACTUALLY ON SCREEN is the start — so the
        // crossfade always reveals frame 0, never a stray mid-clip frame.
        //
        // We gate on requestVideoFrameCallback (the PRESENTED frame's mediaTime),
        // NOT 'seeked'. 'seeked' fires when the seek operation completes, but the
        // compositor can still paint the OLD frame for a tick afterwards — that one
        // leaked tick is the "I still see a bit before it starts from the beginning"
        // the owner reported. rVFC only fires once a real frame is composited, and we
        // wait until that frame is at the very start before revealing. The clip keeps
        // PLAYING throughout (never paused), so iPhone audio + buffering are untouched.
        setClipReady(false);
        const reveal = () => {
          if (clipRevealTimerRef.current) { clearTimeout(clipRevealTimerRef.current); clipRevealTimerRef.current = 0; }
          setClipReady(true);
        };
        try { v.currentTime = 0; } catch { /* not seekable yet — plays from 0 anyway */ }
        const rv = v as HTMLVideoElement & {
          requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number;
        };
        if (typeof rv.requestVideoFrameCallback === 'function') {
          // ONE per-frame loop owns both ends of the clip, frame-precise:
          //  • REVEAL once the presented frame is at the START (no leaked mid-clip frame).
          //  • CUT to the close once the presented frame is within CLIP_TAIL_TRIM_S of the
          //    END, so the clip's final frames AND its trailing audio are never shown/heard.
          // (The 'timeupdate' tail-cut below only ticks ~4×/s, so its cut point was sloppy —
          // the "shorter but still a bit" the owner reported; this is exact.)
          let revealed = false;
          const onFrame = (_now: number, meta: { mediaTime: number }) => {
            if (idxRef.current !== videoSlideIdxRef.current) return; // left the beat → stop
            if (!revealed && meta.mediaTime <= 0.08) { reveal(); revealed = true; }
            const d = v.duration;
            if (Number.isFinite(d) && d > 1 && d - meta.mediaTime <= CLIP_TAIL_TRIM_S) {
              goRef.current(videoSlideIdxRef.current + 1); // cut before the ending
              return; // advancing → stop the loop (off-beat branch pauses the clip)
            }
            rv.requestVideoFrameCallback!(onFrame);
          };
          rv.requestVideoFrameCallback(onFrame);
        } else {
          v.addEventListener('seeked', reveal, { once: true }); // older browsers
        }
        clipRevealTimerRef.current = window.setTimeout(reveal, 1200); // last-resort safety
        setVol(v, 0); // start silent, fade up
      }
      // iOS Safari can't RAMP volume (system-volume only), so there's no SMOOTH
      // crossfade here — but the clip's audio still TAKES OVER. The clip has been
      // kept WARM (playing) from the lift gesture, so it can be UNMUTED off-gesture
      // — the exact mechanism that now auto-plays the soundtrack on iOS (#2077). So
      // unmute the clip and HARD-DUCK the soundtrack (pause it now — a volume ramp
      // is a no-op on iOS and would leave both audible for ~700ms). No "Tap for
      // sound": the clip carries its own audio the instant its beat arrives, and
      // the off-beat branch resumes the music after the clip. (controllable===null,
      // i.e. warm-play never ran, falls to the crossfade path below whose catch
      // still surfaces "Tap for sound" if a fresh unmuted play() is truly blocked.)
      if (playing && !preview && !muted && videoVolCtlRef.current === false) {
        v.muted = false; // active warm clip → off-gesture unmute is honored on iOS
        setVol(v, 1); // no-op on iOS (read-only volume); desktop never reaches here
        v.play().catch(() => {
          if (idxRef.current === videoSlideIdxRef.current) goRef.current(videoSlideIdxRef.current + 1);
        });
        setVideoSoundBlocked(false); // clip carries its own audio now — no tap needed
        if (a) a.pause(); // hard-duck the soundtrack; off-beat branch resumes it after
      } else {
        v.muted = muted || preview;
        if (playing) {
          // Autoplay-with-SOUND needs recent user activation. By the time the film
          // auto-advances into this beat (~30s of text beats after the reveal-lift),
          // that activation is gone — and on iOS Safari a play() fired outside a
          // gesture handler is blocked regardless. The no-reveal grace path and an
          // auto-completing reveal never had a gesture at all. So an UNMUTED play()
          // REJECTS; because the beat holds on dur:Infinity and ONLY 'ended'
          // advances it, the film would HANG on the frozen first frame forever —
          // the reported "hangs in the center even on strong internet" (it's the
          // autoplay policy, not buffering). MUTED autoplay is always permitted, so
          // on rejection retry muted: the clip plays, fires 'ended', and the film
          // advances. We keep the soundtrack playing under the now-silent clip so
          // the beat isn't dead air.
          const attempt = v.play();
          if (attempt && typeof attempt.then === 'function') {
            attempt.catch(() => {
              v.muted = true;
              // Surface the one-tap "Tap for sound" control (a gesture CAN unmute) —
              // unless the guest has globally muted, in which case they want silence.
              if (!muted) setVideoSoundBlocked(true);
              v.play().catch(() => {
                // Even muted playback failed (decode/network) — don't strand the
                // guest on the Infinity beat; advance to the closing screen.
                if (idxRef.current === videoSlideIdxRef.current) {
                  goRef.current(videoSlideIdxRef.current + 1);
                }
              });
              if (a && content.musicUrl && !muted) {
                a.play().catch(() => {});
                crossfade(1, 0); // undo the duck — keep the music as the beat's audio
              }
            });
          }
        } else {
          v.pause();
        }
        crossfade(0, 1, true); // music fades out → PAUSES (holds position); video fades in
      }
    } else {
      // Off the video beat the clip must be SILENT. It's kept WARM (playing,
      // looping, invisible) BEFORE its beat so it buffers ahead — but ALWAYS muted
      // (silenceWarmClip): `muted` is the only silence iOS honors, so the warm clip
      // never plays audibly under the soundtrack ("video music plays while the veil
      // is up"). `v.muted = true` here too, every off-beat run, so an unmute left
      // over from an on-beat "Tap for sound" can't replay its audio on a later tap.
      v.muted = true;
      // Resume the music FROM WHERE IT PAUSED — play() never resets currentTime,
      // and we never touch a.currentTime, so it continues, never restarts.
      if (content.musicUrl && a && !preview && playing && !muted) {
        a.play().catch(() => {});
      }
      // Video fades out, music fades back up (the snappy VIDEO_FADE_MS used for
      // video↔music transitions). The one-time 1s ENTRANCE fade is owned by the
      // dedicated `started` effect above (which runs even with no video beat), and
      // while it's in flight the crossfade leaves the music alone (musicEnteringRef).
      crossfade(1, 0);
      // Keep the clip WARM (playing, MUTED) BEFORE its beat so it buffers; PAUSE it
      // once we're PAST the beat (clip done) or sound is globally off.
      if (idxRef.current > videoSlideIdxRef.current || muted || preview) {
        v.pause();
      } else if (v.paused) {
        // RE-WARM if a prior mute or off-beat pause left the clip paused before its
        // beat — restart it silent + looping so its audio is ready to ramp on the
        // beat. Best-effort: succeeds on desktop/Android; iOS off-gesture rejects →
        // the beat's own "Tap for sound" fallback still holds (no hang).
        // silenceWarmClip mutes the clip outright where volume:0 is ignored (iOS),
        // so it never plays audibly under the soundtrack while invisible.
        v.loop = true;
        videoVolCtlRef.current = silenceWarmClip(v);
        v.play().catch(() => {});
      }
    }
    prevOnVideoRef.current = onVideo;

    // Natural end → return to the closing screen (the crossfade-back fires there).
    // Guard like onError below: ONLY the clip's own beat may advance on 'ended'.
    // Warm-play sets loop=false on the beat, but the clip can still be playing
    // off-beat — its natural end must NOT yank the film forward from a text beat.
    const onEnded = () => {
      if (idxRef.current === videoSlideIdxRef.current) goRef.current(videoSlideIdxRef.current + 1);
    };
    // CUT EARLY (FALLBACK): on browsers without requestVideoFrameCallback, advance to
    // the close ~CLIP_TAIL_TRIM_S before the clip's true end so its ending isn't
    // held/heard. On rVFC browsers the frame-precise loop above already does this
    // (and fires first); this 'timeupdate' path only ticks ~4×/s so it's the coarse
    // fallback. Guarded to the clip's own beat; harmless if the rVFC loop wins (the
    // idx check short-circuits). 'ended' below is the last fallback for short clips.
    const onTimeUpdate = () => {
      if (idxRef.current !== videoSlideIdxRef.current) return;
      const d = v.duration;
      if (Number.isFinite(d) && d > 1 && d - v.currentTime <= CLIP_TAIL_TRIM_S) {
        v.removeEventListener('timeupdate', onTimeUpdate);
        goRef.current(videoSlideIdxRef.current + 1);
      }
    };
    // A mid-play decode/network error must NOT strand the film on the Infinity
    // video beat either — advance, but ONLY while this beat is active (the clip
    // preloads from mount, so an early load error must not jump a text beat).
    const onError = () => {
      if (idxRef.current === videoSlideIdxRef.current) {
        goRef.current(videoSlideIdxRef.current + 1);
      }
    };
    v.addEventListener('ended', onEnded);
    v.addEventListener('error', onError);
    v.addEventListener('timeupdate', onTimeUpdate);
    return () => {
      cancelAnimationFrame(videoFadeRef.current);
      v.removeEventListener('ended', onEnded);
      v.removeEventListener('error', onError);
      v.removeEventListener('timeupdate', onTimeUpdate);
      if (clipRevealTimerRef.current) { clearTimeout(clipRevealTimerRef.current); clipRevealTimerRef.current = 0; }
    };
  }, [idx, playing, muted, videoSlideIndex, content.musicUrl, preview, reducedMotion]);

  // Tell the veil's petals whether on-screen TEXT is present, so a petal resting on
  // it can CRAWL down and only FALL once the words are gone (owner 2026-06-21 "if
  // the text disappears … it will fall"). Cleared on every beat change (the words
  // swap out) — the petals fall through during the cross-fade — then set true once
  // the new beat has settled. Stays false on the video beat (no text surface).
  // Runs in the builder preview too, so the couple sees the crawl while authoring.
  useEffect(() => {
    const w = window as Window & { __stdTextShowing?: boolean };
    w.__stdTextShowing = false;
    if (idx === videoSlideIndex) return; // video beat = no text surface
    const t = window.setTimeout(() => {
      w.__stdTextShowing = true;
    }, 520);
    return () => {
      clearTimeout(t);
      w.__stdTextShowing = false;
    };
  }, [idx, videoSlideIndex]);

  // Interaction model (owner 2026-06-22): PRESS pauses, RELEASE continues — the
  // whole interaction. No scrub, no scroll, no tap-to-step. The press also
  // unlocks audio (browsers need a gesture).

  // A tap that lands on a real control (Add to calendar · play · mute) must reach
  // THAT button, not be swallowed as a film press/pause.
  const hitControl = (e: React.PointerEvent) =>
    Boolean((e.target as HTMLElement | null)?.closest?.('button, a'));

  // Auto-play to FULL SCREEN (owner 2026-06-19). Browsers REQUIRE a user gesture
  // for the Fullscreen API, so we fire it on the first gesture: the reveal-lift
  // (the veil dispatches 'std-go-fullscreen' synchronously from its tap — see the
  // effect below) or, with no reveal, the guest's first tap on the film. Targets
  // documentElement so the reveal + film are both inside. Once only; iOS Safari
  // has no element fullscreen → it silently stays the CSS full-viewport (already
  // edge-to-edge). Never in the builder preview.
  const fsTriedRef = useRef(false);
  const requestFilmFullscreen = () => {
    if (preview || fsTriedRef.current) return;
    fsTriedRef.current = true;
    // Never inside the iPhone app: there it closes the whole app (lib/capacitor.ts canRequestElementFullscreen).
    if (!canRequestElementFullscreen()) return;
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    const req = el.requestFullscreen ?? el.webkitRequestFullscreen;
    try { req?.call(el); } catch { /* blocked / unsupported — stays full-viewport */ }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (hitControl(e)) return;
    requestFilmFullscreen(); // first stage gesture → true full screen (no-reveal path)
    // Reduced motion: there's no auto-advance and the clip doesn't autoplay, so a
    // PRESS steps to the NEXT beat (the manual stepper). This is how a reduced
    // guest moves through the film and reaches the closing card — the flow still
    // completes, just under the guest's control. The closing beat (dur Infinity,
    // last index) absorbs further presses (go() clamps to N-1), so they never
    // strand. Unlock the soundtrack on this gesture too (browsers need one).
    if (reducedMotion) {
      if (audioRef.current && audioRef.current.paused && !muted) {
        audioRef.current.play().catch(() => {});
      }
      goRef.current(idxRef.current + 1);
      return;
    }
    // Stir the veil's petals at the press point — the controls RUN the petals, not
    // just hold the film (owner 2026-06-21 "the controls will run the petals and
    // veil"). The veil (z-60) listens for 'std-veil-poke' and bounces the nearest
    // petal; harmless no-op when no reveal/petals are mounted.
    try {
      window.dispatchEvent(
        new CustomEvent('std-veil-poke', { detail: { x: e.clientX, y: e.clientY } }),
      );
    } catch {
      /* noop */
    }
    // Unlock the soundtrack on the gesture — but NOT while on the video beat
    // (there the music stays ducked; the video effect owns it).
    if (
      audioRef.current &&
      audioRef.current.paused &&
      !muted &&
      idxRef.current !== videoSlideIdxRef.current
    ) {
      audioRef.current.play().catch(() => {});
    }
    // PRESS = PAUSE (owner 2026-06-21 "tap just pauses; releasing will continue").
    // On the video beat that pauses the CLIP directly (the film holds there, so
    // its `playing` flag is left alone); on a text beat it stops the auto-advance
    // and stamps pauseAt so the beat keeps its full dwell when it resumes.
    if (idxRef.current === videoSlideIdxRef.current) {
      videoElRef.current?.pause();
      pauseAtRef.current = 0;
    } else if (playingRef.current) {
      playingRef.current = false;
      setPlaying(false);
      pauseAtRef.current = performance.now();
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (hitControl(e)) return;
    // Reduced motion: the press already stepped to the next beat (onPointerDown);
    // release does nothing (no resume-on-release, and we must NOT auto-play the
    // clip here — the guest plays it via its native controls).
    if (reducedMotion) return;
    // RELEASE (tap or hold) = CONTINUE — the only release behavior (no scrub,
    // owner 2026-06-22). On the video beat, resume the clip; on a text beat,
    // resume the auto-advance and credit the paused span back to the beat's dwell
    // so it isn't cut short.
    if (idxRef.current === videoSlideIdxRef.current) {
      videoElRef.current?.play().catch(() => {});
    } else {
      if (pauseAtRef.current) startRef.current += performance.now() - pauseAtRef.current;
      if (!playingRef.current) {
        playingRef.current = true;
        setPlaying(true);
      }
    }
    pauseAtRef.current = 0;
  };

  const toggleMute = () => {
    setMuted((m) => {
      const next = !m;
      const onVideo = idxRef.current === videoSlideIdxRef.current;
      if (audioRef.current) {
        audioRef.current.muted = next;
        // Only resume music on unmute when we're NOT on the ducked video beat.
        if (!next && !onVideo) audioRef.current.play().catch(() => {});
      }
      if (videoElRef.current) videoElRef.current.muted = next || preview;
      return next;
    });
  };

  // "Tap for sound" — the couple's clip auto-played MUTED because the browser
  // blocked autoplay-with-sound (no recent gesture). This handler runs from the
  // guest's tap (a gesture), so unmuting a clip that's already playing IS allowed:
  // give it its own audio and duck the soundtrack under it. We pause the music so
  // it HOLDS its position and resumes after the clip (matching the crossfade
  // design) instead of restarting.
  const enableVideoSound = () => {
    const v = videoElRef.current;
    if (!v) return;
    cancelAnimationFrame(videoFadeRef.current); // stop any in-flight music↔video fade
    v.muted = false;
    setVol(v, 1);
    const a = audioRef.current;
    if (a) { setVol(a, 0); a.pause(); }
    v.play().catch(() => {}); // already playing — just ensures audible playback
    setVideoSoundBlocked(false);
  };

  // (The film does NOT scrub — owner 2026-06-21/22. Scroll never moves it (the
  // window 'wheel' listener was removed) and neither does a drag; it just
  // auto-plays, with press-and-hold to pause / release to continue. No manual
  // beat navigation at all.)

  // On the reveal-lift gesture the veil dispatches 'std-go-fullscreen'
  // SYNCHRONOUSLY from its lift tap (a user gesture), so both the Fullscreen API
  // AND the music start here are inside that activation — which is why the music
  // actually autoplays (browsers block audio-with-sound without a gesture; the
  // lift IS the gesture). The content itself still waits for 'std-reveal-done'.
  useEffect(() => {
    if (preview) return;
    const onGoFs = () => {
      // Music: unlock + play now (transient activation) so it's already going as
      // the veil rises. Idempotent — start()/the video effect just continue it.
      if (content.musicUrl && audioRef.current && !muted) {
        audioRef.current.play().catch(() => {});
      }
      if (fsTriedRef.current) return;
      fsTriedRef.current = true;
      // Never inside the iPhone app: there it closes the whole app (lib/capacitor.ts canRequestElementFullscreen).
      if (!canRequestElementFullscreen()) return;
      const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
      const req = el.requestFullscreen ?? el.webkitRequestFullscreen;
      try { req?.call(el); } catch { /* blocked / unsupported */ }
    };
    window.addEventListener('std-go-fullscreen', onGoFs);
    return () => window.removeEventListener('std-go-fullscreen', onGoFs);
  }, [preview, content.musicUrl, muted]);

  // iOS audio unlock (fixes "music didn't play when the veil lifted" on mobile).
  // The lift play() above fires inside a SYNTHETIC 'std-go-fullscreen' event,
  // which iOS Safari does NOT count as a user gesture → it silently blocks the
  // soundtrack on phones. So unlock the element on the guest's FIRST REAL touch:
  // a capture-phase listener (fires even though the veil's grab-zone owns the
  // gesture) does a trusted play→pause, which marks the <audio> user-activated.
  // The real lift play() (start() on 'std-reveal-done' + onGoFs) then works with
  // no gesture. We rewind + mute the unlock blip so the music still BEGINS on the
  // lift, not on the grab.
  useEffect(() => {
    if (preview || (!content.musicUrl && !content.videoUrl)) return;
    const unlock = () => {
      const a = audioRef.current;
      const v = videoElRef.current;
      if (!a && !v) return; // nothing mounted yet — let a later touch retry
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);

      // ── Soundtrack <audio>: START it playing from this trusted touch and KEEP
      // it playing (it's MUTED via `muted={muted || !started}`, so it's silent
      // under the veil). This mirrors the warm-clip pattern: a play→pause→replay
      // PRIME is iOS-blocked (once paused, the lift's replay is refused — the same
      // lesson the clip already learned), so we hold it RUNNING to bank the iOS
      // audio credit. start() flips `started` true at the lift, which unmutes the
      // already-playing element (allowed off-gesture) → the music auto-starts the
      // moment the veil is up, on iOS and desktop alike.
      if (a && !muted) {
        setVol(a, 0); // start at 0 so the lift unmute doesn't POP — the fade-in effect ramps it up
        a.play().catch(() => {});
      }

      // ── Couple's clip <video> — keep it WARM so its audio auto-crossfades in
      // on the video beat (owner 2026-06-21 "the video's audio does not auto
      // crossfade"). iOS only lets a <video> play WITH sound if a tap started it;
      // by the time the film reaches the clip (~30s after the lift) that credit
      // is spent, so a fresh unmuted play() at the beat is BLOCKED. The earlier
      // play→pause prime failed for exactly that reason: once paused, the beat
      // needed a blocked re-play. So instead START the clip playing right here —
      // unmuted, volume 0 (silent), looping, still invisible (opacity-0 off-beat)
      // — and LEAVE it playing. A media element kept running from a user gesture
      // retains its audio rights, so the beat only RAMPS its volume up (the
      // crossfade), never a fresh play()/unmute. This is exactly why the
      // soundtrack <audio> already auto-plays — it runs continuously from here.
      // loop=true stops it ending+pausing before its beat (the beat sets
      // loop=false so 'ended' still advances). "Tap for sound" stays the fallback
      // if iOS won't keep it warm (e.g. Low Power Mode pauses background video).
      // Skip if the first touch lands while ALREADY on the video beat (no-reveal
      // grace path): there the beat owns the clip (loop=false, audible play), and
      // setting loop=true here would suppress 'ended' → the Infinity beat hangs.
      if (v && !muted && idxRef.current !== videoSlideIdxRef.current) {
        v.loop = true;
        // Silence reliably: volume:0 where the browser honors it (desktop/Android),
        // else muted (iOS, where volume writes are ignored — otherwise the warm,
        // invisible clip plays at full volume UNDER the soundtrack the moment the
        // veil lifts: the "video + background music at once" bug). Records whether
        // the clip's volume is controllable so the video beat picks the right path.
        videoVolCtlRef.current = silenceWarmClip(v);
        v.play().catch(() => { /* not ready/blocked — the beat's own play() still tries */ });
      }
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
    };
  }, [preview, content.musicUrl, content.videoUrl, muted]);

  // The Save-the-Date is the whole full-screen experience (no chrome, no page
  // beneath in this phase) — the film holds on its closing beat; there's no
  // dismiss. (owner 2026-06-19)

  // Inner JSX shared by both layout modes (preview card + full-screen).
  const filmContent = (
    <>
      {/* Per-beat entrance keyframes (injected once). */}
      <style dangerouslySetInnerHTML={{ __html: FILM_ANIM_CSS }} />

      {content.musicUrl ? (
        // preload="auto" so the in-gesture play() resolves immediately instead of
        // stalling on a fetch (iOS drops the gesture credit if play() must buffer
        // first). muted={muted || !started}: the track is kept PLAYING but MUTED
        // from the first touch (banking iOS audio credit) and only becomes audible
        // when the film actually starts (`started` flips true at the veil lift) —
        // an already-playing element can be unmuted off-gesture, which is how the
        // music auto-starts on iOS where a fresh off-gesture play() is blocked.
        // 🙈 `data-veil-free` (here and on both clips): the film owns its own wait for the lift — it keeps
        // these RUNNING, muted, from the first touch to bank iOS audio credit — so the veil's hold
        // (`lib/hub-veil.ts`) must never pause them; pausing would spend the very credit this protects.
        // eslint-disable-next-line jsx-a11y/media-has-caption
        <audio ref={audioRef} src={content.musicUrl} loop preload="auto" muted={muted || !started} {...{ [VEIL_FREE_ATTR]: '' }} />
      ) : null}

      {/* Chrome removed (owner 2026-06-19): NO stories scrub bars, NO transport
          controls — just the texts. The film auto-plays; the guest PRESSES to
          pause / releases to continue (owner 2026-06-22 — no scrub at all). The
          lone exception is a single subtle mute, since the soundtrack auto-plays
          and needs an escape. */}
      {content.musicUrl || content.videoUrl ? (
        <div className="absolute bottom-5 right-4 z-20" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-current/10 opacity-75 transition-opacity hover:opacity-100"
          >
            {muted ? <VolumeX aria-hidden className="h-5 w-5" /> : <Music aria-hidden className="h-5 w-5" />}
          </button>
        </div>
      ) : null}

      {/* THE WAY OUT, AVAILABLE THROUGHOUT — not only at the end.
          The film's closing beat has always carried a "See our page" button.
          But that beat is the LAST one, so a visitor who lifted the veil and
          wanted the website had no way to get there except by watching the
          whole film to its end. The owner hit exactly that on his phone
          (2026-08-04) — he lifted the veil, the petals kept falling over
          everything, and there was nothing to press. Three days of fixes had
          landed and the experience was unchanged, because the missing piece was
          never the veil's retirement: it was the door.

          `started` is the mount condition, and it is load-bearing. Every beat
          of this film is mounted from frame one behind `pointer-events-none` +
          `aria-hidden`, and NEITHER removes an element from the tab order — so
          a control merely rendered here would be Tab-reachable under the veil,
          before the music, the clip or the gallery have played, letting two
          keystrokes skip past everything the couple paid for. `started` only
          flips at the lift, so this does not exist until the film is genuinely
          the experience — and once it is, leaving it is the visitor's call.

          Deliberately quiet: same size and weight as the mute control it
          mirrors on the other side, so it reads as chrome rather than as a
          competing call to action. The closing beat keeps its full button. */}
      {/* ☝ …and NOT on the closing beat, which carries its own full "See our
          page" — two of the same button on one screen (owner 2026-10-03, "too
          many buttons"). */}
      {canExit && started && !preview && idx !== closeIdx ? (
        /* 🍪 ABOVE THE FIRST-VISIT COOKIE NOTICE (hub leftovers 2026-10-13): the notice is z-70, full width, over this
           full-screen film, so a first-time guest's way out sat under it until they answered. The notice publishes its
           own height (`--cookie-banner-top`, 0 once answered or off a phone) — this stands that far above the edge. */
        /* ↔ ON THE FILM'S CENTRE LINE (sweep 2026-10-19, C7): it sat in the bottom-LEFT corner, so beside a centred
           film — and with no mute on the right to balance it (a film with no music has none) — it read as misaligned.
           Centred in the bottom row it lines up with everything above it; the mute keeps the right corner, clear of it
           at every width (the stage is 440 wide; this is ~130). The row lets presses through to the mute. */
        <div
          data-film-way-out=""
          className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex justify-center"
          style={{ bottom: 'calc(1.25rem + var(--cookie-banner-top, 0px))' }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent(STD_FILM_EXIT_EVENT))}
            className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-current/10 px-4 py-2.5 text-sm font-medium opacity-75 transition-opacity hover:opacity-100"
            style={{ minHeight: stagePressPx(fitScale) }}
          >
            See our page
            <span aria-hidden>↓</span>
          </button>
        </div>
      ) : null}

      {/* 📅 ADD TO CALENDAR, AVAILABLE THROUGHOUT — not only at the end (H-5).
          The closing beat has always carried this button, and that beat is the
          LAST one: a guest who lifted the veil, saw the date and left had no way
          to put it in their phone without watching the whole film to its end.
          Measured on two live invitations 2026-08-24 — "Add to calendar"
          appeared EXACTLY ONCE on each, at the terminal beat.

          This is the SAME repair the way-out above already made, for the same
          reason, and it deliberately reuses its shape: `started` as the mount
          condition, the same quiet `bg-current/10` chrome weight, and the
          closing beat keeping its full accent button as the finale. The one
          thing that must not happen is a second competing call to action
          shouting over the film the couple paid for.

          `started` IS LOAD-BEARING AND IS NOT A STYLE. Every beat of this film
          is mounted from frame one behind `pointer-events-none` + `aria-hidden`,
          and NEITHER removes an element from the tab order — so a control merely
          rendered here would be Tab-reachable under the veil, before the music,
          the clip or the gallery have played. `started` only flips at the lift.

          Sits above the bottom row rather than in it: that row already holds the
          way-out on the left and mute on the right, and a centred chip between
          them overlaps both on a 375px phone. */}
      {/* ☝ Not on the closing beat either: it has its own full "Add to
          calendar" — one per screen (owner 2026-10-03). */}
      {started && !preview && idx !== closeIdx && (content.icsHref || content.gcalUrl) ? (
        /* ↕ ABOVE THE WAY-OUT, NOT BESIDE IT (C7 2026-10-19): the way-out now stands on the centre line, so this
           chip stacks over it — clear of its tallest press (`stagePressPx` at `FIT_MIN`, 74 stage px, on a 20px
           foot) — and rises with it over the first-visit cookie notice. */
        <div
          className="pointer-events-none absolute inset-x-0 bottom-[6rem] z-20 flex justify-center px-4"
          style={{ bottom: 'calc(6rem + var(--cookie-banner-top, 0px))' }}
          onClick={(e) => e.stopPropagation()}
        >
          {content.icsHref ? (
            <SaveFileLink
              href={content.icsHref}
              filename={content.icsFilename}
              className="pointer-events-auto flex min-h-[44px] items-center gap-1.5 rounded-full bg-current/10 px-4 py-2.5 text-sm font-medium opacity-75 transition-opacity hover:opacity-100"
            >
              <CalendarPlus aria-hidden className="h-4 w-4" />
              Add to calendar
            </SaveFileLink>
          ) : (
            <a
              href={content.gcalUrl ?? '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="pointer-events-auto flex min-h-[44px] items-center gap-1.5 rounded-full bg-current/10 px-4 py-2.5 text-sm font-medium opacity-75 transition-opacity hover:opacity-100"
            >
              <CalendarPlus aria-hidden className="h-4 w-4" />
              Add to calendar
            </a>
          )}
        </div>
      ) : null}

      {/* The film carries no "swipe up to continue" cue — it duplicated the veil's
          unveil pill ("Tap or swipe up to unveil" since 2026-10-15), so the two were
          consolidated into that single pill (owner 2026-06-21). What remains is a
          DIFFERENT, one-time cue: "press and hold to pause", since the film has no
          transport chrome and pausing would otherwise be undiscoverable. It fades
          after a few seconds and never returns. pointer-events-none so it never
          blocks a press or hold.
          bottom-36, above the persistent "Add to calendar" chip's row (H-5; both
          rose one step when the way-out moved to the centre line, C7). This cue is
          transient — it fades after a few seconds and never returns — so it yields
          to the control that stays. */}
      {!preview ? (
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-36 z-20 flex justify-center transition-opacity duration-700 ${
            showHoldHint ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ bottom: 'calc(9rem + var(--cookie-banner-top, 0px))' }}
        >
          {/* 🖼 A WORD, NOT A BUTTON (sweep 2026-10-19, C7). This was a grey pill —
              `bg-black/35` behind cream type — which read as something to press
              (a frame only goes on what you press) and measured ~2:1 on the
              cream film. It is a cue, so it is set as one: plain type in the
              film's own text colour, the colour the legibility tone already
              keeps readable on any background, like the label above the mark. */}
          <p data-film-hold-hint="" className="px-6 text-center font-serif text-sm uppercase tracking-[0.16em]">
            Press and hold to pause
          </p>
        </div>
      ) : null}

      {/* Slides — each beat plays its OWN entrance animation when it becomes
          active (re-fires each time the beat is shown). The
          animation rides the full-screen slide box, so the centred content
          rises / blooms / slides as one. */}
      <div className="absolute inset-0">
        {slides.map((s, j) => {
          const active = j === idx;
          return (
            <div
              key={s.key}
              className={`std-anim absolute inset-0 flex flex-col items-center justify-center px-8 text-center transition-opacity duration-500 sm:px-10 ${
                active ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
              style={active ? { animation: s.anim } : undefined}
              aria-hidden={!active}
            >
              {s.node}
            </div>
          );
        })}
      </div>
    </>
  );

  // Full-WIDTH legibility scrim (owner 2026-06-19: "the shade needs to cover
  // full width"). A horizontal band centred vertically, fading top + bottom,
  // rendered in the OUTER full-viewport container (not the phone-width stage) so
  // it spans edge to edge behind the centred text. Only when a background tone
  // is active (auto photos that need help reading).
  const scrimNode =
    tone && transparent ? (
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            tone === 'light'
              ? 'linear-gradient(to bottom, rgba(0,0,0,0) 4%, rgba(0,0,0,0.44) 30%, rgba(0,0,0,0.44) 70%, rgba(0,0,0,0) 96%)'
              : 'linear-gradient(to bottom, rgba(250,247,240,0) 4%, rgba(250,247,240,0.6) 30%, rgba(250,247,240,0.6) 70%, rgba(250,247,240,0) 96%)',
        }}
      />
    ) : null;

  // Subtle "Created at SETNAYAN" mark at the lower edge (owner 2026-06-19 —
  // subtle branding only). Sits in the OUTER container (not the scaled stage) so
  // it stays small + consistent; inherits the tone-aware text colour, very low
  // opacity, pointer-transparent. Hidden behind the full-screen video overlay.
  const brandingNode = (
    <p className="pointer-events-none absolute inset-x-0 bottom-3.5 z-10 text-center font-mono text-[9px] uppercase tracking-[0.3em] opacity-35"> {/* legibility-ok: subtle non-actionable "Created at Setnayan" branding watermark — owner-set subtle at opacity-35 (2026-06-19), not a guest job element */}
      Created at Setnayan
    </p>
  );

  const stageProps = {
    ref: stageRef,
    style: {
      touchAction: 'none' as const,
      // A soft text-shadow makes the toned text pop off a busy photo (inherits
      // to all text on the stage). Only when a background tone is active.
      textShadow:
        tone === 'light'
          ? '0 1px 12px rgba(0,0,0,0.45)'
          : tone === 'dark'
            ? '0 1px 10px rgba(255,255,255,0.55)'
            : undefined,
    },
    onPointerDown,
    onPointerUp,
    onPointerCancel: () => {
      // Reduced motion: nothing was paused and the clip must not auto-play — the
      // press-to-step already advanced (or not); a cancelled press is a no-op.
      if (reducedMotionRef.current) return;
      // A cancelled press (lost pointer) must CONTINUE, never strand the film paused.
      if (idxRef.current === videoSlideIdxRef.current) {
        videoElRef.current?.play().catch(() => {});
      } else {
        if (pauseAtRef.current) startRef.current += performance.now() - pauseAtRef.current;
        if (!playingRef.current) {
          playingRef.current = true;
          setPlaying(true);
        }
      }
      pauseAtRef.current = 0;
    },
  };

  // The fixed-size design canvas, uniformly scaled to fit its container. Every
  // beat is composed at BASE_W×BASE_H; `fitScale` makes it as large as fits
  // within both the width AND height — so the type/monogram are maximal on every
  // screen without ever overflowing, and all proportions are preserved.
  const stageEl = (
    <div
      {...stageProps}
      style={{
        ...stageProps.style,
        width: BASE_W,
        height: BASE_H,
        transform: `scale(${fitScale})`,
        transformOrigin: 'center',
      }}
      className="relative z-10 shrink-0 select-none"
    >
      {filmContent}
    </div>
  );

  if (preview && fill) {
    // Fill a device-frame screen: themed bg fills, the design canvas is scaled to
    // fit the frame — identical to the live layout below, minus fixed positioning.
    return (
      <div
        ref={containerRef}
        className={`absolute inset-0 flex items-center justify-center overflow-hidden ${outerBgCls} ${theme.outerFg}`}
      >
        {scrimNode}
        {stageEl}
        {brandingNode}
      </div>
    );
  }

  if (preview) {
    return (
      <div
        ref={containerRef}
        className={`relative mx-auto flex aspect-[9/16] w-full max-w-xs items-center justify-center overflow-hidden rounded-3xl ${outerBgCls} ${theme.outerFg} shadow-xl`}
      >
        {scrimNode}
        {stageEl}
        {brandingNode}
      </div>
    );
  }

  // Full-screen: the themed bg + photo fill the whole viewport; the design canvas
  // is centred and uniformly scaled to fit (max size, no overflow — owner
  // 2026-06-19). The full-width scrim spans the container, behind the canvas.
  return (
    <>
      <div
        ref={containerRef}
        className={`fixed inset-0 z-[50] flex items-center justify-center overflow-hidden ${outerBgCls} ${theme.outerFg}`}
      >
        {scrimNode}
        {stageEl}
        {brandingNode}
      </div>

      {/* FULL-SCREEN video overlay (owner 2026-06-19 "why is the video not full
          screen"). The couple's clip takes over the whole viewport on its beat —
          on top of everything (z-[70], above the reveal/veil). Two play modes the
          couple picks in the builder (std_media.fit · owner 2026-06-21 "an option
          how the video plays, fit to screen or fill"):
          • FILL (the DEFAULT) — object-cover, edge-to-edge; no poster is resolved,
            so there's no backdrop and a slight crop instead of black bars.
          • FIT TO SCREEN — object-contain (whole frame) over a blurred, scaled
            copy of the clip's POSTER STILL (an <img>, NOT a 2nd <video> — iOS plays
            one video at a time, so a video backdrop stayed BLACK on iPhone: owner
            2026-06-21 "still black screens on top and bottom"). If a fit-mode clip
            has no poster, it falls back to object-cover so the bars are never black.
          `videoPosterUrl` is set upstream only for fit-mode, so its presence is what
          selects contain-vs-cover below. Then fades out as the film advances to the
          calendar close. videoElRef binds here on the live page; the orchestration
          effect plays it + crossfades the music. */}
      {hasVideo ? (
        <div
          className={`pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-black transition-opacity ease-in-out ${
            idx === videoSlideIndex && clipReady ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ transitionDuration: `${VIDEO_FADE_MS}ms` }} // synced to the audio crossfade
          aria-hidden={idx !== videoSlideIndex || !clipReady}
        >
          {/* Blurred ambient FILL — a scaled, blurred copy of the clip's POSTER
              STILL fills the whole viewport behind the contained clip, so an aspect
              mismatch (portrait screen + landscape clip, or the reverse) reads as a
              soft cinematic fill instead of black bars — WITHOUT cropping the
              couple's frame. An <img>, not a 2nd <video>: iOS plays only one video
              at a time, so a video backdrop never played on iPhone and the bars
              stayed black (owner 2026-06-21). A heavily-blurred still is
              indistinguishable from a blurred video here, and works everywhere. */}
          {videoPosterUrl ? (
            <img
              src={videoPosterUrl}
              alt=""
              aria-hidden
              className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl brightness-[0.6]"
            />
          ) : null}
          {/* The real clip — WHOLE frame visible (object-contain) over the blurred
              poster fill. With no poster to fill the bars, fall back to object-cover
              so the clip fills the screen (a slight crop) rather than show black
              bars (owner 2026-06-21 "shouldn't have black screens top and bottom"). */}
          {/* eslint-disable-next-line jsx-a11y/media-has-caption -- couple-uploaded keepsake clip, no caption track */}
          <video
            ref={videoElRef}
            {...{ [VEIL_FREE_ATTR]: '' }}
            src={content.videoUrl ?? undefined}
            playsInline
            preload="auto"
            // Reduced motion: the clip does NOT autoplay — show native controls
            // (and re-enable pointer events on it) so the guest can play it
            // themselves. Playing it through still fires 'ended' → the film advances
            // to the close, so the flow completes. The poster attribute paints the
            // first frame as the still while paused.
            controls={reducedMotion}
            {...(reducedMotion && videoPosterUrl ? { poster: videoPosterUrl } : {})}
            className={`relative h-full w-full ${videoPosterUrl ? 'object-contain' : 'object-cover'} ${
              reducedMotion ? 'pointer-events-auto' : ''
            }`}
          />

          {/* Reduced motion: the clip doesn't autoplay and its native controls
              (pointer-events-auto, full-bleed) sit ABOVE the stage's press-to-step,
              so a guest who never plays — or pauses — the clip would otherwise be
              stranded on this dur:Infinity beat. This explicit Continue is the
              guaranteed escape to the closing card / Add-to-calendar. Sits above
              the native controls bar; only mounts on the reduced video beat. */}
          {reducedMotion && idx === videoSlideIndex && clipReady ? (
            <button
              type="button"
              onClick={() => {
                if (audioRef.current && audioRef.current.paused && !muted) {
                  audioRef.current.play().catch(() => {});
                }
                goRef.current(idxRef.current + 1);
              }}
              className="pointer-events-auto absolute bottom-[max(6rem,calc(env(safe-area-inset-bottom)+5rem))] left-1/2 -translate-x-1/2 rounded-full bg-cream/90 px-6 py-2.5 text-sm font-semibold text-ink shadow-lg backdrop-blur transition-colors hover:bg-cream"
            >
              Continue
            </button>
          ) : null}

          {/* "Tap for sound" — shows only when the clip had to auto-play MUTED
              (autoplay policy) and the guest hasn't globally muted. One tap is a
              user gesture, so it unmutes the couple's own audio. pointer-events
              re-enabled on the button alone; the rest of the overlay stays
              pass-through so the film's press/hold gestures still reach the stage
              beneath. Hidden the instant sound is on or the beat ends. */}
          {videoSoundBlocked && !muted && idx === videoSlideIndex ? (
            <button
              type="button"
              onClick={enableVideoSound}
              className="pointer-events-auto absolute bottom-10 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/15 px-5 py-3 font-serif text-sm uppercase tracking-[0.16em] text-white backdrop-blur-md transition hover:bg-white/25"
            >
              <Volume2 aria-hidden className="h-5 w-5" />
              Tap for sound
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
