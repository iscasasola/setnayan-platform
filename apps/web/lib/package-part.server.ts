import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readAgreedPackage } from '@/lib/package-agreed-copy';
import { packagePriceOf, partOfPackageWords, type PackagePart, type PackagePrice } from '@/lib/package-part';
import { logQueryError } from '@/lib/supabase/error-detect';

const NONE: ReadonlyMap<string, PackagePart> = new Map();

/**
 * Supplier row → the booked package it is a line of. The main line is never in it.
 *
 * `admin`: the caller has already shown that the event, or the rows, are this person's; a coordinator who may see the
 * suppliers can't read the package's own row. null = a read was refused, which is never "not in a package".
 */
export async function readPackageParts(
  admin: SupabaseClient,
  by: { eventId: string } | { vendorIds: readonly string[] },
): Promise<ReadonlyMap<string, PackagePart> | null> {
  if ('vendorIds' in by && by.vendorIds.length === 0) return NONE;
  const refused = (what: string, error: { message: string; code?: string }) => {
    logQueryError(`readPackageParts.${what}`, error, 'eventId' in by ? { event_id: by.eventId } : {}, 'graceful_degrade');
    return null;
  };
  const covered = admin
    .from('event_vendors')
    .select('vendor_id, event_vendor_package_id')
    .eq('package_role', 'covered')
    .not('event_vendor_package_id', 'is', null);
  const lines = await ('eventId' in by ? covered.eq('event_id', by.eventId) : covered.in('vendor_id', [...by.vendorIds]));
  if (lines.error) return refused('lines', lines.error);
  const rows = (lines.data ?? []) as { vendor_id: string; event_vendor_package_id: string }[];
  if (rows.length === 0) return NONE;
  const ids = [...new Set(rows.map((r) => r.event_vendor_package_id))];
  const [packages, mains] = await Promise.all([
    admin
      .from('event_vendor_packages')
      .select('booking_id, package_id, customizations_json, live:vendor_packages(package_name)')
      .in('booking_id', ids)
      .eq('status', 'locked'),
    admin
      .from('event_vendors')
      .select('vendor_id, vendor_name, event_vendor_package_id')
      .in('event_vendor_package_id', ids)
      .eq('package_role', 'anchor')
      .is('archived_at', null),
  ]);
  if (packages.error) return refused('packages', packages.error);
  if (mains.error) return refused('mains', mains.error);
  const mainOf = new Map(
    ((mains.data ?? []) as { vendor_id: string; vendor_name: string | null; event_vendor_package_id: string }[]).map((m) => [
      m.event_vendor_package_id,
      { vendorId: m.vendor_id, name: m.vendor_name },
    ]),
  );
  const partOf = new Map(
    ((packages.data ?? []) as unknown as { booking_id: string; package_id: string; customizations_json: unknown; live: { package_name: string } | null }[]).map((b) => [
      b.booking_id,
      {
        packageName: readAgreedPackage(b)?.package.package_name ?? b.live?.package_name ?? null,
        main: mainOf.get(b.booking_id) ?? null,
      },
    ]),
  );
  return new Map(
    rows.flatMap((r) => {
      const part = partOf.get(r.event_vendor_package_id);
      return part ? [[r.vendor_id, part] as const] : [];
    }),
  );
}

/** Which package settles this row's price: its own (`booked` / `asked`), the one it is a line of, or none. null = a read was refused. */
export async function readPackagePrice(admin: SupabaseClient, eventVendorId: string): Promise<PackagePrice | 'covered' | 'none' | null> {
  const { data, error } = await admin
    .from('event_vendors')
    .select('package_role, marketplace_vendor_id, lock_request_state, event_vendor_package_id')
    .eq('vendor_id', eventVendorId)
    .maybeSingle();
  if (error) {
    logQueryError('readPackagePrice.row', error, {}, 'graceful_degrade');
    return null;
  }
  const row = data as { package_role: string | null; marketplace_vendor_id: string | null; lock_request_state: string | null; event_vendor_package_id: string | null } | null;
  if (!row?.event_vendor_package_id || !row.package_role) return 'none';
  if (row.package_role === 'covered') {
    const parts = await readPackageParts(admin, { vendorIds: [eventVendorId] });
    return parts === null ? null : parts.has(eventVendorId) ? 'covered' : 'none';
  }
  const pkg = await admin.from('event_vendor_packages').select('status').eq('booking_id', row.event_vendor_package_id).maybeSingle();
  if (pkg.error) {
    logQueryError('readPackagePrice.package', pkg.error, {}, 'graceful_degrade');
    return null;
  }
  return (
    packagePriceOf({
      packageRole: row.package_role,
      fromShop: row.marketplace_vendor_id !== null,
      packageStatus: (pkg.data as { status: string | null } | null)?.status ?? null,
      lockRequestState: row.lock_request_state,
    }) ?? 'none'
  );
}

/**
 * Saving a payment on a line of a booked package: the sentence to refuse with, or null to go on. Money that is already
 * logged there stays, and is confirmed, refused or deleted as before. A refused read saves nothing.
 */
export async function packageLinePaymentRefusal(admin: SupabaseClient, eventVendorId: string): Promise<string | null> {
  const parts = await readPackageParts(admin, { vendorIds: [eventVendorId] });
  if (parts === null) return 'We couldn’t check whether this supplier is part of a package, so nothing was recorded. Please try again.';
  const part = parts.get(eventVendorId);
  return part ? partOfPackageWords(part) : null;
}
