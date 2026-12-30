import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { budgetPaymentProofPolicy } from '@/lib/r2-client-ref';
import { displayUrlForPrivateStoredAsset } from '@/lib/uploads';
import { readStoredPayWays, waysOrNote, type PayWayView, type StoredPayWay } from '@/lib/self-added-pay-ways';

/**
 * The ways to pay a supplier the couple added — read under the CALLER'S client (the couple's own RLS is the
 * ownership check), each QR presigned for this viewer only when it is this event's own private object.
 *
 * 🔒 READ ONLY, and kept out of every file that writes money: the record sheet's loader and the Pay sheet's loader
 * both call this instead of naming the column (`the-payment-note-is-inert.test.ts`).
 *
 * `{ status: 'error' }` is a refused read — said as such by the caller, never drawn as "no ways added".
 */
export async function readPayWaysForRecord(
  client: SupabaseClient,
  eventId: string,
  manualVendorId: string | null,
): Promise<{ status: 'ok'; ways: PayWayView[] } | { status: 'error' }> {
  if (!manualVendorId) return { status: 'ok', ways: [] };
  const { data, error } = await client
    .from('event_manual_vendors')
    .select('pay_ways, payment_method_note')
    .eq('manual_vendor_id', manualVendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (error) return { status: 'error' };
  const row = (data ?? null) as { pay_ways?: unknown; payment_method_note?: string | null } | null;
  const stored = waysOrNote(readStoredPayWays(row?.pay_ways), row?.payment_method_note);
  const policy = budgetPaymentProofPolicy(eventId);
  const ways = await Promise.all(
    stored.map(async (w) => ({ ...w, qrUrl: w.qr ? await displayUrlForPrivateStoredAsset(w.qr, policy).catch(() => null) : null })),
  );
  return { status: 'ok', ways };
}


/**
 * The add sheet's ways, onto the contact card the couple owns — under the CALLER'S client (their RLS is the ownership
 * check). `false` = refused or no row written (said by the caller as a warning against a supplier that exists).
 */
export async function writePayWaysToContactCard(
  client: SupabaseClient,
  eventId: string,
  manualVendorId: string,
  ways: StoredPayWay[],
): Promise<boolean> {
  const { data, error } = await client
    .from('event_manual_vendors')
    .update({ pay_ways: ways, updated_at: new Date().toISOString() })
    .eq('manual_vendor_id', manualVendorId)
    .eq('event_id', eventId)
    .select('manual_vendor_id');
  return !error && !!data && data.length > 0;
}

/** Is a way to pay kept on this contact card already? `null` = not readable, or no such card. */
export async function contactCardHasPayWays(supabase: SupabaseClient, eventId: string, manualVendorId: string): Promise<boolean | null> {
  const { data, error } = await supabase
    .from('event_manual_vendors')
    .select('pay_ways')
    .eq('event_id', eventId)
    .eq('manual_vendor_id', manualVendorId)
    .maybeSingle();
  if (error) {
    console.error('[contactCardHasPayWays] the contact card could not be read', manualVendorId, error.message);
    return null;
  }
  if (!data) return null;
  return Array.isArray(data.pay_ways) && data.pay_ways.length > 0;
}
