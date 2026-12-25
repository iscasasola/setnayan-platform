import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import type { SupplierSeat, SupplierSeatKind } from '@/lib/supplier-seat';

/**
 * Whose seats on this event are a supplier's (`supplier_seats`, service role). A database without the function yet says
 * nobody. `null` = the read failed: a reader of words falls back to what the page said before, and the hosts' list of
 * people says it could not load, since a supplier's seat drawn as a coordinator's would carry the wrong switch.
 */
export async function readSupplierSeats(admin: SupabaseClient, eventId: string): Promise<Map<string, SupplierSeat> | null> {
  const { data, error } = await admin.rpc('supplier_seats', { p_event_id: eventId });
  if (error && error.code !== 'PGRST202') {
    logQueryError('readSupplierSeats', error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const rows = (error ? [] : (data ?? [])) as Array<{
    user_id: string;
    vendor_profile_id: string;
    shop_name: string | null;
    coordination: boolean;
  }>;
  return new Map(
    rows.map((r) => [
      r.user_id,
      { kind: r.coordination ? 'coordination' : 'supplier', vendorProfileId: r.vendor_profile_id, shopName: r.shop_name?.trim() || null },
    ]),
  );
}

/**
 * One person's seat, and nothing else about it: which kind of supplier's seat it is, or null. Read only. Ask it for the
 * reader's own seat, or after the caller is known to be a host of this event.
 */
export async function readSupplierSeatKind(eventId: string, userId: string): Promise<SupplierSeatKind | null> {
  return (await readSupplierSeats(createAdminClient(), eventId))?.get(userId)?.kind ?? null;
}
