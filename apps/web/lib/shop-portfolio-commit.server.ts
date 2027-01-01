import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

/** What the page list's one save answered (`shop_portfolio_commit`). `null` = no answer. */
export type PortfolioCommit = { status: string | null; kept: number; gone: number; others: number; error: unknown };

/** The database doesn't have the function with this set of arguments (yet). Nothing else is this answer. */
const NO_SUCH_FUNCTION = 'PGRST202';

/**
 * The page's photos, written in one step under the shop row's lock. `seen` = the photos the page showed: one that
 * somebody added meanwhile stays, and one that somebody took away meanwhile isn't put back. `null` = the page didn't say
 * (it was opened before it could), and the list is the list.
 */
export async function commitPortfolio(
  supabase: SupabaseClient,
  shopId: string,
  refs: readonly string[],
  spendRef: string,
  seen: readonly string[] | null,
): Promise<PortfolioCommit> {
  const args = { p_vendor_profile_id: shopId, p_refs: refs, p_spend_ref: spendRef };
  let r = await supabase.rpc('shop_portfolio_commit', seen ? { ...args, p_seen: seen } : args);
  if (seen && r.error?.code === NO_SUCH_FUNCTION) r = await supabase.rpc('shop_portfolio_commit', args);
  const a = (r.data ?? null) as { status?: string; kept?: number; gone?: number; others?: number } | null;
  return { status: r.error ? null : (a?.status ?? null), kept: a?.kept ?? 0, gone: a?.gone ?? 0, others: a?.others ?? 0, error: r.error ?? null };
}
