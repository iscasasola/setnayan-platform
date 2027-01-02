import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import type { ShopPageEditor } from '@/lib/shop-page-edit.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * A REQUEST TO CHANGE A LOCKED DETAIL KEEPS WHO ASKED (migration 20271417500474). The owner and a Shop Manager may ask;
 * the server files it for the shop the gate found, with the asker it found, and only the columns named here.
 */
export type CorrectionAsk = { fieldKey: string; currentValue: string | null; requestedValue: string | null; note: string | null };

/** The database doesn't have the column yet. Only this is filed the older way; every other refusal is a refusal. */
const noAskerColumn = (error: { code?: string } | null): boolean => error?.code === '42703' || error?.code === 'PGRST204';

export async function fileCorrectionRequest(
  session: SupabaseClient,
  by: ShopPageEditor,
  ask: CorrectionAsk,
  server: () => SupabaseClient = createAdminClient,
): Promise<boolean> {
  if (!by.manages) return false;
  const row = {
    vendor_profile_id: by.vendorProfileId,
    field_key: ask.fieldKey,
    current_value: ask.currentValue,
    requested_value: ask.requestedValue,
    note: ask.note,
  };
  let { error } = await server().from('vendor_correction_requests').insert({ ...row, requested_by: by.userId });
  // The owner's own session files it as before, and it can only be the owner's. A Shop Manager's would lose its name: not filed.
  if (noAskerColumn(error) && by.owned) ({ error } = await session.from('vendor_correction_requests').insert(row));
  if (error) logQueryError('fileCorrectionRequest', error, { vendor_profile_id: by.vendorProfileId });
  return !error;
}

/** Who asked, per request. A request without a name, or a read that failed, is simply absent. */
export async function readAskers(admin: SupabaseClient, ids: readonly number[]): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  if (ids.length === 0) return out;
  const { data, error } = await admin.from('vendor_correction_requests').select('id, requested_by').in('id', [...ids]);
  if (error) {
    if (!noAskerColumn(error)) logQueryError('readAskers', error, {}, 'graceful_degrade');
    return out;
  }
  for (const r of (data ?? []) as Array<{ id: number; requested_by: string | null }>) if (r.requested_by) out.set(r.id, r.requested_by);
  return out;
}
