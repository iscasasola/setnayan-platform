import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CONFIRMED_VENDOR_STATUSES, eventDatePrecisionOf, type EventDatePrecision } from './events';
import { fetchEventVendors, type EventVendorRow } from './vendors';
import { buildScheduleMatrix, schedulePicksFromVendors } from './schedule-matrix';
import { clashReason, clashesForMatrix, type DateClash } from './date-fits-booked';
import { poolIdsOfBooking } from './schedule-pools';
import { routes } from './routes';
import { logQueryError } from './supabase/error-detect';

/**
 * 🗓 DOES A PICKED DAY OR MONTH CLASH WITH A BOOKED SUPPLIER? The server half of
 * `lib/date-fits-booked.ts`: the draft's save (`hubDraftAction`) asks it before
 * a date goes into the draft, so a clashing day or month is never accepted
 * (owner 2026-10-01) whichever door it came in by.
 *
 * Asks what the seat will be asked (`booked_lines_refused_on`, the read-only half
 * of `acquire_schedule_pools`): a full, closed or held day is answered before
 * anything is saved, for months and for days, and the event's own seats never
 * count against it. Only BOOKED suppliers (`CONFIRMED_VENDOR_STATUSES`) are
 * asked, so with none this costs one small read and answers null.
 *
 * Null = it fits (or cannot be checked — an unread supplier list is not a
 * clash; Apply's `eventDateRefusal`, fail-closed, is still the backstop).
 */
export type DatePickClash = { reason: string; clash: DateClash[] };

/**
 * Which booked lines the seat gate would refuse on these days. Each line's schedules come from the gate's own resolver
 * (`poolIdsOfBooking`). Anything unread THROWS: an unread schedule must never pass for "no schedule".
 */
export async function linesRefusedOn(admin: SupabaseClient, eventId: string, booked: readonly EventVendorRow[], days: readonly string[]): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  const ids = booked.filter((v) => v.marketplace_vendor_id).map((v) => v.vendor_id);
  if (ids.length === 0 || days.length === 0) return out;
  const { data, error } = await admin.from('event_vendors').select('vendor_id, marketplace_vendor_id, service_id, category').eq('event_id', eventId).in('vendor_id', ids);
  if (error) throw new Error(`the bookings could not be read: ${error.message}`);
  const rows = (data ?? []) as { vendor_id: string; marketplace_vendor_id: string | null; service_id: string | null; category: string | null }[];
  const lines = await Promise.all(
    rows.map(async (row) => {
      const pools = await poolIdsOfBooking(admin, row);
      if (!pools) throw new Error(`the schedules of ${row.vendor_id} could not be read`);
      return { line: row.vendor_id, pools };
    }),
  );
  const { data: refused, error: refusedError } = await admin.rpc('booked_lines_refused_on', { p_event_id: eventId, p_lines: lines, p_days: [...days] });
  if (refusedError) throw new Error(`the days could not be asked: ${refusedError.message}`);
  for (const r of (refused ?? []) as { event_vendor_id: string; refused_on: string }[]) {
    const on = out.get(r.event_vendor_id) ?? new Set<string>();
    on.add(r.refused_on);
    out.set(r.event_vendor_id, on);
  }
  return out;
}

export async function datePickClash({
  supabase,
  admin,
  eventId,
  date,
  precision,
  live,
  failClosed = false,
}: {
  /** The couple's own session (RLS: their event_vendors). */
  supabase: SupabaseClient;
  /** Reads the suppliers' calendars (`vendor_calendar_blocks`). */
  admin: SupabaseClient;
  eventId: string;
  date: string;
  precision: EventDatePrecision;
  /** What is live now — picking it again is not a change, so it is not asked. */
  live: { date: string | null; precision: unknown };
  /**
   * The pick fails OPEN (an unread list is not a clash — Apply is the
   * backstop). Apply itself asks with `failClosed`: an unread supplier list or
   * calendar THROWS, so a date never goes live on a read that did not happen
   * (`lib/date-change.server.ts`).
   */
  failClosed?: boolean;
}): Promise<DatePickClash | null> {
  if (date === live.date && precision === (eventDatePrecisionOf(live.precision) ?? 'day')) return null;
  let booked: EventVendorRow[];
  try {
    booked = (await fetchEventVendors(supabase, eventId)).filter((v) =>
      (CONFIRMED_VENDOR_STATUSES as readonly string[]).includes(v.status),
    );
  } catch (e) {
    if (failClosed) throw e;
    logQueryError('datePickClash.vendors', e as Error, { eventId }, 'graceful_degrade');
    return null;
  }
  if (booked.length === 0) return null;
  let matrix;
  try {
    matrix = await buildScheduleMatrix(
      { admin, eventDate: date, precision, picks: schedulePicksFromVendors(booked) },
      { failClosed, refusedLines: (days) => linesRefusedOn(admin, eventId, booked, days) },
    );
  } catch (e) {
    if (failClosed) throw e;
    logQueryError('datePickClash.days', e as Error, { eventId }, 'graceful_degrade');
    return null;
  }
  const clashes = clashesForMatrix(matrix);
  if (clashes.length === 0) return null;
  return {
    reason: clashReason(
      clashes.map((c) => c.service),
      precision,
    ),
    clash: clashes.map((c) => ({
      vendorId: c.key,
      name: c.name,
      service: c.service,
      shop: booked.find((v) => v.vendor_id === c.key)?.marketplace_vendor_id ?? null,
      href: `${routes.dashboard.vendors.workspace(eventId, c.key)}?tab=chat`,
    })),
  };
}
