/**
 * spotlight-anchors-exist.test.ts — 🔦 EVERY SPOTLIGHT STEP POINTS AT SOMETHING THAT IS THERE.
 *
 * A spotlight step names the real button by its `data-tour` token (`lib/tours.ts` → `spotlight`).
 * A token nobody draws is a step the tour silently skips (the engine waits, then jumps ahead) — so a
 * rename that drops an anchor would shorten the tour with no error anywhere. This fails instead.
 *
 * It also holds the two promises the engine makes about weight:
 *  · the engine (`spotlight-tour.tsx`) is reached ONLY through `React.lazy` in `spotlight-mount.tsx`,
 *    so a page whose tour is done never downloads it and the Maker's first load never carries it;
 *  · the spotlight never draws the old centred card (owner 2026-10-03: the carousels stay off).
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { TOURS, TOUR_KEYS } from './tours';
import { stripComments } from './strip-comments';

const WEB = process.cwd();
const ROOTS = ['app', 'components', 'lib'];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

const FILES = ROOTS.flatMap((r) => walk(join(WEB, r)));
const SOURCES = FILES.map((f) => ({ f: relative(WEB, f), src: readFileSync(f, 'utf8') }));

/** Does this source draw the token — as `data-tour="…"` / `tour="…"`, chosen inside a data-tour expression
 *  (`data-tour={key === 'share' ? 'guests-setup' : undefined}`), or handed to the ONE thumb row as a seat's
 *  `tour: '…'` (2026-10-22 — `components/thumb-row.tsx` stamps it as `data-tour`, pinned below)? */
function drawnIn(token: string, src: string): boolean {
  const t = token.replace(/[-]/g, '\\-');
  const lit = new RegExp(`(?:data-tour|\\btour)=["'{\`]+${t}["'}\`]`);
  const chosen = new RegExp(`data-tour=\\{[^}]*['"]${t}['"]`);
  // `addTour:` — the 🔍 → ＋ icon of a field that adds (19 Nov 2026, `components/search-add.tsx`), pinned below.
  // `titleTour:` — a picked screen's tour stop on its title (19 Nov 2026, `app/_components/picked/picked-shell.tsx`
  // stamps `data-tour={chatHome.titleTour}`, pinned in the-client-page-is-one-chat.test.ts).
  const seat = new RegExp(`\\b(?:tour|addTour|titleTour): ['"]${t}['"]`);
  return lit.test(src) || chosen.test(src) || seat.test(src);
}

/** Every file that draws the token. */
function drawn(token: string): string[] {
  return SOURCES.filter(({ src }) => drawnIn(token, src)).map(({ f }) => f);
}

const steps = TOUR_KEYS.flatMap((k) => (TOURS[k].spotlight?.steps ?? []).map((s) => ({ k, s })));

test('there are spotlight tours to check (the scan is not looking at nothing)', () => {
  assert.ok(steps.length >= 15, `only ${steps.length} spotlight steps — did the scripts move out of lib/tours.ts?`);
  // (The four supplier page tours that stood here — Shop · Dates · Money · Hub — were retired with the other three
  // supplier page tours on 16 Nov 2026, W1-B14: the supplier's journey is the one tour.)
  for (const k of ['host_spotlight_v1', 'host_day_spotlight_v1', 'supplier_spotlight_v1', 'vendor_setup_tour_v1'] as const) {
    assert.ok(TOURS[k].spotlight, `${k} has no spotlight script`);
  }
});

test('every spotlight anchor is drawn by a real element', () => {
  const missing: string[] = [];
  for (const { k, s } of steps) {
    // Checked below: the bar derives tab-* from each tab's address.
    if (s.anchor.startsWith('tab-')) continue;
    if (drawn(s.anchor).length === 0) missing.push(`${k} → ${s.anchor}`);
  }
  assert.deepEqual(missing, [], 'a spotlight step names a data-tour token no element carries');
});

test('the ONE thumb row stamps a seat’s tour token on a real element', () => {
  const row = SOURCES.find(({ f }) => f === join('components', 'thumb-row.tsx'));
  assert.ok(row, 'components/thumb-row.tsx moved');
  assert.match(row.src, /data-thumb-seat="field"[^>]*? data-tour=\{field\.tour\}/, 'the field seat no longer draws its tour token');
  assert.match(row.src, /<SearchAddIcon [\s\S]{0,240}?tour=\{field\.addTour\} \/>/, 'the 🔍 → ＋ icon is not handed its tour token');
  const icon = SOURCES.find(({ f }) => f === join('components', 'search-add.tsx'));
  assert.ok(icon, 'components/search-add.tsx moved');
  assert.match(icon.src, /data-search-add-icon=""[\s\S]{0,80}data-tour=\{tour\}/, 'the 🔍 → ＋ icon no longer draws its tour token');
  assert.match(row.src, /tour: r\.tour,/, 'a round no longer draws its tour token');
});

test('each `tour` prop a home hands on is stamped as a real data-tour (2026-10-25)', () => {
  const hops: Array<[string, RegExp]> = [
    [join('components', 'thumb-row.tsx'), /data-thumb-seat="menu" data-tour=\{r\.tour\}/], // the ≡ menu seat (Guests' Sort)
    [join('app', 'dashboard', '(account)', '_components', 'account-thumb-row.tsx'), /data-thumb-tool="" data-tour=\{tour\}/],
    [join('app', 'dashboard', '(account)', '_components', 'account-thumb-row.tsx'), /data-thumb-field=\{words\} data-tour=\{tour\}/],
    [join('app', '_components', 'search-box.tsx'), /data-tour=\{tour\}/],
    // 🧭 The Love Story sheet's trigger (the run's "Add a moment" stop) and Home's one list's rows (the setup rows).
    [join('app', 'dashboard', '[eventId]', 'website', 'our-story', '_components', 'moment-sheet.tsx'), /data-tour=\{tour\}/],
    [join('app', 'dashboard', '[eventId]', '_components', 'event-today-list.tsx'), /data-tour=\{row\.tour\}/],
    [join('app', '_components', 'unread-messages-badge.tsx'), /data-tour=\{tour\}/],
    [join('app', 'vendor-dashboard', '_components', 'open-fold-button.tsx'), /tour=\{tour\}/],
    [join('components', 'action-button.tsx'), /data-tour=\{(?:props|p)\.tour\}/],
    // 📌 the shared pinned row's doors (People's counts, 2026-10-28) — handed on by People's row.
    [join('app', '_components', 'pinned-row', 'pinned-row.tsx'), /data-tour=\{doorsTour\}/],
    // 🔁 2 Dec 2026 (MY HOME SIMPLER): People's count sits in the page top now — stamped on the count itself.
    [join('app', 'dashboard', '(account)', 'people', '_components', 'people-pinned-row.tsx'), /data-people-pin=\{face\} data-tour=\{tour\}/],
  ];
  for (const [f, re] of hops) {
    const src = SOURCES.find((x) => x.f === f)?.src;
    assert.ok(src, `${f} moved`);
    assert.match(stripComments(src), re, `${f} no longer stamps the tour token it is handed`);
  }
});

// (The Home doors — Guests · Suppliers · Event Hub — are gone, owner 2026-10-23: "remove Home's three pills". Their
//  home-<key> tokens went with them, so a step naming one is now an ordinary missing anchor, caught above; the
//  Event Hub step rides the bar's tab-launch.)

test('bar tabs carry tab-<last path segment>, and every tab step names a real tab', () => {
  const nav = SOURCES.find(({ f }) => f.endsWith('_components/nav/bottom-nav.tsx'));
  assert.ok(nav, 'bottom-nav.tsx moved');
  assert.match(nav.src, /data-tour=\{tabTourToken\(item\.href\)\}/, 'the bar no longer stamps its tabs');
  const tabs = steps.filter(({ s }) => s.anchor.startsWith('tab-')).map(({ s }) => s.anchor.slice(4));
  assert.ok(tabs.length >= 4, 'expected the guests / vendors / shop / customers tab steps');
  // + the account bar (Home · People · Memories · Discover since 2 Dec 2026 — `customer_account_bar_v2`).
  const menus = SOURCES.filter(({ f }) => /customer-menu\.ts$|vendor-bottom-nav\.tsx$|vendor-nav-destinations\.ts$|account-bottom-nav\.tsx$|account-bar-items\.ts$/.test(f)).map(({ src }) => src).join('\n');
  for (const seg of tabs) {
    // A tab's token ignores its query (`/dashboard?hub=1` → tab-dashboard), as `tabTourToken` does.
    // My Home's People and Memories tabs share `/dashboard` and are named by `?seg=` (2 Dec 2026) — their address is the
    // `PEOPLE_HOME` / `MEMORIES_HOME` door, which `tabTourToken` reads as tab-people / tab-memories.
    const href =
      seg === 'vendor-dashboard'
        ? /['"`]\/vendor-dashboard['"`]/
        : new RegExp(`/${seg}(?:\\?[^'"\`]*)?['"\`]|\\b${seg.toUpperCase()}_HOME\\b`);
    assert.match(menus, href, `no bar tab has an address ending in /${seg} — the tab-${seg} step would never light`);
  }
});

test('the engine is reached only through React.lazy in the mount', () => {
  const importers = SOURCES.filter(({ src }) => /from\s+['"](?:\.\/|@\/app\/_components\/)spotlight-tour['"]/.test(src));
  assert.deepEqual(importers.map(({ f }) => f), [], 'a file imports the spotlight engine statically — it rides in that page’s first load');
  const mount = SOURCES.find(({ f }) => f.endsWith('_components/spotlight-mount.tsx'));
  assert.ok(mount, 'spotlight-mount.tsx moved');
  assert.match(mount.src, /lazy\(\(\) => import\('\.\/spotlight-tour'\)/, 'the mount no longer lazy-loads the engine');
});

test('the spotlight never draws the old centred card', () => {
  for (const name of ['spotlight-tour.tsx', 'spotlight-mount.tsx', 'spotlight.tsx']) {
    const f = SOURCES.find(({ f }) => f.endsWith(`_components/${name}`));
    assert.ok(f, `${name} moved`);
    assert.doesNotMatch(f.src, /from\s+['"][^'"]*(?:guided-tour|mini-tour)[^'"]*['"]/, `${name} imports the switched-off carousel`);
  }
});

/**
 * 🏠 EACH STOP IS DRAWN BY THE COMPONENT THAT RENDERS ITS PART (owner 2026-10-25, "the spotlight tour is missing so
 * many parts for each page"). "Some file somewhere writes the token" (above) passes when the token survives only in a
 * dead copy, a lab, or a comment. So every anchor names its HOME — the component that draws that part on the real
 * page — and the home's comment-stripped source must draw it. A new stop without a home fails here, so nobody can add
 * a step that points at nothing; a home left behind after a stop is cut fails too.
 */
const ANCHOR_HOME: Record<string, string | string[]> = {
  // (16 Nov 2026, W1-B14) the seven supplier page tours were retired; their stops left this map with them.
  // 🧭 The guided first login (DECISION_LOG 2026-12-07): the setup rows and the pinned Love Story row are Home's ONE
  // list's rows — `firstRunHomeRows` hands each its `tour`, `EventTodayRowItem` stamps it (pinned below). The run's
  // Love Story stops: the dock's "Add a moment" and the sheet's two voices. (The old `create-event` stop left the
  // first run: the run makes the event before Home.)
  'home-setup': 'lib/first-run-home.ts',
  'home-love-story': 'lib/first-run-home.ts',
  'story-add': 'app/dashboard/[eventId]/website/our-story/_components/love-story-book.tsx',
  'story-words': 'app/dashboard/[eventId]/website/our-story/_components/moment-sheet.tsx',
  'guests-add': 'app/dashboard/[eventId]/guests/_components/guests-screen.tsx',
  'guests-setup': 'app/dashboard/[eventId]/guests/_components/guests-screen.tsx',
  // Owner 3 Dec: retire the old bench — the search field is Find's own box now.
  'suppliers-find': 'app/dashboard/[eventId]/vendors/_components/find-grid.tsx',
  'day-live': 'app/dashboard/[eventId]/page.tsx',
  'day-planning': 'app/dashboard/[eventId]/page.tsx',
  'post-story': 'app/dashboard/[eventId]/_components/after/finished-event-summary.tsx',
  'post-photos': 'app/dashboard/[eventId]/_components/after/finished-event-summary.tsx',
  // 🔦 The supplier's first-login tour (owner 12 Nov 2026): logo · cover photo · service cards · ⚙ › Your page · the page
  // editor · an event · its Chat and Quotation tabs. (`today-next`, `shop-details`, `shop-add-service` and `today-money`
  // were the old journey's stops.)
  'shop-logo': 'app/vendor-dashboard/shop/_components/shop-cover.tsx',
  'shop-cover-photo': 'app/vendor-dashboard/shop/_components/shop-cover.tsx',
  'shop-gear': 'app/vendor-dashboard/shop/_components/shop-cover.tsx',
  'shop-your-page': 'app/vendor-dashboard/settings/settings-view.tsx',
  'shop-page-list': 'app/vendor-dashboard/website/_components/page-parts.tsx',
  'customers-list': 'app/vendor-dashboard/customers/_components/customers-roster.tsx',
  'customers-event': 'app/vendor-dashboard/customers/_components/customers-roster.tsx',
  'client-chat': 'app/vendor-dashboard/clients/[eventId]/_components/picked-client-shell.tsx',
  'client-quote': 'app/vendor-dashboard/clients/[eventId]/_components/client-chat-strip.tsx',
  'maker-hint': 'app/dashboard/[eventId]/launch/_components/maker-shell.tsx',
  'maker-tools': 'app/dashboard/[eventId]/launch/_components/maker-lower-third.tsx',
  'maker-apply': 'app/dashboard/[eventId]/website/_components/hub-draft-bar.tsx',
  'budget-summary': 'app/dashboard/[eventId]/budget/_components/budget-summary.tsx',
  'budget-list': 'app/dashboard/[eventId]/budget/_components/budget-screen.tsx',
  'budget-thumb': 'app/dashboard/[eventId]/budget/_components/budget-screen.tsx',
  'seat-plan-auto': 'app/dashboard/[eventId]/seating/_components/seat-plan-phone.tsx',
  'seat-plan-unseated': 'app/dashboard/[eventId]/seating/_components/seat-plan-phone.tsx',
  'seat-plan-view': 'app/dashboard/[eventId]/seating/_components/seat-plan-phone.tsx',
  'mood-board-palette': ['app/dashboard/[eventId]/studio/mood-board/_components/mood-board-editor.tsx', 'app/dashboard/[eventId]/studio/mood-board/_components/mood-board-studio.tsx'],
  'mood-board-reception': ['app/dashboard/[eventId]/studio/mood-board/_components/mood-board-editor.tsx', 'app/dashboard/[eventId]/studio/mood-board/_components/mood-board-studio.tsx'],
  'mood-board-share': 'app/dashboard/[eventId]/studio/mood-board/_components/mood-board-editor.tsx',
  /* 🧊 3 Dec 2026 ("TODAY, PLANNED SIMPLY"): the band's five-fact panel. */
  'home-glance': 'app/dashboard/[eventId]/_components/home-cover-band.tsx',
  /* ☀ "Needs you today" — the one list took over the Now strip and the tiles (1 Dec 2026); the host journey's Home stop. */
  'home-today': 'app/dashboard/[eventId]/_components/home-todo-list.tsx',
  'home-services': 'app/dashboard/[eventId]/_components/home-first-screen.tsx',
  'home-switch-on': 'app/dashboard/[eventId]/_components/home-first-screen.tsx',
  'memories-albums': 'app/_components/memories/event-memories-gallery.tsx',
  'memories-settings': 'app/_components/memories/event-memories-gallery.tsx',
  'memories-papic': 'app/_components/memories/event-memories-gallery.tsx',
  'memories-grid': 'app/_components/memories/event-memories-gallery.tsx',
  'memories-search': 'app/_components/memories/event-memories-gallery.tsx',
  'memories-add': 'app/_components/memories/event-memories-gallery.tsx',
  'people-counts': 'app/dashboard/(account)/people/_components/people-roster-view.tsx',
  'people-loved-ones': 'app/dashboard/(account)/people/_components/people-roster-view.tsx',
  'people-view': 'app/dashboard/(account)/people/_components/people-roster-view.tsx',
  'people-find': 'app/dashboard/(account)/people/_components/find-or-invite.tsx',
  // 🏠 Simpler My Home (2 Dec 2026): the board is gone; the Yours list's head is the stop, and Worth planning's own
  // stop (`events-worth`) retired with its shelf — it lives in the Show & sort sheet now.
  'events-planning': 'app/dashboard/(launcher)/_components/yours-list.tsx',
  // ↪ 'home-segments' left 2 Dec 2026 (MY HOME SIMPLER): the account-bar tour walks the four tabs, not the retired "Events ▾".
  'account-avatar': 'app/_components/account-switcher/account-switcher.tsx',
  'guests-views': 'app/dashboard/[eventId]/guests/_components/guests-screen.tsx',
  'guests-counts': 'app/dashboard/[eventId]/guests/_components/guests-screen.tsx',
  'guests-row': 'app/dashboard/[eventId]/guests/_components/guest-row-line.tsx',
  'guests-sort': 'app/dashboard/[eventId]/guests/_components/guests-screen.tsx',
  'suppliers-segments': 'app/dashboard/[eventId]/vendors/_components/services-takeover.tsx',
  // Owner 3 Dec: retire the old bench. Find is the grid: its category menu is the "one row per kind" stop, and its
  // last row (＋ Add yourself) is where you add your own — the thumb row is no longer mounted.
  'suppliers-category': 'app/dashboard/[eventId]/vendors/_components/find-categories.tsx',
  'suppliers-inspiration': 'app/dashboard/[eventId]/vendors/_components/find-inspiration.tsx',
  'suppliers-add-own': 'app/dashboard/[eventId]/vendors/_components/find-grid.tsx',
  'library-event': 'app/dashboard/(account)/library/_components/memories-chapters.tsx',
  'library-show': 'app/dashboard/(account)/library/_components/memories-thumb.tsx',
  'library-search': 'app/dashboard/(account)/library/_components/memories-thumb.tsx',
  'supplier-messages': 'app/vendor-dashboard/layout.tsx',
  // Five tabs (owner 1 Dec 2026): Today is one list — its one frame is the stop (Coming up, the Shop row and the
  // setup folds left Today; the setup steps are rows on this list).
  'today-needs': 'app/vendor-dashboard/_components/supplier-today-first-screen.tsx',
  'camera-credits': 'app/papic/guest/_components/papic-guest-capture.tsx',
  'camera-challenge': 'app/papic/guest/_components/papic-guest-capture.tsx',
  'camera-mode': 'app/papic/guest/_components/papic-guest-capture.tsx',
  'camera-shots': 'app/papic/guest/_components/papic-guest-capture.tsx',
  'camera-shutter': 'app/papic/guest/_components/papic-guest-capture.tsx',
  'me-camera': 'app/papic/me/[token]/page.tsx',
  'me-photos': 'app/papic/me/[token]/page.tsx',
  'me-download': 'app/papic/me/[token]/page.tsx',
  'me-story': 'app/papic/me/[token]/_components/guest-story-maker.tsx',
  // /pricing's first-visit tour (2026-10-25, prototype pricing_ours_only revision 5).
  'pricing-why': 'app/(shell)/pricing/page.tsx',
  'pricing-prices': 'app/(shell)/pricing/page.tsx',
};

test('every spotlight stop names its home component, and that component draws it', () => {
  const anchors = new Set(steps.map(({ s }) => s.anchor).filter((a) => !a.startsWith('tab-')));
  const homeless = [...anchors].filter((a) => !(a in ANCHOR_HOME));
  assert.deepEqual(homeless, [], 'a spotlight stop has no home component in ANCHOR_HOME — say which component draws it');
  const orphaned = Object.keys(ANCHOR_HOME).filter((a) => !anchors.has(a));
  assert.deepEqual(orphaned, [], 'ANCHOR_HOME lists a stop no tour makes any more — take it out');
  const notDrawn: string[] = [];
  for (const [anchor, home] of Object.entries(ANCHOR_HOME)) {
    for (const f of Array.isArray(home) ? home : [home]) {
      const src = SOURCES.find((x) => x.f === f)?.src;
      if (src === undefined) {
        notDrawn.push(`${anchor} → ${f} (file moved or gone)`);
        continue;
      }
      if (!drawnIn(anchor, stripComments(src))) notDrawn.push(`${anchor} → ${f}`);
    }
  }
  assert.deepEqual(notDrawn, [], 'a spotlight stop’s home component no longer draws its data-tour token — the step would point at nothing');
});

/**
 * 🧭 EACH STOP'S HOME IS ON A REAL PAGE (4 Dec 2026, live fault: Today's tour still rang the retired Now strip, tiles and
 * Prints line). "The home component draws the token" (above) passes while that component survives only in a lab or a
 * test harness, or while the part that draws it is a dead export nothing renders. So, from every route entry under
 * `app/` (`page` · `layout` · `template` · `loading` · `error` · `not-found` · `default`, never `app/dev/**` or a
 * `*.lab.tsx`), the static and lazy imports are walked: each home must be reached, and the component in it that draws
 * the token must be rendered by a reached file (or by its own file). A step whose target is gone fails here.
 */
const ROUTE_ENTRY = /^(?:page|layout|template|loading|error|not-found|default)\.tsx?$/;
const isLab = (f: string) => f.startsWith(join('app', 'dev') + '/') || /\.lab\.tsx?$/.test(f) || /\.harness\.tsx?$/.test(f);
const BY_FILE = new Map(SOURCES.map((x) => [x.f, x.src]));
const STRIPPED = new Map<string, string>();
const stripped = (f: string): string => {
  let s = STRIPPED.get(f);
  if (s === undefined) STRIPPED.set(f, (s = stripComments(BY_FILE.get(f) ?? '')));
  return s;
};

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = spec.slice(2);
  else if (spec.startsWith('.')) base = join(from, '..', spec);
  else return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) if (BY_FILE.has(c)) return c;
  return null;
}

const IMPORTS = new Map<string, string[]>();
function importsOf(f: string): string[] {
  let out = IMPORTS.get(f);
  if (out === undefined) {
    out = [...stripped(f).matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm)]
      .map((m) => resolveImport(f, m[1]!))
      .filter((x): x is string => x !== null);
    IMPORTS.set(f, out);
  }
  return out;
}

const REACHED: Set<string> = (() => {
  const seen = new Set<string>();
  const todo = SOURCES.map(({ f }) => f).filter((f) => f.startsWith('app/') && ROUTE_ENTRY.test(f.split('/').pop()!) && !isLab(f));
  while (todo.length > 0) {
    const f = todo.pop()!;
    if (seen.has(f) || isLab(f)) continue;
    seen.add(f);
    todo.push(...importsOf(f));
  }
  return seen;
})();

/** The top-level component (function or const) whose body draws the token, or null when it is the file's route entry. */
function drawerOf(src: string, token: string): string | null {
  const t = token.replace(/[-]/g, '\\-');
  const at = src.search(new RegExp(`(?:data-tour|\\btour|addTour|titleTour)(?:=|: )[^\\n]{0,80}?['"\`]${t}['"\`]`));
  if (at < 0) return null;
  const heads = [...src.slice(0, at).matchAll(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\s+(\w+)|const\s+(\w+)\s*[:=])/gm)];
  const last = heads.at(-1);
  if (!last || /^export\s+default\b/.test(last[0])) return null;
  return last[1] ?? last[2] ?? null;
}

test('every spotlight stop’s home is reached from a real page, and the part that draws it is rendered', () => {
  assert.ok(REACHED.size > 500, `the walk reached only ${REACHED.size} files — the route scan reads nothing`);
  const gone: string[] = [];
  for (const [anchor, home] of Object.entries(ANCHOR_HOME)) {
    for (const f of Array.isArray(home) ? home : [home]) {
      if (!REACHED.has(f)) {
        gone.push(`${anchor} → ${f} (no real page imports it — only a lab, a harness or nothing)`);
        continue;
      }
      const src = stripped(f);
      const name = drawerOf(src, anchor);
      if (name === null) continue;
      const use = new RegExp(`<${name}\\b|\\b${name}\\s*\\(|\\b${name}\\s*[,}]`);
      const ownUse = new RegExp(`<${name}\\b|[^\\w.]${name}\\s*\\(`);
      const definedAt = src.search(new RegExp(`(?:function|const)\\s+${name}\\b`));
      const usedHere = ownUse.test(src.slice(0, definedAt)) || ownUse.test(src.slice(definedAt + name.length + 10));
      const usedElsewhere = [...REACHED].some((g) => g !== f && importsOf(g).includes(f) && use.test(stripped(g)));
      if (!usedHere && !usedElsewhere) gone.push(`${anchor} → ${f} › ${name} (nothing on a real page renders it)`);
    }
  }
  assert.deepEqual(gone, [], 'a spotlight step points at a part no real page draws any more — drop the step, or retarget it to the part that took over its job');
});
