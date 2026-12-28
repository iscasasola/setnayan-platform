/**
 * Save the Date view — the FIRST lifecycle phase of the wedding website
 * (Wedding_Website_Lifecycle_Spec · 4-path model 2026-06-14).
 *
 * Shown when a wedding is far enough out that it's an announcement, not yet
 * an invitation (getLifecyclePhase → 'save_the_date', > STD_THRESHOLD_DAYS
 * before the date). Deliberately minimal — it asks NOTHING of the guest:
 * monogram/name + date (the hero renders above this), a countdown, and a
 * one-tap "add to calendar". The full RSVP invitation arrives later.
 *
 * Rendered as a dedicated body branch in app/[slug]/page.tsx for both the
 * anonymous (PublicLanding) and signed-in guest (InvitationSite) paths.
 */

import { eventDateWords, knownEventDay } from '@/lib/event-date-words';
import {
  googleCalendarUrl,
  buildWeddingIcs,
  icsDataHref,
} from '@/lib/calendar-links';
import { resolveStdFilmContent } from '@/lib/save-the-date-content';
import { resolveStdTheme } from '@/lib/std-themes';
import { SaveFileLink } from '@/app/_components/save-file-link';
import { CountdownWidget } from './countdown';
import { OurStory } from './our-story';
import { SaveTheDateFilm, type StdLockup } from './save-the-date-film';
import { StdBackgroundLayer } from './std-background-layer';
import { resolveStdLegibility, type StdBackground } from '@/lib/std-backgrounds';
import type { MonogramMotionKey } from '@/lib/monogram-motion';
import type { StudioAnim } from '@/app/_components/studio-reveal-player';

type Props = {
  /** Open browse: let the film offer a way into the site once it has finished. */
  canExit?: boolean;
  displayName: string;
  dateIso: string | null;
  /** How much of the date the hosts chose (`event_date_precision`). */
  datePrecision?: string | null;
  venueName: string | null;
  venueAddress: string | null;
  /** Film only — the ceremony + reception venue names (auto-filled upstream from
   *  the finalized bookings ?? manual ?? event) + reception city. The static
   *  (non-film) path still uses venueName/venueAddress for its calendar links. */
  ceremonyVenue?: string | null;
  receptionVenue?: string | null;
  receptionCity?: string | null;
  publicId: string;
  // Couple's love story (events.love_story) — shown here as a one-line teaser
  // (the full story lives on the RSVP + Event paths). Absent → nothing renders.
  loveStory?: unknown;
  /**
   * 👁 The plain (non-film) view draws a countdown of its own, whatever the
   * Countdown scene's row says. `false` when the couple hid the Countdown on the
   * Save the Date (`lib/what-guests-see.ts`); absent = drawn, as it always was.
   */
  countdown?: boolean;
  /**
   * When true, render the couple's name + date here. The anonymous path has
   * no hero for text-only events, so it asks the STD view to carry it. The
   * signed-in path always renders the monogram hero above, so it passes false.
   */
  showTextHero: boolean;
  /** When true, render the auto-playing scrubbable "film" instead of the static section (PR4 P1, flag-gated). */
  film?: boolean;
  /** Couple's explicit monogram text (resolveMonogram().text) — film only (P2). */
  monogramText?: string | null;
  /** Sanitized SVG of the couple's monogram mark — film renders it in the
   *  monogram + close beats instead of text initials when present. */
  monogramSvg?: string | null;
  /** The couple's onboarding lockup — the film's mark when there's no uploaded /
   *  monogram-lab SVG (owner 2026-06-19 logo precedence). */
  lockup?: StdLockup | null;
  /** Presigned soundtrack URL (the couple's site music) — film only (P2). */
  musicUrl?: string | null;
  /** Presigned URL of the couple's NSFW-approved closing video — film only (PR-B).
   *  Set only when stdVideoServeUrls (SEC-6 — an `approved` NSFW verdict still
   *  bound to this exact media); plays as the locked video island beat. */
  videoUrl?: string | null;
  /** Poster still of that video — the film uses it for the iOS-safe blurred
   *  letterbox fill behind the contained clip (a 2nd <video> won't play on iOS). */
  videoPosterUrl?: string | null;
  /** The paid Animated Monogram motion (resolved + ownership-gated upstream), or false. */
  animatedMonogram?: MonogramMotionKey | false;
  /** The bespoke-mark reveal designed in the studio panel (config.anim) — plays on
   *  the film's monogram beats for studio/uploaded marks (owner 2026-06-23). */
  studioAnim?: StudioAnim;
  /** Presigned photo URLs for the film's closing gallery beat — film only (P2). */
  galleryUrls?: string[];
  /** When the full invitation goes live (events.std_invitation_launch_date) — film only (P3). */
  launchDateIso?: string | null;
  /** Visual theme for the film (lib/std-themes · 2026-06-18). Defaults to 'moodboard'. */
  themeId?: string | null;
  /** Step-1 background (events.std_background, resolved) — film only (2026-06-19). */
  background?: StdBackground;
  /** Resolved background image URL for kind realistic/upload (presigned). */
  backgroundImageUrl?: string | null;
  /** Film accent hex (button + accent marks) — resolved upstream as the couple's
   *  manual override ?? Mood-Board accent ?? mulberry. Film only (2026-06-19). */
  accentHex?: string | null;
  /** 🖼 The Maker's canvas: draw the film as ONE SLIDE in the page's flow (a
   *  screen tall, muted, playing in place) instead of the full-screen takeover.
   *  The same film the builder previews (`preview` + `fill`). */
  slide?: boolean;
};

export function SaveTheDateView({
  canExit = false,
  displayName,
  dateIso: storedDate,
  datePrecision,
  venueName,
  venueAddress,
  ceremonyVenue,
  receptionVenue,
  receptionCity,
  publicId,
  loveStory,
  countdown = true,
  showTextHero,
  film = false,
  monogramText,
  monogramSvg,
  lockup,
  musicUrl,
  videoUrl,
  videoPosterUrl,
  animatedMonogram,
  studioAnim,
  galleryUrls,
  launchDateIso,
  themeId,
  background,
  backgroundImageUrl,
  accentHex,
  slide = false,
}: Props) {
  /* A calendar entry and a countdown need the day itself; a month or a year is only said in words. */
  const dateIso = knownEventDay(storedDate, datePrecision);
  const location = [venueName, venueAddress].filter(Boolean).join(', ') || null;
  const gcalUrl = googleCalendarUrl({ title: displayName, dateIso, location });
  const ics = buildWeddingIcs({
    title: displayName,
    dateIso,
    location,
    uid: `wedding-${publicId}@setnayan.com`,
  });

  // PR4 P1/P2 — the auto-playing scrubbable film (flag-gated). The resolver
  // (lib/save-the-date-content) auto-fills from the couple's existing data:
  // their monogram, names, date, venue, love story, the site music as the
  // soundtrack, and curated photos as the closing gallery. The builder (P4)
  // later supplies split venues, the Pakanta song, and video.
  if (film) {
    const content = resolveStdFilmContent({
      displayName,
      monogramText,
      monogramSvg,
      dateIso: storedDate,
      datePrecision,
      launchDateIso,
      ceremonyVenue,
      receptionVenue,
      receptionCity,
      loveStory,
      publicId,
      musicUrl,
      videoUrl,
      videoPosterUrl,
      galleryUrls,
    });
    if (slide) {
      return (
        <section
          data-std-slide=""
          className="relative isolate h-[100svh] max-h-[1000px] min-h-[520px] w-full overflow-hidden"
        >
          {background ? <StdBackgroundLayer background={background} imageUrl={backgroundImageUrl ?? null} /> : null}
          <SaveTheDateFilm
            preview
            fill
            content={content}
            themeId={resolveStdTheme(themeId)}
            transparent={Boolean(background)}
            tone={background ? resolveStdLegibility(background).tone : null}
            lockup={lockup ?? null}
            accentHex={accentHex ?? null}
            animatedMonogram={animatedMonogram ?? false}
            studioAnim={studioAnim}
          />
        </section>
      );
    }
    return (
      <section className="py-2">
        {background ? (
          <StdBackgroundLayer background={background} imageUrl={backgroundImageUrl ?? null} fixed />
        ) : null}
        <SaveTheDateFilm
          canExit={canExit}
          content={content}
          themeId={resolveStdTheme(themeId)}
          transparent={Boolean(background)}
          tone={background ? resolveStdLegibility(background).tone : null}
          lockup={lockup ?? null}
          accentHex={accentHex ?? null}
          animatedMonogram={animatedMonogram ?? false}
          studioAnim={studioAnim}
        />
      </section>
    );
  }

  return (
    <section className="space-y-8 text-center">
      {showTextHero ? (
        <div className="space-y-3">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-terracotta-700">
            Save the date
          </p>
          <h1 className="font-display text-5xl font-medium italic tracking-tight sm:text-6xl">
            {displayName}
          </h1>
          {storedDate ? (
            <p className="text-base text-ink/70">
              {[eventDateWords(storedDate, datePrecision), venueName].filter(Boolean).join(' · ')}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-terracotta-700">
          Save the date
        </p>
      )}

      {dateIso && countdown ? <CountdownWidget targetIso={dateIso} /> : null}

      {gcalUrl || ics ? (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {gcalUrl ? (
            <a
              href={gcalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-mulberry px-5 py-3 text-sm font-semibold text-cream shadow-lg transition hover:bg-mulberry-600"
            >
              Add to Google Calendar
            </a>
          ) : null}
          {ics ? (
            <SaveFileLink
              href={icsDataHref(ics)}
              filename={`${displayName.replace(/[^\w-]+/g, '-')}-save-the-date.ics`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ink/15 bg-cream px-5 py-2.5 text-sm font-medium text-ink/75 shadow-sm transition hover:border-terracotta hover:text-terracotta-700"
            >
              Apple / Outlook (.ics)
            </SaveFileLink>
          ) : null}
        </div>
      ) : null}

      <OurStory loveStory={loveStory} variant="teaser" />

      <p className="mx-auto max-w-prose text-sm text-ink/70">
        Full invitation to follow. We can&rsquo;t wait to celebrate with you.
      </p>
    </section>
  );
}
