/**
 * lib/same-address.ts — ONE EMAIL ADDRESS, COMPARED WHOLE.
 *
 * The database finds an address in any capitals through `ilike`, which also reads signs inside it: `_` is any one letter
 * and `%` any run of them, and the web door to the database reads `*` as `%` before the database sees it. All of them are
 * legal in an address. So every read by address asks here: the signs are escaped, so the right row is never hidden behind
 * others, and each row that comes back is compared again, whole, in code.
 *
 * 🔑 Put `rowsAtAddress` LAST: every other filter first, and no `.limit()` or `.maybeSingle()` — those would count rows
 * before they are compared. The address's own column must be in the select, or nothing can be compared (the type asks).
 *
 * 📏 One answer carries at most 1,000 rows. The pattern matches the address in any capitals, and for one holding `*` its
 * one-letter neighbours too, so a full answer may have cut the right row off: it is handed back as a read that failed,
 * never as "nobody" and never as "only one".
 *
 * 🛡 `lib/an-address-is-compared-whole.test.ts`.
 */

/** An address as it is compared: no spaces around it, no capitals. */
export function addressKey(address: unknown): string {
  return typeof address === 'string' ? address.trim().toLowerCase() : '';
}

/** Are these the same address? An empty one is nobody's, so two empty ones are not the same. */
export function sameAddress(a: unknown, b: unknown): boolean {
  const key = addressKey(a);
  return key !== '' && key === addressKey(b);
}

/** The pattern for `ilike`. `*` cannot be escaped on the way to the database, so it is asked as "any one letter". */
export function addressPattern(address: string): string {
  return addressKey(address).replace(/[\\%_]/g, '\\$&').replace(/\*/g, '_');
}

const FULL_ANSWER = 1_000;

/** Only the rows that carry exactly this address. A refused read hands back its error, and no rows. */
export async function rowsAtAddress<C extends string, Row extends Record<C, string | null>, E>(
  query: { ilike(column: string, pattern: string): PromiseLike<{ data: Row[] | null; error: E | null }> },
  column: C,
  address: string,
): Promise<{ rows: Row[]; error: E | null }> {
  if (addressKey(address) === '') return { rows: [], error: null };
  const { data, error } = await query.ilike(column, addressPattern(address));
  if (!error && (data ?? []).length >= FULL_ANSWER) return { rows: [], error: { message: 'too many rows near this address to tell' } as E };
  return { rows: (data ?? []).filter((row) => sameAddress(row[column], address)), error };
}

/** The one row, or null when there is none or more than one: two rows on one address never pick for themselves. */
export function theOnly<Row>(rows: readonly Row[]): Row | null {
  return rows.length === 1 ? rows[0]! : null;
}
