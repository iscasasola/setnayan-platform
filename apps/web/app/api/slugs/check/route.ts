import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSlugTaken, isValidSlug } from '@/lib/slugs';
import { isSlugForwarding } from '@/lib/slug-availability';
import { clientIp } from '@/lib/client-ip';
import { enforceRateLimit, rateLimited429 } from '@/lib/with-rate-limit';
import { wholeSlug } from '@/lib/whole-slug';

// Live-availability endpoint for the slug field per spec § Customer slug.
// Anon DB-hitting availability oracle → rate-limited 60/min per IP. (Vercel does
// NOT provide a per-endpoint limit; the earlier "edge limits" claim was false.)

type Response =
  | { status: 'current' }
  | { status: 'available'; slug: string }
  | { status: 'taken'; suggestions: string[] }
  | { status: 'invalid_format'; reason: string }
  | { status: 'reserved'; reason: string };

export async function GET(request: NextRequest): Promise<NextResponse> {
  const rl = await enforceRateLimit('slug_check', clientIp(request.headers), { limit: 60, windowSecs: 60 });
  if (!rl.ok) return rateLimited429(rl.retryAfterSecs);

  const url = new URL(request.url);
  const slug = (url.searchParams.get('slug') ?? '').trim().toLowerCase();
  const entityId = url.searchParams.get('entity_id') ?? '';
  const entityType = url.searchParams.get('entity_type') ?? 'event';

  if (!slug) {
    return NextResponse.json({
      status: 'invalid_format',
      reason: 'Slug is required.',
    });
  }

  if (!isValidSlug(slug)) {
    if (slug.length < 3 || slug.length > 32) {
      return NextResponse.json({
        status: 'invalid_format',
        reason: 'Slugs must be 3–32 characters.',
      });
    }
    if (!/^[a-z0-9-]+$/.test(slug)) {
      return NextResponse.json({
        status: 'invalid_format',
        reason: 'Lowercase letters, numbers, and hyphens only.',
      });
    }
    return NextResponse.json({
      status: 'reserved',
      reason: 'That slug is reserved by Setnayan.',
    });
  }

  // Only event slugs are supported in V1; vendor slugs land with iteration 0022.
  if (entityType !== 'event') {
    return NextResponse.json({
      status: 'invalid_format',
      reason: 'Unsupported entity type.',
    });
  }

  const admin = createAdminClient();
  const { data: clash } = await admin
    .from('events')
    .select('event_id, slug')
    .ilike('slug', wholeSlug(slug))
    .maybeSingle();

  if (!clash) {
    // ⚠ NO EVENT OWNS IT — THAT IS NOT THE SAME AS FREE. A renamed event keeps
    // forwarding its old address (window: SLUG_FORWARDING_MONTHS in
    // lib/slug-forwarding-window.ts — do not restate the figure here), so the
    // word is still carrying printed invitations and shared links. Handing it
    // to a new couple lands those guests on a stranger's page.
    const forwarding = await isSlugForwarding(admin, slug, { eventId: entityId || null });
    if (!forwarding) {
      return NextResponse.json({ status: 'available', slug });
    }
    const suggestions = await suggestAlternatives(admin, slug);
    return NextResponse.json({ status: 'taken', suggestions });
  }

  if (entityId && clash.event_id === entityId) {
    return NextResponse.json({ status: 'current' });
  }

  // Suggest 3 alternatives.
  const suggestions = await suggestAlternatives(admin, slug);
  return NextResponse.json({ status: 'taken', suggestions });
}

async function suggestAlternatives(
  admin: ReturnType<typeof createAdminClient>,
  base: string,
): Promise<string[]> {
  const candidates: string[] = [];
  const yearSuffix = new Date().getFullYear().toString();

  const tries = [
    base.replace(/-/g, ''),
    `${base}-${yearSuffix}`,
    `${base}-wedding`,
    `${base}-and-friends`,
    `our-${base}`,
  ];

  for (const candidate of tries) {
    if (candidates.length >= 3) break;
    if (!isValidSlug(candidate)) continue;
    // isSlugTaken covers the forwarding ledger too — never suggest a word that
    // is still redirecting someone else's guests.
    if (!(await isSlugTaken(admin, candidate))) candidates.push(candidate);
  }
  return candidates;
}
