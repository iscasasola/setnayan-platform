import { onlyTimedBlocks } from './schedule';
import 'server-only';

/**
 * lib/supplier-today.server.ts — THE FEW READS THE SIMPLER TODAY ADDS, AND THE TWO IT TAKES AWAY.
 *
 * 🧮 TODAY IS THE BUSIEST SUPPLIER SCREEN AND IT MUST NOT GROW (owner, simpler supplier dashboard brief
 * 2026-10-14; production Supabase is on the free plan). Every read below is paid for by one that left:
 *
 *   −2  `readTodayShopRow` — ONE `vendor_profiles` row read for what three single-column reads used to ask
 *       one at a time: `verification_state` (first steps), `in_business_since_date` (the milestone) and
 *       `subscription_credit_php` + `tier_expires_at` (the credit about to expire).
 *   +1  `readTodaySchedules` — the shop's schedules (their names: "Main team", "Hall A") with the bookings
 *       from OUTSIDE and the days marked not available still ahead, embedded — ONE request.
 *   +1  `readTodayViews` — how many looked at the shop in the shop's one window (`lib/shop-count-window.ts`) ("How is business"). Skipped for a
 *       shop not yet approved: no couple can see it, so there is nothing to count.
 *   ±0  `readEventDayFacts` — only on an event day, and only in place of the money read the event-day card does
 *       not show (the page skips `fetchVendorEarningsSummary` then): the next moment and how many checked in.
 *
 * Every read fails SOFT and says so: a refused read comes back `null` (or `complete: false`), and the screen
 * then prints no number at all — never a 0 that is not true.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { readShopDays } from '@/lib/shop-days-read';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readCouplesWhoOpened } from '@/lib/vendor-funnel';
import { formatWallClock } from '@/lib/schedule-datetime-local';
import { NOT_AVAILABLE_COLUMNS, notAvailableFieldsOf, notAvailableWindowFilter } from '@/lib/not-available';
import { findLockState, type FindLockState } from '@/lib/findable-shop';
import { earliestTaggedBlock } from '@/lib/coordinator-broadcasts';
import type { RosMetaMap } from '@/lib/schedule-ros';
import { readEventCover } from '@/lib/discover-events';
import { homeCoverOf } from '@/lib/home-cover';
import type { NextEventFacts } from '@/lib/supplier-today-next-events';
import { SCHEDULE_OR_HALL_POOLS } from '@/lib/schedule-pool-kinds';

export type TodayShopRow = {
  verified: boolean;
  businessStartDate: string | null;
  creditPhp: number;
  tierExpiresAt: string | null;
  /** The plan and who set it — a plan Setnayan gave (`admin_comp`) reads as a gift on Today (`lib/plan-gift.ts`). */
  tierState?: string | null;
  tierSource?: string | null;
  /**
   * 🔎 Whether couples can find the shop, and the lock its first inquiry set
   * (DECISION_LOG 2026-11-07, `lib/findable-shop.ts`). Off this same row read.
   */
  findLock?: FindLockState;
};

/** ONE row read in place of three. Null when refused — each reader then degrades exactly as it did alone. */
export async function readTodayShopRow(supabase: SupabaseClient, vendorProfileId: string): Promise<TodayShopRow | null> {
  try {
    const { data, error } = await supabase
      .from('vendor_profiles')
      // 🔎 + the find lock and the columns its rule reads (2026-11-07, `lib/findable-shop.ts`
      // FINDABLE_INPUT_COLUMNS) — on the same one row read, so Today does not grow a read.
      .select('verification_state, in_business_since_date, subscription_credit_php, tier_expires_at, tier_state, tier_source, public_visibility, find_locked_at, find_lock_reason, fraud_suspended_at, fraud_banned_at, fraud_tombstoned')
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle();
    if (error) {
      logQueryError('supplier-today: shop row', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
      return null;
    }
    if (!data) return null;
    const row = data as {
      verification_state?: string | null;
      in_business_since_date?: string | null;
      subscription_credit_php?: number | string | null;
      tier_expires_at?: string | null;
      tier_state?: string | null;
      tier_source?: string | null;
      public_visibility?: string | null;
      find_locked_at?: string | null;
      find_lock_reason?: string | null;
    };
    return {
      verified: row.verification_state === 'verified',
      businessStartDate: row.in_business_since_date ?? null,
      creditPhp: Number(row.subscription_credit_php ?? 0),
      tierExpiresAt: row.tier_expires_at ?? null,
      tierState: row.tier_state ?? null,
      tierSource: row.tier_source ?? null,
      findLock: findLockState(row),
    };
  } catch {
    return null;
  }
}

export type TodayOutsideBooking = {
  blockId: string;
  /** `YYYY-MM-DD` (Manila) of the first day. */
  date: string;
  clientName: string;
  poolId: string;
};

export type TodaySchedules = {
  /** The shop's schedules, oldest first: id → the name the supplier gave it, and how many a day it takes. */
  pools: Array<{ id: string; name: string; cap?: number | null }>;
  /** Bookings from outside still ahead (today included). */
  outside: TodayOutsideBooking[];
  /** Days marked not available on one schedule, still ahead (first steps' step 4). */
  notAvailableAhead: number;
  /** False when the read was refused — Coming up then shows the Setnayan bookings alone, and says nothing false. */
  complete: boolean;
};

/** PH civil date of a stored timestamptz (blocks are written in +08:00). Asia/Manila has no DST. */
function phDate(iso: string): string {
  return new Date(new Date(iso).getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

/** A Not-available block with a day still to come: a one-off not over, or a repeat whose end (if any) is not past. */
function stillAhead(b: { blocked_until: string; repeat_rule?: unknown; repeat_until?: unknown; day_part?: unknown }, todayIso: string): boolean {
  const f = notAvailableFieldsOf(b);
  if (f.repeat === 'once') return phDate(b.blocked_until) >= todayIso;
  return f.repeatUntil === null || f.repeatUntil >= todayIso;
}

/**
 * The schedules and what sits on them, side by side: `vendor_schedule_pools`, and the shop's closed days as everybody on
 * its team reads them (`readShopDays`; an Account Manager reads the day without the client's name), narrowed to the two
 * kinds the supplier writes (`manual` · `external_client`) and to the ones not yet over.
 *
 * ⚠ A shop-wide day off (`pool_id` null) belongs to no schedule, so it is not in this read; only the first-steps
 * rail needs it, and it counts those itself (`fetchVendorFirstStepsState`).
 */
export async function readTodaySchedules(
  supabase: SupabaseClient,
  vendorProfileId: string,
  todayIso: string,
): Promise<TodaySchedules> {
  const empty: TodaySchedules = { pools: [], outside: [], notAvailableAhead: 0, complete: false };
  try {
    const [pools, days] = await Promise.all([
      supabase
        .from('vendor_schedule_pools')
        .select('pool_id, pool_label, calendar_name, daily_booking_capacity')
        .eq('vendor_profile_id', vendorProfileId)
        .eq('is_active', true)
        .or(SCHEDULE_OR_HALL_POOLS)
        .order('created_at', { ascending: true }),
      readShopDays(supabase, 'closed', vendorProfileId, `block_id, pool_id, block_source, blocked_at, blocked_until, client_name, ${NOT_AVAILABLE_COLUMNS}`, (q) =>
        q
          .not('pool_id', 'is', null)
          .in('block_source', ['manual', 'external_client'])
          // 🪤 A repeat (every Sunday …) stores only its FIRST day, so `blocked_until >= today` alone dropped every repeat
          // that began before today (supplier batch walk, W2). The ONE rule's window: a one-off not over, or any repeat —
          // whose own end is checked below (`stillAhead`).
          .or(notAvailableWindowFilter(`${todayIso}T00:00:00+08:00`)),
      ),
    ]);
    const error = pools.error ?? days.error;
    if (error) {
      logQueryError('supplier-today: schedules', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
      return empty;
    }
    type Block = {
      block_id: string;
      pool_id: string;
      block_source: string;
      blocked_at: string;
      blocked_until: string;
      client_name: string | null;
      repeat_rule?: unknown;
      repeat_until?: unknown;
      day_part?: unknown;
    };
    const blocks = (days.data ?? []) as Block[];
    const rows = (pools.data ?? []) as Array<{ pool_id: string; pool_label: string | null; calendar_name: string | null; daily_booking_capacity: number | null }>;
    const out: TodaySchedules = { pools: [], outside: [], notAvailableAhead: 0, complete: true };
    for (const p of rows) {
      out.pools.push({
        id: p.pool_id,
        name: (p.calendar_name ?? p.pool_label ?? '').trim() || 'Your schedule',
        cap: typeof p.daily_booking_capacity === 'number' ? p.daily_booking_capacity : null,
      });
      for (const b of blocks.filter((x) => x.pool_id === p.pool_id)) {
        if (b.block_source === 'external_client') {
          // An outside booking that started before today and runs on is still "today".
          const first = phDate(b.blocked_at);
          out.outside.push({
            blockId: b.block_id,
            date: first < todayIso ? todayIso : first,
            clientName: (b.client_name ?? '').trim() || 'A booking from outside',
            poolId: p.pool_id,
          });
        } else if (b.block_source === 'manual' && stillAhead(b, todayIso)) {
          out.notAvailableAhead += 1;
        }
      }
    }
    out.outside.sort((a, b) => a.date.localeCompare(b.date));
    return out;
  } catch {
    return empty;
  }
}

/** Couples who opened the shop's page since `sinceIso` (the shop's one window, `lib/shop-count-window.ts`). Null when the count did not come back. */
export async function readTodayViews(supabase: SupabaseClient, vendorProfileId: string, sinceIso: string): Promise<number | null> {
  try {
    // 👁 Distinct visitors, never rows (W1-B15 · `readCouplesWhoOpened`, the funnel's own reader).
    const { count, error } = await readCouplesWhoOpened(supabase, vendorProfileId, sinceIso);
    if (error || count == null) {
      if (error) logQueryError('supplier-today: views', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
      return null;
    }
    return count;
  } catch {
    return null;
  }
}

export type EventDayFacts = {
  /** The first moment of the day ("live since 12:00"), wall clock — or null. */
  startedAt: string | null;
  /** The next moment still ahead: its time ("3:30") and what it is. */
  next: { time: string; label: string } | null;
  /** A few of the day's moments for "Also today › Schedule" ("12:00 Ceremony · 3:30 Reception"). */
  line: string | null;
  /** Guests checked in so far; null when the count did not come back. */
  checkedIn: number | null;
};

/** "12:00 PM" → "12:00" — the number's place holds the digits only (the prototype's "3:30"). */
function bareTime(iso: string): string {
  return formatWallClock(iso).replace(/\s?[AP]M$/, '');
}

/**
 * 🌑 THE EVENT-DAY NUMBERS — next moment · checked in (prototype moment "Event day"). Read with the admin client
 * for ONE event the page already proved is this shop's booking today (`upcoming[0]`, the room read).
 *
 * ⏱ `start_at` holds the venue's WALL CLOCK in a UTC column (`a-schedule-time-reads-the-same-everywhere.test.ts`),
 * so "now" is compared as Manila wall-clock digits, and every time is printed with `formatWallClock`.
 */
export async function readEventDayFacts(admin: SupabaseClient, eventId: string, nowMs: number): Promise<EventDayFacts> {
  const nowWall = new Date(nowMs + 8 * 3_600_000).toISOString();
  const [blocksRes, checkinsRes] = await Promise.all([
    // ⏰ A Time-TBA chapter's 00:00 is only its day — never "started 12:00 AM" (onlyTimedBlocks).
    onlyTimedBlocks(admin.from('event_schedule_blocks').select('label, start_at').eq('event_id', eventId)).order(
      'start_at',
      { ascending: true },
    ),
    admin.from('guest_checkins').select('checkin_id', { count: 'exact', head: true }).eq('event_id', eventId),
  ]);
  if (blocksRes.error) logQueryError('supplier-today: event-day schedule', blocksRes.error, { event_id: eventId }, 'graceful_degrade');
  if (checkinsRes.error) logQueryError('supplier-today: event-day check-ins', checkinsRes.error, { event_id: eventId }, 'graceful_degrade');
  const blocks = ((blocksRes.data ?? []) as Array<{ label: string | null; start_at: string | null }>).filter(
    (b): b is { label: string | null; start_at: string } => Boolean(b.start_at),
  );
  const today = nowWall.slice(0, 10);
  const todays = blocks.filter((b) => b.start_at.slice(0, 10) === today);
  const started = todays.filter((b) => b.start_at <= nowWall);
  const ahead = todays.find((b) => b.start_at > nowWall) ?? null;
  return {
    startedAt: started[0] ? bareTime(started[0].start_at) : null,
    next: ahead ? { time: bareTime(ahead.start_at), label: (ahead.label ?? '').trim() || 'Next' } : null,
    line: todays.length
      ? todays
          .slice(0, 3)
          .map((b) => `${bareTime(b.start_at)} ${(b.label ?? '').trim()}`.trim())
          .join(' · ')
      : null,
    checkedIn: checkinsRes.error || checkinsRes.count == null ? null : checkinsRes.count,
  };
}

/**
 * 📸 THE NEXT EVENT DAY'S FACTS (THE ONE BUILD A3) — for the bookings Today's "Next events" draws, read TOGETHER:
 *
 *   · ONE `event_schedule_blocks` read for every event (`.in('event_id', …)`): the supplier's call time is the ONE rule
 *     every call-time reader uses (`earliestTaggedBlock` on the moments their `event_vendors` row is tagged on); the
 *     programme time is the day's first timed chapter. Time-TBA chapters (and their moments) give no time.
 *   · ONE `vendor_dayof_configs` read: a saved Hub setup for the booking = "Hub ready", none = "Hub not set up".
 *   · the cover: `readEventCover` (Discover's own resolver — the LIVE hero), only a picture becomes the card's photo;
 *   · the hosts: `event_chat_hosts(event)` (the brief's own host list, C2) — its length is "N hosts in chat".
 *
 * Read with the admin client for events the page already proved are THIS shop's bookings (the room read), scoped by
 * `vendor_profile_id` where the table has it. A refused read is said per fact (`scheduleUnread`, `hubReady: null`) —
 * never an empty answer that reads as "nothing set".
 */
export async function readNextEventFacts(
  admin: SupabaseClient,
  vendorProfileId: string,
  rows: ReadonlyArray<{ eventId: string; eventVendorId?: string | null }>,
): Promise<Record<string, NextEventFacts>> {
  const ids = [...new Set(rows.map((r) => r.eventId))];
  if (ids.length === 0) return {};
  const [blocksRes, configRes, covers, hostReads] = await Promise.all([
    admin
      .from('event_schedule_blocks')
      .select('block_id, event_id, parent_block_id, label, start_at, responsible_vendor_ids, time_tba')
      .in('event_id', ids),
    admin.from('vendor_dayof_configs').select('event_id').eq('vendor_profile_id', vendorProfileId).in('event_id', ids),
    Promise.all(ids.map((id) => readEventCover(admin, id).catch(() => null))),
    // 👥 "N hosts in chat" (owner v112 HOLD: "Keep it") — the hosts the brief names (`event_chat_hosts`, THE ONE BUILD
    // C2 `-data`), one call per next-day card (usually one or two). A refused read is no chip, never a guessed number.
    Promise.all(
      ids.map((id) =>
        admin
          .rpc('event_chat_hosts', { p_event_id: id })
          .then(({ data, error }) => (error || !Array.isArray(data) ? null : data.length))
          .then(
            (n) => n,
            () => null,
          ),
      ),
    ),
  ]);
  if (blocksRes.error) logQueryError('supplier-today: next-event schedule', blocksRes.error, { events: ids.length }, 'graceful_degrade');
  if (configRes.error) logQueryError('supplier-today: next-event hub setup', configRes.error, { events: ids.length }, 'graceful_degrade');
  type Block = {
    block_id: string;
    event_id: string;
    parent_block_id: string | null;
    label: string | null;
    start_at: string | null;
    responsible_vendor_ids: string[] | null;
    time_tba: boolean | null;
  };
  const blocks = (blocksRes.data ?? []) as Block[];
  const configured = new Set(((configRes.data ?? []) as Array<{ event_id: string }>).map((r) => r.event_id));
  const out: Record<string, NextEventFacts> = {};
  ids.forEach((eventId, i) => {
    const mine = blocks.filter((b) => b.event_id === eventId);
    const tbaChapters = new Set(mine.filter((b) => !b.parent_block_id && b.time_tba === true).map((b) => b.block_id));
    const timed = mine.flatMap((b) =>
      b.start_at
        ? [{ block_id: b.block_id, label: (b.label ?? '').trim(), start_at: b.start_at, parent: b.parent_block_id, time_tba: b.time_tba === true || (b.parent_block_id !== null && tbaChapters.has(b.parent_block_id)) }]
        : [],
    );
    const meta: RosMetaMap = new Map(mine.map((b) => [b.block_id, { responsible_party: null, responsible_vendor_ids: b.responsible_vendor_ids ?? [] }]));
    const evId = rows.find((r) => r.eventId === eventId)?.eventVendorId ?? null;
    const call = evId ? earliestTaggedBlock(timed, meta, evId) : null;
    const firstChapter = timed
      .filter((b) => b.parent === null && !b.time_tba)
      .sort((a, b) => a.start_at.localeCompare(b.start_at))[0];
    const cover = homeCoverOf(covers[i] ?? null);
    out[eventId] = {
      scheduleUnread: Boolean(blocksRes.error),
      callTime: call ? formatWallClock(call.start_at) : null,
      programme: firstChapter ? [firstChapter.label || null, formatWallClock(firstChapter.start_at)].filter(Boolean).join(' ') : null,
      hubReady: configRes.error ? null : configured.has(eventId),
      photo: cover?.kind === 'image' ? cover.src : null,
      hosts: hostReads[i] ?? null,
    };
  });
  return out;
}

/**
 * ✓ Does this shop have a card on its page NOW? (review 20 Nov) — the welcome's "and first card" tick is held to this,
 * never to `?card=live` on the address. A refused or failed read answers false: no ✓ on a guess.
 * 🔒 lib/supplier-onboarding.test.ts
 */
export async function readHasLiveCard(supabase: SupabaseClient, vendorProfileId: string): Promise<boolean> {
  try {
    const { count, error } = await supabase
      .from('vendor_services')
      .select('vendor_service_id', { count: 'exact', head: true })
      .eq('vendor_profile_id', vendorProfileId)
      .eq('is_active', true);
    if (error) {
      console.error('[supabase-error] today: read whether a card is live', error);
      return false;
    }
    return (count ?? 0) > 0;
  } catch {
    return false;
  }
}

/**
 * 📸 How many photos couples tagged this shop in are WAITING for Approve — Today's "Approve photos a couple tagged you
 * in" row (five tabs, owner 1 Dec 2026). The same RPC the Shop's Approve screen reads (`vendor_couple_photo_shares`),
 * counted, never drawn. `null` = the read was refused (the row is then not drawn, and nothing claims "none").
 */
export async function readCouplePhotosWaiting(supabase: SupabaseClient): Promise<number | null> {
  const { data, error } = await supabase.rpc('vendor_couple_photo_shares');
  if (error) {
    logQueryError('readCouplePhotosWaiting', error, {}, 'graceful_degrade');
    return null;
  }
  return ((data ?? []) as Array<{ state: string }>).filter((r) => r.state === 'waiting').length;
}

/**
 * 🔔 Does this person get an alert for a new inquiry on ANY device — an active `vendor_push_tokens` row (the table the
 * shop's alerts are sent through; `PushToggle` writes it). `null` = not read: Today's setup row then stays open.
 */
export async function readAlertsOn(supabase: SupabaseClient, vendorProfileId: string, userId: string): Promise<boolean | null> {
  const { count, error } = await supabase
    .from('vendor_push_tokens')
    .select('token', { count: 'exact', head: true })
    .eq('vendor_profile_id', vendorProfileId)
    .eq('user_id', userId)
    .eq('is_active', true);
  if (error) {
    logQueryError('readAlertsOn', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return null;
  }
  return (count ?? 0) > 0;
}
