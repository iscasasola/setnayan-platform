/**
 * booked-is-the-team.test.ts — 📅 SUPPLIERS › BOOKED IS THE TEAM, CONNECTED TO THE SCHEDULE AND THE BUDGET.
 * (Was `booked-is-team-budget-schedule.test.ts`. Owner 2026-11-02, "BOOKED IS JUST THE TEAM": *"no just schedule"* ·
 * *"and booked-team will just be booked."* — the Team · Budget · Schedule parts went; the connections below stayed.)
 *
 * Owner 2026-10-29, *"so booked has budget and schedule."* · 2026-10-30, live on the iPhone app: *"Booked does not
 * collapse and i still do not see schedule and budget properly connected to each other here."* · *"i was hoping this
 * would be a single row"* (the verbs). The approved final Suppliers design is the contract
 * (`carry-2026-10-29/suppliers-final-proto/`, its `renderTeam` / `teamFold` / `renderBudget` / `renderSchedule`).
 *
 * What is held here, each as a PROPERTY, executed where it can be:
 *   1. Booked is the team: no parts, no part row, Schedule and Budget never drawn inside Suppliers — their old
 *      `?part=` addresses forward to their own pages.
 *   2. A Team row's CALL TIME is the Schedule's moment — the ONE rule (`earliestTaggedBlock`) the call-time emails
 *      use too — and a refused Schedule read is said, never drawn as "no call time".
 *   3. A Team row's PAYMENT PLAN is the Pay sheet's own rows (`readBookedPlans`), the next instalment marked; a
 *      refused read is said, never drawn as "nothing to pay".
 *   4. ONE row open at a time, and the opened row's verbs are ONE row of equal tiles.
 *   5. The Budget page's supplier row opens the SAME Pay sheet the Team row's Pay opens.
 *   6. Only the hosts and the coordinator show a moment to guests (owner 2026-10-29).
 *
 * Sabotage (2026-10-30, each reverted, each red — 1 failing test apiece): `earliestTaggedBlock` keeping the LATEST
 * moment · `callTimeFor` mapping a refused read (null) to `none` · `.bk-tiles` back to `display:flex;flex-wrap:wrap` ·
 * `toggleBlockVisibility` without its host check.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { earliestTaggedBlock } from './coordinator-broadcasts';
import { bookedClock, callTimeFor, planFor } from './booked-rows';
import type { RosMetaMap } from './schedule-ros';
import type { SupplierRow } from './budget-page-view';

const APP = join(process.cwd(), 'app', 'dashboard', '[eventId]');
const read = (...p: string[]) => stripComments(readFileSync(join(APP, ...p), 'utf8'));

test('1 · Booked is the team — no parts, and Schedule and Budget are never drawn inside Suppliers', () => {
  for (const gone of ['booked-part-row.tsx', 'booked-part-page.tsx']) {
    assert.ok(!existsSync(join(APP, 'vendors', '_components', gone)), `${gone} is back`);
  }
  const page = read('vendors', 'page.tsx');
  assert.doesNotMatch(page, /<CoupleSchedulePage\b|<BudgetPage\b|<BookedPartPage\b/, 'Suppliers draws a Home page inside itself again');
  assert.doesNotMatch(read('vendors', '_components', 'booked-body.tsx'), /BookedPartRow|parts\?:/, 'the Booked body grew a part row again');
  // Each old address forwards to its own page.
  assert.match(page, /if \(sp\.part === BOOKED_SCHEDULE_PART\) \{\s*redirect\(\s*schedulePageHref\(eventId,/);
  assert.match(page, /if \(sp\.part === YOUR_TEAM_BUDGET_PART\) redirect\(budgetPageHref\(eventId,/);
  // …and the Schedule page asks for no Suppliers frame.
  assert.doesNotMatch(read('schedule', 'page.tsx'), /inBooked|BookedPartRow|booked\?: string/, 'the Schedule page knows a Booked frame again');
});

test('2 · the call time is the Schedule’s earliest tagged moment — one rule, honest when unread', () => {
  const blocks = [
    { block_id: 'cer', label: 'Ceremony', start_at: '2026-12-18T14:00:00.000Z' },
    { block_id: 'ingress', label: 'Ingress & setup', start_at: '2026-12-18T08:00:00.000Z' },
    { block_id: 'rec', label: 'Reception', start_at: '2026-12-18T17:30:00.000Z' },
  ];
  const meta: RosMetaMap = new Map([
    ['cer', { responsible_party: null, responsible_vendor_ids: ['v-a'] }],
    ['ingress', { responsible_party: null, responsible_vendor_ids: ['v-a', 'v-b'] }],
    ['rec', { responsible_party: null, responsible_vendor_ids: ['v-c'] }],
  ]);
  assert.equal(earliestTaggedBlock(blocks, meta, 'v-a')?.label, 'Ingress & setup', 'not the EARLIEST tagged moment');
  assert.equal(earliestTaggedBlock(blocks, meta, 'v-c')?.label, 'Reception');
  assert.equal(earliestTaggedBlock(blocks, meta, 'v-z'), null, 'a supplier on no moment was given a call time');

  // The wall clock as written (a UTC column holding the venue's clock) — never converted.
  assert.equal(bookedClock('2026-12-18T08:00:00.000Z'), '8:00 AM');
  const times = new Map([['v-a', { startAt: '2026-12-18T08:00:00.000Z', label: 'Ingress & setup' }]]);
  assert.deepEqual(callTimeFor(times, 'v-a'), { kind: 'set', clock: '8:00 AM', moment: 'Ingress & setup' });
  assert.deepEqual(callTimeFor(times, 'v-b'), { kind: 'none' });
  assert.deepEqual(callTimeFor(null, 'v-a'), { kind: 'unread' }, 'a refused Schedule read became "no call time"');
  assert.equal(callTimeFor(undefined, 'v-a'), null);

  // Both readers ask the one rule; nobody keeps a copy.
  assert.match(readFileSync(join(process.cwd(), 'lib', 'coordinator-broadcasts.ts'), 'utf8'), /const earliest = earliestTaggedBlock\(blocks, meta, vendor\.vendor_id\);/);
  assert.match(readFileSync(join(process.cwd(), 'lib', 'booked-call-times.server.ts'), 'utf8'), /earliestTaggedBlock\(blocks, meta, vendorId\)/);
  assert.match(read('vendors', '_components', 'booked-slot.tsx'), /readBookedSchedule\(supabase, eventId, bookedIds\)/);
});

test('3 · the plan rows are the Pay sheet’s own rows; a refused read is said', () => {
  const now = new Date('2026-11-01T04:00:00Z');
  const plan = {
    steps: [
      { seq: 1, label: 'First payment', amount_php: 90_000, due_date: '2026-10-20', amount_kind: 'fixed' as const, percent_bps: null, state: 'paid' as const },
      { seq: 2, label: 'Second', amount_php: 45_000, due_date: '2026-10-25', amount_kind: 'fixed' as const, percent_bps: null, state: 'due' as const },
      { seq: 3, label: 'Balance', amount_php: 45_000, due_date: '2026-12-11', amount_kind: 'fixed' as const, percent_bps: null, state: 'due' as const },
    ],
    clearedAt: null,
    isDefaultSeeded: false,
  };
  const p = planFor(plan, true, null, true, true, now);
  assert.ok(p && p.kind === 'plan');
  assert.deepEqual(
    p.rows.map((r) => [r.label, r.state, r.next, r.late]),
    [
      ['First payment', 'paid', false, false],
      ['Second', 'due', true, true],
      ['Balance', 'due', false, false],
    ],
    'the plan rows lost their order, the next mark, or the late flag',
  );
  // No plan: the ledger's paid figure and dated dues, the first one next.
  const money: SupplierRow = {
    vendorId: 'v', name: 'V', initials: 'V', service: 'x', agreedPhp: 100, paidPhp: 40, owedPhp: 60,
    dues: [{ label: 'Balance', dueDate: '2026-12-01', amountPhp: 60, daysUntilDue: null, overdue: false }], status: 'owing',
  };
  const l = planFor(null, true, money, true, true, now);
  assert.ok(l && l.kind === 'ledger');
  assert.deepEqual(l.rows.map((r) => [r.state, r.amountPhp, r.next]), [['paid', 40, false], ['due', 60, true]]);
  // Neither answered → said. Never "nothing to pay".
  assert.deepEqual(planFor(null, false, null, false, true, now), { kind: 'unread' });
  assert.equal(planFor(null, true, null, true, false, now), null, 'a supplier with no price drew a plan');
});

test('4 · ONE row open at a time; the opened row’s verbs are ONE row of equal tiles', () => {
  const row = read('vendors', '_components', 'booked-row.tsx');
  assert.match(row, /const \[openId, setOpenId\] = useState<string \| null>\(firstOpen\)/, 'the Team list no longer holds ONE open id');
  assert.match(row, /open=\{openId === r\.vendorId\}/);
  assert.match(row, /const toggle = \(id: string\) => setOpenId\(\(cur\) => \(cur === id \? null : id\)\);/);
  assert.match(row, /onToggle=\{\(\) => toggle\(r\.vendorId\)\}/);
  assert.match(row, /className="bk-exp" inert=\{!open\}/, 'the fold is no longer inert while closed');
  // On a phone the fold opens under its row; from 1024 the list's right column holds it — the SAME component.
  assert.match(row, /<div className="bk-exp" inert=\{!open\}>\s*<div>\s*<BookedFold eventId=\{eventId\} row=\{row\}(?: counts=\{counts\})? \/>/);
  assert.match(row, /<BookedFold eventId=\{eventId\} row=\{openRow\}(?: counts=\{counts\})? \/>/, 'the wide right column draws its own fold');
  // The fold carries the call time, the plan, the feeds and the tiles — in that order.
  const fold = row.slice(row.indexOf('function BookedFold('));
  // 🕕 The times are `<TimesLines>` since 16 Nov (SCHEDULE MODEL: Crew call + On site from) — the same place in the fold.
  const order = ['<TimesLines', '<PlanRows', 'data-booked-feeds', '<VerbRow'].map((t) => fold.indexOf(t));
  assert.ok(order.every((i, k) => i > -1 && (k === 0 || i > order[k - 1]!)), `the fold's order is not call time · plan · feeds · tiles (${order})`);
  assert.match(fold.slice(fold.indexOf('<VerbRow')), /^<VerbRow[\s\S]*?\btiles\b/, 'the opened row’s verbs are not tiles');

  const body = read('vendors', '_components', 'booked-body.tsx');
  const rule = body.match(/\.bk-tiles\{([^}]*)\}/)?.[1] ?? '';
  assert.ok(rule, 'the tile row rule is gone');
  assert.match(rule, /grid-auto-flow:column/, 'the tiles wrap — they must be ONE row');
  assert.match(rule, /grid-auto-columns:minmax\(0,1fr\)/, 'the tiles are not equal');
  assert.doesNotMatch(rule, /flex-wrap/);
  // The short words, the full names.
  const rows = readFileSync(join(process.cwd(), 'lib', 'booked-rows.ts'), 'utf8');
  assert.match(rows, /cancel: \{ label: 'Cancel booking', tone: 'danger', tile: 'Cancel' \}/);
  assert.match(rows, /dispute: \{ label: 'Report a problem', tone: 'warn', tile: 'Report' \}/);
  assert.match(row, /label: tiles && v\.tile \? v\.tile : v\.label,\s*name: v\.label,/, 'a tile lost its full accessible name');
});

test('5 · the Budget page pays a Setnayan supplier through the SAME Pay sheet the Team row opens', () => {
  // The simplest Budget (owner-approved 3 Dec 2026): a supplier row opens its own view in the right pane (a sheet on a
  // phone); paying a supplier ON SETNAYAN from there is still the one Booked Pay sheet — never a second form.
  const screen = read('budget', '_components', 'budget-screen.tsx');
  assert.match(screen, /import\('\.\.\/\.\.\/vendors\/_components\/pay-sheet'\)\.then\(\(m\) => m\.PaySheet\)/, 'not the Booked Pay sheet');
  assert.match(screen, /onPay=\{setPaying\}/, 'the supplier view cannot reach the Pay sheet');
  assert.match(screen, /\{paying \? \(\s*<PaySheet\s+eventId=\{eventId\}\s+vendorId=\{paying\}/, 'the Pay sheet is not the one opened');
  const sheets = read('budget', '_components', 'budget-sheets.tsx');
  assert.match(sheets, /door === 'amount_to_pay' \? \(\s*<ActionButton[^>]*onClick=\{onPay\}/, 'a Setnayan supplier is offered a second form');
});

test('6 · only the hosts and the coordinator show a moment to guests', () => {
  const actions = read('schedule', 'actions.ts');
  assert.match(actions, /return await userHostsEvent\(supabase, userId, eventId\);/, 'the host check is not the one definition');
  assert.match(actions, /if \(desired && !\(await mayShowToGuests\(supabase, user\.id, eventId\)\)\) throw new Error\(ONLY_HOSTS_SHOW_GUESTS\);/);
  assert.match(actions, /is_public: formData\.get\('is_public'\) === 'on' && \(await mayShowToGuests\(supabase, user\.id, eventId\)\),/);
  assert.match(actions, /if \(patch\.is_public === true && !\(await mayShowToGuests\(supabase, user\.id, eventId\)\)\)/);
  const picks = read('schedule', 'activity-picks-actions.ts');
  assert.match(picks, /is_public: showToGuests,/, 'placed activity picks are shown to guests by anyone');
});

/*
 * 7 · THE 2026-11-12 CLEANUP (owner "Yes, build it", concept A — K1 · K2 · K3). Overturns the PR4 drawing's "Booked"
 * heading and its plain "Booked" pill; the Next: line, one row open at a time (test 4) and the tiles stay.
 */
test('7 · K1 no "Booked" heading · K2 a pill only when it says more · K3 "Used in" is one line', async () => {
  const body = read('vendors', '_components', 'booked-body.tsx');
  const row = read('vendors', '_components', 'booked-row.tsx');
  const booked = body.slice(body.indexOf('data-booked-section="booked"'));
  assert.doesNotMatch(booked.slice(0, 400), /<h2\b/, 'K1: the Booked section draws its heading again');
  assert.match(body, /<section data-booked-section="booked" aria-label="Booked">/, 'K1: the section lost its name');
  assert.match(body, /labelAs="h2" labelId="bk-waiting-h"/, 'K1: Waiting for their yes lost its heading');
  // K2 — the rule, executed; and every pill the rows draw passes through it.
  const { pillSaysMore } = await import('./booked-rows');
  assert.equal(pillSaysMore({ text: 'Booked', tone: 'ok' }), false);
  assert.equal(pillSaysMore({ text: 'Payment not received', tone: 'warn' }), true);
  // 2 → 1 on 2026-11-27: the greyed sample rows (`BookedRowsExample`) left with the Example look (owner R3).
  // 🔁 2 Dec 2026 (owner's phone, "Waiting for your first payment" twice): the row draws its pill through
  // `bookedPillShows`, which runs `pillSaysMore` first and then stands the first-payment pill down beside its Next line.
  assert.equal((row.match(/bookedPillShows\(row\.pill, n\)/g) ?? []).length, 1, 'K2: a row draws its pill without the rule');
  const src = stripComments(readFileSync(join(process.cwd(), 'lib', 'booked-rows.ts'), 'utf8'));
  assert.match(src, /export function bookedPillShows\([^]*?\n  if \(!pillSaysMore\(pill\)\) return false;/, 'K2: the one-saying rule skips pillSaysMore');
  assert.match(row, /className=\{`\$\{PILL\} bg-sn-accent\/10 text-sn-accent`\}>\{WAITING_PILL\}/, 'K2: the waiting pill is gone');
  // K3 — one line, no chips.
  const feeds = row.slice(row.indexOf('data-booked-feeds=""'), row.indexOf('data-booked-feeds=""') + 200);
  assert.match(feeds, /Used in: <span className="text-ink\/70">\{row\.feeds\.join\(' · '\)\}<\/span>/, 'K3: the feeds are not one line');
  assert.doesNotMatch(feeds, /row\.feeds\.map/, 'K3: the chips came back');
  // The fold's one column never outgrows the row — an auto track grew to the pickers' width and the clip cut them (2026-11-13).
  assert.match(row, /className="grid min-w-0 grid-cols-\[minmax\(0,1fr\)\][^"]*" data-booked-fold=/, 'the fold’s column can outgrow the row again');
});
