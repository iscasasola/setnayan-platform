import type { SupabaseClient } from '@supabase/supabase-js';
import { eventDateCompletes, type CompletionFields } from '@/lib/completion-handshake';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * Did the supplier take part in this booking? — the read behind `CompletionFields.supplier_took_part`.
 *
 * Mirrors the "30 days after the event date" branch of `host_review_booking_is_complete` (migration 20271384371144):
 * for a booking WITH a shop the date counts only once the supplier said yes to the lock, brought the booking in,
 * sent a hand-over, or had a quote accepted. A booking with no shop has no supplier to wait for.
 *
 * ⚠ Keep in step with that function. lib/supplier-took-part.test.ts compares the source list with the SQL.
 */
export const SUPPLIER_BROUGHT_SOURCES: readonly string[] = ['vendor_invite', 'vendor_locked_qr', 'reuse_accept'];

type PartRow = {
  vendor_id: string;
  event_id: string;
  marketplace_vendor_id: string | null;
  linked_vendor_profile_id: string | null;
  lock_agreed_at: string | null;
  source: string | null;
};

type HandshakeRow = Omit<CompletionFields, 'supplier_took_part'> & { vendor_id: string };

/**
 * Attach the supplier's part to each booking. Only bookings whose event date could complete them are looked up, so an
 * event that is not 30 days past costs no query. `admin` is the service-role client: pass rows the caller may already see.
 *
 * A refused read sets `unread` and answers `supplier_took_part: true` — the review form stays offered and the database
 * still decides. A caller with no such gate behind it must fail closed on `unread`.
 */
export async function withSupplierPart<T extends HandshakeRow>(
  admin: SupabaseClient,
  rows: readonly T[],
  eventDateOf: (row: T) => string | null | undefined,
  now: number = Date.now(),
): Promise<{ rows: Array<T & { supplier_took_part: boolean }>; unread: boolean }> {
  const asked = rows.filter((r) => eventDateCompletes(eventDateOf(r), now)).map((r) => r.vendor_id);
  const part = asked.length ? await readTookPart(admin, asked) : new Set<string>();
  return {
    rows: rows.map((r) => ({ ...r, supplier_took_part: part ? part.has(r.vendor_id) : true })),
    unread: part === null,
  };
}

/** The bookings among `vendorIds` the supplier took part in, or null when a read was refused. */
async function readTookPart(admin: SupabaseClient, vendorIds: string[]): Promise<Set<string> | null> {
  const { data, error } = await admin
    .from('event_vendors')
    .select('vendor_id, event_id, marketplace_vendor_id, linked_vendor_profile_id, lock_agreed_at, source')
    .in('vendor_id', vendorIds);
  if (error) {
    logQueryError('supplierTookPart.bookings', error, { bookings: vendorIds.length }, 'graceful_degrade');
    return null;
  }

  const part = new Set<string>();
  const open: Array<{ vendor_id: string; event_id: string; shop: string }> = [];
  for (const r of (data ?? []) as PartRow[]) {
    const shop = r.linked_vendor_profile_id ?? r.marketplace_vendor_id;
    if (!shop || r.lock_agreed_at || (r.source && SUPPLIER_BROUGHT_SOURCES.includes(r.source))) part.add(r.vendor_id);
    else open.push({ vendor_id: r.vendor_id, event_id: r.event_id, shop });
  }
  if (!open.length) return part;

  const [handovers, quotes] = await Promise.all([
    admin.from('booking_handovers').select('event_vendor_id').in('event_vendor_id', open.map((r) => r.vendor_id)),
    admin
      .from('vendor_proposals')
      .select('event_id, vendor_profile_id')
      .eq('status', 'accepted')
      .in('event_id', [...new Set(open.map((r) => r.event_id))])
      .in('vendor_profile_id', [...new Set(open.map((r) => r.shop))]),
  ]);
  if (handovers.error || quotes.error) {
    logQueryError('supplierTookPart.part', handovers.error ?? quotes.error, { bookings: open.length }, 'graceful_degrade');
    return null;
  }
  const handed = new Set(((handovers.data ?? []) as Array<{ event_vendor_id: string }>).map((h) => h.event_vendor_id));
  const quoted = new Set(
    ((quotes.data ?? []) as Array<{ event_id: string; vendor_profile_id: string }>).map((q) => `${q.event_id}:${q.vendor_profile_id}`),
  );
  for (const r of open) if (handed.has(r.vendor_id) || quoted.has(`${r.event_id}:${r.shop}`)) part.add(r.vendor_id);
  return part;
}
