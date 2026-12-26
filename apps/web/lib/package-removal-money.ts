import type { SupabaseClient } from '@supabase/supabase-js';
import { splitVendorLines, sumAmountPhp, type ChangeLineRow } from '@/lib/agreed-total-and-its-changes';
import { floorRefusalForHosts } from '@/lib/chat-cards';

/**
 * A LINE TAKEN OUT OF A BOOKED PACKAGE IS A CHANGE — recorded beside the agreed total, never over it (owner 2026-09-09,
 * "Both, shown separately"), by the same function a new deal in the chat uses. The booking fee and the unpaid payments
 * follow the change line in the database.
 *
 * Once a payment is confirmed, the paid quotation is the minimum (owner 2026-11-08): the removal is refused with the
 * words the chat's quote uses. A package booked without a quote has none to read, so the agreed total as it stands is
 * the minimum. The database holds its own floor on every change line, whoever writes it.
 *
 * `admin` is the server's access. The caller has already read the booking with the couple's own session.
 */
export type RemovalMoney =
  | { ok: true; vendorProfileId: string | null; /** Puts the agreed total back when a later step fails. */ undo: () => Promise<void> }
  | { ok: false; error: string };

const NOT_RECORDED = 'We couldn’t change the agreed total, so nothing was removed. Try again.';
const NO_AGREED_TOTAL = 'This booking has no agreed total on record, so we can’t work out the new one. Ask support to check this booking.';
const LABEL_MAX = 64;

export async function recordRemovalAsChange(
  session: SupabaseClient,
  admin: SupabaseClient,
  args: { eventId: string; bookingId: string; lockedBeforeCentavos: number; lockedAfterCentavos: number; itemName: string },
): Promise<RemovalMoney> {
  const { eventId, bookingId, lockedBeforeCentavos, lockedAfterCentavos, itemName } = args;
  const takenOffCentavos = lockedBeforeCentavos - lockedAfterCentavos;
  const refuse = (from: string, error: unknown): RemovalMoney => {
    console.error(`[supabase-error] lib/package-removal-money.ts · ${from}`, bookingId, error);
    return { ok: false, error: NOT_RECORDED };
  };

  // The one row that carries the package's money.
  const { data: anchor, error: anchorErr } = await admin
    .from('event_vendors')
    .select('vendor_id, total_cost_php, marketplace_vendor_id')
    .eq('event_id', eventId)
    .eq('event_vendor_package_id', bookingId)
    .eq('package_role', 'anchor')
    .is('archived_at', null)
    .maybeSingle();
  if (anchorErr || !anchor) return refuse('from:event_vendors.select', anchorErr ?? 'no supplier row');
  const row = anchor as { vendor_id: string; total_cost_php: number | string | null; marketplace_vendor_id: string | null };
  const vendorProfileId = row.marketplace_vendor_id;
  // An extra that was in the price takes nothing off, so there is no change to record.
  if (takenOffCentavos <= 0) return { ok: true, vendorProfileId, undo: async () => {} };

  // `record_agreed_price_change` writes the first price of a booking that has none; a removal must never do that.
  const headline = Math.round(Number(row.total_cost_php ?? 0) * 100);
  if (!(headline > 0)) {
    console.error('[removeItemFromPackage] the booking has no agreed total to change', bookingId);
    return { ok: false, error: NO_AGREED_TOTAL };
  }

  const [lines, paid] = await Promise.all([
    admin.from('event_vendor_line_items').select('amount_php, is_change_delta').eq('vendor_id', row.vendor_id),
    admin
      .from('event_vendor_payments')
      .select('payment_id')
      .eq('vendor_id', row.vendor_id)
      .not('vendor_confirmed_at', 'is', null)
      .is('payment_refused_at', null)
      .limit(1),
  ]);
  if (lines.error || !lines.data) return refuse('from:event_vendor_line_items.select', lines.error);
  if (paid.error || !paid.data) return refuse('from:event_vendor_payments.select', paid.error);
  const agreed = headline + Math.round(sumAmountPhp(splitVendorLines(lines.data as ChangeLineRow[]).changes) * 100);
  const next = agreed - takenOffCentavos;

  if (paid.data.length > 0) {
    const { data: quoted, error: floorErr } = vendorProfileId
      ? await session.rpc('paid_quote_floor_centavos', { p_event_id: eventId, p_vendor_profile_id: vendorProfileId })
      : { data: null, error: null };
    if (floorErr) return refuse('rpc:paid_quote_floor_centavos', floorErr);
    const words = floorRefusalForHosts(next, quoted == null ? agreed : Number(quoted));
    if (words) return { ok: false, error: words };
  }

  const record = (totalCentavos: number) =>
    admin.rpc('record_agreed_price_change', { p_event_id: eventId, p_event_vendor_id: row.vendor_id, p_new_total_php: totalCentavos / 100 });
  const { data: changed, error: changeErr } = await record(next);
  if (changeErr) {
    if (/CHANGE_BELOW_PAID_FLOOR/.test(changeErr.message ?? '')) {
      return { ok: false, error: floorRefusalForHosts(next, headline) ?? NOT_RECORDED };
    }
    return refuse('rpc:record_agreed_price_change', changeErr);
  }
  const answer = (changed ?? {}) as { status?: string; line_item_id?: string };
  if (answer.status !== 'changed' && answer.status !== 'unchanged') return refuse('rpc:record_agreed_price_change', answer);

  const lineId = answer.line_item_id;
  // The function names every change "New deal agreed in chat"; this one is a line taken out.
  const name = async (line: string, label: string) => {
    const { error: labelErr } = await admin.from('event_vendor_line_items').update({ label: label.slice(0, LABEL_MAX) }).eq('line_item_id', line);
    if (labelErr) console.error('[supabase-error] lib/package-removal-money.ts · from:event_vendor_line_items.update', bookingId, labelErr);
  };
  if (lineId) await name(lineId, `Taken out: ${itemName}`);

  return {
    ok: true,
    vendorProfileId,
    undo: async () => {
      if (!lineId) return;
      const { error: undoErr } = await admin.from('event_vendor_line_items').delete().eq('line_item_id', lineId);
      if (undoErr) {
        console.error('[supabase-error] lib/package-removal-money.ts · undo', bookingId, undoErr);
        return;
      }
      // Another press may have written the booking in between, and counted on this line: the agreed total then follows
      // the booking as it stands now. When nothing else was written this records nothing.
      const { data: now, error: nowErr } = await admin.from('event_vendor_packages').select('total_locked_centavos').eq('booking_id', bookingId).maybeSingle();
      const standing = (now as { total_locked_centavos?: number | string | null } | null)?.total_locked_centavos;
      const { data: again, error: againErr } =
        nowErr || standing == null ? { data: null, error: nowErr ?? 'no booking' } : await record(agreed + Number(standing) - lockedBeforeCentavos);
      if (againErr) console.error('[supabase-error] lib/package-removal-money.ts · undo total', bookingId, againErr);
      // The change that stays is the other press's: the same line when the booking lost this line's amount.
      const kept = (again as { line_item_id?: string } | null)?.line_item_id;
      if (kept) await name(kept, Number(standing) === lockedAfterCentavos ? `Taken out: ${itemName}` : 'Taken out of the package');
      // The unpaid payments were split again for the change; a deleted line does not split them back.
      const { error: planErr } = await admin.rpc('plan_replot_for_booking', { p_event_vendor_id: row.vendor_id, p_source: 'change' });
      if (planErr) console.error('[supabase-error] lib/package-removal-money.ts · undo plan', bookingId, planErr);
    },
  };
}
