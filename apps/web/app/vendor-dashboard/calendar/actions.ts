'use server';

/**
 * Vendor calendar actions — manual blocks, external-client imports, pool
 * capacity, and category↔pool reassignment (the opt-in merge).
 *
 * Model recap (owner lock 2026-06-12, corpus architecture doc § 4):
 *   - manual block = CLOSES the date(s) for one pool, or org-wide when no
 *     pool is chosen (vacation). Couples only ever see "unavailable".
 *   - external client = the vendor's off-app booking; category-pool-scoped,
 *     consumes 1 capacity unit per date, FREE (owner 2026-06-30 — the free
 *     CRM on-ramp; the old 1-token import fee is retired) — written in the
 *     import_external_client RPC.
 *   - merge = pointing a category at another pool ("same team serves
 *     both"); per-category pools stay the default.
 *
 * Feedback travels via redirect `?notice=` codes — these surfaces are plain
 * server-rendered forms (no client JS).
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchVendorPools } from '@/lib/vendor-schedule';
import { outsideClientPoolOf } from '@/lib/outside-client-pool';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { daySheetHref } from '@/lib/vendor-dates';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { emitNotification } from '@/lib/notification-emit';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { DAILY_CAPACITY_MAX, entryTierAllowance } from '@/lib/vendor-tier-caps';
import { fetchCapsWithAddOns } from '@/lib/vendor-ultra-addons';
import { asDayPart, asRepeatRule, blockClosesDay, NOT_AVAILABLE_COLUMNS, notAvailableShapeOf, type DayPart } from '@/lib/not-available';
import { vendorAllowance } from '@/lib/vendor-feature-gate';
import {
  notifyWaitlistForFreedDate,
  notifyWaitlistForFreedRange,
} from '@/lib/vendor-waitlist';
import { revalidateShopPage } from '@/lib/shop-page-cache';
import { bookingWindowFromForm } from '@/lib/booking-window';
import { SCHEDULE_OR_HALL_POOLS } from '@/lib/schedule-pool-kinds';
import { canManageVendor, resolveVendorStandingForProfile } from '@/lib/vendor-role';
import { linkServiceHalls } from '@/lib/service-card-save-parts';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === 'string' ? v.trim() : '';
}

/**
 * Clamp a requested daily capacity to the database's ceiling ({@link DAILY_CAPACITY_MAX}). Shared by
 * updatePoolCapacity + the Named Calendars actions.
 *
 * ⚖ NO PLAN LIMIT (owner 2026-10-23, "plans price reach, not income"): the supplier's own number governs, on every
 * plan. This used to clamp to the plan's `slotsPerDay` (Free 0 · Verified/Solo 1 · Pro 3 · Enterprise 8).
 */
function clampDailyCapacity(raw: number): number {
  return Math.min(raw, DAILY_CAPACITY_MAX);
}

/** Filter host-supplied service ids down to the ones this vendor actually owns
 *  (Named Calendars service-picker is form data — drop forged/stale ids). */
async function ownedServiceIds(
  supabase: SupabaseClient,
  vendorProfileId: string,
  requested: FormDataEntryValue[],
): Promise<string[] | null> {
  const ids = [
    ...new Set(
      requested
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim())
        .filter((v) => v.length > 0),
    ),
  ];
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('vendor_services')
    .select('vendor_service_id')
    .eq('vendor_profile_id', vendorProfileId)
    .in('vendor_service_id', ids);
  // 🔎 A refused read is NOT "none of these are yours" — returned as [] it made editCalendar unassign EVERY service
  // on the schedule and still say "Schedule saved". null = unread; every caller answers save_failed.
  if (error) {
    console.error('[calendar] owned services read failed:', error.message);
    return null;
  }
  return ((data ?? []) as { vendor_service_id: string }[]).map((r) => r.vendor_service_id);
}

/** Redirect to a specific calendar (pool) after a create/edit. */
function backToCalendarPool(month: string, poolId: string, notice: string): never {
  const params = new URLSearchParams();
  params.set('tab', 'calendar');
  if (month) params.set('m', month);
  params.set('pool', poolId);
  params.set('notice', notice);
  redirect(`/vendor-dashboard/customers?${params.toString()}`);
}

async function requireVendor() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  return { supabase, profile, user };
}

/** The shop's numbers and schedules, a Shop Manager's as they are the owner's. `lost` names a save that wrote no row:
 *  said as the owner's until the database opens it to a Shop Manager (`set_shop_booking_rules`), else as not gone through. */
async function requireShopDays(formData: FormData) {
  const shop = await requireShopManager(formData);
  const owns = shop.profile.user_id === shop.user.id;
  const lost = (error: { code?: string } | null) => (!owns && (!error || error.code === '42501') ? 'owner_only' : 'save_failed');
  return { ...shop, lost };
}

type BookingRules = Partial<{ booking_min_days: number | null; booking_max_months: number | null; waitlist_enabled: boolean; max_waitlist_acceptances: number }>;

/** Four settings on the shop's own row, through the one function that writes them; true = the row was written. */
async function saveBookingRules(supabase: SupabaseClient, vendorProfileId: string, changes: BookingRules): Promise<{ saved: boolean; error: { code?: string } | null }> {
  const { data, error } = await supabase.rpc('set_shop_booking_rules', { p_vendor_profile_id: vendorProfileId, p_changes: changes });
  if (!error) return { saved: data === true, error: null };
  if (error.code !== 'PGRST202' && error.code !== '42883') {
    console.error('[calendar] booking rules save failed:', error.message);
    return { saved: false, error };
  }
  // The database doesn't have the function yet: the owner's own row, as before. A setting that is absent is not sent.
  const own = await supabase
    .from('vendor_profiles')
    .update({
      booking_min_days: changes.booking_min_days,
      booking_max_months: changes.booking_max_months,
      waitlist_enabled: changes.waitlist_enabled,
      max_waitlist_acceptances: changes.max_waitlist_acceptances,
    })
    .eq('vendor_profile_id', vendorProfileId)
    .select('vendor_profile_id');
  return { saved: !own.error && Boolean(own.data?.length), error: own.error };
}

/** What the owner and a Shop Manager do: the days not available, a day's hold, who on the waiting list is picked or
 *  told. A role that could not be read stops it, and says it did not go through. */
async function requireShopManager(formData: FormData, fail: (notice: string) => never = (n) => backToCalendar(formData, n)) {
  const shop = await requireVendor();
  if (shop.profile.user_id === shop.user.id) return shop;
  const standing = await resolveVendorStandingForProfile(shop.supabase, shop.user.id, shop.profile.vendor_profile_id, { ownsIt: false }).catch(() => null);
  if (!standing) return fail('save_failed');
  if (!canManageVendor(standing.role)) return fail('managers_only');
  return shop;
}

function backToCalendar(formData: FormData, notice: string, block: string | null = null): never {
  const month = str(formData, 'return_month');
  const pool = str(formData, 'return_pool');
  const returnTo = str(formData, 'return_to');

  // PHASE 5 drill-down: an action fired from /calendar/[date] returns THERE so
  // the vendor stays on the day they were editing.
  if (returnTo === 'day') {
    const date = str(formData, 'return_date');
    if (DATE_RE.test(date)) {
      // Straight to the day's sheet on Customers › Dates (where `/calendar/[date]` forwards), never via the stub.
      const params = new URLSearchParams();
      if (pool) params.set('pool', pool);
      params.set('notice', notice);
      redirect(`${daySheetHref(date)}&${params.toString()}`);
    }
  }

  // S-PR3 · Customers › Dates holds every calendar tool now (the month, the
  // day, Block days · Waitlist · Capacity). An action fired there comes back to
  // Dates — to the day it was fired from when it names one — where the outcome
  // is said by the toast. `open` names the fold the form lived in, so it is the
  // one open on return.
  if (returnTo === 'dates') {
    // ⚙ 2026-10-28 (owner "okay" on `supplier_in_place_2026-10-28`): How many a day, the halls and the schedules moved
    // into Customers ⚙. A save made there comes back to the view the ⚙ was opened on WITH THE ⚙ STILL OPEN
    // (`gear=1`), the answer said inside the sheet (`gnotice`) — never a fold that is no longer on Dates.
    if (str(formData, 'return_fold') === 'capacity') {
      const seg = str(formData, 'return_seg');
      const params = new URLSearchParams();
      if (seg === 'dates' || seg === 'money') params.set('seg', seg);
      // Events (`people` until 2026-10-30 — a ⚙ already open in a browser may still post it) is the hub itself.
      else if (seg !== 'events' && seg !== 'people') params.set('seg', 'dates');
      if (/^\d{4}-\d{2}$/.test(month) && params.get('seg') === 'dates') params.set('m', month);
      params.set('gear', '1');
      params.set('gnotice', notice);
      redirect(`/vendor-dashboard/customers?${params.toString()}`);
    }
    const params = new URLSearchParams({ seg: 'dates' });
    if (/^\d{4}-\d{2}$/.test(month)) params.set('m', month);
    const day = str(formData, 'return_date');
    if (DATE_RE.test(day)) params.set('day', day);
    const fold = str(formData, 'return_fold');
    if (/^(block|waitlist|capacity)$/.test(fold)) params.set('open', fold);
    params.set('notice', notice);
    redirect(`/vendor-dashboard/customers?${params.toString()}`);
  }

  // S-PR2 · Customers › Events holds the outside clients now (the Clients
  // page is retired). Their Add and Remove come back to Events, at the list,
  // where the outcome is said. `clients` is kept for a form already open in a
  // browser when this shipped — its stub forwards to the same place; `people`
  // likewise (the view's name until 2026-10-30, "Customers are events").
  if (returnTo === 'events' || returnTo === 'people') {
    // Events is the hub itself — no `seg` (the old `?seg=people` would only be forwarded again).
    const params = new URLSearchParams({ notice });
    // 🔑 The new outside booking, so Events opens ITS row with "Send their code" right there (owner 2026-10-28:
    // the one-time code is "also offered right after Add outside booking").
    if (block) params.set('block', block);
    redirect(`/vendor-dashboard/customers?${params.toString()}${block ? '#outside' : '#customers'}`);
  }

  const back = returnTo === 'clients' ? 'clients' : 'calendar';
  const params = new URLSearchParams();
  if (month) params.set('m', month);
  if (pool) params.set('pool', pool);
  params.set('notice', notice);
  redirect(`/vendor-dashboard/${back}?${params.toString()}`);
}

function revalidateScheduleSurfaces() {
  revalidatePath('/vendor-dashboard/calendar');
  // Today reads schedule facts too (its step 7 "How many a day" left Today on 13 Nov 2026 — the limit is per service).
  // (Today is NOT one of the door's `within` screens: the no-shop bounce lands on bare `/vendor-dashboard`, and that
  // must never read as "saved".)
  revalidatePath('/vendor-dashboard');
  revalidatePath('/vendor-dashboard/clients');
  // Customers › Dates and People draw every schedule fact now (S-PR3).
  revalidatePath('/vendor-dashboard/customers');
}

/**
 * "Not available" — a manual closure, pool-scoped or org-wide ('org').
 *
 * 2026-10-14 (owner ✅ "APPROVE": repeating blocks + hour ranges): two more fields from the sheet —
 *   repeat_rule  once · weekly (every weekday of `start_date`) · weekend · daily. For a repeat, `end_date` (when later
 *                than `start_date`) is the series' LAST day (`repeat_until`); empty = no end. The row's own range is its
 *                first occurrence, so a reader that knows nothing of repeats still sees day one.
 *   day_part     all_day · morning · afternoon · evening — written into the row's times too (06:00–12:00 …), so the
 *                stored range says which hours; `day_part` is what every gate reads (`lib/not-available.ts`).
 */
export async function addManualBlock(formData: FormData): Promise<void> {
  /*
    🧰 IN PLACE (owner 2026-10-28 — Today's setup step 6, "Days you can't take", a save never resets the screen): the
    same row, but the answer is the call's own — success returns, a refusal THROWS (the row says it did not save) —
    and nothing redirects, so Today stays exactly where it is while the re-read rail ticks the step. One action, two
    callers: a second exported action would be one more Vercel route (`lint-server-action-budget`).
  */
  const inPlace = str(formData, 'return_to') === 'inplace';
  const fail = (notice: string): never => {
    if (inPlace) throw new Error(notice);
    return backToCalendar(formData, notice);
  };
  const { supabase, profile } = await requireShopManager(formData, fail);

  const label = str(formData, 'label') || 'Unavailable';
  const scope = str(formData, 'scope'); // 'org' | pool_id
  const startDate = str(formData, 'start_date');
  const endDate = str(formData, 'end_date') || startDate;
  const repeat = asRepeatRule(str(formData, 'repeat_rule'));
  const dayPart = asDayPart(str(formData, 'day_part'));
  if (!DATE_RE.test(startDate) || !DATE_RE.test(endDate) || endDate < startDate) {
    fail('bad_dates');
  }

  let poolId: string | null = null;
  if (scope && scope !== 'org') {
    // The pool must be the vendor's own — RLS would block a foreign insert
    // anyway, but validating here returns a clean notice instead of a throw.
    const { data: pool } = await supabase
      .from('vendor_schedule_pools')
      .select('pool_id')
      .eq('pool_id', scope)
      .eq('vendor_profile_id', profile.vendor_profile_id)
      .maybeSingle();
    if (!pool) fail('bad_pool');
    poolId = scope;
  }

  const { error } = await insertManualBlock(supabase, profile.vendor_profile_id, { poolId, startDate, endDate, label, repeat, dayPart });
  // 📅 A teammate's expo-mode hold (the `vendor_calendar_blocks_respect_holds` trigger) is said as itself, not "try again".
  if (error) fail(/date_held/.test(error.message ?? '') ? 'date_held' : 'save_failed');

  revalidateShopPage(profile.vendor_profile_id);
  revalidateScheduleSurfaces();
  if (inPlace) {
    revalidatePath('/vendor-dashboard');
    return;
  }
  backToCalendar(formData, 'block_added');
}

/**
 * ONE manual block written — the insert `addManualBlock` makes, shared with Today's setup step so the two can never
 * write a different row for the same "I can't take this day".
 *
 * Day-grain PH civil time. All day: 00:00 → 23:30 (30-min granularity CHECK; 23:30 keeps the ::date overlap on the
 * same civil day). A part of the day: its hours (evening ends 23:30, the last half-hour the CHECK allows).
 */
async function insertManualBlock(
  supabase: SupabaseClient,
  vendorProfileId: string,
  b: { poolId: string | null; startDate: string; endDate: string; label: string; repeat: ReturnType<typeof asRepeatRule>; dayPart: ReturnType<typeof asDayPart> },
) {
  const [fromHm, toHm] = DAY_PART_STORED[b.dayPart];
  const repeats = b.repeat !== 'once';
  const lastDay = repeats ? b.startDate : b.endDate;
  return supabase.from('vendor_calendar_blocks').insert({
    vendor_profile_id: vendorProfileId,
    pool_id: b.poolId,
    blocked_at: `${b.startDate}T${fromHm}:00+08:00`,
    blocked_until: `${lastDay}T${toHm}:00+08:00`,
    block_label: b.label.slice(0, 120),
    block_source: 'manual',
    is_private: true,
    repeat_rule: b.repeat,
    repeat_until: repeats && b.endDate > b.startDate ? b.endDate : null,
    day_part: b.dayPart,
  });
}

/** The stored hours of each part of the day (PH civil time; the table allows :00/:30 only). */
const DAY_PART_STORED: Readonly<Record<DayPart, readonly [string, string]>> = {
  all_day: ['00:00', '23:30'],
  morning: ['06:00', '12:00'],
  afternoon: ['12:00', '18:00'],
  evening: ['18:00', '23:30'],
};

/**
 * Import an off-app client: a named external_client block via the
 * import_external_client RPC. FREE (owner 2026-06-30 — the free CRM on-ramp;
 * the old 1-token import fee is retired). NOT an app client.
 */
export async function importExternalClient(formData: FormData): Promise<void> {
  const { supabase, profile } = await requireVendor();

  // A venue's booking from outside may hold SEVERAL halls (owner 2026-10-14 🏛, "Which halls") — one row per hall,
  // each the same shipped RPC (one pool each, by CHECK).
  const hallIds = [...new Set(formData.getAll('pool_ids').map((v) => String(v)).filter(Boolean))].slice(0, 12);
  // 🗓 W1-B18: an empty `pool_id` from a shop with ONE schedule is that schedule (`lib/outside-client-pool.ts`) — a new
  // shop's first outside client was refused with "pick a schedule" and no picker on screen.
  const postedPool = hallIds[0] ?? str(formData, 'pool_id');
  const poolId = postedPool || outsideClientPoolOf(null, await fetchVendorPools(supabase, profile.vendor_profile_id).catch(() => [])) || '';
  const clientName = str(formData, 'client_name');
  const startDate = str(formData, 'start_date');
  const endDate = str(formData, 'end_date') || startDate;
  if (!poolId) backToCalendar(formData, 'bad_pool');
  if (!clientName) backToCalendar(formData, 'bad_name');
  if (!DATE_RE.test(startDate) || !DATE_RE.test(endDate) || endDate < startDate) {
    backToCalendar(formData, 'bad_dates');
  }

  // A booking from outside has a TIME (2026-10-14, "Add a booking from outside" WITH a time). Optional; "HH:MM".
  const time = str(formData, 'client_time');
  const { data, error } = await supabase.rpc('import_external_client', {
    p_vendor_profile_id: profile.vendor_profile_id,
    p_pool_id: poolId,
    p_client_name: clientName,
    p_client_contact: str(formData, 'client_contact') || null,
    p_client_note: str(formData, 'client_note') || null,
    p_start_date: startDate,
    p_end_date: endDate,
    p_client_time: /^\d{2}:\d{2}$/.test(time) ? time : null,
  });
  if (error) {
    // Import is free now — the RPC no longer burns tokens, so there's no
    // insufficient-balance path left; a teammate's expo hold is said as itself, any other error is a save failure.
    backToCalendar(formData, /date_held/.test(error.message ?? '') ? 'date_held' : 'save_failed');
  }
  const status = (data as { status?: string; reason?: string } | null)?.status;
  if (status !== 'ok') {
    backToCalendar(formData, 'save_failed');
  }
  for (const hallId of hallIds.slice(1)) {
    const more = await supabase.rpc('import_external_client', {
      p_vendor_profile_id: profile.vendor_profile_id,
      p_pool_id: hallId,
      p_client_name: clientName,
      p_client_contact: str(formData, 'client_contact') || null,
      p_client_note: str(formData, 'client_note') || null,
      p_start_date: startDate,
      p_end_date: endDate,
      p_client_time: /^\d{2}:\d{2}$/.test(time) ? time : null,
    });
    if (more.error || (more.data as { status?: string } | null)?.status !== 'ok') backToCalendar(formData, 'save_failed');
  }

  revalidateShopPage(profile.vendor_profile_id);
  revalidateScheduleSurfaces();
  const newBlock = (data as { block_id?: string } | null)?.block_id ?? null;
  backToCalendar(formData, 'client_imported', typeof newBlock === 'string' ? newBlock : null);
}

/** PH civil date (YYYY-MM-DD) of a stored timestamptz (blocks are written in
 *  +08:00 — see addManualBlock). Asia/Manila has no DST, so a fixed offset is
 *  exact. */
function phDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
}

/** Remove a vendor-authored block (manual / external client). Booking-sourced
 *  blocks are platform state and can't be removed here.
 *
 *  Booked-Out Waitlist auto-notify (Wave 4, cron-free): a freed slot emails any
 *  pending waitlisters for the now-open dates. We snapshot the block's date
 *  range BEFORE deleting (the row is gone afterward), then fan out via Next 15
 *  after() so the email round-trips never block the redirect. Only manual /
 *  org-wide closures free a *bookable* date — an external_client removal frees
 *  one consumed capacity unit, which may or may not re-open the day, so we
 *  notify there too (a no-waiter date is a cheap no-op). */
export async function removeBlock(formData: FormData): Promise<void> {
  /*
    🧰 IN PLACE (owner 2026-10-28 — Customers › Dates' "You can take bookings" switch under the picked day; a save
    never resets the screen): the same delete, but the answer is the call's own — success returns, a refusal THROWS —
    and nothing redirects, so the month and the picked day stay. `addManualBlock`'s twin; one action, two callers.
  */
  const inPlace = str(formData, 'return_to') === 'inplace';
  const fail = (notice: string): never => {
    if (inPlace) throw new Error(notice);
    return backToCalendar(formData, notice);
  };
  const { supabase, profile } = await requireShopManager(formData, fail);
  const blockId = str(formData, 'block_id');
  if (!blockId) fail('save_failed');

  // Snapshot the freed date range before the row disappears.
  const { data: blockRow, error: readError } = await supabase
    .from('vendor_calendar_blocks')
    .select(`blocked_at, blocked_until, ${NOT_AVAILABLE_COLUMNS}`)
    .eq('block_id', blockId)
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .maybeSingle();
  if (readError) {
    console.error('[supabase-error] removeBlock · from:vendor_calendar_blocks.select', readError);
    fail('save_failed');
  }

  const { data: removed, error } = await supabase
    .from('vendor_calendar_blocks')
    .delete()
    .eq('block_id', blockId)
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .in('block_source', ['manual', 'external_client'])
    .select('block_id');
  if (error) fail('save_failed');
  // Nothing was removed: never "removed", and no couple is told a date opened. A row that is still there is not one
  // this step removes (a booking's own); one that is not was taken off already, so the screen is read again.
  if ((removed ?? []).length === 0) {
    if (blockRow) fail('save_failed');
    revalidateScheduleSurfaces();
    if (inPlace) return;
    backToCalendar(formData, 'block_gone');
  }

  const range = blockRow as { blocked_at: string; blocked_until: string; repeat_rule?: string; repeat_until?: string | null; day_part?: string } | null;
  if (range) {
    const vendorProfileId = profile.vendor_profile_id;
    // The days the block really closed (`lib/not-available.ts`): a one-off's range, or a repeat's days up to its end —
    // a year ahead at most for one with no end. A part of a day freed no date (the day was open all along).
    const shape = notAvailableShapeOf(range);
    const startDate = phDate(range.blocked_at);
    const today = phDate(new Date().toISOString());
    const endDate =
      shape.repeat === 'once' ? phDate(range.blocked_until) : (shape.repeatUntil ?? `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`);
    const freed = (d: string) => blockClosesDay(shape, d);
    after(() =>
      notifyWaitlistForFreedRange(vendorProfileId, startDate, endDate, freed).catch((e) => {
        console.error('[waitlist] auto-notify on block removal failed:', String(e));
      }),
    );
  }

  revalidateShopPage(profile.vendor_profile_id);
  revalidateScheduleSurfaces();
  if (inPlace) return;
  backToCalendar(formData, 'block_removed');
}

/** Vendor one-click "a slot opened — notify them": flips every pending
 *  waitlist row for a (vendor, date) to notified + emails each couple. Date is
 *  validated to YYYY-MM-DD; the notify runs through notifyWaitlistForFreedDate
 *  so a stale click (the date got re-booked or manually blocked since the
 *  vendor last looked at the calendar) is a silent no-op instead of a false
 *  "your date opened up!" email. */
export async function notifyWaitlistSlot(formData: FormData): Promise<void> {
  const { profile } = await requireShopManager(formData);
  const requestedDate = str(formData, 'requested_date');
  if (!DATE_RE.test(requestedDate)) backToCalendar(formData, 'save_failed');

  const vendorProfileId = profile.vendor_profile_id;
  // Run synchronously so the notice reflects the real outcome; emails inside
  // are best-effort (Promise.allSettled) so a slow provider can't hang us long.
  // 🔎 The count it returns is the answer: -1 = it threw, 0 = nobody was told (no one waiting, or the day is
  // closed again). Only a real count may say "Told them".
  const told = await notifyWaitlistForFreedDate(vendorProfileId, requestedDate).catch((e) => {
    console.error('[waitlist] one-click notify failed:', String(e));
    return -1;
  });

  revalidateScheduleSurfaces();
  if (told < 0) backToCalendar(formData, 'save_failed');
  backToCalendar(formData, told === 0 ? 'waitlist_none' : 'waitlist_notified');
}

/**
 * Waitlist settings (owner 2026-07). Toggle the Booked-Out Waitlist on/off and
 * set how many couples the vendor may PICK per date. The ceiling is now the
 * TIER's, not a flat 1-3 (owner 2026-08-09: Free 0 · Solo 1 · Pro 3 ·
 * Enterprise 5). Stored on vendor_profiles; consumed by the couple-side CTA
 * gate + the pick action.
 *
 * Clamped here for a truthful form, and clamped AGAIN in the database
 * (`clamp_vendor_waitlist_to_tier`, migration 20271121655918) — that trigger is
 * the real gate, since this action is not the only writer of the column.
 *
 * GRANDFATHERED 2026-08-29 (owner). A supplier already sitting ABOVE their
 * plan's number keeps it until they change it, and this action has to mirror
 * that rule or it defeats it: the form posts every field, so somebody merely
 * flicking the on/off switch would re-post their grandfathered number, this
 * clamp would lower it, and the value would then differ from the stored one —
 * which makes the database clamp bind too. Two clamps, and the supplier loses a
 * number they never touched by pressing Save on a different control.
 *
 * So the posted number is compared to the STORED one first. Unchanged ⇒ passed
 * through exactly. Changed ⇒ the ceiling binds, which is the owner's rule
 * ("the cap binds anyone who lowers it") applied at both layers identically.
 */
export async function updateWaitlistSettings(formData: FormData): Promise<void> {
  const { supabase, profile, lost } = await requireShopDays(formData);
  const { data: current } = await supabase
    .from('vendor_profiles')
    .select('tier_state, max_waitlist_acceptances')
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .maybeSingle();
  const currentRow = current as
    | { tier_state?: string | null; max_waitlist_acceptances?: number | null }
    | null;
  // The plan's cap PLUS any "+1 wait list" an Ultra shop bought (owner 2026-11-06, "ULTRA ADD-ON PRICES").
  // (A Custom shop could once BUY the cap away; that plan was retired from the app 2026-11-06.) An Infinity cap
  // would make every clamp below no-op by arithmetic rather than by a special case.
  // A plan with NO waitlist is a paywall → the one flag-aware allowance
  // (lib/vendor-feature-gate.ts): while VENDOR_TIER_FEATURE_GATE is off, the
  // entry plan's places; a plan that has a waitlist keeps its own number.
  const tierCap = vendorAllowance(
    (await fetchCapsWithAddOns(supabase, profile.vendor_profile_id, currentRow?.tier_state)).waitlistAcceptances,
    entryTierAllowance('waitlistAcceptances'),
  );
  const stored = Number(currentRow?.max_waitlist_acceptances);

  const enabled = str(formData, 'waitlist_enabled') === 'on' && tierCap > 0;
  const capRaw = Number(str(formData, 'max_waitlist_acceptances'));
  const posted =
    Number.isFinite(capRaw) && capRaw >= 1 ? Math.round(capRaw) : 1;
  // Untouched grandfathered value ⇒ write it back exactly. `stored` is only
  // trusted when it is a real number ABOVE the ceiling; anything else falls
  // through to the ordinary clamp.
  const untouchedGrandfather =
    tierCap > 0 && Number.isFinite(stored) && stored > tierCap && posted === stored;
  // `Math.min(posted, Infinity)` is `posted` — an unlimited shop keeps whatever
  // it sets, up to the column's own 0..10 CHECK. The CHECK is deliberately NOT
  // widened: under "no limit" the stored number stops being a ceiling at all
  // (pickWaitlistCouple ignores it), so making it bigger would change nothing
  // except invite somebody to read it as one.
  const cap =
    tierCap === 0 ? 0 : untouchedGrandfather ? stored : Math.min(posted, tierCap);

  const { saved, error } = await saveBookingRules(supabase, profile.vendor_profile_id, { waitlist_enabled: enabled, max_waitlist_acceptances: cap });
  if (!saved) backToCalendar(formData, lost(error));
  revalidateShopPage(profile.vendor_profile_id);
  revalidateScheduleSurfaces();
  backToCalendar(formData, tierCap === 0 ? 'waitlist_not_in_plan' : 'waitlist_settings_saved');
}

/* `vendorWaitlistCapForProfile` was removed 2026-08-29. It read `tier_state`
 * alone; `updateWaitlistSettings` now needs the stored number in the SAME read
 * to tell an untouched grandfathered value from a changed one, so the query
 * moved inline rather than becoming two round trips that could disagree. */

/**
 * The vendor's "pick this couple" for the waitlist (the owner's "whitelist"
 * pick). Stamps accepted_at on one vendor_date_waitlist row, capped at the
 * vendor's max_waitlist_acceptances per (vendor, date). Once the cap is reached
 * the date's waitlist is full (the couple-side CTA + join action both stop).
 */
export async function pickWaitlistCouple(formData: FormData): Promise<void> {
  const { supabase, profile } = await requireShopManager(formData);
  const requestedDate = str(formData, 'requested_date');
  if (!DATE_RE.test(requestedDate)) backToCalendar(formData, 'save_failed');
  const vp = profile.vendor_profile_id;

  const { data: prow } = await supabase
    .from('vendor_profiles')
    .select('max_waitlist_acceptances, tier_state')
    .eq('vendor_profile_id', vp)
    .maybeSingle();
  const cap =
    Number((prow as { max_waitlist_acceptances?: number } | null)?.max_waitlist_acceptances) || 1;

  // 🔑 THIS IS THE ENFORCEMENT — the setting above is only a number until this
  // refuses on it. (The Custom plan's "no limit" axis that once skipped it was
  // retired with that plan, 2026-11-06.) A plan whose cap is unlimited is never refused. A "+1 wait list" an Ultra
  // shop bought counts here, or the add-on would be sold and never honoured (owner 2026-11-06).
  const planCap = (
    await fetchCapsWithAddOns(supabase, vp, (prow as { tier_state?: string | null } | null)?.tier_state)
  ).waitlistAcceptances;
  const unlimited = !Number.isFinite(planCap);

  // ⚖ READ THE NEXT CLIENT, THEN COUNT — in this order. The mark below lands only on this one row while it is unpicked.
  // Two people pressing at once read the same row: one marks it, the other marks nothing. Whoever reads the client AFTER
  // that one reads them because the mark is already there, so the count below has it — and the shop's number holds.
  // ⚠ This holds only while nobody picks out of turn. Whoever adds "pick this one" must move the number into the mark's
  // own statement (a function in the database).
  // Pick the next couple in line (oldest interest) that isn't picked yet.
  // `user_id` comes back too — it is who the pick HAPPENED TO, and the reason
  // this action can tell them at all.
  const { data: next, error: nextErr } = await supabase
    .from('vendor_date_waitlist')
    .select('waitlist_id, user_id')
    .eq('vendor_profile_id', vp)
    .eq('requested_date', requestedDate)
    .is('accepted_at', null)
    .in('status', ['pending', 'notified'])
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  // D-6: a refused read is "that didn't go through", never "No one is waiting".
  if (nextErr) backToCalendar(formData, 'save_failed');
  if (!next) backToCalendar(formData, 'waitlist_none');

  // Cap: how many already picked (accepted) for this date.
  const { count, error: countErr } = await supabase
    .from('vendor_date_waitlist')
    .select('waitlist_id', { count: 'exact', head: true })
    .eq('vendor_profile_id', vp)
    .eq('requested_date', requestedDate)
    .not('accepted_at', 'is', null);
  // D-6 (supplier audit 2026-11-17): a REFUSED count is not 0 — `count ?? 0` let a pick past the cap. Fail closed.
  if (countErr || count == null) backToCalendar(formData, 'save_failed');
  if (!unlimited && (count ?? 0) >= cap) backToCalendar(formData, 'waitlist_full');

  const picked = next as { waitlist_id: string; user_id: string | null };

  // The row is the client's own, so a shop's session can read it and never write it (`lib/vendor-waitlist.ts`): the one
  // column is written by the server, for the shop the gate above answered and the row its own session just read. What
  // was really written comes back, and only that may tell the client "kept for you".
  const { data: stamped, error } = await createAdminClient()
    .from('vendor_date_waitlist')
    .update({ accepted_at: new Date().toISOString() })
    .eq('waitlist_id', picked.waitlist_id)
    .eq('vendor_profile_id', vp)
    .in('status', ['pending', 'notified'])
    .is('accepted_at', null)
    .select('waitlist_id');
  if (error) backToCalendar(formData, 'save_failed');
  if (!stamped?.length) backToCalendar(formData, 'waitlist_taken');

  /*
    🔴 AND NOW THE COUPLE IS TOLD. Until 2026-08-29 this action stamped
    `accepted_at` and stopped: the shop was shown "picked", and the person it
    happened to learned nothing. Their own view of the waitlist keys on
    `status IN ('pending','notified')` and never looked at `accepted_at`, so
    after being chosen they still read "we'll email you the moment it opens up".

    The asymmetry was the defect. The THREE shipped notify paths all say "a slot
    opened" and shout it to EVERY couple waiting on the date; "I have kept it for
    you" — the half that is time-critical, because `max_waitlist_acceptances`
    lets this shop pick somebody else — said nothing to anybody.

    ⚠ BEST-EFFORT, AND AFTER THE WRITE. The pick is the thing that must not fail;
    a notifier that threw would roll a real decision back over a message. But it
    is REPORTED, never silently discarded — a swallowed error here is how the
    silence came back.
  */
  let told = false;
  if (picked.user_id) {
    try {
      const admin = createAdminClient();
      const { data: vrow } = await admin
        .from('vendor_profiles')
        .select('business_name, screen_name, business_slug')
        .eq('vendor_profile_id', vp)
        .maybeSingle();
      const v = vrow as
        | { business_name: string | null; screen_name: string | null; business_slug: string | null }
        | null;
      const shop = v?.business_name?.trim() || v?.screen_name?.trim() || 'A supplier';
      await emitNotification({
        userId: picked.user_id,
        type: 'waitlist_picked',
        title: `${shop} has kept ${prettyWaitlistDate(requestedDate)} for you`,
        // The date is the whole message, so it is IN the message — a notice that
        // makes somebody open a page to find out which date is a notice that
        // waits until they have time.
        body: `You were on the waitlist and ${shop} has chosen you. Book it with them soon — they can hold it for only so long.`,
        // No shop page → Discover's supplier view (`/explore` retired into `/` 2026-11-12).
        relatedUrl: v?.business_slug ? `/${v.business_slug}` : '/?browse=1',
        onRow: () => {
          told = true;
        },
      });
    } catch (e) {
      console.error('[waitlist] pick notify failed:', String(e), {
        waitlist_id: picked.waitlist_id,
      });
    }
  }

  revalidateShopPage(profile.vendor_profile_id);
  revalidateScheduleSurfaces();
  backToCalendar(formData, told ? 'waitlist_picked' : 'waitlist_picked_untold');
}

/**
 * The date as a person reads it, in the VENUE'S OWN CIVIL DAY.
 *
 * ⚠ `requested_date` is a bare DATE. `new Date('2026-02-14')` is midnight UTC,
 * which is the 13th anywhere west of Greenwich — the mistake this repo has paid
 * for across 41 screens. The `+08:00` anchor is the same one every other
 * waitlist surface uses.
 */
function prettyWaitlistDate(date: string): string {
  try {
    return new Date(`${date}T00:00:00+08:00`).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila',
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return date;
  }
}

/**
 * PHASE 5 — set / clear an explicit day state (locked | whitelist) on a date.
 *
 * The 6-state taxonomy's two vendor-set states. `locked` = a hard hold (gates
 * new bookings like a closure); `whitelist` = approve-first (new bookings are
 * held for the vendor to vet). scope 'org' = business-wide (every schedule);
 * a pool_id = that one schedule. day_state 'open' clears the state.
 *
 * The write goes through set_vendor_calendar_day_state (SECURITY DEFINER — it
 * validates ownership + pool membership), so a forged pool_id or a foreign
 * profile is rejected in SQL. The atomic acquire_schedule_pools RPC reads these
 * states, so the gate is server-enforced, not UI-only.
 */
export async function setCalendarDayState(formData: FormData): Promise<void> {
  const { supabase, profile } = await requireShopManager(formData);

  const scope = str(formData, 'scope'); // 'org' | pool_id
  const date = str(formData, 'state_date');
  const requested = str(formData, 'day_state'); // 'locked' | 'whitelist' | 'open'
  const note = str(formData, 'note');
  if (!DATE_RE.test(date)) backToCalendar(formData, 'bad_dates');

  const poolId = scope && scope !== 'org' ? scope : null;
  // 'open' → clear (NULL day-state); otherwise pass the value through and let
  // the RPC validate it.
  const dayState = requested === 'open' ? null : requested;

  const { data, error } = await supabase.rpc('set_vendor_calendar_day_state', {
    p_vendor_profile_id: profile.vendor_profile_id,
    p_pool_id: poolId,
    p_state_date: date,
    p_day_state: dayState,
    p_note: note || null,
  });
  if (error) backToCalendar(formData, 'save_failed');
  const status = (data as { status?: string } | null)?.status;
  if (status === 'bad_pool') backToCalendar(formData, 'bad_pool');
  if (status === 'bad_state' || status === 'bad_date') backToCalendar(formData, 'bad_dates');
  if (status !== 'ok' && status !== 'cleared') backToCalendar(formData, 'save_failed');

  revalidateShopPage(profile.vendor_profile_id);
  revalidateScheduleSurfaces();
  backToCalendar(formData, status === 'cleared' ? 'day_state_cleared' : 'day_state_saved');
}

/**
 * Pool daily capacity — the supplier's own number, clamped only to the database's 50 (no plan limit, 2026-10-23).
 *
 * 📅 `op=booking_window` is the other Teams and days number — "How far away you take bookings" (`saveBookingWindow`
 * below). It rides this action rather than a new export: every exported server action is a Vercel route
 * (`scripts/lint-server-action-budget.mjs`), and BUILD_RULES §3 says server actions do not grow.
 */
export async function updatePoolCapacity(formData: FormData): Promise<void> {
  if (str(formData, 'op') === 'booking_window') return saveBookingWindow(formData);
  const { supabase, profile, lost } = await requireShopDays(formData);
  const poolId = str(formData, 'pool_id');
  const raw = Number(str(formData, 'capacity'));
  if (!poolId || !Number.isInteger(raw) || raw < 1) {
    backToCalendar(formData, 'bad_capacity');
  }

  const capacity = clampDailyCapacity(raw);

  const { data: saved, error } = await supabase
    .from('vendor_schedule_pools')
    .update({ daily_booking_capacity: capacity, updated_at: new Date().toISOString() })
    .eq('pool_id', poolId)
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .select('pool_id');
  if (error || !saved?.length) backToCalendar(formData, lost(error));

  revalidateShopPage(profile.vendor_profile_id);
  revalidateScheduleSurfaces();
  backToCalendar(formData, capacity === raw ? 'capacity_saved' : 'capacity_clamped');
}

/**
 * 📅 HOW FAR AWAY YOU TAKE BOOKINGS (owner 2026-11-19, DECISION_LOG "AT LEAST AND AT MOST, EMPTY AT MOST = 3 YEARS";
 * drawing `schedule_questions_placement_2026-11-19.html` §5). Two picks, every card: At least (days before the event)
 * and At most (how far ahead). Only the drawing's picks are stored (`bookingWindowFromForm`); Same day and 3 years are
 * stored empty. The shop's own session writes its own row (vendor_profiles_owner), as the waiting-list settings do.
 */
async function saveBookingWindow(formData: FormData): Promise<void> {
  const { supabase, profile, lost } = await requireShopDays(formData);
  const picked = bookingWindowFromForm(str(formData, 'booking_min_days'), str(formData, 'booking_max_months'));
  if (!picked) backToCalendar(formData, 'bad_booking_window');
  const { saved, error } = await saveBookingRules(supabase, profile.vendor_profile_id, { booking_min_days: picked.booking_min_days, booking_max_months: picked.booking_max_months });
  if (!saved) backToCalendar(formData, lost(error));
  revalidateShopPage(profile.vendor_profile_id);
  revalidateScheduleSurfaces();
  backToCalendar(formData, 'booking_window_saved');
}

/**
 * The opt-in MERGE / un-merge: point a category at another of the vendor's
 * pools ('new' spins up a fresh independent pool). Pools left with no
 * categories deactivate (history kept — bookings/blocks reference them).
 */
export async function reassignCategoryPool(formData: FormData): Promise<void> {
  const { supabase, profile, lost } = await requireShopDays(formData);
  const categoryKey = str(formData, 'category_key');
  const target = str(formData, 'target_pool'); // pool_id | 'new'
  if (!categoryKey || !target) backToCalendar(formData, 'save_failed');

  const { data: mapping } = await supabase
    .from('vendor_schedule_pool_categories')
    .select('pool_id')
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .eq('category_key', categoryKey)
    .maybeSingle();
  const fromPool = (mapping as { pool_id?: string } | null)?.pool_id ?? null;

  let targetPoolId: string;
  if (target === 'new') {
    const { data: created, error: createErr } = await supabase
      .from('vendor_schedule_pools')
      .insert({
        vendor_profile_id: profile.vendor_profile_id,
        pool_label: categoryKey,
      })
      .select('pool_id')
      .single();
    if (createErr || !created) backToCalendar(formData, lost(createErr));
    targetPoolId = (created as { pool_id: string }).pool_id;
  } else {
    const { data: pool } = await supabase
      .from('vendor_schedule_pools')
      .select('pool_id')
      .eq('pool_id', target)
      .eq('vendor_profile_id', profile.vendor_profile_id)
      .eq('is_active', true)
      .or(SCHEDULE_OR_HALL_POOLS)
      .maybeSingle();
    if (!pool) backToCalendar(formData, 'bad_pool');
    targetPoolId = target;
  }
  if (fromPool === targetPoolId) backToCalendar(formData, 'pool_saved');

  const { error } = await supabase
    .from('vendor_schedule_pool_categories')
    .upsert(
      {
        vendor_profile_id: profile.vendor_profile_id,
        category_key: categoryKey,
        pool_id: targetPoolId,
      },
      { onConflict: 'vendor_profile_id,category_key' },
    );
  if (error) backToCalendar(formData, lost(error));

  // Deactivate (never delete — booking history) pools with no categories left.
  if (fromPool) {
    const { count, error: countErr } = await supabase
      .from('vendor_schedule_pool_categories')
      .select('category_key', { count: 'exact', head: true })
      .eq('pool_id', fromPool);
    // 🔎 A refused count is not 0 — read as 0 it switched off a schedule that still had services. Left on instead.
    if (countErr) console.error('[calendar] pool category count failed; schedule left on:', countErr.message);
    if (!countErr && count === 0) {
      await supabase
        .from('vendor_schedule_pools')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('pool_id', fromPool)
        .eq('vendor_profile_id', profile.vendor_profile_id);
    }
  }

  revalidateShopPage(profile.vendor_profile_id);
  revalidateScheduleSurfaces();
  backToCalendar(formData, 'pool_saved');
}

/* ──────────────────────────────────────────────────────────────────────── */
/* Named Calendars (owner 2026-06-20, flag NEXT_PUBLIC_NAMED_CALENDARS_ENABLED) */
/* ──────────────────────────────────────────────────────────────────────── */

/**
 * Create a vendor-NAMED calendar: a vendor_schedule_pools row the vendor names
 * + sets the limit on, with an explicit set of services assigned to it
 * (vendor_schedule_calendar_services). A "calendar" IS a pool — capacity + the
 * acquire RPC are unchanged; this only changes how a pool is created + how its
 * membership is expressed (service-level instead of category). Assigning a
 * service here MOVES it off any prior calendar (PK is vendor_service_id).
 */
export async function createCalendar(formData: FormData): Promise<void> {
  const { supabase, profile, lost } = await requireShopDays(formData);
  const name = str(formData, 'calendar_name');
  if (!name) backToCalendar(formData, 'bad_name');
  const raw = Number(str(formData, 'capacity'));
  if (!Number.isInteger(raw) || raw < 1) backToCalendar(formData, 'bad_capacity');
  // A venue's HALL (owner 2026-10-14 🏛): its guest capacity, and no plan clamp on its per-day number.
  const isHall = str(formData, 'is_hall') === 'on';
  const guests = (key: string) => {
    const n = Number(str(formData, key));
    return isHall && Number.isInteger(n) && n >= 1 && n <= 100000 ? n : null;
  };
  const capacity = clampDailyCapacity(raw);
  const services = await ownedServiceIds(
    supabase,
    profile.vendor_profile_id,
    formData.getAll('service_ids'),
  );
  if (services === null) backToCalendar(formData, 'save_failed');

  const { data: created, error } = await supabase
    .from('vendor_schedule_pools')
    .insert({
      vendor_profile_id: profile.vendor_profile_id,
      calendar_name: name.slice(0, 80),
      pool_label: name.slice(0, 80), // legacy-label fallback
      is_vendor_created: true,
      daily_booking_capacity: capacity,
      is_hall: isHall,
      // 🏛 A hall made here is a Space too (ship review 21 Nov): Shop › Spaces lists it at once.
      space_kind: isHall ? 'hall' : null,
      seated_capacity: guests('seated_capacity'),
      standing_capacity: guests('standing_capacity'),
    })
    .select('pool_id')
    .single();
  if (error || !created) backToCalendar(formData, lost(error));
  const poolId = (created as { pool_id: string }).pool_id;

  if (services.length > 0) {
    const { error: memErr } = await supabase
      .from('vendor_schedule_calendar_services')
      .upsert(
        services.map((sid) => ({
          vendor_service_id: sid,
          pool_id: poolId,
          vendor_profile_id: profile.vendor_profile_id,
        })),
        { onConflict: 'vendor_service_id' },
      );
    if (memErr) backToCalendar(formData, 'save_failed');
  }

  revalidateShopPage(profile.vendor_profile_id);
  revalidateScheduleSurfaces();
  if (str(formData, 'return_to') === 'dates') backToCalendar(formData, 'calendar_created');
  backToCalendarPool(str(formData, 'return_month'), poolId, 'calendar_created');
}

/**
 * Edit a named calendar: rename, re-set its daily limit, and reconcile which
 * services it covers. Unchecking a service removes its membership row → it
 * falls back to its category pool (owner decision: an unassigned service stays
 * bookable, never silently un-gated). Checking a service moves it here.
 */
export async function editCalendar(formData: FormData): Promise<void> {
  const { supabase, profile, lost } = await requireShopDays(formData);
  const poolId = str(formData, 'pool_id');
  const name = str(formData, 'calendar_name');
  if (!poolId) backToCalendar(formData, 'bad_pool');
  if (!name) backToCalendar(formData, 'bad_name');
  const raw = Number(str(formData, 'capacity'));
  if (!Number.isInteger(raw) || raw < 1) backToCalendar(formData, 'bad_capacity');

  // Ownership check — a clean notice instead of an RLS throw. It also says whether this schedule is a hall.
  const { data: pool } = await supabase
    .from('vendor_schedule_pools')
    .select('pool_id, is_hall')
    .eq('pool_id', poolId)
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .maybeSingle();
  if (!pool) backToCalendar(formData, 'bad_pool');
  const capacity = clampDailyCapacity(raw);

  // A hall's guests (2026-10-14 🏛) — only a hall carries them (the table's CHECK); blank = not said.
  const isHall = (pool as { is_hall?: boolean } | null)?.is_hall === true;
  const guestsOf = (key: string) => {
    const n = Number(str(formData, key));
    return Number.isInteger(n) && n >= 1 && n <= 100000 ? n : null;
  };
  const { data: saved, error: upErr } = await supabase
    .from('vendor_schedule_pools')
    .update({
      calendar_name: name.slice(0, 80),
      daily_booking_capacity: capacity,
      ...(isHall && formData.has('seated_capacity') ? { seated_capacity: guestsOf('seated_capacity'), standing_capacity: guestsOf('standing_capacity') } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('pool_id', poolId)
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .select('pool_id');
  if (upErr || !saved?.length) backToCalendar(formData, lost(upErr));

  // The hall sheet says nothing about services — a hall's cards are said on each card ("Uses"), so its save must
  // never read as "no services on this schedule" and empty the membership.
  if (isHall && str(formData, 'is_hall') === 'on') {
    revalidateShopPage(profile.vendor_profile_id);
    revalidateScheduleSurfaces();
    backToCalendar(formData, 'calendar_saved');
  }

  // Reconcile membership via a set-diff (positive .in only — no fragile negation).
  const desired = await ownedServiceIds(
    supabase,
    profile.vendor_profile_id,
    formData.getAll('service_ids'),
  );
  if (desired === null) backToCalendar(formData, 'save_failed');
  const { data: currentRows } = await supabase
    .from('vendor_schedule_calendar_services')
    .select('vendor_service_id')
    .eq('pool_id', poolId)
    .eq('vendor_profile_id', profile.vendor_profile_id);
  const current = ((currentRows ?? []) as { vendor_service_id: string }[]).map(
    (r) => r.vendor_service_id,
  );
  const desiredSet = new Set(desired);
  const currentSet = new Set(current);
  const toAdd = desired.filter((id) => !currentSet.has(id));
  const toRemove = current.filter((id) => !desiredSet.has(id));

  if (toAdd.length > 0) {
    const { error: addErr } = await supabase
      .from('vendor_schedule_calendar_services')
      .upsert(
        toAdd.map((sid) => ({
          vendor_service_id: sid,
          pool_id: poolId,
          vendor_profile_id: profile.vendor_profile_id,
        })),
        { onConflict: 'vendor_service_id' },
      );
    if (addErr) backToCalendar(formData, 'save_failed');
  }
  if (toRemove.length > 0) {
    const { error: removeErr } = await supabase
      .from('vendor_schedule_calendar_services')
      .delete()
      .eq('pool_id', poolId)
      .eq('vendor_profile_id', profile.vendor_profile_id)
      .in('vendor_service_id', toRemove);
    if (removeErr) backToCalendar(formData, 'save_failed');
  }

  revalidateShopPage(profile.vendor_profile_id);
  revalidateScheduleSurfaces();
  if (str(formData, 'return_to') === 'dates') backToCalendar(formData, 'calendar_saved');
  backToCalendarPool(str(formData, 'return_month'), poolId, 'calendar_saved');
}

/**
 * Which halls a card USES (owner 2026-10-14 🏛, DECISION_LOG: "a card uses one or more halls"; LIFTS the 2026-06-20
 * one-card-one-schedule lock for halls). Replaces the card's hall links with the halls ticked (`pool_ids`); none =
 * the card goes back to its one schedule. The database refuses a hall or card that is not this shop's own
 * (`trg_guard_vendor_service_hall`); this filters forged ids first so the answer is a notice, not a throw.
 * The halls UI arrives with the Fable "Venue with halls" moment; the write is here so the data side is whole.
 */
export async function setServiceHalls(formData: FormData): Promise<void> {
  const { supabase, profile } = await requireVendor();
  const [serviceId] = (await ownedServiceIds(supabase, profile.vendor_profile_id, [str(formData, 'vendor_service_id')])) ?? [];
  if (!serviceId) backToCalendar(formData, 'save_failed');
  const asked = [...new Set(formData.getAll('pool_ids').map((v) => String(v)).filter(Boolean))];
  // THE ONE WRITER of a card's hall links (`lib/service-card-save-parts.ts`), shared with a new card from Spaces.
  const linked = await linkServiceHalls(supabase, profile.vendor_profile_id, serviceId, asked);
  if (linked) backToCalendar(formData, linked);
  revalidateScheduleSurfaces();
  // From a card in the Shop ("Uses"), back to the Shop; from Dates, back to Dates.
  if (str(formData, 'return_to') === 'shop') {
    revalidatePath('/vendor-dashboard/shop');
    redirect('/vendor-dashboard/shop?saved=1');
  }
  backToCalendar(formData, 'calendar_saved');
}
