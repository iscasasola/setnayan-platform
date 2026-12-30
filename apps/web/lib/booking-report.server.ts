import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * A REPORT ABOUT ONE BOOKING (`vendor_disputes`, migration 20271417500462): filed, found and closed in one place, for the
 * hosts' own press and for the team's. Keyed on the booking, so two bookings of one shop never answer for each other.
 * Every caller has already proven who is asking; these run on the service role.
 */
export type BookingOfReport = { eventId: string; eventVendorId: string; vendorProfileId: string };
export type BookingReport = { dispute_id: string; status: string; category: string; description: string; created_at: string };
const COLUMNS = 'dispute_id, status, category, description, created_at';

/**
 * The report this booking stands on: an open one, else its newest. A report from before bookings were named is found by its
 * order's event (`own: false`): it counts as the team having it, and is never closed from here.
 */
export async function bookingReport(admin: SupabaseClient, b: BookingOfReport): Promise<{ ok: boolean; report: BookingReport | null; own: boolean }> {
  const { data, error } = await admin
    .from('vendor_disputes')
    .select(COLUMNS)
    .eq('event_vendor_id', b.eventVendorId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) {
    logQueryError('bookingReport', error, { event_vendor_id: b.eventVendorId }, 'graceful_degrade');
    return { ok: false, report: null, own: false };
  }
  const own = (data ?? []) as BookingReport[];
  const standing = own.find((r) => r.status === 'open');
  if (standing) return { ok: true, report: standing, own: true };
  const old = await admin
    .from('vendor_disputes')
    .select(`${COLUMNS}, order:orders!vendor_disputes_order_id_fkey!inner(event_id)`)
    .eq('vendor_profile_id', b.vendorProfileId)
    .eq('order.event_id', b.eventId)
    .is('event_vendor_id', null)
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .limit(1);
  if (old.error) {
    logQueryError('bookingReport.older', old.error, { event_id: b.eventId }, 'graceful_degrade');
    return { ok: false, report: null, own: false };
  }
  const older = (old.data ?? [])[0] as unknown as BookingReport | undefined;
  return older ? { ok: true, report: older, own: false } : { ok: true, report: own[0] ?? null, own: own.length > 0 };
}

/** `already`: an open report stands for this booking. `failed`: nothing was filed, and nobody may say it was. */
export async function fileBookingReport(
  admin: SupabaseClient,
  b: BookingOfReport,
  r: { openedByUserId: string | null; category: 'no_show' | 'quality_issue'; description: string },
): Promise<'filed' | 'already' | 'failed'> {
  const standing = await bookingReport(admin, b);
  if (!standing.ok) return 'failed';
  if (standing.report?.status === 'open') return 'already';

  // The newest Setnayan order between the two, when there is one, as before. Not needed: the booking names the report.
  const { data: order, error: orderError } = await admin
    .from('orders')
    .select('order_id')
    .eq('event_id', b.eventId)
    .eq('vendor_profile_id', b.vendorProfileId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (orderError) logQueryError('fileBookingReport.order', orderError, { event_id: b.eventId }, 'graceful_degrade');

  const { error } = await admin.from('vendor_disputes').insert({
    vendor_profile_id: b.vendorProfileId,
    order_id: (order as { order_id: string } | null)?.order_id ?? null,
    event_id: b.eventId,
    event_vendor_id: b.eventVendorId,
    opened_by_user_id: r.openedByUserId,
    category: r.category,
    description: r.description,
    counts_toward_demotion: true,
  });
  if (!error) return 'filed';
  // Two people pressed at once: one open report per booking, and the other one's is there.
  if (error.code === '23505') return 'already';
  logQueryError('fileBookingReport', error, { event_id: b.eventId, event_vendor_id: b.eventVendorId }, 'graceful_degrade');
  return 'failed';
}

/** The hosts say it is sorted: the still-open report of THIS booking closes, and nothing the team decided is touched. */
export async function closeBookingReport(admin: SupabaseClient, eventVendorId: string): Promise<boolean> {
  const now = new Date().toISOString();
  const { data, error } = await admin
    .from('vendor_disputes')
    .update({ status: 'withdrawn', resolved_at: now, updated_at: now, counts_toward_demotion: false, resolution_notes: 'The hosts said it’s sorted.' })
    .eq('event_vendor_id', eventVendorId)
    .eq('status', 'open')
    .select('dispute_id');
  if (error) logQueryError('closeBookingReport', error, { event_vendor_id: eventVendorId }, 'graceful_degrade');
  return (data ?? []).length > 0;
}

export type OpenReportRow = { dispute_id: string; vendor_profile_id: string; event_vendor_id: string | null; event_id: string | null };

/**
 * For the team's two pages: which of these still-open reports are about a booking that is settled, and by whom. `hosts`: they
 * said they got everything after reporting it. `team`: it was marked complete on Completions. A report from before bookings
 * were named is answered only when its shop has ONE booking on that event. Unread = nothing is said.
 */
export async function settledBookingsOf(admin: SupabaseClient, reports: readonly OpenReportRow[]): Promise<Map<string, 'hosts' | 'team'>> {
  const out = new Map<string, 'hosts' | 'team'>();
  const eventIds = [...new Set(reports.map((r) => r.event_id).filter((v): v is string => Boolean(v)))];
  if (eventIds.length === 0) return out;
  const { data, error } = await admin
    .from('event_vendors')
    .select('vendor_id, event_id, marketplace_vendor_id, completion_status, completion_disputed_at, completion_resolved_at')
    .in('event_id', eventIds)
    .in('marketplace_vendor_id', [...new Set(reports.map((r) => r.vendor_profile_id))])
    .is('archived_at', null)
    .limit(1000);
  if (error || (data ?? []).length >= 1000) {
    if (error) logQueryError('settledBookingsOf', error, {}, 'graceful_degrade');
    return out;
  }
  type Booking = { vendor_id: string; event_id: string; marketplace_vendor_id: string; completion_status: string; completion_disputed_at: string | null; completion_resolved_at: string | null };
  for (const r of reports) {
    const theirs = ((data ?? []) as Booking[]).filter((b) =>
      r.event_vendor_id ? b.vendor_id === r.event_vendor_id : b.event_id === r.event_id && b.marketplace_vendor_id === r.vendor_profile_id,
    );
    const b = theirs.length === 1 ? theirs[0]! : null;
    if (b?.completion_status !== 'confirmed' || !b.completion_disputed_at) continue;
    out.set(r.dispute_id, b.completion_resolved_at ? 'team' : 'hosts');
  }
  return out;
}
