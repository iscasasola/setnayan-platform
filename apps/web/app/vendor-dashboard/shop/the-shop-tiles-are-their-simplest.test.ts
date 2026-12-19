/**
 * 🧹 THE SHOP'S TILES, EACH IN ITS SIMPLEST FORM (owner 15 Dec 2026: *"how about the function of each page? is it in
 * its simplest optimal form?"*). A code audit of the six tiles found presses that threw the supplier out of the tile,
 * rows that did nothing, and one thing under two names. Held here:
 *
 *   1 · INSTALL STAYS IN THE TOOLKIT — a widget's or a graph's Install no longer pushes to `/shop?added=…#tools` /
 *       `#analytics` (anchors the Shop face no longer has; nothing read `added=`). The toast says it and the row turns
 *       to Installed in place (`StoreOp` with no `landTo` = stay; the action's answer carries the new render).
 *   2 · PAPIC CHALLENGE AND 3D PLAN OPEN CLIENTS — both are set on a booked event's page ("From Clients, open the
 *       event you are booked on"); their door was Plan, which has no control for either.
 *   3 · MY QRs HAS NO DEAD ROW — "Print your QR" linked to `…/promote#prints`, the address already open.
 *   4 · BADGES HAVE ONE HOME — the Toolkit front no longer draws a Badges shelf (its "See all" opened a page that only
 *       forwards to the Badges tile).
 *   5 · ONE NAME EACH — the Badges tile opens "Badges"; Business is headed "Business"; Promote's Prints and Gifts
 *       lines say what is there; Business's Booked row names its own window.
 *
 * Not here: taking the pinned "Shop · Promote ▾ · ⚙" row off Promote and hiding Badges' "Choose what shows on your
 * Shop" each remove a control the port baseline holds (`lint:port-controls`), so they wait for that baseline to be
 * redrawn on purpose.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { SPECIALIZED_TOOLS, BOOKED_EVENT_TOOL_HREF } from '@/lib/specialized-tools';
import { widgetOwnHref } from '@/lib/supplier-store';
import { SUPPLIER_PANELS } from '@/lib/supplier-panels';
import { bookedLine } from '@/lib/shop-business-rows';
import { routes } from '@/lib/routes';

const WEB = join(__dirname, '..', '..', '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const SHOP = 'app/vendor-dashboard/shop';

test('1 · Install on a widget or a graph stays in the Toolkit', () => {
  const src = code(`${SHOP}/store/_components/store-views.tsx`) + code(`${SHOP}/store/_components/store-screens.tsx`);
  assert.doesNotMatch(src, /added=/, 'an Install still leaves for the Shop with `?added=` — nothing reads it');
  assert.doesNotMatch(src, /landTo=\{`[^`]*#(tools|analytics)`\}/, 'an Install still lands on an anchor the Shop no longer has');
  for (const row of ['tools', 'graphs']) {
    const adds = [...src.matchAll(new RegExp(`<StoreOp\\s+op="layout"\\s+fields=\\{\\{ row: '${row}', intent: 'add'[\\s\\S]*?/>`, 'g'))].map((m) => m[0]);
    assert.ok(adds.length >= 1, `no Install found for ${row}`);
    for (const a of adds) assert.doesNotMatch(a, /landTo=/, `Install on ${row} goes somewhere else`);
  }
  // Staying is said: the press toasts what happened, and only a `landTo` moves the supplier.
  const op = code(`${SHOP}/store/_components/store-client.tsx`);
  assert.match(op, /if \(res\.status === 'ok'\) toast\.success\(res\.message\);/);
  assert.match(op, /if \(landTo\) router\.push\(landTo\);/);
});

test('2 · Papic challenge and 3D plan open Clients, never Plan', () => {
  assert.equal(BOOKED_EVENT_TOOL_HREF, routes.vendorDashboard.customersList());
  for (const key of ['papic_challenge', 'plan_3d'] as const) {
    const tool = SPECIALIZED_TOOLS.find((t) => t.key === key);
    assert.ok(tool, `${key} is gone`);
    assert.deepEqual(tool.door, { kind: 'page', href: BOOKED_EVENT_TOOL_HREF }, `${key} does not open Clients`);
    assert.equal(widgetOwnHref(key), '/vendor-dashboard/customers?tab=clients');
  }
  for (const t of SPECIALIZED_TOOLS) {
    if (t.door.kind === 'page') assert.notEqual(t.door.href, routes.vendorDashboard.subscription(), `${t.key} opens Plan, which has no control for it`);
  }
});

test('3 · My QRs has no "Print your QR" row', () => {
  const list = code(`${SHOP}/qrs/_components/my-qrs-list.tsx`);
  assert.doesNotMatch(list, /Print your QR|my-qr-designs|my-qrs-designs|printWithQrHref/, 'the dead row is back');
  // Each code still prints from its own page.
  assert.match(code(`${SHOP}/qrs/_components/my-qr-code.tsx`), /href=\{printWithQrHref\(d\.code\)\}/);
});

test('4 · the Toolkit front draws no Badges shelf', () => {
  const screens = code(`${SHOP}/store/_components/store-screens.tsx`);
  // Since 19 Dec 2026 the front leaves out every shelf that lives on another tile — Badges with Graphs and QR designs.
  assert.match(screens, /SHELF_HOME_TILE = \{ graphs: 'Business', qr: 'Promote', badges: 'Badges' \}/);
  assert.match(screens, /const shelves = visibleShelves\(items\)\.filter\(\(sh\): boolean => !livesOnAnotherTile\(sh\)\);/, 'the Toolkit front draws the Badges shelf again');
});

test('5 · one name each, and lines that say what is there', () => {
  assert.equal(SUPPLIER_PANELS['shop/badges'].title, 'Badges');
  const badges = code(`${SHOP}/badges/page.tsx`);
  assert.match(badges, /<ToolPin route="\/vendor-dashboard\/shop\/badges" title="Badges"/);
  assert.doesNotMatch(badges + code(`${SHOP}/_components/badges-list.tsx`), /Your awards|>Awards<|your awards/, 'Badges is called awards again');

  assert.match(code('app/vendor-dashboard/performance/_components/analytics-carousel.tsx'), /<h2 id="shop-analytics-h"[^>]*>\s*Business\s*<\/h2>/, 'Business is headed something else');

  const rows = code(`${SHOP}/promote/_components/promote-rows.tsx`);
  assert.match(rows, /title: 'Prints', line: 'Cards, banners and tarps with your QR'/);
  assert.match(rows, /title: 'Gifts', line: 'Buy gifts to put on a quote'/);
  assert.doesNotMatch(rows, /Posters and table cards|Give a gift to a couple/);

  // The carousel's Booked card counts the last 30 days (or 12 months); this row counts since the 1st — and says so.
  assert.match(code(`${SHOP}/business/page.tsx`), /title="Booked this month" line=\{bookedLine\(rows\.bookedThisMonth\)\}/);
  assert.equal(bookedLine(2), '2 events since the 1st');
  assert.equal(bookedLine(1), '1 event since the 1st');
  assert.equal(bookedLine(null), 'Couldn’t read');
});
