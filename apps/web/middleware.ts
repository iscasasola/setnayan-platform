import { customDomainShopPath, setnayanAddressFor } from '@/lib/custom-domain-shop-path';
import { NextResponse, after, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { sessionFirst, type UpdateSessionResult } from '@/lib/supabase/middleware';
import {
  DEMO_MODE_COOKIE_NAME,
  DEMO_MODE_COOKIE_MAX_AGE_S,
  detectDemoModeUrlFlag,
  isAdminProfile,
  stripDemoModeQueryParam,
} from '@/lib/demo-mode';
import {
  isSetnayanHost,
  isLocalOrPreviewHost,
  resolveCustomDomainPath,
  resolveEventSubdomainPath,
} from '@/lib/custom-domain-resolve';
import {
  bareChapterRewrite,
  bareNestingRewrite,
  legacyUserPrefixRedirect,
  userNestingRewritePath,
} from '@/lib/u-nesting';
import { isUserNestingCutoverEnabled } from '@/lib/public-event-url';
import { legacyShopInviteRedirect, legacyShopRedirect, shopSubPageRewrite } from '@/lib/shop-address';
import { RESERVED_SLUGS } from '@/lib/reserved-slugs';
import { passHereName, passHereValue } from '@/lib/guest-pass-here';
import { isGuestSignOut, mayRefreshGuestPass } from '@/lib/guest-pass-hop';
import { legacyRedirect, legacyRedirectTarget } from '@/lib/legacy-redirects';
import { adminMergedForward } from '@/lib/admin/admin-pages';
import { SUPPLIER_PAGE_NOT_FOUND_REWRITE, isUnknownSupplierPage } from '@/lib/supplier-console-routes';
import { recordSiteVisit } from '@/lib/visits/record-visit';
import {
  FIRST_TOUCH_COOKIE,
  FIRST_TOUCH_MAX_AGE_SECONDS,
  encodeFirstTouch,
  firstTouchFromSearch,
} from '@/lib/signup-source';
import { bareWordIsNoEvent, bareWordIsPerson, hubViewRewritePath } from '@/lib/hub-view-route';
import { HUB_BUST_COOKIE, HUB_BUST_EXEMPT_PATHS, isHubViewPath, isSignedInScreen } from '@/lib/hub-view-key';
import { SHOP_VIEW_SEGMENT, isShopViewPath, shopRequestShape } from '@/lib/shop-view';
import { envFlagEnabled } from '@/lib/env-flag';
import {
  isStoreShellSignals,
  isStoreShellWebOnlyPath,
  STORE_SHELL_CLIENT_TYPE_COOKIE,
  STORE_SHELL_WEB_ONLY_PATH,
} from '@/lib/store-shell';
import { iapAvailable } from '@/lib/iap/iap-gate';
import { HOST_PREVIEW_PASS_COOKIE_NAME } from '@/lib/pass-account-rule';
import { markTheMoveAfterASave } from '@/lib/after-a-save-moves';
import { REQUEST_PATH_HEADER, requestPathOf } from '@/lib/shop-console-path';
import { DOOR_COOKIE, DOOR_HEADER, DOOR_LABELS, appShellDoor, doorRoute } from '@/lib/doors';
import { siteOrigin } from '@/lib/site-origin';
import { isAppleIapEnabled } from '@/lib/apple-iap-flag';
import { appLoginFirstRedirect } from '@/lib/app-login-first';
import { isLiveSessionCookie } from '@/lib/appearance';
import {
  GUEST_PASS_BOOK_COOKIE_NAME,
  GUEST_SESSION_COOKIE_MAX_AGE_SECONDS,
  GUEST_SESSION_COOKIE_NAME,
  PASS_HERE_COOKIE,
  guestPassRefreshFor,
  jarOf,
  passSwapForPath,
  signGuestSessionUntil,
  standingPasses,
} from '@/lib/guest-session';

// Matches a v4-style UUID exactly. Slugs are capped at 32 chars
// (`[a-z0-9-]+`), so a UUID — 36 chars including hyphens — cannot
// collide with any user-chosen slug. Safe to treat as a dashboard
// shortcut.
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// `/dashboard/<eventId>/services` and `/dashboard/<eventId>/services/<rest>`
// were renamed to `/studio` 2026-05-14. Keep the old paths working as a
// permanent redirect so bookmarks, deep links from older emails, and any
// indexed URLs survive.
const LEGACY_SERVICES_RE =
  /^\/dashboard\/([^/]+)\/services(\/.*)?$/;

// `/dashboard/<eventId>/add-ons[/<rest>]` was renamed to `/studio` 2026-06-19
// so the URL matches the "Studio" branding. Permanent redirect so QR codes,
// bookmarks, older emails, and any indexed deep links survive the rename.
const LEGACY_ADDONS_RE =
  /^\/dashboard\/([^/]+)\/add-ons(\/.*)?$/;


// Wildcard vendor subdomain support · owner directive 2026-05-28.
// `{vendor-slug}.setnayan.com` → internal rewrite to `/v/{slug}` so the
// existing vendor profile page renders. Skips reserved subdomains (www,
// api, admin, status, docs, etc) that may host distinct services. Skips
// in-dev hostnames (localhost · vercel.app preview URLs) so the rewrite
// only fires on the production domain where wildcard DNS routes traffic.
//
// Operational prerequisites (owner-side):
//   1. DNS · *.setnayan.com CNAME → cname.vercel-dns.com (or A-record IP
//      for cname-flat setups). Once configured, Vercel auto-issues TLS
//      via Let's Encrypt for each requested subdomain.
//   2. Vercel · add `*.setnayan.com` as a domain on the production project
//      (Settings → Domains → Add → wildcard).
// Without those, real subdomain requests never reach the app and this
// rewrite is dead code (harmless · matcher just never fires).
const VENDOR_SUBDOMAIN_RE = /^([a-z0-9][a-z0-9-]{0,61}[a-z0-9])\.setnayan\.com$/i;
const RESERVED_SUBDOMAINS = new Set([
  'www',     // canonical app domain · the main marketing + customer surface
  'api',     // reserved for future public API gateway (V2.1 per blueprint)
  'admin',   // reserved
  'status',  // reserved · status page if/when shipped
  'docs',    // reserved · public API docs
  'cdn',     // reserved · static asset CDN
  'mail',    // reserved
  'ftp',     // reserved
  'app',     // reserved
  'demo',    // reserved
  'staging', // reserved
  'preview', // reserved
  // 🚪 The business doors (supplier · coordinator · business): every label in the ONE map, lib/doors.ts.
  ...DOOR_LABELS,
]);

// 📲 THE APP OPENS EVERY PAGE THE WEBSITE OPENS (owner 2026-11-02, DECISION_LOG
// "EVERY PAGE HELD BACK FROM THE APP FOR APPLE GOES LIVE IN THE APP TOO" —
// verbatim: "let everything go live"). Until then a native-shell request (the
// `SetnayanApp` user agent or the capacitor cookie — phone and desktop app
// alike) for a brochure page — `/` (Discover), /features, /for-suppliers,
// /creators, /pricing, /how-it-works, /waitlist, /download, and the Maria and
// Jose sample under /sample by prefix — was sent to /dashboard or /login while
// Apple reviewed 1.0. That bounce is gone, not emptied: the app opens those
// pages exactly as the website does (the sample still answers to its own
// switch, `sampleOpensHere()`). Risk accepted
// by the owner the same day ("okay to be rejected by apple again").
//
// ⚠ What still applies in the app is the STORE-SHELL paid-feature gate further
// down (`isStoreShellWebOnlyPath` — the iPhone build only, never the desktop
// app), which is Apple's in-app-purchase rule, not this bounce. It is unchanged.
//
// 📲 ONE SCREEN CAME BACK (owner 2 Dec 2026, "MY HOME SIMPLER: YES TO ALL 10",
// Q10): a SIGNED-OUT page open of `/` in the app starts on /login
// (lib/app-login-first.ts, near the end of the body). Only that one screen —
// Discover stays reachable (the sign-in card's ✕, every tap inside the app),
// and every other page above still opens in the app as on the website.
//
// Guards that encoded the bounce now assert it stays gone:
// the-account-bar-is-the-ruling · every-tab-keeps-the-bar ·
// the-app-login-has-no-dead-close · every-signed-in-menu-reaches-the-policies ·
// store-shell · the-app-never-steers-to-the-web ·
// the-welcome-price-never-reaches-the-app · the-sample-is-sealed · sample-event.

function detectVendorSubdomain(hostname: string): string | null {
  const m = hostname.match(VENDOR_SUBDOMAIN_RE);
  if (!m) return null;
  const slug = m[1]!.toLowerCase();
  if (RESERVED_SUBDOMAINS.has(slug)) return null;
  return slug;
}

/**
 * LAU-40 / DAY-32#4: the guest-session cookie is minted once (redeem, seat
 * claim, QR rotation) and never touched again — so a guest who is actively
 * returning across the up-to-30-day post-event window can still hit the flat
 * 60-day expiry and get logged out mid-event. Middleware is the one place a
 * request can both read and rewrite a cookie without a Server Component or
 * Server Action, so it owns the sliding-window refresh: once a verified
 * cookie has less than half its max age left, re-sign the same payload with
 * a fresh 60-day expiry. Wraps every return path of the real middleware body
 * rather than threading through each one — the handler below has a dozen
 * early returns (rewrites, redirects, the demo-mode branch) and every one of
 * them can be a guest's request.
 *
 * Deliberately does not touch `setnayan_wall_display` (live-wall.ts) — that
 * cookie is LAU-40's other, separate finding and is S13's (#5593).
 */
/**
 * ONE PASS PER EVENT (2026-10-12, lib/guest-pass-book.ts). A browser that holds
 * passes for two events keeps them in the pass book; on a request for one
 * event's pages, THAT event's pass becomes the active one — on the REQUEST
 * always (so this very render, its Server Actions and its pass hops read it),
 * and on the RESPONSE only on a plain read (`mayRefreshGuestPass`), so a pass hop
 * keeps exactly one writer. Runs BEFORE the body: `updateSession` forwards the
 * request's cookies (`NextResponse.next({ request })`), and the `/u/` rewrite
 * copies its headers.
 */
async function activatePassForEvent(
  request: NextRequest,
): Promise<{ value: string; maxAge: number } | null> {
  const book = request.cookies.get(GUEST_PASS_BOOK_COOKIE_NAME)?.value;
  if (!book) return null;
  const { pathname } = request.nextUrl;
  // 🔗 The address move: under the cutover an event lives at `/{username}/{event}` (bareNestingRewrite); before it, at
  // `/u/{username}/{event}`. Either way the pass that opens is the one for the EVENT the address names.
  const path = isUserNestingCutoverEnabled()
    ? (bareNestingRewrite(pathname, (w) => RESERVED_SLUGS.has(w))?.eventPath ?? pathname)
    : pathname.startsWith('/u/')
      ? (userNestingRewritePath(pathname) ?? pathname)
      : pathname;
  const swap = await passSwapForPath({
    jar: { active: request.cookies.get(GUEST_SESSION_COOKIE_NAME)?.value, book },
    pathname: path,
  });
  if (!swap) return null;
  request.cookies.set(GUEST_SESSION_COOKIE_NAME, swap.value);
  return swap;
}

type EndedPass = Awaited<ReturnType<typeof standingPasses>>['ended'][number];
type LeftPasses = { active?: string; book?: string; ended: EndedPass[]; back: string[] };

/**
 * 🔖 A PASS WHOSE COMPANION IS GONE LEAVES THE REQUEST, BEFORE ANYTHING READS IT (lib/guest-pass-here.ts) — every address
 * this middleware sees: pages, API, the camera, a photo going up. A sign-out itself still gets the pass it clears.
 */
async function dropEndedPasses(request: NextRequest): Promise<LeftPasses | null> {
  if (isGuestSignOut(request.nextUrl.pathname)) return null;
  const { jar, ended } = await standingPasses(jarOf((name) => request.cookies.get(name)?.value));
  if (ended.length === 0) return null;
  const left = { active: jar.active ?? undefined, book: jar.book ?? undefined };
  if (left.active) request.cookies.set(GUEST_SESSION_COOKIE_NAME, left.active);
  else request.cookies.delete(GUEST_SESSION_COOKIE_NAME);
  if (left.book) request.cookies.set(GUEST_PASS_BOOK_COOKIE_NAME, left.book);
  else request.cookies.delete(GUEST_PASS_BOOK_COOKIE_NAME);
  // A companion that came back with a late answer goes with its pass; another guest's is not this one's to take.
  const values = await Promise.all(ended.map((p) => passHereValue(p)));
  const back = ended.map((p) => passHereName(p.event_id)).filter((name, i) => request.cookies.get(name)?.value === values[i]);
  return { ...left, ended, back };
}

/**
 * …and out of the browser, on a plain read (one writer per hop). The event's own sign-out runs once behind it for a pass
 * a person signed out (`pressed`), and for no other: it also takes back what that guest gave for face tagging.
 */
function finishEndedPasses(request: NextRequest, response: NextResponse, left: LeftPasses): void {
  if (!mayRefreshGuestPass(request.method, request.nextUrl.pathname, request.nextUrl.search)) return;
  const opts = { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/' };
  response.cookies.set({ name: GUEST_SESSION_COOKIE_NAME, value: left.active ?? '', ...opts, maxAge: left.active ? GUEST_SESSION_COOKIE_MAX_AGE_SECONDS : 0 });
  response.cookies.set({ name: GUEST_PASS_BOOK_COOKIE_NAME, value: left.book ?? '', ...opts, maxAge: left.book ? GUEST_SESSION_COOKIE_MAX_AGE_SECONDS : 0 });
  for (const name of left.back) response.cookies.set({ name, value: '', ...PASS_HERE_COOKIE, maxAge: 0 });
  // With an account signed in, whose pass it was is the account rule's question, not this one's (lib/pass-account-rule.ts).
  if (request.cookies.getAll().some((c) => c.name.startsWith('sb-') || c.name === HOST_PREVIEW_PASS_COOKIE_NAME)) return;
  const origin = request.nextUrl.origin;
  after(async () => {
    for (const p of left.ended) {
      if (!p.slug || !p.pressed) continue;
      const pass = await signGuestSessionUntil(p, p.exp);
      await fetch(`${origin}/${p.slug}/sign-out`, { method: 'POST', redirect: 'manual', headers: { cookie: `${GUEST_SESSION_COOKIE_NAME}=${pass}` } }).catch(() => null);
    }
  });
}

async function refreshGuestSessionCookie(
  request: NextRequest,
  response: NextResponse,
): Promise<void> {
  // 🔑 ONE WRITER PER HOP (lib/guest-pass-hop.ts). A personal link's redeem, a
  // seat claim, a sign-out and every Server Action write or clear the pass
  // themselves; re-signing the OLD pass onto the same response made two
  // writers of one cookie, and the phone kept whichever header came last.
  if (!mayRefreshGuestPass(request.method, request.nextUrl.pathname, request.nextUrl.search)) return;
  const active = request.cookies.get(GUEST_SESSION_COOKIE_NAME)?.value;
  const bookToken = request.cookies.get(GUEST_PASS_BOOK_COOKIE_NAME)?.value;
  if (!active && !bookToken) return;

  // Invalid, forged, or already-expired — left alone. A real page read still
  // runs readGuestSession()'s DB-backed check and signs the guest out on its own
  // terms; extending an unverifiable cookie here would not help. A pass only the
  // LEGACY seal accepts is re-sealed with GUEST_SESSION_SECRET (same payload,
  // same expiry) — the rule and its retirement live in lib/guest-session.ts.
  const next = await guestPassRefreshFor({ jar: { active, book: bookToken } });
  if (next.active) {
    response.cookies.set({
      name: GUEST_SESSION_COOKIE_NAME,
      value: next.active.value,
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: next.active.maxAge,
    });
  }
  for (const h of next.here) response.cookies.set({ ...h, ...PASS_HERE_COOKIE });
  // The same pass's entry in the pass book slides with it, or it would fall out
  // of the book while the active pass lives on.
  if (next.book !== 'keep' && next.book !== null) {
    response.cookies.set({
      name: GUEST_PASS_BOOK_COOKIE_NAME,
      value: next.book.value,
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: next.book.maxAge,
    });
  }
}

export async function middleware(request: NextRequest) {
  const dropped = await dropEndedPasses(request);
  const activated = await activatePassForEvent(request);
  // The path the person asked for, for layouts that must send them to sign in
  // and back (Next does not hand a layout its URL). ALWAYS overwritten, so a
  // client cannot supply its own; `updateSession` forwards request headers.
  request.headers.set(REQUEST_PATH_HEADER, requestPathOf(request.nextUrl));
  // ⤴ A save on a risen page that ends in a redirect: the page it names is drawn whole (lib/after-a-save-moves.ts).
  markTheMoveAfterASave(request.method, request.headers);
  // 🚪 OFF a door host the door flag comes only from an app shell (`appShellDoor`: the `SetnayanBusiness` user agent
  // or the `setnayan-door` cookie, lib/doors.ts) — ALWAYS overwritten, so a browser cannot hand in its own. (A door
  // host's own branch in `middlewareCore` sets the door it serves on top.)
  const appDoor = appShellDoor(request.headers.get('user-agent'), request.cookies.get(DOOR_COOKIE)?.value);
  if (appDoor) request.headers.set(DOOR_HEADER, appDoor);
  else request.headers.delete(DOOR_HEADER);
  // 🚧 THE SESSION CHECK AND THE TWO-STEP GATE RUN BEFORE EVERY REWRITE AND REDIRECT (lib/supabase/middleware.ts ›
  // sessionFirst; review 2 of #8896). A signed-in session that owes its code (the account has an authenticator, the
  // token is aal1) opens nothing but the code step, `/auth/*` (sign-out included), help and files, whatever address
  // it asks for (`/u/x/dashboard` included): every other path goes to `/login/code?next=…`, an API path gets a 401.
  const response = await sessionFirst(request, middlewareCore);
  if (dropped) finishEndedPasses(request, response, dropped);
  if (activated && mayRefreshGuestPass(request.method, request.nextUrl.pathname, request.nextUrl.search)) {
    response.cookies.set({
      name: GUEST_SESSION_COOKIE_NAME,
      value: activated.value,
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: activated.maxAge,
    });
  }
  await refreshGuestSessionCookie(request, response);
  // 🗄 A GUEST'S OWN WRITE GIVES THEM A FRESH EVENT HUB (EV1, lib/hub-view-key.ts). Any write carrying a guest pass —
  // a reply, a plus-one's name, a photo — moves this small cookie, which is part of the cached hub's key, so that
  // guest's next open is drawn afresh instead of from a copy made before their write. Nobody else's copy moves.
  if (
    request.method !== 'GET' &&
    request.method !== 'HEAD' &&
    request.method !== 'OPTIONS' &&
    // 👀 …except a write no guest page shows — the Who's-here beacon fires on every open (lib/hub-view-key.ts).
    !HUB_BUST_EXEMPT_PATHS.includes(request.nextUrl.pathname) &&
    // 🔁 …nor a write from a signed-in screen: the cookie would make Next draw that whole screen again.
    !isSignedInScreen(request.nextUrl.pathname) &&
    (request.cookies.has(GUEST_SESSION_COOKIE_NAME) || request.cookies.has(GUEST_PASS_BOOK_COOKIE_NAME))
  ) {
    response.cookies.set({
      name: HUB_BUST_COOKIE,
      value: Date.now().toString(36),
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
  }
  // 🎯 FIRST TOUCH (owner 30 Nov 2026, lib/signup-source.ts): a landing that carries utm words or a Facebook click id
  // leaves ONE short-lived cookie, never overwritten, so the account made later (any door) can name its ad. A visit
  // with none of them sets nothing.
  if (request.method === 'GET' && !request.cookies.has(FIRST_TOUCH_COOKIE)) {
    const touch = firstTouchFromSearch(request.nextUrl.searchParams);
    if (touch) {
      response.cookies.set({
        name: FIRST_TOUCH_COOKIE,
        value: encodeFirstTouch(touch),
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
        maxAge: FIRST_TOUCH_MAX_AGE_SECONDS,
      });
    }
  }
  // VISITS (owner 2026-10-22: traffic in our own admin, no cookies) — one page
  // view counted AFTER the response is on its way; never on the critical path.
  // Everything that is not a view (store shell, bots, /admin, prefetches,
  // redirects) is decided inside — lib/visits/visit-capture.ts.
  if (request.method === 'GET') after(() => recordSiteVisit(request, response));
  return response;
}

async function middlewareCore(request: NextRequest, session: UpdateSessionResult): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const hostname = (request.headers.get('host') ?? '').toLowerCase();

  // Subdomain rewrite · `slug.setnayan.com/<rest>` → the couple's event page.
  // Fires BEFORE any other middleware logic because the rewrite changes the
  // pathname downstream consumers see. Subdomains are an EVENT-ONLY feature
  // (owner 2026-07-10: "no x.setnayan.com for vendors. only for events."). A label
  // resolves ONLY when a COUPLE owns an active paid EVENT_SUBDOMAIN order (₱999/yr)
  // → their event page at bare `/{slug}`. Any other label (a vendor's, an unowned
  // one) is NOT rewritten and falls through to normal routing. One edge RPC per
  // subdomain request, fail-open (miss/error → no rewrite → normal routing);
  // the primary www host pays nothing. (Vendors keep BYO custom domains — the
  // separate resolve_custom_domain path below — but no *.setnayan.com subdomain.)
  // 🚪 THE BUSINESS DOORS (lib/doors.ts, owner 24 Nov 2026) — answered FIRST, so no paid event subdomain can take a
  // door's label. `/` is an internal rewrite to the door's front page (the address bar keeps the door's name), the
  // legal pages open inside the door, and every other page is a 308 to the same path on the site — sign-in never runs
  // on a door host. The door rides `DOOR_HEADER` to the shared shell, which draws the door's chrome.
  const route = doorRoute(hostname, pathname, search, siteOrigin());
  if (route) {
    if (route.kind === 'away') return NextResponse.redirect(route.to, 308);
    const headers = new Headers(request.headers);
    headers.set(DOOR_HEADER, route.door);
    if (route.kind === 'front') {
      const rewrite = request.nextUrl.clone();
      rewrite.pathname = route.rewrite;
      return NextResponse.rewrite(rewrite, { request: { headers } });
    }
    return NextResponse.next({ request: { headers } });
  }

  const subLabel = detectVendorSubdomain(hostname);
  if (subLabel) {
    const eventPath = await resolveEventSubdomainPath(subLabel); // '/{slug}' | null
    if (eventPath) {
      const rewrite = request.nextUrl.clone();
      rewrite.pathname = pathname === '/' ? eventPath : `${eventPath}${pathname}`;
      // Mirror the `/u/` nesting loop-break so the (flag-gated) `/u/` cutover
      // redirect in app/[slug]/page.tsx never bounces a paid vanity host into
      // `/u/{owner}/{slug}` and strands the couple's URL.
      const headers = new Headers(request.headers);
      headers.set('x-sn-u-nesting', '1');
      return NextResponse.rewrite(rewrite, { request: { headers } });
    }
    // Not a paid event subdomain → no rewrite (vendors get no *.setnayan.com host).
  }

  // Custom BYO domain · e.g. `sny.theirshop.com/<rest>` → internal rewrite to the
  // owner's `/v/{slug}` (vendor) or `/u/{slug}` (user) page. Only fires for
  // hosts that are NEITHER a setnayan.com/.ph host NOR a localhost/vercel.app
  // preview host — so the primary domain + previews + dev pay ZERO cost (two
  // cheap string checks, no DB call). For an actual custom domain (its DNS
  // points here), resolution goes through the staleness-free
  // resolve_custom_domain RPC. Fail-open: an unknown/unverified host or any
  // error returns null and falls through to normal routing. Inert until a
  // verified custom_domains row exists.
  if (hostname && !isSetnayanHost(hostname) && !isLocalOrPreviewHost(hostname)) {
    const target = await resolveCustomDomainPath(hostname); // '/v/{slug}' | '/u/{slug}' | null
    if (target) {
      const rewrite = request.nextUrl.clone();
      if (pathname === '/') {
        // Root → the owner's page (vendor shop, or user profile which itself
        // redirects into their single event / shows a picker).
        rewrite.pathname = target;
        return NextResponse.rewrite(rewrite);
      }
      if (target.startsWith('/v/')) {
        // Vendor sub-path: the shop's own links (`/{shop}…`) and its sub-pages go under the vendor route; any other
        // path is redirected to setnayan.com (final check A1-124, `lib/custom-domain-shop-path.ts`).
        const internalShopPath = customDomainShopPath(target, pathname);
        if (internalShopPath) {
          rewrite.pathname = internalShopPath;
          return NextResponse.rewrite(rewrite);
        }
        // 🔒 Anything else (sign-in, the dashboard, another shop) goes to Setnayan's own address: it is never served
        // under a domain the supplier controls.
        return NextResponse.redirect(setnayanAddressFor(pathname, request.nextUrl.search), 307);
      }
      // User sub-path → the event subtree lives at the bare root (this mirrors
      // the /u/{user}/{event} → /{event} strip, which a rewrite can't re-trigger).
      // Leave pathname as-is and fall through to normal routing so
      // e.g. sny.maria.com/aira-boy/welcome resolves at app/[slug]/welcome.
    }
  }

  // User-profile event nesting · `/u/{userSlug}/{eventSlug}[/rest]` → internal
  // rewrite to `/{eventSlug}[/rest]` so the existing event route SUBTREE (the
  // landing page + its 12 subroutes: hub, recap, welcome, venue, invite,
  // find-my-table, find-seat, seat, seat/claim, redeem, live-wall, sign-out)
  // renders under the pretty nested URL WITHOUT duplicating any of those routes.
  // This mirrors the vendor-subdomain rewrite pattern directly above.
  //
  // Bare `/u/{userSlug}` (no event segment) is NOT rewritten — it falls through
  // to the real profile page at app/u/[userSlug]/page.tsx.
  //
  // Additive: the bare-root event URLs (`/{eventSlug}[/rest]`, still on printed
  // QR codes) keep resolving in parallel. The QR/link cutover to `/u/` and the
  // bare-root→`/u/` permanent redirect land in a later PR, behind a flag.
  // ⚠ NOT every 3-segment /u/ path is a nested event. This used to rewrite on
  // segment COUNT alone, which ate the chapter route (`/u/{slug}/c/{id}`) and
  // made a storyteller's own story page 404 — it had NEVER been reachable in
  // prod. `userNestingRewritePath` owns the decision and returns null for a real
  // /u subtree; see lib/u-nesting.ts.
  // 🔗 THE ADDRESS MOVE — EVENTS (owner 2026-11-15 · specs DECISION_LOG d7910b5d · lib/u-nesting.ts). While the
  // cutover switch is on (the owner's to flip, `NEXT_PUBLIC_U_NESTING_CUTOVER`), an event lives at
  // `/{username}/{event}` with no `/u/`, and the person's page at `/{username}`:
  //   · the old `/u/{username}[/rest]` 308s to `/{username}[/rest]` (it was never on, so nothing printed carries it);
  //   · `/{username}/c/{id}` (a chapter) renders from its route at `/u/{username}/c/{id}`;
  //   · `/{username}/{event}[/rest]` renders from the event's route tree at `/{event}[/rest]`, marked as nested so
  //     the page does not bounce it back, and named with the owner it was asked under so the page can send a wrong
  //     or renamed owner to the real address. A guest's or a stranger's open of the event's own page is answered
  //     from the cached Event Hub exactly as `/{event}` was (the event-day load rule — EV1).
  // The bare `/{event}` itself is forwarded by the page (it knows the creator); `/{event}/{rest}` by the event's
  // layout. Switch off → everything below the `else` is exactly what ran before.
  if (isUserNestingCutoverEnabled()) {
    const reservedWord = (w: string) => RESERVED_SLUGS.has(w);
    if (request.method === 'GET' || request.method === 'HEAD') {
      const unprefixed = legacyUserPrefixRedirect(pathname);
      if (unprefixed) return NextResponse.redirect(new URL(`${unprefixed}${search}`, request.url), 308);
    }
    const chapter = bareChapterRewrite(pathname, reservedWord);
    if (chapter) {
      const rewrite = request.nextUrl.clone();
      rewrite.pathname = chapter;
      return NextResponse.rewrite(rewrite);
    }
    const nestedEvent = bareNestingRewrite(pathname, reservedWord);
    if (nestedEvent) {
      if (process.env.HUB_VIEW_LAB_DIRECT !== '1') {
        const hubView = await hubViewRewritePath(request, fetch, { pathname: nestedEvent.eventPath });
        if (hubView) {
          const rewrite = request.nextUrl.clone();
          rewrite.pathname = hubView;
          for (const k of [...rewrite.searchParams.keys()]) if (k !== '_rsc') rewrite.searchParams.delete(k);
          return NextResponse.rewrite(rewrite);
        }
      }
      const rewrite = request.nextUrl.clone();
      rewrite.pathname = nestedEvent.eventPath;
      const requestHeaders = new Headers(request.headers);
      requestHeaders.set('x-sn-u-nesting', '1');
      requestHeaders.set('x-sn-u-owner', nestedEvent.owner.toLowerCase());
      return NextResponse.rewrite(rewrite, { request: { headers: requestHeaders } });
    }
  } else if (pathname.startsWith('/u/')) {
    const nested = userNestingRewritePath(pathname);
    if (nested) {
      const rewrite = request.nextUrl.clone();
      rewrite.pathname = nested;
      // PR6 loop-break: mark that this render arrived via the nested /u/ URL so
      // the event dispatcher (app/[slug]/page.tsx) does NOT re-redirect it back
      // to /u/ under the cutover flag — that would loop /u/a/b → /b → /u/a/b.
      // This is a REQUEST header (forwarded to the render), invisible to the
      // browser; a spoofed value only opts the request out of the canonical
      // redirect (renders at bare root — the safe default), so it's harmless.
      const requestHeaders = new Headers(request.headers);
      requestHeaders.set('x-sn-u-nesting', '1');
      return NextResponse.rewrite(rewrite, { request: { headers: requestHeaders } });
    }
  }

  // 🔗 THE ADDRESS MOVE — SHOPS (owner 2026-11-15 · specs DECISION_LOG d7910b5d · lib/shop-address.ts).
  // A shop lives at `/{shop}`. The old `/v/{shop}` (and its dates / booth / review / guest-review pages) answer with a
  // 308 (permanent — ADDRESS_MOVE_MAP_2026-11-15 "`/v/{shop}[/rest]` → `/{shop}[/rest]` · 308"). Reads only: a POST (a
  // Server Action posted from an old page) must never be redirected — a 308 would replay it at the new address. The internal cached copy (`/v/{shop}/cached`) and any
  // other `/v/` sub-page are left alone. The subdomain and custom-domain rewrites above target `/v/` internally and
  // never reach this line (a rewrite does not re-run the middleware).
  if ((request.method === 'GET' || request.method === 'HEAD') && pathname.startsWith('/v/')) {
    const bare = legacyShopRedirect(pathname);
    if (bare) return NextResponse.redirect(new URL(`${bare}${search}`, request.url), 308);
  }
  // `/vendor-invite/{shop}` → `/{shop}/invite`, 308 (permanent): it is printed on the shop's QR codes. Reads only, like
  // the `/v/` forward above — a 308 preserves the method, so an unguarded one would replay a POST at the new address.
  if ((request.method === 'GET' || request.method === 'HEAD') && pathname.startsWith('/vendor-invite/')) {
    const invite = legacyShopInviteRedirect(pathname);
    if (invite) return NextResponse.redirect(new URL(`${invite}${search}`, request.url), 308);
  }
  // `/{shop}/dates` (and booth / review / guest-review) render from the route files at `/v/{shop}/…`. No event has a
  // sub-page by these names, and a word that is not a shop 404s there exactly as `/v/{word}/dates` always did.
  {
    const sub = shopSubPageRewrite(pathname, (w) => RESERVED_SLUGS.has(w));
    if (sub) {
      const rewrite = request.nextUrl.clone();
      rewrite.pathname = sub;
      return NextResponse.rewrite(rewrite);
    }
  }

  // /vendors/* → /explore rename (permanent · owner directive 2026-06-14). The
  // public marketplace moved from /vendors/* to /explore; redirect the old
  // marketplace SUBPATHS (with query strings) so bookmarks, shared links, and
  // search equity carry over. 308 = permanent + method-preserving, matching the
  // legacy /services → /add-ons precedent below. Runs AFTER the vendor-
  // subdomain rewrite so slug.setnayan.com still resolves to /v/{slug}; the
  // /v/[slug] vendor PROFILE route is a different prefix and is untouched.
  //
  // ⚠ EXACT `/vendors` is DELIBERATELY EXCLUDED: it is the supplier page's OLD
  // address, and next.config.ts redirects() sends it (and `/for-vendors`) to
  // `/for-suppliers` with a 308 before this middleware runs (moved 2026-09-30,
  // owner DECISION_LOG 2026-09-29 "LANE 2 §2C"). Only the legacy marketplace
  // subpaths redirect to /explore here.
  //
  // 🔎 2026-11-12 — STRAIGHT TO DISCOVER, NOT VIA /explore. Find suppliers moved inside Discover (DECISION_LOG
  // "DISCOVER WITH SUPPLIERS — PROTOTYPE APPROVED") and `/explore` forwards to `/` itself, so these old addresses
  // go where `/explore` would send them in ONE hop (the drawing: "Point straight at / so nobody hops twice").
  if (pathname.startsWith('/vendors/')) {
    // /vendors/compare is still an un-wired orphan (its `ids` param was never
    // honored — Task #12). It used to land on /explore with the compare notice;
    // the notice is retired with /explore (the compare line says it), so it lands
    // on Discover. Query intentionally dropped.
    if (pathname === '/vendors/compare') {
      return NextResponse.redirect(new URL('/', request.url), 308);
    }
    const rest = pathname.slice('/vendors'.length); // '' | '/categories' | …
    const viaExplore = legacyRedirectTarget(`/explore${rest}`, search);
    return NextResponse.redirect(
      new URL(viaExplore ?? `/explore${rest}${search}`, request.url),
      308,
    );
  }

  // /explore/compare with no `ids` is not a comparison, and the page itself
  // `redirect()`s to /explore. But the page STREAMS (its `loading.tsx` commits
  // the 200 and the shell first), so that redirect arrived in-stream: the shell's
  // links had already started prefetching, then the page navigated away and
  // Safari logged every aborted prefetch ("Failed to fetch RSC payload … Load
  // failed" × 8 on the 2026-10-13 quality sweep, item 10). Answered here as a
  // real 307 before anything streams. With `ids`, the page decides as before.
  // 2026-11-12: to Discover's supplier view — `/explore` is no longer a page (it forwards to `/`).
  if (pathname === '/explore/compare' && !request.nextUrl.searchParams.get('ids')) {
    return NextResponse.redirect(new URL('/?browse=1', request.url), 307);
  }

  // Legacy /services → /add-ons. 308 (permanent + method-preserving) since
  // the rename is intentional and not coming back.
  const legacyMatch = pathname.match(LEGACY_SERVICES_RE);
  if (legacyMatch) {
    const eventId = legacyMatch[1];
    const rest = legacyMatch[2] ?? '';
    return NextResponse.redirect(
      new URL(`/dashboard/${eventId}/studio${rest}${search}`, request.url),
      308,
    );
  }

  // Legacy /add-ons → /studio (the 2026-06-19 Studio-URL rename). 308 permanent
  // + method-preserving; carries subpaths + query so old detail/QR links land.
  const addonsMatch = pathname.match(LEGACY_ADDONS_RE);
  if (addonsMatch) {
    const eventId = addonsMatch[1];
    const rest = addonsMatch[2] ?? '';
    return NextResponse.redirect(
      new URL(`/dashboard/${eventId}/studio${rest}${search}`, request.url),
      308,
    );
  }

  // Retired redirect-only PAGES that still forward (cleanup slice C1, 2026-10-02).
  // Each was a `page.tsx` whose only job was `redirect(...)` — a deployed route
  // each, against Vercel's 2,048-route cap. A middleware forward is not a route,
  // so the page is gone and the old URL (emails, bookmarks, stored notification
  // links, indexed URLs) still lands where the stub sent it. One map, one lookup:
  // lib/legacy-redirects.ts. 308, like the /services and /add-ons forwards above.
  // The full-page More Services (/suite, /studio) joined the map 2026-10-02
  // (owner, tracker d1) — they forward to the More menu on Home.
  // ➕ ADMIN REORG v7 (owner 17 Nov 2026): every old admin page address opens its merged page with the view
  // preselected, the visitor's query kept (an action's `?saved=1` still lands). 307, not 308: the reorganisation is
  // new, and a permanent redirect would be cached in browsers if a view ever moves again. `lib/admin/admin-pages.ts`.
  if (pathname.startsWith('/admin/')) {
    const merged = adminMergedForward(pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname, search);
    if (merged) return NextResponse.redirect(new URL(merged, request.url), 307);
  }

  // 📋 Each row carries its status: 308 for the older rows, 307 for the Phase 3 stub rows (consolidation, 8 Dec 2026) —
  // a stub page's `redirect()` was a 307, and the moved address answers exactly as it did.
  const retired = legacyRedirect(pathname, search);
  if (retired) {
    return NextResponse.redirect(new URL(retired.to, request.url), retired.status);
  }

  // 🚪 W1-B28: an unknown supplier-console page is a real, fast 404 — never the console's layout and loader answering 200
  // first (the rise slot's catch-all makes every /vendor-dashboard/* "match"). lib/supplier-console-routes.ts.
  if (isUnknownSupplierPage(pathname)) {
    const missing = request.nextUrl.clone();
    missing.pathname = SUPPLIER_PAGE_NOT_FOUND_REWRITE;
    missing.search = '';
    return NextResponse.rewrite(missing);
  }

  // Convenience: `setnayan.com/<event-uuid>/...` redirects to
  // `setnayan.com/dashboard/<event-uuid>/...`. Lets couples bookmark
  // short URLs and skip the /dashboard/ prefix when typing by hand.
  if (!pathname.startsWith('/dashboard/')) {
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length > 0 && UUID_RE.test(segments[0]!)) {
      const redirectUrl = new URL(
        `/dashboard${pathname}${search}`,
        request.url,
      );
      return NextResponse.redirect(redirectUrl);
    }
  }

  // 🗄 THE CACHED EVENT HUB (EV1 · owner 2026-10-28: "Our priority is not crash any event hub most specially during
  // their event"). Its own address is never served to the outside — only this rewrite reaches it.
  // (A LAB build may ask it directly — `HUB_VIEW_LAB_DIRECT=1`, never set on Vercel — to show the copy being served the
  // way Vercel's edge serves it after this rewrite; `next start` hands the route its ORIGINAL url, so a rewrite there
  // always renders. See scripts/load-test-event-day.mjs.)
  if (isHubViewPath(pathname) && process.env.HUB_VIEW_LAB_DIRECT !== '1') return new NextResponse('Not found', { status: 404 });
  // A guest's or a stranger's `/{slug}` — no session, no host preview, no one-shot flash — is answered from the copy
  // cached for THEIR key (lib/hub-view-route.ts); everyone else falls through to the live render below. Such a request
  // carries no Supabase session, so the session check that ran first (`sessionFirst`) cost it nothing and set nothing.
  const hubView = await hubViewRewritePath(request);
  if (hubView) {
    const rewrite = request.nextUrl.clone();
    rewrite.pathname = hubView;
    for (const k of [...rewrite.searchParams.keys()]) if (k !== '_rsc') rewrite.searchParams.delete(k);
    return NextResponse.rewrite(rewrite);
  }

  // ⚡ THE CACHED SHOP PAGE (speed, 2026-11-10 · lib/shop-view.ts) — the same two steps for `/v/{slug}`: its own
  // address is never served to the outside, and a stranger's open (no session, no demo cookie, no native shell, no
  // query the page reads) is answered from the shop's cached copy. No database question here: the copy itself answers
  // 404 / forward / the page, exactly as the live render would for a stranger. ⏻ `SHOP_CACHE_DISABLED=1` → all live.
  if (isShopViewPath(pathname) && process.env.HUB_VIEW_LAB_DIRECT !== '1') return new NextResponse('Not found', { status: 404 });
  const shopView = envFlagEnabled(process.env.SHOP_CACHE_DISABLED)
    ? null
    : shopRequestShape({
        method: request.method,
        pathname,
        searchParams: request.nextUrl.searchParams,
        cookieNames: request.cookies.getAll().map((c) => c.name),
        clientTypeCookie: request.cookies.get(STORE_SHELL_CLIENT_TYPE_COOKIE)?.value ?? null,
        userAgent: request.headers.get('user-agent'),
        isServerAction: request.headers.has('next-action'),
      });
  if (shopView) {
    const rewrite = request.nextUrl.clone();
    rewrite.pathname = `/v/${shopView.slug}/${SHOP_VIEW_SEGMENT}`;
    for (const k of [...rewrite.searchParams.keys()]) if (k !== '_rsc') rewrite.searchParams.delete(k);
    return NextResponse.rewrite(rewrite);
  }

  // 🔗 THE ADDRESS MOVE (owner 2026-11-15 · lib/shop-address.ts) — a shop lives at `/{shop}` now, so a stranger's
  // bare shop address is answered from the same cached copy — but ONLY when the word is clearly NOT an event (the
  // stamp read just above came back clean and empty). An event's word never takes this branch; an uncertain read
  // takes the live render, which decides event / forward / shop as it always has.
  if (!envFlagEnabled(process.env.SHOP_CACHE_DISABLED) && /^\/[a-z0-9][a-z0-9-]{0,62}\/?$/i.test(pathname)) {
    const bareShop = shopRequestShape({
      method: request.method,
      pathname: `/v${pathname}`,
      searchParams: request.nextUrl.searchParams,
      cookieNames: request.cookies.getAll().map((c) => c.name),
      clientTypeCookie: request.cookies.get(STORE_SHELL_CLIENT_TYPE_COOKIE)?.value ?? null,
      userAgent: request.headers.get('user-agent'),
      isServerAction: request.headers.has('next-action'),
    });
    if (bareShop && (await bareWordIsNoEvent(request))) {
      // 🔗 Under the events cutover a word that is no event may be a PERSON: their page is `/{username}`.
      if (isUserNestingCutoverEnabled() && (await bareWordIsPerson(bareShop.slug))) {
        const rewrite = request.nextUrl.clone();
        rewrite.pathname = `/u/${bareShop.slug}`;
        return NextResponse.rewrite(rewrite);
      }
      const rewrite = request.nextUrl.clone();
      rewrite.pathname = `/v/${bareShop.slug}/${SHOP_VIEW_SEGMENT}`;
      for (const k of [...rewrite.searchParams.keys()]) if (k !== '_rsc') rewrite.searchParams.delete(k);
      return NextResponse.rewrite(rewrite);
    }
  }

  // The session was checked BEFORE any routing (`sessionFirst` in `middleware` above), and a request that owes its
  // two-step code never got here. `response` is that check's own response: the main path answers with it.
  const { response, user } = session;
  const appDoor = request.headers.get(DOOR_HEADER);

  // Demo-mode URL flag bootstrap (PR brief 2026-05-22 · CLAUDE.md row
  // 458 follow-on). `?demo=1` from any admin page sets the cookie and
  // redirects without the param so the URL doesn't stay noisy. `?demo=0`
  // clears the cookie. Non-admin sessions silently ignore the enable
  // signal — the cookie never gets set — but anyone can clear via
  // `?demo=0` (no harm if it wasn't set).
  //
  // The admin check requires a Supabase profile lookup. To avoid paying
  // for that on every request, we only run it when the query param is
  // actually present.
  const demoFlag = detectDemoModeUrlFlag(request);
  if (demoFlag) {
    const cleanUrl = stripDemoModeQueryParam(request.nextUrl);
    const redirect = NextResponse.redirect(cleanUrl, 302);

    if (demoFlag === 'enable') {
      // Only honor the enable signal if the request carries an
      // authenticated admin session. The profile lookup runs at most
      // once per URL-flag toggle — not on every request — so the
      // amortized cost is essentially zero.
      if (!user) {
        // Anonymous visitor hit `?demo=1`. Strip the param and move
        // on; cookie stays unset.
        return redirect;
      }
      // Build a short-lived Supabase client that doesn't mutate
      // session cookies (we already updated them via updateSession
      // above). We only need a read of the `users` row.
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll() {
              // No-op: we don't want to overwrite the session cookies
              // the parent `updateSession` already set. Required by
              // the createServerClient API contract.
            },
          },
        },
      );
      const { data: profile } = await supabase
        .from('users')
        .select('account_type, is_internal, is_team_member')
        .eq('user_id', user.id)
        .maybeSingle();

      if (isAdminProfile(profile)) {
        redirect.cookies.set({
          name: DEMO_MODE_COOKIE_NAME,
          value: '1',
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          path: '/',
          maxAge: DEMO_MODE_COOKIE_MAX_AGE_S,
        });
      }
      // Non-admin? Silently strip the param without setting the
      // cookie. No telemetry, no error response — keeps demo-mode
      // existence non-discoverable.
      return redirect;
    }

    // demoFlag === 'disable' — anyone can clear. Belt-and-suspenders:
    // even an anonymous visitor sending `?demo=0` shouldn't see a
    // demo cookie linger from a previous admin session.
    redirect.cookies.set({
      name: DEMO_MODE_COOKIE_NAME,
      value: '',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
    return redirect;
  }

  // 🔒 STORE SHELL SHOWS NO PAID DIGITAL FEATURE. App Review 2026-06-30
  // rejected build 1.0 (1) under Guideline 3.1.1 / 3.1.3(b) even though the
  // in-app checkout was already hidden on native: a feature bought on the web
  // still WORKED in the app, and Apple requires such content to be purchasable
  // by IAP too. Until IAP ships (v1.1), the Capacitor shell — and ONLY the
  // Capacitor shell; the desktop .dmg is not store-distributed and is excluded
  // by the predicate — is sent to a plain "not in the app" page whenever it
  // reaches a paid feature's home or a purchase route. The Studio hub filters
  // its own grid; this catches deep links, notifications and dashboard tiles.
  // 307 — the route stays live on the web and the target is not permanent, so
  // nothing should cache it. Held by lib/store-shell.test.ts.
  // 🍎 Version 1.1: where Apple sells in this app (`iapAvailable` — the store
  // shell, a StoreKit build announcing `SetnayanIAP/2`+ (1.1 — never build 5's `/1`), the owner's switch),
  // the Papic and Live Watch control pages open (`IAP_OPENED_ROUTE` in
  // lib/store-shell.ts). Any one of the three missing → refused exactly as before.
  if (isStoreShellWebOnlyPath(pathname)) {
    const ua = request.headers.get('user-agent');
    const storeShell = isStoreShellSignals(ua, request.cookies.get(STORE_SHELL_CLIENT_TYPE_COOKIE)?.value);
    if (
      storeShell &&
      isStoreShellWebOnlyPath(pathname, iapAvailable({ storeShell, userAgent: ua, enabled: isAppleIapEnabled() }))
    ) {
      return NextResponse.redirect(new URL(STORE_SHELL_WEB_ONLY_PATH, request.url), 307);
    }
  }

  // 📲 THE APPS OPEN ON SIGN-IN FOR ANYONE SIGNED OUT (owner 2 Dec 2026, Q10 of "MY HOME SIMPLER: YES TO ALL 10").
  // A signed-out PAGE OPEN of `/` from the phone or desktop app → /login. The website, a signed-in person, a tap inside
  // the app and the sign-in card's ✕ (Discover at `DISCOVER_FROM_SIGN_IN_HREF`) are untouched. The rule: lib/app-login-first.ts.
  const loginFirst = appLoginFirstRedirect({
    method: request.method,
    pathname,
    searchParams: request.nextUrl.searchParams,
    userAgent: request.headers.get('user-agent'),
    clientType: request.cookies.get(STORE_SHELL_CLIENT_TYPE_COOKIE)?.value,
    // A session cookie that still holds a session counts too: a refresh the auth server could not answer must not
    // throw a signed-in person out to the sign-in card (a refused refresh leaves the cookie EMPTY — not counted).
    signedIn: Boolean(user) || request.cookies.getAll().some(isLiveSessionCookie),
    door: Boolean(appDoor),
    headers: request.headers,
  });
  if (loginFirst) {
    const to = NextResponse.redirect(new URL(loginFirst, request.url), 307);
    for (const c of response.cookies.getAll()) to.cookies.set(c);
    return to;
  }

  /*
    A SIGNED-IN VISITOR MAY SEE THE FRONT DOOR. The bounce that stood here —
    `if (user && pathname === '/') redirect('/dashboard')` — is removed.

    Owner 2026-08-13, after the login fix still did not do it: "still directed
    here". It could not have. #4424 fixed where a SIGN-IN sends you, and this
    line sent you away again on the very next request — and on every later
    visit to `/` for as long as you stayed signed in. A member could never see
    the front door at all.

    ⚠ IT ALSO MADE FINISHED WORK UNREACHABLE. front-door-shell.tsx carries four
    `account.signedIn` branches — My Home with Events + Alaala, the Marketplace
    group, the account cluster. None of them could ever render.

    🔑 AND ITS OWN JUSTIFICATION HAD ALREADY EXPIRED. It existed to keep `/`
    "fully static … edge-cache speed" while `/` was the marketing homepage that
    "does not read the session at all". The front door reads the session by
    construction — app/page.tsx says so itself: `cookies()` is reached inside
    <FrontDoor>, "with the flag on, this route renders per-request". The flag is
    on and the front door is live, so the redirect was protecting a static
    render that no longer exists. It cost the seam and bought nothing.

    ⏭ The performance follow-up app/page.tsx already names stands, and is now
    the real lever: if per-request rendering proves expensive under traffic,
    cache the feed reads behind `unstable_cache` so only the session lookup is
    per-request. That is a caching decision, not a reason to eject members from
    the page.

    Other auth-sensitive routes (`/login`, `/signup`) keep their page-level
    logic — those flows have intentional signed-in render paths.
  */

  return response;
}

export const config = {
  // Skip middleware on static assets, PWA assets, the health probe, and the
  // .well-known deep-link association files (assetlinks.json /
  // apple-app-site-association — must serve as plain 200 application/json with
  // no auth redirect or subdomain rewrite, or App Links / Universal Links
  // verification fails).
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|icon-.*\\.svg|health|\\.well-known|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
