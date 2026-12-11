import 'server-only';

import { createClient as createSupabaseJsClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { createAdminClient } from '@/lib/supabase/admin';
import { decryptToken, encryptToken } from '@/lib/encryption';
import {
  VIEW_AS_HOST_MS,
  parseViewAsHostGrant,
  type ViewAsHostGrant,
} from '@/lib/view-as-host';

/**
 * 👁 VIEW AS HOST — the server half. See lib/view-as-host.ts for the rulings.
 *
 * Step 1 of the build: the session swap only. Nothing in the app sets the cookie
 * yet, so this is inert until the start sheet lands WITH the save block (step 2).
 */

/** Open the cookie. Anything that will not decrypt or parse is no grant. */
export function openViewAsHostGrant(sealed: string | undefined | null): ViewAsHostGrant | null {
  if (!sealed) return null;
  try {
    return parseViewAsHostGrant(JSON.parse(decryptToken(sealed)));
  } catch {
    return null;
  }
}

/** Seal a grant for the cookie. */
export function sealViewAsHostGrant(grant: ViewAsHostGrant): string {
  return encryptToken(JSON.stringify(grant));
}

/**
 * Open a session AS THE HOST, on the server. The service role mints a one-time
 * sign-in token (the same `generateLink` the recovery mail uses) and it is
 * redeemed here, never mailed and never shown. The host's account records a
 * sign-in at this moment; the owner accepted that on 12 Dec 2026, and both
 * hosts are emailed when viewing starts.
 */
export async function mintViewAsHostGrant(input: {
  adminUserId: string;
  eventId: string;
  hostUserId: string;
  nowMs?: number;
}): Promise<{ ok: true; grant: ViewAsHostGrant } | { ok: false; error: string }> {
  const admin = createAdminClient();
  const { data: hostUser, error: userErr } = await admin.auth.admin.getUserById(input.hostUserId);
  const email = hostUser?.user?.email;
  if (userErr || !email) return { ok: false, error: 'The host’s account could not be read.' };

  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link?.properties?.hashed_token;
  if (linkErr || !tokenHash) return { ok: false, error: 'A host session could not be opened.' };

  // A bare client with no storage: the session it returns is ours to seal, never a cookie of its own.
  const anon = createSupabaseJsClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
  const { data: verified, error: otpErr } = await anon.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
  const session = verified?.session;
  if (otpErr || !session || session.user.id !== input.hostUserId) {
    return { ok: false, error: 'A host session could not be opened.' };
  }

  const nowMs = input.nowMs ?? Date.now();
  return {
    ok: true,
    grant: {
      v: 1,
      adminUserId: input.adminUserId,
      eventId: input.eventId,
      hostUserId: input.hostUserId,
      startedAt: nowMs,
      expiresAt: nowMs + VIEW_AS_HOST_MS,
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
    },
  };
}

/** End the host session the grant opened, so its tokens stop working at once. */
export async function revokeViewAsHostGrant(grant: ViewAsHostGrant): Promise<boolean> {
  try {
    const { error } = await createAdminClient().auth.admin.signOut(grant.accessToken, 'local');
    if (error) console.error('[view-as-host] could not revoke the host session:', error.message);
    return !error;
  } catch (e) {
    console.error('[view-as-host] revoke threw:', e);
    return false;
  }
}

/**
 * A server client signed in AS THE HOST. Its cookies live in memory for this
 * request only: a token refresh can never be written into the admin's browser.
 */
export async function hostSessionClient(
  grant: ViewAsHostGrant,
  fetchImpl?: typeof fetch,
): Promise<ReturnType<typeof createServerClient> | null> {
  let jar: { name: string; value: string }[] = [];
  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      ...(fetchImpl ? { global: { fetch: fetchImpl } } : {}),
      cookies: {
        getAll: () => jar,
        setAll: (set) => {
          const next = new Map(jar.map((c) => [c.name, c.value]));
          for (const c of set) {
            if (c.value) next.set(c.name, c.value);
            else next.delete(c.name);
          }
          jar = [...next].map(([name, value]) => ({ name, value }));
        },
      },
    },
  );
  const { data, error } = await client.auth.setSession({
    access_token: grant.accessToken,
    refresh_token: grant.refreshToken,
  });
  if (error || data.user?.id !== grant.hostUserId) {
    console.error('[view-as-host] the host session would not open:', error?.message ?? 'wrong user');
    return null;
  }
  return client;
}
