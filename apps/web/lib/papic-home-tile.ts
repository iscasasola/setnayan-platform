/**
 * papic-home-tile.ts — the ONE read behind Papic's two appearances on event-home.
 *
 * Papic promotion BUILD SPEC PR-G (owner picked options A + B on 2026-07-30 from
 * `06_Prototypes/Papic_Home_Presence_2026-07-30.html`):
 *   A · a mini-tile in the at-a-glance 2×2, carrying what the event actually holds.
 *   B · a one-time "Papic is ready" nudge in `slotAfterBento`.
 *
 * Both need the same three facts, so they share one resolver and event-home pays
 * for one batch of reads, folded into the dashboard's existing `Promise.all`.
 *
 * ── WHY THE GAP EXISTED ──────────────────────────────────────────────────────
 * Every event used to be armed at creation with a free shared pool of credits AND one
 * free dedicated camera (both retired: the camera 2026-10-13, the free first-event pool
 * owner 16 Nov 2026). The couple was never told so from home: Papic had
 * zero presence on `dashboard/[eventId]`, which is the only home surface that
 * exists — `today/page.tsx` (retired 2026-06-03) and `for-you/page.tsx` (retired
 * 2026-06-04) are redirect stubs, so the BUILD SPEC's "three surfaces" is one.
 *
 * ── DERIVED, NEVER TYPED ─────────────────────────────────────────────────────
 * No shot count, camera count or peso figure is written here. Shots come from
 * `papic_event_pool_status` (the same RPC the capture path meters against, so the
 * tile and the fence can never disagree), cameras from live `paparazzi_seats`
 * rows, photos from the two capture tables. The point currency, where copy needs
 * it, renders through `papicPointCurrencyTerms()`.
 *
 * ── FAILS QUIET ──────────────────────────────────────────────────────────────
 * Returns `null` when the event has no Papic signal at all, and every read
 * degrades on its own. `null` means BOTH surfaces render nothing — event-home
 * must never be the page that 500s, and the bento's own law is
 * "real-data-or-nothing: each tile renders only when its own data exists".
 *
 * ── ⚠ WHY THE COUNTS USE THE ADMIN CLIENT AND AN EXPLICIT VIEWER GATE ───────
 * (Fixed 2026-07-30, same day it shipped — the first cut passed the viewer's own
 * session client for the three counts and that was WRONG.)
 *
 * All three capture tables are **couple-only** in RLS — `papic_photos_couple_full`,
 * `papic_guest_captures_couple_read` and `paparazzi_seats_couple_full` each require
 * `event_members.member_type = 'couple'`. But event-home ALSO renders for
 * coordinators and multi-host moderators (`events` carries `events_moderator_read`
 * + `community_member_can_read_events`), and **an RLS denial returns `count: 0`
 * with NO error** — indistinguishable, from the count alone, from "nothing has
 * been shot".
 *
 * So a coordinator on a wedding with thousands of photos would have resolved
 * `photosGathered = 0` ⇒ `preCapture = true`, and been shown a tile reading
 * "N shots ready · 0 cameras out" plus the "Papic is ready" nudge, on
 * an event that has been shooting for hours. Latent in prod today (every
 * `event_members` row is `couple`), live the moment one coordinator exists.
 *
 * The fix removes the whole silent-zero class rather than patching around it:
 * the counts read through the SERVICE-ROLE client (so a zero means zero), and the
 * caller passes `canViewPapicCounts` explicitly. A viewer who is not permitted gets
 * `null` — no tile, no nudge, no wrong number.
 *
 * ── 🔓 WHO IS PERMITTED (owner ruling 2026-07-30) ────────────────────────────
 * The couple, **and a delegated coordinator**. This shipped couple-only for a day,
 * deliberately conservative, because widening couple-only capture data was a
 * privacy call and not mine to make. The owner has now made it: a coordinator runs
 * the event and already sees the guest list, schedule and vendors, so an aggregate
 * shot/photo COUNT sits squarely inside that remit.
 *
 * ⚠ Note precisely what did and did not widen. Coordinators may see the NUMBERS on
 * home; **the RLS on the three capture tables is untouched**, so no coordinator
 * gained access to a photo. And because the counts come from the service-role
 * client, `canViewPapicCounts` is the ONLY thing standing between a viewer and the
 * figures — which is why it has no default here and defaults FALSE at the
 * component boundary.
 */

import { papicIsOn } from '@/lib/event-answers';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchEventPoolStatus } from '@/lib/papic-event-pool';
import { countEventGuestCaptures } from '@/lib/papic-guest';
import { askedOnce } from '@/lib/request-once';

export type PapicHomeTile = {
  /** Shots left in the shared pool. */
  shotsLeft: number;
  /** Shots the event has ever held (free grant + every top-up). */
  shotsTotal: number;
  /**
   * Live (non-revoked) cameras handed out — the free One camera counts.
   * `null` = the count was REFUSED: not measured, never "0 cameras out" (S41b).
   */
  cameras: number | null;
  /**
   * Photos + clips captured so far, crew and guests together.
   * `null` = a count was REFUSED: not measured, never "nothing shot yet" (S41b).
   */
  photosGathered: number | null;
  /**
   * TRUE while nothing has been shot yet. This is the single signal that splits
   * the two surfaces' jobs, and it is why they share a reader:
   *   • the NUDGE renders only while true  ("you already have this")
   *   • the TILE leads with shots-left while true, and flips to photos-gathered
   *     the moment it goes false ("here is where it stands")
   * A couple who has already started shooting does not need to be told they own
   * a camera, so the nudge retires itself on the first capture — no TTL, no
   * second dismissal.
   */
  preCapture: boolean;
};

/**
 * Live cameras on the event. A REFUSED count is `null` (not measured) — never a
 * zero, which the tile would print as "0 cameras out" (S41b).
 */
async function countLiveCameras(
  db: SupabaseClient,
  eventId: string,
): Promise<number | null> {
  try {
    const { count, error } = await db
      .from('paparazzi_seats')
      .select('seat_id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .gte('seat_index', 0) // a supplier's own camera sits below zero: never the couple's
      .is('revoked_at', null);
    if (error) {
      console.error('[supabase-error] lib/papic-home-tile.ts · from:paparazzi_seats.select', error);
      return null;
    }
    return count ?? 0;
  } catch {
    return null;
  }
}

/** Crew captures. Mirrors the galleries hub's own `countPapicPhotos`. `null` = refused. */
async function countCrewPhotos(
  db: SupabaseClient,
  eventId: string,
): Promise<number | null> {
  try {
    const { count, error } = await db
      .from('papic_photos')
      .select('photo_id', { count: 'exact', head: true })
      .eq('event_id', eventId);
    if (error) {
      console.error('[supabase-error] lib/papic-home-tile.ts · from:papic_photos.select', error);
      return null;
    }
    return count ?? 0;
  } catch {
    return null;
  }
}

/**
 * Crew + guest captures on this event, together. The one number both the tile
 * and the nudge pivot on.
 *
 * 🔑 `null` WHEN EITHER HALF WAS REFUSED (S41b). This used to choose the zero,
 * and a zero is exactly the signal that says "nothing shot yet": it flipped the
 * tile back to "shots ready" and mounted the "Papic is ready" nudge
 * on an event that could be hours into its shoot. Not measured is not none.
 */
export async function countPapicCaptures(
  db: SupabaseClient,
  eventId: string,
): Promise<number | null> {
  if (!eventId) return 0;
  const [crew, guest] = await Promise.all([
    countCrewPhotos(db, eventId),
    countEventGuestCaptures(db, eventId).catch(() => null),
  ]);
  if (crew === null || guest === null) return null;
  return crew + guest;
}

/**
 * Should the "Papic is ready" nudge mount at all?
 *
 * DELIBERATELY NOT the full resolver. The Home page mounts the nudge through
 * `slotAfterBento` while `<EventDashboard>` owns the tile's read, so the two live
 * in different components — and calling `resolvePapicHomeTile` twice per request
 * would buy four duplicate queries for a boolean. The nudge's decision needs
 * exactly one fact ("has anything been shot yet?"), which is two indexed
 * head-counts, so that is all this asks for. The POOL read is not needed here at
 * all: the nudge quotes no figure.
 *
 * Fails to `false` — an unreadable count must not conjure a nudge onto the page.
 *
 * ⚠ Takes the SERVICE-ROLE client and an explicit `canViewPapicCounts`, for exactly the
 * reason in the header note: read through a coordinator's session the capture count
 * is silently 0 under couple-only RLS, which would have shown the "Papic is ready"
 * nudge on an event already mid-shoot.
 */
export async function papicNudgeShouldShow(
  admin: SupabaseClient,
  eventId: string,
  canViewPapicCounts: boolean,
): Promise<boolean> {
  if (!canViewPapicCounts) return false;
  try {
    const [captures, papicSwitch] = await Promise.all([
      countPapicCaptures(admin, eventId),
      admin.from('events').select('papic_on').eq('event_id', eventId).maybeSingle(),
    ]);
    // 🗂 "Photos from your guests? — No" (Your info, owner 2026-10-02): there is
    // no free camera to hand over, so Home never says there is. An unread
    // switch keeps the nudge off too — never an offer nobody could check.
    if (papicSwitch.error || !papicIsOn((papicSwitch.data as { papic_on?: unknown } | null)?.papic_on)) return false;
    // `null` (a refused count) is not 0 — the nudge stays off (S41b).
    return captures === 0;
  } catch {
    return false;
  }
}

/**
 * Resolve both surfaces' view-model in one batch.
 *
 * @param admin service-role client. Required for the pool status (the ledger
 *   tables carry no read policy on purpose — see lib/papic-event-pool.ts) AND for
 *   the three counts, so an RLS-shaped silent zero can never masquerade as "nothing
 *   shot yet". See the header note.
 * @param eventId the event. The CALLER has already established that this viewer
 *   may read it (event-home gates on an RLS `events` read → notFound()).
 * @param canViewPapicCounts may this viewer be shown Papic's figures — the couple,
 *   or a delegated coordinator (owner 2026-07-30). `false` ⇒ `null` ⇒ neither
 *   surface renders. **Never default this to true**: the counts bypass RLS by
 *   design, so this flag is the authorisation.
 */
export async function resolvePapicHomeTile(
  admin: SupabaseClient,
  eventId: string,
  canViewPapicCounts: boolean,
): Promise<PapicHomeTile | null> {
  if (!eventId || !canViewPapicCounts) return null;
  // 🔌 ONCE PER RENDER (2026-10-13): Home asks this for its "Your services" row
  // and the dashboard's batch asks it again for its tile — one answer serves
  // both (`askedOnce`; outside a render it reads fresh every time).
  return askedOnce(admin, 'papic-home-tile', [eventId], () => resolvePapicHomeTileNow(admin, eventId));
}

async function resolvePapicHomeTileNow(admin: SupabaseClient, eventId: string): Promise<PapicHomeTile | null> {
  const [pool, cameras, photosGathered] = await Promise.all([
    fetchEventPoolStatus(admin, eventId),
    countLiveCameras(admin, eventId),
    countPapicCaptures(admin, eventId),
  ]);

  const shotsLeft = pool.applies ? pool.remainingPoints : 0;
  const shotsTotal = pool.applies ? pool.totalPoints : 0;

  // No pool, no cameras, no photos ⇒ this event has no Papic story to tell, so
  // neither surface renders. In practice the free grant means we never take this
  // branch, but a pre-arming event (or an unreadable ledger) must degrade to
  // silence rather than to a tile reading "0 credits ready".
  if (shotsTotal === 0 && cameras === 0 && photosGathered === 0) return null;

  return {
    shotsLeft,
    shotsTotal,
    cameras,
    photosGathered,
    preCapture: photosGathered === 0,
  };
}
