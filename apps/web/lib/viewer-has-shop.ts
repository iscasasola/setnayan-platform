/**
 * "Does this signed-in person already have a shop?" — the ONE rule, read the ONE way.
 *
 * A shop that has a NAME finished onboarding (`/open-shop`: a named shop is sent on to its console; a never-named,
 * trigger-provisioned shop goes back into the wizard). The row is read from `vendor_profiles_self`, never the table:
 * the table's `authenticated` column allowlist refuses some columns, and a refused read must never be taken as an
 * answer.
 *
 * Two callers, one rule:
 *   · `/open-shop` — decides the redirect with `hasNamedShop` on its own wider row;
 *   · `/for-suppliers` — `readViewerHasShop` decides whether the page says "Go to your shop" (owner, 8 Dec 2026: *"it is
 *     asking to open a new shop but this account on the browser already has a shop"*).
 *
 * 🔒 HONEST: `readViewerHasShop` answers `true` only on a read that came back with a named shop. Signed out, no row, a
 * refused read or a thrown one are all `false`, so the page shows today's "Open your shop" — safe, because `/open-shop`
 * itself sends an owner to their shop. "Go to your shop" is never shown on a guess.
 * Held by `app/(shell)/for-suppliers/an-owner-is-sent-to-their-shop.test.ts`.
 */

/** A shop row "has a shop" only when its name is set (blank and whitespace are not a name). */
export function hasNamedShop(row: { business_name?: string | null } | null | undefined): boolean {
  return Boolean(row?.business_name?.trim());
}

/** The narrow slice of a Supabase client this read uses — so the guard can hand it a fake. */
export type ShopSelfReader = {
  from(table: 'vendor_profiles_self'): {
    select(columns: 'business_name'): {
      eq(column: 'user_id', value: string): {
        maybeSingle(): PromiseLike<{ data: { business_name?: string | null } | null; error: unknown }>;
      };
    };
  };
};

/** The signed-in viewer's shop has a name. `false` for no user, no shop, an unnamed shop, or any failed read. */
export async function readViewerHasShop(client: ShopSelfReader, userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  try {
    const { data, error } = await client.from('vendor_profiles_self').select('business_name').eq('user_id', userId).maybeSingle();
    if (error) return false;
    return hasNamedShop(data);
  } catch {
    return false;
  }
}
