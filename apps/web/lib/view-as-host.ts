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
export function viewAsHostMinutesLeft(grant: Pick<ViewAsHostGrant, 'expiresAt'>, nowMs: number): number {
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

/**
 * 🖥 THE BROWSER'S HALF. The save block (middleware) never sees a write the
 * browser sends straight to Supabase — an `.rpc(...)`, a presence `track(...)` —
 * and the browser client holds the ADMIN's own sign-in, not the host's. So while
 * viewing, a readable marker cookie (no secret: just the event id, set and
 * cleared beside the sealed one) tells every browser-side write to stand down.
 * Held by lib/view-as-host-page-writes.test.ts.
 */
export const VIEW_AS_HOST_MARK_COOKIE = 'sn-view-as-host-on';

/** True when the cookie string carries the viewing marker. */
export function viewAsHostMarked(cookieString: string | null | undefined): boolean {
  if (!cookieString) return false;
  return cookieString
    .split(';')
    .some((part) => {
      const [name, value] = part.trim().split('=');
      return name === VIEW_AS_HOST_MARK_COOKIE && Boolean(value);
    });
}

/** In the browser: is an admin viewing as host right now? Always false on the server. */
export function viewingAsHostInBrowser(): boolean {
  return typeof document !== 'undefined' && viewAsHostMarked(document.cookie);
}

/* ── Step 4 · starting and ending ─────────────────────────────────────────── */

/** Who may start it: Help & messages, basic (the same gate as the Door and the Drive retry). */
export const VIEW_AS_HOST_AREA = 'help' as const;
export const VIEW_AS_HOST_LEVEL = 'basic' as const;

/** The admin_audit_log actions, one on each end. */
export const VIEW_AS_HOST_STARTED = 'view_as_host_started';
export const VIEW_AS_HOST_ENDED = 'view_as_host_ended';

/**
 * Tapped, never typed (owner ruling 8 and 26, 11 Dec 2026: "a reason required"). The first is picked, so a reason
 * always goes — the drawing's default.
 */
export const VIEW_AS_HOST_REASONS = [
  'Host asked for help',
  'Checking a problem the host reported',
  'Checking something that looks wrong',
] as const;
export type ViewAsHostReason = (typeof VIEW_AS_HOST_REASONS)[number];

export function cleanViewAsHostReason(raw: unknown): ViewAsHostReason | null {
  return typeof raw === 'string' && (VIEW_AS_HOST_REASONS as readonly string[]).includes(raw)
    ? (raw as ViewAsHostReason)
    : null;
}

export type ViewAsHostIntent = 'start' | 'end';
export function viewAsHostIntent(raw: unknown): ViewAsHostIntent | null {
  return raw === 'start' || raw === 'end' ? raw : null;
}

/** The one route that starts and ends it. Under /api/admin, so the save block lets End through while viewing. */
export const VIEW_AS_HOST_ROUTE = '/api/admin/view-as-host';

/**
 * A POST is taken only from this site: the Origin must be present and be this host. A form post always carries
 * one; a request without one is refused rather than trusted.
 */
export function viewAsHostSameOrigin(origin: string | null, host: string): boolean {
  if (!origin) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Where the admin lands after an answer. `?view_as=` carries one notice or refusal key to the event's record. */
export const VIEW_AS_HOST_NOTICE = {
  ended: 'Viewing ended. The host’s session was closed.',
  timed_out: `Viewing ended by itself after ${VIEW_AS_HOST_MINUTES} minutes. The host’s session was closed.`,
} as const;
export const VIEW_AS_HOST_ERROR = {
  no_reason: 'Pick a reason first.',
  no_host: 'This event has no host account to view as.',
  hosts_unread: 'Couldn’t read the hosts, so viewing did not start.',
  not_opened: 'A host session could not be opened, so viewing did not start.',
  refused: 'You can’t view as host: it needs Help & messages access.',
} as const;
export type ViewAsHostNoticeKey = keyof typeof VIEW_AS_HOST_NOTICE;
export type ViewAsHostErrorKey = keyof typeof VIEW_AS_HOST_ERROR;

/* ── Step 5 · it ends by itself ───────────────────────────────────────────── */

/**
 * Both cookies outlive the grant by this much, on purpose. If they died WITH the grant, the browser would simply drop
 * them at minute 30 and the server would never learn the viewing had ended — the host's session would stay open. Kept
 * a while longer, the next request after the deadline is seen, the host's session is closed, and the admin is told.
 */
export const VIEW_AS_HOST_COOKIE_GRACE_MS = 12 * 60 * 60 * 1000;
export const VIEW_AS_HOST_COOKIE_MAX_AGE_S = Math.floor((VIEW_AS_HOST_MS + VIEW_AS_HOST_COOKIE_GRACE_MS) / 1000);

/** The marker's value: `<eventId>.<expiresAt ms>` — still no secret, and enough for middleware to see the deadline. */
export function viewAsHostMarkValue(grant: Pick<ViewAsHostGrant, 'eventId' | 'expiresAt'>): string {
  return `${grant.eventId}.${grant.expiresAt}`;
}

export function parseViewAsHostMark(value: string | null | undefined): { eventId: string; expiresAt: number } | null {
  if (!value) return null;
  const dot = value.lastIndexOf('.');
  if (dot <= 0) return null;
  const eventId = value.slice(0, dot);
  const expiresAt = Number(value.slice(dot + 1));
  if (!/^[0-9a-f-]{36}$/i.test(eventId) || !Number.isFinite(expiresAt) || expiresAt <= 0) return null;
  return { eventId, expiresAt };
}

/** The route's own path for a timed-out viewing (GET: a page load is what discovers it). */
export const VIEW_AS_HOST_TIMED_OUT_PATH = `${VIEW_AS_HOST_ROUTE}/timed-out`;

/**
 * Middleware asks this on every page load: has the viewing's time run out? Then the request goes to the timed-out
 * route, which closes the host's session and returns the admin to the event. Only for GET/HEAD (a save is refused by
 * the block before this), and never for the route itself.
 */
export function viewAsHostTimedOut(input: { markValue: string | null | undefined; method: string; path: string; nowMs: number }): boolean {
  const method = input.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return false;
  if (input.path.startsWith('/api/admin/view-as-host')) return false;
  const mark = parseViewAsHostMark(input.markValue);
  return mark !== null && input.nowMs >= mark.expiresAt;
}

/**
 * ✉ BOTH HOSTS ARE TOLD BY EMAIL, NOW (owner ruling 26, 2026-12-11 — the approved sheet reads "Both hosts are told by
 * email, now."). Sent as `security_alert`, which already reaches the tray, email and phone (lib/notification-emit.ts),
 * so no notification type and no email is added to the frozen list (lib/the-email-allowlist-is-frozen.test.ts).
 * The copy says what happened, why, what the admin cannot do, and when it ends.
 */
export function viewAsHostHostNotice(input: { reason: ViewAsHostReason; minutes: number; atMs: number }): {
  title: string;
  body: string;
} {
  const when = new Date(input.atMs).toLocaleString('en-PH', {
    timeZone: 'Asia/Manila',
    dateStyle: 'long',
    timeStyle: 'short',
  });
  return {
    title: 'A Setnayan admin is viewing your event',
    body: [
      'A Setnayan admin opened your event to see it the way you do.',
      `Reason: ${input.reason}.`,
      'They can only look. Nothing can be changed, sent or paid.',
      `It ends by itself within ${input.minutes} minutes.`,
      `When: ${when} (Philippine time).`,
      'If you did not expect this, tell us from Help.',
    ].join(' '),
  };
}
