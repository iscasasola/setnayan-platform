/**
 * today-pins-needs-you-today.test.ts — 📌 TODAY HAS ONE PINNED ROW, AND IT IS "NEEDS YOU TODAY" (Build 5 · Lane A slice 2).
 *
 * Owner, 10 Nov, on the Supplier Menu Plan (Today, scrolled): *"Needs you today is the correct one to be pinned rather
 * than the row above it."* DECISION_LOG 2026-11-10 📌 "SUPPLIER TODAY: NEEDS YOU TODAY IS THE PINNED ROW — NOT THE
 * GREETING ROW ABOVE IT"; Build 5 plan Step 0 row 31 (guard: exactly one sticky row, `[data-today-needs] .hc-k2`).
 *
 * ── THE PROPERTIES ──────────────────────────────────────────────────────────
 *   1. Today draws EXACTLY ONE sticky row, and it is the Needs-you-today heading (`.hc-k2` inside `[data-today-needs]`)
 *      with its count right after the title; it joins the pin line (`data-pinned-row`). Since 17 Nov (the clean look,
 *      `dashboards_clean_look_2026-11-16`) the row holds NO ⚙ — the one ⚙ stays in the header
 *      (`today-gear-rides-the-header.test.ts`) — and no band or bottom line (`section-labels-are-sentence-case.test.ts`).
 *   2. The greeting, the cover and the stats scroll away — no `CollapsingTop` locks them (the greeting's pinned row is
 *      not drawn at all). The cover's ONE control is Today's ⚙, in the hero's top-right slot.
 *   3. A new shop (the six steps take the top, no ⚙ handed in): the Needs heading does NOT pin — the setup heading is
 *      that page's pinned row.
 *
 * SABOTAGE (each run once, each went red): put `CollapsingTop` back around the cover → 1 + 2; drop `sticky` from the
 * heading → 1; draw the ⚙ on the pinned row while the header is up → 1 (and the ride guard).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request.endsWith('.css') || request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}

async function render(): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SupplierTodayScreen } = await import('./supplier-today-screen');
  const { assembleSupplierToday } = await import('@/lib/supplier-today-view');
  const NOW = Date.UTC(2026, 10, 10, 1);
  const TODAY = '2026-11-10';
  const view = assembleSupplierToday({
    needsAnswer: [], closed: [], deskIncomplete: false, upcoming: [],
    schedules: { pools: [], outside: [], complete: true }, firstSteps: null, verified: true, findable: true, findability: null,
    feeBills: [], feeEnforced: true, earnings: null, credit: null, payoutReadiness: 'unreadable', payoutHref: '/x',
    shop: { name: 'SetnaProd', categoryWord: 'Photo & video', details: { done: 6, total: 6, complete: true }, awardWord: null, milestoneWord: null },
    views: 12, inquiries28: 1, dayFacts: null, todayIso: TODAY, now: NOW, since: () => new Date(NOW),
  });
  return renderToStaticMarkup(React.createElement(SupplierTodayScreen, { view, outcome: null, todayIso: TODAY }));
}

/** Every element whose class list says `sticky` — the open tag, whole. */
const stickies = (html: string) => [...html.matchAll(/<[a-z]+\b[^>]*\bclass="(?:[^"]*\s)?sticky(?:\s[^"]*)?"[^>]*>/g)].map((m) => m[0]);

// Five tabs (owner 1 Dec 2026): Today is ONE list in one frame — the pinned "Needs you today" heading, the cover, the
// stats and the setup screen are not mounted any more; nothing on Today locks or pins.
test('1 · Today is one list in one frame: no sticky row, no pinned heading, no ⚙', async () => {
  const html = await render();
  assert.match(html, /data-today-needs=""/, 'anti-vacuity: the list did not render');
  assert.equal(stickies(html).length, 0, `Today draws sticky rows again:\n${stickies(html).join('\n')}`);
  assert.doesNotMatch(html, /data-today-needs-pin=|data-pinned-row=|data-today-needs-gear=/, 'a pinned Needs-you heading is back');
  assert.doesNotMatch(html, /Needs you today/, 'the "Needs you today" heading is drawn again');
  assert.doesNotMatch(html, /aria-label="Today settings"/, 'a ⚙ is drawn on Today (it lives in Shop › Settings)');
  assert.doesNotMatch(html, /data-today-side=|data-today-pane=/, 'a side pane is back on Today');
});

test('2 · the cover, the stats and the greeting are not on Today — nothing locks them', async () => {
  const html = await render();
  assert.doesNotMatch(html, /data-today-cover=|data-today-stats=/, 'the cover or the stats are mounted again');
  assert.doesNotMatch(html, /data-today-top=|data-today-stats-top=|\bsn-ct\b/, 'a CollapsingTop is back');
  assert.doesNotMatch(html, /data-today-pinned-row=|data-today-stats-pinned=/, 'a pinned greeting/stats row is drawn');
});

test('3 · a new shop: setup is rows in the list, never a screen that takes the top', async () => {
  const html = await render();
  assert.doesNotMatch(html, /data-setup-screen=|data-probe-setup=/, 'a setup screen sits on Today');
  assert.equal(stickies(html).length, 0, 'something pins on Today');
});
