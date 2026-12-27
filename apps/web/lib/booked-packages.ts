import type { SupabaseClient } from '@supabase/supabase-js';
import { lockAskPhase } from '@/lib/answers-desk';
import { readAgreedPackage } from '@/lib/package-agreed-copy';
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

/** A package the couple asked for and the shop has not answered yet. */
export type AskedPackage = { bookingId: string; name: string; totalPhp: number | null; shopId: string | null };

/**
 * Supplier row → the package it was asked for with. Every row of the package is in it, the main one and its other lines:
 * one ask, one answer. `by` = an event (the couple's list) or some main rows (the shop's own asks).
 *
 * `admin`: the caller has already shown that the event, or the rows, are this person's. A refused read is logged and
 * answers "none": the rows then read as they do without a package.
 */
export async function readAskedPackages(admin: SupabaseClient, by: { eventId: string } | { vendorIds: readonly string[] }): Promise<Map<string, AskedPackage>> {
  const none = new Map<string, AskedPackage>();
  if ('vendorIds' in by && by.vendorIds.length === 0) return none;
  const read = admin
    .from('event_vendors')
    .select('vendor_id, marketplace_vendor_id, package_role, lock_request_state, lock_request_expires_at, event_vendor_package_id')
    .not('event_vendor_package_id', 'is', null);
  const rows = await ('eventId' in by ? read.eq('event_id', by.eventId) : read.in('vendor_id', [...by.vendorIds]));
  if (rows.error) {
    logQueryError('readAskedPackages.rows', rows.error, {}, 'graceful_degrade');
    return none;
  }
  const lines = (rows.data ?? []) as {
    vendor_id: string;
    marketplace_vendor_id: string | null;
    package_role: string | null;
    lock_request_state: string | null;
    lock_request_expires_at: string | null;
    event_vendor_package_id: string;
  }[];
  const now = Date.now();
  const asked = lines.filter(
    (r) => r.package_role === 'anchor' && r.lock_request_state === 'pending' && lockAskPhase(r.lock_request_expires_at, now) === 'answerable',
  );
  if (asked.length === 0) return none;
  const packages = await admin
    .from('event_vendor_packages')
    .select('booking_id, package_id, customizations_json, total_locked_centavos, live:vendor_packages(package_name)')
    .in('booking_id', asked.map((r) => r.event_vendor_package_id))
    .eq('status', 'considering');
  if (packages.error) {
    logQueryError('readAskedPackages.packages', packages.error, {}, 'graceful_degrade');
    return none;
  }
  const rowsOfPackages = (packages.data ?? []) as unknown as {
    booking_id: string;
    package_id: string;
    customizations_json: unknown;
    total_locked_centavos: number | null;
    live: { package_name: string } | null;
  }[];
  const byId = new Map(
    rowsOfPackages.flatMap((b) => {
      const name = readAgreedPackage(b)?.package.package_name ?? b.live?.package_name;
      if (!name) return [];
      const totalPhp = b.total_locked_centavos == null ? null : Number(b.total_locked_centavos) / 100;
      const shopId = asked.find((r) => r.event_vendor_package_id === b.booking_id)?.marketplace_vendor_id ?? null;
      return [[b.booking_id, { bookingId: b.booking_id, name, totalPhp, shopId }] as const];
    }),
  );
  return new Map(
    lines.flatMap((r) => {
      const p = byId.get(r.event_vendor_package_id);
      return p ? [[r.vendor_id, p] as const] : [];
    }),
  );
}

/** Asking for a quote on a supplier that is in a package the couple asked for: said, never sent. */
export function partOfAnAskWords(packageName: string): string {
  return `You already asked to book ${packageName}, and this is part of it. Wait for their answer first.`;
}
