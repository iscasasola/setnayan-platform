/**
 * 📦 A line inside a booked package is paid on the package's main line: one booking, one first payment.
 *
 * Only while the package is booked. A line of a package that was let go is a supplier like any other again.
 */
import { BOOKED_EVENT_VENDOR_STATUSES } from './booked-status';

export type PackagePart = {
  /** The package's name as it was agreed; null when there is none to read. */
  packageName: string | null;
  /** The package's main line, and the supplier on it. Null when it could not be found. */
  main: { vendorId: string; name: string | null } | null;
};

/** The one sentence, on every screen and from every save that refuses. */
export function partOfPackageWords(part: PackagePart): string {
  const first = part.packageName ? `Part of ${part.packageName}.` : 'Part of a package.';
  const who = part.main?.name?.trim();
  return part.main ? `${first} It is paid on ${who ? `${who}’s` : 'the package’s'} main line.` : first;
}

/** Where that line's price is, for a page that would otherwise ask for one. */
export function pricedInPackageWords(part: PackagePart): string {
  return `Its price is in ${part.packageName || 'the package'}, on the package’s main line.`;
}

/** What a package's main line is priced by, and whether it can be taken back or only changed by a change order. */
export type PackagePrice = 'booked' | 'asked';

/**
 * Whether the package on this row settles its price, as an accepted quote does. Only the package's own main line, only
 * from a shop on Setnayan, and only while it is booked or waits for the shop's answer.
 */
export function packagePriceOf(row: {
  packageRole: string | null;
  fromShop: boolean;
  packageStatus: string | null;
  lockRequestState: string | null;
}): PackagePrice | null {
  if (row.packageRole !== 'anchor' || !row.fromShop) return null;
  if (row.packageStatus === 'locked') return 'booked';
  return row.packageStatus !== null && row.packageStatus !== 'released' && row.lockRequestState === 'pending' ? 'asked' : null;
}

/** Said where that price is shown; the button for it stands beside the sentence, or above it for a change order. */
export const PACKAGE_PRICE_WORDS: Record<PackagePrice, string> = {
  booked: 'To change it, use “Propose a change” above.',
  asked: 'The shop hasn’t answered yet. To change it, take the package back first, or ask the shop in the chat.',
};

/** The same, on a row that has room for a few words. */
export function partOfPackageLabel(part: PackagePart): string {
  return part.packageName ? `part of ${part.packageName}` : 'part of a package';
}

/** What `mainLineOf` picks by; read them beside what the caller needs. */
export const MAIN_LINE_FACTS = 'status, package_role, archived_at, created_at';
type MainLineFacts = { status: string | null; package_role: string | null; archived_at: string | null; created_at: string | null };

const BOOKED: ReadonlySet<string> = new Set(BOOKED_EVENT_VENDOR_STATUSES);

/**
 * One shop has several rows on one event: a package and each line in it are rows of their own, so "the shop's booking"
 * is never asked for as a single row. Of the rows it is a booked one before one that is only listed, the main line before
 * a line a package covers, one on the list before one that was taken away, then the newest.
 */
export function mainLineOf<T extends MainLineFacts>(rows: readonly T[] | null | undefined): T | null {
  const rank = (r: T) => [BOOKED.has(r.status ?? '') ? 0 : 1, r.package_role === 'covered' ? 1 : 0, r.archived_at ? 1 : 0];
  return (
    [...(rows ?? [])].sort((a, b) => {
      const [x, y] = [rank(a), rank(b)];
      const i = x.findIndex((n, at) => n !== y[at]);
      return i >= 0 ? x[i]! - y[i]! : (b.created_at ?? '').localeCompare(a.created_at ?? '');
    })[0] ?? null
  );
}
