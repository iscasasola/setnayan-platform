/**
 * admin-destinations.test.ts — the map reaches a person, and the menu survives it.
 *
 * Two failure directions, both real:
 *   · the map adds nothing (a generated artifact nothing reads — the
 *     "gate with no handle" this repo has now found five times), and
 *   · the map costs something (a curated menu item lost, or outranked by a
 *     folder name that happens to start with the same letters).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { stripComments } from '@/lib/strip-comments';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ADMIN_JOBS } from '@/lib/admin-map/admin-jobs.generated';
import { ADMIN_ROUTES } from '@/lib/admin-map/admin-routes.generated';

import { buildDestinations, labelFromPath } from './admin-destinations';
import { ADMIN_MERGED_PAGES } from '@/lib/admin/admin-pages';

/** Every view the live menu offers (the legacy shadow list `admin-nav-groups.tsx` retired 6 Dec 2026). */
const MENU_HREFS: readonly string[] = ADMIN_MERGED_PAGES.flatMap((p) => (p.href ? p.views.filter((v) => !v.notInMenus).map((v) => v.href) : []));
/** …and every address those views answer to (their own, `match`, `olds`). */
const MENU_ADDRESSES: readonly string[] = ADMIN_MERGED_PAGES.flatMap((p) =>
  p.href ? p.views.filter((v) => !v.notInMenus).flatMap((v) => [v.href, ...(v.match ?? []), ...(v.olds ?? [])]) : [],
);

const HERE = dirname(fileURLToPath(import.meta.url));

test('every menu item is still a destination — the map costs nothing', () => {
  const dests = buildDestinations();
  const hrefs = new Set(dests.map((d) => d.href));
  const missing: string[] = [];
  for (const href of MENU_HREFS) if (!hrefs.has(href)) missing.push(href);
  assert.deepEqual(missing, [], 'the join dropped a curated menu item');
});

test('every admin page is somewhere ⌘K can open — the live menu, or the map for what it never listed', () => {
  // 6 Dec 2026: the live menu names nearly every page (its views' `match` / `olds`), so the map now adds only what no
  // menu lists. The property is the one the map was for: no admin page is findable only by typing its URL.
  const dests = buildDestinations();
  const paths = new Set([...dests.map((d) => d.href.split(/[?#]/)[0]), ...MENU_ADDRESSES.map((h) => h.split(/[?#]/)[0])]);
  const hidden = new Set(ADMIN_MERGED_PAGES.flatMap((p) => p.views.filter((v) => v.notInMenus).flatMap((v) => [v.href, ...(v.olds ?? [])].map((h) => h.split(/[?#]/)[0]))));
  const lost = ADMIN_ROUTES.filter((r) => r.kind === 'page' && !paths.has(r.path) && !hidden.has(r.path)).map((r) => r.path);
  assert.deepEqual(lost, [], 'an admin page is in no menu and not on the map');
  for (const d of dests.filter((x) => x.source === 'map')) {
    assert.ok(d.href.startsWith('/admin'), `${d.href} is not an admin address`);
    assert.ok(d.label.trim().length > 0, `${d.href} has no name`);
  }
});

test('a moved page is findable under the address people still type', () => {
  const dests = buildDestinations();
  // Every stub's old address must be searchable SOMEWHERE, or the ~40 pages
  // that moved into a tab stay unfindable under the name people know them by.
  const stubs = ADMIN_ROUTES.filter((r) => r.kind === 'redirect');
  const unreachable = stubs
    .filter((r) => (r.redirectsTo ?? '').startsWith('/admin'))
    .filter((r) => !dests.some((d) => d.hay.includes(r.path.toLowerCase())))
    .map((r) => r.path);
  assert.deepEqual(unreachable, [], 'a stub address is searchable nowhere');
});

test('a stub address lands on the tab it forwards to, not the top of the page', () => {
  const dests = buildDestinations();
  const songs = ADMIN_ROUTES.find((r) => r.path === '/admin/songs');
  assert.ok(songs, 'the /admin/songs stub is gone — pick another example');
  assert.equal(songs.redirectsTo, '/admin/studio?tab=songs');
  const host = dests.find((d) => d.hay.includes('/admin/songs'));
  assert.ok(host, 'nothing carries the /admin/songs address');
  assert.equal(host.href, '/admin/studio?tab=songs');
});

test('a menu entry hidden by a flag is not resurrected by the map', () => {
  // Live Studio channels sits behind NEXT_PUBLIC_LIVE_STUDIO_ROAM_ENABLED. With
  // the flag off it is absent from the runtime menu ON PURPOSE, and a map that
  // compared itself against the runtime menu would helpfully offer it anyway.
  const route = ADMIN_ROUTES.find((r) => r.path === '/admin/live-studio-channels');
  assert.ok(route, 'the flagged route is gone — pick another example');
  assert.equal(route.inMenuSource, true, 'the menu file no longer mentions it');
  // The live menu names the old address only as its view's `olds`; the view itself is offered only with the flag on.
  const offered = buildDestinations().filter((d) => d.href === '/admin/live-studio-channels');
  assert.equal(offered.length, 0, 'the map overrode a deliberate flag');
  const view = ADMIN_MERGED_PAGES.flatMap((p) => p.views).find((v) => (v.olds ?? []).includes('/admin/live-studio-channels'));
  assert.ok(view, 'the live menu no longer names the Live Watch channels view — re-pin this');
  assert.equal(buildDestinations().some((d) => d.href === view.href), !view.notInMenus, 'the flag-dark view is offered (or the lit one is not)');
});

test('an unlisted page is named by its whole path, not its last word', () => {
  // Two different pages end in `new`. "New" twice in a palette tells you nothing.
  assert.equal(labelFromPath('/admin/venues/new'), 'Venues · New');
  assert.equal(labelFromPath('/admin/booking-fees'), 'Booking fees');
});

test('a page is findable by the work done on it', () => {
  const dests = buildDestinations();
  const taxonomy = dests.find((d) => d.href.startsWith('/admin/categories'));
  assert.ok(taxonomy, 'the categories destination is gone — re-pin this');
  // Words that appear nowhere in the page's name or its one-line description,
  // and only reach the search because a job on that page asks for them.
  for (const word of ['refinement', 'faith', 'canonical leaf', 'planning deadline']) {
    assert.ok(taxonomy.hay.includes(word), `"${word}" no longer finds Categories & event types`);
  }
});

test('every job puts its words on a destination — none are dropped', () => {
  const dests = buildDestinations();
  const hay = dests.map((d) => d.hay).join(' | ');
  // A job may legitimately land nowhere: its page can be behind a feature flag,
  // and a hidden page's work must stay hidden with it. That set is DERIVED from
  // the map, never hand-listed — a hand-listed exception set is how a guard
  // quietly stops covering the thing it was written for.
  // 🪤 THIS EXEMPTION USED TO BE `r.inMenuSource` ALONE, AND IT EXCUSED 252 OF
  // THE 284 JOBS. `inMenuSource` means "the menu FILE quotes this address" — true
  // of nearly every page — while the thing that legitimately has nowhere to land
  // is the far smaller set that the menu file mentions and the RUNTIME menu does
  // not: a page a feature flag is holding back. Measured by mutation: dropping
  // 27 real job phrases from the haystack passed the old version.
  const inRuntimeMenu = new Set(MENU_ADDRESSES.map((h) => h.split(/[?#]/)[0]));
  // …and a REDIRECT STUB is never hidden — it resolves to its target, so its
  // jobs land there. Only a real page the menu file names and the runtime menu
  // omits is being held back by a flag. That is one page today, not 252.
  // 6 Dec 2026: "held back by a flag" is now said by the live menu itself — a view marked `notInMenus`.
  const hiddenPaths = new Set(
    ADMIN_MERGED_PAGES.flatMap((p) =>
      p.views.filter((v) => v.notInMenus).flatMap((v) => [v.href, ...(v.match ?? []), ...(v.olds ?? [])].map((h) => h.split(/[?#]/)[0]!)),
    ),
  );
  void inRuntimeMenu;
  assert.ok(
    hiddenPaths.size <= 3,
    `${hiddenPaths.size} pages are exempt — the exemption is the flag-hidden few, not the menu`,
  );
  const lost = ADMIN_JOBS.filter((j) => !hay.includes(j.phrase))
    .filter((j) => !hiddenPaths.has(j.resolvedPath))
    .map((j) => `${j.name} → ${j.resolvedPath}`);
  assert.deepEqual(lost, [], 'a job found no destination to attach its words to');
  // A floor on the spread as well as the total: if every job landed on one
  // destination the assertion above would still pass and the search would be
  // useless. 30+ distinct pages carry job words today.
  const carrying = dests.filter((d) => ADMIN_JOBS.some((j) => d.hay.includes(j.phrase)));
  assert.ok(carrying.length >= 25, `only ${carrying.length} destinations carry any job words`);
});

test('the palette actually uses the map', () => {
  // The artifact this whole PR exists to build is worth nothing if the screen
  // still calls its own local list.
  //
  // 🪤 REV 1 OF THIS TEST WAS DECORATION, AND ONLY THE MUTATION RUN SAW IT. It
  // matched the bare word `buildDestinations` anywhere in the file — so
  // replacing the call with `useMemo(() => [], [])` left the IMPORT standing,
  // the word was still there, and the palette rendered an empty palette while
  // this test reported a clean pass. Match the CALL SITE, on stripped source, so
  // a docblock that merely mentions the function cannot stand in for using it.
  const palette = stripComments(readFileSync(join(HERE, 'admin-command-palette.tsx'), 'utf8'));
  // The call site, not the word. The shape changed on 2026-08-26 when the
  // palette started passing database rows in — this matches either form, and
  // still fails if the call is replaced by a literal list.
  assert.match(
    palette,
    /useMemo\(\s*(buildDestinations\s*[,)]|\(\)\s*=>\s*buildDestinations\()/,
    'the palette no longer CALLS buildDestinations',
  );
  assert.doesNotMatch(
    palette,
    /function destinations\s*\(/,
    'the palette grew a second, local destination list — one list or they drift',
  );
  // The scorer moved to lib/admin-map/palette-score.ts (ASK-BRAIN, 14 Nov 2026) so the box and its guards share it.
  assert.match(palette, /rankPalette\(/, 'the palette stopped ranking through the shared function');
  assert.match(
    readFileSync(join(HERE, '..', '..', '..', 'lib', 'admin-map', 'palette-score.ts'), 'utf8'),
    /source === 'map'/,
    'the palette no longer bands map hits below the curated menu',
  );
});
