import { NextResponse } from 'next/server';
import sharp from 'sharp';
import { renderStyledUrlQrPng } from '@/lib/qr';
import { resolveEventQrLook } from '@/lib/qr-look.server';
import { createClient } from '@/lib/supabase/server';
import { PART_CLOSED_TITLE, partIsClosed } from '@/lib/part-closed.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeRolePalette } from '@/lib/mood-board';
import { publicEventUrl, resolveEventOwnerSlug } from '@/lib/public-event-url';
import { renderVenueSvg, sanitizeReceptionDesign, type ReceptionDesign } from '@/lib/reception-scene';
import { buildConceptPdf } from '@/lib/concept-pdf';
import { safeFetchImageBytes } from '@/lib/safe-image-fetch';

export const dynamic = 'force-dynamic';
// Server-side render (scene raster + image fetches + pdf-lib) — give it a
// generous-but-bounded budget so a slow image host can't hang the function.
export const maxDuration = 20;

// Bound the work — the grid shows 6 inspirations.
const MAX_INSPIRATIONS = 6;

export async function GET(req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await ctx.params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse('Unauthorized', { status: 401 });
  if (await partIsClosed(eventId, 'mood_board')) return new NextResponse(PART_CLOSED_TITLE.mood_board, { status: 403 });

  // ⚠ RLS SCOPES THIS TO A MEMBER OF THE EVENT, NOT TO THE COUPLE. The
  // sentence here used to say "the couple", and `events_moderator_read`
  // admits every accepted delegate — so a helper reaches this route too.
  // That is fine for a mood board, which carries no guest identity; it is
  // written down because the same wrong sentence sat on two seating exports
  // where it was load-bearing.
  const { data: event } = await supabase
    .from('events')
    .select(
      'display_name, slug, event_date, event_date_precision, monogram_text, monogram_color, monogram_style, monogram_font_key, monogram_frame_key, monogram_custom_svg, monogram_uploaded_svg, role_palette, style_preferences, logo_wanted, reception_design, moodboard_theme_name, moodboard_theme_description',
    )
    .eq('event_id', eventId)
    .maybeSingle();
  if (!event) return new NextResponse('Event not found', { status: 404 });

  const { data: inspoRows, error: inspoRowsError } = await supabase
    .from('event_inspiration_assets')
    .select('image_url, slot_position')
    .eq('event_id', eventId)
    .is('removed_at', null)
    .order('slot_position', { ascending: true })
    .limit(40);
  if (inspoRowsError) {
    logQueryError(
      'MoodBoardConceptPdf.inspiration',
      inspoRowsError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }

  // ---- palette + role colors (mirror the Mood Board page) -----------------
  const palette = sanitizeRolePalette(event.role_palette ?? {});
  const reception = palette.reception ?? [];
  const swatches = Array.from(
    new Set([
      ...reception,
      ...(palette.bride ?? []),
      ...(palette.groom ?? []),
      ...(palette.wedding_party ?? []),
      ...(palette.guest ?? []),
    ]),
  ).slice(0, 6);
  // Through the sanitizer (not a bare cast) so the multi-select cap and the
  // valid-option-id rule hold on the way into the PDF too.
  const design: ReceptionDesign = sanitizeReceptionDesign(event.reception_design);
  const roleColors = {
    bride: palette.bride?.[0],
    groom: palette.groom?.[0],
    party: palette.wedding_party?.[0],
    guest: palette.guest?.[0],
    guestPalette: palette.guest ?? [],
  };

  // ---- rasterize the stylized scene (the "custom template"), 3:2 ----------
  let scenePng: Uint8Array;
  try {
    const svg = renderVenueSvg(design, reception, roleColors);
    const buf = await sharp(Buffer.from(svg), { density: 150 })
      .resize(1200, 800, { fit: 'cover' })
      .png()
      .toBuffer();
    scenePng = new Uint8Array(buf);
  } catch {
    // 1×1 fallback so the PDF still generates.
    scenePng = new Uint8Array(
      await sharp({ create: { width: 1, height: 1, channels: 3, background: '#ECE6DD' } })
        .png()
        .toBuffer(),
    );
  }

  // ---- fetch + square-crop the inspirations -------------------------------
  const urls = (inspoRows ?? [])
    .map((r) => r.image_url)
    .filter((u): u is string => typeof u === 'string' && u.length > 0)
    .slice(0, MAX_INSPIRATIONS);
  const inspirations: Uint8Array[] = [];
  await Promise.all(
    urls.map(async (url) => {
      // SSRF-guarded + timed-out fetch (the image_url column can, by schema,
      // hold a host-pasted URL once url_paste ships).
      const bytes = await safeFetchImageBytes(url);
      if (!bytes) return;
      try {
        const png = await sharp(Buffer.from(bytes), {
          limitInputPixels: 24_000_000, // reject decompression-bomb images
          failOn: 'truncated',
        })
          .resize(600, 600, { fit: 'cover' })
          .png()
          .toBuffer();
        inspirations.push(new Uint8Array(png));
      } catch {
        /* skip undecodable image */
      }
    }),
  );

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://setnayan-platform-web.vercel.app';

  // Setnayan mark (optional).
  let logoPng: Uint8Array | null = null;
  try {
    const res = await fetch(`${appUrl}/brand/setnayan-mark-512.png`, {
      cache: 'force-cache',
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) logoPng = new Uint8Array(await res.arrayBuffer());
  } catch {
    logoPng = null;
  }

  // Event Hub QR (optional), in the event's look (lib/qr-look.ts). Nested /u/
  // under the cutover flag, bare root otherwise (self-noops OFF; no query
  // pre-cutover).
  let qrPng: Uint8Array | null = null;
  if (event.slug) {
    const admin = createAdminClient();
    const ownerSlug = await resolveEventOwnerSlug(admin, eventId);
    try {
      const look = await resolveEventQrLook(admin, eventId, event);
      const png = await renderStyledUrlQrPng(publicEventUrl(appUrl, event.slug, ownerSlug), look, 320);
      qrPng = new Uint8Array(png);
    } catch {
      qrPng = null;
    }
  }

  const pdf = await buildConceptPdf({
    appUrl,
    event: {
      display_name: event.display_name,
      slug: event.slug,
      event_date: event.event_date,
      event_date_precision: event.event_date_precision,
      monogram_text: event.monogram_text,
      monogram_color: event.monogram_color,
      monogram_style: event.monogram_style,
      monogram_font_key: event.monogram_font_key,
      monogram_frame_key: event.monogram_frame_key,
      monogram_custom_svg: event.monogram_custom_svg,
      monogram_uploaded_svg: event.monogram_uploaded_svg,
    },
    design,
    palette: swatches,
    scenePng,
    resultPng: null, // Mood Board renders were retired 2026-10-26 — the stylised scene is the hero
    inspirations,
    logoPng,
    qrPng,
    theme: {
      name: (event as { moodboard_theme_name?: string | null }).moodboard_theme_name ?? null,
      description:
        (event as { moodboard_theme_description?: string | null }).moodboard_theme_description ??
        null,
    },
  });

  const safeName = (event.display_name || 'Wedding')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  return new NextResponse(new Uint8Array(pdf), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="Concept-${safeName}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
