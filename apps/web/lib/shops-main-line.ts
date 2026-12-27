import type { SupabaseClient } from '@supabase/supabase-js';
import { MAIN_LINE_FACTS, mainLineOf } from './package-part';

type Facts = { status: string | null; package_role: string | null; archived_at: string | null; created_at: string | null };
type ReadError = { message: string; code?: string };

/**
 * One shop's row on one event, for whoever needs "the shop's booking here".
 *
 * A package is several rows of the same shop on the same event, so asking the table for a single row fails there. This
 * reads the shop's rows and takes the main line (`mainLineOf`). `row: null` with no error = the shop is not on the event;
 * with an error, nothing is known. The client is the caller's: it reads what that person may read.
 */
export async function readShopsMainLine<T extends object>(
  db: SupabaseClient,
  at: { eventId: string; vendorProfileId: string },
  columns: string,
  { onlyLive = false }: { onlyLive?: boolean } = {},
): Promise<{ row: (T & Facts) | null; error: ReadError | null }> {
  let rows = db
    .from('event_vendors')
    .select(`${columns}, ${MAIN_LINE_FACTS}`)
    .eq('event_id', at.eventId)
    .eq('marketplace_vendor_id', at.vendorProfileId);
  if (onlyLive) rows = rows.is('archived_at', null);
  // The main line stands before the lines it covers, so a long package never pushes it out of the read.
  const { data, error } = await rows.order('package_role', { ascending: true, nullsFirst: true }).limit(50);
  return error ? { row: null, error } : { row: mainLineOf((data ?? []) as unknown as (T & Facts)[]), error: null };
}
