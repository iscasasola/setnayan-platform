/**
 * POST /api/std/view — the Save-the-Date view beacon (iteration 0024).
 *
 * The public couple page fires this once per load while it's in its
 * Save-the-Date phase (and never for the couple/coordinators — the beacon is
 * gated off for authed hosts). We count UNIQUE PER DAY per device using a
 * first-party httpOnly cookie ({slug: 'YYYY-MM-DD'}); the database only ever
 * stores an aggregate day→count rollup (event_std_views), so there is no PII
 * and no per-device data at rest (RA 10173).
 *
 * Defence-in-depth: a forged POST can't inflate a non-Save-the-Date page — we
 * re-resolve the event server-side and re-check the lifecycle phase before
 * counting. Writes go through the service-role admin client + the atomic
 * record_std_view() RPC (the table has no INSERT/UPDATE policy).
 */

import { venueTimezone } from '@/lib/event-clock.server';
import { clockRowOf, EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { HOST_MEMBER_TYPES } from '@/app/[slug]/_lib/host-scope';
import { getLifecyclePhase } from '@/lib/invitation-widgets';
import { resolveProfile, surfaceEnabled } from '@/lib/event-type-profile';
import {
  STD_VIEW_COOKIE,
  manilaToday,
  parseStdViewCookie,
  serializeStdViewCookie,
} from '@/lib/std-views';
import { wholeSlug } from '@/lib/whole-slug';

export const runtime = 'nodejs';
// Never cache a beacon POST.
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  // Always 200 — a view beacon must never surface an error to the page, and we
  // don't reveal whether a slug exists / is in phase.
  const ok = NextResponse.json({ ok: true });

  let slug = '';
  try {
    const body: unknown = await req.json();
    if (body && typeof body === 'object' && typeof (body as { slug?: unknown }).slug === 'string') {
      slug = (body as { slug: string }).slug.trim().toLowerCase();
    }
  } catch {
    /* no body → no-op */
  }
  if (!slug || slug.length > 200) return ok;

  const today = manilaToday();

  // Cookie-side dedup: already counted this event today on this device → no-op.
  const store = await cookies();
  const map = parseStdViewCookie(store.get(STD_VIEW_COOKIE)?.value);
  if (map[slug] === today) return ok;

  const admin = createAdminClient();
  const { data: event } = await admin
    .from('events')
    // `timezone` + `event_end_date`: the phase gate below decides whether a
    // page view counts as a Save-the-Date view, and it was answering from the
    // server's UTC clock rather than the venue's.
    .select(`event_id, event_type, ${EVENT_CLOCK_COLUMNS}`)
    .ilike('slug', wholeSlug(slug))
    .maybeSingle();

  // Only count pages whose profile enables the Save-the-Date surface, and only
  // while they're actually in the Save-the-Date phase. (Iteration 0053: the STD
  // beacon is the 'save_the_date' surface; generic profiles disable it, so a
  // non-wedding page never counts — byte-identical to the old `!== 'wedding'`.)
  if (!event) return ok;
  if (!surfaceEnabled(await resolveProfile(event.event_type), 'save_the_date')) return ok;
  if (
    getLifecyclePhase(
      event.event_date,
      venueTimezone(clockRowOf(event)),
      (event as { event_end_date?: string | null }).event_end_date ?? null,
      undefined,
      (event as { std_invitation_launch_date?: string | null }).std_invitation_launch_date ?? null,
      null,
      (event as { event_date_precision?: string | null }).event_date_precision,
    ) !== 'save_the_date'
  )
    return ok;

  // Exclude the couple's / coordinators' OWN visits. The beacon carries the
  // viewer's cookies, so a signed-in HOST (event_members couple/coordinator or
  // an accepted event_moderator) is detected here and skipped. Anonymous and
  // guest-session viewers have no Supabase auth user → counted. Mirrors the
  // page's isAuthedHost check; runs only on a would-be count (post cookie-dedup).
  const userClient = await createClient();
  const {
    data: { user },
  } = await userClient.auth.getUser();
  if (user) {
    const [{ data: member }, { data: moderator }] = await Promise.all([
      admin
        .from('event_members')
        .select('member_type')
        .eq('event_id', event.event_id)
        .eq('user_id', user.id)
        // 🔴 A FOURTH COPY OF THE SAME SHAPE, found by the derived sweep rather
        // than by reading: it selected `member_type` and then answered
        // `if (member || moderator)`, so ANY member row suppressed the count —
        // while the comment above names couple/coordinator. `event_members` is
        // the event's people table and `'guest'` is one of its types, so a guest
        // who scanned the QR had their save-the-date view silently deleted from
        // the couple's own number. Not a disclosure like its three siblings, but
        // the same defect: a column asked for and never compared.
        .in('member_type', [...HOST_MEMBER_TYPES])
        .maybeSingle(),
      admin
        .from('event_moderators')
        .select('moderator_id')
        .eq('event_id', event.event_id)
        .eq('user_id', user.id)
        .not('accepted_at', 'is', null)
        .is('removed_at', null)
        .maybeSingle(),
    ]);
    if (member || moderator) return ok; // host's own visit — never counted
  }

  const { error } = await admin.rpc('record_std_view', {
    p_event_id: event.event_id,
    p_date: today,
  });
  if (error) console.error('[supabase-error] app/api/std/view/route.ts · rpc:record_std_view', error);
  if (error) return ok; // counting is best-effort; never block the page

  // Mark this device as counted for this event today (so refreshes are no-ops).
  ok.cookies.set({
    name: STD_VIEW_COOKIE,
    value: serializeStdViewCookie(map, slug, today),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 400, // ~13 months
  });
  return ok;
}
