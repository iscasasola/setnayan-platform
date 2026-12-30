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
 * The report this booking stands on: the open one, else the newest. A report from before bookings were named is found by its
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
  if (own.length > 0) return { ok: true, report: own.find((r) => r.status === 'open') ?? own[0]!, own: true };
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
  return { ok: true, report: ((old.data ?? [])[0] as unknown as BookingReport | undefined) ?? null, own: false };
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
export async function closeBookingReport(admin: SupabaseClient, eventVendorId: string): Promise<{ ok: boolean; closed: boolean }> {
  const now = new Date().toISOString();
  const { data, error } = await admin
    .from('vendor_disputes')
    .update({ status: 'withdrawn', resolved_at: now, updated_at: now, counts_toward_demotion: false, resolution_notes: 'The hosts said it’s sorted.' })
    .eq('event_vendor_id', eventVendorId)
    .eq('status', 'open')
    .select('dispute_id');
  if (error) logQueryError('closeBookingReport', error, { event_vendor_id: eventVendorId }, 'graceful_degrade');
  return { ok: !error, closed: (data ?? []).length > 0 };
}
