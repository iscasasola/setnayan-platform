import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { createAdminClient } from '@/lib/supabase/admin';

/** A shop's tagline and its About paragraph: saved by the server, once the save has asked its checks. */
export const SHOP_WORDS = ['tagline', 'microsite_about'] as const;

/**
 * Who writes a shop's save. A patch that carries one of the two goes through the server; every other patch goes through
 * the owner's own session. One client for the whole patch, so a page saved in one press is still one write.
 *
 * The caller has proved the owner (`resolveOwnedActiveShop`) and says so again on the update (`.eq('user_id', …)`).
 */
export function shopWriter(
  session: SupabaseClient,
  patch: Record<string, unknown>,
  server: () => SupabaseClient = createAdminClient,
): SupabaseClient {
  return SHOP_WORDS.some((column) => column in patch) ? server() : session;
}
