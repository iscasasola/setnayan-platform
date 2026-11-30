/**
 * 💍 AUTO ARRANGE NEVER MOVES THE COUPLE (walkthrough 29 Nov 2026, N2; Guests › Seats › ⋯ Auto arrange).
 *
 * The fault, on the owner's own event: "Seat everyone again" opened a preview reading "33 of 33 seated" while 35 sat,
 * and its diff carried "Sweetheart Table −2". Every unlocked seat came off — the couple's too — and the seater never
 * fills a sweetheart table nor seats the couple, so Accept would have taken the couple off their own table for good.
 * The count left them out for the same reason.
 *
 * Now the sweetheart table and the couple are kept like a locked seat (`arrangeKeeps`), on the preview, on Accept
 * (whose plan is the preview's `clear` + `rows`), on the older direct path and on Lock and fill; and the count is
 * everyone the plan seats, the couple included.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_FLOOR_PLAN, type EventTableRow, type SeatAssignmentRow } from '@/lib/seating';
import { buildArrangePreview, previewSummaryWords, type ArrangePreviewInput } from '@/lib/seat-plan-preview';
import { arrangeKeeps, seatsThatStay, seatsToClear } from '@/lib/seat-plan-scope';
import { WEDDING_ROLE_SET } from '@/lib/role-sets';
import { stripComments } from '@/lib/strip-comments';
import type { DryRunGuest } from '@/lib/seat-plan-dry-run';

const table = (id: string, n: number, over: Partial<EventTableRow> = {}): EventTableRow => ({
  table_id: id,
  public_id: `S89T-${id}`,
  event_id: 'e',
  table_label: `Table ${n}`,
  table_type: 'round_10',
  capacity: 10,
  sort_order: n,
  x_pos: 20 * n,
  y_pos: 50,
  ...over,
});
const guest = (id: string, over: Partial<DryRunGuest> = {}): DryRunGuest => ({
  guest_id: id,
  role: 'guest',
  group_category: 'friends',
  rsvp_status: 'attending',
  plus_one_of_guest_id: null,
  last_name: id,
  first_name: id,
  group_id: null,
  ...over,
});
let n = 0;
const seat = (guest_id: string, table_id: string): SeatAssignmentRow => ({ assignment_id: `a${n++}`, guest_id, table_id, seat_number: n % 10 });

// The owner's shape: a sweetheart with the couple, and everyone else seated at round tables.
const sweetheart = table('sw', 0, { table_label: 'Sweetheart Table', table_type: 'sweetheart_2', capacity: 2 });
const rounds = [table('t1', 1), table('t2', 2), table('t3', 3), table('t4', 4)];
const couple = [guest('bride', { role: 'bride' }), guest('groom', { role: 'groom' })];
const others = Array.from({ length: 33 }, (_, i) => guest(`g${i}`));
const seats: SeatAssignmentRow[] = [
  seat('bride', 'sw'),
  seat('groom', 'sw'),
  ...others.map((g, i) => seat(g.guest_id, rounds[i % rounds.length]!.table_id)),
];
const input = (over: Partial<ArrangePreviewInput> = {}): ArrangePreviewInput => ({
  tables: [sweetheart, ...rounds],
  newTables: [],
  positions: {},
  guests: [...couple, ...others],
  assignments: seats,
  scope: 'all',
  keep: new Set(),
  constraints: [],
  memberships: new Map(),
  groupLabels: new Map(),
  floor: DEFAULT_FLOOR_PLAN,
  ...over,
});

test('"Seat everyone again" keeps the couple at their sweetheart table — the preview and the plan Accept writes', () => {
  const p = buildArrangePreview(input());
  assert.ok(p.ok, 'the plan was refused');
  if (!p.ok) return;
  for (const id of ['bride', 'groom']) {
    assert.ok(!p.plan.clear.includes(id), `Accept would take ${id} off the sweetheart table`);
    assert.ok(!p.plan.rows.some((r) => r.guest_id === id), `Accept would move ${id}`);
  }
  assert.ok(!p.tables.some((t) => t.table === 'sw'), 'the sweetheart table shows a change ("Sweetheart Table −2")');
  // Everyone else is still arranged again: the fix keeps the couple, not every seat.
  assert.ok(p.plan.clear.length > 0, 'nobody is arranged again');
});

test('the count is everyone the plan seats, the couple included — 35 of 35, never 33 of 33', () => {
  const p = buildArrangePreview(input());
  assert.ok(p.ok);
  if (!p.ok) return;
  assert.equal(p.coming, 35);
  assert.equal(p.seated, 35);
  assert.match(previewSummaryWords(p), /^35 of 35 seated/);
  // A couple with no seat is not counted as someone the plan seats (it never seats them).
  const unseated = buildArrangePreview(input({ assignments: seats.filter((s) => s.table_id !== 'sw') }));
  assert.ok(unseated.ok);
  if (unseated.ok) assert.equal(unseated.coming, 33);
});

test('the couple stay put wherever they sit, and a locked table still holds', () => {
  const keeps = arrangeKeeps([sweetheart, ...rounds, table('lk', 9, { locked: true })], [...couple, ...others], WEDDING_ROLE_SET.coupleRoles);
  assert.deepEqual([...keeps.tables].sort(), ['lk', 'sw']);
  assert.deepEqual([...keeps.guests].sort(), ['bride', 'groom']);
  const atRound = [seat('bride', 't1'), seat('g0', 't1'), seat('g1', 'lk')];
  assert.deepEqual(seatsToClear(atRound, true, keeps.tables, keeps.guests).map((s) => s.guest_id), ['g0']);
  assert.deepEqual(seatsThatStay(atRound, true, keeps.tables, keeps.guests).map((s) => s.guest_id), ['bride', 'g1']);
});

test('every auto-arrange path in the actions keeps them (`arrangeKeeps`)', () => {
  const act = stripComments(readFileSync(join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'seating', 'actions.ts'), 'utf8'));
  const slice = (from: string, to: string) => act.slice(act.indexOf(from), act.indexOf(to));
  const paths = {
    lockAndFill: slice('export async function lockAndFill(', 'export async function updateTablePosition('),
    autoArrange: slice('export async function autoArrange(', 'const NOTHING_SEATED'),
    previewAutoArrange: slice('async function previewAutoArrange(', 'async function acceptAutoArrange('),
  };
  for (const [name, fn] of Object.entries(paths)) {
    assert.ok(fn.length > 0, `${name} is gone`);
    assert.match(fn, /const keeps = arrangeKeeps\(/, `${name} no longer keeps the couple and the sweetheart table`);
    assert.match(fn, /seatsThatStay\([^)]*keeps\.guests\)/, `${name} lets the couple's seat come off`);
  }
});
