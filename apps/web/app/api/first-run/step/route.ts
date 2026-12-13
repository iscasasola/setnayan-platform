/**
 * POST /api/first-run/step — THE FIRST-RUN STEP BEACON (owner 7 Dec 2026, "step recording ships first").
 *
 * The screens of a new host's first run fire this once each, after they have drawn
 * (`app/_components/first-run-beacon.tsx`). It is a SEPARATE request, never part of a page's own reads, and it is a
 * plain same-origin POST (`navigator.sendBeacon`, else a `keepalive` fetch) rather than a server action: a pending
 * server action holds the router's queue, so the person's own next save would wait behind it and a navigation would
 * add a refresh. The shipped Event Hub beacon (`/api/hub/seen`) is the same shape.
 *
 *   · Who: ONLY the signed-in account, from its own session — never from the body. The write goes through the
 *     person's own client, and RLS admits only their own rows (`first_run_steps_own_insert`).
 *   · What: one step from `lib/first-run-steps.ts`, checked by `parseFirstRunStep`. Anything else is dropped.
 *   · Always 204, never an error to the page, never a cookie set.
 */
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { isAuthCookieName } from '@/lib/hub-view-key';
import { parseFirstRunStep } from '@/lib/first-run-steps';
import { writeFirstRunStep } from '@/lib/first-run-steps.server';

export const runtime = 'nodejs';
// A beacon is never cached.
export const dynamic = 'force-dynamic';

const done = () => new NextResponse(null, { status: 204 });

export async function POST(req: Request) {
  let input: ReturnType<typeof parseFirstRunStep> = null;
  try {
    // text, not json(): `navigator.sendBeacon` posts a text/plain body (no preflight).
    const raw = await req.text();
    if (raw.length > 512) return done();
    input = parseFirstRunStep(JSON.parse(raw));
  } catch {
    return done();
  }
  if (!input) return done();

  try {
    // No session cookie → no account → nothing to record, and no auth round trip spent finding that out.
    const jar = await cookies();
    if (!jar.getAll().some((c) => isAuthCookieName(c.name))) return done();
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    const user = data?.user ?? null;
    if (!user) return done();
    await writeFirstRunStep(
      supabase as unknown as Parameters<typeof writeFirstRunStep>[0],
      { id: user.id, created_at: user.created_at ?? null },
      input,
    );
  } catch (err) {
    // Best-effort: a step that could not be recorded is a missing row, never a broken page.
    console.error('[supabase-error] app/api/first-run/step/route.ts · threw', err);
  }
  return done();
}
