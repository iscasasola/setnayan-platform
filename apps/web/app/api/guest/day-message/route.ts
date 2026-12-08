import { NextResponse } from 'next/server';
import { readGuestSession } from '@/lib/guest-session';
import { createAdminClient } from '@/lib/supabase/admin';
import { moderateKwentoText } from '@/lib/kwento-moderation';
import { EVENT_CLOCK_COLUMNS, type EventClockRow } from '@/lib/event-clock';
import { eventClockNow } from '@/lib/event-clock.server';
import { pushForBellRow } from '@/lib/notification-emit';
import {
  DAY_MESSAGE_MAX,
  GUEST_DAY_MESSAGE_NOTICE,
  asDayMessageTo,
  dayMessageErrorFor,
  dayMessageNoticesOf,
} from '@/lib/guest-day-message-rule';

// POST /api/guest/day-message — 💬 a guest on the day messages the coordinator (or, with none, the hosts).
//
// The Event Hub day template, owner-approved 8 Dec 2026 (drawing PR #8894, PLAN §5.3): an in-app message, no call.
// The song-request lane's shape (`/api/song-requests`):
//   * Auth = the setnayan_guest_session JWT cookie (zero-account canon). Guests have no auth.uid(), so the write goes
//     through the service-role-only `guest_send_day_message` RPC (migration 20271382547823), which owns the integrity
//     rules (unknown or blocked guest, 5 in a rolling hour, who it goes to) and writes the one stream row and the
//     coordinators' (or hosts') in-app notices.
//   * The day is re-checked HERE, never trusted from the page: messages are open while The Day is (`theDayOpen`, the
//     one clock — 06:00 on the day to 06:00 the morning after the last day, at the venue).
//   * Tier-1 moderation over what the coordinator will read, before the RPC.
//   * 🔑 BOUND TO THE PAGE'S EVENT (review 1, B1 — the papic guest-capture blocker of 23 Oct, same fix): one browser can
//     hold passes to several events (the pass book). The door sends the event it was drawn on; the pass is read FOR THAT
//     event (`readGuestSession({ eventId })`) and a pass to any other event is refused (409 other_event), never used.
//     The writer is told the event too and refuses a guest who is not on it.
//   * The notices the writer wrote are 'urgent' (lib/push-levels.ts): their phone notices go through the one push gate
//     (`pushForBellRow`), after the write, under Promise.allSettled. Once the row is written the route answers 200
//     whatever follows — a 500 there would make the guest's retry send the message twice.
// A static route: it adds no dynamic route to Vercel's count (scripts/check-vercel-route-count.mjs).

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  let body: { body?: unknown; event_id?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  const eventId = typeof body.event_id === 'string' && UUID_RE.test(body.event_id) ? body.event_id : null;
  if (!eventId) return NextResponse.json({ error: 'bad_request' }, { status: 400 });

  const session = await readGuestSession({ eventId });
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (session.event_id !== eventId) return NextResponse.json({ error: 'other_event' }, { status: 409 });
  const text = typeof body.body === 'string' ? body.body.trim() : '';
  if (text.length < 1 || text.length > DAY_MESSAGE_MAX) return NextResponse.json({ error: 'bad_body' }, { status: 400 });
  if (moderateKwentoText(text).state === 'blocked') return NextResponse.json({ error: 'keep_it_sweet' }, { status: 422 });

  const admin = createAdminClient();
  const { data: event, error: eventError } = await admin
    .from('events')
    .select(EVENT_CLOCK_COLUMNS)
    .eq('event_id', eventId)
    .maybeSingle();
  if (eventError) return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  const e = event as (EventClockRow & { venue_latitude: number | null; venue_longitude: number | null }) | null;
  if (!e?.event_date || !eventClockNow(e).theDayOpen) return NextResponse.json({ error: 'not_live' }, { status: 409 });

  const { data, error } = await admin.rpc('guest_send_day_message', {
    p_guest_id: session.guest_id,
    p_event_id: eventId,
    p_body: text,
  });
  if (error) {
    const mapped = dayMessageErrorFor(error.message);
    return NextResponse.json({ error: mapped.error }, { status: mapped.status });
  }
  // ⛔ FROM HERE THE MESSAGE HAS LANDED (review 2 of #8909): nothing below may answer an error, or the guest's retry
  // sends it twice. An unreadable `to` answers null (the door keeps the words it was drawn with); each bell row's phone
  // twin goes through the one gate, settled one by one — the gate catches its own throws, and allSettled holds the
  // line even if a later change lets one escape.
  const to = asDayMessageTo((data as { to?: unknown } | null)?.to);
  await Promise.allSettled(
    dayMessageNoticesOf(data).map((n) =>
      pushForBellRow({ ...n, type: GUEST_DAY_MESSAGE_NOTICE, eventId }),
    ),
  );
  return NextResponse.json({ ok: true, to });
}
