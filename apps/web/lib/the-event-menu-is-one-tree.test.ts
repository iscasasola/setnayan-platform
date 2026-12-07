/**
 * the-event-menu-is-one-tree.test.ts — THE EVENT MENU IS FIVE ROWS (Stage D,
 * owner 2026-09-29: *"so basically. this is what an event needs. Guestlist ·
 * Your Team · Event Hub Maker · Our Services"*; *"on mobile mode. we do not
 * want that sub bottom nav anymore"*). Supersedes the 2026-09-24 "by moment"
 * tree this file used to hold.
 *
 * WHAT THIS HOLDS, and how each half fails without a sound:
 *
 *   1 · THE OWNER'S LIST — Home · Guest list · Your Team · Event Hub Maker ·
 *       Our Services on a wedding's rail, in that order, in every phase, from
 *       the REAL builders with the REAL product list. (The interim Seat plan
 *       row left in train n, 2026-09-29 — its Details home is on main.)
 *   2 · ONE TREE. The phone's tabs are the same rows under the same words, and
 *       the registry defaults — which the bar and the rail overlay FIRST —
 *       say the same words too.
 *   3 · THE BOUNDARY. Product rows reach client components from a server
 *       layout. They must be plain strings (the 2026-09-23 outage).
 *   4 · NOTHING SILENTLY LOST. Every product page the event is offered lights
 *       a row — Our Services, or the row that holds it — including an unknown
 *       future product; no row opens a page twice.
 *   5 · EVERY OLD ROW'S PAGE LIGHTS ITS NEW HOME on the rail (one resolver).
 *   6 · 3D PLAN LIVES IN SEAT PLAN — and since R4 (owner 2026-10-27/28) the
 *       Seat plan is Guests › Seats, so its pages (and /seating) light Guests,
 *       Maker or no Maker; the `pa3d` key survives; the seat plan still opens
 *       its 3D view, and `/plan3d` forwards there.
 */
import { guestsViewHref } from './guests-views';
import { legacyRedirectTarget } from './legacy-redirects';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  buildCustomerMenuTree,
  buildEventMenuSections,
  eventMenuRows,
  eventMenuRowClaims,
  PHONE_BAR_SHORT,
  STUDIO_ABSORBED,
  type EventStudioRow,
} from './customer-menu';
import { activeRailKey } from '@/app/_components/frontdoor/rail-active';
import { eventRailMatchRows } from '@/app/dashboard/[eventId]/_components/event-rail-match-rows';
import { railToolsSignedIn } from './studio-rail';
import { NAV_SLOT_DEFAULTS } from './nav-registry-defaults';
import { toProfile, type ProfileRow, type EventTypeProfile } from './event-type-profile';
import { stripComments } from './strip-comments';
import { buildCustomerNavGroups } from '@/app/dashboard/[eventId]/_components/customer-nav-config';

const WEB = join(import.meta.dirname, '..');
const EVENT_ID = 'S89E-TESTEVENT';
const BASE = `/dashboard/${EVENT_ID}`;

function rowProfile(eventType: string, enabledSurfaces: string[]): EventTypeProfile {
  const row: ProfileRow = {
    event_type: eventType,
    terminology: null,
    enabled_surfaces: enabledSurfaces,
    marketplace_enabled: true,
    event_class: null,
    layer_mode: null,
    multi_day: null,
    onboarding_flow_key: null,
    role_set_key: null,
    template_pack_key: null,
    monogram_set_key: null,
    reveal_pack_key: null,
    budget_taxonomy_key: null,
    schedule_seed_key: null,
    statutory_pack_key: null,
  };
  return toProfile(row);
}

const WEDDING = rowProfile('wedding', [
  'website', 'save_the_date', 'rsvp', 'seating', 'budget', 'schedule',
  'monogram', 'day_of', 'gallery', 'livestream', 'song',
]);
// A kind with no seating, monogram, livestream or song — the thinnest shape.
const DATE = rowProfile('date', ['website', 'rsvp', 'budget', 'schedule', 'day_of', 'gallery']);

/** Exactly what `layout.tsx` hands the three client components. */
function studioRowsFor(profile: EventTypeProfile): EventStudioRow[] {
  return railToolsSignedIn({ eventId: EVENT_ID, count: 1, profile }).map((t) => ({
    key: t.key,
    href: t.href,
    name: t.name,
  }));
}

function rail(profile: EventTypeProfile, phase: 'plan' | 'dayof' | 'after' = 'plan') {
  return buildCustomerNavGroups(EVENT_ID, {
    phase,
    websiteEnabled: true,
    seatingEnabled: profile.enabledSurfaces.includes('seating'),
    studioRows: studioRowsFor(profile),
  });
}

/* ══ 1 · THE OWNER'S LIST ═════════════════════════════════════════════════ */

/* 🔁 UPDATED ON PURPOSE, 2026-11-08 — NOT WEAKENED. BARS LOCKED BY OWNER (7 Nov 2026; THE ONE BUILD spec §9 #3): the
   event bar is Today · Guests · Suppliers · Memories · Hub — "Home" is called Today (the word only; key `home`, route
   unchanged) and Memories comes before Hub. Same strictness: the exact five, the exact order, every phase. */
test('the rail is the owner’s five — Today · Guests · Suppliers · Memories · Hub (THE ONE BUILD, 7 Nov 2026) — in every phase', () => {
  /*
    Counted the way the drawing counts: row 1 is the "Events" focus row above
    the event, row 2 is the event's name (Details), then every menu row.
    NEXT_PUBLIC_SUITE is on in production (read 2026-09-22); the word follows
    the one flag branch in lib/studio-hub.ts either way.
  */
  for (const phase of ['plan', 'dayof', 'after'] as const) {
    const labels = ['Events', ...rail(WEDDING, phase).flatMap((g) => g.items.map((i) => i.label))];
    assert.deepEqual(
      labels,
      ['Events', 'Event Details', 'Today', 'Guests', 'Suppliers', 'Memories', 'Hub'],
      `${phase}: ${labels.join(' · ')}`,
    );
  }
});

test('the rows that left are gone from every phase — their homes hold them', () => {
  const gone = [
    'papic', 'galleries', 'editorial', 'budget', 'hosts', 'checkin', 'schedule',
    'mood-board', 'palogo', 'pakanta', 'panood', 'patiktok', 'pa3d', 'setnayan-ai', 'refer',
  ];
  for (const phase of ['plan', 'dayof', 'after'] as const) {
    const keys = rail(WEDDING, phase).flatMap((g) => g.items.map((i) => i.key));
    for (const k of gone) assert.ok(!keys.includes(k), `${phase}: "${k}" is a menu row again`);
  }
});

/* ══ 2 · ONE TREE — THE PHONE PICKS FROM IT ═══════════════════════════════ */

/** The rail's (and ☰'s) words — the full names. */
const FIVE = [
  ['home', 'Today'], ['guests', 'Guests'], ['explore', 'Suppliers'],
  ['memories', 'Memories'], ['launch', 'Hub'],
] as const;
/** The phone bar's words — the rail's (owner 2026-10-01 "Home - Guests - Suppliers - Hub - More"; More left 22 Oct;
 *  THE ONE BUILD 7 Nov: Today · Guests · Suppliers · Memories · Hub). */
const BAR_FIVE = [
  ['home', 'Today'], ['guests', 'Guests'], ['explore', 'Suppliers'],
  ['memories', 'Memories'], ['launch', 'Hub'],
] as const;
const BARS = { plan: BAR_FIVE, dayof: BAR_FIVE, after: BAR_FIVE } as const;

for (const phase of ['plan', 'dayof', 'after'] as const) {
  test(`the ${phase} phone bar is the owner's five, in the tree's own words`, () => {
    const bar = buildCustomerMenuTree(EVENT_ID, {
      phase,
      websiteEnabled: true,
      seatingEnabled: true,
      studioRows: studioRowsFor(WEDDING),
    });
    assert.deepEqual(bar.map((m) => [m.key, m.label]), BARS[phase]);
    // Every tab opens a page the ☰ list also opens, under the SAME word.
    const rows = rail(WEDDING, phase).flatMap((g) => g.items);
    for (const tab of bar) {
      const path = tab.href.split('?')[0];
      // The exact door first: More Services' door is Home WITH the menu open
      // (`?more=services`, owner 2026-10-02 tracker d1), so its path alone is
      // Home's. A tab that only adds a view to its row's page (Suppliers'
      // `?tab=build` after the day) falls back to the path.
      const row = rows.find((r) => r.href === tab.href) ?? rows.find((r) => r.href === path);
      assert.ok(row, `${phase}: the ${tab.key} tab opens ${path}, which no ☰ row opens`);
      // One page, one word — save the owner's one short bar word (More), which lives
      // in ONE map (`PHONE_BAR_SHORT`) and nowhere else.
      const expected = PHONE_BAR_SHORT[tab.key] ?? row!.label;
      assert.equal(tab.label, expected, `${phase}: one page, two words (${row!.label} / ${tab.label})`);
    }
  });
}

test('the bar\'s registry defaults say the tree\'s words — the bar overlays them FIRST', () => {
  /*
    `customer-bottom-nav.tsx` renders `slot?.label ?? m.label`, and prod
    `nav_slot_override` holds no rows, so these defaults ARE what a phone
    shows. A stale "Overview" or "Guests" here would survive every tree test.
    The rail overlays `customer.sidebar.<key>` the same way.
  */
  const bySlot = new Map(NAV_SLOT_DEFAULTS.map((s) => [s.key, s]));
  for (const phase of ['plan', 'dayof', 'after'] as const) {
    for (const [key, label] of BARS[phase]) {
      const slot = bySlot.get(`customer.bottom-nav.${key}`);
      assert.ok(slot, `customer.bottom-nav.${key} has no registry default — admin cannot rename the ${key} tab`);
      assert.equal(slot!.label, label, `customer.bottom-nav.${key} says "${slot!.label}", the tree says "${label}"`);
    }
  }
  for (const [key, label] of FIVE) {
    const slot = bySlot.get(`customer.sidebar.${key}`);
    assert.ok(slot, `customer.sidebar.${key} has no registry default`);
    assert.equal(slot!.label, label, `customer.sidebar.${key} says "${slot!.label}", the tree says "${label}"`);
  }
  // The retired slots are gone, so /admin/menus offers no rename for a dead tab.
  for (const retired of [
    'customer.bottom-nav.seats', 'customer.bottom-nav.now', 'customer.bottom-nav.checkin',
    'customer.bottom-nav.papic', 'customer.bottom-nav.schedule', 'customer.bottom-nav.review',
    'customer.bottom-nav.galleries',
  ]) {
    assert.ok(!bySlot.has(retired), `${retired} is still offered for a tab that no longer renders`);
  }
});

/* ══ 3 · THE SERVER → CLIENT BOUNDARY ════════════════════════════════════ */

test('product rows cross the boundary as plain strings, and the layout sends nothing else', () => {
  for (const row of studioRowsFor(WEDDING)) {
    assert.deepEqual(Object.keys(row).sort(), ['href', 'key', 'name']);
    for (const v of Object.values(row)) assert.equal(typeof v, 'string');
  }
  const layout = stripComments(readFileSync(join(WEB, 'app/dashboard/[eventId]/layout.tsx'), 'utf8'));
  assert.match(
    layout,
    /\(t\)\s*=>\s*\(\{\s*key:\s*t\.key,\s*href:\s*t\.href,\s*name:\s*t\.name\s*\}\)/,
    'the layout no longer narrows the product rows to key · href · name before ' +
      'handing them to client components — a function or component riding along ' +
      'is the 2026-09-23 outage',
  );
  // Every client consumer is handed the same list — the #5938 lesson: a caller
  // that is not passed the input silently loses the rows gated on it.
  assert.equal((layout.match(/studioRows=\{studioRows\}/g) ?? []).length, 1, 'the one bottom bar');
  const inputs = layout.slice(layout.indexOf('const eventRailInputs'));
  assert.match(inputs.slice(0, inputs.indexOf('};')), /studioRows,/, 'the rail (eventRailInputs)');
});

/* ══ 4 · NOTHING SILENTLY LOST ═════════════════════════════════════════════ */

for (const [label, profile] of [['wedding', WEDDING], ['date', DATE]] as const) {
  test(`${label}: every product page the event is offered lights a row, and no row opens a page twice`, () => {
    const matchRows = eventRailMatchRows({
      eventId: EVENT_ID, websiteEnabled: true,
      seatingEnabled: profile.enabledSurfaces.includes('seating'),
      studioRows: studioRowsFor(profile),
    });
    for (const r of studioRowsFor(profile)) {
      if (r.key === '__all__') continue;
      const lit = activeRailKey(matchRows, r.href.split('?')[0]!);
      assert.ok(lit, `${r.key} (${r.href}) lights no row — a page with no home in the menu`);
    }
    const rows = rail(profile).flatMap((g) => g.items);
    const hrefs = rows.map((r) => r.href);
    assert.equal(new Set(hrefs).size, hrefs.length, `two rows open one page: ${hrefs.join(' ')}`);
  });
}

test('a thin kind drops its rows, and an empty section is never drawn', () => {
  const groups = rail(DATE);
  const keys = groups.flatMap((g) => g.items.map((i) => i.key));
  assert.ok(!keys.includes('seat'), 'Seat plan shows for a kind without seating');
  assert.ok(groups.every((g) => g.items.length > 0), 'a section renders over nothing');
});

test('an unknown future product lights Home (Your services) — never nowhere', () => {
  const rows = eventMenuRows(
    buildEventMenuSections(EVENT_ID, {
      websiteEnabled: true,
      studioRows: [...studioRowsFor(WEDDING), { key: 'panew', href: `${BASE}/studio/panew`, name: 'Panew' }],
    }),
  );
  const home = rows.find((r) => r.key === 'home')!;
  assert.ok(eventMenuRowClaims(home).includes(`${BASE}/studio/panew`), 'an unplaced product was dropped');
  assert.ok(!rows.some((r) => r.key === 'panew'), 'a product became a menu row again');
});

/* ══ 5 · EVERY OLD ROW'S PAGE LIGHTS ITS NEW HOME ══════════════════════════ */

test('each page that lost its row lights the pillar that holds it (one resolver)', () => {
  const matchRows = eventRailMatchRows({
    eventId: EVENT_ID, websiteEnabled: true, seatingEnabled: true, studioRows: studioRowsFor(WEDDING),
  });
  const HOMES: Array<[string, string]> = [
    ['', 'home'],
    ['/guests', 'guests'], ['/guests/checkin', 'guests'], ['/hosts', 'guests'],
    ['/event-qr', 'guests'], ['/people', 'guests'],
    ['/vendors', 'explore'], ['/budget', 'home'],
    ['/launch', 'launch'], ['/website/editor', 'launch'], ['/story', 'launch'],
    ['/schedule', 'home'], ['/studio/mood-board', 'launch'], ['/monogram', 'launch'],
    // `/suite` left 2026-10-02 (owner, tracker d1): the page is gone and its
    // address forwards to the More menu (lib/legacy-redirects.ts) — never rendered.
    // More left the menu (owner 22 Oct 2026): the services live on Home › Your services, so their pages light Home.
    ['/studio', 'home'],
    // This event's photos — Memories, the fifth tab (owner 23 Oct 2026) — and the after-day sources hub with them.
    ['/memories', 'memories'], ['/galleries', 'memories'],
    ['/studio/papic', 'home'], ['/studio/patiktok', 'home'], ['/studio/pakanta', 'home'],
    ['/studio/setnayan-ai', 'home'],
    // R4: the seat plan is Guests › Seats (the page lands everyone there), so it lights Guests.
    ['/seating', 'guests'],
  ];
  for (const [p, key] of HOMES) {
    assert.equal(activeRailKey(matchRows, `${BASE}${p}`), key, `${p || '(home)'} does not light ${key}`);
  }
});

/* 🔁 UPDATED ON PURPOSE, 2026-11-08 — NOT WEAKENED. Owner, DECISION_LOG 2026-11-07 "no Refer a couple tile": "NO NEED".
   The row left the menu (22 Oct) and now the account sheet too: its tiles are Help · Show me around · Sign out on every
   sheet (held by app/_components/account-switcher/the-supplier-sheet-order.test.ts). It stays out of the menu. */
test('Refer a couple is in neither the menu nor the account sheet (owner 7 Nov 2026, "NO NEED")', () => {
  const switcher = stripComments(
    readFileSync(join(WEB, 'app/_components/account-switcher/account-switcher.tsx'), 'utf8'),
  );
  assert.doesNotMatch(switcher, /href=\{referHref\}/, 'the account sheet draws a Refer a couple link again');
  assert.doesNotMatch(switcher, /Refer a couple/, 'the account sheet names Refer a couple again');
});

/* ══ 6 · 3D PLAN LIVES IN SEAT PLAN — WHICH LIVES IN GUESTS › SEATS (R4) ══ */

/* `/plan3d` is a forward to Seats' 3D room since R4 — never a page to light. */
const THREE_D_PAGES = ['/seating/lab', '/seating/lab?mode=play'];

test('no surface draws a 3D Plan row — rail and ☰, phone bar', () => {
  for (const phase of ['plan', 'dayof', 'after'] as const) {
    const rows = rail(WEDDING, phase).flatMap((g) => g.items);
    assert.ok(
      !rows.some((r) => r.key === 'pa3d' || r.label === '3D Plan'),
      `${phase}: the rail / ☰ still draws a 3D Plan row`,
    );
    const bar = buildCustomerMenuTree(EVENT_ID, {
      phase, websiteEnabled: true, seatingEnabled: true, studioRows: studioRowsFor(WEDDING),
    });
    assert.ok(!bar.some((m) => (m.key as string) === 'pa3d' || m.label === '3D Plan'), `${phase}: the phone bar has a 3D Plan tab`);
  }
});

test('the 3D pages light Guests on the rail, exactly as /seating does', () => {
  for (const websiteEnabled of [true, false]) {
    const matchRows = eventRailMatchRows({ eventId: EVENT_ID, websiteEnabled, seatingEnabled: true, studioRows: studioRowsFor(WEDDING) });
    for (const p of ['/seating', ...THREE_D_PAGES.map((x) => x.split('?')[0]!)]) {
      assert.equal(activeRailKey(matchRows, `${BASE}${p}`), 'guests', `${p} does not light Guests on the rail (Maker: ${websiteEnabled})`);
    }
  }
});

test('the 3D pages light the Guests tab on the phone, as /seating does', () => {
  const bar = buildCustomerMenuTree(EVENT_ID, {
    websiteEnabled: true, seatingEnabled: true, studioRows: studioRowsFor(WEDDING),
  });
  const guests = bar.find((m) => m.key === 'guests')!.activeMatch as string[];
  assert.ok(guests.includes(`${BASE}/seating`), '/seating lights no tab on the phone');
  assert.ok(!(bar.find((m) => m.key === 'launch')!.activeMatch as string[]).includes(`${BASE}/seating`), 'two tabs light the seat plan');
  assert.ok(!bar.some((m) => (m.key as string) === 'seat'), 'the phone bar grew a Seat plan tab');
});

test('with no Maker, /seating and the 3D pages still light Guests — never nowhere', () => {
  const rows = eventMenuRows(
    buildEventMenuSections(EVENT_ID, { websiteEnabled: false, seatingEnabled: true, studioRows: studioRowsFor(WEDDING) }),
  );
  assert.ok(!rows.some((r) => r.key === 'launch' || r.key === 'seat'), 'a Maker or Seat plan row with no Maker');
  const guests = eventMenuRowClaims(rows.find((r) => r.key === 'guests')!);
  for (const p of ['/seating', '/seating/lab']) {
    assert.ok(guests.includes(`${BASE}${p}`) || guests.includes(`${BASE}/seating`), `${p} lights nothing where there is no Maker`);
  }
});

test('the pa3d key survives — still offered, absorbed by rule, and never silently lost', () => {
  // Still in the Suite-parity product list (`studio-menu-adapts-to-event`).
  assert.ok(studioRowsFor(WEDDING).some((r) => r.key === 'pa3d'), 'pa3d left railToolsSignedIn — the Suite parity breaks');
  assert.equal(STUDIO_ABSORBED.pa3d?.into, 'guests', 'pa3d is no longer absorbed into Guests (the Seat plan’s home since R4) by the documented rule');
  /* ⚠ NOT A DROP. Guests is a row of every event, so the 3D view is always claimed — Maker or not, seating or not. */
  const rows = eventMenuRows(
    buildEventMenuSections(EVENT_ID, { seatingEnabled: false, studioRows: studioRowsFor(WEDDING) }),
  );
  const claimed = rows.flatMap((r) => eventMenuRowClaims(r));
  assert.ok(claimed.some((c) => `${BASE}/seating/lab`.startsWith(c)), 'the 3D Plan is lost with no seating claim');
});

test('the seat plan still opens the 3D view, and /plan3d forwards to it (R4)', () => {
  const src = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
  const editor = src('app/dashboard/[eventId]/seating/_components/seating-editor.tsx');
  const frame = src('app/dashboard/[eventId]/seating/_components/seating-frame.tsx');
  const lab = src('app/dashboard/[eventId]/seating/lab/_components/seating-lab-3d.tsx');
  // L6 (R5): the 3D room's home is Guests › Seats › 3D — the 2D plan links straight there, not through the lab's forward.
  assert.match(editor, /labUrl\s*=\s*guestsViewHref\(eventId, 'seats', \{ seat: '3d' \}\)/, 'the 2D seat plan lost its URL to the 3D view');
  assert.match(editor, /<SeatingViewSegment\b/, 'the 2D seat plan lost its List · 2D · 3D segment');
  assert.match(frame, /key:\s*'3d',\s*label:\s*'3D'/, 'the segment lost its 3D option');
  assert.doesNotMatch(lab, /\/plan3d`/, 'the 3D view still links the retired control centre — it forwards to Seats’ 3D room');
  // 6 Dec 2026 (B4): /plan3d is a row of the middleware list, landing exactly where guestsViewHref says.
  assert.equal(legacyRedirectTarget('/dashboard/E1/plan3d'), guestsViewHref('E1', 'seats', { seat: '3d' }));
});
