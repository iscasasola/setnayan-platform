/**
 * the-pay-bar-shows-in-the-sheet.test.ts — 🔒 EVENT SERVICES OPENED AS A SHEET STILL HAS ITS PAY BUTTON.
 *
 * Owner's iPhone, live, 9 Dec 2026: the event Home opened Event services as a bottom sheet (the pop-ups stack,
 * `lib/event-panels.ts` `'studio/website-pro': { kind: 'sheet' }`). He ticked "More guest photos" — the cart read
 * the size's price and "one payment" — and there was NO Pay button anywhere, so nothing could be bought.
 *
 * Cause: the cart bar stands in `ThumbDock`, which drew it into <body> at `--sn-z-thumb` (25). The sheet stands at
 * `--sn-z-modal` (50) over its backdrop, and its lock (`isolateOverlay`) makes every other child of <body> inert. The
 * Pay bar was under the sheet and dead. The Apple step ("1 of 2 · Event Pro", `--sn-z-pop`, 40) had the same hole.
 *
 *   1 · rendered in a real `Sheet`, the Pay button is drawn INSIDE the sheet's own panel (web: one order);
 *   2 · the same in the iPhone app (Apple's prices, one Apple payment per item);
 *   3 · `ThumbDock` keeps any row in place inside a sheet or a risen screen — never a <body> portal under it;
 *   4 · the page's own cart dock is that `ThumbDock`, and the Apple step goes into the dialog it is open in;
 *   5 · why it matters: the thumb layer really is under the sheet's in the one z scale.
 *
 * SABOTAGE (seen red, 9 Dec): the `if (inSheet)` branch removed from `thumb-dock.tsx` → 1, 2, 3 fail.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import { formatPhp } from '@/lib/php';
import type { EventServicesFacts } from '@/lib/event-services';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only' || /\.css$/.test(request)) return {};
    return load.call(this, request, ...rest);
  };
}

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..', '..', '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const facts: EventServicesFacts = {
  eyebrow: 'Ana & Miguel · Sat 12 Dec 2026',
  plan: 'free',
  planName: 'Free',
  photosLeft: 151,
  packs: [],
  singles: [],
  photos: [{ code: 'PAPIC_GUEST_3K', points: 3000, php: 999 }],
} as unknown as EventServicesFacts;

/** The page's cart dock, as `event-services-body.tsx` builds it (that file also loads the order's server action). */
async function cartDock() {
  const { ThumbDock } = await import('@/components/thumb-dock');
  const { ThumbRow } = await import('@/components/thumb-row');
  function CartDock({ children }: { children: React.ReactNode }) {
    return React.createElement(ThumbDock, null, React.createElement(ThumbRow, { name: 'event-services-cart' }, children));
  }
  return CartDock;
}

async function inSheet(apple: unknown = null) {
  const { Sheet } = await import('@/app/_components/sheet');
  const { EventServicesView } = await import('./_components/event-services-view');
  const Dock = await cartDock();
  const view = React.createElement(EventServicesView, {
    eventId: 'EVENT',
    facts,
    ordersHref: '/dashboard/EVENT/orders',
    initialPick: { pack: null, singles: [], photos: 'PAPIC_GUEST_3K' },
    lab: true,
    Dock,
    apple,
  } as never);
  return renderToStaticMarkup(
    React.createElement(Sheet, { open: true, onClose: () => undefined, labelledById: 'es-head', title: 'Event services' } as never, view),
  );
}

const panelOf = (html: string) => {
  const at = html.indexOf('data-sheet-panel=""');
  assert.ok(at > 0, 'no sheet panel was drawn — this guard is reading the wrong markup');
  return html.slice(at);
};

test('1 · in a sheet, the web’s Pay is inside the sheet’s own panel', async () => {
  const panel = panelOf(await inSheet());
  assert.match(panel, /data-thumb-dock-in-sheet=""[\s\S]*data-event-services-cart=""/, 'the cart bar is not drawn inside the sheet');
  assert.match(panel, /data-event-services-pay=""/, 'no Pay button inside the sheet — the owner cannot buy (9 Dec)');
  assert.ok(panel.includes(`${formatPhp(999)} · one payment`), 'the cart line is not the picked size');
});

test('2 · in a sheet in the iPhone app, Apple’s Pay is inside the sheet too', async () => {
  const appleId = 'papic.3k';
  const apple = {
    products: { PAPIC_GUEST_3K: appleId },
    prices: { state: 'ready', display: new Map([[appleId, 'Apple’s price']]) },
    buy: async () => ({ ok: true }),
    refresh: () => undefined,
  };
  const panel = panelOf(await inSheet(apple));
  assert.match(panel, /data-event-services-apple=""/, 'this is not the app’s page');
  assert.match(panel, /data-thumb-dock-in-sheet=""[\s\S]*data-event-services-pay=""/, 'no Pay inside the sheet in the app');
});

test('3 · ThumbDock keeps a row in place inside a sheet — never a <body> portal under it', async () => {
  const { ThumbDock } = await import('@/components/thumb-dock');
  const { InSheet } = await import('@/app/_components/sheet');
  const row = React.createElement('button', { 'data-row-press': '' }, 'Go');
  const there = renderToStaticMarkup(React.createElement(InSheet.Provider, { value: true }, React.createElement(ThumbDock, null, row)));
  assert.match(there, /<div[^>]*data-thumb-dock-in-sheet=""[^>]*><button data-row-press="">Go<\/button><\/div>/);
  // Off a sheet nothing changes: the row waits for the browser, then stands on <body> (phone) or the column (computer).
  const page = renderToStaticMarkup(React.createElement(ThumbDock, null, row));
  assert.equal(page, '', 'off a sheet the dock changed — the full page’s Pay bar moves');
  const dock = src('components/thumb-dock.tsx');
  const sheetAt = dock.indexOf('if (inSheet)');
  assert.ok(sheetAt > 0 && sheetAt < dock.indexOf('createPortal('), 'the sheet’s rule no longer comes before the <body> portal');
  assert.match(src('components/thumb-row.module.css'), /\.sheetLine \{ position: sticky; bottom: 0;/, 'the in-sheet row no longer stands at the sheet’s foot');
});

test('4 · the page’s cart dock is that ThumbDock, and the Apple step goes into the dialog it is open in', () => {
  const body = src('app/dashboard/[eventId]/studio/website-pro/_components/event-services-body.tsx');
  assert.match(body, /const ThumbCartDock: CartDock = \(\{ children \}\) => \(\s*<ThumbDock>/, 'the cart dock is no longer the shared ThumbDock');
  assert.match(body, /Dock=\{ThumbCartDock\}/);
  const view = src('app/dashboard/[eventId]/studio/website-pro/_components/event-services-view.tsx');
  assert.match(view, /sectionRef\.current\?\.closest<HTMLElement>\('\[data-sheet\]'\) \?\? document\.body/, 'the Apple step is drawn on <body> under the sheet');
  assert.match(view, /<section ref=\{sectionRef\} className="es"/);
});

test('5 · the thumb layer is under the sheet’s — why a <body> dock vanishes behind a sheet', () => {
  const globals = readFileSync(join(WEB, 'app', 'globals.css'), 'utf8');
  const z = (name: string) => Number(globals.match(new RegExp(`--sn-z-${name}:\\s*(\\d+);`))?.[1]);
  assert.ok(z('thumb') < z('modal'), 'the scale changed: re-read this guard');
  assert.match(src('app/_components/sheet.tsx'), /<InSheet\.Provider value>\{children\}<\/InSheet\.Provider>/, 'the sheet no longer tells its body it is in a sheet');
});
