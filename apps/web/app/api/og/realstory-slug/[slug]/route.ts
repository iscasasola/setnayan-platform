import { type NextRequest } from 'next/server';

import { createAdminClient } from '@/lib/supabase/admin';
import { formatEventDate } from '@/lib/events';
import { loadEditorialData } from '@/app/[slug]/_components/editorial/data';
import { articleFor, eventWordsFor } from '@/app/[slug]/_lib/event-words';
import {
  renderRealStoryOgJpeg,
  renderCoupleMonogramOgJpeg,
  type RealStoryCardFormat,
} from '@/lib/social/realstory-card';

/**
 * GET /api/og/realstory-slug/[slug]?format=og|square|story — the Open Graph
 * share card for a REAL couple's editorial at /[slug] (vs
 * /api/og/realstory/[slug], which serves the curated samples). Used as the
 * `og:image` on the couple's own page so a Facebook/Pinterest share of their
 * wedding shows the editorial card — their hero photo when published, with the
 * white-type scrim — deep-linking to the editorial.
 *
 *   og     1200×630   link unfurl (default — the og:image)
 *   square 1080×1080  feed post (Instagram / Facebook)
 *   story  1080×1920  Reels / TikTok / IG-FB Stories (9:16)
 *
 * square/story (share-asset completion 2026-07-17, mirroring #3294's recap
 * route): the postable FILE-ASSETS behind the editorial's "Save story card"
 * button + the vendor dashboard's featured-story card. They render ONLY on the
 * published branch (the same publish gate as the og card) and carry the subtle
 * "made with Setnayan" mark; the unpublished MONOGRAM fallback stays the
 * 1200×630 unfurl card regardless of format — there is no story-asset for an
 * unpublished editorial.
 *
 * Card per phase: a PUBLISHED editorial → the editorial card (hero photo +
 * scrim); otherwise → the couple's own MONOGRAM card (their mark + names + date
 * on cream, mirroring their /[slug] hero), so a shared invitation always shows
 * THEM, and the editorial card takes over the moment their story goes live. Only
 * a missing event / render failure 302s to the static brand image. The
 * RA 10173 public-showcase consent gates the /realstories INDEX, not the couple
 * sharing their OWN public page, so it isn't required here.
 *
 * Public (crawlers fetch with no session), Node runtime (native satori/sharp).
 * Shorter cache than the immutable sample route — a couple can republish or
 * swap their hero photo, and we want the card to refresh within the hour.
 */
export const runtime = 'nodejs';

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com'
).replace(/\/$/, '');
const DEFAULT_OG = `${SITE_URL}/brand/og-card.webp`;

const CARD_HEADERS = {
  'Content-Type': 'image/jpeg',
  'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
} as const;

const FORMATS = new Set<RealStoryCardFormat>(['og', 'square', 'story']);

function jpegResponse(buffer: Buffer): Response {
  return new Response(new Uint8Array(buffer), { headers: CARD_HEADERS });
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const raw = req.nextUrl.searchParams.get('format') ?? 'og';
  const format: RealStoryCardFormat = FORMATS.has(raw as RealStoryCardFormat)
    ? (raw as RealStoryCardFormat)
    : 'og';
  try {
    const admin = createAdminClient();
    const { data: ev } = await admin
      .from('events')
      .select('event_id, display_name, event_date, monogram_text, monogram_color')
      .eq('slug', slug)
      .maybeSingle();
    const event = ev as {
      event_id?: string;
      display_name?: string | null;
      event_date?: string | null;
      monogram_text?: string | null;
      monogram_color?: string | null;
    } | null;
    if (!event?.event_id) return Response.redirect(DEFAULT_OG, 302);

    // A PUBLISHED editorial → the editorial card (hero photo + scrim).
    const data = await loadEditorialData(event.event_id);
    if (data?.published) {
      // 🚨 THIS SAID "A wedding in Cebu" FOR EVERY KIND OF STORY. The editorial
      // shelf refuses no event type — `EDITORIAL_EXCLUDED_EVENT_TYPES` is
      // deliberately EMPTY on the owner's 2026-08-15 ruling ("all sixteen
      // kinds"), and this route's own gate is `data.published`, which asks the
      // editorial's status and nothing about its type. So a published wake in
      // Cebu unfurled on Facebook as "A wedding in Cebu", and the 1080×1920
      // story card the family downloads to post said the same.
      //
      // `data.eventType` was on the object the whole time, seven lines from
      // `venueCity` in the loader, and its own docblock exists because this
      // exact class of bug already produced "Mateo Turns Seven Are Married".
      //
      // 🔑 `articleFor` because the noun is resolved now: "An anniversary in
      // Cebu", not "A anniversary in Cebu".
      //
      // ⚖ AND A MISSING TYPE TAKES THE NEUTRAL ARM RATHER THAN THE DEFAULT.
      // `eventWordsFor(null)` resolves to WEDDING by the guest tree's own
      // convention, which is right where the fallback is a plain noun on a page
      // — and wrong here, where it would put the word "wedding" on a public
      // share card for an event whose kind we do not know. An unknown occasion
      // gets described as a Setnayan story, not guessed at.
      const words = data.eventType ? await eventWordsFor(data.eventType) : null;
      const descriptor =
        data.venueCity && words
          ? `${articleFor(words.eventWord) === 'an' ? 'An' : 'A'} ${words.eventWord} in ${data.venueCity}`
          : 'A Setnayan Real Story';
      const jpeg = await renderRealStoryOgJpeg(
        {
          coupleNames: data.displayName,
          descriptor,
          dateLabel: data.eventDateFormatted ?? '',
          palette: data.monogramColor ? [data.monogramColor] : [],
          isSample: false,
          // Prefer the STABLE streaming media URL (survives presign expiry across
          // a crawler's cache re-fetch); fall back to the presigned hero.
          heroPhotoUrl: data.heroStableUrl ?? data.heroPhotoUrl,
        },
        format,
      );
      return jpegResponse(jpeg);
    }

    // Otherwise (invitation / Save-the-Date phase, no editorial yet) → the
    // couple's own MONOGRAM card, mirroring their /[slug] hero, so a shared
    // invitation shows THEIR mark + names + date — not the generic brand image
    // (owner 2026-06-21 "why is the cover photo … not the look of the page").
    const jpeg = await renderCoupleMonogramOgJpeg({
      coupleNames: event.display_name ?? '',
      dateLabel: event.event_date ? formatEventDate(event.event_date) : '',
      monogramText: event.monogram_text ?? null,
      monogramColor: event.monogram_color ?? null,
    });
    return jpegResponse(jpeg);
  } catch {
    return Response.redirect(DEFAULT_OG, 302);
  }
}
