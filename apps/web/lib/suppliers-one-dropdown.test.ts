/**
 * suppliers-one-dropdown.test.ts — 🛒 SUPPLIERS' TOP ROW IS FIND · BUILD · BOOK, AND EVERY OLD DOOR STILL LANDS.
 *
 * ⚠ SUPERSEDED IN PART, 2026-11-17 (owner: *"technically this is like search, view cart and ordered on a shopping
 * app"* · *"the find build book"*; drawing v15 — it overturns the 30 Oct one-selector rule for Suppliers ONLY). Tests 1
 * and 2 now hold the new row: three plain steps with READ badges (cart = picks not yet asked · orders = a first payment
 * to make), no dropdown, no fraction, no ▶. Test 3 (every old door lands) is unchanged. The history below is kept.
 *
 * Owner 2026-10-30, "all yes" (DECISION_LOG "ONE SELECTOR FOR EVERY PAGE — COUPLE · SUPPLIER · ADMIN"): the segmented
 * Find | Build | Booked row becomes the same `Page · View ▾` dropdown. Owner 2026-11-02 ("BOOKED IS JUST THE TEAM"):
 * *"no just schedule"* · *"and booked-team will just be booked."* — Booked's Team · Budget · Schedule parts are gone.
 * Held, each as a PROPERTY:
 *   1. ONE dropdown on the row (the shared compact PickMenu), at rest and pinned alike — no segmented row anywhere on
 *      the Suppliers screen, and no Booked part row (`booked-part-row.tsx` is deleted).
 *   2. The dropdown lists exactly Find · Build · Booked — never Schedule or Budget — Build and Booked with counts.
 *   3. Every old address still lands: each `?tab=` key opens its body, `?part=budget|schedule` FORWARDS to its own page
 *      with its query, `?settings=1` opens the ⚙ sheet.
 *
 * ⚠ SUPERSEDED AGAIN, 1 Dec 2026 (owner, "Approve it" — DECISION_LOG "SIMPLER EVENT DASHBOARD DRAWING APPROVED"): the
 * face is booked + still needed in one list; Find is the "Find suppliers" button and Build a row in ⚙. Tests 1 and 2 hold
 * that; test 3 (every old door lands) is unchanged.
 *
 * ⚠ SUPERSEDED AGAIN, 3 Dec 2026 (owner, "Approve it" — DECISION_LOG 2026-12-03 "OWNER APPROVED", drawing
 * `suppliers_simplest_2026-12-02`): the face is retired; the row is ONE switch, Find | My list, and the tab opens on
 * Find. Tests 1 and 2 hold that; test 3 (every old door lands) is unchanged.
 *
 * Sabotage (2026-11-02, each reverted, each red): a `Booked · Schedule` option put back in `faceOptions` (2) · the
 * `?part=schedule` forward deleted (3) · an `<ISegmented` put back in the row (1).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { BUDGET_BUILD_TABS } from './budget-build';
import { SUPPLIERS_MODES, SUPPLIERS_MODE_TAB, suppliersModeOfTab, suppliersOpeningTab } from './suppliers-shell';

const V = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'vendors');
const read = (...p: string[]) => stripComments(readFileSync(join(...p), 'utf8'));
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

test('1 · the pinned row is the ONE switch, Find | My list — no steps, no dropdown, no fraction (owner 3 Dec 2026)', () => {
  // DECISION_LOG 2026-12-03 "OWNER APPROVED", drawing `suppliers_simplest_2026-12-02` S1: "Suppliers ⚙" is the title row;
  // the pinned row under it is `Find | My list` (the shipped PillSelector). PR 2: Builds left (Sets live on My list), so
  // the row is the switch at every moment — there is no third body to come back from.
  const shell = read(V, '_components', 'services-takeover.tsx');
  const at = shell.indexOf('data-suppliers-stick=""');
  const row = shell.slice(shell.lastIndexOf('<div', at), shell.indexOf('{/* ── ONE BODY', at));
  assert.equal(count(row, /<PickMenu\b/g), 0, 'a dropdown is back on the Suppliers row');
  assert.doesNotMatch(row, /data-sup-row-next|SUPPLIERS_NEXT_MODE/, 'the ▶ next button is back');
  assert.doesNotMatch(row, /<CoverCount\b|sup-row-filled|tally\.filled/, 'a fraction is back on the row');
  assert.doesNotMatch(row, /SUPPLIERS_MODES\.map\(|data-sup-step=/, 'the retired Find · Build · Book steps are back');
  assert.equal(count(row, /<PillSelector\b/g), 1, 'the row is not the one Find | My list switch');
  assert.match(row, /<PillSelector[\s\S]*?options=\{switchOptions\}/, 'the switch is not drawn from SUPPLIERS_SWITCH');
  assert.match(shell, /const switchOptions = SUPPLIERS_SWITCH\.map\(/, 'the switch is not drawn from SUPPLIERS_SWITCH');
  assert.doesNotMatch(row, /data-sup-back=""|onSwitch/, 'a way back (or a row that is sometimes not the switch) is back');
  // No title row (owner 11 Dec 2026): the ⚙ ends the date · place line — never a lone ⚙ on its own row (2 Dec 2026).
  assert.match(shell, /<PageMasthead title="Suppliers" \/>\s*\{factsSlot \|\| waitsLine \|\| gear \? \(\s*<div className="flex items-center gap-2" data-suppliers-facts-row="">/, 'the ⚙ does not share the date · place line');
  assert.doesNotMatch(shell, /data-sup-title=""/, 'the "Suppliers ⚙" title row is back');
  for (const f of ['services-takeover.tsx', 'booked-body.tsx', 'my-list.tsx', 'find-grid.tsx']) {
    const src = read(V, '_components', f);
    assert.equal(count(src, /<ISegmented\b|<ISeg\b|I_SEGMENTED_CLASS|<PillTrack\b|role="tablist"|data-sup-face/g), 0, `${f} draws a segmented row`);
  }
  for (const gone of ['booked-part-row.tsx', 'booked-part-page.tsx']) {
    assert.ok(!existsSync(join(V, '_components', gone)), `${gone} is back — Booked is just the team`);
  }
});

test('2 · Builds left ⚙ — the saved builds are Sets on My list; the tab opens on Find', () => {
  assert.deepEqual([...SUPPLIERS_MODES], ['find', 'list']);
  const rows = read(V, '_components', 'suppliers-settings-rows.tsx');
  assert.doesNotMatch(rows, /Plan and compare builds|goToBuildTab\('build'\)/, '⚙ points at a Build body that is gone');
  const page = read(V, 'page.tsx');
  // No `?tab=` opens Find (README Q1, the drawing's choice).
  // The one exception: while hosts can still name who worked the event, a bare open lands on My list, where that is.
  assert.match(page, /const initialTab = suppliersOpeningTab\(\{/, 'the page picks its opening tab some other way');
  assert.equal(suppliersOpeningTab({ named: null, asksFind: false, addsOpen: false }), SUPPLIERS_MODE_TAB.find, 'the page no longer opens on Find');
  assert.equal(suppliersOpeningTab({ named: null, asksFind: true, addsOpen: true }), SUPPLIERS_MODE_TAB.find, 'an address that asks for Find opens elsewhere');
  assert.doesNotMatch(page, /buildLine=|buildSettingsLine/, 'the ⚙ Builds row came back');
  assert.match(page, /setsSlot=\{/, 'Sets ▾ left My list');
});

test('3 · every old address still lands on the same view', () => {
  // Each `?tab=` key opens a body, and the body's own key is one of them (the bus is unchanged).
  for (const tab of BUDGET_BUILD_TABS) assert.ok(['find', 'list'].includes(suppliersModeOfTab(tab)), tab);
  for (const [mode, tab] of Object.entries(SUPPLIERS_MODE_TAB)) assert.equal(suppliersModeOfTab(tab), mode);
  const shell = read(V, '_components', 'services-takeover.tsx');
  assert.match(shell, /new URLSearchParams\(window\.location\.search\)\.get\('tab'\)/, 'a `?tab=` written while loading is no longer adopted');
  assert.match(shell, /window\.addEventListener\(BB_TAB_EVENT, onTab\)/, 'the bus no longer swaps the body');
  const page = read(V, 'page.tsx');
  assert.match(page, /if \(sp\.part === YOUR_TEAM_BUDGET_PART\) redirect\(budgetPageHref\(eventId, \{ pay: sp\.pay \}\)\);/, 'an old `?part=budget` no longer lands on the Budget page');
  assert.match(page, /if \(sp\.part === BOOKED_SCHEDULE_PART\) \{\s*redirect\(\s*schedulePageHref\(eventId, \{ view: sp\.view,/, 'an old `?part=schedule` no longer lands on the Schedule page with its view');
  assert.match(page, /settingsOpenAtFirst=\{/, '`?settings=1` no longer opens the ⚙ sheet');
  const sched = read(V, '..', 'schedule', 'page.tsx');
  assert.match(sched, /viewParam === 'preparation' \|\| viewParam === 'event-day'/, '`?view=` no longer picks the view');
});
