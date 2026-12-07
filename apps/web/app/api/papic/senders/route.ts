import { NextResponse } from 'next/server';
import { readGuestSession } from '@/lib/guest-session';
import { createClient } from '@/lib/supabase/server';
import { papicOwnerTag } from '@/lib/papic-upload/owner-tag.server';
import type { UploadContext } from '@/lib/papic-upload/replayer';

// GET /api/papic/senders?event=<event id>
//
// 📤 SENDING GOES ON AFTER THE ✕ (live fault 6 Dec 2026, the owner's own event: two clips waited ~100 minutes, until
// the camera was opened again). The phone's queue (lib/papic-upload/) sends only the shots of a camera open on the page
// (`register` — review 2026-10-23, blocker 2), and the Event Hub had none. The sender (`app/papic/_components/papic-sender.tsx`,
// mounted once by `[slug]/layout.tsx` and `dashboard/[eventId]/layout.tsx`) asks THIS route which of the phone's waiting shots are this viewer's own — the
// SAME two identities the cameras stamp:
//   · guest lane — the guest pass for THIS event (`readGuestSession`), tagged exactly as `/papic/guest` tags it
//     (`papicOwnerTag('guest', guest_id, event_id)`);
//   · seat lane — the seats THIS signed-in account has claimed on the event. RLS returns a seat row to its claimer only
//     (`paparazzi_seats_claimer_read`), the same read that authorises `/papic/seat/[token]` and the seat lane itself; a
//     seat camera's shots carry its token (`papic-guest-capture.tsx` `shotOwner`), so the token is what is answered —
//     to the one account the seat page already shows it to.
// Asked only when the phone holds shots for this event. Every send is still checked by its lane (owner tag, claimer).
// A refused read → 503 (the sender asks again later); never "nobody" — that would read as nothing to send.
// Never cached (`private, no-store`): the answer is this phone's.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NOT_HELD = { 'Cache-Control': 'private, no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const eventId = new URL(req.url).searchParams.get('event') ?? '';
  if (!UUID.test(eventId)) return NextResponse.json({ error: 'bad_request' }, { status: 400, headers: NOT_HELD });

  try {
    const supabase = await createClient();
    const [session, { data: auth }] = await Promise.all([readGuestSession({ eventId }), supabase.auth.getUser()]);
    const contexts: UploadContext[] = [];
    if (session && session.event_id === eventId) {
      contexts.push({ lane: 'guest', eventId, ownerTag: papicOwnerTag('guest', session.guest_id, eventId) });
    }
    const userId = auth?.user?.id ?? null;
    if (userId) {
      const { data: seats, error } = await supabase
        .from('paparazzi_seats')
        .select('claim_qr_token')
        .eq('event_id', eventId)
        .eq('claimer_user_id', userId)
        .is('revoked_at', null);
      if (error) {
        console.error('[supabase-error] app/api/papic/senders/route.ts · from:paparazzi_seats.select', error);
        return NextResponse.json({ error: 'unreadable' }, { status: 503, headers: NOT_HELD });
      }
      for (const s of (seats ?? []) as Array<{ claim_qr_token: string | null }>) {
        if (s.claim_qr_token) contexts.push({ lane: 'seat', eventId, ownerTag: s.claim_qr_token });
      }
    }
    return NextResponse.json({ contexts }, { headers: NOT_HELD });
  } catch {
    return NextResponse.json({ error: 'unreadable' }, { status: 503, headers: NOT_HELD });
  }
}
