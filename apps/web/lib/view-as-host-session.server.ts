import 'server-only';

import { createServerClient } from '@supabase/ssr';
import { decryptToken } from '@/lib/encryption';
import { parseViewAsHostGrant, type ViewAsHostGrant } from '@/lib/view-as-host';

/**
 * 👁 VIEW AS HOST — the per-request half (lib/view-as-host.ts has the rulings). lib/supabase/server.ts loads THIS file
 * when the sealed cookie is present; it must never reach notifications, email or the service-role client, because
 * every page that builds a Supabase client reaches it.
 * Starting, ending and telling the hosts stay in lib/view-as-host.server.ts.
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

/**
 * A server client signed in AS THE HOST. Its cookies live in memory for this
 * request only: a token refresh can never be written into the admin's browser.
 */
export async function hostSessionClient(
  grant: ViewAsHostGrant,
  fetchImpl: typeof fetch = fetch,
) {
  // ⚠ No return annotation: written as `ReturnType<typeof createServerClient>` it widened every row the pages read to
  // `any` (a generic's ReturnType loses the schema), so this is inferred from the same call shape server.ts makes.
  let jar: { name: string; value: string }[] = [];
  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { fetch: fetchImpl },
      cookies: {
        getAll: () => jar,
        setAll: (set: { name: string; value: string }[]) => {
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
