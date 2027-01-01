import { displayServiceLabel } from '@/lib/vendors';

/**
 * 🏪 SUPPLIERS ON THIS EVENT — the brief's `vendor_roster` (`get_vendor_event_brief`), worded for Details (v113
 * `sups`; B1 step 6.6). The RPC strips the key before the shop is booked, so ABSENT is "not shown to you yet", never
 * "no suppliers": `undefined` → the section is not drawn at all. Malformed entries are dropped, never guessed at (the
 * same reading `supplier-desk.server.ts` gives the key).
 */
export type SupplierRow = { key: string; name: string; service: string | null };

export function supplierRows(roster: unknown): SupplierRow[] | undefined {
  if (!Array.isArray(roster)) return undefined;
  return roster
    .filter((r): r is { vendor_name: string | null; category: string } => Boolean(r) && typeof r === 'object' && (typeof (r as { vendor_name?: unknown }).vendor_name === 'string' || (r as { vendor_name?: unknown }).vendor_name === null) && typeof (r as { category?: unknown }).category === 'string')
    .map((r, i) => ({
      key: `${r.category}:${r.vendor_name ?? ''}:${i}`,
      // No name = the event's place, while its exact place is not shown yet (`redactBriefForStage`): the row says the service.
      name: r.vendor_name ?? displayServiceLabel(r.category),
      service: r.vendor_name === null ? null : displayServiceLabel(r.category),
    }));
}
