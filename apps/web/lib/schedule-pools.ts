/**
 * Schedule pools — the (org, leaf-category) booking-capacity layer.
 *
 * Owner-locked model (2026-06-12, corpus Customer_Vendor_Marketplace_
 * Architecture_2026-06-04.md § 4): every service a vendor files under one
 * category draws from ONE shared schedule pool; a new category = a new,
 * independent pool; merged categories ("same team serves both") map to a
 * single pool. Bundles lock EVERY pool they span — the acquire RPC is
 * all-or-nothing across the array.
 *
 * Doctrine split (white vs locked):
 *   - Inquiries / soft holds ('considering'..'contracted') are WHITE —
 *     unlimited, never consume pool capacity.
 *   - Only BOOKED statuses ('deposit_paid'/'delivered'/'complete') consume.
 *     The acquire fires on that transition (vendors/actions.ts) and the
 *     release fires on the reverse transition / cancellation — via
 *     released_at status-flip, never a DELETE.
 *
 * All capacity math lives in the SECURITY DEFINER RPCs (migration
 * 20261126000000) — app code here only resolves WHICH pools a booking
 * spans and relays the RPC envelopes. Per the 2026-06-04 conflict audit,
 * read-then-write in the app cannot be made race-safe; only the DB can
 * serialize the decrement.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { ASK_UNREAD, readOwnAsk } from './own-ask';
import { readTwice } from './read-twice';

export type PoolAcquireResult =
  | { status: 'ok'; poolIds: string[]; bookedDate: string }
  | { status: 'full'; poolId: string | null; poolLabel: string | null }
  | { status: 'blocked'; poolId: string | null }
  // PHASE 5 6-state taxonomy — vendor-set day states that gate the acquire:
  //   'locked'    = a hard hold (cannot book, like a closure).
  //   'whitelist' = approve-first (booking held for the vendor to vet).
  | { status: 'locked'; poolId: string | null }
  | { status: 'whitelist'; poolId: string | null }
  | { status: 'no_date' }
  | { status: 'no_pools' }
  | { status: 'not_authorized' }
  | { status: 'error'; message: string };

/**
 * The Named Calendars kill-switch, read in ONE place: the lock resolves a card's
 * pools with it, and the bench search passes the same value to
 * `service_cards_unbookable_on` so both answer from the same pools (H6).
 */
export function namedCalendarsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_NAMED_CALENDARS_ENABLED !== 'false';
}

/**
 * 📅 A DAY THAT COULD NOT BE CHECKED IS NOT BOOKED. The resolvers below answer `null` when a read failed, and `[]` only
 * when the service truly has no calendar: the first refuses with these words, the second goes on as it always did.
 */
export const DATE_NOT_CHECKED_NOTHING_RECORDED =
  "We couldn't check the date just now, so nothing was recorded. Please try again.";

/** A pool read that failed: said in the log, and the whole answer is `null`. */
function unread(read: string, error: unknown): null {
  console.error(`[supabase-error] lib/schedule-pools.ts · ${read}`, error);
  return null;
}

/**
 * Resolve every pool a booked service spans: its halls (all of them — a joined hall locks each), or else its own
 * schedule / leaf category, plus
 * each linked "comes with" category (bundles lock both schedules — owner
 * verbatim 2026-06-12). Merged categories resolve to the same pool_id, so
 * the result is deduped. Degrades to [] on any missing data (unpublished
 * service, off-platform vendor) — callers treat [] as "no pool gate". A read
 * that FAILED is `null`, never []: the caller refuses.
 */
export async function resolvePoolIdsForService(
  supabase: SupabaseClient,
  marketplaceVendorId: string,
  serviceId: string,
): Promise<string[] | null> {
  // Named Calendars rework (owner 2026-06-20): a service's OWN pool comes from
  // its named-calendar membership (service-level) instead of its category. Bundle
  // "comes with" legs stay CATEGORY-resolved so a bundle's lock footprint never
  // silently narrows. LIVE by default (Phase A migration 20270209750853 applied +
  // backfilled 2026-06-21, conservation check = 0 orphans), so a service's
  // calendar pool == its category pool → identical pool_ids + acquire downstream.
  // Kill-switch: NEXT_PUBLIC_NAMED_CALENDARS_ENABLED=false reverts to category pools.
  const namedCalendars = namedCalendarsEnabled();

  const poolIds = new Set<string>();

  // Read side by side: the card's category, and its HALLS (owner 2026-10-14 🏛 — a venue card may use one or more
  // halls; this LIFTS the 2026-06-20 one-card-one-schedule lock for halls). A card on halls is on EXACTLY its halls:
  // never also its named schedule or category pool, or two cards on different halls would collide on that pool.
  const [{ data: svc, error: svcErr }, { data: hallRows, error: hallErr }] = await Promise.all([
    readTwice(() => supabase.from('vendor_services').select('category').eq('vendor_service_id', serviceId).maybeSingle()),
    readTwice(() => supabase.from('vendor_service_halls').select('pool_id').eq('vendor_service_id', serviceId)),
  ]);
  if (svcErr) return unread('from:vendor_services.select', svcErr);
  if (hallErr) return unread('from:vendor_service_halls.select', hallErr);
  const primary = (svc as { category?: string | null } | null)?.category ?? null;
  const halls = ((hallRows ?? []) as { pool_id: string | null }[]).map((r) => r.pool_id).filter((p): p is string => Boolean(p));

  /** False = the calendar could not be read. */
  const resolveCategory = async (categoryKey: string): Promise<boolean> => {
    const { data, error } = await readTwice(() =>
      supabase.rpc('resolve_schedule_pool', {
        p_vendor_profile_id: marketplaceVendorId,
        p_category_key: categoryKey,
      }),
    );
    if (error) {
      unread('rpc:resolve_schedule_pool', error);
      return false;
    }
    // NULL = category outside the vendor's catalog (resolver's junk-pool
    // guard) — skip rather than fail.
    if (typeof data === 'string' && data.length > 0) poolIds.add(data);
    return true;
  };

  // ── The service's OWN pool(s) ───────────────────────────────────────────
  if (halls.length > 0) {
    for (const h of halls) poolIds.add(h);
  } else if (namedCalendars) {
    const { data: membership, error: membershipErr } = await readTwice(() =>
      supabase.from('vendor_schedule_calendar_services').select('pool_id').eq('vendor_service_id', serviceId).maybeSingle(),
    );
    if (membershipErr) return unread('from:vendor_schedule_calendar_services.select', membershipErr);
    const calendarPoolId =
      (membership as { pool_id?: string | null } | null)?.pool_id ?? null;
    if (calendarPoolId) {
      poolIds.add(calendarPoolId);
    } else if (primary) {
      // Owner decision 2026-06-20: an unassigned service stays bookable via its
      // category pool — never silently un-gated. Log so mis-seeding is visible.
      if (!(await resolveCategory(primary))) return null;
      console.warn(
        `[named-calendars] service ${serviceId} has no calendar membership; fell back to its category pool`,
      );
    }
  } else if (primary) {
    if (!(await resolveCategory(primary))) return null;
  }

  // ── Bundle "comes with" legs (always category-resolved) ─────────────────
  const { data: links, error: linksErr } = await readTwice(() =>
    supabase.from('vendor_service_links').select('linked_canonical_service').eq('vendor_service_id', serviceId),
  );
  if (linksErr) return unread('from:vendor_service_links.select', linksErr);
  const linkedCategories = new Set<string>();
  for (const row of (links ?? []) as { linked_canonical_service: string | null }[]) {
    if (row.linked_canonical_service) linkedCategories.add(row.linked_canonical_service);
  }
  for (const categoryKey of linkedCategories) {
    if (!(await resolveCategory(categoryKey))) return null;
  }

  return [...poolIds];
}

/**
 * Resolve the schedule pool for a vendor CATEGORY (no specific service).
 *
 * Used by the PACKAGE-booking path: lockPackage cascade-creates one
 * event_vendors row per package item, each carrying a `category` but NO
 * `service_id` (items map canonical_service → category, not to a vendor_service
 * row). Those rows therefore can't go through resolvePoolIdsForService — and
 * historically that meant the white→BOOKED capacity gate in updateVendorStatus
 * (which requires service_id) silently skipped them, so a packaged booking
 * consumed no capacity and could overbook a full date. A booked package must
 * consume capacity like any other booking (owner "bundles lock every pool they
 * span", 2026-06-20), so the deposit transition resolves by category instead.
 *
 * Flag-agnostic: category→pool is the same in both calendar modes
 * (resolve_schedule_pool is the shared category resolver; named-calendar
 * membership keys on service_id, which a package row doesn't have). Returns []
 * when the category has no pool (resolver's junk-pool guard) — degrade open,
 * same as any unpooled / off-platform booking. `null` when it could not be read.
 */
export async function resolvePoolIdsForCategory(
  supabase: SupabaseClient,
  marketplaceVendorId: string,
  category: string | null | undefined,
): Promise<string[] | null> {
  if (!category) return [];
  const { data, error } = await readTwice(() =>
    supabase.rpc('resolve_schedule_pool', {
      p_vendor_profile_id: marketplaceVendorId,
      p_category_key: category,
    }),
  );
  if (error) return unread('rpc:resolve_schedule_pool', error);
  return typeof data === 'string' && data.length > 0 ? [data] : [];
}

/**
 * Multi-pool all-or-nothing atomic acquire. Relays the RPC envelope; any
 * transport error surfaces as { status:'error' } so the caller can decide
 * whether to degrade open or block.
 */
export async function acquireSchedulePools(
  supabase: SupabaseClient,
  eventId: string,
  eventVendorId: string,
  poolIds: string[],
): Promise<PoolAcquireResult> {
  if (poolIds.length === 0) return { status: 'no_pools' };
  // Asking twice holds one seat: the same booking on the same schedule is a no-op (`ON CONFLICT … DO NOTHING`).
  const { data, error } = await readTwice(() =>
    supabase.rpc('acquire_schedule_pools', {
      p_event_id: eventId,
      p_event_vendor_id: eventVendorId,
      p_pool_ids: poolIds,
    }),
  );
  if (error) return { status: 'error', message: error.message };
  const env = (data ?? {}) as {
    status?: string;
    pool_ids?: string[];
    booked_date?: string;
    pool_id?: string;
    pool_label?: string;
  };
  switch (env.status) {
    case 'ok':
      return {
        status: 'ok',
        poolIds: env.pool_ids ?? poolIds,
        bookedDate: env.booked_date ?? '',
      };
    case 'full':
      return {
        status: 'full',
        poolId: env.pool_id ?? null,
        poolLabel: env.pool_label ?? null,
      };
    case 'blocked':
      return { status: 'blocked', poolId: env.pool_id ?? null };
    case 'locked':
      return { status: 'locked', poolId: env.pool_id ?? null };
    case 'whitelist':
      return { status: 'whitelist', poolId: env.pool_id ?? null };
    case 'no_date':
      return { status: 'no_date' };
    case 'no_pools':
      return { status: 'no_pools' };
    case 'not_authorized':
      return { status: 'not_authorized' };
    default:
      return { status: 'error', message: `unexpected acquire status: ${env.status ?? 'none'}` };
  }
}

export type PoolReleaseReason =
  | 'host_cancelled'
  | 'vendor_cancelled'
  | 'force_majeure'
  | 'status_downgrade'
  | 'admin';

/**
 * Status-flip release of every live reservation for a booking row.
 * Best-effort by design: a failed release must never roll back the
 * user-visible action that triggered it (cancel/downgrade succeeded) —
 * callers log and continue. Returns the number released, or null on error.
 */
export async function releaseSchedulePools(
  supabase: SupabaseClient,
  eventVendorId: string,
  reason: PoolReleaseReason,
): Promise<number | null> {
  const { data, error } = await supabase.rpc('release_schedule_pools', {
    p_event_vendor_id: eventVendorId,
    p_reason: reason,
  });
  if (error) console.error('[supabase-error] lib/schedule-pools.ts · rpc:release_schedule_pools', eventVendorId, error);
  if (error) return null;
  const env = (data ?? {}) as { status?: string; released?: number };
  return env.status === 'ok' ? (env.released ?? 0) : null;
}

/**
 * Resolve a booking's pools from a GIVEN `event_vendors` row and acquire them.
 * (Explore_Replan_BUILD_SPEC_2026-07-27.md §12.2 steps 5–6)
 *
 * Callers pass the id they want the reservation held AGAINST — for a package
 * that must be the ANCHOR row (`resolveFeeAnchorRowId`), never a cascade row.
 *
 * ─── Why the row identity matters ────────────────────────────────────────
 * `acquire_schedule_pools` counts occupancy as every live booking whose
 * `event_vendor_id <> p_event_vendor_id`. So if one path acquires on a covered
 * cascade row and another acquires on the anchor for the SAME package, the two
 * rows count each other: the vendor's daily capacity is eaten twice by one
 * booking, and a real second couple is told the date is fully booked.
 * Re-acquiring the same id is idempotent (`ON CONFLICT (pool_id,
 * event_vendor_id) WHERE released_at IS NULL DO NOTHING`), so routing every
 * acquire through one identity is the whole fix.
 *
 * ─── Which resolver fires ────────────────────────────────────────────────
 * `service_id` when the row names one, else the category. Package cascade rows
 * carry a `category` and NO `service_id`, so the category branch is the one
 * that fires for them.
 *
 * Never throws, and degrades OPEN: a booking with no marketplace link, no
 * service/category, or no pools is not a scheduling participant.
 *
 * ─── Who asks ────────────────────────────────────────────────────────────
 * `client` is the server's own, or the couple's session. `acquire_schedule_pools`
 * answers the couple, the shop, an admin and the app's server
 * (20271415938604), so the server asks only after the action's own check of who
 * is acting, and the booking is read back here as one of THIS event: an id
 * from a form is never passed on unread.
 *
 * ─── A package holds a schedule once ─────────────────────────────────────
 * Occupancy counts every other row, so a schedule that another line of the same
 * package already holds is not asked for again.
 */
export async function acquireSchedulePoolsForBooking(
  client: SupabaseClient,
  eventId: string,
  eventVendorId: string,
): Promise<PoolAcquireResult> {
  const { data, error } = await readTwice(() =>
    client
      .from('event_vendors')
      .select('marketplace_vendor_id, service_id, category, event_vendor_package_id')
      .eq('vendor_id', eventVendorId)
      .eq('event_id', eventId)
      .maybeSingle(),
  );
  if (error) console.error('[supabase-error] lib/schedule-pools.ts · from:event_vendors.select', error);
  if (error) return { status: 'error', message: 'the booking could not be read' };
  if (!data) return { status: 'no_pools' };

  const row = data as {
    marketplace_vendor_id: string | null;
    service_id: string | null;
    category: string | null;
    event_vendor_package_id: string | null;
  };
  if (!row.marketplace_vendor_id) return { status: 'no_pools' };

  const poolIds = await poolIdsOfBooking(client, row);
  if (!poolIds) return { status: 'error', message: 'its schedules could not be read' };
  if (poolIds.length === 0) return { status: 'no_pools' };

  const held = row.event_vendor_package_id ? await heldByThePackage(client, row.event_vendor_package_id, eventVendorId) : [];
  if (!held) return { status: 'error', message: 'what its package holds could not be read' };
  const missing = poolIds.filter((p) => !held.some((h) => h.pool_id === p));
  if (missing.length === 0) return { status: 'ok', poolIds, bookedDate: held[0]?.booked_date ?? '' };
  return acquireSchedulePools(client, eventId, eventVendorId, missing);
}

/** The live seats of the OTHER lines of this package. `null` = could not be read. */
async function heldByThePackage(
  client: SupabaseClient,
  packageBookingId: string,
  eventVendorId: string,
): Promise<{ pool_id: string; booked_date: string }[] | null> {
  const { data, error } = await readTwice(() =>
    client
      .from('vendor_schedule_pool_bookings')
      .select('pool_id, booked_date, event_vendors!inner(event_vendor_package_id)')
      .eq('event_vendors.event_vendor_package_id', packageBookingId)
      .neq('event_vendor_id', eventVendorId)
      .is('released_at', null),
  );
  if (error) return unread('from:vendor_schedule_pool_bookings.select', error);
  return (data ?? []) as unknown as { pool_id: string; booked_date: string }[];
}

/** Does a live seat hold this booking's day, its own or one of its package's lines'? A read that failed is no. */
export async function bookingDayHeld(
  client: SupabaseClient,
  b: { eventId: string; eventVendorId: string; packageBookingId: string | null },
): Promise<boolean> {
  const [own, pack] = await Promise.all([
    client.from('vendor_schedule_pool_bookings').select('pool_booking_id').eq('event_id', b.eventId).eq('event_vendor_id', b.eventVendorId).is('released_at', null).limit(1),
    b.packageBookingId ? heldByThePackage(client, b.packageBookingId, b.eventVendorId) : [],
  ]);
  if (own.error) unread('from:vendor_schedule_pool_bookings.select', own.error);
  return (own.data ?? []).length > 0 || (pack ?? []).length > 0;
}

/**
 * Gives a booking's day back to the shop, after the action itself was allowed and done. The server asks: the person who
 * may take a booking back is not always the couple (a coordinator, another seat), and `release_schedule_pools` answers
 * only the couple, the shop's owner and the server. The booking is read back as one of this event first. A day that could
 * not be given back is logged with its booking; the action it follows stands.
 */
export async function releaseSchedulePoolsForBooking(
  admin: SupabaseClient,
  eventId: string,
  eventVendorId: string,
  reason: PoolReleaseReason,
): Promise<number | null> {
  const { data, error } = await readTwice(() =>
    admin.from('event_vendors').select('vendor_id').eq('vendor_id', eventVendorId).eq('event_id', eventId).maybeSingle(),
  );
  const released = error || !data ? null : await releaseSchedulePools(admin, eventVendorId, reason);
  if (released === null) {
    console.error('[releaseSchedulePoolsForBooking] the day was not given back', { eventId, eventVendorId, reason, why: error?.message ?? (data ? 'refused' : 'not a booking of this event') });
  }
  return released;
}

/**
 * The schedules a booking takes a seat on — ONE list, read by the deposit gate (`acquireSchedulePoolsForBooking`) and
 * by the supplier's yes (`fullSchedulesOfAsk`), so the yes can never weigh a different set of schedules than the
 * deposit. `service_id` when the row names one, else its category (see above).
 */
export async function poolIdsOfBooking(
  admin: SupabaseClient,
  row: { marketplace_vendor_id: string | null; service_id: string | null; category: string | null },
): Promise<string[] | null> {
  if (!row.marketplace_vendor_id) return [];
  return row.service_id
    ? resolvePoolIdsForService(admin, row.marketplace_vendor_id, row.service_id)
    : resolvePoolIdsForCategory(admin, row.marketplace_vendor_id, row.category);
}

/**
 * 👥 THE SUPPLIER'S YES SEES A FULL SCHEDULE (walk 22 Nov 2026, migration 20271359089802). The names of this ask's
 * TEAM schedules that are already full on its day, by the deposit gate's own count (`vendor_card_schedules_on` →
 * `schedule_pool_taken_on`). Halls are answered by `vendor_card_halls_on`, a closed day by `closedDayOfAsk`.
 *
 * The ask is read through the supplier's OWN session (RLS: a stranger's id reads nothing, so is refused nothing here —
 * the RPC refuses it); the pools are resolved on the service role by the one resolver, and never leave this function.
 * ⚖ A read that FAILED is `null`, never "none is full": the yes books and makes the fee, so it waits for an answer.
 */
export async function fullSchedulesOfAsk(
  supabase: SupabaseClient,
  eventVendorId: string,
  admin: SupabaseClient,
): Promise<string[] | null> {
  const ask = await readOwnAsk(supabase, eventVendorId, admin);
  if (ask === ASK_UNREAD) return null;
  if (!ask) return [];
  const poolIds = await poolIdsOfBooking(admin, ask);
  if (!poolIds) return null;
  if (poolIds.length === 0) return [];
  const { data: on, error: onErr } = await readTwice(() =>
    supabase.rpc('vendor_card_schedules_on', {
      p_event_vendor_id: eventVendorId,
      p_pool_ids: poolIds,
    }),
  );
  if (onErr) {
    console.error('[fullSchedulesOfAsk] the schedules could not be read', eventVendorId, onErr.message);
    return null;
  }
  const r = (on ?? {}) as { status?: string; full?: unknown };
  // The ask is theirs (`readOwnAsk`, the yes's own rule), so "you may not ask" is a check that did not happen.
  if (r.status === 'not_authorized') {
    console.error('[fullSchedulesOfAsk] the schedules were refused to who may answer', eventVendorId);
    return null;
  }
  if (r.status !== 'schedule_full' || !Array.isArray(r.full)) return [];
  return r.full.filter((n): n is string => typeof n === 'string' && n.length > 0);
}
