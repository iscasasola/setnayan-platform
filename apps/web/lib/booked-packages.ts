import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * The packages booked now, by supplier row: `event_vendors.vendor_id` → the booking its page opens.
 *
 * A package that was let go stays on its rows' record, so the link alone does not say a package is booked.
 * A refused read is logged and answers "none": the rows then draw no link, and the press itself still asks.
 */
export async function readBookedPackages(supabase: SupabaseClient, eventId: string): Promise<Map<string, string>> {
  const [packages, rows] = await Promise.all([
    supabase.from('event_vendor_packages').select('booking_id').eq('event_id', eventId).eq('status', 'locked'),
    supabase.from('event_vendors').select('vendor_id, event_vendor_package_id').eq('event_id', eventId).not('event_vendor_package_id', 'is', null),
  ]);
  const refused = packages.error ?? rows.error;
  if (refused) {
    logQueryError('readBookedPackages', refused, { event_id: eventId }, 'graceful_degrade');
    return new Map();
  }
  const booked = new Set((packages.data ?? []).map((b) => b.booking_id as string));
  return new Map(
    (rows.data ?? [])
      .filter((r) => booked.has(r.event_vendor_package_id as string))
      .map((r) => [r.vendor_id as string, r.event_vendor_package_id as string]),
  );
}

/**
 * A line of a booked package is not taken off by itself: the package is released, or the line is taken out on its page.
 * The words to answer with, or `null` when nothing holds this row. The database refuses the same
 * (`guard_package_line_leaves_in_one_step`).
 *
 * `admin` reads where the package stands. `session` is the person pressing: the package's page is the hosts' own, so
 * only somebody who can read the package is sent there. A read that fails refuses.
 */
export async function whyPackageLineStays(session: SupabaseClient, admin: SupabaseClient, eventId: string, vendorId: string): Promise<string | null> {
  const { data: row, error } = await session.from('event_vendors').select('event_vendor_package_id').eq('event_id', eventId).eq('vendor_id', vendorId).maybeSingle();
  const bookingId = (row as { event_vendor_package_id: string | null } | null)?.event_vendor_package_id ?? null;
  if (!error && !bookingId) return null;
  const read = (client: SupabaseClient) => client.from('event_vendor_packages').select('status').eq('booking_id', bookingId).maybeSingle();
  const [stands, theirs] = error ? [{ data: null, error }, null] : await Promise.all([read(admin), read(session)]);
  if (stands.error) {
    logQueryError('whyPackageLineStays', stands.error, { event_id: eventId, vendor_id: vendorId }, 'graceful_degrade');
    return PACKAGE_LINE_WORDS.unread;
  }
  if ((stands.data as { status: string } | null)?.status !== 'locked') return null;
  return theirs?.data ? PACKAGE_LINE_WORDS.host : PACKAGE_LINE_WORDS.helper;
}

export const PACKAGE_LINE_WORDS = {
  host: 'This supplier is booked as part of a package. Open “See the package” to release the package or take a line out.',
  helper: 'This supplier is booked as part of a package, so only a host can take them off.',
  unread: 'We could not check whether this supplier is part of a package, so nothing was removed. Please try again.',
} as const;
