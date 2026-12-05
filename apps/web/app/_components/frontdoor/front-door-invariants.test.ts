/**
 * front-door-invariants.test.ts — the things the front door must never lose.
 *
 * ⚠ THIS TEST IS NOT THE DESIGN. It pins the handful of rules that fail
 * SILENTLY — a fake door, a zero standing in for an unknown, a category count
 * drifting away from the one search shows. It says nothing about layout,
 * spacing or type, and it should keep passing unchanged while the page is
 * restyled. If a change needs this file edited to go green, that is the signal
 * to stop and look.
 *
 * Every assertion here was mutation-checked: the rule was broken on purpose
 * and the test was confirmed to go RED before being trusted. A guard nobody
 * has seen fail is decoration.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { STUDIO_APPS } from '@/lib/studio-apps';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, '..', '..');
/*
  🔑 THE SHELLED PUBLIC ROUTES LIVE IN A ROUTE GROUP. `app/(shell)/` mounts the
  shared shell once, in a layout, so it survives navigation. A route group is
  INVISIBLE in the URL and PRESENT in the filesystem path — `/explore` still
  serves from `app/(shell)/explore/page.tsx` — and that asymmetry is exactly
  what broke seventeen guards on 2026-08-15. Resolve route directories through
  this constant, never by joining APP directly.
*/
const SHELLED = join(APP, '(shell)');


const SHELL = readFileSync(join(HERE, 'front-door-shell.tsx'), 'utf8');
const FEED = readFileSync(join(HERE, 'front-door-feed.tsx'), 'utf8');
const DOOR = readFileSync(join(HERE, 'front-door.tsx'), 'utf8');
/**
 * ⚠ RE-ANCHORED 2026-08-13 (One Shell slice 0), NOT relaxed.
 *
 * The front door's server half is now TWO files: `front-door.tsx` composes the
 * page, `rail-data.ts` holds the account resolver, the Studio group and the
 * folder mapping — shared so the public page and the signed-in surfaces cannot
 * quote different counts for one category. Checks about "what the front door
 * reads" must read BOTH, or they pass by looking at the wrong half. This one
 * went RED on the move, which is how the gap was found.
 */
const RAIL_DATA = readFileSync(join(HERE, 'rail-data.ts'), 'utf8');
const PAGE = readFileSync(join(APP, '(hub)', 'page.tsx'), 'utf8');

/** Strip comments so a rule mentioned in prose can never satisfy a check. */
function code(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '');
}

const SHELL_CODE = code(SHELL);
const FEED_CODE = code(FEED);
const DOOR_CODE = code(DOOR);
const RAIL_DATA_CODE = code(RAIL_DATA);

/**
 * Does this URL path resolve to a real App Router route?
 *
 * 🔑 ROUTE GROUPS CAN SIT ANYWHERE IN THE PATH, not just at the end — the
 * shipped tree has `/dashboard` at `(hub)/dashboard/page.tsx` AND
 * `/dashboard/library` at `dashboard/(account)/library/page.tsx`. A resolver
 * that only checks the last segment reports three live routes as missing,
 * which is how a guard starts crying wolf and gets ignored.
 *
 * So: walk the segments, and at each step try the literal directory and any
 * `(group)` directory beside it.
 */
function routeExists(path: string): boolean {
  const segments = path.replace(/^\//, '').split('/').filter(Boolean);
  let frontier = [APP];
  for (const seg of segments) {
    const next: string[] = [];
    for (const base of frontier) {
      if (existsSync(join(base, seg))) next.push(join(base, seg));
      // Descend through any route group at this level.
      if (existsSync(base)) {
        for (const entry of readdirSync(base, { withFileTypes: true })) {
          if (!entry.isDirectory()) continue;
          if (!/^\(.*\)$/.test(entry.name)) continue;
          const viaGroup = join(base, entry.name, seg);
          if (existsSync(viaGroup)) next.push(viaGroup);
        }
      }
    }
    if (next.length === 0) return false;
    frontier = next;
  }
  // A leaf is a route if it renders a page or handles a request — directly or
  // inside a route group.
  return frontier.some((dir) => {
    if (existsSync(join(dir, 'page.tsx')) || existsSync(join(dir, 'route.ts'))) {
      return true;
    }
    if (!existsSync(dir)) return false;
    return readdirSync(dir, { withFileTypes: true }).some(
      (e) =>
        e.isDirectory() &&
        /^\(.*\)$/.test(e.name) &&
        existsSync(join(dir, e.name, 'page.tsx')),
    );
  });
}

/* ── 1 · NO FAKE DOORS ────────────────────────────────────────────────────
   Every internal href in the rail must resolve to a real route. A row that
   goes nowhere is the one thing this page forbids, and a 404 in a nav is
   invisible until somebody presses it. */
test('every internal link in the rail points at a route that exists', () => {
  const hrefs = Array.from(SHELL_CODE.matchAll(/href="(\/[^"]*)"/g)).map(
    (m) => m[1],
  );
  assert.ok(hrefs.length >= 15, `expected the rail's links, found ${hrefs.length}`);

  const missing: string[] = [];
  for (const href of hrefs) {
    if (!href) continue;
    const path = href.split('?')[0] ?? '';
    if (path === '' || path === '/') continue;
    if (!routeExists(path)) missing.push(href);
  }
  assert.deepEqual(missing, [], `rail links with no route: ${missing.join(', ')}`);
});

/* ── 2 · SIGN OUT IS A POST, NEVER A LINK ─────────────────────────────────
   `/auth/sign-out` is a POST-only route handler. A <Link> to it renders a row
   that answers 405 — and it would be PREFETCHED, i.e. a control that can sign
   you out by being near the pointer. */
test('sign out is submitted as a form, not linked', () => {
  assert.ok(
    /<form[^>]*action="\/auth\/sign-out"[^>]*method="post"/.test(SHELL_CODE),
    'sign-out must be a POST form',
  );
  assert.ok(
    !/href="\/auth\/sign-out"/.test(SHELL_CODE),
    'sign-out must never be an href — the route is POST-only',
  );
});

/* ── 3 · THE MARKETPLACE ROW AND ITS CATEGORY GROUP MOVE TOGETHER ─────────
   Owner 2026-08-12: the Marketplace is signed-in only. The category group is
   the SAME destination by another door, so hiding the group while leaving the
   row would defeat the instruction with a label. */
test('no rail row opens /explore any more, and no category group comes back', () => {
  /*
    🔄 2026-11-12 — THE FIND SUPPLIERS ROW LEFT. Owner: *"find suppliers needs to be also inside discover
    already. they do not need to have their own page"* (DECISION_LOG "DISCOVER WITH SUPPLIERS — PROTOTYPE
    APPROVED"). This test pinned the row's signed-out gate (2026-10-23, after the 2026-10-01 ruling); it now
    pins the row's ABSENCE: supplier browsing lives on Discover (`/`), and `/explore` forwards there (308,
    lib/legacy-redirects.ts). The signed-out list itself is pinned in the-rail-lists-no-tools.test.ts.
    SABOTAGE (2026-11-12): the `<Link href="/explore"` row put back in front-door-shell.tsx → red. Restored.
  */
  assert.equal(
    SHELL_CODE.indexOf('href="/explore"'),
    -1,
    'the rail draws a row into /explore again — supplier browsing lives inside Discover now',
  );

  /*
    🔄 THE CATEGORY GROUP IS GONE (owner 2026-09-24, event menu by moment):
    *"we already have your team as where they search, negotiate and build
    their suppliers."* It drew only inside an event and opened the date-blind
    public `/explore`. This half of the test used to pin its signed-in gate;
    it now pins its ABSENCE, so a re-added "Browse by category" — gated or
    not — fails here instead of quietly doubling Your Team.
  */
  assert.equal(
    SHELL_CODE.indexOf('Browse by category'),
    -1,
    'the rail draws "Browse by category" again — inside an event the supplier ' +
      'search is Your Team (owner 2026-09-24); a second find row is a second ' +
      'door to the same job',
  );
  assert.ok(
    !/\/explore\?folder=/.test(SHELL_CODE),
    'the rail links into /explore?folder=… again — the public directory knows ' +
      "nothing of this event's date, budget or open positions",
  );
});

/* ── 3b · ONE ROW MAY NOT CARRY TWO WORDS ─────────────────────────────────
   Owner 2026-08-15, asked directly: *"why do we have a find a supplier. and
   sometime it is marketplace?"*

   `slotLabel` applies the nav registry in the `app` variant ONLY (deliberate —
   see its note in the shell). So the hardcoded fallback is what the PUBLIC
   front page shows, and the registry label is what the SIGNED-IN surfaces
   show. When those two strings differ, one row reads two different words
   depending on which page the person is standing on, with no error anywhere.
   That is exactly what shipped: "Find a supplier" on `/`, "Marketplace"
   inside the app, for three days.

   🔑 This is a guard over TWO FILES that must agree. A check that only read
   the shell could never have seen it — the shell alone is self-consistent. */
/* ⤴ WIDENED 2026-09-23 FROM ONE ROW TO EVERY REGISTRY-NAMED ROW. It was
   written for the marketplace row alone, and the events row then shipped the
   very defect it describes, in the other direction: its fallback read "Your
   events" while its registry label read "Events", so the public page and the
   signed-in rail named one destination two ways for weeks. A guard aimed at
   ONE row cannot see the next row make the same mistake — the table is the
   fix, and a row added to `RAIL_SLOT` without a line here is the next gap. */
const REGISTRY_NAMED_ROWS = [
  // `find` left this table 2026-10-23: the signed-out "Find suppliers" row is the
  // owner's 2026-10-01 words and renders only signed out, where no registry applies.
  // 🔁 `events` left this table 2 Dec 2026 (owner, "MY HOME SIMPLER: YES TO ALL 10"): the rail's small "Events" door
  // under Home is retired — Home IS the events list — so no row renders `RAIL_SLOT.events` through the registry.
  { railKey: 'alaala', slot: 'customer.account.library' },
] as const;

for (const row of REGISTRY_NAMED_ROWS) {
  test(`the rail fallback for the ${row.railKey} row equals its nav-registry label`, () => {
    /* 🪤 COMMENTS STRIPPED FIRST, or this guard's window depends on how much
       PROSE an entry carries. The alaala slot sits under ~30 lines of its own
       rename history, which pushed its `label:` past any fixed character
       window — a guard that passes or fails on comment length is not reading
       the code. */
    const registry = code(
      readFileSync(join(APP, '..', 'lib', 'nav-registry-defaults.ts'), 'utf8'),
    );

    // The slot the row renders through, read from the shell rather than retyped.
    const slotKey = new RegExp(`${row.railKey}:\\s*'([^']+)'`).exec(SHELL_CODE)?.[1];
    assert.equal(slotKey, row.slot, `RAIL_SLOT.${row.railKey} no longer names ${row.slot}`);

    // The registry entry for that key, and the label it carries.
    const entry = new RegExp(
      `key:\\s*"${slotKey}"[\\s\\S]{0,400}?label:\\s*"([^"]+)"`,
    ).exec(registry);
    assert.ok(entry, `no nav-registry default found for ${slotKey}`);

    // The fallback passed alongside that slot in the shell.
    const fallback = new RegExp(
      `slotLabel\\(\\s*RAIL_SLOT\\.${row.railKey}\\s*,\\s*'([^']+)'\\s*\\)`,
    ).exec(SHELL_CODE)?.[1];
    assert.ok(fallback, `the ${row.railKey} row no longer renders through slotLabel`);

    assert.equal(
      fallback,
      entry![1],
      `the front page would say "${fallback}" and the signed-in rail "${entry![1]}" ` +
        'for the SAME row and the SAME destination. One word or the other — not both.',
    );
  });
}

/* ── 4 · A ZERO IS NEVER SHOWN FOR AN UNKNOWN ─────────────────────────────
   The whole page is written against this. `null` must reach a "couldn't load"
   branch, and must never be coerced with `?? 0` on the way to the screen. */
test('a count that failed to load renders words, not a zero', () => {
  // 🔁 2 Dec 2026 (MY HOME SIMPLER, drawing frame 9): the rail's doors under Home carry no number any more, so the shell
  // draws no count — and if one ever comes back, it must come back with its null → "couldn't load" branch.
  const drawsACount = /<[A-Z]\w*\s+value=\{account\.(eventCount|alaalaCount)\}/.test(SHELL_CODE);
  assert.ok(
    !drawsACount || (/value === null/.test(SHELL_CODE) && /couldn/.test(SHELL_CODE)),
    'the rail must have a null → "couldn\'t load" branch',
  );
  // 🔄 2026-11-16: the feed's count text (New uploads' "N ours · N theirs") retired with New uploads. What survives is
  // the Suppliers shelf's own unknown: a failed count says so, never "none".
  assert.ok(
    /liveShopCount === 0[\s\S]{0,200}couldn/.test(FEED_CODE),
    'the feed must have a "couldn\'t load" branch for a failed shop count, apart from a real zero',
  );
  for (const [name, src] of [
    ['shell', SHELL_CODE],
    ['feed', FEED_CODE],
  ] as const) {
    assert.ok(
      !/(liveShopCount|realWeddingCount|eventCount|alaalaCount)\s*\?\?\s*0/.test(src),
      `${name}: a count must never fall back to 0 on the way to the screen`,
    );
  }
});

/* ── 5 · "TRENDING" IS EARNED ─────────────────────────────────────────────
   The heading must be decided by the live count against the threshold, not
   hand-typed. */
test('the shop shelf is headed "Suppliers" — no earned "Trending shops" heading survives', () => {
  // 🔄 2026-11-16: the owner named part 2 "Suppliers" (verified shops only); the three earned headings retired with it.
  assert.match(FEED_CODE, /<span>Suppliers<\/span>/, 'the shelf is not headed Suppliers');
  assert.doesNotMatch(FEED_CODE, /Trending shops|The first shops/, 'a retired shop heading came back');
});

/* ── 6 · PAKANTA IS IN THE RAIL, AND ITS DOOR IS REAL ─────────────────────
   🔄 INVERTED 2026-08-21. Owner: *"pakanta is paid. so add this to the
   studio."* This slot used to assert the opposite — that Pakanta stayed OUT,
   because it was sold and had no public page, so a row for it would have been
   a fake door. The right way to satisfy the instruction was to remove the
   REASON, not the guard: `/pakanta` now exists, so the row is a real door and
   what needs watching is the reverse — a row surviving a page's deletion.

   🚨 AND THE OLD VERSION COULD NEVER HAVE FIRED. It searched `front-door.tsx`
   for the string "pakanta". The Studio rows are built from `STUDIO_APPS` in
   `lib/studio-apps.ts` and that word has never appeared in the front door's
   own source — so adding Pakanta to the rail would have left this GREEN. It
   was decoration for its whole life, and the rule it names is real, which is
   the worst combination: a rule everybody believed was enforced. It now reads
   the rows themselves and the filesystem. */
test('every Studio product still has its public page', () => {
  /*
    🧭 The rail no longer lists the products (owner 2026-10-01, built
    2026-10-23) — /features does, and each feature's "Try it" lands on the
    product's own page. The rule this slot always held still holds: a product
    whose page is deleted is a fake door wherever it is listed.
  */
  const doorways = join(APP, '(shell)');
  const rows = STUDIO_APPS.filter((a) => (a.railGroup ?? 'studio') === 'studio');
  assert.ok(rows.length > 0, 'STUDIO_APPS lists no Studio product — this check is vacuous');
  const missing = rows
    .filter((r) => !existsSync(join(doorways, r.href.replace(/^\//, ''), 'page.tsx')))
    .map((r) => `${r.name} → ${r.href}`);
  assert.deepEqual(missing, [], `a Studio product points at a page that does not exist: ${missing.join(', ')}`);
});

// 🪦 'Music Maker (was Pakanta) is one of them' — INVERTED 2026-11-20. Owner: *"Retire Patiktok and Music Maker
// ( we do not want to serve this anymore)"*. Music Maker is no longer a Studio product; the rule that it stays OUT
// (with Patiktok) is held by lib/retired-products-stay-retired.test.ts.
test('Music Maker and Patiktok are NOT Studio products any more (retired 2026-11-20)', () => {
  const retired = STUDIO_APPS.filter((r) => r.name === 'Music Maker' || r.name === 'Patiktok' || r.href === '/pakanta' || r.href === '/patiktok');
  assert.deepEqual(retired.map((r) => r.name), [], 'a retired product is back in STUDIO_APPS');
});

/* ── 7 · THE CRON-FREE JOBS ────────────────────────────────────────────────
   Deliberately NOT re-asserted here. `app/home-carries-the-cron-free-jobs.test.ts`
   already covers it and covers it BETTER — it requires each job to sit inside
   an `after(() => …)` call rather than merely appear, and it checks the
   revalidation window too. Two guards on one rule is how you end up maintaining
   the weaker one; this comment is the pointer so nobody adds it back. */

/* ── 8 · THE JSON-LD SURVIVED THE REWRITE ─────────────────────────────────
   Invisible on screen, so its loss costs rich results with no symptom. */
test('the homepage still emits both JSON-LD nodes', () => {
  const src = code(PAGE);
  /*
    🔑 ANCHOR ON THE ACT, NOT THE NAME. The first cut of this test asserted
    `/softwareAppJsonLd/` appeared in the file — which the CONST DECLARATION
    satisfies all by itself. Mutation-proved: pointing the second <script> at
    `websiteJsonLd` (so the SoftwareApplication node stops rendering entirely,
    and the WebSite node is emitted twice) left this test GREEN. It was
    decoration.

    So count the SERIALISATIONS: each node must be stringified exactly once.
  */
  const website = src.split('JSON.stringify(websiteJsonLd)').length - 1;
  const software = src.split('JSON.stringify(softwareAppJsonLd)').length - 1;
  assert.equal(website, 1, `WebSite JSON-LD must render exactly once, saw ${website}`);
  assert.equal(
    software,
    1,
    `SoftwareApplication JSON-LD must render exactly once, saw ${software}`,
  );
  // And both must actually be inside ld+json script tags.
  const scripts = src.split('application/ld+json').length - 1;
  assert.equal(scripts, 2, `expected 2 ld+json scripts, saw ${scripts}`);
});

/* ── 9 · THE FLIP IS DONE — `/` RENDERS ONE THING ─────────────────────────
   This slot used to assert the opposite: that the flag was read, that BOTH
   branches existed, and that `<HomeReskin>` stayed mounted, because "deleting
   it before the owner has seen the replacement is the one irreversible step
   here". That condition is satisfied — the front door went live, the owner
   looked at it and said retire it completely (`DECISION_LOG.md` 2026-08-13) —
   so the flag, the branch and the cinematic page are gone.

   🔑 THE GUARD IS NOT DELETED, IT IS INVERTED. The failure it now catches is a
   half-done retirement: a stray flag read, or a conditional creeping back so
   `/` renders something other than the front door depending on an env var
   nobody sets. */
test('the homepage renders the front door unconditionally', () => {
  const src = code(PAGE);

  assert.ok(/<FrontDoor\b/.test(src), 'the front door is missing from `/`');
  assert.ok(
    !/<HomeReskin\b/.test(src),
    'the cinematic homepage is retired — it must not be mounted',
  );
  assert.ok(
    !/newFrontDoorEnabled/.test(src),
    'the rollout flag is retired with the page it switched; a flag nobody can ' +
      'flip is a gate with no handle',
  );
  assert.ok(
    !/<FrontDoor[^>]*\/>\s*\)\s*:/.test(src) && !/\?\s*<FrontDoor/.test(src),
    '`/` must not choose between pages — there is only one homepage now',
  );
});

/* ── 10 · THE CATEGORY COUNT HAS ONE DEFINITION ───────────────────────────
   The rail and the search panel show the same number beside the same folder.
   Two private copies is how they drift, and the customer sees the mismatch
   before we do. */
test('the rail and explore both read the shared folder count', () => {
  /*
    🔑 The first cut asserted the import PATH string appeared. That module also
    exports the two folder LISTS the rail cannot render without — so the
    substring survived every possible regression of the COUNT itself. Assert
    the specific SYMBOL, and that neither side recomputes it.
  */
  /*
    🔄 THE RAIL NO LONGER SHOWS A CATEGORY COUNT (2026-09-24 — its only
    category rows were "Browse by category" inside an event, removed by owner
    ruling). So the rail half of this pair is now "prints none at all", and
    the drift check below still forbids either side deriving a private copy.
  */
  assert.ok(
    !/FOLDER_SERVICE_COUNT/.test(SHELL_CODE),
    'the rail shows a category count again — it has no category rows to count',
  );
  // 2026-11-12: the marketplace pipeline moved from explore/page.tsx to _lib/marketplace-view.tsx (shared with
  // Discover), and the category list that reads the count (TAXONOMY_OPTIONS) moved, unchanged, to
  // lib/marketplace-category-options.ts — "explore" is both files, so the count check and the drift check follow it.
  const explore =
    code(readFileSync(join(SHELLED, 'explore', '_lib', 'marketplace-view.tsx'), 'utf8')) +
    '\n' +
    code(readFileSync(join(SHELLED, '..', '..', 'lib', 'marketplace-category-options.ts'), 'utf8'));
  assert.ok(
    /FOLDER_SERVICE_COUNT/.test(explore),
    'explore must use the shared FOLDER_SERVICE_COUNT',
  );

  // Neither may derive its own copy from the taxonomy — that is the drift.
  for (const [name, src] of [
    ['front door', DOOR_CODE],
    ['front door rail data', RAIL_DATA_CODE],
    ['explore', explore],
  ] as const) {
    assert.ok(
      !/FOLDER_SERVICE_COUNT[^=\n]*=[\s\S]{0,80}Object\.values\(\s*TAXONOMY_MAP/.test(src),
      `${name} recomputes the folder count instead of importing it`,
    );
    assert.ok(
      !/reduce<Record<string, number>>/.test(src),
      `${name} appears to rebuild a per-folder tally locally`,
    );
  }
});

/* ── 11 · A FAILED STORY READ IS NOT A ZERO ───────────────────────────────
   The shared shelf loader returns `[]` for BOTH "none yet" and "rejected", so
   a count taken from the array prints "0 theirs" to a visitor on a day when
   eight are published. The front door must take its count from the read's own
   success flag, never from the array length. */
test('the storyteller count comes from the read result, not the array length', () => {
  const data = code(readFileSync(join(HERE, 'data.ts'), 'utf8'));

  /*
    ⚡ 2026-10-11 — the read is REMEMBERED now, so it reaches this file through
    `rememberedFeaturedChapters`. The property is unchanged and held one step
    further back: the remembered read is built on the result-returning loader
    and THROWS when that loader reports failure, so a failed read is neither
    remembered nor counted as zero — it arrives here as `ok: false`.
  */
  const LIB = join(HERE, '..', '..', '..', 'lib');
  const wired = code(readFileSync(join(LIB, 'home-public-reads.ts'), 'utf8'));
  const reads = code(readFileSync(join(LIB, 'home-public-reads-core.ts'), 'utf8'));
  assert.ok(
    /rememberedFeaturedChapters\(/.test(data) &&
      /featuredChapters:\s*loadFeaturedChaptersResult/.test(wired) &&
      /if \(!result\.ok\) throw new ReadRefused\(/.test(reads),
    'the front door must use the result-returning loader, which reports failure',
  );
  assert.ok(
    /rememberedFeaturedChapters\(24\)\.then\(\s*\(items\) => \(\{ items, ok: true \}\),\s*\(\) => \(\{ items: \[\], ok: false \}\),?\s*\)/.test(data),
    'a refused chapters read must reach the front door as ok: false, never as an empty shelf',
  );

  /*
    ⚠ MATCH THE ASSIGNMENT, NOT THE TYPE. The first cut of this very assertion
    matched `storyCount: number | null;` — the FIELD DECLARATION — and reported
    it as the value. Object-literal entries end in a comma; type members end in
    a semicolon. Same trap as the JSON-LD guard, caught by its own message.
  */
  const assign = data.match(/storyCount:\s*([^;\n]+),/)?.[1] ?? '';
  assert.ok(assign.length > 0, 'storyCount is not assigned in the returned object');
  assert.ok(
    /\.ok\b/.test(assign) && /null/.test(assign),
    `storyCount must branch on the read's ok flag and yield null on failure, got: ${assign}`,
  );
  assert.ok(
    !/^\s*stories\.length\s*$/.test(assign) &&
      !/^\s*storiesRaw\.items\.length\s*$/.test(assign),
    'storyCount must not be a bare array length — that is the defect itself',
  );
});

/* ── 12 · A LIVE SHOP SHOWS ITSELF, NOT THE WORD "SHOP" ───────────────────
   The card used to render the literal string "SHOP" as its thumbnail, so a
   real approved business looked like an unfinished placeholder on the front
   page. It must render the resolved logo, or the shop's initials — never a
   hardcoded stand-in word. */
test('the shop card renders a logo or initials, never a placeholder word', () => {
  assert.ok(
    /s\.logoUrl \?/.test(FEED_CODE),
    'the shop card must branch on the resolved logo',
  );
  assert.ok(
    /initialsOf\(s\.name\)/.test(FEED_CODE),
    'the fallback must be the shop\'s own initials',
  );
  const shopCard = FEED_CODE.slice(
    FEED_CODE.indexOf('function ShopCard'),
    FEED_CODE.indexOf('export function FrontDoorFeed'),
  );
  assert.ok(shopCard.length > 0, 'ShopCard not found');
  /* 🪤 An earlier cut of this assertion required `>SHOP<` — a literal `<`
     immediately after the word. Inserting `>SHOP` followed by a newline
     slipped straight past it. Mutation-proved decorative; anchored to the
     word as a text node instead. */
  assert.ok(
    !/>\s*SHOP\b/.test(shopCard),
    'the literal word "SHOP" must not be the card\'s mark — a live business ' +
      'rendered as a placeholder is the defect this replaced',
  );
});

/* ── 13 · A CHAPTER'S READING TIME COMES FROM ITS BODY ────────────────────
   Deriving it from the truncated lede would read "1 min" on a piece that takes
   ten — an invented number on somebody else's wedding. It is computed at the
   loader, where the whole body exists, with the one shared rule. */
test('chapter reading time is computed from the body, never the excerpt', () => {
  const data = code(readFileSync(join(HERE, 'data.ts'), 'utf8'));
  assert.ok(
    !/excerpt[^;\n]*\/\s*2\d\d/.test(data) && !/excerpt.*split.*length\s*\/\s*\d/.test(data),
    'reading time must not be derived from the excerpt',
  );
  const story = readFileSync(join(APP, '..', 'lib', 'storytellers.ts'), 'utf8');
  assert.ok(
    /readingMinutesFromText\(row\.body\)/.test(code(story)),
    'the loader must compute reading time from the full body',
  );
  // ONE definition of the rule — a second "words / N" is how they drift.
  assert.ok(
    !/\/\s*200\b/.test(code(story)),
    'storytellers.ts must not re-derive the words-per-minute rule',
  );
});

/*
 * ── 2026-09-03 — TEST 14 IS RETIRED ───────────────────────────────────────
 * `selectShelf` (the chip rule) no longer exists — the front door dropped
 * its chip bar; New uploads/Trending/Shops are sectioned, never filtered.
 * See `front-door-composition.ts`'s own retirement note for the fuller
 * reasoning. The successor guards are below: #14b holds the ACT (the feed
 * still asks the shared composer for the lead/trailing split) and #15 is
 * rewritten for the new structure.
 */
test('New uploads is retired — Event stories replaced it', () => {
  // 🔄 2026-11-16 (owner, "Discover in six parts"): New uploads and Trending are replaced by Event stories (part 4).
  assert.doesNotMatch(FEED_CODE, /New uploads|splitShelfRows|leadArticles/, 'New uploads came back');
  assert.match(DOOR_CODE, /<EventStoriesShelf\b/, 'Event stories, which replaced it, is not drawn');
});

/* ── 15 · THE KIND LIVES ON THE CARD ──────────────────────────────────────
   New uploads still merges articles and storyteller pieces into one grid —
   that only works because each card says which kind it is. Lose the tag and
   the section becomes an undifferentiated pile in which our own writing is
   indistinguishable from a couple's story, which is the one thing the owner
   asked the card, not the section, to carry.

   ⚠ 2026-09-03 — the literal visitor-facing sentence "one shelf — the card
   says which kind it is" is retired along with the chip bar: the page is
   genuinely three sections now (Shops / New uploads / Trending), not one
   undifferentiated shelf, so that sentence would be stating a rule the page
   no longer follows. The KIND TAGS themselves are the rule that survives,
   and are checked directly — a rewrite that quietly drops "Article" or
   "Their story" from the cards is exactly what this still catches. */
test('a story card declares its kind', () => {
  // 🔄 2026-11-16: the article card left with New uploads; the story card (reused by Event stories) keeps its tag.
  assert.ok(
    /fd-kindtag[^]*?>\s*Their story\s*</.test(FEED_CODE),
    'the story card must carry the words Their story',
  );
});

/* ── 16 · "WITH VIDEO" ASKS THE LOADER, NOT THE PICTURE ───────────────────
   `thumbUrl` is YouTube-only. Deriving "has video" from it answers NO for a
   chapter that is entirely video but hosted elsewhere, so that chapter falls
   out of the one chip built to find it and loses its ▶. The tile type says so
   in its own comment, and records the same substitution being made once
   before. It was made again in data.ts. */
test('a story\'s video flag comes from the loader, never from its thumbnail', () => {
  const DATA_CODE = code(readFileSync(join(HERE, 'data.ts'), 'utf8'));
  assert.ok(
    /hasVideo:\s*s\.hasVideo\b/.test(DATA_CODE),
    'the front door must carry the loader\'s hasVideo through',
  );
  assert.ok(
    !/hasVideo:\s*Boolean\(\s*s\.thumbUrl\s*\)/.test(DATA_CODE),
    'hasVideo derived from thumbUrl drops every non-YouTube chapter',
  );
});

/* ── 17 · THE LEAD/TRAILING BOUNDARY COMES FROM THE COMPOSER ──────────────
   Same lesson as #14: the pure split is proven in
   `lib/front-door-composition.test.ts`, which proves nothing about this page
   unless the page actually uses it. A hard-coded `slice(4, …)` here silently
   drops articles the day the first chapter is featured. */
test('no hand-typed row split survives New uploads', () => {
  // 🔄 2026-11-16: the lead/trailing split had one user, New uploads, which is retired.
  assert.doesNotMatch(FEED_CODE, /trailingArticles|shownArticles\.slice/, 'a New uploads row split came back');
});

/* ── 18 · A COUPLE'S STORY SHOWS ITSELF, NOT THE WORDS "THEIR STORY" ──────
   #4400 fixed exactly this for the SHOP card (test 12) and did not sweep the
   card beside it on the same shelf, which went on printing its own name where
   the picture goes. 🔑 WHEN YOU FIX A CARD-SHAPED BUG, SWEEP EVERY CARD ON
   THAT SHELF — this is the same lesson as the soft-404 that was fixed on one
   route and left on its twin.

   ⚠ 2026-09-03 — was TWO renderings (a 16:9 card and a duplicate 9:16 "story
   row"); the 2026-09-03 rewrite dropped the second rendering entirely —
   `StoryCard` is now reused as-is everywhere a story appears (New uploads AND
   Trending), so there is exactly one grammar to check, not two kept in sync
   by hand. */
test('a story card leads with its poster or its opening line, never a placeholder word', () => {
  const storyCard = FEED_CODE.slice(
    FEED_CODE.indexOf('function StoryCard'),
    FEED_CODE.indexOf('function ShopCard'),
  );
  assert.ok(storyCard.length > 0, 'StoryCard not found');

  // THE DEFECT: the literal words, anchored as a text node — not `>WORD<`,
  // which test 12 records as having been slipped by a trailing newline.
  assert.ok(
    !/>\s*THEIR STORY\b/.test(storyCard),
    'the literal words "THEIR STORY" must not be the card\'s mark — a real ' +
      "couple's piece rendered as a placeholder is the defect this replaced",
  );

  assert.ok(
    /s\.thumbUrl \?/.test(storyCard),
    "the story card must branch on the chapter's poster",
  );
  /*
    ⚠ THE ANCHOR FOLLOWS THE INDIRECTION — IT IS NOT LOOSENED.
    This used to require the literal `s.excerpt ??` inline. The excerpt-then-
    terminal-fallback rule now lives in ONE place (`cardBlurb`), because the
    old inline template appended the word "story" to `kindLabel` and an
    EDITORIAL's label is already a noun — "Real story" rendered "A real story
    story". The card may satisfy this either by branching inline (the
    original grammar) or by calling the one helper, and the helper is then
    held to the SAME rule below. Accepting the call without checking the
    callee is what would have made this vacuous.
  */
  assert.ok(
    /s\.excerpt \?\?/.test(storyCard) || /cardBlurb\(s\)/.test(storyCard),
    'the story card must fall back to the opening line, with a terminal ' +
      'fallback under it — a chapter can legitimately have neither poster ' +
      'nor excerpt',
  );

  /*
    THE CALLEE, HELD TO THE RULE THE CALL SITES DELEGATED.
    A card that calls `cardBlurb` is only honest if `cardBlurb` itself prefers
    the real excerpt and still returns something when there is none. Without
    this, emptying the helper's body would turn every card back into a blank —
    and the loop above would stay green, because the CALL is still there.
  */
  const blurb = FEED_CODE.slice(
    FEED_CODE.indexOf('function cardBlurb'),
    FEED_CODE.indexOf('function initialsOf'),
  );
  assert.ok(blurb.length > 0, 'cardBlurb not found');
  assert.ok(
    /s\.excerpt/.test(blurb),
    'cardBlurb must prefer the story’s own opening line before any fallback',
  );
  assert.ok(
    /kindLabel/.test(blurb),
    'cardBlurb must still have a terminal fallback built from the kind',
  );
  /*
    🪤 THE EXACT BUG THIS FILE CAUGHT BEFORE IT SHIPPED, pinned so it cannot
    return: an editorial must NOT go through the chapter's `… story` template.
    "Real story" + " story" = "A real story story", on the front page.
  */
  assert.ok(
    /kind === 'editorial'/.test(blurb),
    'cardBlurb must branch on kind — an editorial’s label is already a noun ' +
      'and must not have the word "story" appended to it',
  );

  // THE OTHER END OF THE CHAIN. The loader has always had both fields; the
  // front door simply never carried them, which is the whole reason the card
  // printed a word instead of a picture. A card that branches on data nothing
  // supplies renders the fallback forever and looks exactly like a design
  // choice.
  const DATA_CODE = code(readFileSync(join(HERE, 'data.ts'), 'utf8'));
  for (const field of ['thumbUrl', 'excerpt']) {
    assert.ok(
      new RegExp(`${field}:\\s*s\\.${field}`).test(DATA_CODE),
      `the front door must carry ${field} through from the loader — the card ` +
        'branches on it',
    );
  }
});

/* ── 19 · THE POSTER IS A PLAIN <img>, BECAUSE next/image WOULD 400 ───────
   `youtubeThumbFromEmbedUrl` returns `https://i.ytimg.com/...`, and that host
   is NOT in `remoteImagePatterns` — so `/_next/image?url=…` answers 400 and
   the poster silently never appears. That is precisely how the R2 remotePattern
   shipped broken app-wide: a well-formed URL is not a picture arriving.

   This guard exists because `next/image` is the obvious, house-style choice
   here and it is the WRONG one until the host is allowed. It fails in both
   directions: reach for next/image without adding the host, or add the host
   and forget one of the two lists. */
test('the story poster is not routed through the image optimizer', () => {
  // 2026-09-03: was checked in TWO renderings (a 16:9 card and a duplicate
  // "story row"); the rewrite dropped the second rendering — `StoryCard` is
  // now the only place a chapter's poster is drawn, reused as-is in both New
  // uploads and Trending. One grammar, checked once.
  const storyCard = FEED_CODE.slice(
    FEED_CODE.indexOf('function StoryCard'),
    FEED_CODE.indexOf('function ShopCard'),
  );
  assert.ok(storyCard.length > 0, 'StoryCard not found');

  const config = readFileSync(join(APP, '..', 'next.config.ts'), 'utf8');
  const optimizerAllows = /hostname:\s*'i\.ytimg\.com'/.test(config);

  // `<Image` (capital I) is the next/image component; `<img` is the plain tag.
  const usesOptimizer = /<Image[\s>][\s\S]*?s\.thumbUrl/.test(storyCard);
  assert.ok(
    !usesOptimizer || optimizerAllows,
    'the poster is rendered with next/image, but i.ytimg.com is not in ' +
      'remoteImagePatterns — the optimizer answers 400 and the picture ' +
      'never appears, with nothing thrown and nothing logged',
  );
  assert.ok(
    /<img\s[\s\S]*?src=\{s\.thumbUrl\}/.test(storyCard) || usesOptimizer,
    'the poster must actually be rendered from s.thumbUrl',
  );
});

/* ── THE STORIES HUB DOOR — RETIRED 2026-11-16 ───────────────────────────
   This guard kept a permanent link from the front page into `/realstories`. The hub is retired with the blog +
   Real Stories (PR #7847, DECISION_LOG "THE BLOG AND REAL STORIES ARE RETIRED") and its address forwards to
   Discover — this page — so the door has no subject. `lib/no-page-links-a-retired-page.test.ts` now holds the
   inverse: nothing links the retired address. What survives is the door to EVERY story, which is Event
   stories' own "See all" on Discover. */
test('Event stories keeps a permanent door to every story', () => {
  /* 🔄 2026-11-16: the /realstories hub is retired (PR #7847) and forwards to Discover, so the door to every
     published story is Event stories' "See all", which opens on Discover itself with Event type ▾ and Sort ▾. */
  const SIX = code(readFileSync(join(HERE, 'discover-six-parts.tsx'), 'utf8'));
  assert.match(SIX, /SeeAll href=\{STORIES_SEE_ALL_HREF\}/, 'Event stories has no "See all" door');
  assert.doesNotMatch(FEED_CODE, /href="\/realstories"/, 'the feed still sends people to the retiring hub');
});

test('the retired Stories rail row has not quietly returned', () => {
  const rows = SHELL_CODE.match(/<Link href="\/realstories"/g) ?? [];
  assert.equal(
    rows.length,
    0,
    'The rail renders a Stories destination again. Stories is a CHIP over the ' +
      'feed; a row here is a second door to one shelf. If it is genuinely ' +
      'coming back, declare it to the resolver in `rail-active.ts` in the same ' +
      'commit — a row that is rendered but not declared can never light.',
  );
});

/* ── ONE SEARCH MAKES ONE PROMISE, SIGNED IN OR OUT ──────────────────────
   The signed-out box and the signed-in palette open the SAME destination, and
   that destination must answer all three promised nouns. The palette's row
   once said "Find suppliers for X", so a signed-in person had no reason to
   press it for a guide and concluded the search could not reach our writing at
   all. The owner concluded exactly that on 2026-08-20 and proposed deleting
   two chips because of it.

   ⚠ THE DESTINATION MOVED LATER THAT SAME DAY, from `/explore?q=` to `/?q=`,
   and this test moved with it rather than being relaxed. /explore leads with
   its VENDOR verdict: measured live, `?q=doves` printed "No vendors match
   exactly. Try widening your search" ABOVE the doves guide it had found. The
   front door now answers in its own body — stories and guides in full, the
   shops it already publishes, and a permanent row handing the same words to
   the marketplace. `search-answers-here.test.ts` is what holds THAT page to
   the three nouns; this test holds the ROW to the same page as the box.

   🔑 DERIVED FROM THE NOUN LIST, NOT TYPED BESIDE IT. `public-search-nouns.ts`
   exists because a guard comparing two hand-typed strings is not a guard —
   this repo has paid for that twice. Drop a noun there and this fails until
   the row's words drop with it. */
test('the signed-in search row promises what the signed-out box does', async () => {
  const { PUBLIC_SEARCH_NOUNS } = await import('@/lib/public-search-nouns');
  const { marketplaceEscapeItem } = await import('./command-escape');

  const row = marketplaceEscapeItem('doves');
  assert.ok(row, 'the escape row vanished — the palette can no longer reach anything public');

  const words = `${row.label} ${row.sublabel}`.toLowerCase();
  for (const noun of PUBLIC_SEARCH_NOUNS) {
    assert.ok(
      words.includes(noun),
      `The search row does not mention "${noun}", which the signed-out box ` +
        'promises. One box that makes two different promises depending on ' +
        'whether you are logged in is what sent the owner to delete two chips.',
    );
  }

  /*
    🔄 2026-10-22 — the row opens the SHELL's results page, not `/` (owner:
    *"brought me here away from our shell"*). Same results view, same three
    nouns (`FrontDoorResults`), inside the account shell; `lib/shell-search.test.ts`
    proves that page is a page of the shell and renders that view.
  */
  assert.match(
    row.href,
    /^\/dashboard\/search\?q=/,
    'the row stopped opening the shell\'s results page — the page that answers all ' +
      'three nouns inside the shell. Sending it to /explore again puts a vendor ' +
      'verdict above the thing the person was actually looking for, outside the app.',
  );
});

test('an empty query still yields no row — the palette is not an advert', () => {
  // Untouched by the relabel, and worth keeping pinned: a palette nobody has
  // typed into must be a list of your own things.
  return import('./command-escape').then(({ marketplaceEscapeItem }) => {
    assert.equal(marketplaceEscapeItem('   '), null);
  });
});

/*
 * ── 2026-09-03 — THE CHIP-EMPTY-STATE TEST IS RETIRED ────────────────────
 * There are no chips left to be empty. Its replacement, below, holds the
 * SAME underlying rule ("an empty shelf reads as BROKEN, not young — say
 * what it is FOR") against the one section that is honestly empty in
 * production today: Trending.
 */

/* ── TRENDING EXPLAINS ITSELF; IT DOES NOT DEAD-END ───────────────────────
   Prod holds zero chapters with a real view count today, so the empty state
   is not an edge case — it is what every visitor currently meets. The
   generic "nothing here yet" would read as a filter that broke; this section
   exists specifically to say why it is empty (earned, never sold) and how it
   fills, or it repeats the exact defect the old "Stories" chip's empty state
   was corrected for. */
test('Trending is retired — Event stories replaced it', () => {
  // 🔄 2026-11-16 (owner, "Discover in six parts").
  assert.doesNotMatch(FEED_CODE, /label="Trending"|selectTrendingChapters/, 'Trending came back');
});

test('Trending never admits an editorial, even structurally', () => {
  // A couple's own wedding write-up must never carry a public view counter —
  // checked at the SOURCE (data.ts always sets viewCount: null for an
  // editorial), not just trusted from the composer's own filter.
  const DATA_CODE = code(readFileSync(join(HERE, 'data.ts'), 'utf8'));
  assert.ok(
    /viewCount:\s*s\.viewCount/.test(DATA_CODE),
    "the front door must carry the loader's real view count through for chapters",
  );
  const EDITORIALS_CODE = code(
    readFileSync(join(APP, '..', 'lib', 'front-door-editorials.ts'), 'utf8'),
  );
  assert.ok(
    /viewCount:\s*null/.test(EDITORIALS_CODE),
    'an editorial must never carry a real view count — Trending would ' +
      'otherwise be able to rank a couple\'s own wedding write-up',
  );
});

/* ── SHOPS SIT NEAR THE TOP, NOT THE TAIL ──────────────────────────────────
   Researched this session: at this stage, a stranger seeing real supply
   (liquidity) matters more than being shown content first — moved from the
   page's tail to directly under the anchor. This just checks the ORDER
   didn't quietly drift back: Shops before New uploads, New uploads before
   Trending. */
test('the parts render in the owner’s order: events, People, Suppliers, Service cards, Event stories, Articles, Inspiration', () => {
  // 🔄 2026-11-16 (owner, "Discover in six parts"). Before the suppliers: the events, then People to follow; after them,
  // parts 3–6 in order. Read off the page that assembles them and the feed that places the slots.
  const before = FEED_CODE.indexOf('{beforeShops}');
  const suppliers = FEED_CODE.indexOf('<span>Suppliers</span>');
  const after = FEED_CODE.indexOf('{afterShops}');
  assert.ok(before > -1 && suppliers > before && after > suppliers, 'the slots are out of order around Suppliers');
  const order = ['<DiscoverEventShelves', '<PeopleToFollowShelf', '<ServiceCardsShelf', '<EventStoriesShelf', '<ArticlesShelf', '<InspirationShelf'];
  const at = order.map((tag) => DOOR_CODE.indexOf(tag));
  assert.ok(at.every((i) => i > -1), `a part is missing: ${order.filter((_, i) => at[i] === -1).join(', ')}`);
  for (let i = 1; i < at.length; i += 1) assert.ok(at[i - 1]! < at[i]!, `${order[i - 1]} must come before ${order[i]}`);
});
