import { type NextRequest } from 'next/server';

import { createAdminClient } from '@/lib/supabase/admin';
import { ogCardVisibleToStrangers } from '@/lib/social/og-card-audience';
import { isRecapPublished, loadRecapCardData } from '@/lib/auto-recap';
import { renderRecapOgJpeg, type RecapCardFormat } from '@/lib/social/recap-card';
import { formatCount } from '@/lib/format-number';
import { wholeSlug } from '@/lib/whole-slug';

/**
 * GET /api/og/recap/[slug]?format=og|square|story — the shareable card for a
 * published Auto-Recap (/[slug]/recap).
 *
 *   og     1200×630   link unfurl (default — the og:image)
 *   square 1080×1080  feed post (Instagram / Facebook)
 *   story  1080×1920  Reels / TikTok / IG-FB Stories (9:16)
 *
 * PUBLIC, no auth — link crawlers (Facebook, Messenger, Viber) fetch the
 * og:image with no Setnayan session, and the recap page's "Save story card"
 * button fetches the ?format=story asset for the native share sheet. The route
 * renders ONLY when the couple has PUBLISHED the recap, from public-safe data
 * (curated gallery / wall-safe derivatives + the wall-approved voice count). An
 * unknown slug or an unpublished recap falls back to the static brand card —
 * never a 500, never a leak. The story/square cards carry a subtle "made with
 * Setnayan" mark (they're Setnayan-composed artifacts — sign-off #4).
 *
 * satori + sharp are native → Node runtime. Not cached hard: the stat line
 * changes as photos/voices land, so a short max-age keeps a re-share fresh
 * within the hour without re-rendering on every crawl.
 */
export const runtime = 'nodejs';
// ⏱ A share picture takes seconds. Without this the function's limit is the
// platform's 300 s, so a stalled read held a crawler for five minutes. The photo
// fetch has its own limit (lib/social/card-photo-fetch.ts); this bounds the rest.
export const maxDuration = 30;

const FORMATS = new Set<RecapCardFormat>(['og', 'square', 'story']);

const CARD_HEADERS = {
  'Content-Type': 'image/jpeg',
  'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
} as const;

function jpegResponse(buffer: Buffer): Response {
  return new Response(new Uint8Array(buffer), { headers: CARD_HEADERS });
}

function brandFallback(): Response {
  return Response.redirect(
    `${(process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/$/, '')}/brand/og-card-2026-11.png`,
    302,
  );
}

function statLine(stats: { photos: number; voices: number; guests: number | null }): string {
  const bits = [`${formatCount(stats.photos)} ${stats.photos === 1 ? 'photo' : 'photos'}`];
  if (stats.voices > 0) bits.push(`${stats.voices} ${stats.voices === 1 ? 'voice' : 'voices'}`);
  if (stats.guests && stats.guests > 0) bits.push(`${stats.guests} guests`);
  return bits.join(' · ');
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!slug) return brandFallback();

  const raw = req.nextUrl.searchParams.get('format') ?? 'og';
  const format: RecapCardFormat = FORMATS.has(raw as RecapCardFormat)
    ? (raw as RecapCardFormat)
    : 'og';

  try {
    const admin = createAdminClient();
    const { data: event } = await admin
      .from('events')
      .select('event_id, landing_page_visibility, scheduled_launch_at, std_launched_at')
      .ilike('slug', wholeSlug(slug))
      .maybeSingle();
    /*
      ── ST-9 · THE SAME SEAL, BEFORE IT HAD ANYTHING TO LEAK ────────────────
      Identical shape to /api/og/realstory-slug: admin read by slug, no
      visibility question. It returns the brand fallback today only because
      `isRecapPublished` below happens to decline — which means the leak was
      LATENT, not absent: the moment a private couple published a recap, their
      names and date became fetchable by anyone who guessed the slug.

      Sealed here, BEFORE the publish check, so the answer cannot depend on a
      gate that exists for an unrelated reason. `brandFallback()` is already
      what a missing event returns, so sealed and missing stay identical.
    */
    if (!event || !ogCardVisibleToStrangers(event)) return brandFallback();

    if (!(await isRecapPublished(event.event_id))) return brandFallback();

    const card = await loadRecapCardData(event.event_id);
    if (!card) return brandFallback();

    const jpeg = await renderRecapOgJpeg(
      {
        coupleNames: card.coupleNames,
        monogramInitials: card.monogramInitials,
        monogramColor: card.monogramColor,
        dateLabel: card.dateLabel,
        statLine: statLine(card.stats),
        heroPhotoUrl: card.heroUrl,
      },
      format,
    );
    return jpegResponse(jpeg);
  } catch {
    return brandFallback();
  }
}
