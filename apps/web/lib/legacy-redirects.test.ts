/**
 * legacy-redirects.test.ts — a retired redirect-only page is GONE as a route
 * and its old URL STILL FORWARDS, through the middleware, for free.
 *
 * Slice C1 of the 2026-10-02 cleanup deleted ten `page.tsx` files whose only job
 * was `redirect(...)`. Each was a deployed route against Vercel's 2,048 cap, and
 * a `next.config` `redirects()` rule would have cost one too. The old paths live
 * on in other people's emails, bookmarks and stored notification links, so the
 * forward has to survive the deletion. These tests hold the three halves:
 *   1. the map says where each old path goes (the destinations the stubs had),
 *   2. the middleware actually calls it, as a 308, ahead of the session work,
 *      and its matcher covers every old path,
 *   3. the pages really are gone and no next.config rule re-spends the route.
 *
 * 🧭 Since 2026-10-02 it also holds the full-page More Services' removal (owner,
 * tracker d1: "remove the old page — the More menu is the one place; old links
 * forward"): `/suite` and `/studio` forward to the More menu on Home
 * (`studioHubHref`), and both menus open on that address.
 *
 * SABOTAGE (run 2026-10-02): deleting the `['suite', MORE_MENU]` row turns the
 * first test red ("/dashboard/…/suite no longer forwards").
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { LEGACY_REDIRECT_OLD_PATHS, legacyRedirect, legacyRedirectTarget } from './legacy-redirects';
import { asksForMoreServices, studioHubHref } from './studio-hub';
import { stripComments } from './strip-comments';

const WEB = path.resolve(import.meta.dirname, '..');
const EID = 'S89E-ABCDEFGHIJ';
const MORE = studioHubHref(EID);

/** [old path, the destination the deleted stub redirected to]. */
const FORWARDS: readonly (readonly [string, string])[] = [
  [`/dashboard/${EID}/for-you`, `/dashboard/${EID}/vendors`],
  // /design went to /studio, which is itself retired (d1) — one hop to the More menu.
  [`/dashboard/${EID}/design`, MORE],
  [`/dashboard/${EID}/today`, `/dashboard/${EID}`],
  [`/dashboard/${EID}/studio/animated-monogram`, `/dashboard/${EID}/monogram`],
  [`/dashboard/${EID}/website/launch`, `/dashboard/${EID}/launch`], // one hop since 6 Dec 2026
  ['/admin/refinements', '/admin/categories'],
  // "Categories & event types" (2026-10-02) — the six doors it replaced.
  ['/admin/taxonomy/aliases', '/admin/categories?show=words'],
  ['/admin/event-types', '/admin/categories?list=event-types'],
  ['/admin/wedding-traditions', '/admin/categories?list=religions'],
  ['/admin/wedding-types', '/admin/categories?list=religions'],
  ['/admin/taxonomy', '/admin/categories'],
  ['/admin/event-types/birthday/categories', '/admin/categories?list=event-types&open=birthday'],
  ['/admin/event-types/simple_event/profile', '/admin/categories?list=event-types&open=simple_event'],
  ['/admin/event-types/wake/onboarding', '/admin/categories?list=event-types&open=wake'],
  ['/admin/marketing', '/admin/studio'],
  ['/vendor-dashboard/funnel', '/vendor-dashboard/shop/business'],
  ['/vendor-dashboard/tax-documents', '/vendor-dashboard'],
  // 🔁 UPDATED ON PURPOSE 2026-11-12: /explore itself forwards to Discover now — one hop, not two.
  // 🔁 UPDATED ON PURPOSE 2026-11-23 (owner "Fix the two leftover forwards too"): Discover's own door, not the bare `/`.
  ['/explore/categories', '/?discover=1'],
  ['/explore', '/?discover=1'], // 23 Nov 2026: Discover's own door — a signed-in bare `/` opens Home
  [`/dashboard/${EID}/suite`, MORE],
  [`/dashboard/${EID}/studio`, MORE],
  // 👗 "THE DRESS CODE IS SET IN THE MOOD BOARD" (2026-10-01; removed 2026-10-04).
  [`/dashboard/${EID}/website/dress-code`, `/dashboard/${EID}/studio/mood-board`],
  // 📷 THE PAPIC PAGE (owner 2026-10-26: "place that on home and remove that page") — its card is on Home › Today.
  // 🔁 UPDATED ON PURPOSE 2026-11-08: the Papic card moved to Memories (THE ONE BUILD) — the retired page follows it.
  [`/dashboard/${EID}/studio/papic`, `/dashboard/${EID}/memories?papic=open#papic`],
  // 🎬 R3 · THE THANK-YOU VIDEO MOVED TO MEMORIES (owner 2026-10-27; "all mapping will be kept", 2026-10-28).
  [`/dashboard/${EID}/studio/thank-you`, `/dashboard/${EID}/memories/thank-you`],
  // 📖 The Editorial PRO buy page (no door since 2026-07-22; "fix the 'Editorial PRO' copy", 2026-09-25 E4) — to the Story Maker.
  [`/dashboard/${EID}/studio/editorial-pro`, `/dashboard/${EID}/story`],
  // 🔑 F-W3-01 (walk 13 Nov 2026): the two spellings people type for sign-in were a 404.
  ['/signin', '/login'],
  ['/sign-in', '/login'],
  // 🗞✂ THE BLOG AND REAL STORIES ARE RETIRED (owner 2026-11-16) — whole subtrees; the supplier stub with them.
  ['/vendor-dashboard/real-stories', '/vendor-dashboard'],
  // 📰 2026-11-17: the Journal moved into Articles — each post forwards to its own article, not /features.
  ['/blog', '/articles'],
  ['/blog/wedding-budget-breakdown-philippines', '/articles/wedding-budget-breakdown-philippines'],
  ['/realstories', '/?discover=1'], // 🔁 2026-11-23: Discover's own door, not the bare `/`
  ['/realstories/maria-and-juan-tagaytay-garden-wedding', '/?discover=1'],
  // 🗞✂ 2026-11-24: Real Stories' FEATURE page (both languages) still answered 200 — it forwards like /realstories.
  ['/features/real-stories', '/?discover=1'],
  ['/features/real-stories/anything', '/?discover=1'],
  ['/tl/features/real-stories', '/?discover=1'],
  ['/tl/features/real-stories/anything', '/?discover=1'],
  // 🏪 S10 (walk 27 Nov 2026): three supplier stubs that redirected on the client (the fourth, /services, is the Service cards tab again — 1 Dec).
  ['/vendor-dashboard/reviews', '/vendor-dashboard/website#reviews'],
  ['/vendor-dashboard/payday', '/vendor-dashboard/customers?tab=payday&seg=money#payday'],
  ['/vendor-dashboard/calendar', '/vendor-dashboard/customers?tab=calendar#calendar'],
  // 🧹 6 Dec 2026 (owner, consolidation audit § 2.7 and § 2.10): the waitlist and the old table finder.
  ['/waitlist', '/start'],
  ['/maria-and-juan/find-my-table', '/maria-and-juan/find-seat'],
  // 🧮 6 Dec 2026 (owner: "remove pricing quiz").
  ['/pricing/plan', '/pricing'],
  // 📋 B4 · ONE LIST (6 Dec 2026): the stub pages and the next.config rules, moved here.
  [`/dashboard/${EID}/checklist`, `/dashboard/${EID}/schedule?view=preparation&filter=todo`],
  [`/dashboard/${EID}/details/change`, `/dashboard/${EID}/details/field/area`],
  [`/dashboard/${EID}/more`, `/dashboard/${EID}`],
  [`/dashboard/${EID}/orders/new`, `/dashboard/${EID}/studio/website-pro`],
  [`/dashboard/${EID}/plan3d`, `/dashboard/${EID}/guests?gview=seats&seat=3d`],
  [`/dashboard/${EID}/seating/lab`, `/dashboard/${EID}/guests?gview=seats&seat=3d`],
  [`/dashboard/${EID}/studio/papic/crew/print`, `/dashboard/${EID}/studio/papic/crew/poster`],
  [`/dashboard/${EID}/studio/setnayan-ai`, `/dashboard/${EID}/studio/website-pro?add=ai`],
  [`/dashboard/${EID}/website`, `/dashboard/${EID}/launch`],
  [`/dashboard/${EID}/website/editorial`, `/dashboard/${EID}/story`],
  [`/dashboard/${EID}/website/colors`, `/dashboard/${EID}/launch?open=colors`],
  [`/dashboard/${EID}/website/special-message`, `/dashboard/${EID}/launch?open=special-message`],
  [`/dashboard/${EID}/website/what-to-bring`, `/dashboard/${EID}/launch?open=what-to-bring`],
  ['/patiktok', '/features'],
  ['/api/v1', '/dashboard'],
  ['/dashboard/api-keys', '/dashboard'],
  ['/dashboard/year', '/dashboard?seg=events#worth-planning'],
  ['/weddings', '/?discover=1'],
  ['/storytellers', '/creators'],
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
  ['/weddings/old-story', '/?discover=1'],
  [`/dashboard/${EID}/studio/live-studio-roam`, `/dashboard/${EID}/studio/live-studio-control`],
  [`/dashboard/${EID}/studio/live-studio-roam/setup`, `/dashboard/${EID}/studio/live-studio-control/setup`],
];

/** The page file each old path used to be (relative to app/). */
const DELETED_PAGES: readonly string[] = [
  'dashboard/[eventId]/for-you/page.tsx',
  'dashboard/[eventId]/design/page.tsx',
  'dashboard/[eventId]/today/page.tsx',
  'dashboard/[eventId]/studio/animated-monogram/page.tsx',
  'dashboard/[eventId]/website/launch/page.tsx',
  'admin/refinements/page.tsx',
  'admin/taxonomy/aliases/page.tsx',
  'admin/event-types/page.tsx',
  'admin/wedding-traditions/page.tsx',
  'admin/wedding-types/page.tsx',
  'admin/taxonomy/page.tsx',
  'admin/event-types/[eventType]/categories/page.tsx',
  'admin/event-types/[eventType]/profile/page.tsx',
  'admin/event-types/[eventType]/onboarding/page.tsx',
  'admin/marketing/page.tsx',
  'vendor-dashboard/funnel/page.tsx',
  'vendor-dashboard/tax-documents/page.tsx',
  'explore/categories/page.tsx',
  '(shell)/explore/page.tsx', // 2026-11-12 — Find suppliers moved inside Discover
  'dashboard/[eventId]/suite/page.tsx',
  'dashboard/[eventId]/studio/page.tsx',
  'dashboard/[eventId]/website/dress-code/page.tsx',
  'dashboard/[eventId]/studio/papic/page.tsx',
  'dashboard/[eventId]/studio/thank-you/page.tsx',
  'dashboard/[eventId]/studio/editorial-pro/page.tsx', // 2026-11-22 — the Editorial PRO buy page, forwarded to the Story Maker
  'signin/page.tsx', // never a page — a forward (F-W3-01)
  'sign-in/page.tsx',
  'vendor-dashboard/real-stories/page.tsx',
  '(shell)/blog/page.tsx',
  'blog/[slug]/page.tsx',
  '(shell)/realstories/page.tsx',
  'realstories/[slug]/page.tsx',
  // The feature page was the `real-stories` entry of the shared `(shell)/features/[slug]` route (that entry left the
  // registry 2026-11-24); no route of its own may come back for it, in either language.
  '(shell)/features/real-stories/page.tsx',
  '(shell)/features/real-stories/[slug]/page.tsx',
  'tl/features/real-stories/page.tsx',
  'tl/features/real-stories/[slug]/page.tsx',
  'vendor-dashboard/reviews/page.tsx',
  'vendor-dashboard/payday/page.tsx',
  'vendor-dashboard/calendar/page.tsx',
  '(shell)/waitlist/page.tsx',
  '[slug]/find-my-table/page.tsx',
  '(shell)/pricing/plan/page.tsx',
  // 📋 B4 (6 Dec 2026). The next.config rules had no page; each row below that WAS a page is listed once.
  'dashboard/[eventId]/checklist/page.tsx',
  'dashboard/[eventId]/details/change/page.tsx',
  'dashboard/[eventId]/more/page.tsx',
  'dashboard/[eventId]/orders/new/page.tsx',
  'dashboard/[eventId]/plan3d/page.tsx',
  'dashboard/[eventId]/seating/lab/page.tsx',
  'dashboard/[eventId]/studio/papic/crew/print/page.tsx',
  'dashboard/[eventId]/studio/setnayan-ai/page.tsx',
  'dashboard/[eventId]/website/page.tsx',
  'dashboard/[eventId]/website/editorial/page.tsx',
  'dashboard/[eventId]/website/colors/page.tsx',
  'dashboard/[eventId]/website/special-message/page.tsx',
  'dashboard/[eventId]/website/what-to-bring/page.tsx',
  '(shell)/patiktok/page.tsx',
  'api/v1/page.tsx',
  'dashboard/(account)/api-keys/page.tsx',
  'dashboard/(account)/year/page.tsx',
  // (the 21 former next.config rows were never pages — pinned here by the path a page would have had)
  '(shell)/weddings/page.tsx',
  '(shell)/storytellers/page.tsx',
  '(shell)/help/papic-pool-vs-papic-one/page.tsx',
  '(shell)/help/how-to-prepare-bank-account-proof/page.tsx',
  '(shell)/help/verified-filipino-wedding-vendors-no-commission/page.tsx',
  '(shell)/help/sign-up-as-vendor/page.tsx',
  '(shell)/help/track-vendor/page.tsx',
  '(shell)/help/start-thread-with-vendor/page.tsx',
  'monogram/page.tsx',
  'how-it-works/page.tsx',
  'tl/how-it-works/page.tsx',
  'why-setnayan/page.tsx',
  'for-vendors/page.tsx',
  'vendors/page.tsx',
  'vendor-dashboard/portfolio/page.tsx',
  'weddings/[slug]/page.tsx',
  'dashboard/[eventId]/studio/live-studio-roam/page.tsx',
  'dashboard/[eventId]/studio/live-studio-roam/setup/page.tsx',
];

test('every retired path forwards to the destination its stub had', () => {
  for (const [from, to] of FORWARDS) {
    assert.equal(legacyRedirectTarget(from), to, `${from} no longer forwards to ${to}`);
  }
});

test('a trailing slash still forwards; a child path or a live path does not', () => {
  assert.equal(legacyRedirectTarget('/admin/marketing/'), '/admin/studio');
  assert.equal(legacyRedirectTarget(`/dashboard/${EID}/today/`), `/dashboard/${EID}`);
  assert.equal(legacyRedirectTarget('/admin/marketing/extra'), null);
  assert.equal(legacyRedirectTarget(`/dashboard/${EID}/design/extra`), null);
  // live neighbours that merely share a word with a retired path
  for (const live of [
    // The product pages under /studio are live — only the index retired (d1). (Papic's page itself retired
    // 2026-10-26 — its children stay pages.)
    `/dashboard/${EID}/studio/papic/crew`,
    `/dashboard/${EID}/studio/about/papic`,
    `/dashboard/${EID}/galleries`,
    `/dashboard/${EID}/launch`, // the controller — NOT website/launch
    `/dashboard/${EID}/website/editor`,
    `/dashboard/${EID}/details`, // Event Details, the read-out — NOT its retired Event settings
    // '/explore' left this list 2026-11-12 — it forwards to Discover now (test below).
    '/explore/compare',
    '/explore/compare/', // the compare page is NOT forwarded, with or without the slash
    // 🔁 '/vendor-dashboard/performance' left this list 8 Dec 2026: its stub page moved into the list (Phase 3).
    '/vendor-dashboard/shop/business',
    '/admin/categories',
    '/admin/event-types/birthday', // a type's own address was never a page
    '/admin/event-types/birthday/categories/extra',
    '/admin/taxonomy/other',
    '/',
  ]) {
    assert.equal(legacyRedirectTarget(live), null, `${live} is live and must not be forwarded`);
  }
});

test('the Studio’s old deep links keep their query, so they land on the same thing', () => {
  assert.equal(legacyRedirectTarget('/admin/taxonomy', '?view=vocab-event'), '/admin/categories?view=vocab-event');
  assert.equal(legacyRedirectTarget('/admin/taxonomy', '?open=catering&q=lechon'), '/admin/categories?open=catering&q=lechon');
  assert.equal(legacyRedirectTarget('/admin/taxonomy', ''), '/admin/categories');
  // Every other row still drops it, exactly as the stub did.
  assert.equal(legacyRedirectTarget('/admin/marketing', '?x=1'), '/admin/studio');
});

test('🗞✂ the retired blog and Real Stories forward at every depth, but their sample MEDIA is never forwarded', () => {
  assert.equal(legacyRedirectTarget('/blog/'), '/articles');
  assert.equal(legacyRedirectTarget('/blog/a/b', '?utm_source=x'), '/articles', 'an unknown address goes to the list, never a 404');
  assert.equal(legacyRedirectTarget('/blog/how-to-plan-a-wedding-in-tagaytay'), '/articles', 'never a Journal post');
  // A renamed post (2026-11-17 audit) lands on its NEW address.
  assert.equal(
    legacyRedirectTarget('/blog/free-wedding-website-how-it-helps'),
    '/articles/free-event-hub-how-it-helps',
  );
  // The printable planner a moved post links to is a FILE under public/blog/ — never forwarded.
  assert.equal(legacyRedirectTarget('/blog/setnayan-wedding-checklist.pdf'), null);
  assert.equal(legacyRedirectTarget('/realstories/'), '/?discover=1');
  assert.equal(legacyRedirectTarget('/realstories/a-wedding-in-cavite/'), '/?discover=1');
  // public/realstories/ still holds the photos and clips other screens show — a file is never a page.
  for (const file of [
    '/realstories/maria-juan-tagaytay.jpg',
    '/realstories/jack-jill-cebu.mp4',
    '/realstories/clips/jack-jill-vclip.mp4',
  ]) {
    assert.equal(legacyRedirectTarget(file), null, `${file} is a file under public/ and must not be forwarded`);
  }
  // Neighbours that merely start with the same letters are not the retired trees.
  assert.equal(legacyRedirectTarget('/blogger'), null);
  assert.equal(legacyRedirectTarget('/realstoriesx'), null);
});

test('🏪 S10 · the old supplier addresses keep their query and land on their anchor; their child pages stay pages', () => {
  // reviews — the query rides along, the anchor stays last.
  assert.equal(legacyRedirectTarget('/vendor-dashboard/reviews', '?review=r1'), '/vendor-dashboard/website?review=r1#reviews');
  assert.equal(legacyRedirectTarget('/vendor-dashboard/reviews/'), '/vendor-dashboard/website#reviews');
  // payday — Money stays Money: the visitor's own `tab` / `seg` never override it.
  assert.equal(
    legacyRedirectTarget('/vendor-dashboard/payday', '?tab=x&seg=people&month=2026-11'),
    '/vendor-dashboard/customers?tab=payday&seg=money&month=2026-11#payday',
  );
  // calendar — a bare link names the calendar; a link with the Availability tools' params lands on those tools.
  assert.equal(legacyRedirectTarget('/vendor-dashboard/calendar', '?'), '/vendor-dashboard/customers?tab=calendar#calendar');
  assert.equal(legacyRedirectTarget('/vendor-dashboard/calendar', '?m=2026-12&pool=1'), '/vendor-dashboard/customers?tab=calendar&m=2026-12&pool=1');
  assert.equal(legacyRedirectTarget('/vendor-dashboard/calendar', '?notice=saved&m='), '/vendor-dashboard/customers?tab=calendar&notice=saved', 'an empty value carried nothing');
  // 🏷 services — the Service cards tab is a page again (five tabs, owner 1 Dec 2026): never forwarded, query and all.
  assert.equal(legacyRedirectTarget('/vendor-dashboard/services', '?saved=1&add=photo'), null);
  // The child pages are still pages, and so are their neighbours.
  for (const live of [
    '/vendor-dashboard/services',
    // 🔁 '/vendor-dashboard/calendar/<date>' left this list 8 Dec 2026: that stub page moved into the list too (Phase 3).
    '/vendor-dashboard/services/new',
    '/vendor-dashboard/services/new/catering',
    '/vendor-dashboard/services/S89S-ABCDEFGHIJ',
    '/vendor-dashboard/website',
    '/vendor-dashboard/customers',
  ]) {
    assert.equal(legacyRedirectTarget(live), null, `${live} is still a page and must not be forwarded`);
  }
  // The child pages really are still on disk; only the index stubs (and their loading files) left.
  for (const kept of ['services/[serviceId]/page.tsx', 'calendar/actions.ts', 'reviews/actions.ts', 'services/actions.ts']) {
    assert.ok(existsSync(path.join(WEB, 'app/vendor-dashboard', kept)), `app/vendor-dashboard/${kept} must stay`);
  }
  for (const gone of ['calendar/loading.tsx', 'payday/loading.tsx']) {
    assert.ok(!existsSync(path.join(WEB, 'app/vendor-dashboard', gone)), `app/vendor-dashboard/${gone} streamed a shell for a forward`);
  }
});

test('F-W3-01 · /signin and /sign-in land on /login and keep where they were going', () => {
  assert.equal(legacyRedirectTarget('/signin'), '/login');
  assert.equal(legacyRedirectTarget('/sign-in/'), '/login');
  assert.equal(legacyRedirectTarget('/signin', '?next=%2Fdashboard'), '/login?next=%2Fdashboard');
  assert.equal(legacyRedirectTarget('/sign-in', '?next=/dashboard/people'), '/login?next=/dashboard/people');
});

test('the map and this test agree on the full list (nothing forwards unpinned)', () => {
  assert.equal(LEGACY_REDIRECT_OLD_PATHS.length, FORWARDS.length);
  assert.equal(DELETED_PAGES.length, FORWARDS.length);
});

test('the middleware forwards them with each row\'s status (308; 307 for the Phase 3 stubs), before the session work', () => {
  const src = readFileSync(path.join(WEB, 'middleware.ts'), 'utf8');
  assert.match(src, /from '@\/lib\/legacy-redirects'/);
  const call = src.indexOf('legacyRedirect(pathname, search)');
  assert.ok(call > 0, 'middleware no longer reads the legacy map');
  const after = src.slice(call, call + 400);
  assert.match(after, /NextResponse\.redirect\(new URL\(retired\.to, request\.url\), retired\.status\)/);
  // The session check (and the two-step gate) runs before ANY routing (`sessionFirst`, #8896). What this protects:
  // a retired URL forwards inside the routing BEFORE the main path's page work (no dashboard reads for a dead URL).
  assert.ok(
    call < src.indexOf('const { response, user } = session;'),
    'a retired URL must forward before the main path does any page work for it',
  );
  // Every row before Phase 3 is still a 308.
  for (const [from] of FORWARDS) assert.equal(legacyRedirect(from)?.status, 308, `${from} must stay a 308`);
});

test('the middleware matcher covers every retired path', () => {
  const src = readFileSync(path.join(WEB, 'middleware.ts'), 'utf8');
  const m = /matcher:\s*\[\s*'([^']+)'/.exec(src);
  assert.ok(m, 'could not find the middleware matcher');
  // Next anchors a matcher source to the whole path.
  const re = new RegExp(`^${m![1]!.replace(/\\\\/g, '\\')}$`);
  for (const [from] of FORWARDS) {
    assert.ok(re.test(from), `the middleware matcher skips ${from}, so it would 404 instead of forward`);
  }
});

/**
 * 📋 ONE LIST (6 Dec 2026, controller B4). `next.config.ts` keeps ONE redirect — the admin row, temporary on purpose
 * (D-R2) — and nothing is added: a config rule is a Vercel route, and the project sits near the 2,048 cap.
 */
test('next.config.ts holds no redirect but the one admin row — every other old address is in this list', () => {
  const cfg = stripComments(readFileSync(path.join(WEB, 'next.config.ts'), 'utf8'));
  const block = cfg.slice(cfg.indexOf('async redirects()'), cfg.indexOf('async rewrites()'));
  assert.ok(block.length > 0, 'redirects() moved — re-aim this guard');
  const sources = [...block.matchAll(/source:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(sources, ['/admin/vendors/verification'], 'a redirect was added to next.config.ts — add it to lib/legacy-redirects.ts');
});

/**
 * 📋 …and no page.tsx exists only to forward. Walked, never hand-listed; the ones that must stay a page are named here
 * with their reason, and this list may only SHRINK. Since Phase 3 (8 Dec 2026) the walk covers admin and the supplier
 * console too: their stubs are rows in the list now (307, as the pages answered — D-R2).
 */
const STUB_PAGES_KEPT: Readonly<Record<string, string>> = {
  '(shell)/pakanta/page.tsx': 'its folder keeps "pakanta" reserved for event and shop addresses (ROUTE_RESERVED_SLUGS)',
  'site-editor/[eventId]/page.tsx': 'its folder keeps "site-editor" reserved for event and shop addresses',
  'site-editor/[eventId]/editorial/page.tsx': 'same folder',
  'site-editor/[eventId]/event/page.tsx': 'same folder',
  'site-editor/[eventId]/rsvp/page.tsx': 'same folder',
  'dashboard/[eventId]/vendors/[vendorId]/page.tsx':
    'a dynamic segment beside literal siblings — and the held event-panels PR (#8833) opens vendors/[vendorId]/workspace and /review as panels; left for after it',
  'dashboard/[eventId]/studio/panood/page.tsx': 'its target turns on the Live Watch roam switch (liveStudioRoamEnabled), read at render',
  'v/[slug]/dates/page.tsx': 'the route the middleware REWRITES `/{shop}/dates` to — the address itself already forwards, `/v/` → `/{shop}`',
  // 📋 Phase 3 (8 Dec 2026): the supplier stubs beside a panel address of the held supplier-panels PR (#8843) wait for it.
  'vendor-dashboard/clients/page.tsx': '#8843 names clients/[eventId] in its panel table; left for after it',
  'vendor-dashboard/contracts/page.tsx': '#8843 opens contracts/new and contracts/[contractId] as panels; left for after it',
  'vendor-dashboard/shop/qrs/page.tsx': '#8843 opens shop/qrs/[code] as a panel; left for after it',
};

function stubPages(dir: string, rel = ''): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir)) {
    const full = path.join(dir, e);
    const r = rel ? `${rel}/${e}` : e;
    if (statSync(full).isDirectory()) {
      if (!rel && e === 'dev') continue;
      if (e.startsWith('@')) continue;
      out.push(...stubPages(full, r));
    } else if (e === 'page.tsx') {
      const s = stripComments(readFileSync(full, 'utf8'));
      const calls = (s.match(/\b(?:redirect|permanentRedirect|notFound)\(/g) ?? []).length;
      // A stub: forwards, draws nothing, and decides one thing (one call) — a page with its own gates is a page.
      if (calls === 1 && /\b(?:redirect|permanentRedirect)\(/.test(s) && !/<[A-Za-z][A-Za-z0-9.]*[\s/>]/.test(s)) out.push(r);
    }
  }
  return out;
}

test('no page.tsx exists only to forward — the forward is a row in this list', () => {
  const stubs = stubPages(path.join(WEB, 'app'));
  assert.ok(stubs.length >= 3, `the walk found ${stubs.length} stubs — it is blind`);
  const unlisted = stubs.filter((f) => !STUB_PAGES_KEPT[f]);
  assert.deepEqual(unlisted, [], 'a redirect-only page is a Vercel route — move its forward into lib/legacy-redirects.ts');
  const gone = Object.keys(STUB_PAGES_KEPT).filter((f) => !stubs.includes(f));
  assert.deepEqual(gone, [], 'a kept stub is no longer a stub — drop its line (this list only shrinks)');
});

test('the pages are gone, and no next.config rule re-spends the route', () => {
  for (const f of DELETED_PAGES) {
    assert.ok(!existsSync(path.join(WEB, 'app', f)), `app/${f} is back — a redirect-only page is a route`);
  }
  const cfg = readFileSync(path.join(WEB, 'next.config.ts'), 'utf8');
  for (const [from] of FORWARDS) {
    const generic = from.replace(EID, ':eventId');
    assert.ok(
      !cfg.includes(`'${generic}'`) && !cfg.includes(`"${generic}"`) && !cfg.includes(`\`${generic}\``),
      `next.config.ts redirects ${generic} — that costs a Vercel route; add the pair to lib/legacy-redirects.ts instead`,
    );
  }
});

/* ── 🧭 d1 — the More menu is the one place (owner 2026-10-02) ───────────── */

const read = (p: string) => stripComments(readFileSync(path.join(WEB, p), 'utf8'));

test('d1 · the More menu address opens the menu', () => {
  assert.equal(MORE, `/dashboard/${EID}?more=services`);
  assert.ok(asksForMoreServices(new URL(MORE, 'https://x').search), 'the forward does not open the More menu');
});

test('d1 · the services address lands on Home — no More to open (owner 22 Oct 2026, "Yes remove more")', () => {
  // The services live on Home › Your services; `studioHubHref` is Home, and the phone bar opens no sheet.
  assert.equal(studioHubHref('EVT').split('?')[0], '/dashboard/EVT');
  const bar = read('app/dashboard/[eventId]/_components/customer-bottom-nav.tsx');
  assert.doesNotMatch(bar, /asksForMoreServices|more-services-sheet|openMore/, 'the phone bar opens a More sheet again');
});

test('d1 · nothing hand-types the old hub address — every door goes through studioHubHref', () => {
  const files = [
    // (finished-event-summary.tsx left this list 22 Oct 2026: its services card scrolls to Your services on the same page.)
    'app/dashboard/[eventId]/alaala/page.tsx',
    'app/dashboard/[eventId]/launch/page.tsx',
    'app/dashboard/[eventId]/live/page.tsx',
    'app/dashboard/[eventId]/documents/page.tsx',
    'app/vendor-dashboard/recommendations/share-actions.ts',
    'app/panood/control/[eventId]/actions.ts',
    'app/panood/control/[eventId]/screens-actions.ts',
    'app/dashboard/[eventId]/details/page.tsx',
  ];
  for (const f of files) {
    const src = read(f);
    assert.ok(!/\/(suite|studio)`/.test(src), `${f} hand-types the retired hub address`);
    assert.match(src, /studioHubHref\(eventId\)/, `${f} lost its door to the services`);
  }
  // 🛒 "New order" is Event services since 2026-11-23 — the one place to buy for an event.
  // B4 (6 Dec 2026): its stub page became a row in this list — the row lands on Event services.
  assert.equal(legacyRedirectTarget(`/dashboard/${EID}/orders/new`), `/dashboard/${EID}/studio/website-pro`);
});

test('d1 · a service with no door is not listed in the More menu (it used to open the gone page)', async () => {
  const { ADD_ONS } = await import('./add-ons-catalog');
  const { buildOurServices, ourServicesMenuChildren } = await import('./our-services');
  const cards = buildOurServices({
    eventId: EID,
    catalogue: ADD_ONS,
    owned: { active: new Set(), pending: new Set() },
    prices: new Map(),
    offered: () => true,
    // Every day-of service: the day has passed, nothing bought.
    sellableNow: (e) => !e.dayOfOnly,
    aiSellable: true,
    papicOwnedBy: ['PAPIC_UNLOCK'],
    refusesPath: () => false,
  });
  const doorless = cards.filter((c) => !c.href).map((c) => c.key);
  assert.ok(doorless.length > 0, 'no doorless card in the fixture — this proves nothing');
  const kids = ourServicesMenuChildren(cards);
  for (const k of doorless) assert.ok(!kids.some((c) => c.key === k), `${k} is listed with nowhere to go`);
  for (const c of kids) assert.ok(c.href && !c.href.includes('/suite'), `${c.key} opens the gone page`);
});

/**
 * (d) 🔎 FIND SUPPLIERS MOVED INSIDE DISCOVER (owner 2026-11-12; DECISION_LOG "DISCOVER WITH SUPPLIERS — PROTOTYPE
 * APPROVED"). `/explore?…` forwards to `/` with every filter carried; `/explore/compare` does not forward.
 * SABOTAGE (2026-11-12): `exploreRedirectTarget` returning `'/'` always → red ("city was dropped"); adding
 * `/explore/compare` to FIXED → red in the live-path test above. Each restored.
 */
test('(d) /explore forwards to Discover carrying its filters; /explore/compare stays', () => {
  assert.equal(legacyRedirectTarget('/explore', '?category=x&city=y'), '/?category=x&city=y', 'city was dropped');
  assert.equal(legacyRedirectTarget('/explore/', '?category=x&city=y'), '/?category=x&city=y');
  // From inside an event: the plan context rides along unchanged, so Discover opens its focused supplier view.
  assert.equal(
    legacyRedirectTarget('/explore', '?folder=photo_video&from=plan&match=1'),
    '/?folder=photo_video&from=plan&match=1',
  );
  // Every parameter is carried, unknown ones too; only the old compare notice is dropped.
  assert.equal(legacyRedirectTarget('/explore', '?q=lechon&page=2&notice=compare_v1_2&demo=1'), '/?q=lechon&page=2&demo=1');
  assert.equal(legacyRedirectTarget('/explore', ''), '/?discover=1');
  assert.equal(legacyRedirectTarget('/explore', '?notice=compare_v1_2'), '/?discover=1');
  // No loop: Discover itself is never forwarded.
  assert.equal(legacyRedirectTarget('/', '?category=x'), null);
  assert.equal(legacyRedirectTarget('/explore/compare', '?ids=a,b'), null);
  assert.equal(legacyRedirectTarget('/explore/compare', ''), null);
});

test('a /blog link to a staged Journal post (imported as a draft) goes to /articles, never a 404 (PR #7919)', async () => {
  const { ALL_BLOG_ARTICLES } = await import('@/lib/blog');
  const { JOURNAL_STAGED_DATE } = await import('@/lib/journal-import-sql');
  const { JOURNAL_DRAFT_SLUGS } = await import('@/lib/journal-move');
  const staged = ALL_BLOG_ARTICLES.filter((a) => a.publishedAt >= JOURNAL_STAGED_DATE).map((a) => a.slug).sort();
  assert.deepEqual([...JOURNAL_DRAFT_SLUGS].sort(), staged, 'JOURNAL_DRAFT_SLUGS is exactly the staged posts');
  assert.ok(staged.length > 0);
  for (const slug of staged) assert.equal(legacyRedirectTarget(`/blog/${slug}`), '/articles', slug);
  const live = ALL_BLOG_ARTICLES.find((a) => a.publishedAt < JOURNAL_STAGED_DATE)!;
  assert.match(legacyRedirectTarget(`/blog/${live.slug}`) ?? '', /^\/articles\/.+/, 'a published post still lands on its article');
});
