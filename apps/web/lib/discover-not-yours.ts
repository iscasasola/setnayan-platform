/**
 * discover-not-yours.ts — Discover is "everything else" (owner 2 Dec 2026, DECISION_LOG "DISCOVER IS 'EVERYTHING ELSE';
 * IT GETS DARK MODE" and "DISCOVER 'EVERYTHING ELSE' DRAWING APPROVED, WITH ALL THREE PICKS";
 * `prototypes/discover_everything_else_2026-12-02/`).
 *
 * Discover never repeats what My Home shows. The events half lives in `lib/discover-events*.ts` (condition 6, fed by
 * `readYoursEventIds`, the Yours list's own read). This is the SHOP half: the shops My Home's shop row opens — every
 * shop in the account switcher (`getSwitcherData(...).context.shops`, the same list Home reads) — leave Discover
 * entirely: their Suppliers card, their service cards and their Inspiration photos. And "Are you a supplier? Open your
 * shop" is not asked of someone who already runs one (`ownsAShop`).
 *
 * Pure (no `server-only`, no Supabase) so the rule runs in a unit test. 🔒 lib/discover-is-everything-else.test.ts.
 */

/** The shops that are yours on Home, as a set of `vendor_profile_id`s. A shop without an id is skipped. */
export function yourShopIds(shops: ReadonlyArray<{ id: string | null | undefined }> | null | undefined): ReadonlySet<string> {
  return new Set((shops ?? []).map((s) => s.id ?? '').filter((id) => id.length > 0));
}

/** The items whose shop is not one of yours. Order is kept. */
export function withoutYourShops<T>(
  items: readonly T[],
  shopOf: (item: T) => string | null | undefined,
  yours: ReadonlySet<string>,
): T[] {
  if (yours.size === 0) return [...items];
  return items.filter((item) => {
    const id = shopOf(item);
    return !(id && yours.has(id));
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The PostgREST list for `.not(column, 'in', list)`: `(id1,id2)`. Only well-formed ids are written into the filter (a
 * shop id is a uuid); null when there is nothing to leave out, so the caller adds no filter at all.
 */
export function notInList(ids: ReadonlySet<string>): string | null {
  const safe = [...ids].filter((id) => UUID.test(id));
  return safe.length > 0 ? `(${safe.join(',')})` : null;
}
