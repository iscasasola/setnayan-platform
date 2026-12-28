// ============================================================================
// GET /[slug]/print — the A3 broadsheet PRINT KEEPSAKE (Editorial slice A)
// ============================================================================
//
// A print-first render of the couple's post-event editorial: an A3-portrait
// broadsheet the couple can send to the browser's Print / Save-as-PDF dialog.
// Front is always full; a conditional back prints only when content warrants it
// (see keepsake-layout.needsBackPage). The QR colophon always closes the last
// side, linking back to the living editorial at /[slug].
//
// Spec: Editorial_Experience_Spec_2026-06-18 §8 — A3 full-page (owner-locked
// 2026-07-04). PDF-download generation is a follow-up slice; this is the route.
//
// VISIBILITY — mirrors the editorial page exactly:
//   • canViewSlugEvent() is the SAME public/unlisted/private gate the editorial
//     itself applies (extracted to lib/slug-access, shared here — not duplicated).
//   • PHASE gate: pre-editorial, HOSTS may preview (like ?phase=editorial on the
//     page), but anonymous visitors are blocked until the event is past.
// ============================================================================

import { getCurrentUser } from '@/lib/auth';
import { venueTimezone } from '@/lib/event-clock.server';
import { clockRowOf } from '@/lib/event-clock';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { storyAudienceAdmits } from '@/lib/who-can-see-your-story';
import { printedStampLine } from '@/lib/a-withdrawal-reaches-every-copy';
import { readStoryVersionAt } from '@/lib/a-withdrawal-reaches-every-copy.server';
import { redactStoryLayers } from '@/lib/the-guests-layer-is-theirs-until-you-publish';
import { resolveProfile, surfaceEnabled } from '@/lib/event-type-profile';
import { RESERVED_SLUGS } from '@/lib/reserved-slugs';
import { canViewSlugEvent, isSignedInEventHost } from '@/lib/slug-access';
import { getLifecyclePhase } from '@/lib/invitation-widgets';
import { renderStyledUrlQrSvg } from '@/lib/qr';
import { resolveEventQrLook } from '@/lib/qr-look.server';
import { eventProPlanActive } from '@/lib/couple-website-pro';
import { loadStoryPages, type DrawnSheet } from '@/lib/story-pages';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { eventWordsFor, untitledEventName } from '../_lib/event-words';
import { belongsToThisEvent } from '../_lib/belongs-to-this-event';
import { viewerIsBookedSupplier } from '@/lib/booked-supplier';
import { readGuestSession } from '@/lib/guest-session';
import {
  resolveEventMonogram,
  HERO_MONOGRAM_COLUMNS,
  type HeroMonogramData,
} from '@/lib/hero-monogram-data';
import {
  loadEditorialData,
  type EditorialData,
} from '../_components/editorial/data';
import { composeCopy, type ComposedCopy } from '../_components/editorial/compose';
import { KEEPSAKE_SCREEN_CSS } from './keepsake-screen.css';
import { KEEPSAKE_CSS } from './keepsake.css';
import { KEEPSAKE_A4_CSS } from './keepsake-a4.css';
import { PrintSheet } from './print-sheet';
import { A4Sheet } from './a4-sheet';
import { PrintToolbar } from './print-toolbar';
import { wholeSlug } from '@/lib/whole-slug';

/** The two printable formats this route serves. `?format=a4` selects the
 *  one-minute-per-page booklet; anything else (including no param) is the
 *  A3 broadsheet, unchanged from before this format switch existed. */
type PrintFormat = 'a3' | 'a4';

function resolveFormat(raw: string | string[] | undefined): PrintFormat {
  return (Array.isArray(raw) ? raw[0] : raw) === 'a4' ? 'a4' : 'a3';
}

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/$/, '');

// The keepsake is a snapshot of a published editorial; a short revalidate keeps
// it fresh without a per-request DB round-trip. Matches the editorial's cadence.
export const revalidate = 300;

const fetchEvent = cache(async (slug: string) => {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('events')
    .select(
      `event_id, slug, display_name, event_type, event_date, event_date_precision, event_end_date, timezone, venue_latitude, venue_longitude, landing_page_visibility, ${HERO_MONOGRAM_COLUMNS}, role_palette, logo_wanted, style_preferences, qr_shown`,
    )
    .ilike('slug', wholeSlug(slug))
    .maybeSingle();
  // 🔌 A4-45: a failed read is not "no such event" (a 404 for an event that exists) — it throws (the guest boundary).
  if (error) throw new Error(`print: could not read the event for "${slug}": ${error.message}`);
  return data;
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // A print keepsake is never something we want indexed — it's a utility view.
  return { title: 'Print keepsake', robots: { index: false, follow: false } };
}

export default async function EditorialPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ format?: string | string[] }>;
}) {
  const { slug } = await params;
  const format = resolveFormat((await searchParams).format);
  if (!slug || RESERVED_SLUGS.has(slug)) notFound();

  const event = await fetchEvent(slug);
  if (!event) notFound();

  // Iteration 0053: the editorial is the 'website' surface — non-website event
  // types don't have one (config-driven), matching the editorial page.
  if (!surfaceEnabled(await resolveProfile(event.event_type), 'website')) notFound();

  // Resolved early (depends only on event_type, not on the gated editorial
  // data below) so both the "not ready yet" stand-in and the finished sheet
  // apply the SAME solemn-quiet class — one signal, reused everywhere on this
  // route, never a second "is this event solemn" check.
  const words = await eventWordsFor(event.event_type);
  const rootClassName = `keepsake-root${words.solemn ? ' k-solemn' : ''}`;

  // (1) Visibility gate — IDENTICAL to the editorial (canViewSlugEvent): a
  // private (pre-launch) page never leaks through this URL to a stranger; a
  // cookie-guest or signed-in host passes. Bounce blocked strangers to the
  // public page rather than 404 (same UX the recap route uses).
  if (!(await canViewSlugEvent(event.event_id, event.landing_page_visibility))) {
    redirect(`/${slug}`);
  }

  // (2) Phase gate — the keepsake is a POST-event artifact. Anonymous visitors
  // only see it once the event is past (lifecycle === 'editorial'); a signed-in
  // HOST may preview it any time (mirrors the page's ?phase=editorial host
  // preview allowance). Pre-event, a non-host is bounced to the live page.
  const isEditorialPhase =
    getLifecyclePhase(
      event.event_date,
      venueTimezone(clockRowOf(event)),
      (event as { event_end_date?: string | null }).event_end_date ?? null,
      undefined,
      // The Invitation's opening date cannot move 'editorial' — only the Save the Date / Invitation split.
      null,
      null,
      (event as { event_date_precision?: string | null }).event_date_precision,
    ) === 'editorial';
  if (!isEditorialPhase) {
    const hostPreview = await isSignedInEventHost(event.event_id);
    if (!hostPreview) redirect(`/${slug}`);
  }

  // Load the SAME editorial data the on-screen editorial renders. A null is "not ready yet"; a THROW is a failed
  // read and reaches the guest boundary (🔌 A4-46) — never "This keepsake isn't ready to print yet", a claim about
  // the hosts.
  let data: EditorialData | null = null;
  data = await loadEditorialData(event.event_id);

  /*
    (3) AUDIENCE GATE — the SAME question the on-screen story asks, because this
    route reads the SAME loader and would otherwise be the way around it.

    🔑 THIS ROUTE IS WHY THE GATE HAD TO BE ON THE DATA. Every other public
    surface renders through `EditorialContent`, which now refuses a story its
    viewer may not read; this one takes the loader directly and prints the words
    itself. Gating only the component would have left a couple's "only me" story
    fully readable at /<slug>/print.

    🔴 `belongsToEvent` WAS THE LITERAL `true`, AND THE SENTENCE THAT JUSTIFIED
    IT WAS FALSE. It read "canViewSlugEvent admits the event's own people, so the
    audience narrows within that" — but that gate OPENS with
    `if (openToStrangers(visibility)) return true`, and `openToStrangers` is
    public||unlisted. On any celebration the couple had made public or unlisted
    it admits a stranger OUTRIGHT and establishes nothing whatever about
    belonging — while `storyAudienceAdmits`, whose entire answer for a story kept
    to `'event'` is `return viewer.belongsToEvent`, was therefore saying yes to
    everybody. An anonymous visitor could print, in full, the story the couple
    had restricted to the people of their day, while the page beside it correctly
    refused them the same words. `robots: noindex` is not access control either.

    ⚖ IT IS DERIVED NOW, THROUGH THE SAME RULE THE SCREEN USES
    (`_lib/belongs-to-this-event.ts`), and it FAILS CLOSED: this route has no
    page above it to hand the facts down, so it establishes them itself and any
    arm it cannot establish stays `false`.
      · the guest pass — a redeemed invitation for THIS event, on this device;
      · the booked supplier — answered by the SAME probe the event page uses,
        never a second copy of that query.
    `isSignedInEventHost` remains the host arm, and a host is admitted at every
    audience before belonging is consulted at all.

    🔴 AND THE SUPPLIER ARM WAS TOO WIDE UNTIL 2026-08-27. It asked whether the
    booking read returned ANYTHING — i.e. whether a LINK existed — while the
    event page's own lock screen asked the row's STATUS. `acceptReuseRequest`
    mints a linked row at 'shortlisted' for an offer the couple has still to
    lock, so a supplier the couple was merely CONSIDERING counted as one of the
    people of the day and could print, in full, a story kept to them. The rule
    is shared now (`viewerIsBookedSupplier`), so the sheet and the screen cannot
    hold two opinions about who was booked.
  */
  const guestSession = await readGuestSession();
  const holdsGuestPass = guestSession?.event_id === event.event_id;
  // Only ask the supplier question while it can still change the answer — a
  // pass already admits them, and a stranger costs nothing to refuse.
  let isBookedSupplier = false;
  if (!holdsGuestPass) {
    const user = await getCurrentUser();
    if (user) {
      isBookedSupplier = await viewerIsBookedSupplier(event.event_id, user.id);
    }
  }
  const printViewer = {
    isHost: await isSignedInEventHost(event.event_id),
    belongsToEvent: belongsToThisEvent({ holdsGuestPass, isBookedSupplier }),
  };
  if (data && data.audience && !storyAudienceAdmits(data.audience, printViewer)) {
    redirect(`/${slug}`);
  }

  /*
    (3b) THE LAYER FENCE — the same second question the screen asks, for the same
    reason this route asks the first one: it takes the loader directly, so gating
    only `EditorialContent` would make the printable keepsake the way around it.
    A guest layer withheld on screen and printed onto an A3 sheet is the worse
    leak of the two, because paper does not revalidate.
  */
  if (data) data = redactStoryLayers(data, printViewer);

  /*
    (3c) THE MOMENTS THE HOST ARRANGED BY HAND (step 7 of
    `10_WHAT_IS_LEFT_SESSIONS_2026-09-10.md`) — reused by BOTH formats below,
    never a second renderer. `loadStoryPages` is the one door (step 3's
    `loadStoryArrangement`, applying S3's guest layer and S14's consent veto)
    — this route never reads the arrangement any other way, same as the
    public page (`the-public-story-reads-the-arrangement-once.test.ts`).
    Empty for a story in Automatic, so an unarranged keepsake prints exactly
    as before this step.
  */
  const sheets: DrawnSheet[] = data
    ? await loadStoryPages(createAdminClient(), event.event_id, printViewer, (key) =>
        displayUrlForStoredAsset(key),
      ) // 🔌 A4-46: a failed read throws — never the automatic layout printed as if nothing were arranged.
    : [];

  if (!data) {
    return (
      <main
        className={rootClassName}
        style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <style dangerouslySetInnerHTML={{ __html: (format === 'a4' ? KEEPSAKE_A4_CSS : KEEPSAKE_CSS) + KEEPSAKE_SCREEN_CSS }} />
        <p style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', color: '#e7e2d6', fontSize: 18 }}>
          This keepsake isn&rsquo;t ready to print yet.
        </p>
      </main>
    );
  }

  // Composed copy (headline / deck / lead paragraphs / pull quote), same source
  // as the editorial, wrapped so a compose failure still prints a bare headline.
  let copy: ComposedCopy;
  try {
    copy = composeCopy(data);
  } catch {
    /* 🗣 A4-47 (final check, SW-WEDDING): the bare fallback never announces a marriage. It prints the event's own
       name under the event type's own word ("The Wedding", "The Birthday", "The Gathering" at a wake) —
       `untitledEventName` reads the ONE solemn signal inside event-words.ts, so this page makes no second check. */
    copy = {
      superKicker: untitledEventName(words),
      headline: data.displayName?.trim() || untitledEventName(words),
      deck: '',
      byline: 'By the Setnayan Desk',
      leadParagraphs: [],
      pullQuote: null,
    };
  }

  // The couple's mark, resolved exactly like the editorial masthead (we force it
  // STILL at render time by passing animatedMonogram=false in PrintSheet).
  let mono: HeroMonogramData | null = null;
  try {
    const admin = createAdminClient();
    const { data: monoRow } = await admin
      .from('events')
      .select(`${HERO_MONOGRAM_COLUMNS}, logo_wanted`)
      .eq('event_id', event.event_id)
      .maybeSingle();
    mono = await resolveEventMonogram(admin, event.event_id, monoRow);
  } catch {
    mono = null;
  }

  // Free-tier watermark parity — reuse EXACTLY the flag the editorial colophon
  // uses (data.sections is content, not the watermark; the watermark is the
  // COUPLE_WEBSITE_PRO perk). data.ts doesn't carry it, so resolve it here the
  // same way editorial-content.tsx does.
  let hideWatermark = false;
  try {
    hideWatermark = await eventProPlanActive(createAdminClient(), event.event_id); // 💎 the Pro PLAN's perk (2026-11-19)
  } catch {
    hideWatermark = false;
  }

  // The QR encodes the canonical living-story URL, in the event's LOOK (lib/qr-look.ts
  // — the Setnayan mark for a free event, the couple's own on Event Pro), through
  // the same level-H, quiet-zone renderer every guest QR uses. Best-effort: a QR
  // failure just drops the code, never the sheet.
  const storyUrl = `${SITE_URL}/${event.slug ?? slug}`;
  let qrSvg = '';
  // 🔳 The couple switched the event QR OFF (Info › Your Event Hub › QR, owner 2026-10-07).
  if ((event as { qr_shown?: boolean | null }).qr_shown !== false) {
    try {
      const look = await resolveEventQrLook(createAdminClient(), event.event_id, event);
      qrSvg = await renderStyledUrlQrSvg(storyUrl, look, 240);
    } catch {
      qrSvg = '';
    }
  }

  /*
    ══ THE VERSION STAMP ON PAPER (`07` Q6, ruled 2026-09-09 · 08 step 4.1) ═══

    Read HERE, and deliberately not threaded through `loadEditorialData`. This is
    a fact about the printed ARTEFACT — when was this sheet true — not a part of
    the story's content, and every other reader of `EditorialData` would have had
    to carry a field it has no use for.

    ⚠ NO VERSION ⇒ NO STAMP, never today's date. `readStoryVersionAt` answers
    `null` for a refused read AND for a thrown one, `printedStampLine` returns
    null for that, and the colophon prints nothing. A copy we cannot date is
    exactly the copy printed before this shipped; stamping it with today would
    be the lie the whole feature exists to avoid.
  */
  const stampLine = printedStampLine(
    await readStoryVersionAt(event.event_id),
    typeof event.timezone === 'string' ? event.timezone : null,
  );

  return (
    /* The paper is drawn small on a phone: an iPhone may bring it closer (`zoom-guard.tsx`). */
    <main className={rootClassName} data-allow-zoom="">
      <style dangerouslySetInnerHTML={{ __html: (format === 'a4' ? KEEPSAKE_A4_CSS : KEEPSAKE_CSS) + KEEPSAKE_SCREEN_CSS }} />
      <PrintToolbar backHref={`/${event.slug ?? slug}`} format={format} />
      {format === 'a4' ? (
        <A4Sheet
          data={data}
          words={words}
          copy={copy}
          mono={mono}
          qrSvg={qrSvg}
          hideWatermark={hideWatermark}
          stampLine={stampLine}
          sheets={sheets}
        />
      ) : (
        <PrintSheet
          data={data}
          words={words}
          copy={copy}
          mono={mono}
          qrSvg={qrSvg}
          hideWatermark={hideWatermark}
          stampLine={stampLine}
          sheets={sheets}
        />
      )}
    </main>
  );
}
