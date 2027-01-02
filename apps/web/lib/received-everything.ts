import { reviewState } from './completion-handshake';

/**
 * ✓ "DID YOU GET EVERYTHING?" ON THE HOSTS' TODAY. A supplier marked the service complete; the hosts answer on that
 * booking's page. Until they do (or the seven days of `completion-handshake.ts` are over) it stands on Today, on the
 * event day and after it.
 */
export type ReceiptRow = {
  vendor_id: string;
  vendor_name: string | null;
  status: string | null;
  archived_at: string | null;
  package_role: string | null;
  event_vendor_package_id: string | null;
  completion_status: string | null;
  service_marked_complete_at: string | null;
  customer_confirmed_received_at: string | null;
};
export type ReceiptAsk = { eventVendorId: string; shop: string };

export function receiptsThatWait(rows: readonly ReceiptRow[], now: number): ReceiptAsk[] {
  return rows
    .filter((r) => !r.archived_at && !(r.event_vendor_package_id && r.package_role !== 'anchor'))
    // The shop marked it, so the shop took part.
    .filter((r) => reviewState({ ...r, supplier_took_part: true }, null, now) === 'awaiting_confirm')
    .map((r) => ({ eventVendorId: r.vendor_id, shop: r.vendor_name?.trim() || 'your supplier' }));
}

/** The row's two lines, one wording for the list and for the page after the day. */
export const RECEIPT_LINE = 'Say yes, or tell us what is missing';
export const receiptTitle = (shop: string): string => `Did you get everything from ${shop}?`;
