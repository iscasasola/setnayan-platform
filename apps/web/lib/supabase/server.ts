import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { applyPersistentCookieDefaults, readClientType } from './cookies';
import { createLoggingFetch } from './db-error-log';
import { onTheCachedHub } from '@/lib/hub-request';
import { REQUEST_PATH_HEADER } from '@/lib/shop-console-path';
import { VIEW_AS_HOST_COOKIE, viewAsHostVerdict, type ViewAsHostGrant } from '@/lib/view-as-host';

type CookieToSet = { name: string; value: string; options?: CookieOptions };

// React `cache()` deduplicates per request: every server component in the same
// render tree shares a single Supabase client instance instead of constructing
// a fresh one in every layout/page. Combined with the cached `getCurrentUser`
// helper (lib/auth.ts) and cached data fetchers (events, roles, notifications,
// i18n), this collapses the 3-4 auth round-trips and 2-3 duplicated DB queries
// that used to fire on every dashboard navigation.
//
// Server Components in Next 15 can't set cookies — that's handled by the
// session-refresh middleware in lib/supabase/middleware.ts. Setting from a
// Route Handler or Server Action still works, so the try/catch swallows the
// Server Component case without breaking the supported paths.
export const createClient = cache(async () => (await resolveRequestClient()).client);

/**
 * 👁 Is this request running AS THE HOST (an admin's view-as-host grant applied)?
 * Every write a host page makes just by OPENING — an `after(...)` sweep, a
 * "seen" mark, a queued send — asks this first and skips when true, so an admin
 * looking never changes the event or speaks for the host. Held by
 * lib/view-as-host-page-writes.test.ts.
 */
export const viewingAsHost = cache(async (): Promise<boolean> => (await resolveRequestClient()).viewingAsHost);

/** The grant being applied on this request, for the viewing bar (time left, End). Null when not viewing. */
export const viewAsHostGrantNow = cache(async (): Promise<ViewAsHostGrant | null> => (await resolveRequestClient()).grant);

const resolveRequestClient = cache(async () => {
  // 🗄 THE CACHED EVENT HUB reads no cookie (lib/hub-request.ts): its viewer carries no Supabase session by
  // construction, so the client is the signed-out one the live render would have built — without asking `cookies()`.
  if (onTheCachedHub()) {
    return {
      client: createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
        global: { fetch: createLoggingFetch('anon') },
        cookies: { getAll: () => [], setAll() {} },
      }),
      viewingAsHost: false,
      grant: null,
    };
  }
  const cookieStore = await cookies();
  const clientHint = readClientType(
    cookieStore.get('setnayan-client-type')?.value,
  );

  const own = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // Surface failed PostgREST calls instead of letting them resolve to
      // `data: null` and render as an empty list. See ./db-error-log.
      global: { fetch: createLoggingFetch('anon') },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(
                name,
                value,
                applyPersistentCookieDefaults(options, clientHint),
              ),
            );
          } catch {
            // Server Component context — middleware will refresh on the next request.
          }
        },
      },
    },
  );

  /*
    👁 VIEW AS HOST (lib/view-as-host.ts). Only when the sealed cookie is present,
    so every other request pays nothing. The host's session stands in for the
    admin's only on that one event's dashboard, only for the admin who started
    it, and only until it expires; any other answer keeps the admin's own client.
  */
  const mine = { client: own, viewingAsHost: false, grant: null as ViewAsHostGrant | null };
  const sealed = cookieStore.get(VIEW_AS_HOST_COOKIE)?.value;
  if (!sealed) return mine;
  // Loaded only now: it is `server-only`, and this file is imported by code that runs outside the server bundle (tests).
  // NEXT_RUNTIME is a build-time constant, so the edge build (middleware reaches this file through lib/demo-mode.ts and
  // lib/guest-session.ts) drops this whole branch: it reaches node-only modules (encryption) the edge cannot compile.
  // Middleware never views as host; it keeps the admin's own client.
  if (process.env.NEXT_RUNTIME !== 'edge') {
    const { hostSessionClient, openViewAsHostGrant } = await import('@/lib/view-as-host-session.server');
    const grant = openViewAsHostGrant(sealed);
    if (!grant) return mine;
    const {
      data: { user: signedIn },
    } = await own.auth.getUser();
    const verdict = viewAsHostVerdict({
      grant,
      signedInUserId: signedIn?.id ?? null,
      path: (await headers()).get(REQUEST_PATH_HEADER),
      nowMs: Date.now(),
    });
    if (verdict !== 'apply') return mine;
    const asHost = await hostSessionClient(grant, createLoggingFetch('anon'));
    return asHost ? { client: asHost, viewingAsHost: true, grant } : mine;
  }
  return mine;
});
