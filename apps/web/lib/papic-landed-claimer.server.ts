import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

// lib/papic-landed-claimer.server.ts — WHO a landed seat shot belongs to, when no cookie came with it (app 1.1, PR 2).
//
// A seat camera's record is `recordSeatCapture` (app/papic/actions.ts): the seat's whole fence, and the ONE place a
// seat shot is metered and written. It learns who is shooting from the claimer's sign-in. A shot that LANDS while
// the app is in the background (lib/papic-upload/landed.server.ts) brings no sign-in — only the staged row, which
// names the claimer who staged it with their sign-in a moment before.
//
// 🔒 WHY A CONTEXT AND NOT AN ARGUMENT. `recordSeatCapture` is a server action: every argument it takes is chosen by
// whoever calls it from a browser. A `claimerUserId` argument would let anyone record as anyone. This context can
// only be entered by server code that imports this file (`runAsLandedSeatClaimer`); a browser calling the action
// never runs inside it, so `landedSeatClaimerId()` answers null there and the action asks the cookie, as always.
// Held by lib/papic-upload/record-when-landed.test.ts: the only caller is landed.server.ts.

const landedClaimer = new AsyncLocalStorage<string>();

/** Run `fn` as the seat claimer the staged row names. Only lib/papic-upload/landed.server.ts calls this. */
export function runAsLandedSeatClaimer<T>(claimerUserId: string, fn: () => Promise<T>): Promise<T> {
  return landedClaimer.run(claimerUserId, fn);
}

/** The landed claimer, inside `runAsLandedSeatClaimer`; null everywhere else (every browser call). */
export function landedSeatClaimerId(): string | null {
  return landedClaimer.getStore() ?? null;
}

/**
 * The claimer of the seat a call is about, and the client to read the seat with:
 *   · a browser call — the claimer's own session (its RLS returns the seat only to its claimer);
 *   · a landed shot — the service role, `landed: true`, and the caller MUST hold every seat read to `claimerId`
 *     (`.eq('claimer_user_id', claimerId)`), which finds exactly the row the claimer's own read would.
 * Null when a browser call has no sign-in.
 */
export async function seatClaimer(): Promise<{ reader: SupabaseClient; claimerId: string; landed: boolean } | null> {
  const landedId = landedSeatClaimerId();
  if (landedId) return { reader: createAdminClient(), claimerId: landedId, landed: true };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  return { reader: supabase, claimerId: user.id, landed: false };
}
