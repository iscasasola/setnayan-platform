import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { readGuestSession } from '@/lib/guest-session';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { writeGuestShareChoice } from '@/lib/papic-share-choice';

// POST /api/papic/guest-share-choice
//
// 🔒 A guest answers "Can the hosts feature your shots on their event page?" — once, before the camera opens ('ask'),
// or changes it in the camera's settings ('settings') (owner 5 Dec 2026, `papic_share_permission_first_2026-12-05`).
// guest_id comes from the setnayan_guest_session cookie — never the client — so a guest only ever answers for
// themself, in this event. Turning it off takes down every featured shot of theirs at once (the RPC), so the event
// page is revalidated. RA 10173: withdrawing is as easy as granting, and both are recorded.
//
// Body: { share: boolean, via: 'ask' | 'settings' } → { ok, share, takenDown } | { error }

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await readGuestSession();
  if (!session) return NextResponse.json({ error: 'no_session' }, { status: 401 });

  let body: { share?: unknown; via?: unknown };
  try {
    body = ((await req.json()) ?? {}) as typeof body;
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  if (typeof body.share !== 'boolean' || (body.via !== 'ask' && body.via !== 'settings')) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }

  // The signed-in account that answered, when there is one (the consent record names it). A guest with no account
  // answers through their guest link alone.
  let userId: string | null = null;
  try {
    const { data } = await (await createClient()).auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    userId = null;
  }

  const admin = createAdminClient();
  const saved = await writeGuestShareChoice(admin, { guestId: session.guest_id, share: body.share, via: body.via, userId });
  if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: saved.error === 'not_found' ? 404 : 500 });

  if (saved.takenDown > 0) {
    const { data: ev, error } = await admin.from('events').select('slug').eq('event_id', session.event_id).maybeSingle();
    if (error) console.error('[supabase-error] app/api/papic/guest-share-choice/route.ts · events.select', error);
    const slug = (ev as { slug?: unknown } | null)?.slug;
    if (typeof slug === 'string' && slug) revalidatePath(`/${slug}`, 'layout');
  }
  return NextResponse.json(saved);
}
