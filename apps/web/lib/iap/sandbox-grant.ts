import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * 🧪 AN APP STORE SANDBOX PURCHASE MOVED NO MONEY — the IAP twin of the Maya sandbox rule (lib/maya-settle.ts,
 * `buyerIsInternal` / `ownerIsInternal`).
 *
 * Apple signs Sandbox transactions with the same chain as real ones, and TestFlight and App Review both buy in
 * Sandbox against the live server. So a Sandbox transaction is never REFUSED (App Review must be able to complete a
 * purchase), but on a deployed build it switches a feature on ONLY for an internal account (`users.is_internal`).
 * Anyone else's Sandbox purchase is recorded (the intent / subscription row keeps `environment = 'Sandbox'`) and
 * grants nothing.
 *
 * ⚠ The App Store Review demo account (the one named in App Store Connect › App Review Information) MUST be marked
 * internal (`users.is_internal = true`, set by an admin), or the reviewer's test purchase shows "test purchase, nothing
 * added" and the review stalls.
 *
 * Local development and the test suites (no deployed build) keep granting Sandbox purchases, as before.
 */

export type AppleEnvironmentName = 'Production' | 'Sandbox';

/** A deployed build — Vercel production or a preview (which reads the same database), or any production bundle. */
export function isDeployedBuild(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV === 'production' || !!env.VERCEL_ENV;
}

/** Pure: may this transaction switch a feature on? */
export function sandboxMayGrant(args: {
  environment: AppleEnvironmentName;
  deployed: boolean;
  /** `users.is_internal` of the account the purchase is for. */
  internal: boolean;
}): boolean {
  if (args.environment !== 'Sandbox') return true;
  if (!args.deployed) return true;
  return args.internal;
}

/** `users.is_internal` — 'error' when the read failed (the caller retries; Apple re-delivers). */
export async function readIsInternal(admin: SupabaseClient, userId: string): Promise<boolean | 'error'> {
  const { data, error } = await admin.from('users').select('is_internal').eq('user_id', userId).maybeSingle();
  if (error) return 'error';
  return (data as { is_internal?: boolean | null } | null)?.is_internal === true;
}

/**
 * The whole check for one transaction: true = grant, false = record only, 'error' = could not read.
 * Production transactions never read anything.
 */
export async function appleTransactionMayGrant(
  admin: SupabaseClient,
  environment: AppleEnvironmentName,
  userIds: readonly string[],
  env: Record<string, string | undefined> = process.env,
): Promise<boolean | 'error'> {
  const deployed = isDeployedBuild(env);
  if (sandboxMayGrant({ environment, deployed, internal: false })) return true;
  if (userIds.length === 0) return false;
  // Every account named must be internal (Maya's rule: an internal tester buying for a real account grants nothing).
  for (const id of userIds) {
    const internal = await readIsInternal(admin, id);
    if (internal === 'error') return 'error';
    if (!internal) return false;
  }
  return true;
}
