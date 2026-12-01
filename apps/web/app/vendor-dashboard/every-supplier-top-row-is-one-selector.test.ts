/**
 * every-supplier-top-row-is-one-selector.test.ts — 🎛 EVERY SUPPLIER TOP ROW IS ONE SELECTOR + THE ONE DOOR + ⚙.
 *
 * Owner 2026-10-30, *"i notices all the top selectors having different designs on different pages. can we make a clean
 * selector that applies to all?"* → *"all yes"* (DECISION_LOG "ONE SELECTOR FOR EVERY PAGE — COUPLE · SUPPLIER · ADMIN";
 * `carry-2026-10-30/one-selector/NOTES.md` § 5). Sequencing, owner the same night: *"the fix for selector can be built
 * with their respective dashboards"* — this is the supplier slice, riding the v13 supplier dashboard.
 *
 * Held as PROPERTIES over every file under `app/vendor-dashboard/` that draws a top row (`data-first-row` /
 * `data-pinned-row`, plus the known top-row components named below):
 *   1 · its LEFT is the one selector: the shared compact `PickMenu` worn as `Page · View ▾`, or — a page with no
 *       choices — the shared WORD (`PinWord`). Never a local trigger or look on the PickMenu;
 *   2 · NO segmented control (ISegmented / PillTrack / PillButton / PillLink / role="tablist" / the segmented classes);
 *   3 · NO hand-drawn count tile: the fold-door mark `data-pin-door` is written by ONE file in the whole app,
 *       `app/_components/pinned-row/pin-door.tsx` (`PinDoor`) — every supplier count and figure, and the People row,
 *       draw that door (Q3: "number + word, underlined when it filters");
 *   4 · on what RENDERS: Today's row is the greeting · the task count · ⚙ at the right end, no count tile (THE ONE BUILD,
 *       8 Nov — the counts row `Today · three doors` is retired, A5; Today's row is a heading, one reasoned baseline line).
 * A row the owner keeps as an exception is ONE reasoned line in `every-supplier-top-row-is-one-selector.baseline.txt` —
 * never a weakened check; a baseline line whose file no longer breaks the rule fails too (it must be deleted).
 *
 * Sabotage (2026-10-31, each run and reverted, each RED): `buttonText={CUSTOMER_SEGMENT_LABEL[seg]}` back in
 * customers-pin (1) · `<PillTrack` back in manager-tabs (2) · a hand-drawn `data-pin-door=""` tile in today-counts (3+4).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request.endsWith('.css') || request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..');
const SUPPLIER = join(WEB, 'app', 'vendor-dashboard');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(name) && !/\.test\.tsx$/.test(name)) out.push(p);
  }
  return out;
}
const rel = (p: string) => relative(WEB, p).split('\\').join('/');
const src = (p: string) => stripComments(readFileSync(p, 'utf8'));

/** Top-row components that carry no `data-first-row` mark of their own (the row is drawn around them). */
// ✂ `_components/supplier-page-menu.tsx` (the shell bar's left from 701) left with the Page ▾ menu (five tabs, 1 Dec 2026).
const KNOWN_TOP_ROWS = [
  'app/vendor-dashboard/on-the-day/_components/hub-event-menu.tsx', // Hub: the one row — the views + the events (2026-10-31)
];

const BASELINE = new Map(
  readFileSync(join(HERE, 'every-supplier-top-row-is-one-selector.baseline.txt'), 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [path, reason] = l.split(' — ');
      return [path!.trim(), (reason ?? '').trim()] as const;
    }),
);

const SEGMENTED = /<ISegmented\b|<ISeg\b|<PillTrack\b|<PillButton\b|<PillLink\b|role="tablist"|I_SEGMENTED_CLASS|PILL_TRACK_CLASS|pillSegClass\(|iSegClass\(/;
/** Each `<PickMenu …/>` element's OWN props: its text to the `/>` that closes it at brace depth 0 (an option's `=>` or a
 *  nested `head={<input … />}` never ends it), with every `{…}` value blanked — so a nested element's `className=` is
 *  never read as the PickMenu's own. */
const pickMenus = (code: string) =>
  [...code.matchAll(/<PickMenu\b/g)].map((m) => {
    let depth = 0;
    let own = '';
    for (let i = m.index!; i < code.length; i++) {
      const c = code[i]!;
      if (c === '{') depth++;
      else if (c === '}') depth--;
      if (depth === 0 && c === '/' && code[i + 1] === '>') return { full: code.slice(m.index!, i + 2), own: `${own}/>` };
      own += depth > 0 && c !== '{' ? '' : c;
    }
    return { full: code.slice(m.index!), own };
  });
const PAGE_VIEW = /buttonText=\{(?:`[A-Z][\w ]* · \$\{[^`]+`|face)\}/;
const isOneSelector = (code: string) =>
  /<PinWord\b/.test(code) || pickMenus(code).some((p) => PAGE_VIEW.test(p.full) && /\bcompact\b/.test(p.own));
const hasLocalLook = (code: string) => pickMenus(code).some((p) => /\b(?:trigger|className)=/.test(p.own));

const ALL = walk(SUPPLIER).map((p) => ({ path: rel(p), code: src(p) }));
const TOP_ROWS = ALL.filter((f) => /data-first-row=""|data-pinned-row=""/.test(f.code) || KNOWN_TOP_ROWS.includes(f.path));

/** What is wrong with a top-row file, in words — empty = it holds. */
function faults(code: string): string[] {
  const out: string[] = [];
  if (!isOneSelector(code)) out.push('its left is not the one selector (`Page · View ▾` compact PickMenu, or PinWord)');
  if (hasLocalLook(code)) out.push('its PickMenu wears a local trigger/className');
  if (SEGMENTED.test(code)) out.push('it draws a segmented control');
  if (/data-pin-door=/.test(code)) out.push('it hand-draws a count door/tile (`data-pin-door`) instead of PinDoor');
  return out;
}

test('0 · the walk finds the supplier top rows it is meant to hold', () => {
  const paths = TOP_ROWS.map((f) => f.path);
  for (const must of [
    'app/vendor-dashboard/_components/today-cover.tsx',
    'app/vendor-dashboard/customers/_components/customers-pin.tsx',
    'app/vendor-dashboard/shop/_components/shop-segments.tsx',
    ...KNOWN_TOP_ROWS,
  ]) assert.ok(paths.includes(must), `${must} is not walked — the guard would be blind to it`);
});

test('1–3 · every supplier top row: the one selector on the left, no segmented row, no hand-drawn tile', () => {
  const bad: string[] = [];
  for (const f of TOP_ROWS) {
    const why = faults(f.code);
    if (why.length && !BASELINE.has(f.path)) bad.push(`${f.path}: ${why.join('; ')}`);
  }
  assert.deepEqual(bad, [], `supplier top rows off the one selector:\n${bad.join('\n')}`);
});

test('Hub · the screen under the one row draws no segmented row (its views live in the Hub ▾ since 2026-10-31)', () => {
  const screen = ALL.find((f) => f.path === 'app/vendor-dashboard/on-the-day/_components/hub-screen.tsx');
  assert.ok(screen, 'hub-screen.tsx moved — the guard is blind to the Hub');
  assert.doesNotMatch(screen!.code, SEGMENTED, 'the Hub draws a segmented row again');
});

test('baseline · every exception is reasoned, and still an exception (a fixed row leaves the list)', () => {
  for (const [path, reason] of BASELINE) {
    assert.ok(reason.length > 20, `${path}: an exception with no reason`);
    const f = TOP_ROWS.find((x) => x.path === path);
    assert.ok(f, `${path} is in the baseline but is not a supplier top row — delete the line`);
    assert.ok(faults(f!.code).length > 0, `${path} now holds the rule — delete its baseline line`);
  }
});

test('3 · ONE door in the whole app writes the fold-door mark — PinDoor; the People row draws it too', () => {
  const app = walk(join(WEB, 'app')).map((p) => ({ path: rel(p), code: src(p) }));
  const writers = app.filter((f) => /data-pin-door=/.test(f.code)).map((f) => f.path);
  assert.deepEqual(writers, ['app/_components/pinned-row/pin-door.tsx'], `more than one file draws a count door: ${writers.join(', ')}`);
  const row = app.find((f) => f.path === 'app/_components/pinned-row/pinned-row.tsx')!.code;
  assert.match(row, /<PinDoor\b/, 'PinnedRow (People) no longer draws the shared door');
  for (const f of ['customers/_components/customers-figures.tsx', '_components/pin-figures.tsx', 'customers/_components/customers-pin.tsx']) {
    assert.match(src(join(SUPPLIER, f)), /<PinDoor\b/, `${f} does not draw its counts with PinDoor`);
  }
});

test('1 · Clients and Shop say `Page · View ▾` — the page word on the phone too', () => {
  // The tab is called Clients since THE ONE BUILD (owner 7 Nov; `the-tab-is-called-clients.test.ts`).
  assert.match(src(join(SUPPLIER, 'customers/_components/customers-pin.tsx')), /buttonText=\{`Clients · \$\{CUSTOMER_SEGMENT_LABEL\[seg\]\}`\}/);
  assert.match(src(join(SUPPLIER, 'shop/_components/shop-segments.tsx')), /buttonText=\{`Shop · \$\{SHOP_SEGMENT_LABEL\[on\]\}`\}/);
});

test('4 · Today RENDERS the greeting · the task count · ⚙ — no count tile, no second control', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { TodayCover, TodayPinnedRow } = await import('./_components/today-cover');
  const now = Date.UTC(2026, 10, 7, 1, 0); // 9:00 AM in Manila
  const cover = renderToStaticMarkup(
    React.createElement(TodayCover, { shopName: 'SetnaProd', tasks: 9, todayIso: '2026-11-07', now, gear: React.createElement('button', { 'data-menu-settings': 'today' }) }),
  );
  const text = cover.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  // RE-AIMED ON PURPOSE (owner 19 Nov, on live Today: "remove the photo of that header" · "it was suppose to look like focus"; Today v3 part 1): the mast reads "Good morning, <Shop> · <date>"
  // over the count — and never a sample photo or an Upload door.
  assert.match(text, /Today Good morning, SetnaProd · Sat 7 Nov 9 tasks today/, `the cover does not greet the shop with its day and count: ${text}`);
  assert.doesNotMatch(text, /Sample photo|Upload/, 'the mast offers a photo upload again');
  assert.equal((cover.match(/<(?:a|button)\b/g) ?? []).length, 1, 'the cover holds another control besides its ⚙');
  assert.doesNotMatch(cover, /data-pin-door|aria-pressed/, 'a count tile or filter is back on Today’s top');
  const row = renderToStaticMarkup(React.createElement(TodayPinnedRow, { shopName: 'SetnaProd', tasks: 9, todayIso: '2026-11-07', now }));
  assert.match(row.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), /Good morning, SetnaProd 9 tasks · 7 Nov/, 'the pinned row is not "Good morning, <Shop> · 9 tasks · 7 Nov"');
});
