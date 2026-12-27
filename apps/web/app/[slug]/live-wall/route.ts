import { NextResponse } from 'next/server';
import { askTheEventsDoor } from '../_lib/event-door.server';
import { partDoorHidden } from '../_lib/part-door.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getWallSnapshot, guestWallMirrorActive } from '@/lib/live-wall';
import { liveEdgeHeaders, NOT_HELD, notRemembered, rememberedLiveRead } from '@/lib/live-day-cache';

/**
 * GET /[slug]/live-wall — the freshness feed for the guest-page LiveWallBlock
 * (polled every 25s while the tab is visible during the wedding).
 *
 * Returns ONLY what the venue projector already shows: screened wall-safe
 * derivatives via getWallSnapshot (service-role; NSFW-gated, FaceBlock
 * fail-closed, couple-curatable) + the newest approved Kwento caption.
 * Gate = the event's own door (`askTheEventsDoor`, the one its pages ask), then
 * guestWallMirrorActive: the LIVE_WALL activation AND the couple's choice to
 * mirror the wall onto guests' phones at all. Without any of them, a quiet
 * 404-shaped JSON (no oracle about whether the event exists).
 *
 * This route matters more than it looks. It is a freshness feed, so hiding the
 * block on the page while leaving this open would mean the wall was still one
 * URL away from anyone holding the couple's slug — and the block itself would
 * keep repopulating. Turning the mirror off has to close the data, not the
 * component.
 *
 * Request-driven only — the client timer stops when the tab hides; there is
 * no server-side schedule (house no-cron rule). Remembered per EVENT for a few
 * seconds — see the note below `dynamic`.
 */

export const dynamic = 'force-dynamic';

/*
  🧯 ONE ANSWER PER EVENT, NOT PER PHONE (2026-10-18, live-day polling).

  Every open guest phone asks this every ~25 s, and the answer above is the same for all of them — who is
  asking is settled at the door, per phone, and never inside it (the snapshot is read with `null` for the viewer). It used to be ~10 database reads PER PHONE PER POLL.
  The whole answer is now remembered for the event for `LIVE_DAY_SECONDS` (`lib/live-day-cache.ts`), so the database
  is asked once per event per window however many guests are watching; and a remembered answer is also handed to the
  CDN for a few seconds (`liveEdgeHeaders`), so most polls never reach a function at all — for an event open to
  strangers only: a closed event's answer is never held where the door is not asked.

  ⛔ ONLY AN OPEN WALL IS REMEMBERED. A "closed" answer (404) is never stored and never cached at the edge: the block
  STOPS POLLING FOR GOOD on a 404 (it is a refusal — see live-wall-block.tsx), and `guestWallMirrorActive` and the
  part-door read both close on a failed read (answered 503, so the phone asks again). Remembering one guest's blip as "closed" would switch the wall off on
  every phone at the venue, permanently. A door that could not be read answers 503 (an outage the block retries), not 404.
  A refused challenge read (`challengeMeasured: false`) is honest for this guest and is not handed to the others.
*/
const EDGE = liveEdgeHeaders(5, 10);

type WallAnswer = { status: 200 | 404 | 503; body: Record<string, unknown> };

const NOT_FOUND: WallAnswer = { status: 404, body: { error: 'not_found' } };
const UNREAD: WallAnswer = { status: 503, body: { error: 'unavailable' } };

async function wallAnswer(eventId: string): Promise<WallAnswer> {
  const admin = createAdminClient();

  // Ownership reads off orders.status via eventOwnsSku() (PR4 dead-unlock
  // repair, 2026-06-15) — bundle-aware, mirroring /wall/[eventId]'s door. The
  // old event_software_activations_v2 read had no payment-path writer. Fused
  // with the couple's guest-mirror choice so the permissive half of the
  // question is not reachable on its own from a guest surface.
  const choice = { unread: false };
  if (!(await guestWallMirrorActive(admin, eventId, { onUnread: () => void (choice.unread = true) }))) {
    return notRemembered(choice.unread ? UNREAD : NOT_FOUND);
  }
  // 👁 The couple hid Live on the stage the event is at ("What guests see"): the block is not drawn, and its data
  // closes with it — the same answer as a closed mirror. A read that failed gives nothing out and says so: ask again.
  const hidden = await partDoorHidden(admin, eventId, 'live').catch(() => 'unread' as const);
  if (hidden) return notRemembered(hidden === 'unread' ? UNREAD : NOT_FOUND);

  const snapshot = await getWallSnapshot(eventId, null, { limit: 24 });
  const answer: WallAnswer = {
    status: 200,
    body: {
      tiles: snapshot.tiles,
      count: snapshot.count,
      caption: snapshot.caption
        ? { text: snapshot.caption.text, author: snapshot.caption.author }
        : null,
      challenge: snapshot.challenge,
      challengeMeasured: snapshot.challengeMeasured,
    },
  };
  return snapshot.challengeMeasured ? answer : notRemembered(answer);
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  if (!slug) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const door = await askTheEventsDoor(slug);
  if (door.kind === 'unread') return NextResponse.json({ error: 'unavailable' }, { status: 503, headers: NOT_HELD });
  if (door.kind === 'no') return NextResponse.json(NOT_FOUND.body, { status: 404, headers: NOT_HELD });

  const { eventId } = door;
  const answer = await rememberedLiveRead(`live-wall-v2:${eventId}`, eventId, () => wallAnswer(eventId));
  return NextResponse.json(answer.body, {
    status: answer.status,
    headers: door.open && answer.status === 200 && answer.body.challengeMeasured !== false ? EDGE : NOT_HELD,
  });
}
