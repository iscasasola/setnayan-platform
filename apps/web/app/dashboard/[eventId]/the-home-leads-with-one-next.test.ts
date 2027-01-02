/**
 * the-home-leads-with-one-next.test.ts — 2026-10-01, RE-AIMED 2026-10-24.
 *
 * Owner-APPROVED 2026-10-01 ("THE SIMPLE PHONE APP — APPROVED"): ONE next thing, said once. Owner-approved 2026-10-24
 * (`home_control_center_2026-10-24_fable.html`, "ok"): the "Your next step" card and the aggregate "What's next" are
 * REMOVED — the ONE next thing is now the Today line on top (the SAME picker, `pickHomeNext`), a POINTER to the widget
 * it is about, and the verb sits on that widget. What this guard held about the Next card it now holds about the line:
 *
 *   a · exactly ONE Today line, naming the picker's choice, pointing (never navigating) at a widget that IS drawn;
 *   b · Home draws no shortcut the event bar already has;
 *   c · a read that did not happen prints "—" / "couldn't load", never 0 — and the page hands the measurement on;
 *   d · "Your services" is on the first screen, last; the store shell draws none; no service stands down for Today;
 *   e · EACH THING ONCE (owner 2026-10-02, "HOME IS THE FIRST SCREEN ONLY") — per version; the old tiles' content
 *       is reachable at its home (route check);
 *   f · What's next is GONE (not hidden): no row, no dashboard mount, no `only="whatsnext"` mode.
 *
 * RE-AIMED 1 Dec 2026 (owner, *"Approve it"* on the simpler event dashboard — drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/` T1–T4; DECISION_LOG "OWNER — SIMPLER EVENT DASHBOARD DRAWING
 * APPROVED; 14 RULINGS RETIRED BY NAME" retires "HOME IS THE EVENT'S CONTROL CENTER", "HOME SERVICES ARE WIDGETS" and
 * the 20 Nov "every lower section kept"). The ONE next thing is still said once — no longer as a Now row on the card
 * but as the list's FIRST row (`NOTHING_HELD`: the strip's item moves rather than doubles):
 *
 *   a · no Now row; what waits first is the list's first row, and the item Now held is in the list;
 *   c · an unread number on the mast says "Couldn't read", never 0 / ₱0;
 *   d · Your services LEFT Today for Hub › Tools: Today draws none; the row still answers honestly where it is mounted
 *       (`drawBoard`);
 *   e · each fact once on Today: days · coming · to pay, one each — and no Paid / still owing (that is Budget's page).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import { legacyRedirectTarget } from '@/lib/legacy-redirects';
import { nikahTrackedDone } from '@/lib/nikah-essentials';
import {
  HOME_NEXT_ORDER,
  aiStatus,
  homeServices,
  papicStatus,
  glanceCount,
  glanceDays,
  glanceMoney,
  nikahStatus,
  pickHomeNext,
  type HomeNextInput,
} from '@/lib/home-first-screen';
import type { HomeFirstScreenProps } from './_components/home-first-screen';
import { drawBoard, loadHome } from './home-render.harness';
import { homeToday, homeWaiting } from './_components/home-control-faces';
import { NOTHING_HELD, buildEventToday } from '@/lib/event-today';
import { fixtureControl, fixtureControlUnread } from '@/lib/home-control-fixture';
import { buildCustomerMenuTree } from '@/lib/customer-menu';

// 🪤 The repo's render harness: `"jsx": "preserve"` compiles to the classic
// runtime, so `React` must be global BEFORE the component is (dynamically) imported.
(globalThis as unknown as { React: unknown }).React = React;

// 🪤 `server-only` shim — the Nikah card imports `nikah-actions`, which imports `lib/auth`
// (`server-only`). Same shim as `home-numbers-move.test.ts`.
type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const nodeRequire = createRequire(import.meta.url);
const CjsModule = (nodeRequire('node:module') as { Module: CjsModuleCtor }).Module;
const STUB = join(process.cwd(), '__server_only_stub_home_first__.js');
{
  const stub = new CjsModule(STUB);
  stub.filename = STUB;
  stub.loaded = true;
  stub.exports = {};
  stub.paths = [];
  CjsModule._cache[STUB] = stub;
  const original = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return STUB;
    return original.call(this, request, ...rest);
  };
}
let Screen: typeof import('./_components/home-first-screen').HomeFirstScreen | null = null;
test.before(async () => {
  Screen = (await import('./_components/home-first-screen')).HomeFirstScreen;
  await loadHome();
});

const HERE = dirname(fileURLToPath(import.meta.url));
// Home = the page + the event's one Today reader (`lib/event-today-read.server.ts`), whose reads it awaits and whose composition it draws.
const PAGE =
  stripComments(readFileSync(join(HERE, 'page.tsx'), 'utf8')) +
  stripComments(readFileSync(join(HERE, '..', '..', '..', 'lib', 'event-today-read.server.ts'), 'utf8'));
/** The plan branch — the last arm of the page's phase ternary, up to the closing wrapper. */
const DASH = stripComments(readFileSync(join(HERE, '_components', 'event-dashboard.tsx'), 'utf8'));
const PLAN = PAGE.slice(PAGE.lastIndexOf(') : ('), PAGE.indexOf('</LastSeenCapture>'));
const FACTS = stripComments(readFileSync(join(HERE, '..', '..', '..', 'lib', 'home-facts.ts'), 'utf8'));

const NOTHING: HomeNextInput = { guide: null, hasDate: true, guests: { total: 96, unsent: 0 }, noun: 'wedding', papicReady: false, aiOffer: false };
const GUIDE = { done: 9, total: 20, stageTitle: 'Invitation', stageDone: 4, stageTotal: 8 };

/** One input per kind, so every branch of the picker is drawn. */
const EVERY_STATE: HomeNextInput[] = [
  { ...NOTHING, guide: GUIDE, hasDate: false, guests: { total: 0, unsent: 0 }, papicReady: true, aiOffer: true },
  { ...NOTHING, hasDate: false, guests: { total: 0, unsent: 0 }, papicReady: true, aiOffer: true },
  // An unread guest list is its OWN step (H3, 2026-10-07) — never "on track".
  { ...NOTHING, guests: null, papicReady: true, aiOffer: true },
  // 🎨 Papic's moment ranks ABOVE the guest steps since 2026-10-14 (the approved
  // prototype's stopped/ready card stands where "Send 12 invitations" would).
  { ...NOTHING, guests: { total: 0, unsent: 0 }, papicReady: true, aiOffer: true },
  { ...NOTHING, guests: { total: 0, unsent: 0 }, aiOffer: true },
  { ...NOTHING, guests: { total: 96, unsent: 58 }, aiOffer: true },
  { ...NOTHING, aiOffer: true },
  NOTHING,
];

/** The control row a state draws with — the one `draw` uses, so a test can ask the same Today the screen drew. */
function controlFor(input: HomeNextInput) {
  return fixtureControl('e1', {
    next: pickHomeNext(input),
    guests: input.guests === null ? 'unread' : { coming: 96, noReply: 35, toInvite: input.guests.unsent, declined: 4, total: input.guests.total },
  });
}

/** ☀ Nothing waits on the hosts: no overdue payment, no quote to answer (audit 2026-11-02 #2 — only then is Today calm). */
function calmControl(input: HomeNextInput) {
  const c = controlFor(input);
  const budget = c.budget && c.budget !== 'unread' && c.budget.pays !== 'unread' ? { ...c.budget, pays: c.budget.pays.filter((p) => p.state !== 'overdue') } : c.budget;
  const suppliers = c.suppliers && c.suppliers !== 'unread' ? { ...c.suppliers, toDecide: [] } : c.suppliers;
  return { ...c, budget, suppliers };
}

function draw(over: Partial<HomeFirstScreenProps> = {}, input: HomeNextInput = NOTHING): string {
  const next = pickHomeNext(input);
  const control = controlFor(input);
  const props: HomeFirstScreenProps = {
    eventId: 'e1',
    cover: { eyebrow: 'Wedding · March 13, 2027', name: 'Ana & Miguel' },
    next,
    control,
    services: homeServices({
      next: 'plan',
      storeShell: false,
      papic: papicStatus({ permitted: true, tile: { photosGathered: 12, preCapture: false } }),
      ai: aiStatus(false),
    }),
    ...over,
  };
  return renderToStaticMarkup(React.createElement(Screen!, props));
}

const count = (html: string, needle: string) => html.split(needle).length - 1;
const norm = (t: string) => t.replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

test('the picker walks the order the Home already stacked its nudges in', () => {
  assert.deepEqual(
    EVERY_STATE.map((s) => pickHomeNext(s).kind),
    [...HOME_NEXT_ORDER],
    'each state must land on the next kind in HOME_NEXT_ORDER — the first that applies wins',
  );
});

/*
  🎴 NOW RIDES THE EVENT CARD (owner-approved Home redraw 2026-11-02, round 3): the Today line became the card's Now row —
  the ONE thing to do, in the redraw's order (a late payment · the oldest request · the picker's setup step · an overdue
  task), with ONE button carrying its verb to the place that settles it. Exactly one, on the card, its button the one
  `homeNowAction` names — a door when it has an address, a press when it ticks, points or reloads; none when calm.
*/
test('a · NO Now row: what waits first is the list’s FIRST row, and the item Now held is in the list', () => {
  for (const state of [...EVERY_STATE.map((s) => [s, controlFor(s)] as const), ...EVERY_STATE.map((s) => [s, calmControl(s)] as const)]) {
    const [input, control] = state;
    const html = draw({ control }, input);
    const next = pickHomeNext(input);
    assert.equal(count(html, 'data-home-today='), 0, `${next.kind}: the Now row is back on the card`);
    assert.equal(count(html, 'data-event-today-list'), 1, `${next.kind}: Today must carry exactly one list`);
    const list = buildEventToday({ control, today: NOTHING_HELD, putOffs: [], todayIso: '2026-11-20' });
    const first = list.list[0];
    if (first) assert.ok(html.indexOf(`data-event-today-row="${first.key}"`) === html.indexOf('data-event-today-row="'), `${next.kind}: the first row is not ${first.key}`);
    // What the strip used to hold is a row now — never lost.
    const t = homeToday(next, control.guests, homeWaiting(control));
    if (t.holds?.pay) assert.ok(html.includes(`data-event-today-row="pay:${t.holds.pay}"`), `${next.kind}: the late payment Now held is not a row`);
    if (t.holds?.task) assert.ok(html.includes(`data-event-today-row="task:${t.holds.task}"`), `${next.kind}: the task Now held is not a row`);
  }
  // The order: a late payment is the first row, ahead of the setup step (here: the picker's invitations).
  const busy = controlFor({ ...NOTHING, guests: { total: 96, unsent: 58 } });
  const busyList = buildEventToday({ control: busy, today: NOTHING_HELD, putOffs: [], todayIso: '2026-11-20' });
  assert.equal(busyList.list[0]?.kind, 'pay', 'a late payment no longer comes first');
  assert.equal(busyList.list[0]?.urgency?.level, 'red', 'the first row is not the red one');
});

test('a · the plan branch IS the first screen — and mounts no dashboard', () => {
  assert.equal(count(PAGE, '<HomeFirstScreen'), 1, 'the first screen is drawn once, in one place');
  // Built once; mounted by the plan branch AND, since 1 Dec 2026, at the head of the event day (drawing T4).
  assert.equal(count(PAGE, 'homeFirstScreen'), 3, 'the first screen is built once and mounted on the plan Home and the day');
  assert.ok(PLAN.includes('{homeFirstScreen}'), 'the plan branch must render the first screen');
  assert.equal(count(PLAN, '<EventDashboard'), 0, 'the plan branch mounts a second dashboard');
  assert.doesNotMatch(PAGE, /only="whatsnext"|whatsNext=/, 'What’s next is mounted again');
  assert.doesNotMatch(PAGE, /sheet === 'next'|WhatsNextSheet/, 'the ?sheet=next portal is back');
  assert.doesNotMatch(PLAN, /slotAfterBento|firstScreenAbove|home-all/, 'a leftover of the stacked second section');
  // The two receded views keep the whole dashboard — each behind its own disclosure.
  assert.equal(count(PAGE, '<EventDashboard'), 2, 'EventDashboard: day-of and after the day');
  assert.equal(count(PAGE, 'firstScreenAbove'), 0, 'the "first screen is above" flag is dead');
  assert.equal(count(PAGE, 'home-all'), 0, 'a "#home-all" anchor with nothing to land on');
});

test('b · Home draws NO shortcut the event bar already has — in every state (owner 2026-10-23)', () => {
  // Owner, 23 Oct: "remove Home's three pills (Guests · Suppliers · Event Hub)" — *"we already have those menus on the
  // nav"*. A link on Home whose destination is a bar tab's AND whose NAME is that tab's name is a second door to the
  // same place — the bar's job. A widget that opens its page carries its own words ("96 coming — of 131 on the list").
  const tabs = buildCustomerMenuTree('e1', {})
    .filter((t) => t.key !== 'home')
    .map((t) => ({ href: t.href.split('?')[0]!, names: new Set([t.label, ...(t.key === 'launch' ? ['Event Hub', 'Hub'] : [])].map(norm)) }));
  assert.ok(tabs.length >= 3, 'premise: the bar has its tabs');
  const states: Array<[string, string]> = [
    ...EVERY_STATE.map((s): [string, string] => [pickHomeNext(s).kind, draw({}, s)]),
    ['nothing measured', draw({ control: fixtureControlUnread('e1') })],
    ['budget not shared', draw({ control: fixtureControl('e1', { budget: null }) })],
  ];
  for (const [label, html] of states) {
    const links = [...html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
      href: (m[1]!.match(/href="([^"]*)"/)?.[1] ?? '').split(/[?#]/)[0]!,
      name: norm(m[1]!.match(/aria-label="([^"]*)"/)?.[1] ?? m[2]!.replace(/<[^>]+>/g, ' ')),
    }));
    assert.ok(links.length > 0, `${label}: premise — Home draws links`);
    for (const l of links) {
      const twin = tabs.find((t) => t.href === l.href && t.names.has(l.name));
      assert.ok(!twin, `${label}: Home draws "${l.name}" → ${l.href} — the event bar already has that door`);
    }
    assert.doesNotMatch(html, /Recommended/i, `${label}: the owner dropped the Recommended badge (2026-10-01)`);
  }
});

test('c · an unread number prints "—" or "couldn’t read", never 0', () => {
  assert.equal(glanceCount(0, false), '—');
  assert.equal(glanceCount(180, false), '—', 'unmeasured is unknown, whatever the rows say');
  assert.equal(glanceCount(0, true), '0', 'a MEASURED zero is a fact and may be stated');
  assert.equal(glanceMoney(null), '—');
  assert.equal(glanceDays(null).value, '—');
  // The mast's number line (1 Dec 2026): a failed read is SAID on the number it would have been.
  const html = draw({ control: fixtureControlUnread('e1') });
  const nums = html.slice(html.indexOf('data-home-card-numbers'), html.indexOf('</div>', html.indexOf('data-home-card-numbers')));
  // (3 Dec 2026, the five-fact panel: each failed fact says "Couldn’t read" over what it could not read.)
  assert.match(nums.replace(/<[^>]+>/g, ' '), /Couldn’t read\s+guests/, 'an unread guest list must say so on its number');
  assert.match(nums.replace(/<[^>]+>/g, ' '), /Couldn’t read\s+the budget/, 'an unread money read must say so on "to pay"');
  assert.doesNotMatch(html, /₱0/, 'an unread sum rendered as ₱0');
  assert.doesNotMatch(nums, />0</, 'an unread count rendered as 0');
});

test('c · the page hands the measurement to the render, not only the rows', () => {
  assert.match(PAGE, /fetchGuestsByEventMeasured\(/, 'Home must take the measured guest read');
  // The page hands the measurement to `homeFacts`; `homeFacts` is the one place the days and the money are worded.
  assert.match(PAGE, /guests:\s*\{\s*stats:\s*guestStats,\s*measured:\s*guestsMeasured,\s*noReply:\s*homeRoster\.none,\s*coming:\s*homeRoster\.yes\s*\}/, 'the page must pass the measured flag with the counts');
  assert.match(FACTS, /glanceCount\(comingN,\s*guests\.measured\)/, '"coming" must know whether it was measured');
  assert.match(FACTS, /glanceMoney\(money\?\.paid \?\? null\)/, 'Paid must print "—" when the money read failed');
  assert.match(PAGE, /roster: guestsMeasured \? homeRoster : null,/, 'the Guests widget must know whether the list was measured');
  assert.doesNotMatch(PAGE, /measured:\s*true[^}]*\}\s*as Awaited/, 'a failed guest read must never be recast as measured');
});

test('d · Your services LEFT Today (Hub › Tools); where it is mounted it still opens each service', () => {
  assert.equal(count(draw(), 'data-home-services'), 0, 'Your services is back on Today — it moved to Hub › Tools (answer 5)');
  const html = drawBoard({ services: homeServices({ next: 'plan', storeShell: false, papic: papicStatus({ permitted: true, tile: { photosGathered: 12, preCapture: false } }), ai: aiStatus(false) }) });
  assert.equal(count(html, 'data-home-services'), 1, 'the Your services row is missing where it is mounted');
  // 📷 Without the couple's card (the page was removed 2026-10-26), the Papic row opens Papic's photos, in Memories.
  assert.match(html, /<a data-home-service="papic"[^>]*href="\/dashboard\/e1\/memories"[^>]*>[\s\S]*?On · 12 photos/, 'Papic opens its photos with its status');
  // L6 (R2, controller ruling 25 Nov): Setnayan AI opens Event services with the AI choice ready (`?add=ai`).
  assert.match(html, /<a data-home-service="ai"[^>]*href="\/dashboard\/e1\/studio\/website-pro\?add=ai"[^>]*>[\s\S]*?Try it/, 'Setnayan AI opens the plans page with its status');
  // …and once the AI is ON, the same tile opens its work in Suppliers, never the sales page (DECISION_LOG 2026-10-29; audit 4 Dec 2026).
  const on = drawBoard({ services: homeServices({ next: 'plan', storeShell: false, papic: papicStatus({ permitted: true, tile: { photosGathered: 12, preCapture: false } }), ai: aiStatus(true) }) });
  assert.match(on, /<a data-home-service="ai"[^>]*href="\/dashboard\/e1\/vendors"[^>]*>[\s\S]*?On/, 'Setnayan AI, on, does not open its work in Suppliers');
});

test('d · each status is the shipped reader\'s answer, and a failed read is "—"', () => {
  assert.equal(papicStatus({ permitted: true, tile: 'failed' }), '—', 'a thrown Papic read');
  assert.equal(papicStatus({ permitted: true, tile: { photosGathered: null, preCapture: false } }), '—', 'a refused count is not "nothing shot"');
  assert.equal(papicStatus({ permitted: true, tile: { photosGathered: 0, preCapture: true } }), 'Ready', 'no free camera is promised (owner 25 Oct: "unlimited camera but papic credits is used")');
  assert.equal(papicStatus({ permitted: true, tile: null }), 'Not added');
  assert.equal(papicStatus({ permitted: true, tile: { photosGathered: 1, preCapture: false } }), 'On · 1 photo');
  assert.equal(aiStatus(null), '—');
  assert.equal(aiStatus(true), 'On');
  assert.equal(aiStatus(false), 'Try it');
  const html = drawBoard({ services: homeServices({ next: 'plan', storeShell: false, papic: papicStatus({ permitted: true, tile: 'failed' }), ai: aiStatus(null) }) });
  const row = html.slice(html.indexOf('data-home-services'));
  assert.equal(count(row, '>—<'), 2, 'both services must read "—" when their reads failed');
  assert.doesNotMatch(row, />0</);
});

test('d · no service stands down — the row is built with every service, wherever it is mounted', () => {
  // The old NEVER TWICE left the Next card's service out of the row. The page builds the row with `next: 'plan'`
  // (names no service), so Papic and Setnayan AI stay in it when the picker names them.
  assert.match(PAGE, /const homeServicesInput: Parameters<typeof homeServices>\[0\] = \{\s*next: 'plan',/, 'the plan Home leaves a service out for Today');
  for (const state of [{ ...NOTHING, papicReady: true }, { ...NOTHING, aiOffer: true }]) {
    const next = pickHomeNext(state);
    const html = drawBoard({ control: fixtureControl('e1', { next }), services: homeServices({ next: 'plan', storeShell: false, papic: papicStatus({ permitted: true, tile: { photosGathered: 12, preCapture: false } }), ai: aiStatus(false) }) });
    const t = homeToday(next, null);
    assert.match(html, new RegExp(`data-home-service="${t.target}"`), `${next.kind}: the picker names ${t.target}, which is gone from the row`);
  }
});

test('d · the store shell draws no services row (both are STORE_SHELL_HIDDEN_ADDON_KEYS)', () => {
  assert.deepEqual(homeServices({ next: 'plan', storeShell: true, papic: 'x', ai: 'y' }), []);
  assert.equal(count(draw({ services: [] }), 'data-home-services'), 0);
  assert.match(PAGE, /const homeServicesInput: Parameters<typeof homeServices>\[0\] = \{[\s\S]*?storeShell,/, 'the page must hand the store-shell answer to the row');
  assert.match(PAGE, /homeServices\(homeServicesInput\)/);
  assert.match(PAGE, /papicReady: Boolean\([^)]*!storeShell\)/, 'the Papic Today must not send a store-shell user to a web-only page');
});

/* ══ e · EACH THING ONCE ═════════════════════════════════════════════════════
   Owner 2026-10-01, on the TEST wedding's Home (desktop) after the first screen
   shipped: *"you updated the Home of that event but instead of changing it I
   see dupes on the event."* From 2026-10-24 Home drew each widget two or three times (the phone's tile, the md+ card,
   the 1280 board); since 23 Nov 2026 (v5 drawing, the website look) the board's cards are the ONE copy at every width,
   so each fact is stated once on the whole screen. */

test('e · Today states each fact exactly once — days · coming · to pay — and no Paid / still owing', () => {
  const html = draw();
  assert.equal(count(html, 'data-home-control='), 0, 'a widget is back on Today');
  const nums = html.slice(html.indexOf('data-home-card-numbers'), html.indexOf('</div>', html.indexOf('data-home-card-numbers')));
  for (const k of ['days', 'coming', 'pay']) assert.equal(count(html, `data-home-card-number="${k}"`), 1, `the "${k}" number is not stated exactly once`);
  // 3 Dec 2026 ("TODAY, PLANNED SIMPLY"): the line is the panel's top row — each figure over its words, once; the pinned
  // row's copies are the same doors, compact, woken only once the band pins (`data-home-pin-fact`, not a second fact).
  assert.match(nums.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), /\d+ days to go [\d,]+ coming ₱[\d,]+ to pay/, 'the top row does not read "N days to go · N coming · ₱N to pay"');
  assert.equal(count(html, 'days to go'), 1 + count(html, 'aria-label="51 days to go"'), 'the big countdown is back beside the panel');
  assert.equal(count(html, '>Paid <') + count(html, ' · still owing <'), 0, 'Paid / still owing are Budget’s, not Today’s');
});

test('e · the Home draws exactly one h1 — the cover name — and it is the first screen\'s', () => {
  const html = draw();
  assert.equal(count(html, '<h1'), 1, 'the first screen must carry the page\'s one h1 (the Kumusta hero that held it is gone)');
  assert.match(html, /<h1[^>]*>Ana &amp; Miguel<\/h1>/, 'the h1 is the event name');
  // 📌 2026-10-27 (owner, Home A — "on home, we also want to pin the header on top" → "pinned approve"): the cover pins
  // as ONE line, `<names> · <date>`, drawn in place of the big words once stuck. That line is the third copy — and the
  // ONLY one allowed: aria-hidden, inside `data-home-cover-pin`. Any other copy is still a dupe.
  assert.equal(count(html, 'Ana &amp; Miguel'), 3, 'the name is the h1 (read) plus the big line and the pinned line (both seen, aria-hidden) — a fourth copy is a dupe');
  // (⚙ 2026-10-27: the line ends with Home's ⚙, a real control — so aria-hidden moved from the line onto its words.)
  assert.match(html, /<span data-home-cover-pin=""[^>]*><span aria-hidden="true"[^>]*>Ana &amp; Miguel</, 'the third copy is the pinned line, hidden from a screen reader');
  assert.equal(count(html.replace(/<span data-home-cover-pin=""[^>]*><span aria-hidden="true"[^>]*>Ana &amp; Miguel<\/span>/, ''), 'Ana &amp; Miguel'), 2, 'outside the pinned line the name is the h1 plus one aria-hidden line — a third copy is a dupe');
  assert.match(html, /aria-hidden="true"[^>]*>Ana &amp; Miguel</, 'the seen copy must be hidden from a screen reader, or the name is read twice');
});

test('e · ONE column at every width — the mast and the list, nothing else', () => {
  const html = draw();
  assert.equal(count(html, 'data-home-first-screen'), 1, 'one first screen');
  // 🖥 Desktop (drawing): "Today is one 720 px column: the mast and the list" — no board columns at any width.
  assert.match(html, /<section data-home-first-screen="true"[^>]*class="[^"]*\bmax-w-3xl\b/, 'Today is not the one reading column (48 rem, the drawing’s 720 px column)');
  assert.equal(count(html, 'data-home-board'), 0, 'a board column is back on Today');
  assert.match(html, /data-home-cover="[^"]*"[^>]*class="[^"]*-mx-4[^"]*sm:-mx-6[^"]*lg:-mx-8/, 'the cover cancels the layout gutter at every width — a full-width band');
  assert.doesNotMatch(html.slice(html.indexOf('data-home-cover'), html.indexOf('data-home-column')), /\bxl:static\b/, 'a static cover lets its photo cover the whole page from 1280');
  assert.doesNotMatch(html, /Compact|Detail view|aria-pressed="(true|false)"[^>]*>Detail/, 'a Compact/Detail toggle');
  assert.equal(count(html, '#home-all'), 0, 'a "See all" / "#home-all" link with nothing under it');
  for (const marker of ['data-home-cover=', 'data-event-today-list', 'data-home-card-numbers']) {
    assert.equal(count(html, marker), 1, `${marker} must be drawn exactly once`);
  }
  for (const gone of ['data-home-today=', 'data-home-services', 'data-home-memories', 'data-home-whos-here']) assert.equal(count(html, gone), 0, `${gone} is back on Today`);
  assert.equal(count(html, 'data-home-event-details'), 0, 'the cover’s Settings pill is back — a second door to Event Settings');
  assert.equal(count(html, '<section'), 1, 'one section — a second one is a second block');
});

/* The old tiles' content, each at its home. The route check: the Home links to the
   page, and the page exists on disk (a door to nowhere is the failure this guards). */
const page = (route: string) => join(HERE, ...route.split('/'), 'page.tsx');
const exists = (route: string) => {
  try {
    readFileSync(page(route), 'utf8');
    return true;
  } catch {
    return false;
  }
};
const read = (route: string) => stripComments(readFileSync(page(route), 'utf8'));

test('e · a calm Today carries no strip — and the list’s plan line opens Planning Stage’s To do', () => {
  // The Checklist merged into Planning Stage (owner 2026-11-01); its old address forwards there.
  assert.equal(
    legacyRedirectTarget('/dashboard/e1/checklist'),
    '/dashboard/e1/schedule?view=preparation&filter=todo',
    'the old checklist address forwards to Planning Stage’s To do (the middleware list)',
  );
  const html = draw({ control: calmControl(NOTHING) }, NOTHING);
  assert.equal(count(html, 'data-home-today='), 0, 'a Now strip is back on the card');
  assert.match(html, /data-home-todo=""[\s\S]*?href="\/dashboard\/e1\/schedule\?view=preparation&amp;filter=todo"/, 'the To do list does not open Planning Stage’s To do filter');
  assert.doesNotMatch(html, /just below|See your plan/i, 'Home still points at a section that no longer exists');
});

test('e · each removed tile\'s content is reachable at its home', () => {
  // [tile, the route it now lives at, a file under that route, what that file still states]
  const homes: Array<[string, string, string | null, RegExp | null]> = [
    ['Papic · N shots / photos → the Papic card, then its photos (Memories)', 'memories', null, null],
    ['Schedule · next → the Schedule page', 'schedule', null, null],
    ['Messages · unread → the chat icon\'s page', 'messages', null, null],
    ['Needs you this week → the list, and the suppliers\' own book / pick steps', 'vendors', 'vendors/_components/my-list.tsx', /title=\{LIST_WORDS\.booked\}/],
    ['Hosts card · who holds access + what a helper did → the guest list\'s Access column and the helper\'s guest card', 'guests', 'guests/_components/guest-helper-access.tsx', /./],
    ['Meanwhile · a supplier delivered something → a notification (existing) opening the supplier\'s workspace', 'vendors/[vendorId]/workspace', null, null],
    ['Decisions list + Coming up → the list on Today (Planning Stage, where /checklist forwards)', 'schedule', null, null],
    ['Budget · committed → "to pay", whose page is the budget', 'budget', null, null],
    ['Guests · coming / no reply → "coming", whose page is the roster', 'guests', null, null],
  ];
  for (const [what, route, file, claim] of homes) {
    assert.ok(exists(route), `${what}: /${route} has no page`);
    if (file && claim) {
      assert.match(stripComments(readFileSync(join(HERE, ...file.split('/')), 'utf8')), claim, `${what}: ${file} no longer states it`);
    }
  }
  // Today hands the way to the money and the guests (the number line); the services are Hub › Tools'.
  const html = draw();
  for (const href of ['/dashboard/e1/budget', '/dashboard/e1/guests?q=coming']) {
    assert.ok(html.includes(`href="${href}"`), `Today must link ${href}`);
  }
  const board = drawBoard({ services: homeServices({ next: 'plan', storeShell: false, papic: papicStatus({ permitted: true, tile: { photosGathered: 12, preCapture: false } }), ai: aiStatus(false) }) });
  for (const href of ['/dashboard/e1/memories', '/dashboard/e1/studio/website-pro?add=ai']) {
    assert.ok(board.includes(`href="${href}"`), `the services row must link ${href}`);
  }
});

test('e · the Nikah essentials moved to their own page and the services row keeps one line of them', () => {
  assert.ok(exists('nikah'), 'the Nikah essentials page exists');
  const nikahPage = read('nikah');
  assert.match(nikahPage, /<NikahEssentialsCard/, 'the page draws the card');
  assert.match(nikahPage, /isMuslimWedding\(/, 'the page is for Muslim weddings only');
  assert.doesNotMatch(PAGE, /<NikahEssentialsCard/, 'the Home draws the card again');
  const html = drawBoard({ services: homeServices({ next: 'plan', storeShell: false, papic: 'x', ai: 'y', nikah: nikahStatus(3) }) });
  assert.match(html, /<a data-home-service="nikah"[^>]*href="\/dashboard\/e1\/nikah"[^>]*>[\s\S]*?3 of 4 in place/, 'a Muslim wedding\'s row opens the page with its count');
  assert.equal(count(drawBoard(), 'data-home-service="nikah"'), 0, 'every other wedding has no Nikah line');
  assert.equal(nikahStatus(null), '—', 'a refused guest read is "—", never "0 of 4"');
  // Free, so it is in the store shell too — the paid two are not.
  assert.deepEqual(homeServices({ next: 'plan', storeShell: true, papic: 'x', ai: 'y', nikah: nikahStatus(1) }).map((x) => x.key), ['nikah']);
  assert.match(PAGE, /nikah:\s*isNikahEvent\s*\?\s*nikahStatus\(\s*guestsMeasured && !nikahImamUnread\s*\?\s*nikahTrackedDone\(/, 'the Home must feed the row from the same count as the card, "—" when the guest or supplier read failed');
});

test('e · the count the Home states is the count the card ticks', async () => {
  const { NikahEssentialsCard } = await import('./_components/nikah-essentials-card');
  const g = (role: string) => ({ role, extra_roles: [] as string[] });
  const cases = [
    { guests: [], mahr: null, imam: false },
    { guests: [g('wali')], mahr: null, imam: false },
    { guests: [g('wali'), g('witness')], mahr: 'gold', imam: false },
    { guests: [g('wali'), g('witness'), g('witness'), g('imam')], mahr: 'gold', imam: false },
    { guests: [g('wali'), g('witness'), g('witness')], mahr: '  ', imam: true },
  ];
  for (const c of cases) {
    const html = renderToStaticMarkup(
      React.createElement(NikahEssentialsCard, { eventId: 'e1', eventDateSet: true, mahrDescription: c.mahr, genderSeparation: null, guests: c.guests, imamBooked: c.imam } as never),
    );
    const done = nikahTrackedDone({ guests: c.guests, mahrDescription: c.mahr, imamBooked: c.imam });
    assert.match(html, new RegExp(`${done} of 4 set\\.`), `the card ticks ${done}; the Home row must say the same`);
  }
});

test('e · the comeback offer keeps one line — on the Setnayan AI row, while the window is open', () => {
  assert.equal(aiStatus(false, 19), 'Comeback price · 19h left');
  assert.equal(aiStatus(false, 0), 'Try it', 'an expired window is not announced');
  assert.equal(aiStatus(false, null), 'Try it');
  assert.equal(aiStatus(true, 19), 'On', 'an owner is never pitched');
  assert.equal(aiStatus(null, 19), '—', 'an unresolved entitlement stays "—"');
  assert.match(PAGE, /aiOffer\?\.kind === 'comeback'\s*\?\s*Math\.ceil\(/, 'the page must hand the window to the row');
});

test('e · the nudges of the old second section are not on the plan Home', () => {
  const branch = PLAN;
  for (const gone of ['SetDateNudge', 'PapicReadyNudge', 'SetnayanAiComebackOffer', 'NikahEssentialsCard', 'planNextYearEvent', 'slotAfterBento']) {
    assert.doesNotMatch(branch, new RegExp(gone), `${gone} is drawn again under the first screen`);
  }
});

/* ══ f · "WHAT'S NEXT" IS GONE (owner-approved 2026-10-24) ═════════════════════
   It became the Checklist widget (the plan only); its decision rows went to the widgets they are about (book →
   Suppliers, pay → Budget, the AI's rows → Setnayan AI). Removed, not hidden. */

test('f · no What’s next row, no dashboard mode for it', () => {
  const html = draw();
  assert.equal(count(html, 'data-home-whats-next'), 0, 'the What’s next row is drawn again');
  assert.doesNotMatch(html, /sheet=next/, 'something on Home opens the ?sheet=next portal');
  assert.doesNotMatch(DASH, /only\?: 'whatsnext'|only === 'whatsnext'|HomeWhatsNext/, 'the dashboard still carries the What’s next mode');
  assert.throws(() => readFileSync(join(HERE, '_components', 'whats-next-sheet.tsx'), 'utf8'), 'the sheet shell is back');
  // The To do list under the card holds the plan: the next dated tasks and % done (Home redraw 2026-11-02).
  assert.match(html, /data-home-todo=""[\s\S]*?Confirm the caterer’s menu[\s\S]*?<b>62%<\/b> of the plan done/, 'the To do list does not hold the plan');
});

test('f · replace means remove — the journey-rail stage line and the non-AI "% locked in" are gone, not hidden', () => {
  for (const gone of ['_components/journey-rail.tsx', '_components/the-rail-states-a-number-once.test.ts']) {
    assert.throws(() => readFileSync(join(HERE, 'progress', gone), 'utf8'), `${gone} is back`);
  }
  for (const lib of ['progress-stages.ts', 'stage-mark.ts']) {
    assert.throws(() => readFileSync(join(HERE, '..', '..', '..', 'lib', lib), 'utf8'), `lib/${lib} is back`);
  }
  assert.doesNotMatch(DASH, /JourneyRail|Read your progress|buildProgressStages|stageModel/, 'the rail is drawn again');
  assert.doesNotMatch(DASH, /lockedInPct|>\s*locked in\s*</, 'the "% locked in" line is back on the dashboard');
  // …but Setnayan AI still owns its own statement of the locked share.
  assert.match(readFileSync(join(HERE, 'studio', 'setnayan-ai', '_components', 'setnayan-ai-value.tsx'), 'utf8'), /% locked in/);
});

test('f · a supplier delivery reaches the couple as the ONE existing notification — none was added', () => {
  const actions = stripComments(readFileSync(join(HERE, '..', '..', 'vendor-dashboard', 'clients', '[eventId]', 'actions.ts'), 'utf8'));
  const at = actions.indexOf(".from('booking_handovers').insert(");
  assert.ok(at > 0, 'the handover insert exists');
  const after = actions.slice(at, actions.indexOf('export async function', at) > 0 ? actions.indexOf('export async function', at) : undefined);
  assert.match(after, /emitNotification\(\{[\s\S]*?type: 'schedule_suggestion'[\s\S]*?delivered your handover/, 'the delivery notification is emitted after the insert');
  assert.equal(count(after, 'emitNotification('), 1, 'a second notification for the same delivery');
  // The handover inbox is on the picked supplier's Files page since F-W1-71 (walk 13 Nov 2026); a bare address opens Chat.
  assert.ok(after.includes('routes.dashboard.vendors.workspace(eventId, eventVendorId)}?tab=files`'), 'it opens the supplier\'s workspace on the page with the handover');
});

test('f · the guests: "Add your guests" on an empty list, "Send N invitations" from the real unsent count', async () => {
  // First-timer fix 9 (corpus FIRST_TIMER_TEST_2026-10-02.md, H3).
  const { homeGuestsRead } = await import('../../../lib/home-first-screen');
  const rows = [
    { role: 'bride', invitation_sent_at: null },
    { role: 'groom', invitation_sent_at: null },
    { role: 'guest', invitation_sent_at: null },
    { role: 'guest', invitation_sent_at: '2026-10-01T00:00:00Z' },
    { role: null, invitation_sent_at: '  ' },
  ];
  // The couple are not invited; a blank stamp is not a send.
  assert.deepEqual(homeGuestsRead(rows, true), { total: 3, unsent: 2 });
  // A refused read is null — never "Add your guests" to a couple with names.
  assert.equal(homeGuestsRead(rows, false), null);
  assert.equal(pickHomeNext({ ...NOTHING, guests: null }).kind, 'unread', 'an unread list is said — never "on track"');

  const invite = pickHomeNext({ ...NOTHING, guests: homeGuestsRead(rows, true) });
  assert.equal(invite.kind, 'invite');
  assert.equal(invite.title, 'Send 2 invitations');
  assert.equal(pickHomeNext({ ...NOTHING, guests: { total: 1, unsent: 1 } }).title, 'Send 1 invitation');
  assert.equal(pickHomeNext({ ...NOTHING, guests: { total: 0, unsent: 0 } }).title, 'Add your guests');
  // The page feeds the picker from the SAME measured read the numbers use.
  assert.match(PAGE, /guests: homeGuestsRead\(guests, guestsMeasured\),/);
  // And the list says it with its verb, as a row (1 Dec 2026: no Now strip — the setup step is a row of the list).
  const sending = { ...NOTHING, guests: { total: 96, unsent: 58 } };
  const control = calmControl(sending);
  const html = draw({ control }, sending);
  assert.match(html, /data-event-today-row="setup:invite"[\s\S]*?Send the invitations/, 'the invitations step is not a row');
  const row = buildEventToday({ control, today: NOTHING_HELD, putOffs: [], todayIso: '2026-11-20' }).list.find((r) => r.key === 'setup:invite');
  assert.equal(row?.door?.href, '/dashboard/e1/guests/send', 'the row’s answer does not open the send page');
});

/*
  🗣 THE LINE SAYS WHAT IT IS (owner, live phone test 2026-10-02, asking what the
  "Next card" was). It reads "Today", in plain words, and names the action —
  never a bare "Continue" or "Next". No caption explains it: the words do.
*/
test('every row on Today names the action — never a bare "Continue" or "Next" — in every state', () => {
  for (const state of EVERY_STATE) {
    const control = calmControl(state);
    const kind = pickHomeNext(state).kind;
    const list = buildEventToday({ control, today: NOTHING_HELD, putOffs: [], todayIso: '2026-11-20' });
    for (const r of list.list) {
      assert.ok(r.title.trim().length > 0, `${kind}: a row names nothing`);
      assert.ok(!/^(continue|next|go|open)$/i.test(r.title.trim()), `${kind}: a row says "${r.title}" — it must name the action`);
    }
  }
});

