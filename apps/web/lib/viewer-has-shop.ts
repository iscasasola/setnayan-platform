import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';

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

/**
 * The signed-in viewer OWNS a named shop. `false` for no user, no shop, only unnamed shops, or any failed read.
 * Every shop the login owns is read (an account may own more than one), and one named shop is enough — this picks the
 * page's words, never WHICH shop (that is `resolveActiveShop`'s job, inside the console).
 */
export async function readViewerHasShop(supabase: SupabaseClient, userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  try {
    const { data, error } = await supabase.from('vendor_profiles_self').select('business_name').eq('user_id', userId);
    if (error) {
      // Refused: say why, then fall back to the page as drawn (never "Go to your shop" on a guess).
      logQueryError('viewer-has-shop: vendor_profiles_self', error);
      return false;
    }
    if (!Array.isArray(data)) return false;
    return data.some((row: { business_name?: string | null }) => hasNamedShop(row));
  } catch (e) {
    logQueryError('viewer-has-shop: vendor_profiles_self (threw)', e);
    return false;
  }
}
