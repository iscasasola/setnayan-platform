/**
 * Vendor-side schedule data — pools, blocks, bookings — shaped for the
 * /vendor-dashboard/calendar and /vendor-dashboard/clients surfaces.
 *
 * Model (owner lock 2026-06-12): one schedule pool per (vendor, leaf
 * category); merged categories share a pool; only BOOKED reservations and
 * external-client blocks consume capacity; manual blocks close dates.
 * The vendor's calendar renders one swimlane/tab per pool — the "new
 * category shows a new schedule" rule made visible.
 */

import { ANOTHER_CLIENT } from '@/lib/booked-day-not-set';
import { readShopDays } from '@/lib/shop-days-read';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { lastDayOf } from '@/lib/event-date-floor';
import { readAllPages, readInChunks } from '@/lib/read-all-pages';
import { pieceBookingIdsOf } from '@/lib/piece-seats';
import { NOT_AVAILABLE_COLUMNS, notAvailableFieldsOf, type DayPart, type RepeatRule } from '@/lib/not-available';
import { SCHEDULE_OR_HALL_POOLS } from '@/lib/schedule-pool-kinds';

export type SchedulePool = {
  poolId: string;
  label: string;
  capacity: number;
  categories: string[];
  /** Named Calendars (flag): the vendor-entered calendar name, null for an
   *  auto category pool not yet named. */
  calendarName: string | null;
  /** TRUE when the vendor explicitly created this calendar (vs an auto
   *  per-category pool). */
  isVendorCreated: boolean;
  /** vendor_service_ids explicitly assigned to this calendar (Named Calendars
   *  membership). Empty for a pure category pool. */
  serviceIds: string[];
  /** A venue's hall (owner 2026-10-14 🏛): cards may use several halls together; not limited by the plan's per-day
   *  number. Optional so a hand-built pool (tests, the lab) stays a plain schedule. */
  isHall?: boolean;
  /** A hall's guest capacity, seated and standing. */
  seatedCapacity?: number | null;
  standingCapacity?: number | null;
  /** The cards that USE this hall (`vendor_service_halls`) — a joined card appears on each of its halls. */
  hallServiceIds?: string[];
};

/** A vendor service shaped for the calendar service-picker (Named Calendars). */
export type CalendarServiceOption = {
  serviceId: string;
  label: string;
  /** The calendar (pool) this service is currently assigned to, or null when
   *  it still falls back to its category pool. */
  poolId: string | null;
};

export type PoolBookingEntry = {
  poolBookingId: string;
  poolId: string;
  eventId: string;
  bookedDate: string; // YYYY-MM-DD
  eventName: string;
  threadId: string | null;
  /** 🗓 The booking row (`event_vendors.vendor_id`) this seat holds — the chapters and times are tagged with it. */
  eventVendorId?: string | null;
  /** 🔢 false = a by-the-piece booking: listed on its day, never counted as a seat (`lib/piece-seats.ts`). */
  seat?: boolean;
};

/** A day held by a client who opens for somebody else on the team: the day and its schedule, no event and no name. */
export type TakenDayEntry = Pick<PoolBookingEntry, 'poolBookingId' | 'poolId' | 'bookedDate' | 'eventName' | 'seat'> & { eventId: null };

export type CalendarBlockEntry = {
  blockId: string;
  poolId: string | null; // null = org-wide
  source: 'manual' | 'setnayan_booking' | 'synced_calendar' | 'external_client';
  label: string;
  clientName: string | null;
  clientContact: string | null;
  clientNote: string | null;
  startDate: string; // YYYY-MM-DD (PH civil day)
  endDate: string;   // YYYY-MM-DD
  /** "Not available" repeats (2026-10-14, `lib/not-available.ts`): once · weekly · weekend · daily. */
  repeat: RepeatRule;
  /** A repeat's last day (inclusive); null = no end (or a one-off). */
  repeatUntil: string | null;
  /** Which hours: all_day · morning · afternoon · evening. Only all_day closes a date. */
  dayPart: DayPart;
  /** An outside booking's start time ("15:00"), or null. */
  clientTime: string | null;
};

/**
 * PHASE 5 6-state taxonomy — an explicit vendor-set day state (the two states
 * with dedicated storage). `open` / `booked` / `full` / `blocked` are derived
 * (bookings + blocks + capacity); `waitlist` lives in vendor_date_waitlist.
 */
export type VendorDayStateValue = 'locked' | 'whitelist';

export type VendorCalendarDayState = {
  dayStateId: string;
  poolId: string | null; // null = org-wide (every schedule)
  stateDate: string; // YYYY-MM-DD (PH civil day)
  dayState: VendorDayStateValue;
  note: string | null;
};

/** PH civil date for a timestamptz ISO string. */
export function manilaDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
}

/**
 * The vendor's explicit day states (locked / whitelist), optionally bounded to
 * a date range for a single-month render. RLS scopes to the vendor's own rows.
 *
 * 🔴 NULL = REFUSED, NEVER `[]` (G7, Build 5, 10 Nov). This used to return `[]`
 * on error, so a refused read drew the month as every day free — and for two
 * months one WAS refused: the month read asked for "2026-11-31" (400, `date out
 * of range`) and every 30-day month quietly lost its held and approve-first
 * days. Null is logged here; the caller says the month did not load.
 */
export async function fetchVendorDayStates(
  supabase: SupabaseClient,
  vendorProfileId: string,
  fromDate?: string,
  toDate?: string,
): Promise<VendorCalendarDayState[] | null> {
  const { data, error } = await readShopDays(supabase, 'held', vendorProfileId, 'day_state_id, pool_id, state_date, day_state, note', (q) => {
    if (fromDate) q = q.gte('state_date', fromDate);
    if (toDate) q = q.lte('state_date', toDate);
    return q.order('state_date', { ascending: true });
  });
  if (error || !data) {
    logQueryError(
      'fetchVendorDayStates',
      error ?? { message: 'no rows object' },
      { vendor_profile_id: vendorProfileId, from: fromDate ?? null, to: toDate ?? null },
      'graceful_degrade',
    );
    return null;
  }
  return (data as {
    day_state_id: string;
    pool_id: string | null;
    state_date: string;
    day_state: VendorDayStateValue;
    note: string | null;
  }[]).map((r) => ({
    dayStateId: r.day_state_id,
    poolId: r.pool_id,
    stateDate: r.state_date,
    dayState: r.day_state,
    note: r.note,
  }));
}

/**
 * 📅 ONE MONTH'S DAY STATES — from the 1st to the month's REAL last day (G7, Build 5, 10 Nov).
 *
 * Every month read used to ask `${month}-01` → `${month}-31`. Postgres refuses "2026-11-31" (400) — so April, June,
 * September, November and every February read nothing, and drew as free. The last day comes from the one helper that
 * already knows it (`lastDayOf`, lib/event-date-floor.ts: a bare "YYYY-MM" reads at month precision, UTC-safe).
 * Null = not a month, or the read was refused — never an empty month.
 */
export async function fetchVendorMonthDayStates(
  supabase: SupabaseClient,
  vendorProfileId: string,
  month: string,
): Promise<VendorCalendarDayState[] | null> {
  const range = monthDayRange(month);
  if (!range) return null;
  return fetchVendorDayStates(supabase, vendorProfileId, range.from, range.to);
}

/** "2026-11" → { from: "2026-11-01", to: "2026-11-30" }; null for anything that is not a real month. Pure. */
export function monthDayRange(month: string): { from: string; to: string } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(month.trim());
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return null;
  const to = lastDayOf(`${m[1]}-${m[2]}`);
  return to ? { from: `${m[1]}-${m[2]}-01`, to } : null;
}

function humanizeCategory(key: string): string {
  return key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * The vendor's pools with their category mappings. Bootstraps missing pools
 * for every active service category + linked "comes with" category first
 * (lazy materialization — resolve_schedule_pool is owner-permitted), so a
 * vendor's first visit to the calendar shows every schedule they operate.
 */
export async function fetchVendorPools(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<SchedulePool[]> {
  return (await fetchVendorPoolsOrNull(supabase, vendorProfileId)) ?? [];
}

/**
 * The same read, HONEST (house rule, `app/vendor-dashboard/reads-are-honest.test.ts`): NULL when the pools themselves
 * could not be read — so a screen that draws a number from them (Today's step 7) says it could not load, instead of
 * reading a refusal as "no schedule yet". `fetchVendorPools` keeps its old `[]` for the screens that already handle it.
 */
export async function fetchVendorPoolsOrNull(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<SchedulePool[] | null> {
  // 1. Every category the catalog references (own + linked).
  const categories = new Set<string>();
  const [{ data: services }, { data: links }] = await Promise.all([
    supabase
      .from('vendor_services')
      .select('category')
      .eq('vendor_profile_id', vendorProfileId)
      .eq('is_active', true),
    supabase
      .from('vendor_service_links')
      .select('linked_canonical_service')
      .eq('vendor_profile_id', vendorProfileId),
  ]);
  for (const row of (services ?? []) as { category: string | null }[]) {
    if (row.category) categories.add(row.category);
  }
  for (const row of (links ?? []) as { linked_canonical_service: string | null }[]) {
    if (row.linked_canonical_service) categories.add(row.linked_canonical_service);
  }

  // 2. Bootstrap pools for unmapped categories (no-op when already mapped).
  const { data: mapped } = await supabase
    .from('vendor_schedule_pool_categories')
    .select('category_key, pool_id')
    .eq('vendor_profile_id', vendorProfileId);
  const mappedKeys = new Set(
    ((mapped ?? []) as { category_key: string }[]).map((m) => m.category_key),
  );
  for (const categoryKey of categories) {
    if (!mappedKeys.has(categoryKey)) {
      await supabase.rpc('resolve_schedule_pool', {
        p_vendor_profile_id: vendorProfileId,
        p_category_key: categoryKey,
      });
    }
  }

  // 3. Read back pools + mappings. Named Calendars (flag): also read the
  //    vendor-entered name, the vendor-created marker, and explicit
  //    service→calendar memberships.
  // LIVE by default (Phase A migration applied 2026-06-21); kill-switch
  // NEXT_PUBLIC_NAMED_CALENDARS_ENABLED=false reverts to category pools.
  const namedCalendars =
    process.env.NEXT_PUBLIC_NAMED_CALENDARS_ENABLED !== 'false';
  // Rollout contract: the Phase A migration (which adds calendar_name /
  // is_vendor_created / vendor_schedule_calendar_services) is applied BEFORE the
  // flag is flipped. So the new columns + membership table are read ONLY when the
  // flag is on — flag-off selects exactly today's columns and never touches the
  // new table, keeping the page safe on a pre-migration DB.
  // Halls (owner 2026-10-14 🏛) ride the SAME read: the hall columns, and the cards that use each hall embedded by
  // its one foreign key — no extra request.
  const hallCols = 'is_hall, seated_capacity, standing_capacity, vendor_service_halls(vendor_service_id)';
  const poolCols = namedCalendars
    ? `pool_id, pool_label, calendar_name, is_vendor_created, daily_booking_capacity, is_active, ${hallCols}`
    : `pool_id, pool_label, daily_booking_capacity, is_active, ${hallCols}`;
  const [{ data: pools, error: poolsError }, { data: cats, error: catsError }, { data: members }] = await Promise.all([
    supabase
      .from('vendor_schedule_pools')
      .select(poolCols)
      .eq('vendor_profile_id', vendorProfileId)
      .eq('is_active', true)
      .or(SCHEDULE_OR_HALL_POOLS)
      .order('created_at', { ascending: true }),
    supabase
      .from('vendor_schedule_pool_categories')
      .select('category_key, pool_id')
      .eq('vendor_profile_id', vendorProfileId),
    // Membership read — flag-on only; soft-probe degrades to [] if the table is
    // somehow still absent.
    namedCalendars
      ? supabase
          .from('vendor_schedule_calendar_services')
          .select('vendor_service_id, pool_id')
          .eq('vendor_profile_id', vendorProfileId)
          .then((r) => (r.error ? { data: [] as { vendor_service_id: string; pool_id: string }[] } : r))
      : Promise.resolve({ data: [] as { vendor_service_id: string; pool_id: string }[] }),
  ]);

  // The category map decides which pools are shown (the filter below) — without it the list would look empty, too.
  if (poolsError || catsError) return null;

  const byPool = new Map<string, string[]>();
  for (const row of (cats ?? []) as { category_key: string; pool_id: string }[]) {
    const list = byPool.get(row.pool_id) ?? [];
    list.push(row.category_key);
    byPool.set(row.pool_id, list);
  }
  const servicesByPool = new Map<string, string[]>();
  for (const row of (members ?? []) as { vendor_service_id: string; pool_id: string }[]) {
    const list = servicesByPool.get(row.pool_id) ?? [];
    list.push(row.vendor_service_id);
    servicesByPool.set(row.pool_id, list);
  }

  return ((pools ?? []) as unknown as {
    pool_id: string;
    pool_label: string;
    calendar_name: string | null;
    is_vendor_created: boolean | null;
    daily_booking_capacity: number;
    is_hall?: boolean | null;
    seated_capacity?: number | null;
    standing_capacity?: number | null;
    vendor_service_halls?: { vendor_service_id: string }[] | null;
  }[])
    .map((p) => {
      const cats2 = (byPool.get(p.pool_id) ?? []).sort();
      const hallCards = (p.vendor_service_halls ?? []).map((h) => h.vendor_service_id);
      const serviceIds = [...new Set([...(servicesByPool.get(p.pool_id) ?? []), ...hallCards])];
      const categoryLabel =
        cats2.length > 0
          ? cats2.map(humanizeCategory).join(' · ')
          : humanizeCategory(p.pool_label || 'Schedule');
      return {
        poolId: p.pool_id,
        // Named Calendars (flag on): the vendor's own name wins. Otherwise the
        // merged-category label ("Photo Video · Same Day Edit").
        label:
          namedCalendars && p.calendar_name && p.calendar_name.trim().length > 0
            ? p.calendar_name.trim()
            : categoryLabel,
        capacity: p.daily_booking_capacity,
        categories: cats2,
        calendarName: p.calendar_name ?? null,
        isVendorCreated: p.is_vendor_created === true,
        serviceIds,
        isHall: p.is_hall === true,
        hallServiceIds: hallCards,
        seatedCapacity: p.seated_capacity ?? null,
        standingCapacity: p.standing_capacity ?? null,
      };
    })
    // Flag off: orphaned pools (no categories — e.g. after a merge moved them
    // away) stay out of the UI; their booking history remains in the tables.
    // Flag on: keep vendor-created calendars + any pool that holds assigned
    // services, even with no category rows.
    .filter((p) =>
      namedCalendars
        ? p.categories.length > 0 || p.serviceIds.length > 0 || p.isVendorCreated || p.isHall
        : p.categories.length > 0 || p.isHall,
    );
}

/**
 * The vendor's active services shaped for the Named Calendars service-picker:
 * a human label + which calendar each is currently assigned to (null = still on
 * its category pool). Soft-probes the membership table so it degrades cleanly
 * pre-migration.
 */
export async function fetchVendorServicesForPicker(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<CalendarServiceOption[]> {
  const [{ data: services }, { data: members }] = await Promise.all([
    supabase
      .from('vendor_services')
      .select('vendor_service_id, title, category')
      .eq('vendor_profile_id', vendorProfileId)
      .eq('is_active', true)
      .order('created_at', { ascending: true }),
    supabase
      .from('vendor_schedule_calendar_services')
      .select('vendor_service_id, pool_id')
      .eq('vendor_profile_id', vendorProfileId)
      .then((r) => (r.error ? { data: [] as { vendor_service_id: string; pool_id: string }[] } : r)),
  ]);
  const poolByService = new Map(
    ((members ?? []) as { vendor_service_id: string; pool_id: string }[]).map((m) => [
      m.vendor_service_id,
      m.pool_id,
    ]),
  );
  return ((services ?? []) as {
    vendor_service_id: string;
    title: string | null;
    category: string | null;
  }[]).map((s) => ({
    serviceId: s.vendor_service_id,
    label:
      s.title && s.title.trim().length > 0
        ? s.title.trim()
        : humanizeCategory(s.category || 'Service'),
    poolId: poolByService.get(s.vendor_service_id) ?? null,
  }));
}

/**
 * Live (un-released) pool reservations, enriched with the event's display
 * name + the chat thread for deep-linking. Event names read via the admin
 * client — the vendor is party to the booking but holds no events RLS.
 */
export async function fetchVendorPoolBookings(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<PoolBookingEntry[]> {
  return (await fetchVendorPoolBookingsDetailed(supabase, vendorProfileId)).bookings;
}

/**
 * `fetchVendorPoolBookings`, plus whether the pool read reached the server's exact count (`complete`). A refused or
 * short read keeps the rows it got and says `complete: false` — so a caller asking "is this shop booked HERE?" can
 * tell "not booked" from "we could not look" (the Papic desk, supplier pages set two, 21 Nov 2026).
 *
 * `bookings` = the clients that open for whoever is reading; `others` = the days somebody else's client holds. A screen
 * that says whether a day is free counts BOTH.
 */
export async function fetchVendorPoolBookingsDetailed(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<{ bookings: PoolBookingEntry[]; others: TakenDayEntry[]; complete: boolean }> {
  // ⚠ PAGED TO THE SERVER'S COUNT, NOT ONE UN-RANGED SELECT. PostgREST caps a
  // single response (Supabase default 1000), so a busy shop's later bookings
  // fell off the calendar and the roster's booked floor with `error: null`.
  // A read that cannot prove it finished is logged; the rows it did get stand.
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await readShopDays(supabase, 'booked', vendorProfileId, 'pool_booking_id, pool_id, event_id, booked_date, event_vendor_id', (q) =>
        q.order('booked_date', { ascending: true }).order('pool_booking_id', { ascending: true }).range(from, to),
      );
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: 1000 },
  );
  if (!read.complete) {
    logQueryError(
      'fetchVendorPoolBookings',
      { message: read.error ?? `read ${read.rows.length} rows without reaching the server count` },
      { vendor_profile_id: vendorProfileId },
      'graceful_degrade',
    );
  }
  type Row = { pool_booking_id: string; pool_id: string; event_id: string; booked_date: string; event_vendor_id?: string | null; takes_seat?: boolean };
  const rows = (read.rows ?? []) as (Omit<Row, 'event_id'> & { event_id: string | null })[];
  const others = rows
    .filter((b) => !b.event_id)
    .map((b) => ({
      poolBookingId: b.pool_booking_id,
      poolId: b.pool_id,
      bookedDate: b.booked_date,
      eventId: null,
      eventName: ANOTHER_CLIENT,
      ...(b.takes_seat === false ? { seat: false } : {}),
    }));
  const bookings = rows.filter((b): b is Row => Boolean(b.event_id));
  if (bookings.length === 0) return { bookings: [], others, complete: read.complete };

  const eventIds = [...new Set(bookings.map((b) => b.event_id))];
  const admin = createAdminClient();
  // Chunked: an `in.()` of ~700 UUIDs is refused 400 by the gateway, which
  // blanked every booking's name at once (`IN_LIST_CHUNK`).
  const [{ rows: events }, { rows: threads }, pieceRows] = await Promise.all([
    readInChunks<{ event_id: string; display_name: string }>(eventIds, (part) =>
      admin.from('events').select('event_id, display_name').in('event_id', part),
    ),
    readInChunks<{ thread_id: string; event_id: string }>(eventIds, (part) =>
      admin
        .from('chat_threads')
        .select('thread_id, event_id')
        .eq('vendor_profile_id', vendorProfileId)
        .in('event_id', part),
    ),
    pieceBookingIdsOf(admin, bookings.map((b) => b.event_vendor_id)),
  ]);
  // A refused read counts every row as a seat (the fuller side) — and says so.
  if (pieceRows.error) logQueryError('fetchVendorPoolBookings.pieceSeats', pieceRows.error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
  const pieceIds = pieceRows.ids ?? new Set<string>();
  const nameByEvent = new Map(
    ((events ?? []) as { event_id: string; display_name: string }[]).map((e) => [
      e.event_id,
      e.display_name,
    ]),
  );
  const threadByEvent = new Map(
    ((threads ?? []) as { thread_id: string; event_id: string }[]).map((t) => [
      t.event_id,
      t.thread_id,
    ]),
  );

  const entries = bookings.map((b) => ({
    poolBookingId: b.pool_booking_id,
    poolId: b.pool_id,
    eventId: b.event_id,
    bookedDate: b.booked_date,
    eventName: nameByEvent.get(b.event_id) ?? 'A Setnayan event',
    threadId: threadByEvent.get(b.event_id) ?? null,
    eventVendorId: b.event_vendor_id ?? null,
    ...(b.event_vendor_id && pieceIds.has(b.event_vendor_id) ? { seat: false } : {}),
  }));
  return { bookings: entries, others, complete: read.complete };
}

/** All calendar blocks for the vendor, normalized to PH civil-day ranges. */
export async function fetchVendorBlocks(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<CalendarBlockEntry[]> {
  return (await fetchVendorBlocksDetailed(supabase, vendorProfileId)).blocks;
}

/**
 * `fetchVendorBlocks`, plus whether the read reached the server's exact count.
 *
 * ⚠ PAGED, NOT ONE UN-RANGED SELECT. PostgREST caps one response (Supabase
 * default 1000) with `error: null`, so a shop with more blocks than that lost
 * its latest ones — dates it had closed read as open on the calendar, and the
 * external-client blocks that fill a pool's seats stopped counting. A refused
 * read was `?? []` too: every block gone, silently. Both now come back as
 * `complete: false`, logged, for the calendar to say so on screen.
 */
export async function fetchVendorBlocksDetailed(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<{ blocks: CalendarBlockEntry[]; complete: boolean }> {
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await readShopDays(
        supabase,
        'closed',
        vendorProfileId,
        `block_id, pool_id, block_source, block_label, client_name, client_contact, client_note, client_time, blocked_at, blocked_until, ${NOT_AVAILABLE_COLUMNS}`,
        (q) => q.order('blocked_at', { ascending: true }).order('block_id', { ascending: true }).range(from, to),
      );
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: 1000 },
  );
  if (!read.complete) {
    logQueryError(
      'fetchVendorBlocks',
      { message: read.error ?? `read ${read.rows.length} rows without reaching the server count` },
      { vendor_profile_id: vendorProfileId },
      'graceful_degrade',
    );
  }
  const blocks = (read.rows as {
    block_id: string;
    pool_id: string | null;
    block_source: CalendarBlockEntry['source'];
    block_label: string;
    client_name: string | null;
    client_contact: string | null;
    client_note: string | null;
    blocked_at: string;
    blocked_until: string;
    client_time: string | null;
    repeat_rule: string | null;
    repeat_until: string | null;
    day_part: string | null;
  }[]).map((b) => ({
    blockId: b.block_id,
    poolId: b.pool_id,
    source: b.block_source,
    label: b.block_label,
    clientName: b.client_name,
    clientContact: b.client_contact,
    clientNote: b.client_note,
    startDate: manilaDate(b.blocked_at),
    endDate: manilaDate(b.blocked_until),
    ...notAvailableFieldsOf(b),
    clientTime: typeof b.client_time === 'string' ? b.client_time.slice(0, 5) : null,
  }));
  return { blocks, complete: read.complete };
}
