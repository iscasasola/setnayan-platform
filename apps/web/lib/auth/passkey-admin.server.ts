import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { passkeysOn } from './passkey-flag';

/**
 * 🫆 THE SERVER DOOR TO THE EXPERIMENTAL PASSKEY API (admin side). `lib/auth/passkey.ts` is the browser's door; this
 * is the only server file that sets `experimental: { passkey: true }` or calls `auth.admin.passkey.*`
 * (🛡 lib/auth/passkey-experiment-lives-in-one-file.test.ts holds both doors and nothing else).
 *
 * Used by the two-step reset (plan #8879 § 4.1 step 4, `lib/auth/two-step-reset.server.ts`): a reset after a lost
 * phone removes the person's Face ID passkeys too, so a lost phone that still holds one cannot sign in.
 *
 * With the switch off (`NEXT_PUBLIC_PASSKEYS_ENABLED`) the app never made a passkey, so there is nothing to remove and
 * nothing is asked of the auth server (`skipped`). On, a list that could not be read is a failure, never "none".
 */
export type PasskeysRemoved = { ok: true; removed: number; skipped: boolean } | { ok: false; error: string };

function adminPasskeyClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('The server key is missing, so passkeys could not be read.');
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, experimental: { passkey: true } },
  });
}

export async function removeEveryPasskey(userId: string): Promise<PasskeysRemoved> {
  if (!passkeysOn()) return { ok: true, removed: 0, skipped: true };
  try {
    const admin = adminPasskeyClient();
    const { data, error } = await admin.auth.admin.passkey.listPasskeys({ userId });
    if (error || !data) return { ok: false, error: `Couldn't read their Face ID sign-in: ${error?.message ?? 'no answer'}` };
    let removed = 0;
    for (const p of data) {
      const { error: delErr } = await admin.auth.admin.passkey.deletePasskey({ userId, passkeyId: p.id });
      if (delErr) return { ok: false, error: `Removed ${removed} of ${data.length} Face ID sign-ins; then: ${delErr.message}` };
      removed += 1;
    }
    return { ok: true, removed, skipped: false };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
