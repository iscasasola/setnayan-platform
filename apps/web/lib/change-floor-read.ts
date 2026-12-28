import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChangeFloor } from './change-floor';
import { logQueryError } from './supabase/error-detect';

/** Null = nothing to say: withheld from this reader, or it could not be read (logged). The database still decides. */
export async function readChangeFloor(supabase: SupabaseClient, eventVendorId: string): Promise<ChangeFloor | null> {
  const { data, error } = await supabase.rpc('lowest_total_after_a_change', { p_event_vendor_id: eventVendorId });
  if (error) {
    logQueryError('readChangeFloor', error, { eventVendorId }, 'graceful_degrade');
    return null;
  }
  const d = data as { agreed_centavos?: unknown; lowest_centavos?: unknown; is_paid?: unknown } | null;
  const agreedCentavos = Number(d?.agreed_centavos ?? NaN);
  const lowestCentavos = Number(d?.lowest_centavos ?? NaN);
  if (!Number.isFinite(agreedCentavos) || !Number.isFinite(lowestCentavos)) return null;
  return { agreedCentavos, lowestCentavos, isPaid: d?.is_paid === true };
}
