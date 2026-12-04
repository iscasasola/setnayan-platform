/**
 * 📲 THE APPS OPEN ON SIGN-IN FOR ANYONE SIGNED OUT (owner 2 Dec 2026, DECISION_LOG "MY HOME SIMPLER: YES TO ALL 10",
 * Q10 — `MY_HOME_SIMPLER_BRIEF_2026-12-01.md` § 5). On iPhone, Android and desktop, a SIGNED-OUT open of `/` lands on
 * `/login` instead of Discover. It reverses 2 Nov "EVERY PAGE HELD BACK FROM THE APP FOR APPLE GOES LIVE IN THE APP TOO"
 * for that ONE screen only: every page, Discover included, stays reachable in the app.
 *
 *   · The website is unchanged: a browser never takes this rule.
 *   · A signed-in person is unchanged: they already land on My Home (22 Nov "A SIGN-IN STARTS ON THE PROFILE PAGE").
 *   · Only a full page open of `/` (the app's launch, a reload) is sent: a tap inside the app is a client move
 *     (an RSC fetch or a prefetch, `Sec-Fetch-Dest: empty`) and still opens Discover, so its bar and links never bounce.
 *   · The sign-in card's ✕ goes to Discover at `DISCOVER_FROM_SIGN_IN_HREF`, which carries the one mark this rule never
 *     sends to `/login` — so the ✕ is never a press that lands back on the card (Apple, 19 Oct 2026, guideline 2.1).
 *   · A business door app (`SetnayanBusiness`, lib/doors.ts) keeps its own front page.
 *
 * The app is told apart by the markers the shells already send, read by the one existing reader: the `SetnayanApp`
 * user-agent token (`appendUserAgent` in apps/mobile/capacitor.config.ts; `SetnayanApp/desktop` from src-tauri) and the
 * `setnayan-client-type` cookie (`capacitor` | `tauri`) — `classifyShell` in lib/oauth-shell-gate.ts.
 *
 * Pure, no request scope: middleware (edge) and unit tests both call it.
 * 🔒 lib/app-login-first.test.ts · app/login/the-app-login-has-no-dead-close.test.ts
 */
import { classifyShell } from './oauth-shell-gate';

/** Where a signed-out app open of `/` goes. */
export const APP_SIGNED_OUT_FIRST_SCREEN = '/login';

/** The query word that marks "I chose Discover" — the sign-in card's ✕. This rule never sends it to `/login`. */
export const DISCOVER_FROM_SIGN_IN_PARAM = 'discover';

/** Discover, as the sign-in card's ✕ opens it — the same page as `/`, never sent back to `/login`. */
export const DISCOVER_FROM_SIGN_IN_HREF = `/?${DISCOVER_FROM_SIGN_IN_PARAM}=1`;

export type AppLoginFirstRequest = {
  method: string;
  pathname: string;
  searchParams: URLSearchParams;
  userAgent: string | null | undefined;
  /** The `setnayan-client-type` cookie's value. */
  clientType: string | null | undefined;
  signedIn: boolean;
  /** A business door app (lib/doors.ts `appShellDoor`) — it keeps its own front page. */
  door: boolean;
  /** The request's headers, to tell a full page open from a client move (RSC fetch, prefetch). */
  headers: Pick<Headers, 'get' | 'has'>;
};

/**
 * A client move inside the app (Next's RSC fetch or a prefetch), not a page open. Next strips its own flight headers
 * (`RSC`, `Next-Router-Prefetch`) and `_rsc` before middleware runs, so the browser's word is read instead: a fetch
 * says `Sec-Fetch-Dest: empty`, a page open says `document` (WKWebView, Android WebView and the desktop WebView all
 * send it). No header at all (curl, an old WebView) counts as a page open.
 */
function isClientMove(headers: AppLoginFirstRequest['headers']): boolean {
  const dest = headers.get('sec-fetch-dest');
  return (dest !== null && dest !== 'document') || headers.get('purpose') === 'prefetch' || headers.get('sec-purpose')?.includes('prefetch') === true;
}

/** `/login` when a signed-out app open of `/` must start on sign-in; otherwise null (the request goes on as it was). */
export function appLoginFirstRedirect(req: AppLoginFirstRequest): string | null {
  if (req.method !== 'GET' && req.method !== 'HEAD') return null;
  if (req.pathname !== '/') return null;
  if (req.signedIn || req.door) return null;
  if (req.searchParams.has(DISCOVER_FROM_SIGN_IN_PARAM)) return null;
  if (isClientMove(req.headers)) return null;
  if (classifyShell(req.userAgent, req.clientType) === 'web') return null;
  return APP_SIGNED_OUT_FIRST_SCREEN;
}
