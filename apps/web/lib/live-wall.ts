/**
 * apps/web/lib/live-wall.ts — server-side I/O for the Salamisim Live Photo
 * Wall (P1: feed + projection; dark-launched).
 *
 * Pieces:
 *  - ingestToWall(): the after()-hook both capture paths call once the NSFW
 *    screen settles — runs the wall_ingest gate chain (service-role) and
 *    broadcasts the cleared tile on the event's wall channel (fast path; the
 *    projector's reconcile timer is the guaranteed path).
 *  - getWallSnapshot(): the reader for the projection routes — wall_visible_
 *    photos (service-role) + presigned URLs + the lifecycle mode.
 *  - Display-session JWT (cookie) for claimed venue screens — mirrors the
 *    shipped lib/guest-session.ts pattern (jose HS256; the projector is an
 *    anonymous screen, never a Supabase auth user).
 *
 * Security invariant (P0): no anon client ever reads wall_feed — every
 * projection read flows through these service-role helpers behind a
 * display-session JWT minted by a single-use claim code.
 */

import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { guestSessionVerifyMaterials, resolveGuestSessionSecret } from '@/lib/guest-session';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { resolveCapturerNames } from '@/lib/capture-credit';
import { readShotCredits } from '@/lib/supplier-shot-credit.server';
import { SUPPLIER_CAMERA_SKU } from '@/lib/supplier-shot-photos';
import { eventClockOf } from '@/lib/event-clock.server';
import { eventSkuActive } from '@/lib/entitlements';
import { eventPapicActive } from '@/lib/papic-seats';
import { papicGamesEnabled } from '@/lib/papic-games-flag';
import { eventRowOnce } from '@/lib/event-row-once';
import { displayChallengePrompt } from '@/lib/papic-missions';
import {
  displayCodeFrom,
  resolveWallMode,
  wallGuestMirrorOn,
  type WallMode,
  type WallTile,
} from '@/lib/live-wall-logic';

const COOKIE_NAME = 'setnayan_wall_display';
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24; // one venue day, generous overrun
/** Long enough that a tile rotated back hours later still renders. */
const TILE_URL_TTL_SECONDS = 60 * 60 * 12;

function getSecret(): Uint8Array {
  const resolution = resolveGuestSessionSecret();
  if (!resolution.ok) throw new Error(`[live-wall] ${resolution.reason}`);
  return new TextEncoder().encode(resolution.material);
}


/** The wall's event columns: its name and override, and the ONE clock's columns (`EVENT_CLOCK_COLUMNS`, typed out so
 *  the held-row guard can read it — `lib/the-event-has-one-clock.test.ts` holds the two equal). */
const WALL_EVENT_COLUMNS =
  'display_name, live_mode_override, event_date, event_date_precision, event_end_date, launch_mode, manual_phase, std_invitation_launch_date, cleared_at, venue_latitude, venue_longitude';

export type WallDisplaySession = { session_id: string; event_id: string };

export async function setWallDisplayCookie(payload: WallDisplaySession): Promise<void> {
  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${COOKIE_MAX_AGE_SECONDS}s`)
    .sign(getSecret());
  const cookieStore = await cookies();
  cookieStore.set({
    name: COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
}

export async function readWallDisplayCookie(): Promise<WallDisplaySession | null> {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(COOKIE_NAME);
  if (!cookie?.value) return null;
  // Signed with the guest seal; checked against it AND, while a dedicated key is
  // new, the legacy one — so setting GUEST_SESSION_SECRET never blanks a venue
  // wall mid-day (lib/guest-session.ts, "SETTING THE DEDICATED KEY…").
  for (const material of guestSessionVerifyMaterials()) {
    try {
      const { payload } = await jwtVerify(cookie.value, new TextEncoder().encode(material));
      if (typeof payload.session_id !== 'string' || typeof payload.event_id !== 'string') {
        return null;
      }
      return { session_id: payload.session_id, event_id: payload.event_id };
    } catch {
      // not this seal — try the next
    }
  }
  return null;
}

/** A claimed screen is valid while its session row is unrevoked. */
export async function isWallSessionLive(session: WallDisplaySession): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('wall_display_sessions')
    .select('session_id, revoked_at')
    .eq('session_id', session.session_id)
    .eq('event_id', session.event_id)
    .maybeSingle();
  // 🔌 A4-15: a refused read is not "this TV was never claimed" — it throws (the page's boundary; the feed's 500,
  // which the projector answers by freezing on its last collage), never the code-entry screen on a claimed TV.
  if (error) throw new Error(`isWallSessionLive: could not read the wall session: ${error.message}`);
  return Boolean(data && !data.revoked_at);
}

export function generateDisplayCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return displayCodeFrom(bytes);
}

/** The wall's realtime broadcast channel for an event. */
export function wallChannelName(eventId: string): string {
  return `wall:${eventId}`;
}

/**
 * Fast-path broadcast of a cleared tile via Supabase Realtime's HTTP
 * broadcast endpoint (no socket from the server). STRICTLY best-effort: any
 * failure is swallowed — the projector's reconcile timer is the guaranteed
 * delivery path (treat realtime as a wake-up nudge, never the source of
 * truth).
 */
async function broadcastTile(eventId: string, tile: WallTile): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        messages: [
          { topic: wallChannelName(eventId), event: 'tile', payload: tile, private: false },
        ],
      }),
    });
  } catch {
    // best-effort — the reconcile timer covers it
  }
}

type WallFeedRow = {
  feed_id: string;
  event_id: string;
  wall_safe_r2_key: string;
  width_px: number | null;
  height_px: number | null;
  sort_at: string;
  /** Which capture table the frame came from — `wall_visible_photos` returns
   *  SETOF wall_feed, so these have always been on the row; the credit is the
   *  first thing to read them. */
  source_table?: string | null;
  source_id?: string | null;
};

/**
 * 🖼 MEMORY LANE IS PHOTOS ONLY (the P1 rule `wall_ingest` states). It reads a supplier camera's `photo_type`, but calls
 * every GUEST capture a photo, so a guest's clip reached the feed and drew as a broken picture. Refused here, at the one
 * place every wall surface turns a row into a tile, so the rows already filed are covered as well as new ones.
 */
export function isVideoKey(ref: string): boolean {
  return /\.(mp4|m4v|mov|webm|3gp)$/i.test(ref);
}

async function rowToTile(row: WallFeedRow): Promise<WallTile | null> {
  if (isVideoKey(row.wall_safe_r2_key)) return null;
  const url = await displayUrlForStoredAsset(row.wall_safe_r2_key, {
    ttlSeconds: TILE_URL_TTL_SECONDS,
  });
  if (!url) return null;
  return {
    feedId: row.feed_id,
    url,
    widthPx: row.width_px,
    heightPx: row.height_px,
    sortAt: row.sort_at,
  };
}

/**
 * Attach the per-tile credit to a snapshot's tiles.
 *
 * Two reads, both keyed on ids that are already on the feed rows: the capture
 * tables for the capturer, then `resolveCapturerNames` for the words. Returns
 * the tiles unchanged on any trouble — a wall that cannot name its cameras is a
 * wall without credits, never a wall that fails to draw.
 */
async function attachWallCredits(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
  rows: WallFeedRow[],
  tiles: WallTile[],
): Promise<WallTile[]> {
  try {
    const bySource = new Map<string, WallFeedRow>();
    for (const r of rows) bySource.set(r.feed_id, r);

    const photoIds = [
      ...new Set(
        rows
          .filter((r) => r.source_table === 'papic_photos' && r.source_id)
          .map((r) => r.source_id as string),
      ),
    ];
    const captureIds = [
      ...new Set(
        rows
          .filter((r) => r.source_table === 'papic_guest_captures' && r.source_id)
          .map((r) => r.source_id as string),
      ),
    ];
    if (photoIds.length === 0 && captureIds.length === 0) return tiles;

    const [photoRes, captureRes] = await Promise.all([
      photoIds.length
        ? admin
            .from('papic_photos')
            .select('photo_id, paparazzi_seat_id, captured_by_person_id, captured_at')
            .in('photo_id', photoIds)
        : Promise.resolve({ data: [], error: null }),
      captureIds.length
        ? admin
            .from('papic_guest_captures')
            .select('capture_id, guest_id, captured_by_person_id, captured_at')
            .in('capture_id', captureIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    type Origin = {
      person: string | null;
      guest: string | null;
      seat: string | null;
      capturedAt: string | null;
    };
    const originById = new Map<string, Origin>();
    for (const p of (photoRes.error ? [] : (photoRes.data ?? [])) as Record<string, unknown>[]) {
      originById.set(p.photo_id as string, {
        person: (p.captured_by_person_id as string | null) ?? null,
        guest: null,
        seat: (p.paparazzi_seat_id as string | null) ?? null,
        capturedAt: (p.captured_at as string | null) ?? null,
      });
    }
    for (const c of (captureRes.error ? [] : (captureRes.data ?? [])) as Record<string, unknown>[]) {
      originById.set(c.capture_id as string, {
        person: (c.captured_by_person_id as string | null) ?? null,
        guest: (c.guest_id as string | null) ?? null,
        seat: null,
        capturedAt: (c.captured_at as string | null) ?? null,
      });
    }

    const seatIds = [
      ...new Set([...originById.values()].map((o) => o.seat).filter((v): v is string => !!v)),
    ];
    const seatRows = seatIds.length
      ? ((
          await admin
            .from('paparazzi_seats')
            .select('seat_id, claimer_user_id, sku_code, guest_id')
            .eq('event_id', eventId)
            .in('seat_id', seatIds)
        ).data ?? [])
      : [];
    const seatById = new Map(
      (seatRows as { seat_id: string; claimer_user_id: string | null; guest_id: string | null }[]).map(
        (r) => [r.seat_id, r],
      ),
    );

    const credits = await resolveCapturerNames(eventId, {
      personIds: [...originById.values()].map((o) => o.person),
      guestIds: [
        ...[...originById.values()].map((o) => o.guest),
        ...[...seatById.values()].map((r) => r.guest_id),
      ],
      userIds: [...seatById.values()].map((r) => r.claimer_user_id),
    });

    // 📸 A photo from a supplier's shot says where it came from, never the crew member's own name.
    const shotSeats = new Set(
      (seatRows as { seat_id: string; sku_code?: string | null }[]).filter((r) => r.sku_code === SUPPLIER_CAMERA_SKU).map((r) => r.seat_id),
    );
    const shotIds = [...originById].filter(([, o]) => o.seat && shotSeats.has(o.seat)).map(([id]) => id);
    const shotCredits = await readShotCredits(admin, eventId, shotIds);

    return tiles.map((tile) => {
      const row = bySource.get(tile.feedId);
      const origin = row?.source_id ? originById.get(row.source_id) : undefined;
      if (!origin) return tile;
      const seat = origin.seat ? seatById.get(origin.seat) : undefined;
      if (origin.seat && shotSeats.has(origin.seat)) {
        return { ...tile, capturedBy: shotCredits.get(row!.source_id as string) ?? null, capturedAt: origin.capturedAt };
      }
      const hidden =
        (origin.person && credits.hidden.has(origin.person)) ||
        (origin.guest && credits.hidden.has(origin.guest)) ||
        (seat?.guest_id ? credits.hidden.has(seat.guest_id) : false);
      const name = hidden
        ? null
        : ((origin.person ? credits.byPerson.get(origin.person) : undefined) ??
          (origin.guest ? credits.byGuest.get(origin.guest) : undefined) ??
          (seat?.guest_id ? credits.byGuest.get(seat.guest_id) : undefined) ??
          (seat?.claimer_user_id ? credits.byUser.get(seat.claimer_user_id) : undefined) ??
          null);
      return { ...tile, capturedBy: name, capturedAt: origin.capturedAt };
    });
  } catch {
    return tiles;
  }
}

/**
 * Run the wall gate chain for one capture and broadcast on success. Call from
 * after() once the NSFW screen has settled (the gate is an allowlist —
 * 'unscreened' never projects). Never throws.
 */
export async function ingestToWall(
  sourceTable: 'papic_photos' | 'papic_guest_captures',
  sourceId: string,
): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data } = await admin.rpc('wall_ingest', {
      p_source_table: sourceTable,
      p_source_id: sourceId,
    });
    const row = (Array.isArray(data) ? data[0] : data) as WallFeedRow | undefined;
    if (!row) return;
    const tile = await rowToTile(row);
    if (tile) await broadcastTile(row.event_id, tile);
  } catch {
    // never let wall ingest break a capture path
  }
}

/**
 * THE ONE DOOR EVERY GUEST-FACING WALL SURFACE GOES THROUGH.
 *
 * Owning the wall is not the same question as showing it on guests' phones, and
 * for nine months the product only ever asked the first one. Three separate
 * guest surfaces — the slug page loader, the guest hub, and the /[slug]/live-wall
 * poll route — each called `eventSkuActive(…, 'LIVE_WALL')` and nothing else, so
 * a couple who revoked every venue screen code still had the wall running in
 * every guest's hand. The setting that should have stopped it,
 * events.live_photo_wall_visibility, had zero readers and zero writers.
 *
 * The fix is not "check the column in three places" — that is three chances to
 * forget, and the next guest surface makes four. Ownership and the couple's
 * choice are fused into one call, so on a guest surface the permissive half is
 * no longer reachable on its own.
 *
 * NOT for the venue projection. `/wall/[eventId]` and `/api/wall/[eventId]/feed`
 * keep calling `eventSkuActive` directly: the venue screen projects regardless
 * (owner-locked 2026-06-11) and is gated by its own single-use screen code.
 *
 * Fails CLOSED on a read error — if we cannot tell whether the couple said no,
 * we do not put their wedding on a hundred phones. That asymmetry is deliberate
 * and is the opposite of `asWallGuestVisibility`'s fail-open narrowing, which
 * handles a value we DID read and merely did not recognise.
 *
 * ─── WHY PAPIC IS PART OF THIS GATE (added when the wall went free) ─────────
 *
 * The wall used to be a paid purchase that nobody had made, so this gate was
 * effectively closed everywhere. On 2026-08-12 the owner made it FREE FOR EVERY
 * EVENT (`FREE_FOR_ALL_SKUS`), and `eventSkuActive` began returning true
 * unconditionally. That turned one question into two problems:
 *
 *  1. A wedding with no Papic at all would render the wall block through its
 *     whole live window showing "the wall is warming up — photos appear here the
 *     moment they're taken". Nothing was ever coming. The wall projects Papic
 *     captures, so with no cameras there is no wall — only the promise of one.
 *
 *  2. Worse, and the reason this is a correctness fix rather than a cosmetic
 *     one: LiveWallCard — where the couple's on/off switch lives — renders only
 *     when Papic is active. So on exactly those events the mirror ran and THE
 *     COUPLE HAD NO SWITCH. A control that is not reachable on every surface
 *     the thing runs on is not a control.
 *
 * So the guest gate now asks the SAME preconditions as the couple's card, and
 * `wall-guest-mirror.test.ts` asserts that they cannot drift apart. Whenever a
 * feature can be turned off, the "is it on?" test and the "can they turn it
 * off?" test have to be the same test.
 */
export async function guestWallMirrorActive(
  client: SupabaseClient,
  eventId: string,
  /** Told when "no" only means the couple's choice could not be READ — the phones' feed answers an outage then, never
   *  a refusal (a refused phone stops asking for good). The answer stays "no" for every caller. */
  opts: { onUnread?: () => void } = {},
): Promise<boolean> {
  // Both halves of the couple's own card: the wall is available for this event,
  // AND there is Papic to project. eventPapicActive fails OPEN on a genuine read
  // failure (its own documented behaviour) — that is its call to make, not this
  // gate's to second-guess; the couple's choice below still fails CLOSED.
  const [wallAvailable, papicActive] = await Promise.all([
    eventSkuActive(client, eventId, 'LIVE_WALL'),
    eventPapicActive(client, eventId),
  ]);
  if (!wallAvailable || !papicActive) return false;

  // Supabase resolves with { error }, it does not throw — a phantom column or a
  // pre-migration schema comes back as `error`, not an exception. Treating that
  // as "no objection" is exactly how a guard ends up unable to fire.
  // From the row the render already holds when there is one (`lib/event-row-once.ts`); else this read, as before.
  const { data, error } = await eventRowOnce(client, eventId, 'live_photo_wall_visibility, archived', () =>
    client
      .from('events')
      .select('live_photo_wall_visibility, archived')
      .eq('event_id', eventId)
      .maybeSingle(),
  );
  if (error) console.error('[supabase-error] lib/live-wall.ts · from:events.select', error);
  if (error) opts.onUnread?.();
  if (error || !data) return false;

  const row = data as {
    live_photo_wall_visibility?: string | null;
    archived?: boolean | null;
  };

  /*
    PUT AWAY = the wall goes quiet (owner 2026-08-16). Folded into the read this
    gate ALREADY makes rather than added as a second query — one column on an
    existing select, no extra round trip on a feed that re-asks every 25s.

    ⚠ Unlike the capture gate, this half fails CLOSED, and that is not an
    inconsistency: the surrounding function already returns false on an
    unreadable row, and the harm here is the opposite shape. A wall that will
    not paint is a disappointment; a wall still playing a celebration somebody
    put away is the thing the couple thought they had stopped.

    🔒 The VENUE projection is deliberately untouched (owner-locked 2026-06-11).
    This gate governs the mirror onto guests' phones only.
  */
  if (row.archived === true) return false;

  return wallGuestMirrorOn(row.live_photo_wall_visibility);
}

/** The event's currently-armed Papic Challenge, for the wall. */
export type WallArmedChallenge = {
  missionId: string;
  prompt: string;
  /** Guests who have answered THIS challenge — from papic_mission_completions. */
  answeredCount: number;
  /**
   * When this challenge stops being armed, as an ABSOLUTE instant (ISO).
   *
   * 🔑 ABSOLUTE, NEVER A REMAINING-SECONDS NUMBER. A wall is left open on a
   * venue screen for hours; a duration computed at request time freezes at
   * whatever it was when the page was built and reads as a countdown that has
   * stopped. The browser counts down from this instant.
   *
   * `null` when the challenge carries no expiry — an untimed challenge is a
   * real state (`duration_minutes` is nullable), and it is NOT "expired" and
   * NOT "unknown". The render shows no clock for it.
   */
  expiresAt: string | null;
};

/**
 * THE CHALLENGE READ IS HONEST — mirrors `fetchGuestsByEventMeasured`
 * (lib/guests.ts) and `fetchVendorSponsoredShots` (lib/vendor-sponsored-shots.ts):
 * a refused read and a genuinely un-armed wall are NOT the same fact, and a
 * caller that cannot tell them apart ends up rendering one as the other — the
 * exact defect `guests-read-is-honest.test.ts` exists to keep out.
 *
 * `measured: false` means "we do not know whether a challenge is armed", not
 * "there is none". Only a `measured: true` read may say "no challenge right
 * now".
 *
 * Flag-gated: with Papic Games off, there is genuinely no challenge system to
 * read — that IS a measured fact, not a refusal.
 */
export type WallChallengeRead = {
  measured: boolean;
  challenge: WallArmedChallenge | null;
};

/**
 * THE CURRENTLY-ARMED CHALLENGE — now the real one.
 *
 * ── WHAT THIS USED TO DO, AND WHY IT HAD TO ────────────────────────────────
 * Until 2026-09-01 no per-event challenge clock existed, so this showed the
 * TOP OF THE GUEST BOARD — the live mission with the lowest `board_slot` — and
 * called it "armed". It was the honest stand-in available at the time and it
 * said so. It is now wrong in a way that matters: the board's first slot has
 * nothing to do with what the room is being asked, so the wall could project
 * one challenge while the couple's own screen named another, each passing its
 * own tests. Two mechanisms disagreeing about one fact is precisely the drift
 * the clock was built to remove.
 *
 * 🔑 SO THE ORDERING IS GONE, NOT PORTED. `papic_armed_challenge` is the single
 * resolver (it delegates the verdict to `papic_challenge_is_open` and the
 * expiry instant to `papic_challenge_ends_at`), and reproducing ANY part of
 * that rule here — a board_slot order, a `Date.now()` against `armed_at` — puts
 * the second answer straight back.
 *
 * ⚠ THE WALL NOW GOES QUIET BETWEEN CHALLENGES, AND THAT IS THE POINT. Before,
 * something was always displayed, whether or not anybody had started it. Now a
 * challenge appears while it is genuinely running and stops when it expires —
 * `challenge: null` on a `measured: true` read means "nothing is being asked
 * right now", which is a true statement the wall was previously unable to make.
 *
 * ⛔ AND IT SAYS NOTHING ABOUT THE GUEST'S BOARD. Owner 2026-09-01: "one
 * challenge, but the other challenges may still be there." A guest keeps every
 * challenge they had, including this one after it expires.
 */
export async function fetchWallArmedChallenge(
  admin: SupabaseClient,
  eventId: string,
): Promise<WallChallengeRead> {
  if (!papicGamesEnabled()) return { measured: true, challenge: null };

  const { data: missions, error: mErr } = await admin.rpc('papic_armed_challenge', {
    p_event_id: eventId,
  });
  if (mErr) console.error('[supabase-error] lib/live-wall.ts · rpc:papic_armed_challenge', mErr);

  // Supabase resolves with { error }, it does not throw — treating a refused
  // read as "no challenges" is exactly how a wall ends up telling a party of
  // 180 there is nothing to answer.
  if (mErr) return { measured: false, challenge: null };
  if (!Array.isArray(missions) || missions.length === 0) {
    return { measured: true, challenge: null };
  }

  // `papic_armed_challenge` has RETURNED `expires_at` since
  // 20271188710305_papic_timed_challenge_duration.sql. This cast used to name
  // only two of its eight columns, so the expiry was fetched and thrown away —
  // the wall could not tell a room how long was left while the database knew
  // exactly. Widening the cast is the whole fix; no migration is involved.
  const mission = missions[0] as {
    mission_id: string;
    prompt: string;
    expires_at: string | null;
  };

  const { count, error: cErr } = await admin
    .from('papic_mission_completions')
    .select('completion_id', { count: 'exact', head: true })
    .eq('event_id', eventId)
    .eq('mission_id', mission.mission_id)
    .not('capture_id', 'is', null);
  if (cErr) console.error('[supabase-error] lib/live-wall.ts · from:papic_mission_completions.select', cErr);

  if (cErr) return { measured: false, challenge: null };

  return {
    measured: true,
    challenge: {
      missionId: mission.mission_id,
      // F-W2-33 (walk 14 Nov): the RPC returns the stored prompt with its tokens — never a raw {who} on the wall.
      prompt: displayChallengePrompt(mission.prompt),
      answeredCount: count ?? 0,
      expiresAt: mission.expires_at ?? null,
    },
  };
}

export interface WallSnapshot {
  tiles: WallTile[];
  count: number;
  mode: WallMode;
  displayName: string | null;
  eventDate: string | null;
  /** The latest one-tap-approved Kwento for the lower-third (P1: newest wins). */
  caption: { text: string; author: string; atIso: string } | null;
  /** The currently-armed Papic Challenge + answer count. See WallChallengeRead
   *  above — `challengeMeasured: false` means unknown, never "none". */
  challenge: WallArmedChallenge | null;
  challengeMeasured: boolean;
  /**
   * 🔌 A4-15 (final check, 25 Nov): the feed or the event read FAILED — `tiles: []` here is not "no photos". The
   * venue feed answers 503 on it, so the projector freezes on its last collage instead of emptying the wall.
   */
  unreadable?: boolean;
}

/** The projection read: visible tiles since a cursor + count + mode. */
export async function getWallSnapshot(
  eventId: string,
  sinceIso?: string | null,
  opts?: {
    /**
     * Keep only the NEWEST N tiles (rows arrive ascending by sort_at). Used by
     * the guest-page live-wall block (a phone shows ~a dozen tiles, the venue
     * projector wants everything) — sliced BEFORE presigning so a wall with
     * hundreds of tiles doesn't burn hundreds of R2 signatures per page view.
     */
    limit?: number;
  },
): Promise<WallSnapshot> {
  const admin = createAdminClient();

  const [{ data: feedData, error: feedError }, { data: event, error: eventError }, challengeRead] = await Promise.all([
    admin.rpc('wall_visible_photos', {
      p_event_id: eventId,
      p_since: sinceIso ?? '-infinity',
    }),
    // From the row the render already holds when there is one (`lib/event-row-once.ts`); else this read, as before.
    eventRowOnce(admin, eventId, WALL_EVENT_COLUMNS, () =>
      admin
        .from('events')
        .select(WALL_EVENT_COLUMNS)
        .eq('event_id', eventId)
        .maybeSingle(),
    ),
    fetchWallArmedChallenge(admin, eventId),
  ]);

  let rows = (Array.isArray(feedData) ? feedData : []) as WallFeedRow[];
  if (opts?.limit && rows.length > opts.limit) rows = rows.slice(-opts.limit);
  const tiles = (await Promise.all(rows.map(rowToTile))).filter(
    (t): t is WallTile => Boolean(t),
  );

  // ── WHO TOOK EACH TILE ──────────────────────────────────────────────────
  //
  // Gallery archetype § 2: every tile names its camera. Resolved here, once per
  // snapshot, from the source rows the feed already points at — never per tile.
  //
  // 🔒 Faceblocked guests are dropped by `resolveCapturerNames`, which is the
  // same rule the caption author below already obeys.
  // ⚠ Best-effort: a failed lookup leaves the credits empty and the wall draws
  // exactly as it does today.
  const credited = await attachWallCredits(admin, eventId, rows, tiles);

  // Hero counter = TOTAL visible on the wall (not just the since-cursor
  // delta). Cheap head-count on the feed mirror; the reader's per-row
  // re-checks govern what actually renders.
  const { count: visibleCount } = await admin
    .from('wall_feed')
    .select('feed_id', { count: 'exact', head: true })
    .eq('event_id', eventId)
    .is('wall_hidden_at', null);

  // The lower-third: the newest approved + wall-eligible Kwento (owner-locked
  // one-tap gate; flagged can never reach here — DB CHECK).
  let caption: WallSnapshot['caption'] = null;
  try {
    const { data: msg } = await admin
      .from('photo_messages')
      .select('body_text, guest_id, updated_at')
      .eq('event_id', eventId)
      .eq('status', 'approved')
      .eq('wall_eligible', true)
      .eq('hide_from_wall', false)
      .eq('author_publicly_hidden', false)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (msg) {
      const { data: author, error: authorError } = await admin
        .from('guests')
        .select('first_name, display_name, faceblock_enabled')
        .eq('guest_id', msg.guest_id as string)
        .maybeSingle();
      if (authorError) console.error('[supabase-error] lib/live-wall.ts · from:guests.select', authorError);
      // 🔒 Fails CLOSED: a refused or empty author read cannot prove the guest
      // allows their words on the wall, so the caption waits for the next poll.
      if (!authorError && author && !author.faceblock_enabled) {
        caption = {
          text: msg.body_text as string,
          author: (author.display_name as string) || (author.first_name as string) || 'A guest',
          atIso: msg.updated_at as string,
        };
      }
    }
  } catch {
    caption = null; // pre-migration env — the wall simply has no captions
  }

  // ⏱ THE ONE CLOCK (owner ruling, 10 Nov 2026) — the venue's zone and the LAST day, which this read never passed:
  // it asked a UTC server about midnight on the FIRST day, so the wall went live at 08:00 the day before in Manila.
  const clock = event ? eventClockOf(event) : null;
  const mode = resolveWallMode(
    (event?.live_mode_override as WallMode | null) ?? null,
    clock?.day ?? 'inactive',
    clock?.menu === 'after',
  );

  return {
    tiles: credited,
    caption,
    count: visibleCount ?? tiles.length,
    mode,
    displayName: (event?.display_name as string) ?? null,
    eventDate: (event?.event_date as string) ?? null,
    challenge: challengeRead.challenge,
    challengeMeasured: challengeRead.measured,
    unreadable: Boolean(feedError || eventError),
  };
}
