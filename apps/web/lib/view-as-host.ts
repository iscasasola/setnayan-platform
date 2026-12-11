/**
 * 👁 VIEW AS HOST — the pure half (admin support audit 10 Dec 2026, P0 item 3).
 *
 * Owner rulings (DECISION_LOG 2026-12-11, "ADMIN FIND AND HELP ANYONE", Q26 and
 * the time-limit row): one event only · read-only · ends by itself after 30
 * minutes · logged · both hosts told by email. Mechanism A (owner, 12 Dec): the
 * server reads that event's pages WITH THE HOST'S OWN SESSION, so the admin sees
 * exactly what the host sees. An admin session on host pages would read suppliers,
 * budget, checklist and seating as empty, because RLS gives admins no read there.
 *
 * 🔒 THE HOST'S TOKEN NEVER LEAVES THE SERVER USABLE. It rides an httpOnly cookie
 * encrypted under ENCRYPTION_KEY (lib/encryption.ts); the browser holds bytes it
 * can neither read nor send to Supabase.
 *
 * This file decides WHEN the swap applies. It is pure so a test can execute it.
 */

/** The cookie. Its value is `encryptToken(JSON)`; never plain. */
export const VIEW_AS_HOST_COOKIE = 'sn-view-as-host';

/** Owner, 11 Dec 2026: a view-as session ends by itself after 30 minutes. */
export const VIEW_AS_HOST_MINUTES = 30;
export const VIEW_AS_HOST_MS = VIEW_AS_HOST_MINUTES * 60 * 1000;

export type ViewAsHostGrant = {
  v: 1;
  /** The admin who started it. The swap applies only while THIS person is signed in. */
  adminUserId: string;
  eventId: string;
  hostUserId: string;
  startedAt: number;
  expiresAt: number;
  accessToken: string;
  refreshToken: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The event a path belongs to, for `/dashboard/<uuid>` and below; else null. */
export function dashboardEventIdOf(path: string | null | undefined): string | null {
  if (!path) return null;
  const m = /^\/dashboard\/([^/?#]+)(?:[/?#]|$)/.exec(path);
  const id = m?.[1] ?? null;
  return id && UUID.test(id) ? id : null;
}

/** A decrypted cookie, checked for shape. Anything else is no grant. */
export function parseViewAsHostGrant(raw: unknown): ViewAsHostGrant | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Record<string, unknown>;
  const str = (k: string) => typeof g[k] === 'string' && (g[k] as string).length > 0;
  const num = (k: string) => typeof g[k] === 'number' && Number.isFinite(g[k]);
  if (g.v !== 1) return null;
  if (!str('adminUserId') || !str('eventId') || !str('hostUserId') || !str('accessToken') || !str('refreshToken')) return null;
  if (!num('startedAt') || !num('expiresAt')) return null;
  if (!UUID.test(g.eventId as string)) return null;
  // A grant can never be longer than the owner's limit, whatever the cookie says.
  if ((g.expiresAt as number) - (g.startedAt as number) > VIEW_AS_HOST_MS) return null;
  return g as unknown as ViewAsHostGrant;
}

export type ViewAsHostVerdict = 'apply' | 'expired' | 'other_admin' | 'other_path' | 'none';

/**
 * Does the host's session stand in for the admin's on THIS request?
 * Only all four: a grant · not expired · the signed-in person is the admin who
 * started it · the path is that event's own dashboard.
 */
export function viewAsHostVerdict(input: {
  grant: ViewAsHostGrant | null;
  signedInUserId: string | null;
  path: string | null;
  nowMs: number;
}): ViewAsHostVerdict {
  const { grant } = input;
  if (!grant) return 'none';
  if (input.nowMs >= grant.expiresAt) return 'expired';
  if (!input.signedInUserId || input.signedInUserId !== grant.adminUserId) return 'other_admin';
  if (dashboardEventIdOf(input.path) !== grant.eventId) return 'other_path';
  return 'apply';
}

/** Whole minutes left, never below 0. For the bar's "time left". */
export function viewAsHostMinutesLeft(grant: ViewAsHostGrant, nowMs: number): number {
  return Math.max(0, Math.ceil((grant.expiresAt - nowMs) / 60_000));
}

/**
 * The host-dashboard routes that are FILES, not pages (exports, prints, zips).
 * Viewing is for looking: a guest list or a photo zip leaving as the host is a
 * copy of their data, so these are refused while viewing. Every `route.ts`
 * under app/dashboard/[eventId] must be listed (held by view-as-host-blocks.test.ts).
 */
export const VIEW_AS_HOST_FILE_ROUTES = [
  'guests/export',
  'guests/share',
  'studio/papic/save-photo',
  'studio/papic/gallery-zip',
  'studio/papic/gallery-zip/part',
  'studio/papic/magazine',
  'seating/print',
  'seating/export',
  'seating/caterer',
  'studio/mood-board/concept-pdf',
  'studio/mood-board/print-pdf',
] as const;

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * 🔒 STEP 2 · THE ONE SAVE BLOCK. Asked of every request in middleware, from the
 * cookie's PRESENCE alone (middleware cannot decrypt it, and a stale cookie
 * failing closed costs only a save that waits for End).
 *
 * Refused while viewing:
 *   · every non-read request — server actions and API writes — anywhere but the
 *     admin console and sign-in paths, which never run as the host;
 *   · a host dashboard FILE route (VIEW_AS_HOST_FILE_ROUTES), even as a GET.
 */
export function viewAsHostRefuses(input: { hasCookie: boolean; method: string; path: string }): boolean {
  if (!input.hasCookie) return false;
  const path = input.path.split(/[?#]/)[0] ?? '';
  const eventId = dashboardEventIdOf(path);
  if (eventId) {
    const rest = path.slice(`/dashboard/${eventId}/`.length).replace(/\/+$/, '');
    if ((VIEW_AS_HOST_FILE_ROUTES as readonly string[]).includes(rest)) return true;
  }
  if (READ_METHODS.has(input.method.toUpperCase())) return false;
  if (path === '/admin' || path.startsWith('/admin/') || path.startsWith('/api/admin/')) return false;
  if (path.startsWith('/auth/')) return false;
  return true;
}

/** What a refused request is told. */
export const VIEW_AS_HOST_REFUSAL = 'Viewing as host is read-only. Press End to make changes.';
