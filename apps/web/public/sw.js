// Setnayan service worker — route-scoped Workbox-equivalent semantics.
//
// Implements the asset layer half of the Caching & Offline Strategy spec
// (02_Specifications/Caching_and_Offline_Strategy.md § 3.2). Hand-rolled on
// the raw Cache + Fetch APIs; no Workbox bundle.
//
// Caches (each with its own LRU + max-age expiration · suffixed by VERSION):
//   - setnayan-images-v2   CacheFirst        500 entries, 30-day max-age
//   - setnayan-static-v2   StaleWhileReval.  100 entries,  7-day max-age
//                          (only NON-content-hashed scripts/styles now — e.g.
//                          the per-build /_next/static/<buildId>/ manifests)
//   - setnayan-fonts-v2    CacheFirst         20 entries,  1-year max-age
//
// …plus ONE cache that is deliberately NOT suffixed by VERSION:
//   - setnayan-static-immutable-v1  CacheFirst  1500 entries / 100 MB budget,
//                          pruned when not requested for 30 days
//   Holds Next's content-hashed build files (/_next/static/chunks|css|media/).
//   See "KEEP THE CODE ON THE PHONE" just below.
//
// KEEP THE CODE ON THE PHONE (DECISION_LOG 2026-10-02 "A HOST'S WHOLE APP
// LOADS ONCE, IN THE BACKGROUND… AND STAYS ON THE PHONE", part 2). Before this,
// every deploy (~6 a day) changed VERSION, and `activate` deleted every cache
// not in KNOWN_CACHES — so ALL cached code was thrown away and a returning host
// re-downloaded the whole app. And the browser's own HTTP cache could not
// help either: every asset URL carries Vercel's `?dpl=<deployment>` skew
// parameter, which changes per deploy, so the HTTP cache missed too.
//   A file under /_next/static/chunks|css|media/ is named by a hash of its own
//   bytes (Next serves it `public, max-age=31536000, immutable`). The same name
//   can never mean different bytes, so a file that did not change between two
//   deploys is the SAME file — it is safe to keep forever, keyed by its path
//   alone (the `?dpl=` query is dropped from the key). A file that DID change
//   gets a new name, which the new deploy's HTML asks for, so it can never be
//   served stale. That is why this cache survives deploys while everything
//   that is NOT content-hashed (shell, offline page, the per-build manifests,
//   non-hashed files) keeps the per-deploy wipe below —
//   the 2026-06-14 "stale shell after deploy" bug class stays dead.
//   Bump the `-v1` suffix BY HAND only if the key format or what this cache
//   holds changes; never tie it to VERSION.
//
// Preserves the existing exclusions (/auth/, /api/, /health, cross-origin,
// non-GET). App-shell navigations (dashboard / login / auth / marketing) are
// intentionally NOT intercepted — see the `fetch` handler's trailing comment
// for why (Safari "Service Worker context closed" navigation crash). Only the
// viewer's OWN saved pages are served offline (THE SAVED COPY, below) — since
// 24 Nov 2026 (R18) that includes every Event Hub page a guest can open.
//
// Listens for `{ type: 'CACHE_BUST' }` postMessages to drop every cache —
// used by the schema-buster pattern when NEXT_PUBLIC_CACHE_BUSTER bumps. That
// includes the deploy-surviving immutable cache: a bust is the escape hatch.
//
// CACHE VERSION — STAMPED PER DEPLOY (no more manual bumps). The build step
// `scripts/stamp-sw.mjs` rewrites the `const VERSION = '…'` line below to the
// deploy's VERCEL_GIT_COMMIT_SHA (wired into apps/web `package.json` "build").
// Because every deploy changes the sw.js bytes, the browser's own SW-update
// check — which re-fetches `/sw.js` (served `no-cache`, see next.config.ts) and
// byte-compares the script — installs the new worker. `install` calls
// skipWaiting() and `activate` deletes every cache NOT in KNOWN_CACHES +
// clients.claim(), so the prior deploy's shell/static/image caches are evicted
// and fresh assets land within one navigation. (The one exception is the
// content-hashed IMMUTABLE_CACHE, whose name does not contain VERSION — see
// "KEEP THE CODE ON THE PHONE" above.) This kills the
// "returning users see the previous build's shell/JS for one load after a
// deploy" class of bug (the 2026-06-14 stale old-chrome shell was its last
// instance, then patched by a one-time v3→v4 bump).
//
// The literal below is the DEV / local fallback (a build with no
// VERCEL_GIT_COMMIT_SHA leaves it untouched) AND the human-readable
// version-history anchor. Keep the exact `const VERSION = '…';` shape — the
// stamp script's regex targets it and fails the build if it can't find it.
//   v1 -> v2: 2026-05-31 brand-logo + app-icon swap (gold S/Y monogram).
//   v2 -> v3: 2026-06-11 compliance/push-offline — Web Push handlers, a static
//             offline.html shell fallback, + a day-of guest SWR cache.
//   v3 -> v4: 2026-06-14 dashboard chrome retirement (legacy cream shell gone).
//   v4 -> per-deploy SHA: 2026-06-14 bytes now auto-stamp every build, so this
//             stale-after-deploy class of bug can't recur.

const VERSION = 'v4';
const SHELL_CACHE = `setnayan-${VERSION}`;
const IMAGE_CACHE = `setnayan-images-${VERSION}`;
const STATIC_CACHE = `setnayan-static-${VERSION}`;
const FONT_CACHE = `setnayan-fonts-${VERSION}`;
// 📶 There is no day-of cache any more (R18, 24 Nov 2026). `setnayan-dayof-${VERSION}` kept every guest page anybody
// opened, one copy per address for whoever opened it last — and every deploy (it carried VERSION) erased a guest's
// saved hub. A guest's Event Hub pages are now in the viewer's OWN saved copy (OFFLINE_PAGES_CACHE, below), which a
// deploy never erases; an older phone's day-of cache is deleted by `activate` (it is not in KNOWN_CACHES).
// 📖 Help answers kept for a person with no signal (final check A1-166): network-first, the last copy offline.
const HELP_CACHE = `setnayan-help-${VERSION}`;
// Content-hashed build files. NOT suffixed by VERSION — survives deploys (see
// "KEEP THE CODE ON THE PHONE" in the header). Never derive this from VERSION.
const IMMUTABLE_CACHE = 'setnayan-static-immutable-v1';
// The viewer's OWN saved event pages for a no-signal venue (EV3 — see "THE SAVED COPY FOR A NO-SIGNAL VENUE" below).
// NOT suffixed by VERSION either: a deploy on the morning of the event must not erase the copy a coordinator saved
// the night before. It never answers an online navigation (network-first), so it cannot serve a stale shell to anyone
// with signal; its old page asks for old content-hashed code, which IMMUTABLE_CACHE keeps across deploys.
const OFFLINE_PAGES_CACHE = 'setnayan-offline-pages-v1';

const KNOWN_CACHES = [
  SHELL_CACHE,
  IMAGE_CACHE,
  STATIC_CACHE,
  FONT_CACHE,
  HELP_CACHE,
  IMMUTABLE_CACHE,
  OFFLINE_PAGES_CACHE,
];

// A Next build file whose NAME is a hash of its bytes: under chunks/, css/ or
// media/, with a hex content hash (webpack's [contenthash] / Next's media
// [hash]) in its file name — e.g. chunks/webpack-9041524f5488b3f7.js,
// css/c627faead13e2e1f.css, media/313510e2713fb214-s.p.woff2. The per-build
// /_next/static/<buildId>/_buildManifest.js + _ssgManifest.js are NOT matched
// (their name is fixed, their bytes change per build) and stay per-deploy.
// A file under these folders WITHOUT a hash in its name is not matched either.
const IMMUTABLE_PATH = /^\/_next\/static\/(?:chunks|css|media)\/(?:[^/]+\/)*[^/]*[0-9a-f]{8,}[^/]*$/i;

function isImmutableBuildFile(url) {
  return url.host === self.location.host && IMMUTABLE_PATH.test(url.pathname);
}

// The cache key is the path alone: Vercel appends `?dpl=<deployment>` to every
// asset URL and it changes per deploy, but a content-hashed name already pins
// the bytes — keeping the query in the key would re-download every unchanged
// file after every deploy, which is the whole problem this cache solves.
function immutableKey(url) {
  return url.origin + url.pathname;
}

// Sized from a production build (2026-10-02): the host app + the Maker + the
// supplier app (/dashboard + /site-editor + /vendor-dashboard, with every lazy
// chunk) is ~570 files / ~11 MB; the WHOLE build is 1,181 files / ~20 MB (26 Dec 2026: 1,769 files / 44 MB, fonts and
// styles included; a guest's saved Hub is ~106 files / ~4 MB, so two builds of it are under a tenth of either cap). So
// 1,500 entries / 100 MB holds every page of the app plus a few deploys' worth
// of replaced files. Evicted least-recently-requested first when EITHER cap is
// passed, and what a saved page needs last of all; anything else not requested for 30 days is pruned regardless.
const IMMUTABLE_LIMITS = {
  maxEntries: 1500,
  maxBytes: 100 * 1024 * 1024,
  maxAgeMs: 30 * 24 * 60 * 60 * 1000, // 30 days since last requested
};

const SHELL_ASSETS = [
  // NOTE: '/' is intentionally NOT precached. The homepage is force-dynamic and
  // never edge-cached, so precaching it on SW install fired a second full-TTFB
  // fetch of '/' right after first load — pure waste. Offline navigation still
  // falls back to the static '/offline.html' below. (Perf sweep 2026-07-02,
  // finding #26.)
  '/manifest.json',
  '/icon-192.svg',
  '/icon-512.svg',
  // The mark in every page's header. A page kept for no signal may be opened before the picture itself was kept.
  '/brand/setnayan-mark.svg',
  '/offline.html',
];

// A navigation that WRITES OR CLEARS THE GUEST PASS — a personal link
// (`?invite=`), its redeem, a seat claim, a Papic hand-off, a sign-out. Left to
// the browser, never answered from here: the pass must be what the route just
// wrote, the same on a phone with this worker installed as on one without it
// (owner's live test 2026-10-02: a personal link opened the Event Hub on the
// host's long-used phone only). A COPY of `isGuestPassHop` in
// lib/guest-pass-hop.ts — this file cannot import it — and
// lib/guest-pass-hop.test.ts runs both over one table and fails if they differ.
function isGuestPassHop(url) {
  if ((url.searchParams.get('invite') || '').trim()) return true;
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length === 0) return false;
  if (url.pathname === '/auth/sign-out') return true;
  if (segments[0] === 'papic' && segments[1] === 'me' && segments[3] === 'session') return true;
  if (segments.length >= 2 && (segments[1] === 'redeem' || segments[1] === 'sign-out')) return true;
  if (segments[1] === 'seat' && segments[2] === 'claim') return true;
  return false;
}

// ---------------------------------------------------------------------------
// THE MAKER ASKS ONCE (2026-10-12; owner: "the key was to lessen the requests").
// Measured on a real event, 77 seconds in the Event Hub Maker: the guest page —
// a full server render, 31–34 database calls — was rendered about 22 times, and
// after EVERY canvas load one more request arrived for the BARE page
// (`/<slug>`, no `phase`, no `editor`; `referer: /sw.js`, `sec-fetch-mode:
// no-cors`). That request is made HERE, by the `PRELOAD_ASSETS` branch of the
// `message` listener: the guest page mounts `GuestPreload` in every render —
// the Maker's canvas included — which asks this worker to keep `/<slug>` for
// offline, and the worker fetches it. For a guest that is the point. For the
// Maker's canvas it is one wasted render per warm-up and per press.
//
// A page the HOST's app asks for is therefore the browser's alone: this worker
// makes no request of its own for it, answers nothing, and keeps no copy —
//   (a) a page address that is a host canvas or preview: `editor=1`, or any
//       `phase` query (`?phase=` is the host's preview of a stage; a guest's
//       address never carries it);
//   (b) a page asked for FROM the host's app — the referrer is a document
//       under /dashboard/ or /site-editor/, or is itself (a);
//   (c) a page loaded into a frame. The guest page may only be framed by this
//       origin (`frame-ancestors 'self'`), so a framed page is always one of
//       our own surfaces — the Maker's canvas, a style or theme miniature —
//       never a guest's visit.
// A guest's own visit (a top-level navigation to `/<slug>`, and the preload its
// page then asks for) is exactly as before. Code, images and fonts are cached
// as before for everyone — those cost the server nothing and save requests.
// `app/sw-the-maker-asks-once.test.ts` counts the requests for each case.
// ---------------------------------------------------------------------------
function isHostCanvasUrl(url) {
  return url.searchParams.get('editor') === '1' || url.searchParams.has('phase');
}

function sameOriginUrl(href) {
  if (!href || typeof href !== 'string') return null;
  try {
    const url = new URL(href, self.location.origin);
    return url.host === self.location.host ? url : null;
  } catch {
    return null;
  }
}

function isHostAppDocument(url) {
  return url.pathname.startsWith('/dashboard/') || url.pathname.startsWith('/site-editor/');
}

// A NAVIGATION the host's app makes — (a), (b) or (c) above.
function isHostAppNavigation(request, url) {
  if (isHostCanvasUrl(url)) return true;
  const destination = request.destination;
  if (destination === 'iframe' || destination === 'frame' || destination === 'embed' || destination === 'object') {
    return true;
  }
  const from = sameOriginUrl(request.referrer);
  return !!from && (isHostAppDocument(from) || isHostCanvasUrl(from));
}

// The page that SENT a message is a host canvas, a host preview, or framed:
// what it asks to be kept for offline is never fetched. `client` is the
// message's `source` (absent → not one of these, as before).
function isHostCanvasClient(client) {
  if (!client) return false;
  if (client.frameType === 'nested') return true;
  const at = sameOriginUrl(client.url);
  return !!at && isHostCanvasUrl(at);
}

// ---------------------------------------------------------------------------
// A GUEST'S OWN VISIT IS ONE RENDER — AND A GUEST PAGE IS KEPT IN ONE PLACE ONLY (2026-10-12; R18, 2026-11-24).
// The guest page used to ask the worker to keep its own address for offline (`GuestPreload` posted `/<slug>`), and the
// worker fetched it into IMAGE_CACHE — a second full server render, and a second copy of the guest's page for
// whoever opened it last. A guest's Event Hub pages now live in the viewer's OWN saved copy alone (THE SAVED COPY,
// below): the preload never fetches or keeps a guest page (`isGuestPageUrl`), only the icons and the manifest.
// ---------------------------------------------------------------------------
function isGuestPageUrl(href) {
  const at = sameOriginUrl(href);
  return Boolean(at && guestHubAddress(at.pathname));
}

// Every top-level app route — a first segment that is NEVER a couple's guest slug. This list is generated from the
// top-level directories under `apps/web/app/` (private `_dirs`, `(route-groups)` and `[dynamic]` segments excluded —
// see `app/sw-reserved-routes.test.ts`, which fails if this drifts from what `app/` actually contains). Add the new
// route's segment here and let the guard confirm it matches. (owner 2026-06-19: /monogram — and other public pages —
// were mistaken for a guest slug and stale-cached, so the Vector Studio served an old build that hung on "Loading the
// typeface…".) The saved guest pages ("THE SAVED COPY" below, `guestHubAddress`) and the guest sign-out ask it.
const RESERVED = new Set([
  '3d_plan',
  'about',
  'acceptable-use',
  'admin',
  'alaala',
  'api',
  'articles',
  'auth',
  'budget',
  'claim',
  'cookies',
  'creators',
  'dashboard',
  'demo-capture',
  'dev',
  'download',
  'explore',
  'favicon.ico',
  'features',
  'for-coordinators',
  'for-suppliers',
  'forgot-password',
  'guest-list',
  'health',
  'help',
  'host',
  'i',
  'indexnow-key.txt',
  'join',
  'live',
  'llms.txt',
  'login',
  'marketplace',
  'mood-board',
  'onboarding',
  'open-shop',
  'our-story',
  'pa3d',
  'pakanta',
  'palogo',
  'panood',
  'papic',
  'pawebsite',
  'pay',
  'pricing',
  'privacy',
  'proposals',
  'realstories',
  'receipts',
  'refunds',
  'reset-password',
  'samahan',
  'sample',
  'schedule',
  'seat-plan',
  'setnayan-ai',
  'signup',
  'site-editor',
  'start',
  'suppliers',
  'sitemap-features.xml',
  'sitemap-help.xml',
  'sitemap-static.xml',
  'sitemap-suppliers.xml',
  'sitemap-vendors.xml',
  'sitemap-weddings.xml',
  'sitemap-articles.xml',
  'sitemap.xml',
  'terms',
  'tl',
  'tour',
  'u',
  'v',
  'vendor',
  'vendor-dashboard',
  'vendor-invite',
  'wall',
  'web-only',
]);

// 📖 HELP, READ-ONLY OFFLINE (final check A1-166, 25 Nov 2026). The help answers are fixed text a guest or supplier
// needs most where the signal is worst ("what if the venue has no signal"). With no signal they used to get the
// browser's blank error. `/help` and the pages under it are fetched network-first and the last copy is kept; offline,
// the copy (or Setnayan's own offline page) answers. Only GET navigations; a `?error=` / `?submitted=` answer page is
// never kept.
function isHelpNavigation(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname !== '/help' && !url.pathname.startsWith('/help/')) return false;
  if (url.searchParams.has('error') || url.searchParams.has('submitted')) return false;
  return true;
}

// LRU + max-age caps per asset class. Soft splits per spec § 2 — whichever
// layer fills first triggers eviction inside that layer, no cross-layer
// borrowing.
const EXPIRATION = {
  [IMAGE_CACHE]: {
    maxEntries: 500,
    maxAgeMs: 30 * 24 * 60 * 60 * 1000, // 30 days
  },
  [STATIC_CACHE]: {
    maxEntries: 100,
    maxAgeMs: 7 * 24 * 60 * 60 * 1000, // 7 days
  },
  [FONT_CACHE]: {
    maxEntries: 20,
    maxAgeMs: 365 * 24 * 60 * 60 * 1000, // 1 year
  },
  [HELP_CACHE]: {
    maxEntries: 40, // the help answers this phone has opened
    maxAgeMs: 30 * 24 * 60 * 60 * 1000, // 30 days — fixed text that changes rarely
  },
};

// LRU metadata lives in an in-memory map per-cache; the SW process is shared
// across tabs and lives for the lifetime of the registration, so this is
// "good enough" for ordering decisions. On a cold SW restart the LRU order
// resets to insertion order on first touch — acceptable per spec § 7
// (eviction reasoning stays local, not exact).
const lru = {
  [IMAGE_CACHE]: new Map(),
  [STATIC_CACHE]: new Map(),
  [FONT_CACHE]: new Map(),
  [HELP_CACHE]: new Map(),
};

function recordAccess(cacheName, url) {
  const map = lru[cacheName];
  if (!map) return;
  map.delete(url);
  map.set(url, Date.now());
}

async function enforceLimits(cacheName) {
  const config = EXPIRATION[cacheName];
  if (!config) return;
  const cache = await caches.open(cacheName);
  const requests = await cache.keys();
  const map = lru[cacheName];
  const now = Date.now();

  // Age-based eviction first.
  for (const request of requests) {
    const last = map.get(request.url) ?? now;
    if (now - last > config.maxAgeMs) {
      await cache.delete(request);
      map.delete(request.url);
    }
  }

  // Then LRU-based eviction down to the cap.
  const remaining = await cache.keys();
  if (remaining.length <= config.maxEntries) return;

  const ordered = remaining
    .map((request) => ({ request, ts: map.get(request.url) ?? 0 }))
    .sort((a, b) => a.ts - b.ts);

  const overflow = ordered.length - config.maxEntries;
  for (let i = 0; i < overflow; i += 1) {
    const victim = ordered[i].request;
    await cache.delete(victim);
    map.delete(victim.url);
  }
}

function cacheNameFor(request) {
  if (request.destination === 'image') return IMAGE_CACHE;
  if (request.destination === 'font') return FONT_CACHE;
  if (request.destination === 'script' || request.destination === 'style') {
    return STATIC_CACHE;
  }
  return null;
}

async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) {
    recordAccess(cacheName, request.url);
    return cached;
  }
  let response;
  try {
    response = await fetch(request);
  } catch (err) {
    // No signal: a file kept since the install (SHELL_ASSETS — the header's mark) answers. Nothing kept: as before.
    const shell = await caches.match(request);
    if (shell) return shell;
    throw err;
  }
  if (response && response.ok) {
    cache.put(request, response.clone()).then(() => {
      recordAccess(cacheName, request.url);
      return enforceLimits(cacheName);
    });
  }
  return response;
}

async function staleWhileRevalidate(cacheName, request) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const networkPromise = fetch(request)
    .then((response) => {
      if (response && response.ok) {
        cache.put(request, response.clone()).then(() => {
          recordAccess(cacheName, request.url);
          return enforceLimits(cacheName);
        });
      }
      return response;
    })
    .catch(() => cached);

  if (cached) {
    recordAccess(cacheName, request.url);
    return cached;
  }
  return networkPromise;
}

// ---------------------------------------------------------------------------
// IMMUTABLE_CACHE bookkeeping. Unlike the in-memory `lru` maps above (fine for
// caches that die with each deploy), this cache lives for weeks across many SW
// restarts and versions — so "when was this last requested" and "how big is
// it" are PERSISTED, as one small JSON document stored inside the cache itself
// under IMMUTABLE_INDEX_PATH (so CACHE_BUST, which deletes the cache, deletes
// the index with it). Shape: { v: 1, entries: { [key]: [lastRequestedMs, bytes] } }.
// ---------------------------------------------------------------------------
const IMMUTABLE_INDEX_PATH = '/__setnayan-sw/immutable-index.json';
// A hit only rewrites the index when the stored time is older than this, so a
// page load's ~30 chunk hits cost zero writes after the first of the hour.
const IMMUTABLE_TOUCH_EVERY_MS = 60 * 60 * 1000;
const IMMUTABLE_FLUSH_DELAY_MS = 1000;

let immutableIndex = null; // Map<key, { at: number, size: number }>
let immutableIndexLoading = null;
let immutableFlushPending = null;
let immutableQueue = Promise.resolve();

function immutableIndexKey() {
  return self.location.origin + IMMUTABLE_INDEX_PATH;
}

// Serialises every read-modify-write of the index + cache, so two fetches
// finishing together can't evict on a half-updated picture.
function withImmutableLock(fn) {
  const run = immutableQueue.then(fn, fn);
  immutableQueue = run.catch(() => undefined);
  return run;
}

async function responseSize(response) {
  try {
    return (await response.clone().arrayBuffer()).byteLength;
  } catch {
    return 0;
  }
}

function loadImmutableIndex() {
  if (immutableIndex) return Promise.resolve(immutableIndex);
  if (!immutableIndexLoading) {
    immutableIndexLoading = (async () => {
      const map = new Map();
      const cache = await caches.open(IMMUTABLE_CACHE);
      const indexKey = immutableIndexKey();
      try {
        const stored = await cache.match(indexKey);
        const json = stored ? await stored.json() : null;
        const entries = json && json.v === 1 && json.entries ? json.entries : {};
        for (const key of Object.keys(entries)) {
          const [at, size] = entries[key];
          map.set(key, { at: Number(at) || 0, size: Number(size) || 0 });
        }
      } catch {
        // Unreadable index — rebuilt from the cache's own keys just below.
      }
      // Reconcile with what the cache really holds: drop index rows whose file
      // is gone; adopt files the index doesn't know (index lost / write raced
      // a CACHE_BUST) as just-requested, with their real size.
      const actual = new Set();
      const now = Date.now();
      for (const request of await cache.keys()) {
        if (request.url === indexKey) continue;
        actual.add(request.url);
        if (!map.has(request.url)) {
          const res = await cache.match(request);
          map.set(request.url, { at: now, size: res ? await responseSize(res) : 0 });
        }
      }
      for (const key of [...map.keys()]) {
        if (!actual.has(key)) map.delete(key);
      }
      immutableIndex = map;
      return map;
    })().finally(() => {
      immutableIndexLoading = null;
    });
  }
  return immutableIndexLoading;
}

async function writeImmutableIndex() {
  if (!immutableIndex) return;
  const entries = {};
  for (const [key, e] of immutableIndex) entries[key] = [e.at, e.size];
  const cache = await caches.open(IMMUTABLE_CACHE);
  await cache.put(
    immutableIndexKey(),
    new Response(JSON.stringify({ v: 1, entries }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

// Coalesces index writes: every caller in the next second shares one write.
// Callers hand the returned promise to event.waitUntil so the SW stays alive
// until it lands.
function scheduleImmutableIndexFlush() {
  if (!immutableFlushPending) {
    immutableFlushPending = new Promise((resolve) => {
      setTimeout(() => {
        immutableFlushPending = null;
        withImmutableLock(writeImmutableIndex).then(resolve, resolve);
      }, IMMUTABLE_FLUSH_DELAY_MS);
    });
  }
  return immutableFlushPending;
}

// Prune anything not requested for maxAgeMs, then evict least-recently-
// requested until BOTH the entry cap and the byte budget hold.
async function enforceImmutableLimits() {
  const index = await loadImmutableIndex();
  const cache = await caches.open(IMMUTABLE_CACHE);
  const now = Date.now();
  const victims = [];
  const kept = [];
  const total = [...index.values()].reduce((sum, e) => sum + e.size, 0);
  const something = index.size > IMMUTABLE_LIMITS.maxEntries || total > IMMUTABLE_LIMITS.maxBytes ||
    [...index.values()].some((e) => now - e.at > IMMUTABLE_LIMITS.maxAgeMs);
  if (!something) return 0;
  const needed = await codeOfKeptCopies();
  for (const [key, e] of index) {
    if (now - e.at > IMMUTABLE_LIMITS.maxAgeMs && !needed.has(key)) victims.push(key);
    else kept.push([key, e]);
  }
  // What a saved page needs goes last; the rest, least recently asked for first.
  kept.sort((a, b) => Number(needed.has(a[0])) - Number(needed.has(b[0])) || a[1].at - b[1].at);
  let count = kept.length;
  let bytes = kept.reduce((sum, [, e]) => sum + e.size, 0);
  let i = 0;
  while (
    i < kept.length &&
    (count > IMMUTABLE_LIMITS.maxEntries || bytes > IMMUTABLE_LIMITS.maxBytes)
  ) {
    const [key, e] = kept[i];
    victims.push(key);
    count -= 1;
    bytes -= e.size;
    i += 1;
  }
  for (const key of victims) {
    await cache.delete(key);
    index.delete(key);
  }
  return victims.length;
}

// What may be kept forever: a same-origin 200 that is not an HTML page (an
// error/login page answered with 200 must never be pinned under a chunk's name
// — a hashed name is never re-fetched once cached).
function isKeepableBuildFile(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') return false;
  if (response.redirected) return false;
  const type = (response.headers.get('Content-Type') || '').toLowerCase();
  return !type.includes('text/html');
}

// CacheFirst for content-hashed build files. `after` collects the background
// work (store, touch, evict, index flush) for the caller's event.waitUntil.
async function immutableCacheFirst(request, url, after) {
  const key = immutableKey(url);
  let cache;
  let cached;
  try {
    cache = await caches.open(IMMUTABLE_CACHE);
    cached = await cache.match(key);
  } catch {
    // Storage unavailable (private mode, quota, a closing context): behave as
    // if there were no worker at all rather than failing the script load.
    return fetch(request);
  }
  if (cached) {
    after.push(
      withImmutableLock(async () => {
        const index = await loadImmutableIndex();
        const now = Date.now();
        const e = index.get(key);
        if (e && now - e.at < IMMUTABLE_TOUCH_EVERY_MS) return;
        index.set(key, { at: now, size: e ? e.size : await responseSize(cached) });
        after.push(scheduleImmutableIndexFlush());
      }).catch(() => undefined),
    );
    return cached;
  }
  const response = await fetch(request);
  if (isKeepableBuildFile(response)) {
    const copy = response.clone();
    after.push(
      withImmutableLock(async () => {
        const index = await loadImmutableIndex();
        const size = await responseSize(copy);
        await cache.put(key, copy);
        index.set(key, { at: Date.now(), size });
        await enforceImmutableLimits();
        after.push(scheduleImmutableIndexFlush());
      }).catch(noteRefusedSpace),
    );
  }
  return response;
}

// 💾 The phone refused the space (storage quota). A save that asked for it says so (`full`), instead of "couldn't save".
let refusedSpace = 0;
function isNoSpace(err) {
  return Boolean(err) && (err.name === 'QuotaExceededError' || err.code === 22);
}
function noteRefusedSpace(err) {
  if (isNoSpace(err)) refusedSpace += 1;
}

function serveImmutable(event, url) {
  const after = [];
  let release;
  event.waitUntil(
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  // `after` can grow while it is being awaited (a store schedules a flush), so
  // drain until it stops growing, then let the worker sleep.
  const drain = async () => {
    let seen = 0;
    while (seen < after.length) {
      const batch = after.slice(seen);
      seen = after.length;
      await Promise.allSettled(batch);
    }
    release();
  };
  event.respondWith(
    immutableCacheFirst(event.request, url, after).finally(() => {
      drain();
    }),
  );
}

async function clearAllCaches() {
  const keys = await caches.keys();
  await Promise.all(keys.map((key) => caches.delete(key)));
  for (const name of Object.keys(lru)) {
    lru[name].clear();
  }
  // The immutable cache (and the index stored inside it) is gone too — forget
  // the in-memory copy so the next request rebuilds it from an empty cache.
  immutableIndex = null;
  // …and so are the saved event pages and their registry.
  offlineRegistry = null;
}

// ---------------------------------------------------------------------------
// 📶 THE SAVED COPY FOR A NO-SIGNAL VENUE (EV3, owner 2026-10-28 — DECISION_LOG "OFFLINE SAVING IS ALWAYS ON",
// "APPROVED — EVENT DAY NEVER FAILS (always-on) … + BROWSER OFFLINE SUPPORT", "APP-WIDE SPEED RULE").
//
// Until now every coordinator / supplier navigation was the browser's alone (see the end of the `fetch` handler), so
// with no signal Home › Today, the Check-in desk, the supplier Hub and the event's console opened /offline.html. Now
// the viewer's OWN copies of exactly four page shapes are kept, and opened when — and only when — there is no signal:
//   /dashboard/<event> · /dashboard/<event>/guests/checkin · /vendor-dashboard/on-the-day ·
//   /vendor-dashboard/on-the-day/live/<event> — and each person's "Your schedule": /dashboard/<event>/schedule ·
//   /vendor-dashboard/clients/<event>?tab=schedule   (a COPY of lib/offline-copies.ts OFFLINE_COPY_SHAPES, held equal
//   by app/sw-offline-copies.test.ts; a query only where the shape spells it out)
// 📶 …and, since R18 (owner 2026-11-24, "start with event hub"), EVERY Event Hub page a guest can open: the arrival
// page `/<event>`, its `?tab=` pages (live · home · details · story · me), its rooms (find-seat · seat ·
// pabuya · everyone) and the latest announcement's answer — in either address form (`/<event>…` and, once the address
// move's switch is on, `/{username}/<event>…`), kept as ONE copy under the bare form (`guestHubAddress`, a COPY of
// lib/offline-copy-addresses.ts). 📸 Since 8 Dec 2026 the Gallery tab's shell (`?tab=gallery`) and the 3D walk (`/venue`)
// are kept too — as pages only: no photo file is ever put in this copy. The reply is not kept (it needs internet).
// 🎟 …and the guest's OWN ticket picture and code (`/api/guest/pass-card`, `/api/guest/qr`) — see "THE GUEST'S OWN
// TICKET" below: kept for that viewer alone, under a key naming the viewer, opened only to that viewer's page.
// 🔒 A guest page is kept only when its own HTML names the viewer saving it (`data-sn-copy-viewer`, drawn only for the
// pass holder or the seat's own account); a rotated QR or a removed guest draws a stranger's page, which is never kept,
// and the network answering a guest page without it erases that event's guest copies.
//
// 🔑 THE RULES (each one a test in app/sw-offline-copies.test.ts):
//   · NETWORK-FIRST, ALWAYS. With signal the page is the network's answer, every time — a kept copy is never returned
//     to a request the network answered, and there is no stale-while-revalidate for HTML (the June "old build served
//     after deploy" bug). The copy answers only a navigation whose network request FAILED, or one made while the
//     browser says it is offline.
//   · REFRESHED ON EVERY OPEN WITH SIGNAL. A kept page's own navigation re-saves it from that same response (no second
//     request); the page then asks (`OFFLINE_SAVE`) for its siblings — e.g. Home asks for the Check-in desk — which the
//     worker fetches with the viewer's own cookies, at most every 30 min unless "Update now" is pressed.
//   · ONE VIEWER. The registry records whose copies these are. A save or a signed-in page (`OFFLINE_VIEWER`, an inline
//     script in the dashboard + supplier layouts) by anyone else erases them all first; the signed-out landing pages
//     erase them (`OFFLINE_COPIES_WIPE_SCRIPT`); `OFFLINE_FORGET` erases them.
//   · ONLY WHAT THE VIEWER'S OWN SESSION RENDERED, FOR THE EVENT NAMED. A save may name only these shapes, only the
//     event it is for, and a response is kept only when it is that page itself — 200, HTML, not redirected (a refused
//     or signed-out render, which redirects, is never kept).
//   · ERASED AFTER THE EVENT. Each event's copies carry its `until` (the end of the day after it); past it they go.
//
// 🍎 SAFARI. A navigation the worker answers can be failed whole by WebKit if it kills the worker mid-answer (the
// 2026-07-03 "Service Worker context closed" crash — see the end of `fetch`). So the worker answers one of these
// navigations only when (a) its in-memory registry says a copy of that page is kept for the viewer, or (b) the browser
// says it is offline, or (c) the engine is not WebKit (the async check then passes the request straight through when
// nothing is kept). On WebKit with a cold worker and a phone that claims signal it does NOT answer — the browser's
// own behaviour, exactly as before. This is why the help tells iPhone coordinators to use the app / Home Screen.
// ---------------------------------------------------------------------------
const OFFLINE_REGISTRY_PATH = '/__setnayan-sw/offline/registry.json';
const OFFLINE_COPY_SHAPES = [
  /^\/dashboard\/([A-Za-z0-9-]{8,64})$/,
  /^\/dashboard\/([A-Za-z0-9-]{8,64})\/guests\/checkin$/,
  /^\/vendor-dashboard\/on-the-day$/,
  /^\/vendor-dashboard\/on-the-day\/live\/([A-Za-z0-9-]{8,64})$/,
  // 🎟 the console's Scanner view — the scanner must open at a no-signal venue
  /^\/vendor-dashboard\/on-the-day\/live\/([A-Za-z0-9-]{8,64})\?view=scanner$/,
  // 📅 YOUR SCHEDULE — each person's own day: the hosts' / coordinator's Schedule, a supplier's (a Host/MC's)
  // Customer › Schedule, a guest's Event Hub › Me (its owner is the SLUG; a reserved first segment is never a guest's).
  /^\/dashboard\/([A-Za-z0-9-]{8,64})\/schedule$/,
  /^\/vendor-dashboard\/clients\/([A-Za-z0-9-]{8,64})\?tab=schedule$/,
];
// 📶 R18 — the guest's Event Hub pages (a COPY of lib/offline-copies.ts GUEST_HUB_TABS_KEPT · GUEST_HUB_ROOMS_KEPT ·
// GUEST_HUB_ANSWER, and of lib/offline-copy-addresses.ts EVENT_PAGE_FOLDERS + SHOP_SUB_PAGES + U_SUBPATH_ROUTES as
// HUB_PAGE_WORDS — the second words that are never an event under a person). Held equal by sw-offline-copies.test.ts.
const GUEST_HUB_TABS = ['live', 'home', 'details', 'story', 'gallery', 'me'];
const GUEST_HUB_ROOMS = ['find-seat', 'seat', 'pabuya', 'everyone', 'venue'];
const GUEST_HUB_ANSWER = 'announcement';
const HUB_PAGE_WORDS = new Set([
  'announcement', 'avatar', 'cached', 'everyone', 'find-seat', 'hub', 'icon', 'invite',
  'live-pulse', 'live-wall', 'manifest.webmanifest', 'open-as-pass', 'pabuya', 'print', 'recap', 'redeem',
  'request', 'seat', 'sign-out', 'venue', 'welcome',
  'dates', 'booth', 'review', 'guest-review', 'story',
  'c',
]);
const GUEST_WORD = /^[a-z0-9-]{3,32}$/;
const GUEST_KEPT_ROOMS = new Set([...GUEST_HUB_ROOMS, GUEST_HUB_ANSWER]);
// The business doors' host labels — a COPY of `DOOR_LABELS` (lib/door-map.ts, the one door map), held equal by
// app/sw-offline-copies.test.ts. No event or shop may take one (lib/reserved-slugs.ts), and they are not route folders,
// so they cannot live in RESERVED (sw-reserved-routes.test.ts holds that to the folders).
const DOOR_WORDS = new Set(['supplier', 'coordinator', 'business']);

function isGuestWord(w) {
  return typeof w === 'string' && GUEST_WORD.test(w) && !RESERVED.has(w) && !DOOR_WORDS.has(w);
}

// A guest Event Hub page this copy keeps, in either address form, or null: { event, suffix, key (the bare form) }.
//   /<event>[?tab=<kept>] · /<event>/<kept room> · /{username}/<event>[?tab=<kept>] · /{username}/<event>/<kept room>
function guestHubAddress(path) {
  const q = path.indexOf('?');
  const pathname = q === -1 ? path : path.slice(0, q);
  const search = q === -1 ? '' : path.slice(q);
  const tab = /^\?tab=([a-z]+)$/.exec(search);
  if (search !== '' && !(tab && GUEST_HUB_TABS.includes(tab[1]))) return null;
  if (pathname.charAt(0) !== '/') return null;
  const parts = pathname.slice(1).split('/');
  if (parts.some((p) => p === '')) return null;
  const read = (event, suffix, nested) => ({ event, suffix, key: `/${event}${suffix}`, nested });
  const [a, b, c] = parts;
  if (parts.length === 1) return isGuestWord(a) ? read(a, search, false) : null;
  if (parts.length === 2) {
    if (!isGuestWord(a)) return null;
    if (GUEST_KEPT_ROOMS.has(b)) return search === '' ? read(a, `/${b}`, false) : null;
    if (HUB_PAGE_WORDS.has(b) || !isGuestWord(b)) return null;
    return read(b, search, true);
  }
  if (parts.length === 3) {
    if (search !== '' || !isGuestWord(a) || !isGuestWord(b) || HUB_PAGE_WORDS.has(b) || !GUEST_KEPT_ROOMS.has(c)) return null;
    return read(b, `/${c}`, true);
  }
  return null;
}

// A guest's own hub page (the arrival page or a `?tab=` page) — the pages that carry the seal (`data-sn-copy-viewer`).
function isGuestHubPage(g) {
  return Boolean(g) && (g.suffix === '' || g.suffix.charAt(0) === '?');
}

// 🔌 A4-70 — THE CAMERA'S WAY BACK, OFFLINE (final check 25 Nov; kept inside R18's copy 4 Dec 2026). The camera's ✕
// returns to `/<event>?tab=<tab>&added=N` (`cameraExitHref`, app/[slug]/_lib/hub-tabs.ts) — an address never kept, so
// with no signal the guest landed on offline.html although the Hub WAS saved. OPEN SIDE ONLY: a guest hub address
// with any other query reads as ONE reduced address — the same path, `tab` kept only when it is a kept tab
// (`GUEST_HUB_TABS`), every other parameter dropped; a tab that is not kept opens the bare arrival page. What is SAVED
// is unchanged (`offlineCopyKey` stays strict), and a reduced address never writes a copy. Returns the copy key, or null.
function offlineReducedKey(address) {
  const q = address.indexOf('?');
  if (q === -1) return null;
  const pathname = address.slice(0, q);
  let tab = null;
  try {
    tab = new URL(address, self.location.origin).searchParams.get('tab');
  } catch {
    return null;
  }
  const reduced = tab && GUEST_HUB_TABS.includes(tab) ? `${pathname}?tab=${tab}` : pathname;
  if (reduced === address) return null;
  const g = guestHubAddress(reduced);
  // 🧊 The 3D walk is linked with the guest's own `?t=<token>` (`app/[slug]/_lib/room-links.ts`); its copy is the bare
  // room (a sign-in token is never part of a saved address), so with no signal any `/venue?…` opens that copy.
  if (g && g.suffix === '/venue') return g.key;
  return g && isGuestHubPage(g) ? g.key : null;
}

// 🚪 A page of the hub this phone does not keep (before The Day the Invitation is ONE page, yet the camera's ✕ goes back
// to `?tab=home`) opens the arrival page it does keep. Same event, same viewer; returns the arrival page's key, or null.
function offlineArrivalKey(address) {
  const q = address.indexOf('?');
  const g = q === -1 ? null : guestHubAddress(address.slice(0, q));
  return g && g.suffix === '' ? g.key : null;
}

// An event key: an event id the address names, or a guest page's event word (3–32, lib/slugs.ts).
const OFFLINE_EVENT_ID = /^[A-Za-z0-9-]{3,64}$/;
// 🧾 THE COPY'S VERSION (lib/offline-copies.ts `copyVersionOf`): a "Your schedule" page renders
// `data-sn-copy-version="<fingerprint of the day it drew>"`. Recorded with the copy; a save naming another version
// re-renders it however fresh its clock. `unread` = the page could not read the schedule — never kept.
const OFFLINE_COPY_VERSION = /^[A-Za-z0-9._-]{1,64}$/;
const OFFLINE_COPY_UNREAD = 'unread';
const OFFLINE_VIEWER_ID = /^[A-Za-z0-9_-]{8,128}$/;
// 📏 The most pages one save may hold: a guest's whole Event Hub (the arrival page, its six pages, its five rooms and
// the announcement's answer). Raised from four for R18 (24 Nov 2026); lib/offline-copies.ts OFFLINE_MAX_PAGES says why
// and how big that is, and app/sw-offline-copies.test.ts holds the two equal.
const OFFLINE_MAX_PAGES = 13;
// An automatic save re-renders a kept page only when its copy is older than this (lib/offline-copies.ts
// AUTO_REFRESH_AFTER_MS); "Update now" (`force`) always does.
const OFFLINE_AUTO_REFRESH_MS = 30 * 60 * 1000;
// A save may not keep a copy for longer than this from now — `until` is the day after the event, at most ~3 days on.
const OFFLINE_MAX_KEEP_MS = 10 * 24 * 60 * 60 * 1000;
// The most code files one page may name. Measured on the build of 26 Dec 2026: the largest page starts with 62 scripts, a
// guest's Hub has loaded 95 files in all once it has settled. A list longer than this is never cut and called saved.
const OFFLINE_WARM_MAX = 1000;

function isOfflineCopyPath(path) {
  return offlineCopyEventId(path) !== undefined;
}

// The event a copy path belongs to (a guest's page: its event word); null for the supplier Hub (names no event);
// undefined = not a copy path.
function offlineCopyEventId(path) {
  for (const re of OFFLINE_COPY_SHAPES) {
    const m = re.exec(path);
    if (m) return m[1] || null;
  }
  const g = guestHubAddress(path);
  return g ? g.event : undefined;
}

// The key a copy of `path` is kept under: the path itself, or a guest page's bare form (both address forms are ONE
// copy); null = not a copy path. A COPY of lib/offline-copy-addresses.ts `offlineCopyKey`.
function offlineCopyKey(path) {
  for (const re of OFFLINE_COPY_SHAPES) if (re.test(path)) return path;
  const g = guestHubAddress(path);
  return g ? g.key : null;
}

// 🔒 The viewer a kept guest page's HTML names, or null (a COPY of lib/offline-copies.ts `copyViewerIn`).
function copyViewerIn(html) {
  const m = /data-sn-copy-viewer="([A-Za-z0-9_-]{8,128})"/.exec(html);
  return m ? m[1] : null;
}

// The version a kept page's HTML carries, or null (a COPY of lib/offline-copies.ts `copyVersionIn`).
function copyVersionIn(html) {
  const m = /data-sn-copy-version="([A-Za-z0-9._-]{1,64})"/.exec(html);
  return m ? m[1] : null;
}

// ---------------------------------------------------------------------------
// 🎟 THE GUEST'S OWN TICKET, KEPT FOR THAT GUEST ONLY (walk of the Event Hub, 8 Dec 2026, row 21; the rules are
// lib/offline-copies.ts `GUEST_PASS_ROUTES`). The ticket on Me is a picture the server draws for the CALLER's own pass
// (`/api/guest/pass-card`, its code `/api/guest/qr`) — the address names nobody, so the same address is a different
// picture for every guest. It is therefore kept:
//   · only at an address the viewer's OWN sealed hub page drew (`guestPassAddressesIn`), fetched in a save in which
//     that sealed page was just fetched and passed its seal (so the cookies that drew it are that viewer's);
//   · under a key that NAMES THE VIEWER (`passCacheKey`) and in that viewer's event entry (`ev.passes`);
//   · opened with no signal only to a page the worker knows is that viewer's: it opened that viewer's saved copy into
//     it, or the page said who it is (`OFFLINE_VIEWER` / `OFFLINE_SAVE`, the inline script every guest page carries).
//     Any other page — a stranger's, one the worker never heard from — gets the network's answer or nothing;
//   · erased when the network refuses the route to the viewer's own page (401, 403, 404: signed out, removed, "can't
//     come"), when a hub page loses its seal (a rotated QR), at sign-out, for another viewer, and after the window.
// A ticket picture is refreshed from the network's answer to the viewer's own page (a re-issued code is a new picture).
// ---------------------------------------------------------------------------
const GUEST_PASS_ROUTES = ['/api/guest/pass-card', '/api/guest/qr'];
const OFFLINE_PASS_MAX_BYTES = 4 * 1024 * 1024;
const OFFLINE_PASS_PREFIX = '/__setnayan-sw/offline/pass/';

// The guest's own ticket address (bare, or `?event=<id>` and nothing else), or null. A COPY of lib's `guestPassAddress`.
function guestPassAddress(address) {
  const q = address.indexOf('?');
  const pathname = q === -1 ? address : address.slice(0, q);
  if (!GUEST_PASS_ROUTES.includes(pathname)) return null;
  if (q === -1) return address;
  return /^\?event=[A-Za-z0-9-]{8,64}$/.test(address.slice(q)) ? address : null;
}

// The ticket addresses a page's HTML draws, each once, at most two. A COPY of lib's `guestPassAddressesIn`.
function guestPassAddressesIn(html) {
  const out = new Set();
  const re = /\/api\/guest\/(?:pass-card|qr)(?:\?[^"'\s<>\\]*)?/g;
  let m;
  while ((m = re.exec(html)) && out.size < GUEST_PASS_ROUTES.length) {
    const a = guestPassAddress(m[0].replace(/&amp;/g, '&'));
    if (a) out.add(a);
  }
  return [...out];
}

// The cache key of one viewer's kept ticket: the viewer is IN the key, so another viewer's lookup can never find it.
function passCacheKey(viewer, address) {
  return self.location.origin + OFFLINE_PASS_PREFIX + encodeURIComponent(viewer) + address;
}

// 🔑 Which viewer each open page is (client id → viewer): set when the worker opens a viewer's saved copy into a page,
// and when a page tells it (`OFFLINE_VIEWER`, `OFFLINE_SAVE`). Memory only — a page the worker cannot vouch for after a
// restart gets no kept ticket (it shows its own fallback: the code drawn in the page).
const OFFLINE_CLIENTS_MAX = 64;
const offlineClients = new Map();

function rememberOfflineClient(clientId, viewer) {
  if (!clientId || typeof clientId !== 'string' || !OFFLINE_VIEWER_ID.test(String(viewer || ''))) return;
  offlineClients.delete(clientId);
  offlineClients.set(clientId, viewer);
  while (offlineClients.size > OFFLINE_CLIENTS_MAX) offlineClients.delete(offlineClients.keys().next().value);
}

function clientIsViewer(clientId, reg) {
  return Boolean(clientId && reg && reg.viewer) && offlineClients.get(clientId) === reg.viewer;
}

const WORKER_UA = (self.navigator && self.navigator.userAgent) || '';
// iOS Chrome ("CriOS") and every other iPhone browser IS WebKit; desktop/Android Chrome, Edge, Opera and Samsung say so.
const IS_WEBKIT = /AppleWebKit\//.test(WORKER_UA) && !/(?:Chrome|Chromium|Edg|OPR|SamsungBrowser)\//.test(WORKER_UA);

function browserSaysOffline() {
  return Boolean(self.navigator) && self.navigator.onLine === false;
}

let offlineRegistry = null; // { v: 1, viewer, events: { [eventId]: { until, pages: { [path]: savedAtMs } } } }
let offlineRegistryLoading = null;
let offlineQueue = Promise.resolve();

function emptyOfflineRegistry() {
  return { v: 1, viewer: '', events: {} };
}

function offlineRegistryKey() {
  return self.location.origin + OFFLINE_REGISTRY_PATH;
}

function offlinePageKey(path) {
  return self.location.origin + path;
}

// Serialises every read-modify-write of the registry + cache (two saves, or a save and a navigation, finishing together).
function withOfflineLock(fn) {
  const run = offlineQueue.then(fn, fn);
  offlineQueue = run.catch(() => undefined);
  return run;
}

function loadOfflineRegistry() {
  if (offlineRegistry) return Promise.resolve(offlineRegistry);
  if (!offlineRegistryLoading) {
    offlineRegistryLoading = (async () => {
      let reg = null;
      try {
        // `has` first: merely reading must not create an empty cache on every phone that keeps nothing.
        const cache = (await caches.has(OFFLINE_PAGES_CACHE)) ? await caches.open(OFFLINE_PAGES_CACHE) : null;
        const stored = cache ? await cache.match(offlineRegistryKey()) : null;
        const json = stored ? await stored.json() : null;
        if (json && json.v === 1 && typeof json.viewer === 'string' && json.events && typeof json.events === 'object') {
          reg = json;
        }
      } catch {
        // Unreadable → nothing is kept (never somebody's copy).
      }
      offlineRegistry = reg || emptyOfflineRegistry();
      return offlineRegistry;
    })().finally(() => {
      offlineRegistryLoading = null;
    });
  }
  return offlineRegistryLoading;
}

async function writeOfflineRegistry() {
  const cache = await caches.open(OFFLINE_PAGES_CACHE);
  await cache.put(
    offlineRegistryKey(),
    new Response(JSON.stringify(offlineRegistry || emptyOfflineRegistry()), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

// Every copy, every event, the registry with them.
async function forgetOfflineCopies() {
  offlineRegistry = emptyOfflineRegistry();
  try {
    await caches.delete(OFFLINE_PAGES_CACHE);
  } catch {
    // Nothing to delete.
  }
}

// Our own server answers — not a venue's sign-in page, which answers anything.
async function ourServerIsThere() {
  try {
    const res = await fetch('/health', { cache: 'no-store' });
    return res.ok && (await res.json()).ok === true;
  } catch {
    return false;
  }
}

// 📶 SIGN-OUT ERASES THE SUPPLIER'S OFFLINE WORK ON THIS PHONE (owner 2026-11-24, "signing out wipes the phone's offline
// copy and unused codes"): the queued supplier actions and the phone's QR signing keys, in the daemon's own database
// (`lib/offline/db.ts` · `supplier_queue` + `supplier_keys`). Opened with no version, so it never upgrades or creates
// anything — a phone that never kept supplier work has nothing to erase.
function forgetSupplierOffline() {
  return new Promise((resolve) => {
    if (!('indexedDB' in self)) return resolve(false);
    let req;
    try {
      req = indexedDB.open('setnayan_offline');
    } catch {
      return resolve(false);
    }
    let created = false;
    // No database yet: opening it would CREATE one (version 1, empty). Abort that — there is nothing to erase.
    req.onupgradeneeded = () => {
      created = true;
      try {
        req.transaction && req.transaction.abort();
      } catch {
        /* ignore */
      }
    };
    req.onerror = () => resolve(created);
    req.onsuccess = () => {
      const db = req.result;
      const names = ['supplier_queue', 'supplier_keys', 'supplier_outcomes'].filter((n) => db.objectStoreNames.contains(n));
      if (names.length === 0) {
        db.close();
        return resolve(true);
      }
      try {
        const tx = db.transaction(names, 'readwrite');
        for (const n of names) tx.objectStore(n).clear();
        tx.oncomplete = () => {
          db.close();
          resolve(true);
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          resolve(false);
        };
      } catch {
        db.close();
        resolve(false);
      }
    };
  });
}

// One event's copies only — a guest's "Remove it from this browser" (the POST to `/<slug>/sign-out`): that event's
// entry goes, with each page no other event of this viewer still keeps.
async function forgetOfflineEvent(eventKey) {
  const reg = await loadOfflineRegistry();
  const ev = reg.events[eventKey];
  if (!ev) return;
  delete reg.events[eventKey];
  try {
    const cache = await caches.open(OFFLINE_PAGES_CACHE);
    for (const p of Object.keys(ev.pages || {})) {
      if (offlineCopySavedAt(reg, p, Date.now()) === null) await cache.delete(offlinePageKey(p));
    }
    // 🎟 …and the guest's ticket kept with it.
    for (const a of Object.keys(ev.passes || {})) {
      if (offlinePassSavedAt(reg, a, Date.now()) === null) await cache.delete(passCacheKey(reg.viewer, a));
    }
    await writeOfflineRegistry();
  } catch {
    // Storage gone: nothing is left to open.
  }
}

// 🧹 …and any guest page an OLDER worker left in `IMAGE_CACHE` (the copy of `/<slug>` that `GuestPreload` used to ask
// for — R18 retired that, and the day-of cache with it). Those were ONE copy per address for whoever opened it last,
// and a no-signal fallback that reads every cache (`caches.match`) could open the previous guest's page on a shared
// phone. A guest's sign-out erases that event's; an account's erases every guest page. Only same-origin keys under a
// guest event — `/<event>…` or `/{username}/<event>…` — are touched (never a reserved route, an icon, an image or code).
function guestPageSlug(key) {
  try {
    const u = new URL(typeof key === 'string' ? key : key.url, self.location.origin);
    if (u.host !== self.location.host) return null;
    const parts = u.pathname.toLowerCase().split('/').filter(Boolean);
    if (!isGuestWord(parts[0])) return null;
    // `/{username}/<event>…` — a second word that is no page of an event, a shop or a person is the event.
    if (parts[1] && !HUB_PAGE_WORDS.has(parts[1]) && isGuestWord(parts[1])) return parts[1];
    return parts[0];
  } catch {
    return null;
  }
}

async function forgetGuestPages(slug) {
  for (const name of [IMAGE_CACHE]) {
    try {
      if (!(await caches.has(name))) continue;
      const cache = await caches.open(name);
      for (const key of await cache.keys()) {
        const owner = guestPageSlug(key);
        if (owner && (slug === null || owner === slug)) {
          await cache.delete(key);
          if (lru[name]) lru[name].delete(typeof key === 'string' ? key : key.url);
        }
      }
    } catch {
      // Storage gone: nothing is left to open.
    }
  }
}

// 🧹 SIGN-OUT, AS THE WORKER SEES IT. Every guest sign-out door (the Me button, "Not you?", "Remove it from this
// browser") is ONE request: a navigation to `/<event>/sign-out` (or `/{username}/<event>/sign-out` once the address
// move's switch is on). The worker sees it go by — it never answers it — and erases that event's saved Event Hub
// before the browser even sends it (with no signal too: the person asked to be removed). `/auth/sign-out` (an
// account's sign-out) erases every copy and every guest page, beside the signed-out landing pages' own wipe
// (`OFFLINE_COPIES_WIPE_SCRIPT`). Returns the event key to forget, `'*'` for all, or null.
function signOutForget(request, url) {
  if (request.mode !== 'navigate') return null;
  if (url.host !== self.location.host) return null;
  if (url.pathname === '/auth/sign-out') return '*';
  const parts = url.pathname.toLowerCase().split('/').filter(Boolean);
  if (parts[parts.length - 1] !== 'sign-out') return null;
  if (parts.length === 2) return isGuestWord(parts[0]) ? parts[0] : null;
  if (parts.length === 3 && isGuestWord(parts[0]) && isGuestWord(parts[1]) && !HUB_PAGE_WORDS.has(parts[1])) return parts[1];
  return null;
}

// The erasing itself, for one event's key or `'*'`: the same whether the sign-out was sent or only confirmed (no signal).
function eraseForSignOut(forget) {
  return Promise.all([
    withOfflineLock(() => (forget === '*' ? forgetOfflineCopies() : forgetOfflineEvent(forget))).catch(() => undefined),
    forgetGuestPages(forget === '*' ? null : forget).catch(() => undefined),
    // 📶 A DELIBERATE sign-out (`/auth/sign-out`) also erases the supplier's queued work, keys and answers — once our
    // server is really there to sign them out: with no answer the sign-out never happened, and the work stays.
    forget === '*' ? ourServerIsThere().then((there) => there && forgetSupplierOffline()) : Promise.resolve(false),
  ]);
}

// When the copy of `path` was saved, if a live (not yet erased) event of the CURRENT viewer keeps it; else null.
function offlineCopySavedAt(reg, path, now) {
  if (!reg || !reg.viewer) return null;
  let newest = null;
  for (const id of Object.keys(reg.events)) {
    const ev = reg.events[id];
    if (!ev || !(ev.until > now) || !ev.pages) continue;
    const at = ev.pages[path];
    if (typeof at === 'number' && (newest === null || at > newest)) newest = at;
  }
  return newest;
}

// 🎟 When the current viewer's ticket at `address` was kept, if a live event of theirs keeps it; else null.
function offlinePassSavedAt(reg, address, now) {
  if (!reg || !reg.viewer) return null;
  let newest = null;
  for (const id of Object.keys(reg.events)) {
    const ev = reg.events[id];
    if (!ev || !(ev.until > now) || !ev.passes) continue;
    const at = ev.passes[address];
    if (typeof at === 'number' && (newest === null || at > newest)) newest = at;
  }
  return newest;
}

// 🎟 The network refused the ticket to the viewer's own page (signed out, removed, "can't come"): it is not kept.
async function forgetOfflinePass(address) {
  const reg = await loadOfflineRegistry();
  let changed = false;
  for (const id of Object.keys(reg.events)) {
    const ev = reg.events[id];
    if (ev && ev.passes && address in ev.passes) {
      delete ev.passes[address];
      changed = true;
    }
  }
  try {
    const cache = await caches.open(OFFLINE_PAGES_CACHE);
    await cache.delete(passCacheKey(reg.viewer, address));
    if (changed) await writeOfflineRegistry();
  } catch {
    // Storage gone: nothing is left to open.
  }
}

// Erase every event whose window has closed — and each copy no other live event still keeps.
async function pruneOfflineCopies(now) {
  const reg = await loadOfflineRegistry();
  const doomed = Object.keys(reg.events).filter((id) => !(reg.events[id] && reg.events[id].until > now));
  if (doomed.length === 0) return false;
  const paths = new Set();
  const passes = new Set();
  for (const id of doomed) {
    for (const p of Object.keys((reg.events[id] && reg.events[id].pages) || {})) paths.add(p);
    for (const a of Object.keys((reg.events[id] && reg.events[id].passes) || {})) passes.add(a);
    delete reg.events[id];
  }
  const cache = await caches.open(OFFLINE_PAGES_CACHE);
  for (const p of paths) {
    if (offlineCopySavedAt(reg, p, now) === null) await cache.delete(offlinePageKey(p));
  }
  for (const a of passes) {
    if (offlinePassSavedAt(reg, a, now) === null) await cache.delete(passCacheKey(reg.viewer, a));
  }
  await writeOfflineRegistry();
  return true;
}

// The page itself: a same-origin 200 HTML document that was not redirected. A refused / signed-out render redirects
// (to /login, to the event, to verify) — never kept.
function isKeepablePage(response) {
  if (!response || response.status !== 200 || response.redirected) return false;
  if (response.type !== 'basic' && response.type !== 'default') return false;
  return (response.headers.get('Content-Type') || '').toLowerCase().includes('text/html');
}

// The content-hashed code a kept page asks for (its address as the page names it, `?dpl=` included — the deploy that has
// the file; the cache's key is the path alone, `immutableKey`).
const PAGE_CODE_FILE = /\.(?:js|css|woff2|ttf|otf|png|jpe?g|svg|webp|avif|gif|ico)$/i;
function pageCodeIn(html) {
  const seen = new Map();
  const re = /\/_next\/static\/(?:chunks|css|media)\/[^"'\s<>()\\]+/g;
  let m;
  while ((m = re.exec(html))) {
    const address = m[0].replace(/&amp;.*$/, '');
    const pathOnly = address.split('?')[0];
    if (IMMUTABLE_PATH.test(pathOnly) && PAGE_CODE_FILE.test(pathOnly) && !seen.has(pathOnly)) seen.set(pathOnly, address);
  }
  return [...seen.values()];
}

// 🧩 Which build a page is from: the webpack runtime's own file (its name changes whenever any code file does), or null.
function pageBuildIn(html) {
  const m = /\/_next\/static\/chunks\/webpack-[0-9a-f]+\.js/i.exec(html);
  return m ? m[0] : null;
}

// Puts these code files in IMMUTABLE_CACHE and says whether every one is REALLY there afterwards — read back from the
// cache, never assumed: a file that could not be fetched, or that the phone had no room for, is a copy that will not open.
async function keepCode(addresses) {
  if (addresses.length > OFFLINE_WARM_MAX) return false;
  const after = [];
  const urls = [];
  for (const address of addresses) {
    const url = new URL(address, self.location.origin);
    urls.push(url);
    try {
      await immutableCacheFirst(new Request(url.href), url, after);
    } catch {
      break; // No signal for this one: the rest would wait for the same nothing.
    }
  }
  let seenAfter = 0;
  while (seenAfter < after.length) {
    const batch = after.slice(seenAfter);
    seenAfter = after.length;
    await Promise.allSettled(batch);
  }
  if (urls.length < addresses.length) return false;
  try {
    const cache = await caches.open(IMMUTABLE_CACHE);
    for (const url of urls) if (!(await cache.match(immutableKey(url)))) return false;
    return true;
  } catch {
    return false;
  }
}

// Which late files this event's copy needs, beside those its pages name (`codeOfKeptCopies`). One list per build.
async function rememberLateCode(data, addresses) {
  const reg = await loadOfflineRegistry();
  const ev = reg.viewer === data.viewer ? reg.events[data.eventId] : null;
  if (!ev) return;
  const files = addresses.map((a) => a.split('?')[0]);
  const build = files.find((f) => pageBuildIn(f) === f) || null;
  const before = ev.late && ev.late.build === build && Array.isArray(ev.late.files) ? ev.late.files : [];
  const all = new Set([...before, ...files]);
  if (all.size === before.length || all.size > 4 * OFFLINE_WARM_MAX) return;
  ev.late = { build, files: [...all] };
  await writeOfflineRegistry();
}

// 🔒 Every code file a kept page needs — the last to be thrown away when the store is full (`enforceImmutableLimits`).
// Read off the kept pages themselves, so it cannot disagree with them. Only asked when something must go.
async function codeOfKeptCopies() {
  const keys = new Set();
  const add = (path) => keys.add(self.location.origin + path);
  try {
    const reg = await loadOfflineRegistry();
    const cache = await caches.open(OFFLINE_PAGES_CACHE);
    const now = Date.now();
    for (const id of Object.keys(reg.events)) {
      const ev = reg.events[id];
      if (!ev || !(ev.until > now)) continue;
      for (const f of (ev.late && ev.late.files) || []) add(f);
      for (const p of Object.keys(ev.pages || {})) {
        const kept = await cache.match(offlinePageKey(p));
        if (kept) for (const a of pageCodeIn(await kept.text())) add(a.split('?')[0]);
      }
    }
  } catch {
    // The copies could not be read: least recently asked for goes first, as for everything else.
  }
  return keys;
}

// `OFFLINE_CODE` — 🧩 THE FILES THAT ARRIVE AFTER THE PAGE (27 Dec 2026). A page's HTML names only the code it starts with;
// small pieces are asked for once it has drawn, and on a phone's first visit that is before this worker answers for the
// page. The page therefore names every code file it has loaded, and "Saved for offline" waits for this answer.
async function keepLoadedCode(data, after) {
  const asked = Array.isArray(data.code) ? data.code : [];
  const addresses = [];
  for (const a of asked) {
    if (typeof a !== 'string' || !a.startsWith('/_next/static/')) continue;
    if (IMMUTABLE_PATH.test(a.split('?')[0])) addresses.push(a);
  }
  const refusedBefore = refusedSpace;
  const ok = addresses.length > 0 && (await keepCode(addresses));
  if (ok) after(() => rememberLateCode(data, addresses));
  return { ok, full: !ok && refusedSpace > refusedBefore, savedAt: null, failed: [] };
}

// 📶 What the network said about one of a guest's Event Hub pages (asked with `redirect: 'follow'`, so a page the address
// move forwards — `/<event>` → `/{username}/<event>` — is read at its new address):
//   'page'   — that very page (the same key, either address form), 200 HTML: keep it (if its seal names the viewer);
//   'answer' — the announcement's answer, 200 JSON: keep it;
//   'absent' — not a page this viewer can open: forwarded to ANOTHER page of the same event (a room before seats are
//              out, a stranger's `/find-seat`), or a 404 (E-Gifts switched off). Nothing to keep, and nothing failed;
//   'failed' — anything else (no signal, a 5xx, a forward to the login or to another event).
function guestAnswerOf(g, response) {
  if (!response) return 'failed';
  if (response.status === 404) return 'absent';
  if (response.status !== 200) return 'failed';
  if (response.type !== 'basic' && response.type !== 'default') return 'failed';
  if (response.redirected) {
    const at = sameOriginUrl(response.url);
    const landed = at ? guestHubAddress(at.pathname + at.search) : null;
    if (!landed || landed.event !== g.event) return 'failed';
    if (landed.key !== g.key) return 'absent';
  }
  const type = (response.headers.get('Content-Type') || '').toLowerCase();
  if (g.suffix === `/${GUEST_HUB_ANSWER}`) return type.includes('application/json') ? 'answer' : 'failed';
  return type.includes('text/html') ? 'page' : 'failed';
}

// Does this event's entry keep a guest hub page (the arrival page or a `?tab=` page) — one that carried the seal?
function guestHubSealedIn(ev, event) {
  return Object.keys((ev && ev.pages) || {}).some((k) => {
    const g = guestHubAddress(k);
    return Boolean(g && g.event === event && isGuestHubPage(g));
  });
}

// Keeps the announcement's answer (a small JSON document) under its key. It is drawn only by the card, never opened as
// a page, so it carries no `data-sn-saved-copy`; it rides on the event's sealed hub pages (`guestHubSealedIn`).
async function keepOfflineAnswer(key, response, now) {
  const body = await response.clone().text();
  const cache = await caches.open(OFFLINE_PAGES_CACHE);
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  headers.set('X-Setnayan-Saved-Copy', String(now));
  await cache.put(offlinePageKey(key), new Response(body, { status: 200, headers }));
  return { version: null };
}

// Keeps the page. Returns false — and keeps nothing — when the page says it could not read what it shows (🧾 `unread`):
// the older copy stays, and the save says it failed. Returns 'unsealed' — and keeps nothing — when `seal` names a
// viewer and the page does not (🔒 a guest hub page drawn for somebody else: a rotated QR, a removed guest, a
// stranger). Otherwise `{ version }` (null when the page carries none).
async function keepOfflinePage(path, response, now, seal = null) {
  const html = await response.clone().text();
  if (seal && copyViewerIn(html) !== seal) return 'unsealed';
  const version = copyVersionIn(html);
  if (version === OFFLINE_COPY_UNREAD) return false;
  // 🧩 ITS CODE FIRST, THEN THE PAGE. A page whose code did not all arrive is not a copy: the older one, whole, stays.
  if (!(await keepCode(pageCodeIn(html)))) return false;
  const cache = await caches.open(OFFLINE_PAGES_CACHE);
  const headers = new Headers(response.headers);
  headers.set('X-Setnayan-Saved-Copy', String(now));
  await cache.put(offlinePageKey(path), new Response(html, { status: 200, headers }));
  // 🎟 A SEALED page (drawn for this viewer) names the tickets it draws — the only addresses a ticket is kept for.
  return { version, build: pageBuildIn(html), passes: seal ? guestPassAddressesIn(html) : [] };
}

// 🎟 What the network said about the viewer's ticket: 'keep' (its picture), 'refused' (401/403/404 — not theirs now),
// or 'failed' (no signal, a 5xx, a forward, not a picture, too big to be a ticket).
function passAnswerOf(response) {
  if (!response) return 'failed';
  if (response.status === 401 || response.status === 403 || response.status === 404) return 'refused';
  if (response.status !== 200 || response.redirected) return 'failed';
  if (response.type !== 'basic' && response.type !== 'default') return 'failed';
  return (response.headers.get('Content-Type') || '').toLowerCase().startsWith('image/') ? 'keep' : 'failed';
}

// 🎟 Keeps the viewer's ticket picture under the key naming the viewer. False when it is too big to be a ticket.
async function keepOfflinePass(viewer, address, response, now) {
  const body = await response.clone().arrayBuffer();
  if (body.byteLength === 0 || body.byteLength > OFFLINE_PASS_MAX_BYTES) return false;
  const headers = new Headers({ 'Content-Type': response.headers.get('Content-Type') || 'image/png', 'Cache-Control': 'no-store' });
  const disposition = response.headers.get('Content-Disposition');
  if (disposition) headers.set('Content-Disposition', disposition);
  headers.set('X-Setnayan-Saved-Copy', String(now));
  const cache = await caches.open(OFFLINE_PAGES_CACHE);
  await cache.put(passCacheKey(viewer, address), new Response(body, { status: 200, headers }));
  return true;
}

// Records a kept page in one event's entry: its time and (when it carries one) its version.
function recordOfflinePage(ev, path, at, kept) {
  ev.pages[path] = at;
  if (ev.absent) delete ev.absent[path];
  if (!ev.versions || typeof ev.versions !== 'object') ev.versions = {};
  if (kept && kept.version) ev.versions[path] = kept.version;
  else delete ev.versions[path];
  // 🧩 The build it is from (`pageBuildIn`): after an update, a copy of the older build is due again however fresh.
  if (!ev.builds || typeof ev.builds !== 'object') ev.builds = {};
  if (kept && kept.build) ev.builds[path] = kept.build;
  else delete ev.builds[path];
}

// 📶 Records a hub page this viewer cannot open (`guestAnswerOf` → 'absent'): when it was asked, and no copy of it.
function recordAbsentPage(ev, path, at) {
  if (!ev.absent || typeof ev.absent !== 'object') ev.absent = {};
  ev.absent[path] = at;
  delete ev.pages[path];
  if (ev.versions) delete ev.versions[path];
  if (ev.builds) delete ev.builds[path];
}

// `OFFLINE_SAVE` — keep (or refresh) this viewer's copies of one event's pages. Returns what the page's mark says.
// 📶 M7 (live walk, 9 Dec 2026): the save renders every page one after the other (each is a full server render), and
// it used to answer only once the LAST page and the guest's ticket were kept — ~21 s for a guest's ten pages, while the
// mark on the page they were reading said "Saving for offline…" the whole time (and the registry the mark reads was
// written only at the very end, so the pages could all be in Cache Storage while the mark still waited). Now the page
// may name the pages it is ON (`first`, the Hub + Me): they are rendered before the rest, and once each is kept the
// registry is written and `onFirst` is told (`{ ok, first: true, savedAt }`, on the same port, before the final
// answer). The rest finish after it, quietly; the final answer still speaks for every page. Nothing is said early that
// the cache does not already hold: the note is sent only after the pages AND the registry naming them are written.
async function saveOfflineCopies(data, onFirst = null) {
  const now = Date.now();
  const viewer = typeof data.viewer === 'string' ? data.viewer : '';
  const eventId = typeof data.eventId === 'string' ? data.eventId : '';
  const until = Number(data.until);
  const paths = Array.isArray(data.paths) ? data.paths.filter((p) => typeof p === 'string') : [];
  if (
    !OFFLINE_VIEWER_ID.test(viewer) ||
    !OFFLINE_EVENT_ID.test(eventId) ||
    !Number.isFinite(until) ||
    until <= now ||
    until > now + OFFLINE_MAX_KEEP_MS ||
    paths.length === 0 ||
    paths.length > OFFLINE_MAX_PAGES ||
    !paths.every((p) => {
      const owner = offlineCopyEventId(p);
      // Only the shapes, and only THIS event's address (the Hub names no event and is the supplier's own).
      return owner !== undefined && (owner === null || owner === eventId);
    })
  ) {
    return { ok: false, refused: true, savedAt: null, failed: paths };
  }
  // Each address once, under its key (a guest page's two address forms are one copy). A guest's own hub pages go
  // first: they carry the seal, and the rooms and the announcement are kept only beside a sealed hub page.
  const asked = [];
  const seen = new Set();
  for (const path of paths) {
    const key = offlineCopyKey(path);
    if (key === null || seen.has(key)) continue;
    seen.add(key);
    asked.push({ path, key, guest: guestHubAddress(path) });
  }
  // 📶 The pages the asking page is ON go first of all (M7) — then the rest of the guest's own hub pages, then the rooms.
  const firstKeys = new Set(
    (Array.isArray(data.first) ? data.first : [])
      .filter((p) => typeof p === 'string')
      .map((p) => offlineCopyKey(p))
      .filter((k) => k !== null && seen.has(k)),
  );
  const rank = (x) => (firstKeys.has(x.key) ? 0 : isGuestHubPage(x.guest) ? 1 : 2);
  asked.sort((x, y) => rank(x) - rank(y));
  const nFirst = asked.filter((x) => firstKeys.has(x.key)).length;
  const reg = await loadOfflineRegistry();
  if (reg.viewer !== viewer) {
    // 🔑 ONE VIEWER: somebody else's copies are erased before anything of this viewer's is kept.
    await forgetOfflineCopies();
    offlineRegistry.viewer = viewer;
  }
  await pruneOfflineCopies(now);
  const reg2 = offlineRegistry;
  const ev = reg2.events[eventId] || { until, pages: {} };
  ev.until = until;
  // 🧾 The version the asking page was rendered with: a copy of another version is stale however fresh its clock.
  const version = OFFLINE_COPY_VERSION.test(String(data.version || '')) ? String(data.version) : null;
  // 🧩 The build the asking page runs. A copy from another build — or from before builds were recorded — is due again: its
  // late files were never kept (`keepLoadedCode`). Unless the asking page is itself the older one (`ev.behind`).
  const build = typeof data.build === 'string' && pageBuildIn(data.build) === data.build ? data.build : null;
  const wholeFor = (key) =>
    build === null || ev.behind === build || typeof ev.pages[key] !== 'number' || key.endsWith(`/${GUEST_HUB_ANSWER}`) ||
    Boolean(ev.builds && ev.builds[key] === build);
  const behindNow = (keys) => build !== null && keys.some((k) => ev.builds && ev.builds[k] && ev.builds[k] !== build);
  const refusedBefore = refusedSpace;
  const failed = [];
  const absent = [];
  let unsealed = false;
  // 🎟 The tickets this viewer's sealed pages draw, and whether one of those pages was fetched (and passed its seal) in
  // THIS save — only then are the cookies that fetch a ticket known to be this viewer's. A ticket that is due a refresh
  // makes its sealed pages due too, so the two are always fetched together.
  const passesSeen = new Set();
  let sealedNow = false;
  const passDue = Object.values(ev.passes || {}).some((at) => typeof at !== 'number' || now - at >= OFFLINE_AUTO_REFRESH_MS);
  // 📶 Once the first pages are behind us: are they ALL kept (of this version)? Then the registry naming them is written
  // and the page is told — before a single other page is rendered. One of them not kept: nothing is said early.
  const tellFirst = async () => {
    let firstAt = Infinity;
    for (const { key } of asked.slice(0, nFirst)) {
      const at = ev.pages[key];
      const sameVersion = version === null || (ev.versions && ev.versions[key] === version);
      if (typeof at !== 'number' || !sameVersion || behindNow([key])) return;
      firstAt = Math.min(firstAt, at);
    }
    reg2.events[eventId] = ev;
    try {
      await writeOfflineRegistry();
    } catch {
      return;
    }
    onFirst({ ok: true, first: true, savedAt: firstAt, failed: [] });
  };
  for (let i = 0; i < asked.length; i++) {
    if (i === nFirst && nFirst > 0 && typeof onFirst === 'function') await tellFirst();
    const { path, key, guest } = asked[i];
    const had = typeof ev.pages[key] === 'number' ? ev.pages[key] : ev.absent && ev.absent[key];
    const sameVersion = version === null || (ev.versions && ev.versions[key] === version);
    const fresh = sameVersion && wholeFor(key) && typeof had === 'number' && now - had < OFFLINE_AUTO_REFRESH_MS;
    if (!data.force && fresh && !(passDue && isGuestHubPage(guest))) continue;
    try {
      // A guest page follows a forward (the address move's `/<event>` → `/{username}/<event>`); `guestAnswerOf` keeps
      // only one that landed on the same page. Every other shape is kept only as the page itself, never a redirect.
      const response = await fetch(new Request(offlinePageKey(path), {
        credentials: 'same-origin',
        redirect: guest ? 'follow' : 'manual',
        cache: 'no-store',
        headers: { 'X-Setnayan-Offline-Save': '1' },
      }));
      const at = Date.now();
      if (!guest) {
        const kept = isKeepablePage(response) ? await keepOfflinePage(key, response, at) : false;
        if (kept) recordOfflinePage(ev, key, at, kept);
        else failed.push(path);
        continue;
      }
      const answer = guestAnswerOf(guest, response);
      if (answer === 'absent') {
        recordAbsentPage(ev, key, at);
        absent.push(path);
        continue;
      }
      // 🔒 A room or the announcement is kept only beside the guest's own sealed hub page.
      if (answer === 'failed' || (!isGuestHubPage(guest) && !guestHubSealedIn(ev, guest.event))) {
        failed.push(path);
        continue;
      }
      const kept =
        answer === 'answer'
          ? await keepOfflineAnswer(key, response, at)
          : await keepOfflinePage(key, response, at, isGuestHubPage(guest) ? viewer : null);
      if (kept === 'unsealed') {
        unsealed = true;
        break;
      }
      if (kept) recordOfflinePage(ev, key, at, kept);
      else failed.push(path);
      if (kept && isGuestHubPage(guest)) {
        sealedNow = true;
        for (const a of kept.passes || []) passesSeen.add(a);
      }
    } catch (err) {
      noteRefusedSpace(err);
      failed.push(path);
    }
  }
  // 🎟 THE GUEST'S OWN TICKET — beside a sealed page fetched just now, with the same cookies, for this viewer only.
  if (!unsealed && sealedNow) {
    if (!ev.passes || typeof ev.passes !== 'object') ev.passes = {};
    const wanted = new Set([...passesSeen, ...Object.keys(ev.passes)].filter((a) => guestPassAddress(a) === a));
    for (const address of [...wanted].slice(0, GUEST_PASS_ROUTES.length)) {
      try {
        const response = await fetch(new Request(self.location.origin + address, {
          credentials: 'same-origin',
          redirect: 'manual',
          cache: 'no-store',
          headers: { 'X-Setnayan-Offline-Save': '1' },
        }));
        const answer = passAnswerOf(response);
        const at = Date.now();
        if (answer === 'refused') {
          // Not this guest's ticket now (signed out, removed, "can't come"): no copy, and nothing failed.
          delete ev.passes[address];
          try {
            await (await caches.open(OFFLINE_PAGES_CACHE)).delete(passCacheKey(viewer, address));
          } catch {
            // The registry no longer lists it, so it is never opened.
          }
          continue;
        }
        if (answer === 'keep' && (await keepOfflinePass(viewer, address, response, at))) ev.passes[address] = at;
        else failed.push(address);
      } catch {
        failed.push(address);
      }
    }
  }
  reg2.events[eventId] = ev;
  if (unsealed) {
    // 🔒 THE SEAL IS BROKEN: the server drew this guest's page for somebody else (a rotated QR, a removed guest, a
    // signed-out pass). Nothing of this event is kept for this viewer — the older copy goes too.
    await forgetOfflineEvent(eventId);
    return { ok: false, unsealed: true, savedAt: null, failed: paths };
  }
  try {
    // A page this viewer can no longer open: its older copy is not left to be opened with no signal.
    const cache = await caches.open(OFFLINE_PAGES_CACHE);
    for (const path of absent) {
      const key = offlineCopyKey(path);
      if (key && offlineCopySavedAt(reg2, key, now) === null) await cache.delete(offlinePageKey(key));
    }
  } catch {
    // Best-effort: the registry no longer lists it, so it is never opened.
  }
  const behind = behindNow(asked.map((x) => x.key));
  if (behind) ev.behind = build;
  else if (build !== null) delete ev.behind;
  await writeOfflineRegistry();
  // The mark speaks for every page asked (the OLDEST); a page this viewer cannot open counts at the time it was asked.
  let savedAt = Infinity;
  let keptAny = false;
  for (const { key } of asked) {
    const at = typeof ev.pages[key] === 'number' ? ev.pages[key] : ev.absent && ev.absent[key];
    if (typeof at !== 'number') {
      savedAt = null;
      break;
    }
    if (typeof ev.pages[key] === 'number') keptAny = true;
    savedAt = Math.min(savedAt, at);
  }
  if (!keptAny) savedAt = null;
  return {
    ok: failed.length === 0 && savedAt !== null && !behind,
    savedAt: savedAt === Infinity ? null : savedAt,
    failed,
    absent,
    // 💾 Why it did not land, when the phone knows: no room left, or this page is from before the last update.
    ...(failed.length > 0 && refusedSpace > refusedBefore ? { full: true } : {}),
    ...(behind ? { behind: true } : {}),
  };
}

// The copy of `path` the current viewer keeps, or null. It is marked on its <html> element
// (`data-sn-saved-copy="<saved at ms>"`; the root <html> carries suppressHydrationWarning) so the page KNOWS it is the
// copy: its mark says so, and its day-of refresh tick stands still instead of reloading the copy every 45 s.
async function offlineCopyResponse(path, arrival = null) {
  const reg = await loadOfflineRegistry();
  const at = offlineCopySavedAt(reg, path, Date.now());
  if (at === null && arrival && arrival !== path) return offlineCopyResponse(arrival);
  if (at === null) return null;
  try {
    const cache = await caches.open(OFFLINE_PAGES_CACHE);
    const kept = await cache.match(offlinePageKey(path));
    if (!kept) return null;
    const html = (await kept.text()).replace(/<html(?=[\s>])/i, `<html data-sn-saved-copy="${at}"`);
    return new Response(html, { status: 200, headers: kept.headers });
  } catch {
    return null;
  }
}

// One kept-shape navigation. NETWORK-FIRST: the network's answer is returned whenever there is one in time; the copy
// when the request failed, the browser says it is offline, or the network is silent past OFFLINE_SLOW_NAV_MS (lie-fi).
// A kept page's successful answer — even a late one — refreshes its copy.
async function offlineCopyNavigation(request, url, after, clientId = null) {
  // 📶 Either address form of a guest page opens the ONE copy kept under its bare form (`offlineCopyKey`).
  const address = url.pathname + url.search;
  const exact = offlineCopyKey(address);
  // 🔌 A4-70: an address with extra parameters opens its reduced address's copy, and never writes one.
  const reduced = exact === null ? offlineReducedKey(address) : null;
  const path = exact || reduced || address;
  const arrival = offlineArrivalKey(address);
  const guest = guestHubAddress(address);
  // 🎟 The page this navigation becomes is the viewer's saved copy: its ticket may be opened to it.
  const opened = (copy) => {
    if (copy && offlineRegistry) rememberOfflineClient(clientId, offlineRegistry.viewer);
    return copy;
  };
  if (browserSaysOffline()) {
    const copy = opened(await offlineCopyResponse(path, arrival));
    if (copy) return copy;
  }
  // 📶 LIE-FI AT THE VENUE (day-of hardening, 13 Dec 2026). Venue Wi-Fi often says "connected" while nothing gets
  // through: `navigator.onLine` is true and the fetch neither answers nor fails — for a minute or more. Waiting on it
  // left a guest at the door staring at a blank page while their saved copy sat in the cache. So the network gets
  // OFFLINE_SLOW_NAV_MS; after that, if this viewer keeps a copy of the page, the copy opens (marked as a saved copy,
  // as offline), and the network's late answer still refreshes it — or, unsealed, ends it — in the background.
  // With no copy kept, nothing changes: the navigation waits on the network as before.
  const net = fetch(request);
  net.catch(() => undefined); // a late failure after the copy opened is not an unhandled rejection
  let response;
  try {
    const first = await settleWithin(net, OFFLINE_SLOW_NAV_MS);
    if (first === SLOW_NETWORK) {
      const copy = opened(await offlineCopyResponse(path, arrival));
      if (copy) {
        after.push(net.then((late) => keepFreshCopy(late)).catch(() => undefined));
        return copy;
      }
      response = await net;
    } else {
      response = first;
    }
  } catch (err) {
    const copy = opened(await offlineCopyResponse(path, arrival));
    if (copy) return copy;
    const shell = await caches.match('/offline.html');
    if (shell) return shell;
    throw err;
  }
  const kept = keepFreshCopy(response);
  if (kept) after.push(kept);
  return response;

  // A kept page's successful answer refreshes its copy. Returns the work (for the caller's `after`), or null.
  function keepFreshCopy(answer) {
    if (exact === null || !isKeepablePage(answer)) return null;
    const copy = answer.clone();
    return withOfflineLock(async () => {
      const reg = await loadOfflineRegistry();
      const now = Date.now();
      if (offlineCopySavedAt(reg, path, now) === null) return; // not a page this viewer keeps
      // 🔒 A guest's hub page must still name the viewer who keeps it; one that does not (a rotated QR, a removed
      // guest) ends that event's copy. A room rides on the event's sealed hub page, as it did when it was saved.
      const seal = guest && isGuestHubPage(guest) ? reg.viewer : null;
      const kept = await keepOfflinePage(path, copy, now, seal);
      if (kept === 'unsealed') {
        await forgetOfflineEvent(guest.event);
        return;
      }
      if (!kept) return; // 🧾 a page that could not read its schedule: the older copy stays
      if (seal) rememberOfflineClient(clientId, seal); // 🎟 drawn for this viewer, and sealed so
      for (const id of Object.keys(reg.events)) {
        const ev = reg.events[id];
        if (ev && ev.until > now && ev.pages && typeof ev.pages[path] === 'number') recordOfflinePage(ev, path, now, kept);
      }
      await writeOfflineRegistry();
    }).catch(() => undefined);
  }
}

/** How long a kept page's navigation waits on the network before its saved copy opens (lie-fi, above). */
const OFFLINE_SLOW_NAV_MS = 6000;
const SLOW_NETWORK = Symbol('slow-network');

/** `promise`'s own outcome if it settles within `ms`; otherwise SLOW_NETWORK (the promise keeps running). */
function settleWithin(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(SLOW_NETWORK), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

// 📣 THE ANNOUNCEMENT'S ANSWER — R18 "home with the latest announcement". The card asks `/<event>/announcement` on
// every open (a fetch, not a navigation). NETWORK-FIRST like every kept page: with signal it is the network's answer
// (and the kept answer is refreshed from it); with none, the answer this viewer last kept — so the coordinator's last
// words stay on the saved hub. Answered only when the registry in memory lists it, or the browser says it is offline.
async function offlineAnswerFetch(request, key, after) {
  const kept = async () => {
    const reg = await loadOfflineRegistry();
    if (offlineCopySavedAt(reg, key, Date.now()) === null) return null;
    try {
      const cache = await caches.open(OFFLINE_PAGES_CACHE);
      return (await cache.match(offlinePageKey(key))) || null;
    } catch {
      return null;
    }
  };
  if (browserSaysOffline()) {
    const copy = await kept();
    if (copy) return copy;
  }
  let response;
  try {
    response = await fetch(request);
  } catch (err) {
    const copy = await kept();
    if (copy) return copy;
    throw err;
  }
  const g = guestHubAddress(key);
  if (g && guestAnswerOf(g, response) === 'answer') {
    const copy = response.clone();
    after.push(
      withOfflineLock(async () => {
        const reg = await loadOfflineRegistry();
        const now = Date.now();
        if (offlineCopySavedAt(reg, key, now) === null) return;
        const k = await keepOfflineAnswer(key, copy, now);
        for (const id of Object.keys(reg.events)) {
          const ev = reg.events[id];
          if (ev && ev.until > now && ev.pages && typeof ev.pages[key] === 'number') recordOfflinePage(ev, key, now, k);
        }
        await writeOfflineRegistry();
      }).catch(() => undefined),
    );
  }
  return response;
}

function maybeServeOfflineAnswer(event, request, url) {
  if (request.mode === 'navigate' || request.method !== 'GET') return false;
  const g = guestHubAddress(url.pathname + url.search);
  if (!g || g.suffix !== `/${GUEST_HUB_ANSWER}`) return false;
  const listed = offlineRegistry ? offlineCopySavedAt(offlineRegistry, g.key, Date.now()) !== null : null;
  if (!(listed === true || (listed === null && browserSaysOffline()))) return false;
  const after = [];
  let release;
  event.waitUntil(
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  event.respondWith(
    offlineAnswerFetch(request, g.key, after).finally(() => {
      Promise.allSettled(after).then(() => release());
    }),
  );
  return true;
}

// The fetch handler's synchronous decision for a navigation (see 🍎 SAFARI above). Returns true when it answered.
function maybeServeOfflineCopy(event, request, url) {
  // The address is the path plus its query: a query is only ever part of a shape where the shape spells it out
  // (`?tab=schedule`, a guest page's `?tab=me`); any other query is never answered from a copy — except a guest hub
  // address's reduced form (A4-70, `offlineReducedKey`), which opens and never writes.
  const address = url.pathname + url.search;
  // 🔌 A4-70: a guest hub address with extra parameters (the camera's ✕) is answered by its reduced address's copy.
  const key = offlineCopyKey(address) ?? offlineReducedKey(address);
  if (key === null) return false;
  if (request.destination && request.destination !== 'document') return false;
  // 🔑 THE MAKER ASKS ONCE — a GUEST page the host's app opens (from /dashboard/ or /site-editor/) is the browser's
  // alone, exactly as before R18. A coordinator's own pages (Home → Check-in desk) are still answered.
  if (guestHubAddress(address) && isHostAppNavigation(request, url)) return false;
  const keeps = (k) => k !== null && offlineCopySavedAt(offlineRegistry, k, Date.now()) !== null;
  const listed = offlineRegistry ? keeps(key) || keeps(offlineArrivalKey(address)) : null;
  if (!(listed === true || (listed === null && (browserSaysOffline() || !IS_WEBKIT)))) return false;
  const after = [];
  let release;
  event.waitUntil(
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  event.respondWith(
    offlineCopyNavigation(request, url, after, event.resultingClientId || null).finally(() => {
      Promise.allSettled(after).then(() => release());
    }),
  );
  return true;
}

// 🎟 THE GUEST'S OWN TICKET, ASKED FOR (the `<img>` on Me, "Save my ticket"). NETWORK-FIRST like every kept page: with
// signal it is the network's answer — and, to the viewer's own page, that answer refreshes the kept picture (or, a
// refusal, erases it). With none, the kept picture — only to a page the worker knows is the viewer's (`clientIsViewer`);
// any other page gets the failure, and draws its own fallback (the code in the page). Answered only when the registry in
// memory lists the ticket, or the browser says it is offline.
async function offlinePassFetch(request, address, clientId, after) {
  const kept = async () => {
    const reg = await loadOfflineRegistry();
    if (!clientIsViewer(clientId, reg) || offlinePassSavedAt(reg, address, Date.now()) === null) return null;
    try {
      const cache = await caches.open(OFFLINE_PAGES_CACHE);
      return (await cache.match(passCacheKey(reg.viewer, address))) || null;
    } catch {
      return null;
    }
  };
  if (browserSaysOffline()) {
    const copy = await kept();
    if (copy) return copy;
  }
  // 📶 Lie-fi (see `offlineCopyNavigation`): the network gets OFFLINE_SLOW_NAV_MS, then the kept ticket answers — to
  // the viewer's own page only, as offline — and the late answer still refreshes or erases it.
  const net = fetch(request);
  net.catch(() => undefined);
  let response;
  try {
    const first = await settleWithin(net, OFFLINE_SLOW_NAV_MS);
    if (first === SLOW_NETWORK) {
      const copy = await kept();
      if (copy) {
        after.push(net.then((late) => keepFreshPass(late)).catch(() => undefined));
        return copy;
      }
      response = await net;
    } else {
      response = first;
    }
  } catch (err) {
    const copy = await kept();
    if (copy) return copy;
    throw err;
  }
  const fresh = keepFreshPass(response);
  if (fresh) after.push(fresh);
  return response;

  // The network's answer, to the viewer's own page, refreshes the kept picture (or, a refusal, erases it).
  function keepFreshPass(response) {
    const answer = passAnswerOf(response);
    if (answer === 'failed') return null;
    const copy = answer === 'keep' ? response.clone() : null;
    return (
      withOfflineLock(async () => {
        const reg = await loadOfflineRegistry();
        // 🔒 Only the viewer's own page speaks for the viewer's ticket: a stranger's answer is never kept, and a
        // stranger's refusal says nothing about the viewer's pass.
        if (!clientIsViewer(clientId, reg)) return;
        const now = Date.now();
        if (offlinePassSavedAt(reg, address, now) === null) return;
        if (answer === 'refused') {
          await forgetOfflinePass(address);
          return;
        }
        if (!(await keepOfflinePass(reg.viewer, address, copy, now))) return;
        for (const id of Object.keys(reg.events)) {
          const ev = reg.events[id];
          if (ev && ev.until > now && ev.passes && typeof ev.passes[address] === 'number') ev.passes[address] = now;
        }
        await writeOfflineRegistry();
      }).catch(() => undefined)
    );
  }
}

function maybeServeOfflinePass(event, request, url) {
  if (request.mode === 'navigate' || request.method !== 'GET' || url.host !== self.location.host) return false;
  const address = guestPassAddress(url.pathname + url.search);
  if (!address) return false;
  const listed = offlineRegistry ? offlinePassSavedAt(offlineRegistry, address, Date.now()) !== null : null;
  if (!(listed === true || (listed === null && browserSaysOffline()))) return false;
  const after = [];
  let release;
  event.waitUntil(
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  event.respondWith(
    offlinePassFetch(request, address, event.clientId || null, after).finally(() => {
      Promise.allSettled(after).then(() => release());
    }),
  );
  return true;
}

// ---------------------------------------------------------------------------
// A DEVELOPMENT HOST GETS A PASS-THROUGH WORKER (2026-10-09). This worker is
// registered wherever the app runs, `next dev` included — and on a dev server
// the files behind /_next/static are NOT content-hashed: the same URL holds new
// bytes after every edit. The stale-while-revalidate above then answered every
// such script from the cache first, so the first load after each change ran the
// PREVIOUS script against the NEW html and css, and a reviewer judged code that
// had already been replaced.
//   On a development host this worker therefore never reads a cache, never
//   writes one (no install pre-cache, no PRELOAD_ASSETS), and never calls
//   respondWith — every request goes straight to the network, natively. When it
//   activates there it also deletes every cache an earlier copy of it made and
//   claims its clients, so a worker that was already installed (and serving
//   stale scripts) is replaced and stops on the next load.
//   Development host = localhost · 127.0.0.1 · [::1] · *.localhost · *.test ·
//   a private LAN address (10.* · 172.16–31.* · 192.168.*). A production host
//   is none of these, and every handler below behaves there exactly as before.
// ---------------------------------------------------------------------------
function isDevHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
  if (host.endsWith('.localhost') || host.endsWith('.test')) return true;
  const ip = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ip) return false;
  const [a, b, c, d] = ip.slice(1).map(Number);
  if (a > 255 || b > 255 || c > 255 || d > 255) return false;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
const DEV_HOST = isDevHost(self.location.hostname);
// 📶 Read the saved-copy registry as the worker starts, so a navigation a moment later can be decided from memory.
if (!DEV_HOST) loadOfflineRegistry().catch(() => undefined);

// Every cache this worker ever made is named `setnayan-…` (the versioned ones and
// the deploy-surviving immutable one). Nothing else on the origin is touched.
async function forgetMyCaches() {
  const keys = await caches.keys();
  await Promise.all(keys.filter((key) => key.startsWith('setnayan-')).map((key) => caches.delete(key)));
  for (const name of Object.keys(lru)) {
    lru[name].clear();
  }
  immutableIndex = null;
  offlineRegistry = null;
}

self.addEventListener('install', (event) => {
  // A development host pre-caches nothing: it takes over at once (skipWaiting)
  // and its activate step clears whatever an older copy kept.
  if (DEV_HOST) {
    self.skipWaiting();
    return;
  }
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  if (DEV_HOST) {
    event.waitUntil(forgetMyCaches().then(() => self.clients.claim()));
    return;
  }
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !KNOWN_CACHES.includes(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim())
      // A host back after a month: drop the code nobody has asked for in 30
      // days now, not only the next time something new is stored. Best-effort.
      .then(() =>
        withImmutableLock(async () => {
          if (await enforceImmutableLimits()) await writeImmutableIndex();
        }).catch(() => undefined),
      )
      // 📶 An event whose window has closed: its saved pages go now.
      .then(() => withOfflineLock(() => pruneOfflineCopies(Date.now())).catch(() => undefined)),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'CACHE_BUST') {
    event.waitUntil(clearAllCaches());
    return;
  }

  // 🧹 A guest's sign-out confirmed with no signal: nothing goes by, so the page says which one (`sign-out-holds.tsx`).
  if (data.type === 'GUEST_SIGNED_OUT') {
    const port = event.ports && event.ports[0];
    const at = typeof data.path === 'string' ? sameOriginUrl(data.path) : null;
    const forget = !DEV_HOST && at ? signOutForget({ mode: 'navigate' }, at) : null;
    const done = () => port && port.postMessage({ ok: true });
    event.waitUntil((forget && forget !== '*' ? eraseForSignOut(forget) : Promise.resolve()).then(done, done));
    return;
  }

  // 📶 THE SAVED COPY (see "THE SAVED COPY FOR A NO-SIGNAL VENUE"). Each answers on the message's port, if it sent one.
  if (data.type === 'OFFLINE_SAVE' || data.type === 'OFFLINE_CODE' || data.type === 'OFFLINE_VIEWER' || data.type === 'OFFLINE_FORGET') {
    const port = event.ports && event.ports[0];
    const reply = (result) => {
      try {
        if (port) port.postMessage(result);
      } catch {
        // The page has gone.
      }
    };
    if (DEV_HOST) {
      // A development host keeps nothing (see "A DEVELOPMENT HOST" above) — and says so.
      reply({ ok: false, dev: true, savedAt: null, failed: [] });
      return;
    }
    // 💾 On a phone with no room at all even the list of what is kept cannot be written: that is said too.
    const broke = (err) => reply({ ok: false, savedAt: null, failed: [], ...(isNoSpace(err) ? { full: true } : {}) });
    if (data.type === 'OFFLINE_CODE') {
      // Not behind the copies' lock: the first pages say "Saved" while the rest are still being asked for (M7).
      const after = (work) => event.waitUntil(withOfflineLock(work).catch(() => undefined));
      event.waitUntil(keepLoadedCode(data, after).then(reply, broke));
      return;
    }
    // 🎟 The page says whose it is (its viewer is drawn by the server: the seal's own rule) — its ticket may be opened to it.
    if (data.type !== 'OFFLINE_FORGET' && event.source && typeof event.source.id === 'string') {
      rememberOfflineClient(event.source.id, data.viewer);
    }
    const work =
      data.type === 'OFFLINE_SAVE'
        ? withOfflineLock(() => saveOfflineCopies(data, (first) => reply(first)))
        : data.type === 'OFFLINE_FORGET'
          ? withOfflineLock(() =>
              // 🔒 F-W1-82: a signed-out page's wipe erases the day-of guest pages too, never only the saved copies.
              // 📶 The supplier's queued work is NOT erased here: this wipe also runs when a session is merely lost (an
              // expired token, a password reset). Only a deliberate sign-out (`/auth/sign-out`, below) erases it.
              Promise.all([forgetOfflineCopies(), forgetGuestPages(null).catch(() => undefined)]).then(() => ({ ok: true })),
            )
          : withOfflineLock(async () => {
              /* 🔒 ONE VIEWER AT A TIME — FOR EVERY CACHE THAT HOLDS A PERSON'S PAGES (walk 13 Nov 2026, F-W1-82: after an
                 account switch the day-of cache still held four other logins' Event Hub pages). The viewer is recorded on
                 EVERY signed-in load now, not only when a copy is saved — so a switch is always seen — and a different
                 viewer, or an unknown one (nothing on record yet), erases the saved copies AND the day-of guest pages. */
              const reg = await loadOfflineRegistry();
              const viewer = typeof data.viewer === 'string' ? data.viewer : '';
              if (!viewer) return { ok: true };
              if (reg.viewer !== viewer) {
                await forgetOfflineCopies();
                await forgetGuestPages(null).catch(() => undefined);
                offlineRegistry = emptyOfflineRegistry();
                offlineRegistry.viewer = viewer;
                await writeOfflineRegistry().catch(() => undefined);
              }
              return { ok: true };
            });
    event.waitUntil(work.then(reply, broke));
    return;
  }

  // Iteration 0036 — event-day pre-load. Page sends a list of image URLs
  // (guest avatars, mood-board thumbnails, save-the-date previews) to warm
  // into IMAGE_CACHE so the dashboard renders offline on event day. Plays
  // nice with the route-scoped LRU + max-age expiration in IMAGE_CACHE.
  if (data.type === 'PRELOAD_ASSETS') {
    if (DEV_HOST) return; // a development host writes no cache
    // 🔑 THE MAKER ASKS ONCE — a host canvas, a host preview or a framed page
    // asked: nothing is fetched (this was the bare `/<slug>` after every canvas
    // load). And no sender can have a host canvas address kept.
    if (isHostCanvasClient(event.source)) return;
    // 📶 …and a guest's Event Hub page is never fetched or kept here (R18): it lives in the viewer's own saved copy
    // alone (`isGuestPageUrl`) — an older page that still posts its own address costs no render and keeps nothing.
    const urls = Array.isArray(data.urls)
      ? data.urls.filter((u) => {
          if (typeof u !== 'string') return false;
          const at = sameOriginUrl(u);
          return !(at && isHostCanvasUrl(at)) && !isGuestPageUrl(u);
        })
      : [];
    if (urls.length === 0) return;

    event.waitUntil(
      (async () => {
        const cache = await caches.open(IMAGE_CACHE);
        await Promise.all(
          urls.map(async (url) => {
            try {
              const res = await fetch(url, { mode: 'no-cors' });
              // `no-cors` responses are opaque but still cacheable. Skip
              // anything the browser flagged as a real failure.
              if (!res || (res.status >= 400 && res.type !== 'opaque')) return;
              await cache.put(url, res.clone());
              recordAccess(IMAGE_CACHE, url);
            } catch {
              // Best-effort warm-up; ignore network errors for individual
              // URLs so one bad asset doesn't tank the whole preload.
            }
          }),
        );
        await enforceLimits(IMAGE_CACHE);
      })(),
    );
  }
});

self.addEventListener('fetch', (event) => {
  // A development host: no respondWith, no cache read, no cache write — the
  // request goes straight to the network (see "A DEVELOPMENT HOST" above).
  if (DEV_HOST) return;
  const request = event.request;
  const url = new URL(request.url);

  // 🧹 A sign-out goes by (any method — the guest's is a POST): erase what it signs out of. Never answered here.
  const forget = signOutForget(request, url);
  if (forget) event.waitUntil(eraseForSignOut(forget));

  if (request.method !== 'GET') return;

  // 🎟 The guest's own ticket (`/api/guest/pass-card`, `/api/guest/qr`): network-first, the viewer's kept picture with no
  // signal — the ONE exception to the rule below, and only at the exact addresses `guestPassAddress` allows.
  if (maybeServeOfflinePass(event, request, url)) return;

  // Never cache auth / API / Supabase traffic — auth state needs fresh reads.
  if (
    url.pathname.startsWith('/auth/') ||
    url.pathname.startsWith('/api/') ||
    url.pathname === '/health' ||
    url.host !== self.location.host
  ) {
    return;
  }

  // Content-hashed build files: kept across deploys, CacheFirst. Routed by
  // PATH, not request.destination — a prefetch/preload asks with an empty
  // destination and must land in the same place as the <script> that later
  // uses it. A Range request (media seeking) is left to the network: a 206 is
  // not cacheable and a whole-file 200 is not what it asked for.
  if (isImmutableBuildFile(url) && !request.headers.has('range')) {
    serveImmutable(event, url);
    return;
  }

  const routedCache = cacheNameFor(request);

  if (routedCache === IMAGE_CACHE || routedCache === FONT_CACHE) {
    event.respondWith(cacheFirst(routedCache, request));
    return;
  }

  if (routedCache === STATIC_CACHE) {
    event.respondWith(staleWhileRevalidate(routedCache, request));
    return;
  }

  // 📣 The announcement card's ask (`/<event>/announcement`, a fetch): network-first, the kept answer with no signal.
  if (maybeServeOfflineAnswer(event, request, url)) return;

  // NETWORK-FIRST for every page HTML (owner 2026-06-19): always fetched fresh when online, a saved copy ONLY when the
  // network fails. The old stale-while-revalidate served the PREVIOUS build's HTML (→ old JS chunks) on the first visit
  // after every deploy — so couples/owners saw stale pages and thought nothing shipped.
  const isNavigation =
    request.mode === 'navigate' || request.destination === 'document';
  // 🔑 A pass hop is the browser's alone — no respondWith, no cache, no fallback.
  if (isNavigation && isGuestPassHop(url)) return;
  // 📶 The viewer's own saved pages — a coordinator's / supplier's event page (EV3) and, since R18, every Event Hub
  // page a guest can open: network-first, the saved copy only with no signal. Checked BEFORE the host-app rule below —
  // that rule is about GUEST pages opened from the host's app (`maybeServeOfflineCopy` asks it itself for those), and
  // its referrer test would otherwise hand Home → Check-in desk back to the browser.
  if (isNavigation && maybeServeOfflineCopy(event, request, url)) return;
  // 🔑 So is a page the host's app asks for (the Maker's canvas, a stage
  // preview, a miniature): one request, the browser's, and no copy kept.
  if (isNavigation && isHostAppNavigation(request, url)) return;

  if (isNavigation && request.method === 'GET' && isHelpNavigation(url)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches
              .open(HELP_CACHE)
              .then((cache) => cache.put(request, clone))
              .then(() => {
                recordAccess(HELP_CACHE, request.url);
                return enforceLimits(HELP_CACHE);
              })
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match(request).then((c) => c ?? caches.match('/offline.html'))),
    );
    return;
  }

  // Every OTHER navigation (dashboard · login · auth · marketing — all but the
  // saved-copy shapes above) is left to the browser: we deliberately do NOT call event.respondWith for it, so the
  // request goes straight to the network natively.
  //
  // WHY (Safari "Service Worker context closed" crash · 2026-07-03): WebKit
  // aggressively terminates the SW context during a navigation — most often in
  // the install→skipWaiting()→clients.claim() handover window a returning user
  // hits on nearly every visit (our sw.js bytes change per deploy, so the
  // worker updates constantly). If we're mid-`respondWith(fetch(navigation))`
  // when Safari kills the context, WebKit fails the WHOLE navigation with
  // "Service Worker context closed (WebKitInternal:0)" instead of retrying on
  // the network. Login was the reproducer: POST → server-action redirect → GET
  // /dashboard navigation, intercepted right inside that handover window.
  //
  // The generic shell-cache offline fallback we used to serve here bought
  // almost nothing — the dashboard / login / auth surfaces all need the network
  // + a live auth session anyway — so it never justified crashing live logins.
  // The genuinely-offline navigations — the viewer's own saved pages, a guest's
  // Event Hub among them — are intercepted above; asset caching (images / fonts / JS / CSS) is
  // unaffected because those aren't navigations. Not intercepting app
  // navigations also *helps* freshness: they can never serve a stale shell.
  return;
});

// ---------------------------------------------------------------------------
// Web Push (compliance/push-offline — Apple guideline 4.2).
//
// 🔑 TWO PAYLOAD SHAPES, AND THE ONE EVERY NOTICE ACTUALLY SENDS WAS IGNORED.
// `lib/web-push.ts` (the funnel every emitNotification push goes through) sends
//   { title, body, url, tag, badge }     — top level, no `data`
//   (written ONLY by `pushWireBody` in lib/push-message.ts)
// while this handler only ever read the older vendor-thread shape
//   { title, body, data: { thread_id?, type? } }
// so until 2026-10-31 every notice arrived tagged 'setnayan-vendor' and a tap
// opened /vendor-dashboard — a host tapping "Maria RSVP'd" landed on a supplier
// screen. Both shapes are read now: `url` and `tag` first, then `data.*`.
//
// The tap opens `url` only when it is a same-origin PATH ("/dashboard/…"); any
// other value falls back, so a payload can never send the phone off-site.
//
// Best-effort and defensive: a malformed payload shows a generic Setnayan
// notification rather than throwing inside the push event.
// ---------------------------------------------------------------------------
function pushTargetPath(data) {
  const url = data && typeof data.url === 'string' ? data.url : '';
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  if (data && data.thread_id) {
    return `/vendor-dashboard/messages?thread=${encodeURIComponent(data.thread_id)}`;
  }
  return '/dashboard';
}

self.addEventListener('push', (event) => {
  /** @type {{ title?: string, body?: string, url?: string, tag?: string, badge?: number, data?: Record<string,string> }} */
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'Setnayan', body: event.data ? event.data.text() : '' };
  }

  const title = payload.title || 'Setnayan';
  const nested = (payload.data && typeof payload.data === 'object') ? payload.data : {};
  const data = { ...nested };
  if (typeof payload.url === 'string') data.url = payload.url;
  const tag = (typeof payload.tag === 'string' && payload.tag) || nested.thread_id || 'setnayan';
  const options = {
    body: payload.body || '',
    // Use the existing SVG icon at the public root (icon-192.svg).
    // Chromium supports SVG notification icons; Safari ignores the icon field.
    icon: '/icon-192.svg',
    badge: '/icon-192.svg',
    // 🔁 REPLACES, NEVER STACKS (owner 2026-10-31): a newer notice with the same
    // tag replaces the older one — one per conversation, one per event for guest
    // replies ("rsvp:<eventId>") — and `renotify` makes the replacement buzz
    // again instead of swapping in silently.
    tag,
    renotify: true,
    // Carry the structured data so notificationclick can route correctly.
    data,
  };

  // The app badge — the unread count, where the platform draws one.
  const badgeCount = typeof payload.badge === 'number' ? payload.badge : null;
  const badgeWork =
    badgeCount !== null && self.navigator && 'setAppBadge' in self.navigator
      ? (badgeCount > 0 ? self.navigator.setAppBadge(badgeCount) : self.navigator.clearAppBadge()).catch(() => {})
      : Promise.resolve();

  event.waitUntil(Promise.all([self.registration.showNotification(title, options), badgeWork]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = pushTargetPath(event.notification.data || {});

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Focus an existing tab if one is already open, else open a new one.
        for (const client of clientList) {
          if ('focus' in client) {
            client.navigate(target).catch(() => {});
            return client.focus();
          }
        }
        if (self.clients.openWindow) return self.clients.openWindow(target);
        return undefined;
      }),
  );
});

// ---------------------------------------------------------------------------
// Background Sync stub (bonus) — flush queued day-of guestbook submissions
// once connectivity returns. The page enqueues entries in IndexedDB and
// registers a 'guestbook-sync' sync; here we replay them. This is a
// best-effort stub: the IndexedDB queue + POST endpoint are owned by the
// page/feature code, so we no-op gracefully when neither exists yet.
// ---------------------------------------------------------------------------
self.addEventListener('sync', (event) => {
  if (event.tag === 'guestbook-sync') {
    event.waitUntil(flushGuestbookQueue());
  }
  if (event.tag === OFFLINE_SYNC_TAG) {
    event.waitUntil(offlineSyncPass());
  }
});

// ---------------------------------------------------------------------------
// 📶 THE SUPPLIER'S QUEUE IS SENT WITH THE APP CLOSED (controller review #2 item 5 · owner R16, DECISION_LOG 24 Nov "The
// supplier dashboard works offline"). The browser fires `setnayan-offline-sync` when the signal returns — armed by
// `lib/offline/sync-daemon.ts` `registerSyncDaemon`, which the supplier queue calls every time it keeps an action — and
// this worker then sends the `supplier_queue` store ITSELF to the ONE stable route, with the person's own cookies: the
// same POST `lib/offline/supplier-wire.ts` makes (held equal by `lib/offline/the-queue-is-sent-with-the-app-closed.test.ts`).
// It replaces `sw-offline.js`, which only messaged open windows and, registered at this same scope, replaced this worker.
// Open windows are still told (`TRIGGER_SYNC`), so a page that is open sends its other queues too.
//   · ONE SENDER AT A TIME: the Web Lock `setnayan-offline-supplier`, the one a tab's send takes. Held = skip this pass.
//   · THE SERVER DECIDES WHO MAY SEND: an item made by another account, in another shop, or with no session answers
//     "retry" and stays — exactly what a tab is told (`lib/supplier-offline/engine.server.ts`).
//   · NOTHING IS DROPPED HERE: a final answer moves the item to `supplier_outcomes` (the page shows it); "waiting" is not a
//     try; an answer this worker does not recognise IS a try and the item stays. Only the page gives up on an item, and it
//     says so (`noteGaveUp`).
//   · NO SIGNAL AFTER ALL: the pass fails, so the browser tries the sync again later.
//   · NOTHING IS CREATED: the database is opened with no version, and an open that would create it is aborted.
// ---------------------------------------------------------------------------
const OFFLINE_SYNC_TAG = 'setnayan-offline-sync';
const SUPPLIER_OFFLINE_ROUTE = '/api/offline/supplier-sync';
const SUPPLIER_OFFLINE_WIRE = 1;
const SUPPLIER_OFFLINE_LOCK = 'setnayan-offline-supplier';
// lib/offline/sync-daemon.ts OFFLINE_MAX_RETRY_COUNT — past it the page gives up, with a note; the worker leaves it alone.
const SUPPLIER_OFFLINE_MAX_TRIES = 50;
// Nothing was really sent (lib/offline/service-handlers/supplier-handler.ts WAITING): never a try.
const SUPPLIER_OFFLINE_WAITING = new Set(['offline', 'signed_out', 'other_member', 'other_shop', 'update', 'busy', 'waiting_parent']);
// The answers that end an item (lib/supplier-offline/kinds.ts SYNC_STATUSES without `retry`).
const SUPPLIER_OFFLINE_FINAL = new Set(['applied', 'clash', 'needs_reconfirm', 'no_gifts_left', 'confirm_claim', 'refused']);

async function offlineSyncPass() {
  try {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) w.postMessage({ type: 'TRIGGER_SYNC' });
  } catch {
    /* no window to tell */
  }
  const locks = self.navigator && self.navigator.locks;
  if (locks && typeof locks.request === 'function') {
    // A held lock = a tab is sending right now: this pass is done.
    return locks.request(SUPPLIER_OFFLINE_LOCK, { ifAvailable: true }, (lock) => (lock ? sendSupplierQueue() : undefined));
  }
  return sendSupplierQueue();
}

function openOfflineDbAsIs() {
  return new Promise((resolve) => {
    if (!('indexedDB' in self)) return resolve(null);
    let req;
    try {
      req = indexedDB.open('setnayan_offline');
    } catch {
      return resolve(null);
    }
    req.onupgradeneeded = () => {
      // The page owns the schema: a database this would CREATE is not made here.
      try {
        req.transaction && req.transaction.abort();
      } catch {
        /* ignore */
      }
    };
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      if (!db.objectStoreNames.contains('supplier_queue') || !db.objectStoreNames.contains('supplier_outcomes')) {
        db.close();
        return resolve(null);
      }
      resolve(db);
    };
  });
}

function offlineTx(db, stores, mode, work) {
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(stores, mode);
    } catch (err) {
      return reject(err);
    }
    let out;
    const req = work(tx);
    if (req) req.onsuccess = () => (out = req.result);
    tx.oncomplete = () => resolve(out);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('offline store'));
  });
}

/** One POST, as `supplier-wire.ts` makes it. null = no signal (the pass stops and the sync is tried again later). */
async function postSupplierItem(payload) {
  let res;
  try {
    res = await fetch(SUPPLIER_OFFLINE_ROUTE, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ v: SUPPLIER_OFFLINE_WIRE, op: 'sync', fields: { item: JSON.stringify(payload) } }),
    });
  } catch {
    return null;
  }
  if (res.status === 409) return { wait: 'update' };
  if (res.status === 429) return { wait: 'busy' };
  if (!res.ok) return null;
  try {
    const json = await res.json();
    return json && json.v === SUPPLIER_OFFLINE_WIRE && json.reply ? { reply: json.reply } : { tried: true };
  } catch {
    return { tried: true };
  }
}

/** What one answer does to the item: `done` (with the note to keep, if any), `wait`, or `tried`. */
function supplierAnswer(payload, answer) {
  if ('wait' in answer) return { wait: true };
  if ('tried' in answer) return { tried: true };
  const r = answer.reply;
  if (!r || r.op !== 'sync') return { tried: true };
  if (r.ok === false) {
    if (r.retry) return SUPPLIER_OFFLINE_WAITING.has(r.why) ? { wait: true } : { tried: true };
    return { done: { status: 'refused', why: String(r.why || ''), itemId: payload.itemId, kind: payload.kind } };
  }
  const reply = r.reply;
  if (!reply || typeof reply !== 'object' || reply.itemId !== payload.itemId) return { tried: true };
  if (reply.status === 'retry') return SUPPLIER_OFFLINE_WAITING.has(reply.why) ? { wait: true } : { tried: true };
  if (!SUPPLIER_OFFLINE_FINAL.has(reply.status)) return { tried: true };
  return { done: reply };
}

async function sendSupplierQueue() {
  const db = await openOfflineDbAsIs();
  if (!db) return;
  let noSignal = false;
  try {
    const items = (await offlineTx(db, ['supplier_queue'], 'readonly', (tx) => tx.objectStore('supplier_queue').getAll())) || [];
    items.sort((a, b) => (a.queued_at < b.queued_at ? -1 : a.queued_at > b.queued_at ? 1 : 0));
    for (const item of items) {
      const p = item && item.payload;
      if (!p || p.v !== 1 || typeof p.itemId !== 'string' || typeof p.member !== 'string') continue;
      if (item.retry_count >= SUPPLIER_OFFLINE_MAX_TRIES) continue;
      // 📎 A message carrying a file the page has not uploaded yet: only the page can prepare (compress) and upload it
      // (`supplier-handler.ts` `sendKeptFile`), so it waits for the page. The bytes never ride a sync.
      if (p.file && !(p.fields && typeof p.fields.attachment_ref === 'string')) continue;
      const { file: _bytes, ...sendable } = p;
      const answer = await postSupplierItem(sendable);
      if (answer === null) {
        noSignal = true;
        break;
      }
      const step = supplierAnswer(p, answer);
      if (step.done) {
        const note = step.done.status === 'applied'
          ? null
          : { id: p.itemId, member: p.member, shop: p.shop, item: sendable, reply: step.done, answeredAt: new Date().toISOString() };
        await offlineTx(db, ['supplier_queue', 'supplier_outcomes'], 'readwrite', (tx) => {
          if (note) tx.objectStore('supplier_outcomes').put(note);
          tx.objectStore('supplier_queue').delete(item.item_id);
        });
      } else if (step.tried) {
        await offlineTx(db, ['supplier_queue'], 'readwrite', (tx) => {
          tx.objectStore('supplier_queue').put({ ...item, retry_count: (item.retry_count || 0) + 1, last_error: 'Setnayan couldn’t check it just now — it will try again.' });
        });
      }
      // `wait`: nothing was really sent — the item stays exactly as it was.
    }
  } finally {
    db.close();
  }
  if (noSignal) throw new Error('no signal — the browser tries this sync again later');
}

async function flushGuestbookQueue() {
  try {
    // The guestbook feature stores pending entries under this IndexedDB store.
    // If the DB/store isn't present, openGuestbookDb resolves null and we exit.
    const db = await openGuestbookDb();
    if (!db) return;
    const entries = await idbGetAll(db, 'pending');
    for (const entry of entries) {
      try {
        const res = await fetch('/api/guestbook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(entry.payload),
        });
        if (res.ok) await idbDelete(db, 'pending', entry.id);
      } catch {
        // Leave it queued; the next sync attempt retries.
      }
    }
  } catch {
    // No queue yet / IndexedDB unavailable — nothing to flush.
  }
}

function openGuestbookDb() {
  return new Promise((resolve) => {
    if (!('indexedDB' in self)) return resolve(null);
    let req;
    try {
      req = indexedDB.open('setnayan-guestbook', 1);
    } catch {
      return resolve(null);
    }
    // Do NOT create the store here — the page owns the schema. If it doesn't
    // exist yet, treat the queue as empty.
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('pending')) {
        db.close();
        return resolve(null);
      }
      resolve(db);
    };
    req.onerror = () => resolve(null);
    req.onupgradeneeded = () => {
      // Abort our own upgrade so we never race the page's schema definition.
      try {
        req.transaction && req.transaction.abort();
      } catch {
        /* ignore */
      }
      resolve(null);
    };
  });
}

function idbGetAll(db, store) {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function idbDelete(db, store, key) {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
