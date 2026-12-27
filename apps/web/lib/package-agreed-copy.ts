/**
 * THE AGREED PACKAGE — a booking keeps the package as it was when it was booked.
 *
 * The total was always frozen on the booking; what the total buys was not. Name, description, base price and lines were
 * read from the shop's live package, which its shop may change or take offline.
 *
 * `lockPackage` writes the copy in the SAME insert as the booking, beside the price freeze
 * (`customizations_json.agreed_package`, sibling of `pricing_snapshot`), so there is never one without the other. Every
 * reader goes through `bookedPackage` or `bookedPackageItems`: the booking page, the supplier's page, Budget's lines, the
 * printed menu and the re-pricing after a removal cannot disagree about what was booked.
 *
 * A booking made before the copy reads the live package, as it always did. The lines it removed are known by id only. When
 * the shop has saved the package anew that id is gone and nothing on the booking names the line, so the line is shown, and
 * `liveMatchesBooking` stops a re-price that would be a guess.
 *
 * Pure module — no env, no clock, no I/O.
 */
import type { PackageGiftColumns } from './package-gift';
import { readPricingSnapshot, repriceAfterRemoval } from './package-pricing-snapshot';
import {
  VENDOR_PACKAGE_ITEM_SELECT,
  VENDOR_PACKAGE_SELECT,
  type PackageCustomizationsStored,
  type VendorPackageItemRow,
  type VendorPackageRow,
  type VendorPackageWithItems,
} from './vendor-packages';

export const AGREED_PACKAGE_VERSION = 1 as const;

/** What the lock reads, so the copy also holds the gift on the package and the card behind each line. */
export const AGREED_PACKAGE_SELECT = `${VENDOR_PACKAGE_SELECT}, includes_setnayan_gift, gift_pack_code`;
export const AGREED_PACKAGE_ITEM_SELECT = `${VENDOR_PACKAGE_ITEM_SELECT}, vendor_service_id`;

export type AgreedPackage = {
  version: typeof AGREED_PACKAGE_VERSION;
  package: VendorPackageRow & Partial<PackageGiftColumns>;
  items: VendorPackageItemRow[];
};

/** The two columns of a booking its package is read from. */
export type BookedPackageCols = { package_id: string; customizations_json: unknown };

/** The copy of what is being booked, or null when it does not hold together: then nothing is booked. */
export function buildAgreedPackage(pkg: VendorPackageWithItems & Partial<PackageGiftColumns>): AgreedPackage | null {
  const { items, ...row } = pkg;
  return readAgreedPackage({ package_id: pkg.package_id, customizations_json: { agreed_package: { version: AGREED_PACKAGE_VERSION, package: row, items } } });
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** A BIGINT may arrive as text. */
const centavos = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : isText(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
};

/**
 * The copy on a booking, or null when there is none, when it is of another package than the one booked, or when any part
 * of it is unreadable: half a copy would hide a line.
 */
export function readAgreedPackage(booking: BookedPackageCols): AgreedPackage | null {
  const raw = isObject(booking.customizations_json) ? booking.customizations_json.agreed_package : null;
  if (!isObject(raw) || raw.version !== AGREED_PACKAGE_VERSION || !isObject(raw.package) || !Array.isArray(raw.items)) return null;
  const p = raw.package;
  const total = centavos(p.total_price_centavos);
  const pool = centavos(p.consumable_budget_centavos);
  if (!isText(p.package_id) || p.package_id !== booking.package_id || !isText(p.vendor_profile_id) || !isText(p.package_name) || total === null || pool === null) return null;

  const items: VendorPackageItemRow[] = [];
  for (const i of raw.items as unknown[]) {
    if (!isObject(i) || !isText(i.item_id) || !isText(i.canonical_service) || typeof i.service_description !== 'string') return null;
    if (typeof i.is_default_included !== 'boolean' || typeof i.is_required !== 'boolean') return null;
    const worth = centavos(i.replacement_value_centavos);
    const options = i.options ?? [];
    if (worth === null || !Array.isArray(options)) return null;
    if (!options.every((o) => isObject(o) && isText(o.option_id) && typeof o.option_label === 'string')) return null;
    items.push({ ...(i as unknown as VendorPackageItemRow), replacement_value_centavos: worth, options });
  }
  return {
    version: AGREED_PACKAGE_VERSION,
    package: { ...(p as unknown as AgreedPackage['package']), total_price_centavos: total, consumable_budget_centavos: pool },
    items,
  };
}

/** What a booking holds: its copy, else the live package. Null when there is neither. */
export function bookedPackage(
  booking: BookedPackageCols,
  live: { row: VendorPackageRow | null | undefined; items: ReadonlyArray<VendorPackageItemRow> | null | undefined },
): VendorPackageWithItems | null {
  const copy = readAgreedPackage(booking);
  if (copy) return { ...copy.package, items: copy.items };
  return live.row ? { ...live.row, items: live.items ?? [] } : null;
}

/** The lines alone, for the readers that need no package row. */
export function bookedPackageItems(
  booking: BookedPackageCols,
  live: ReadonlyArray<VendorPackageItemRow> | null | undefined,
): ReadonlyArray<VendorPackageItemRow> {
  return readAgreedPackage(booking)?.items ?? live ?? [];
}

/**
 * May a booking WITHOUT a copy be re-priced from the live package? Only when that package still gives the total the
 * couple agreed to and still holds every line they removed. Otherwise the shop has changed it since, and any new total
 * would be a guess.
 */
export function liveMatchesBooking(live: VendorPackageWithItems, customizations: PackageCustomizationsStored, lockedTotalCentavos: number): boolean {
  const removed = customizations.removed_item_ids ?? [];
  if (removed.some((id) => !live.items.some((i) => i.item_id === id))) return false;
  const snapshot = readPricingSnapshot(customizations.pricing_snapshot);
  if (!snapshot) return false;
  const bought = customizations.credit_additions ?? [];
  const again = repriceAfterRemoval({
    pkg: live,
    snapshot,
    removedItemIds: removed,
    additions: bought.map((a) => ({ addition_id: a.service_id, quantity: a.quantity })),
    catalogue: bought.map((a) => ({ addition_id: a.service_id, unit_price_centavos: a.unit_price_centavos })),
    // The question is whether it comes out the same, so a higher total must be an answer, not a refusal.
    lockedTotalCentavos: Number.MAX_SAFE_INTEGER,
  });
  return again.ok && again.bookingTotalCentavos === lockedTotalCentavos;
}
