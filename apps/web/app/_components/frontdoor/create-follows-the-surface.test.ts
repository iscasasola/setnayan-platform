/**
 * create-follows-the-surface.test.ts — the button makes what THIS place makes.
 *
 * 🔴 THE BUG, IN THE OWNER'S WORDS (2026-08-26): *"this needs to change
 * depending on where they are. Home - Create Event. Shop - Create Service Card.
 * HQ - Create what?"* One hardcoded `+ Create event` rendered on all six
 * signed-in trees, so **a supplier standing in their own Shop was one press from
 * a couple's wedding wizard.** That is a wrong button, not a matter of taste.
 *
 * 2026-10-22: the couple's "+ Create event" left the bar entirely (owner,
 * "Create lives on the Events board"). 2026-12-01: the Shop's "+ Create service card"
 * left too (five tabs) — the card is made from the Service cards tab's Add.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..', '..', '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

test('a surface that says nothing draws NO create button (owner 2026-10-22)', () => {
  // ⛔ TURNED AROUND ON PURPOSE. Until 2026-10-22 this pinned the default
  // "+ Create event"; the owner then took it out of the bar at every width
  // ("Create lives on the Events board"). The default is now nothing, and
  // `the-top-bar-creates-no-event.test.ts` renders the bar to prove it.
  const shell = read('app/_components/frontdoor/front-door-shell.tsx');
  assert.ok(!/\/dashboard\/create-event/.test(shell), 'the shared bar links at the create flow again');
  assert.match(shell, /\{createSlot\}/, 'the shell stopped rendering the surface\'s own slot');
  // `??` would bring a fallback back for `undefined` — the very default that left.
  assert.ok(!/createSlot \?\? \(/.test(shell), 'a ?? fallback would bring the default button back');
});

test('🏠 Unihome v5: the RAIL carries "Create an event" on Home only — never the bar (owner-approved 23 Nov 2026)', () => {
  // DECISION_LOG "UNIHOME v5 APPROVED": the labelled button floats on a phone and sits at the TOP OF THE LEFT RAIL on a
  // computer. It is its own component, mounted in the rail only while the page is Home — the bar stays create-free.
  const shell = read('app/_components/frontdoor/front-door-shell.tsx');
  assert.match(shell, /\{pathname === homePath \? <RailHomeCreate \/> : null\}/, 'the rail create is no longer Home-only');
  const create = read('app/_components/frontdoor/rail-home-create.tsx');
  assert.match(create, /href="\/dashboard\/create-event"/, 'the rail create no longer opens the shipped New event sheet');
  assert.match(create, /className="fd-rail-create"/, 'the rail create lost its ≥1280-only seat');
});

/*
  🔁 FLIPPED ON PURPOSE, 2026-12-01 (five tabs, owner "yes to all"; brief § 11.1 "Service cards → the Service cards tab;
  doors removed: top bar '+ Create service card' …"). The Shop's bar makes nothing now — the card is made from the
  Service cards tab's one main button, "Add a service card". What this holds is unchanged in kind: the press that makes a
  card opens THE MAKER ITSELF (never a page of links to it), and the bar never offers a couple's wedding.
*/
test('the Service cards tab makes a service card, and the press opens the maker — the bar makes nothing', () => {
  const vendor = read('app/vendor-dashboard/layout.tsx');
  assert.doesNotMatch(vendor, /createSlot=\{/, 'the supplier bar grew a create button again');
  assert.doesNotMatch(vendor, /\+ Create service card/, 'the bar’s "+ Create service card" came back (its one home is the Service cards tab)');
  const tab = read('app/vendor-dashboard/services/page.tsx');
  assert.match(tab, /label="Add a service card"/, 'the Service cards tab lost its Add');
  // ⚠ THIS ASSERTION HAS PINNED A BROKEN DESTINATION ONCE ALREADY, AND PASSED THROUGHOUT (an anchor that existed on a
  // page whose redirect ate the fragment). Existing is not reachable, so what is asserted is the DESTINATION KIND.
  assert.match(tab, /href=\{SERVICE_MAKER_HREF\}/, 'the Add stopped using the one shared maker href');
  const maker = read('app/vendor-dashboard/services/new/page.tsx') + read('app/vendor-dashboard/services/new/_components/new-service-maker.tsx');
  assert.match(maker, /<CanvasMaker/, 'the create route stopped rendering the maker');
  assert.ok(maker.length > 500, 'the maker route read back empty — this check is pointed at nothing');
  assert.ok(!/\/dashboard\/create-event/.test(vendor + tab), 'the Shop still links a supplier at the couple wizard');
});

test('HQ makes nothing — and null is how it says so', () => {
  const admin = read('app/admin/layout.tsx');
  assert.match(admin, /createSlot=\{null\}/, 'HQ grew a create button again');
});

test('the locked gold treatment is reused, never re-styled per surface', () => {
  // Owner-locked 2026-08-14: one chrome, one button colour. A surface may change
  // the words and the destination; it may not invent its own button.
  // 🔁 Since 1 Dec 2026 no surface hands the bar a create button (the Shop's left — five tabs), so what holds is that
  // nobody brings one back in a look of its own: the bar's treatment is the shell's, and no layout hand-styles one.
  const vendor = read('app/vendor-dashboard/layout.tsx');
  assert.doesNotMatch(vendor, /fd-btn-gold/, 'the supplier layout draws its own bar button again');
  assert.match(read('app/_components/frontdoor/front-door.css'), /\.fd-btn-gold\b/, 'the locked treatment is gone from the shell');
});

test('the slot is threaded, not swallowed by the rail', () => {
  // Both admin and vendor mount AppRailShell, which wraps FrontDoorShell. If the
  // rail forgets to pass it on, both surfaces silently fall back to the default
  // and every assertion above still passes on its own file.
  const rail = read('app/_components/frontdoor/app-rail-shell.tsx');
  assert.match(rail, /createSlot=\{createSlot\}/, 'the rail stopped passing the slot through');
  assert.match(rail, /createSlot\?: React\.ReactNode;/, 'the rail stopped accepting the slot');
});

test('exactly two surfaces override it — everyone else is untouched', () => {
  // A floor and a ceiling: if this grows silently, the "one chrome" lock is
  // being eroded one layout at a time.
  const layouts = [
    'app/(shell)/layout.tsx',
    'app/dashboard/(account)/layout.tsx',
    'app/(hub)/layout.tsx',
    'app/dashboard/[eventId]/layout.tsx',
  ];
  for (const l of layouts) {
    assert.ok(!/createSlot/.test(read(l)), `${l} started overriding the create button`);
  }
});
