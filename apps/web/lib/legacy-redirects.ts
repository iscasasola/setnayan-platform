import { articleHref, JOURNAL_DRAFT_SLUGS, journalArticleSlug } from '@/lib/journal-move';
/**
 * lib/legacy-redirects.ts — the ONE map of retired page paths that still
 * forward, read by `middleware.ts`.
 *
 * ─── WHY THESE LIVE HERE AND NOT AS PAGES OR next.config REDIRECTS ──────────
 * Each retired path used to be a `page.tsx` whose only job was `redirect(...)`
 * (or, since 2026-10-02, a real page folded into /admin/categories).
 * A redirect-only page is still a deployed route, and Vercel caps a project at
 * 2,048 routes (a production deploy was rejected at 2,057). A `next.config`
 * `redirects()` rule costs a route too. A middleware forward costs NONE — it is
 * not in the routes manifest — and the middleware matcher already covers every
 * path here, so the old URL is answered before routing.
 *
 * ─── WHY THEY STILL FORWARD ─────────────────────────────────────────────────
 * "Because of other people's links": digest emails, bookmarks, DB-stored
 * notification URLs and anything Google indexed cannot be seen from the code.
 * 308 = permanent + method-preserving, the same shape as the `/services` and
 * `/add-ons` forwards beside it in the middleware. The destination is the one
 * each stub redirected to, unchanged. The stubs dropped the query string, and so
 * does this: the visitor's query is not appended (`new URL(target,
 * request.url)` in the middleware takes only the target) — except the
 * KEEPS_QUERY rows, whose destination reads it. Some destinations carry a query
 * of their own: the More menu's (`MORE_MENU` below, for the retired `/suite`,
 * `/studio` and `/design`) — that query IS the address of the menu, not the
 * visitor's — and the folded admin pages' `/admin/categories?…` rows.
 * `/dashboard/<eventId>/website/what-to-bring` is NOT in this map — it is still
 * a page (see `lib/legacy-redirects.test.ts`).
 *
 * ⚠ EXACT PATHS ONLY (a trailing slash is tolerated), plus the one pattern for
 * the three per-event-type pages and the two retired subtrees (`RETIRED_TREES`). Any other child is a different URL and is
 * not forwarded.
 *
 * ⚠ ADDING A ROW to retire another stub: delete the page, add the pair, and
 * `lib/legacy-redirects.test.ts` holds the rest. Do NOT add a `redirects()` rule
 * to next.config.ts for this — it spends the route budget this file exists to
 * save.
 */

import { MORE_SERVICES_PARAM, MORE_SERVICES_VALUE } from './studio-hub';
import { DETAILS_ROWS_MOVED_TO_GUESTS, DETAILS_ROWS_MOVED_TO_SUPPLIERS } from './event-settings-record';
import { papicCardHref } from './papic-home-href';
import { DISCOVER_HREF, DISCOVER_PARAM, asksForDiscover } from './discover-href';
import { BOOKINGS_ANCHOR, CALENDAR_ANCHOR, customerLandingAnchor } from '@/app/vendor-dashboard/customers/anchors';
import { ONE_ANALYTICS_HREF } from '@/app/vendor-dashboard/shop/_components/shop-sections';
import { forwardToHome } from './home-segments';
import { daySheetHref } from './vendor-dates';

/** The More menu's address, relative to the event (`studioHubHref`). */
const MORE_MENU = `?${MORE_SERVICES_PARAM}=${MORE_SERVICES_VALUE}`;

/**
 * `/dashboard/<eventId>/<segment>` → `/dashboard/<eventId><to>`. `to` is ''
 * (the event's Home), a path, or a query on Home (`?…`).
 */
const EVENT_SCOPED: readonly (readonly [from: string, to: string])[] = [
  ['for-you', 'vendors'], //                  retired 2026-06-04
  // retired 2026-06-17 → /studio, which is itself retired since 2026-10-02 —
  // so it lands where /studio now does, in one hop.
  ['design', MORE_MENU],
  ['today', ''], //                           retired 2026-06-03 → the event hub
  ['studio/animated-monogram', 'monogram'], // retired 2026-06-25
  ['website/launch', 'launch'], //            retired 2026-07-25; straight to the Maker (website/editor forwards there)
  // 🧭 The full-page More Services (owner 2026-10-02, tracker d1: "remove the
  // old page — the More menu is the one place; old links forward"). `/suite`
  // was the page; `/studio` was its predecessor and had redirected to it.
  ['suite', MORE_MENU],
  ['studio', MORE_MENU],
  // 👗 The old Dress code page (owner 2026-10-01, DECISION_LOG "THE DRESS CODE
  // IS SET IN THE MOOD BOARD"; replace means remove, 2026-10-04). The Mood
  // Board carries the same form; a couple lands on it in the Maker.
  ['website/dress-code', 'studio/mood-board'],
  // 🎬 R3 · THE THANK-YOU VIDEO MOVED TO MEMORIES (owner 2026-10-27, DECISION_LOG "THE THANK-YOU VIDEO MOVES TO
  // MEMORIES"; 2026-10-28 *"all mapping will be kept"*). The maker page moved whole; its old address forwards.
  // Held by `lib/r3-thank-you-forwards.test.ts`.
  ['studio/thank-you', 'memories/thank-you'],
  // 📖 The Editorial PRO buy page (no door since 2026-07-22, when it became bundle-only). Owner 2026-09-25 E4: *"fix the
  // 'Editorial PRO' copy"*; 2026-11-20: Post Event became the event's Story, made in the Story Maker. Old links land there.
  ['studio/editorial-pro', 'story'],
  // 📋 B4 · ONE LIST (6 Dec 2026, consolidation audit § 0 item 4): the event pages whose `page.tsx` only forwarded.
  // Each was a deployed route against Vercel's cap; each lands where its stub sent it, in one hop. The folders that
  // still hold live parts (website/*, seating/lab/_components, setnayan-ai/_components, colors' actions) keep them.
  ['checklist', 'schedule?view=preparation&filter=todo'], // planningTodoHref (lib/checklist-anchor.ts)
  ['details/change', 'details/field/area'],
  ['more', ''],
  ['orders/new', 'studio/website-pro'], //                  routes.dashboard.eventServices
  ['plan3d', 'guests?gview=seats&seat=3d'], //               guestsViewHref(…, 'seats', { seat: '3d' })
  ['seating/lab', 'guests?gview=seats&seat=3d'],
  ['studio/papic/crew/print', 'studio/papic/crew/poster'],
  ['studio/setnayan-ai', 'studio/website-pro?add=ai'], //    routes.dashboard.eventServices(…, 'ai')
  ['website', 'launch'],
  ['website/editorial', 'story'],
  ['website/colors', 'launch?open=colors'],
  ['website/special-message', 'launch?open=special-message'],
  ['website/what-to-bring', 'launch?open=what-to-bring'],
  // (`details/change` was a real page again 2026-10-02; it has since become a one-line forward to
  // `details/field/area`, so it is a row above.)
];

/**
 * ⚙ SETTINGS THAT MOVED HOME (owner 2026-10-26/27, "each menu has their own settings"; settings per menu PLAN § 6).
 * NOT retired pages — `details/field/[row]` is still a route for the rows that stayed — but a row that left Event
 * Details for its menu's ⚙ must not 404 or open nothing: its old field address (digest emails, bookmarks, tours)
 * lands on the control in its new home. `/dashboard/<eventId>/<from>` → `/dashboard/<eventId>/<to>`.
 * Held by `lib/moved-settings-forward.test.ts`.
 */
const MOVED_SETTINGS: readonly (readonly [from: string, to: string])[] = [
  // B · Guests ⚙ — the Guest list with its ⚙ sheet open on that row.
  ...Object.entries(DETAILS_ROWS_MOVED_TO_GUESTS).map(
    ([from, row]) => [`details/field/${from}`, `guests?settings=1&row=${row}`] as const,
  ),
  // Suppliers ⚙ (owner 2026-10-27) — Suppliers with its ⚙ sheet open.
  ...Object.entries(DETAILS_ROWS_MOVED_TO_SUPPLIERS).map(
    ([from, row]) => [`details/field/${from}`, `vendors?settings=1&row=${row}`] as const,
  ),
];
const MOVED_SETTINGS_MAP: ReadonlyMap<string, string> = new Map(MOVED_SETTINGS);

/** Every moved setting's old address, with `<eventId>` as the placeholder — for tests and docs. */

export const MOVED_SETTING_OLD_PATHS: readonly string[] = MOVED_SETTINGS.map(([from]) => `/dashboard/<eventId>/${from}`);

/** Whole-path pairs (no event id in them). */
const FIXED: readonly (readonly [from: string, to: string])[] = [
  ['/admin/refinements', '/admin/categories'], //                 retired 2026-07-03
  // "Categories & event types" (2026-10-02) — six old doors, one page.
  ['/admin/taxonomy/aliases', '/admin/categories?show=words'], //  retired 2026-10-02
  ['/admin/event-types', '/admin/categories?list=event-types'], // retired 2026-10-02
  ['/admin/wedding-traditions', '/admin/categories?list=religions'], // retired 2026-10-02
  ['/admin/wedding-types', '/admin/categories?list=religions'], //  retired 2026-10-02
  ['/admin/marketing', '/admin/studio'], //                       retired 2026-07-04
  ['/vendor-dashboard/funnel', '/vendor-dashboard/shop/business'], // retired 2026-07-02 (straight to Business, not via /performance)
  ['/vendor-dashboard/tax-documents', '/vendor-dashboard'], //     retired 2026-05-29
  // 🗞✂ The supplier-side Real Stories stub, retired with Real Stories (owner 2026-11-16, DECISION_LOG "THE BLOG AND
  // REAL STORIES ARE RETIRED" + "RETIRED ADDRESSES FORWARD").
  ['/vendor-dashboard/real-stories', '/vendor-dashboard'],
  // ⏳ The pre-launch waitlist ("We're live, no waitlist"), reachable only from the sitemap — owner 2026-12-06 (consolidation
  // audit § 2.7): it forwards to the start of planning, and its sitemap row is gone.
  ['/waitlist', '/start'],
  // 🧮 The pricing questionnaire (25 Oct) — owner 2026-12-06, verbatim: "remove pricing quiz". /pricing alone shows the
  // plans, each with its PlanBuyCta door.
  ['/pricing/plan', '/pricing'],
  // 📋 B4 · ONE LIST (6 Dec 2026): stub pages that only forwarded, and the `next.config.ts` rules whose target carries a
  // query of its own (these never read the visitor's).
  ['/patiktok', '/features'], //  a retired product's old address (owner 20 Nov); the word stays reserved (DB half)
  ['/api/v1', '/dashboard'], //   no public API in V1 (25 Nov); its route handlers stay
  ['/dashboard/api-keys', '/dashboard'],
  ['/dashboard/year', '/dashboard?seg=events#worth-planning'],
  ['/weddings', '/?discover=1'], // the retired stories hub's older address → Discover's own door
  ['/storytellers', '/creators'],
];

/**
 * 🪑 THE OLD TABLE FINDER (owner 2026-12-06, consolidation audit § 2.10). `/[slug]/find-my-table` (23 Jul) drew the same
 * seat on the same `WayfindingMap` as `/[slug]/find-seat` (27 Sep redesign); its page is gone and every printed or shared
 * link lands on find-seat in one hop. The slug is the guest Event Hub's own segment, so the pattern is the whole path.
 */
const FIND_MY_TABLE_RE = /^\/([a-z0-9][a-z0-9-]{0,79})\/find-my-table$/;

/**
 * Paths whose QUERY is carried over, because the destination reads it. The
 * Taxonomy Studio's own deep links (`?view=vocab-event`, `?open=<category>`,
 * `?q=`) live in emails and the admin's bookmarks; the categories page reads
 * those same params (`readState`), so they keep landing on the same thing.
 */
const KEEPS_QUERY: ReadonlyMap<string, string> = new Map([
  ['/admin/taxonomy', '/admin/categories'], //                    retired 2026-10-02
  // 🔑 The two spellings people TYPE for the sign-in page (walk 13 Nov 2026, F-W3-01: both were a 404). Never pages
  // (a page is a route against the cap), never `next.config` rules (same) — a forward, the query kept so `?next=…`
  // still lands where it was going. Held by `lib/legacy-redirects.test.ts`.
  ['/signin', '/login'],
  ['/sign-in', '/login'],
  // 📋 B4 · ONE LIST (6 Dec 2026): the former `next.config.ts` redirects() rules. A config rule passes the visitor's
  // query through, so these keep it too — an ad's `?utm_…` still arrives. Each was a route against the cap.
  ['/help/papic-pool-vs-papic-one', '/help/papic-giving-a-camera-its-own-shots'],
  ['/help/how-to-prepare-bank-account-proof', '/help/how-are-vendors-verified'],
  ['/help/verified-filipino-wedding-vendors-no-commission', '/help/verified-filipino-wedding-suppliers'],
  ['/help/sign-up-as-vendor', '/help/sign-up-as-supplier'],
  ['/help/track-vendor', '/help/track-supplier'],
  ['/help/start-thread-with-vendor', '/help/start-thread-with-supplier'],
  ['/monogram', '/palogo'],
  ['/how-it-works', '/features'],
  ['/tl/how-it-works', '/tl/features'],
  ['/why-setnayan', '/features'],
  ['/for-vendors', '/for-suppliers'],
  ['/vendors', '/for-suppliers'],
  ['/vendor-dashboard/portfolio', '/vendor-dashboard/collections'],
]);

/**
 * 📋 B4 · PATTERN ROWS (6 Dec 2026). The old addresses with a segment of their own, each to its one target:
 *   · `/weddings/<slug>` — retired stories → Discover's door (was `next.config`);
 *   · `/dashboard/<id>/studio/live-studio-roam[/…]` → `…/live-studio-control[/…]`, the rename (was `next.config`).
 * ⚠ `/pakanta` and `/site-editor/*` stay stub PAGES on purpose: their folder is what keeps the word reserved for event
 * and shop addresses (`ROUTE_RESERVED_SLUGS` is generated from the folders); moving them here would free the word, and
 * reserving it otherwise needs a migration (`DB_MIRRORED_RESERVED_SLUGS`).
 */
const PATTERN_FORWARDS: readonly (readonly [RegExp, (m: RegExpExecArray) => string])[] = [
  [/^\/weddings\/[^/]+$/, () => '/?discover=1'],
  [/^\/dashboard\/([^/]+)\/studio\/live-studio-roam(\/.*)?$/, (m) => `/dashboard/${m[1]}/studio/live-studio-control${m[2] ?? ''}`],
];

/**
 * 📷 THE PAPIC PAGE (`/dashboard/<id>/studio/papic`, removed 2026-10-26 — owner: *"that papic frame with toggle, place
 * that on home and remove that page"* · *"it should be on the today"*). Its card lives in Memories since 2026-11-08. The ONE
 * retired page whose query is READ, because old saves, emails and bookmarks carry answers in it:
 *   · the files' answers (Google Drive's connect / disconnect, adding photos by hand) and `?gallery=open` → Memories,
 *     where the files live (the page did exactly this since 2026-10-24);
 *   · everything else (a save's outcome, `?buy=1`, a purchase error) → Memories with the card open (`?papic=open`) and
 *     scrolled to (`#papic`), the outcome riding along for the card's outcome line. `?tab=` (three tabs, retired
 *     2026-08-27) is dropped. Only `/studio/papic` itself — its children (crew, challenges, recap, …) are still pages.
 */
const PAPIC_PAGE_RE = /^\/dashboard\/([^/]+)\/studio\/papic$/;
const PAPIC_FILES_KEYS = ['drive_connected', 'drive_disconnected', 'drive_error', 'uploads_ready', 'uploads_error', 'uploads_open_set'] as const;

function papicPageTarget(eventId: string, search: string): string {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const files = new URLSearchParams();
  for (const k of PAPIC_FILES_KEYS) {
    const v = q.get(k);
    if (v !== null) files.set(k, v);
  }
  if (q.get('gallery') === 'open' || files.size > 0) {
    return `/dashboard/${eventId}/memories${files.size > 0 ? `?${files.toString()}` : ''}`;
  }
  const rest = new URLSearchParams();
  for (const [k, v] of q) if (k !== 'tab' && k !== 'papic' && k !== 'gallery') rest.append(k, v);
  return papicCardHref(eventId, rest.toString());
}

/**
 * `/admin/event-types/<type>/(categories|profile|onboarding)` — the three
 * per-type pages, now sections of the event type's panel.
 */
const EVENT_TYPE_PAGE_RE = /^\/admin\/event-types\/([a-z][a-z0-9_]{1,30})\/(categories|profile|onboarding)$/;

/**
 * 📷 THE OLD CARD ADDRESS (`/dashboard/<id>?papic=open…`, 2026-10-26 → 2026-11-08). The Papic card left Home › Today
 * for Memories (THE ONE BUILD, owner 8 Nov 2026). Stored notification rows (`lib/papic-pool-spent-notice.ts` wrote
 * them), e-mails and bookmarks still carry the old address — so ONLY when `papic=open` is in the query, the event's
 * front page forwards to Memories with the card open, every outcome key riding along. Without `papic=open` the
 * front page is Today and is never touched.
 */
const EVENT_ROOT_RE = /^\/dashboard\/([^/]+)$/;

function oldPapicCardTarget(eventId: string, search: string): string | null {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  if (q.get('papic') !== 'open') return null;
  const rest = new URLSearchParams();
  for (const [k, v] of q) if (k !== 'papic') rest.append(k, v);
  return papicCardHref(eventId, rest.toString());
}

/**
 * 🔎 FIND SUPPLIERS MOVED INSIDE DISCOVER (owner 2026-11-12: *"find suppliers needs to be also inside discover
 * already. they do not need to have their own page"*; DECISION_LOG "DISCOVER WITH SUPPLIERS — PROTOTYPE APPROVED").
 * `/explore` is no longer a page: it forwards to `/` with EVERY parameter carried, unchanged — Discover reads the
 * same names (`lib/discover-suppliers.ts`), so `?category=…&city=…` opens the supplier view on the same filters,
 * `?folder=…&from=plan` from inside an event keeps its plan context, and a bare `/explore` is Discover itself (its
 * Shops shelf carries "All categories", "Filters" and "See all suppliers"). `notice` alone is dropped: the old
 * compare notice — the compare line says it now (the drawing's Map card). Permanent (308) per the drawing's SEO
 * plan. `/explore/compare` is a different path and is NOT forwarded.
 */
export function exploreRedirectTarget(search: string): string {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  q.delete('notice');
  const qs = q.toString();
  // A bare `/explore` is Discover itself — its own door, since a signed-in bare `/` opens Home (23 Nov 2026). So is an
  // `/explore` carrying only tracking tags (`?utm_source=fb`): those alone do not ask for Discover, so the door goes
  // first or a signed-in person would land on Home (found by the whole-map check, 23 Nov 2026).
  if (!qs) return DISCOVER_HREF;
  return asksForDiscover(q.keys()) ? `/?${qs}` : `${DISCOVER_HREF}&${qs}`;
}

/**
 * 🏠 TWO LEFTOVER FORWARDS OPEN DISCOVER, NOT HOME (owner 23 Nov 2026, verbatim: *"Fix the two leftover forwards
 * too"*). `/explore/categories` (retired 2026-08-15 → /explore) and the retired Real Stories tree (`/realstories`,
 * `/realstories/<anything>`, owner 2026-11-16 "/realstories → Discover") used to forward to the bare `/` — which, since
 * a signed-in bare `/` opens Home (#8234), took a signed-in person to Home instead of Discover. Both now land on
 * Discover's own door, `?discover=1` FIRST, with every other parameter they carried kept after it. The door goes first
 * because tracking tags alone (`utm_*`, `fbclid`) do not count as asking for Discover (`signedInRootLanding`), so a
 * shared `/realstories?utm_source=fb` must still say so itself. `notice` is dropped, as on /explore.
 * Held by `a-signed-in-visit-to-the-root-opens-home.test.ts`.
 */
export function discoverForwardTarget(search: string): string {
  const carried = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  carried.delete('notice');
  carried.delete(DISCOVER_PARAM);
  const rest = carried.toString();
  return rest ? `${DISCOVER_HREF}&${rest}` : DISCOVER_HREF;
}

/** The two retired addresses that forward into Discover (see `discoverForwardTarget`). */
const TO_DISCOVER = '/explore/categories';

/**
 * 🗞✂ THE BLOG AND REAL STORIES ARE RETIRED (owner 2026-11-16, DECISION_LOG "THE BLOG AND REAL STORIES ARE RETIRED" ·
 * "RETIRED ADDRESSES FORWARD": *"we retired these blogs already"*, then "YES" to /blog → /features and /realstories →
 * Discover). Post-event stories (`/dashboard/[eventId]/story`) are the new stories. WHOLE SUBTREES, unlike every
 * exact-path row above: `/blog`, `/blog/<anything>`, `/realstories`, `/realstories/<anything>` — saved and indexed
 * article and story links never break. `/realstories` lands on Discover with its query kept (`discoverForwardTarget`,
 * owner 23 Nov 2026 "Fix the two leftover forwards too").
 *
 * ⚠ A last segment with a dot is a FILE, not a page: `public/realstories/` still holds the sample photos and clips
 * other screens show (`/realstories/maria-juan-tagaytay.jpg`, `/realstories/clips/….mp4`). The middleware matcher
 * skips `.jpg`, but NOT `.mp4` — forwarding those would turn a video into the front page. Held by
 * `lib/legacy-redirects.test.ts`.
 */
export const RETIRED_TREES: readonly (readonly [from: string, to: string])[] = [
  ['/realstories', DISCOVER_HREF], // the query is carried by `discoverForwardTarget` in `legacyRedirectTarget`
  // 🗞✂ Real Stories' FEATURE page (both languages) still answered 200 on 24 Nov — the same retirement, the same door.
  ['/features/real-stories', DISCOVER_HREF],
  ['/tl/features/real-stories', DISCOVER_HREF],
];

/**
 * 📰 THE JOURNAL MOVED INTO ARTICLES (owner 2026-11-17, DECISION_LOG "THE JOURNAL MOVES INTO DISCOVER'S ARTICLES";
 * drawing v15: "each /blog/{slug} forwards to /articles/{slug} instead of /features"). Supersedes the 2026-11-16
 * row above for `/blog` only:
 *   /blog                → /articles (the list)
 *   /blog/{journal-slug} → /articles/{slug} — through `journalArticleSlug`, so the four renamed slugs land too
 *   /blog/{anything else}→ /articles (never an address that would 404)
 * A last segment with a dot is still a FILE (`/blog/setnayan-wedding-checklist.pdf` is the printable planner a
 * moved post links to) and is never forwarded.
 */
function journalTarget(path: string): string | null {
  if (path === '/blog') return '/articles';
  if (!path.startsWith('/blog/')) return null;
  const rest = path.slice('/blog/'.length);
  const last = rest.slice(rest.lastIndexOf('/') + 1);
  if (last.includes('.')) return null;
  const slug = rest.includes('/') ? null : journalArticleSlug(rest);
  // A staged post imports as a draft: no public article yet, so the list — never a 404.
  return slug && !JOURNAL_DRAFT_SLUGS.has(slug) ? articleHref(slug) : '/articles';
}

function retiredTreeTarget(path: string): string | null {
  const journal = journalTarget(path);
  if (journal) return journal;
  for (const [from, to] of RETIRED_TREES) {
    if (path === from) return to;
    if (path.startsWith(`${from}/`)) {
      const last = path.slice(path.lastIndexOf('/') + 1);
      return last.includes('.') ? null : to;
    }
  }
  return null;
}

/**
 * 🏪 THREE OLD SUPPLIER ADDRESSES (checker S10, walk 27 Nov 2026). Each was a `page.tsx` whose only job was
 * `redirect(...)` — so the console's shell streamed first and the forward arrived in-stream, on the client. Answered
 * here instead, before any session work, at no route cost. The QUERY IS KEPT (these destinations read it: the Clients
 * hub's `?m=` / `?pool=` / `?notice=`, My Shop's `?saved` / `?add`), and each lands on its anchor, as the stub did:
 *   /vendor-dashboard/reviews  → Page › Reviews and stories (`/vendor-dashboard/website#reviews`)
 *   /vendor-dashboard/payday   → Clients › Money (`?tab=payday&seg=money` + the rest, `#payday`)
 *   /vendor-dashboard/calendar → Clients › Dates (`?tab=calendar` + the rest; a BARE link scrolls to `#calendar`)
 * Only the index pages: `calendar/[date]` is still a page.
 * 🏷 `/vendor-dashboard/services` LEFT THIS LIST (five tabs, owner 1 Dec 2026): it is the Service cards tab's own page
 * again, and the query it was forwarded with (`?saved` · `?created` · `?add` · `?newcard`) is read there now.
 * Held by `lib/legacy-redirects.test.ts`.
 */
const SUPPLIER_FORWARDS = ['/vendor-dashboard/reviews', '/vendor-dashboard/payday', '/vendor-dashboard/calendar'] as const;

function queryOf(search: string): URLSearchParams {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  // An empty value carried nothing (the stubs dropped them too).
  for (const k of [...q.keys()]) if (q.get(k) === '') q.delete(k);
  return q;
}

function supplierForwardTarget(path: string, search: string): string | null {
  if (!(SUPPLIER_FORWARDS as readonly string[]).includes(path)) return null;
  const carried = queryOf(search);
  if (path === '/vendor-dashboard/reviews') {
    const qs = carried.toString();
    return `/vendor-dashboard/website${qs ? `?${qs}` : ''}#reviews`;
  }
  const q = new URLSearchParams();
  if (path === '/vendor-dashboard/payday') {
    // `seg` too: the accordion drops `tab` once a fold is pressed, and Money must stay Money (S-PR4).
    q.set('tab', 'payday');
    q.set('seg', 'money');
    for (const [k, v] of carried) if (k !== 'tab' && k !== 'seg') q.set(k, v);
    return `/vendor-dashboard/customers?${q.toString()}${customerLandingAnchor('payday')}`;
  }
  // calendar — a link carrying params (`?m=` / `?pool=` from the Availability tools) lands on those tools; a bare one
  // names the calendar (S43 · 3).
  q.set('tab', 'calendar');
  for (const [k, v] of carried) if (k !== 'tab') q.set(k, v);
  const bare = q.toString() === 'tab=calendar';
  return `/vendor-dashboard/customers?${q.toString()}${bare ? CALENDAR_ANCHOR : ''}`;
}

/* ── 📋 PHASE 3 · THE LAST STUB PAGES (consolidation plan § 3, owner 8 Dec 2026) ──────────────────────────────────────
 * The admin, supplier-console and host pages whose `page.tsx` only forwarded. Each was a deployed route against Vercel's
 * 2,048 cap (a 6 Dec preview failed at 2,051). Each row below does EXACTLY what its stub did, read off the stub's own
 * code: the same target, the same visitor keys carried (first value, or strings only, as that stub had it), the same
 * anchor — and the same STATUS, 307, because a page's `redirect()` was a 307 (admin forwards stay temporary on purpose,
 * D-R2). Proven case by case against what the stubs answered before they went: `lib/legacy-redirects.stub-answers.json`,
 * held by `lib/legacy-redirects-moved-stubs.test.ts`. Their folders keep everything that is still live.
 * Four admin stubs are not here: `/admin/discount-codes`, `/admin/queues`, `/admin/referrals` and
 * `/admin/spotlight-awards` were never reached — the middleware's admin forward (`adminMergedForward`) answers them
 * first, and still does.
 */

/** A page's `searchParams`, as Next hands them: a repeated key is an array, every value decoded. */
type NextQuery = Readonly<Record<string, string | string[]>>;

function nextQuery(search: string): NextQuery {
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)) {
    const had = out[k];
    out[k] = had === undefined ? v : Array.isArray(had) ? [...had, v] : [had, v];
  }
  return out;
}

const firstOf = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

/** The admin stubs' one shape: the merged page's tab, then each listed key's first value (an empty one too). */
function adminTab(page: string, tab: string, keys: readonly string[]) {
  return (q: NextQuery): string => {
    const out = new URLSearchParams();
    out.set('tab', tab);
    for (const k of keys) {
      const v = firstOf(q[k]);
      if (v !== undefined) out.set(k, v);
    }
    return `${page}?${out.toString()}`;
  };
}

/** The console stubs' one shape: every single, non-empty value rides along, except the keys the target owns. */
function carryStrings(q: NextQuery, into: URLSearchParams, except: readonly string[] = []): URLSearchParams {
  for (const [k, v] of Object.entries(q)) {
    if (typeof v === 'string' && v.length > 0 && !except.includes(k)) into.set(k, v);
  }
  return into;
}

const pathPlusParams = (path: string, q: URLSearchParams, hash = ''): string => {
  const qs = q.toString();
  return `${path}${qs ? `?${qs}` : ''}${hash}`;
};

/** `?saved=1`-style keys read the way the Team stubs read them: a truthy value, a repeated key joined by commas. */
function carryTruthy(q: NextQuery, keys: readonly string[], into: URLSearchParams): URLSearchParams {
  for (const k of keys) {
    const v = q[k];
    if (v) into.set(k, String(v));
  }
  return into;
}

/** Old `/admin/settings?tab=…` → each tab's new home (the stub's `settingsTabHome`). */
const ADMIN_SETTINGS_CARRIED = ['saved', 'error', 'brand_icon', 'brand_icon_removed', 'loader_saved', 'toggled'] as const;
function adminSettingsTarget(q: NextQuery): string {
  const tab = firstOf(q.tab);
  const { path, hash } =
    tab === 'compliance' ? { path: '/admin/business', hash: '#compliance' }
    : tab === 'notifications' ? { path: '/admin/switches?view=email', hash: '' }
    : tab === 'demo-mode' ? { path: '/admin/switches', hash: '#demo-mode' }
    : { path: '/admin/business', hash: '' };
  const out = new URLSearchParams();
  for (const k of ADMIN_SETTINGS_CARRIED) {
    const v = firstOf(q[k]);
    if (v !== undefined) out.set(k, v);
  }
  const joiner = path.includes('?') ? '&' : '?';
  return `${path}${out.toString() ? `${joiner}${out.toString()}` : ''}${hash}`;
}

/** Whole-path stub rows: old address → its target, from the visitor's query. All answer 307, as the pages did. */
const MOVED_STUBS: ReadonlyMap<string, (q: NextQuery) => string> = new Map<string, (q: NextQuery) => string>([
  // ── Admin (each tab opens inside its merged page; ADMIN REORG v7, 17 Nov 2026) ──
  ['/admin/addons', () => '/admin/pricing'],
  ['/admin/brain', () => '/admin/ugat?tab=brain'],
  ['/admin/compliance', () => '/admin/business'],
  ['/admin/connection-logs', () => '/admin/app-performance?tab=connection-logs'],
  ['/admin/demo-vendors', () => '/admin/accounts?tab=demo-vendors'],
  ['/admin/events', adminTab('/admin/accounts', 'events', ['q', 'archived'])],
  ['/admin/funnels', adminTab('/admin/app-performance', 'funnels', ['range', 'vendor'])],
  ['/admin/growth', adminTab('/admin/app-performance', 'growth', ['range', 'demo'])],
  ['/admin/insights', () => '/admin/app-performance'],
  ['/admin/intelligence', adminTab('/admin/app-performance', 'intelligence', ['quiet', 'demo'])],
  ['/admin/journal-spotlights', adminTab('/admin/studio', 'journal-spotlights', ['ok', 'error'])],
  ['/admin/menus', () => '/admin/ugat?tab=menus'],
  ['/admin/moodboard-library', () => '/admin/studio?tab=moodboard-library'],
  ['/admin/notifications', () => '/admin/switches?view=email'],
  ['/admin/npc-readiness', () => '/admin/business?view=privacy&tab=checklist'],
  ['/admin/offline', () => '/admin/app-performance?tab=offline'],
  ['/admin/onboarding', adminTab('/admin/ugat', 'onboarding', ['saved', 'error'])],
  ['/admin/operations-hiring', () => '/admin/app-performance?tab=operations'],
  ['/admin/patiktok', () => '/admin/studio?tab=patiktok'],
  ['/admin/price-bands', adminTab('/admin/pricing', 'price-bands', ['recomputed', 'funnelRecomputed'])],
  ['/admin/real-stories', adminTab('/admin/studio', 'real-stories', ['ok', 'error'])],
  ['/admin/recaps', adminTab('/admin/studio', 'recaps', ['ok', 'error'])],
  ['/admin/reveal-studio', () => '/admin/studio?tab=reveal-studio'],
  ['/admin/seo', () => '/admin/app-performance?tab=seo'],
  ['/admin/settings', adminSettingsTarget],
  [
    '/admin/settings/demo-mode',
    (q) => {
      const out = new URLSearchParams();
      const toggled = firstOf(q.toggled);
      if (toggled !== undefined) out.set('toggled', toggled);
      return pathPlusParams('/admin/switches', out, '#demo-mode');
    },
  ],
  [
    '/admin/social-queue',
    adminTab('/admin/studio', 'social-queue', [
      'posted', 'vendor_posted', 'taken_down', 'settings_saved', 'pulled', 'posted_now', 'retried', 'body_saved',
      'announcement_created', 'evergreen_saved', 'moved', 'photo_added', 'left_on_fb', 'at', 'error',
    ]),
  ],
  ['/admin/songs', adminTab('/admin/studio', 'songs', ['q', 'merged', 'deleted', 'error'])],
  ['/admin/users', adminTab('/admin/accounts', 'users', ['q', 'filter', 'expand', 'grant_banner', 'signed_out', 'error'])],
  ['/admin/vendors', adminTab('/admin/accounts', 'vendors', ['q', 'status'])],
  ['/admin/venues', adminTab('/admin/accounts', 'venues', ['q', 'type', 'city'])],
  ['/admin/website', adminTab('/admin/studio', 'website', ['page'])],
  // ── Supplier console (the five-tab console; each old page is a fold, a tab or a section now) ──
  [
    '/vendor-dashboard/bookings',
    (q) => {
      const out = new URLSearchParams([['tab', 'bookings'], ['seg', 'money']]);
      return `/vendor-dashboard/customers?${carryStrings(q, out, ['tab', 'seg']).toString()}${BOOKINGS_ANCHOR}`;
    },
  ],
  [
    '/vendor-dashboard/branches',
    (q) => {
      const out = new URLSearchParams();
      for (const [k, v] of Object.entries(q)) {
        if (typeof v === 'string') out.set(k, v);
        else if (Array.isArray(v) && v[0]) out.set(k, v[0]);
      }
      return pathPlusParams('/vendor-dashboard/profile', out, '#where');
    },
  ],
  ['/vendor-dashboard/demand', (q) => pathPlusParams(ONE_ANALYTICS_HREF, carryStrings(q, new URLSearchParams(), ['tab']))],
  [
    '/vendor-dashboard/earnings',
    (q) => {
      const out = carryStrings(q, new URLSearchParams([['seg', 'money']]), ['seg', 'tab']);
      return `/vendor-dashboard/customers?${out.toString()}${customerLandingAnchor('payday')}`;
    },
  ],
  ['/vendor-dashboard/events', () => '/vendor-dashboard/on-the-day'],
  ['/vendor-dashboard/help', () => '/vendor-dashboard/settings?help=1'],
  ['/vendor-dashboard/locked-qr', () => '/vendor-dashboard/invite?mode=locked&ledger=1#issued'],
  ['/vendor-dashboard/more', () => '/vendor-dashboard/settings'],
  ['/vendor-dashboard/payment-options', (q) => pathPlusParams('/vendor-dashboard/profile', carryStrings(q, new URLSearchParams(), ['tab']), '#pay')],
  ['/vendor-dashboard/performance', () => ONE_ANALYTICS_HREF],
  [
    '/vendor-dashboard/proposals',
    (q) => {
      const out = carryStrings(q, new URLSearchParams([['tab', 'proposals']]), ['tab']);
      return `/vendor-dashboard/customers?${out.toString()}${customerLandingAnchor('proposals')}`;
    },
  ],
  ['/vendor-dashboard/recaps', () => '/vendor-dashboard/shop/promote#share'],
  [
    '/vendor-dashboard/team/roles',
    (q) => {
      const rest = carryTruthy(q, ['saved', 'error'], new URLSearchParams()).toString();
      return `/vendor-dashboard/team?section=roles${rest ? `&${rest}` : ''}`;
    },
  ],
  [
    '/vendor-dashboard/team/roles/inquiries',
    (q) => {
      const rest = carryTruthy(q, ['branch', 'adjust', 'type', 'saved', 'error'], new URLSearchParams()).toString();
      return `/vendor-dashboard/team?section=inquiries${rest ? `&${rest}` : ''}`;
    },
  ],
  ['/vendor-dashboard/verify', (q) => pathPlusParams('/vendor-dashboard/profile', carryStrings(q, new URLSearchParams()), '#docs')],
  // ── The account's Home segments (a person's Memories, People and Samahan live on Home now) ──
  ['/dashboard/library', (q) => forwardToHome('memories', q)],
  ['/dashboard/people', (q) => forwardToHome('people', q)],
  [
    '/dashboard/samahan',
    (q) => `/dashboard?seg=people&view=samahan${q.left === '1' ? '&left=1' : q.archived === '1' ? '&archived=1' : ''}`,
  ],
]);

/** `/vendor-dashboard/calendar/<YYYY-MM-DD>` → that day's sheet; any other day word is no page (404, as before). */
const SUPPLIER_DAY_RE = /^\/vendor-dashboard\/calendar\/(\d{4}-\d{2}-\d{2})$/;

/** The add-on words the retired `studio/[addon]` page forwarded (any other word was a 404, and still is). */
const STUDIO_ADDON_FORWARDS: Readonly<Record<string, string>> = {
  'monogram-creator': 'monogram',
  'landing-page': 'launch',
  'music-creator': 'studio/pakanta',
  orders: 'orders',
  'supplies-marketplace': MORE_MENU,
  rsvp: 'launch',
  event: 'launch',
  editorial: 'launch',
};

function movedStubTarget(path: string, search: string): string | null {
  const whole = MOVED_STUBS.get(path);
  if (whole) return whole(nextQuery(search));
  const day = SUPPLIER_DAY_RE.exec(path);
  if (day) {
    const notice = nextQuery(search).notice;
    return `${daySheetHref(day[1]!)}${typeof notice === 'string' && /^[a-z_]{1,40}$/.test(notice) ? `&notice=${notice}` : ''}`;
  }
  const ev = /^\/dashboard\/([^/]+)\/(progress|studio\/([^/]+))$/.exec(path);
  if (!ev) return null;
  if (ev[2] === 'progress') {
    const sai = nextQuery(search).sai;
    return `/dashboard/${ev[1]}${sai ? `?sai=${encodeURIComponent(String(sai))}` : ''}`;
  }
  const to = ev[3] === undefined ? undefined : STUDIO_ADDON_FORWARDS[ev[3]];
  if (to === undefined) return null;
  return to.startsWith('?') ? `/dashboard/${ev[1]}${to}` : `/dashboard/${ev[1]}/${to}`;
}

/** Every old address of the Phase 3 stub rows, with `<eventId>` / `<date>` as placeholders — for tests and SITE.md. */
export const MOVED_STUB_OLD_PATHS: readonly string[] = [
  ...MOVED_STUBS.keys(),
  '/vendor-dashboard/calendar/<YYYY-MM-DD>',
  '/dashboard/<eventId>/progress',
  ...Object.keys(STUDIO_ADDON_FORWARDS).map((a) => `/dashboard/<eventId>/studio/${a}`),
];

const EVENT_SCOPED_RE: ReadonlyMap<string, string> = new Map(EVENT_SCOPED);
const FIXED_MAP: ReadonlyMap<string, string> = new Map(FIXED);

/** Every old path this map forwards, with `<eventId>` as the placeholder — for tests and docs. */
export const LEGACY_REDIRECT_OLD_PATHS: readonly string[] = [
  ...EVENT_SCOPED.map(([from]) => `/dashboard/<eventId>/${from}`),
  ...FIXED.map(([from]) => from),
  ...[...KEEPS_QUERY.keys()],
  ...SUPPLIER_FORWARDS,
  '/explore',
  TO_DISCOVER,
  '/dashboard/<eventId>/studio/papic',
  ...RETIRED_TREES.flatMap(([from]) => [from, `${from}/<anything>`]),
  '/blog',
  '/blog/<anything>',
  '/<slug>/find-my-table',
  '/weddings/<slug>',
  '/dashboard/<eventId>/studio/live-studio-roam',
  '/dashboard/<eventId>/studio/live-studio-roam/<anything>',

  '/admin/event-types/<type>/categories',
  '/admin/event-types/<type>/profile',
  '/admin/event-types/<type>/onboarding',
];

/** A forward's answer: where, and with which status (308 for the older rows, 307 for the Phase 3 stub rows). */
export type LegacyRedirect = { readonly to: string; readonly status: 307 | 308 };

/**
 * Where a retired address forwards, and how, or `null` when `pathname` is not one of them. Pure — no request, no I/O.
 * The middleware answers with it before any session work.
 */
export function legacyRedirect(pathname: string, search = ''): LegacyRedirect | null {
  const path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  const stub = movedStubTarget(path, search);
  if (stub) return { to: stub, status: 307 };
  const to = olderRowTarget(path, search);
  return to ? { to, status: 308 } : null;
}

/**
 * The path a retired page forwards to, or `null` when `pathname` is not one of
 * them. Pure — no request, no I/O — so the middleware pays one Map lookup.
 */
export function legacyRedirectTarget(pathname: string, search = ''): string | null {
  return legacyRedirect(pathname, search)?.to ?? null;
}

/** The rows before Phase 3, every one a 308. `path` has no trailing slash. */
function olderRowTarget(path: string, search: string): string | null {

  const fixed = FIXED_MAP.get(path);
  if (fixed) return fixed;

  const supplier = supplierForwardTarget(path, search);
  if (supplier) return supplier;

  if (path === '/explore') return exploreRedirectTarget(search);
  if (path === TO_DISCOVER) return discoverForwardTarget(search);

  const tree = retiredTreeTarget(path);
  if (tree) return tree === DISCOVER_HREF ? discoverForwardTarget(search) : tree;

  const keeps = KEEPS_QUERY.get(path);
  if (keeps) return search && search !== '?' ? `${keeps}${search.startsWith('?') ? search : `?${search}`}` : keeps;

  const papicPage = PAPIC_PAGE_RE.exec(path);
  if (papicPage) return papicPageTarget(papicPage[1]!, search);

  const root = EVENT_ROOT_RE.exec(path);
  if (root) return search ? oldPapicCardTarget(root[1]!, search) : null;

  for (const [re, to] of PATTERN_FORWARDS) {
    const m = re.exec(path);
    if (m) {
      const target = to(m);
      // A rule that came from next.config kept the visitor's query; these do too, where the target has none.
      return search && search !== '?' && !target.includes('?') ? `${target}${search.startsWith('?') ? search : `?${search}`}` : target;
    }
  }

  const findTable = FIND_MY_TABLE_RE.exec(path);
  if (findTable) return `/${findTable[1]}/find-seat`;

  const et = EVENT_TYPE_PAGE_RE.exec(path);
  if (et) return `/admin/categories?list=event-types&open=${et[1]}`;

  const m = /^\/dashboard\/([^/]+)\/(.+)$/.exec(path);
  if (!m) return null;
  const moved = MOVED_SETTINGS_MAP.get(m[2]!);
  if (moved !== undefined) return `/dashboard/${m[1]}/${moved}`;
  const to = EVENT_SCOPED_RE.get(m[2]!);
  if (to === undefined) return null;
  if (to === '' || to.startsWith('?')) return `/dashboard/${m[1]}${to}`;
  return `/dashboard/${m[1]}/${to}`;
}
