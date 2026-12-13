/**
 * 📋 PHASE 3 · EVERY MOVED ADDRESS ANSWERS THE SAME (consolidation plan § 3, owner 8 Dec 2026).
 *
 * 57 redirect-only `page.tsx` files (36 admin, 16 supplier console, 5 host) left; their forwards are rows in
 * `lib/legacy-redirects.ts`. Before they went, each page was RUN for 1,630 queries (`scripts/stub-answers/capture.ts`)
 * and what it answered was written to `lib/legacy-redirects.stub-answers.json`. This test holds the list to it:
 *   · a page that redirected → the list answers the same status (307) and the same target, for every query;
 *   · a page that called notFound() → the list does not forward, and no route answers that address (still a 404);
 *   · an address the middleware already answered before the page (four admin stubs) → the middleware still does.
 *
 * SABOTAGE (run 8 Dec 2026): dropping 'saved' from the '/admin/onboarding' row's keys turns the first test red
 * ("/admin/onboarding?saved=1 …"); answering the moved rows with 308 turns it red on the status.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { MOVED_STUB_OLD_PATHS, legacyRedirect } from './legacy-redirects';
import { adminMergedForward } from './admin/admin-pages';
import { isUnknownSupplierPage } from './supplier-console-routes';

const WEB = path.resolve(import.meta.dirname, '..');

type Case = [address: string, search: string, status: number, to: string | null, by: 'page' | 'middleware'];
const FIXTURE = JSON.parse(readFileSync(path.join(WEB, 'lib/legacy-redirects.stub-answers.json'), 'utf8')) as {
  pages: number;
  cases: Case[];
};

/** The page file each moved address was (relative to app/). */
const MOVED_PAGES: readonly string[] = [
  ...[
    'addons', 'brain', 'compliance', 'connection-logs', 'demo-vendors', 'discount-codes', 'events', 'funnels', 'growth',
    'insights', 'intelligence', 'journal-spotlights', 'menus', 'moodboard-library', 'notifications', 'npc-readiness',
    'offline', 'onboarding', 'operations-hiring', 'patiktok', 'price-bands', 'queues', 'real-stories', 'recaps',
    'referrals', 'reveal-studio', 'seo', 'settings', 'settings/demo-mode', 'social-queue', 'songs', 'spotlight-awards',
    'users', 'vendors', 'venues', 'website',
  ].map((a) => `admin/${a}/page.tsx`),
  ...[
    'bookings', 'branches', 'calendar/[date]', 'demand', 'earnings', 'events', 'help', 'locked-qr', 'more',
    'payment-options', 'performance', 'proposals', 'recaps', 'team/roles', 'team/roles/inquiries', 'verify',
  ].map((s) => `vendor-dashboard/${s}/page.tsx`),
  'dashboard/(account)/library/page.tsx',
  'dashboard/(account)/people/page.tsx',
  'dashboard/(account)/samahan/page.tsx',
  'dashboard/[eventId]/progress/page.tsx',
  'dashboard/[eventId]/studio/[addon]/page.tsx',
];

test('the fixture is whole: every moved page was captured, with real cases', () => {
  assert.equal(MOVED_PAGES.length, 57);
  assert.ok(FIXTURE.cases.length >= 1500, `only ${FIXTURE.cases.length} cases — the capture is thin`);
  const addresses = new Set(FIXTURE.cases.map(([a]) => a));
  assert.equal(addresses.size, FIXTURE.pages);
});

test('every moved address answers what its page answered: same status, same target, for every captured query', () => {
  const wrong: string[] = [];
  for (const [address, search, status, to, by] of FIXTURE.cases) {
    if (by !== 'page' || status === 404) continue;
    const got = legacyRedirect(address, search);
    if (!got || got.status !== status || got.to !== to) {
      wrong.push(`${address}${search} → was ${status} ${to}, now ${got ? `${got.status} ${got.to}` : 'nothing'}`);
    }
  }
  assert.deepEqual(wrong, [], wrong.slice(0, 10).join('\n'));
});

test('a trailing slash answers the same as the bare address', () => {
  for (const [address, search, status, to, by] of FIXTURE.cases) {
    if (by !== 'page' || status === 404 || search !== '') continue;
    assert.deepEqual(legacyRedirect(`${address}/`, ''), { to, status }, `${address}/`);
  }
});

test('an address its page answered with notFound() is still a 404: no forward, and no route takes it', () => {
  const notFound = FIXTURE.cases.filter(([, , status]) => status === 404);
  assert.ok(notFound.length > 0, 'the fixture has no 404 cases — the capture lost them');
  for (const [address, search] of notFound) {
    assert.equal(legacyRedirect(address, search), null, `${address}${search} must not forward`);
    if (address.startsWith('/vendor-dashboard/')) {
      // The console's unknown-page answer: a real 404 before any session work.
      assert.ok(isUnknownSupplierPage(address), `${address} must be the console's fast 404`);
    } else {
      // `/dashboard/<id>/studio/<word>`: the dynamic [addon] folder is gone, so only a literal folder could match.
      const word = address.split('/').pop()!;
      assert.ok(!existsSync(path.join(WEB, 'app/dashboard/[eventId]/studio', word)), `${word} became a folder`);
    }
  }
  const dynamic = readdirSync(path.join(WEB, 'app/dashboard/[eventId]/studio')).filter((e) => e.startsWith('['));
  assert.deepEqual(dynamic, [], 'a dynamic folder under studio/ would catch the old add-on words again');
});

test('the four admin stubs the middleware already answered are still answered by it, and only by it', () => {
  const byMiddleware = FIXTURE.cases.filter(([, , , , by]) => by === 'middleware');
  assert.equal(new Set(byMiddleware.map(([a]) => a)).size, 4);
  for (const [address, search, status, to] of byMiddleware) {
    assert.equal(status, 307);
    assert.equal(adminMergedForward(address, search), to, `${address}${search}`);
    assert.equal(legacyRedirect(address, search), null, `${address} must not have a second row in the list`);
  }
});

test('the pages are gone, and the list names every moved address', () => {
  for (const f of MOVED_PAGES) assert.ok(!existsSync(path.join(WEB, 'app', f)), `app/${f} is back — a redirect-only page is a route`);
  const fixtureAddresses = new Set(FIXTURE.cases.filter(([, , , , by]) => by === 'page').map(([a]) => a));
  const named = new Set(MOVED_STUB_OLD_PATHS);
  for (const a of fixtureAddresses) {
    const generic = a
      .replace(/^\/dashboard\/[^/]+\/(progress|studio\/)/, '/dashboard/<eventId>/$1')
      .replace(/^\/vendor-dashboard\/calendar\/.+$/, '/vendor-dashboard/calendar/<YYYY-MM-DD>');
    if (generic.endsWith('/no-such-addon')) continue;
    assert.ok(named.has(generic), `${generic} is not named in MOVED_STUB_OLD_PATHS`);
  }
});

test('the moved rows answer before the session work, as a 307 (admin stays temporary, D-R2)', () => {
  const src = readFileSync(path.join(WEB, 'middleware.ts'), 'utf8');
  const call = src.indexOf('legacyRedirect(pathname, search)');
  // The session check (and the two-step gate) runs before ANY routing (`sessionFirst`, #8896). What this protects: a
  // moved row forwards inside the routing BEFORE the main path's page work (no dashboard reads for a moved address).
  assert.ok(call > 0 && call < src.indexOf('const { response, user } = session;'));
  for (const p of MOVED_STUB_OLD_PATHS) {
    const concrete = p.replace('<eventId>', 'S89E-ABCDEFGHIJ').replace('<YYYY-MM-DD>', '2026-03-04');
    assert.equal(legacyRedirect(concrete)?.status, 307, concrete);
  }
});
