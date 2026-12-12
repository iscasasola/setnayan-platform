/**
 * Client-safe demo-mode cookie-name constants.
 *
 * Deliberately isolated from lib/demo-mode.ts: that module transitively imports
 * lib/supabase/server.ts (→ next/headers), so a CLIENT component importing a
 * constant from it would pull next/headers into the client bundle and fail the
 * build. The client <DemoModeBanner> imports these names from HERE instead.
 * lib/demo-mode.ts re-exports them so existing server-side importers are
 * unchanged. (Perf sweep 2026-07-02, homepage ISR.)
 *
 * The pure helpers the MIDDLEWARE needs live here too, for the same reason on the edge bundle: lib/demo-mode.ts
 * reaches lib/supabase/server.ts, which (View as host) reaches node-only modules the edge build cannot compile.
 * middleware.ts imports from HERE, never from lib/demo-mode.ts.
 */
import type { NextRequest } from 'next/server';

/** httpOnly cookie that actually gates demo mode (set server-side only). */
export const DEMO_MODE_COOKIE_NAME = 'setnayan_demo_mode';

/**
 * Non-httpOnly "presence hint" companion — carries NO security value. It only
 * lets the client-side <DemoModeBanner> know demo mode *might* be on so it asks
 * the server (/api/demo-mode/status) for the authoritative, admin-verified
 * answer. Set/cleared in lockstep with DEMO_MODE_COOKIE_NAME.
 */
export const DEMO_MODE_HINT_COOKIE_NAME = 'setnayan_demo_mode_hint';

/**
 * Canonical query-param name. When present with value '1' (or 'on'),
 * the URL bootstrap in `apps/web/middleware.ts` writes the cookie and
 * strips the param. `?demo=0` clears the cookie. Anything else is a
 * no-op.
 */
export const DEMO_MODE_QUERY_PARAM = 'demo';

/**
 * 24-hour TTL on the cookie. Long enough to dogfood a flow end-to-end
 * during a session; short enough that an admin who closes their laptop
 * and walks away doesn't leave demo mode armed indefinitely.
 */
export const DEMO_MODE_COOKIE_MAX_AGE_S = 60 * 60 * 24;

/**
 * Minimal shape of the per-request inputs we read. Modeled as a union
 * so callers can hand us either a `NextRequest` (middleware / route
 * handlers) or a hand-rolled `{ cookies, searchParams }` (server
 * components where we read cookies via `next/headers` and search
 * params via `searchParams` props).
 *
 * The accessor shape `{ get(name): { value: string } | undefined }`
 * intentionally matches both `NextRequest['cookies']` and the iterable
 * `ReadonlyRequestCookies` returned by `cookies()` from `next/headers`.
 */
export type DemoModeRequest =
  | NextRequest
  | {
      cookies: {
        get(name: string): { value: string } | undefined;
      };
      searchParams?: URLSearchParams | { get(name: string): string | null };
    };

/**
 * Shape of the admin claim we accept. Mirrors the `users` table read
 * in `apps/web/app/admin/layout.tsx` — admin = `account_type='admin'`
 * OR `is_internal` OR `is_team_member`. Callers resolve this from
 * Supabase before calling `isDemoMode`.
 */
export type AdminProfileClaim = {
  account_type?: string | null;
  is_internal?: boolean | null;
  is_team_member?: boolean | null;
};

/**
 * Coarse-grained predicate: does this profile have admin grants? The
 * three flags map to the same `isAdmin` derivation used everywhere
 * else (`admin/layout.tsx`, `api/admin/sentry-smoke-test/route.ts`,
 * etc.), kept here so demo-mode callers don't have to redefine it.
 */
export function isAdminProfile(profile: AdminProfileClaim | null | undefined): boolean {
  if (!profile) return false;
  return (
    profile.account_type === 'admin' ||
    profile.is_internal === true ||
    profile.is_team_member === true
  );
}

export function readDemoQueryParam(
  request: DemoModeRequest,
  name: string,
): string | null {
  // NextRequest has `.nextUrl.searchParams`. Hand-rolled object may
  // expose `searchParams` directly (URLSearchParams or duck-typed).
  if ('nextUrl' in request && request.nextUrl) {
    return request.nextUrl.searchParams.get(name);
  }
  const sp = (request as { searchParams?: unknown }).searchParams;
  if (!sp) return null;
  if (typeof (sp as URLSearchParams).get === 'function') {
    return (sp as URLSearchParams).get(name);
  }
  return null;
}

/**
 * Detect the URL flag in middleware. Returns:
 *   - 'enable'  → caller should set cookie ON and strip the param
 *   - 'disable' → caller should set cookie OFF and strip the param
 *   - null      → no URL flag present
 *
 * Pure parsing; no side effects. The middleware combines this with
 * the admin profile lookup before honoring the result.
 */
export function detectDemoModeUrlFlag(
  request: DemoModeRequest,
): 'enable' | 'disable' | null {
  const value = readDemoQueryParam(request, DEMO_MODE_QUERY_PARAM);
  if (value === '1' || value === 'on') return 'enable';
  if (value === '0' || value === 'off') return 'disable';
  return null;
}

/**
 * Strip the demo flag from a URL while preserving the rest of the
 * query string and the path. Used after the middleware honors a
 * `?demo=1` flip — the cookie is now authoritative, so leaving the
 * param in the URL would be noisy.
 */
export function stripDemoModeQueryParam(url: URL): URL {
  const next = new URL(url.toString());
  next.searchParams.delete(DEMO_MODE_QUERY_PARAM);
  return next;
}
