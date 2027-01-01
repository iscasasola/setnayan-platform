/**
 * Unit suite for groupTablesIntoUnits (smart seat-plan · Phase 1 — combined
 * linked-table seat count). Load-bearing invariant: tables sharing a
 * link_group_id collapse into ONE display unit whose `capacity` is the sum of
 * each member's *effective* seats (removed chairs excluded), so the editor lists
 * and the caterer count the joined unit once ("Table 3 & 4 · 20 seats").
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  groupTablesIntoUnits,
  computeAutoSeat,
  solveSeatPlan,
  relaxLowestPriorityRule,
  recommendTableSet,
  tableNumberEndsInFour,
  defaultPriorityOrder,
  parsePriorityOrder,
  resolvePriorityRank,
  computeGuestSwap,
  computeTableSwap,
  type EventTableRow,
  type AutoSeatGuest,
  type PriorityOrder,
  tableGeometry,
  type KeepApartRule,
  type RecommendGuest,
  type SeatAssignmentRow,
  nextTableName,
  boxesOverlap,
  boxOverlapsRect,
  serpentinesJoined,
  serpentineChainSnap,
  serpentineEndsWorld,
  rectRunsJoined,
  rectEndsWorld,
  boothPresenceLabel,
  SETNAYAN_BOOTH_PROMO_LABEL,
  autoSeatRoom,
  tablesToAddForAutoSeat,
  autoArrangeNewTableKey,
  autoArrangeSummary,
} from './seating';
import { BOOKED_VENDOR_STATUSES } from './vendors';
import { parseRoleSeating, roleSeatingChoice, roleSeatingSetsFor } from './role-seating';
import { roleSeatingLabel, roleSeatingLabels } from './role-seating-labels';

// Checked index access — the repo typechecks with noUncheckedIndexedAccess, so a
// bare units[i] is T | undefined. Asserts presence and returns the element.
function at<T>(arr: T[], i: number): T {
  const v = arr[i];
  assert.ok(v, `expected an element at index ${i}`);
  return v;
}

// A minimal table row. Only the fields groupTablesIntoUnits reads are required;
// the rest are filled with harmless defaults so the literal types EventTableRow.
function tbl(over: Partial<EventTableRow> & Pick<EventTableRow, 'table_id'>): EventTableRow {
  return {
    public_id: over.table_id,
    event_id: 'evt',
    table_label: over.table_id,
    table_type: 'round_10',
    capacity: 10,
    sort_order: 0,
    x_pos: 0,
    y_pos: 0,
    rotation_deg: 0,
    removed_seats: [],
    qr_token: '',
    qr_published_at: null,
    link_group_id: null,
    link_group_label: null,
    ...over,
  } as EventTableRow;
}

test('unlinked tables each become a one-member unit at full effective capacity', () => {
  const units = groupTablesIntoUnits([
    tbl({ table_id: 'a', table_label: 'Table 1', capacity: 10 }),
    tbl({ table_id: 'b', table_label: 'Table 2', capacity: 8 }),
  ]);
  assert.equal(units.length, 2);
  assert.equal(at(units, 0).label, 'Table 1');
  assert.equal(at(units, 0).isLinked, false);
  assert.equal(at(units, 0).members.length, 1);
  assert.equal(at(units, 0).capacity, 10);
  assert.equal(at(units, 1).capacity, 8);
});

test('linked tables collapse into one unit with the combined seat count', () => {
  const units = groupTablesIntoUnits([
    tbl({ table_id: 'a', table_label: 'Table 3', capacity: 10, link_group_id: 'g1', link_group_label: 'Table 3 & 4' }),
    tbl({ table_id: 'b', table_label: 'Table 4', capacity: 10, link_group_id: 'g1', link_group_label: 'Table 3 & 4' }),
  ]);
  assert.equal(units.length, 1);
  const u = at(units, 0);
  assert.equal(u.key, 'g1');
  assert.equal(u.label, 'Table 3 & 4');
  assert.equal(u.isLinked, true);
  assert.equal(u.members.length, 2);
  assert.equal(u.lead.table_id, 'a'); // first member anchors the unit
  assert.equal(u.capacity, 20); // 10 + 10 counted once as a pool
});

test('combined capacity excludes removed chairs across every member', () => {
  const units = groupTablesIntoUnits([
    tbl({ table_id: 'a', capacity: 10, removed_seats: [0, 1], link_group_id: 'g1', link_group_label: 'Joined' }),
    tbl({ table_id: 'b', capacity: 10, removed_seats: [9], link_group_id: 'g1', link_group_label: 'Joined' }),
  ]);
  assert.equal(units.length, 1);
  assert.equal(at(units, 0).capacity, 17); // (10-2) + (10-1)
});

test('empty input yields no units; a lone table carrying a link_group_id is a 1-member linked unit', () => {
  assert.deepEqual(groupTablesIntoUnits([]), []);
  // A degenerate link group with a single member still reports isLinked (the
  // lead carries a link_group_id) but counts as one table's worth of seats.
  const units = groupTablesIntoUnits([
    tbl({ table_id: 'solo', capacity: 10, link_group_id: 'g9', link_group_label: 'Head Table' }),
  ]);
  assert.equal(units.length, 1);
  assert.equal(at(units, 0).isLinked, true);
  assert.equal(at(units, 0).members.length, 1);
  assert.equal(at(units, 0).label, 'Head Table');
  assert.equal(at(units, 0).capacity, 10);
});

test('a mix of linked and unlinked tables yields one unit per link group plus singles', () => {
  const units = groupTablesIntoUnits([
    tbl({ table_id: 'a', table_label: 'Table 1' }),
    tbl({ table_id: 'b', link_group_id: 'g1', link_group_label: 'Sponsors' }),
    tbl({ table_id: 'c', link_group_id: 'g1', link_group_label: 'Sponsors' }),
    tbl({ table_id: 'd', table_label: 'Table 5' }),
  ]);
  assert.equal(units.length, 3);
  assert.deepEqual(
    units.map((u) => u.members.length),
    [1, 2, 1],
  );
  // First-seen order is preserved (tables arrive pre-sorted).
  assert.deepEqual(
    units.map((u) => u.label),
    ['Table 1', 'Sponsors', 'Table 5'],
  );
});

// ---------------------------------------------------------------------------
// Smart seat-plan · Phase 2 — draggable seating priority order. Load-bearing
// invariant: the tier order decides who fills the stage-closest tables first;
// null = the default 1→2→3→4 fill (back-compatible).
// ---------------------------------------------------------------------------

function guest(over: Partial<AutoSeatGuest> & Pick<AutoSeatGuest, 'guest_id'>): AutoSeatGuest {
  return {
    role: 'friend',
    group_category: 'friends',
    rsvp_status: 'attending',
    plus_one_of_guest_id: null,
    last_name: over.guest_id,
    first_name: over.guest_id,
    group_id: null,
    seating_priority: null,
    ...over,
  };
}

test('defaultPriorityOrder lists the 4 role tiers, highest first, with canonical labels', () => {
  const order = defaultPriorityOrder();
  assert.deepEqual(
    order.map((o) => o.tier),
    [1, 2, 3, 4],
  );
  assert.equal(order[0]?.label, 'Family & principal sponsors');
});

test('parsePriorityOrder keeps valid reorders, de-dupes, and rejects junk', () => {
  // Reorder + dedupe; labels are re-derived (input labels ignored).
  const parsed = parsePriorityOrder([{ tier: 2, label: 'whatever' }, { tier: 1 }, { tier: 2 }]);
  assert.deepEqual(parsed?.map((o) => o.tier), [2, 1]);
  assert.equal(parsed?.[0]?.label, 'Entourage'); // canonical, not "whatever"
  // Malformed / empty → null (callers fall back to the default).
  assert.equal(parsePriorityOrder(null), null);
  assert.equal(parsePriorityOrder('nope'), null);
  assert.equal(parsePriorityOrder([{ tier: 9 }, {}]), null);
  assert.equal(parsePriorityOrder([]), null);
});

test('resolvePriorityRank: null → default ranks; a reorder flips them; missing tiers fall to the end', () => {
  assert.deepEqual(resolvePriorityRank(null), { 1: 0, 2: 1, 3: 2, 4: 3 });
  const order: PriorityOrder = [
    { tier: 2, label: 'Entourage' },
    { tier: 1, label: 'Family & principal sponsors' },
  ];
  // 2 and 1 ranked first (0,1); the unlisted 3,4 keep a stable tail (2,3).
  assert.deepEqual(resolvePriorityRank(order), { 2: 0, 1: 1, 3: 2, 4: 3 });
});

test('computeAutoSeat: the priority order decides who gets the stage-closest table', () => {
  const stage = { x: 50, y: 8 };
  // One seat per table so the first-seated guest takes the nearer table.
  const near = tbl({ table_id: 'near', capacity: 1, x_pos: 50, y_pos: 15 });
  const far = tbl({ table_id: 'far', capacity: 1, x_pos: 50, y_pos: 90 });
  // Tier set by the explicit seating_priority override (independent of role).
  const a = guest({ guest_id: 'a', seating_priority: 1 }); // tier 1
  const b = guest({ guest_id: 'b', seating_priority: 2 }); // tier 2
  const tableOf = (rows: ReturnType<typeof computeAutoSeat>, id: string) =>
    rows.find((r) => r.guest_id === id)?.table_id;

  // Default order (1→2): tier-1 'a' takes the near table.
  const def = computeAutoSeat([near, far], [a, b], [], stage, null);
  assert.equal(tableOf(def, 'a'), 'near');
  assert.equal(tableOf(def, 'b'), 'far');

  // Reordered (tier 2 first): now tier-2 'b' takes the near table.
  const reordered: PriorityOrder = [
    { tier: 2, label: 'Entourage' },
    { tier: 1, label: 'Family & principal sponsors' },
    { tier: 3, label: 'Extended family' },
    { tier: 4, label: 'Friends & others' },
  ];
  const re = computeAutoSeat([near, far], [a, b], [], stage, reordered);
  assert.equal(tableOf(re, 'b'), 'near');
  assert.equal(tableOf(re, 'a'), 'far');
});

// ---------------------------------------------------------------------------
// Smart seat-plan · Phase 3 — keep-apart constraint solver (solveSeatPlan).
// Load-bearing invariants: keep-apart is HARD + GROUP-AWARE + LINK-GROUP-AWARE;
// the solver degrades gracefully (best-effort + violations, never throws) and is
// deterministic.
// ---------------------------------------------------------------------------

const STAGE = { x: 50, y: 8 };
// Link-group unit key the solver uses for "same table" (linked tables = 1 pool).
const unitKey = (tables: EventTableRow[], tableId: string) => {
  const t = tables.find((x) => x.table_id === tableId);
  return t?.link_group_id ?? tableId;
};
const seatTableOf = (rows: { guest_id: string; table_id: string }[], id: string) =>
  rows.find((r) => r.guest_id === id)?.table_id;

test('solveSeatPlan with no rules returns the plain warm-start (back-compatible)', () => {
  const tables = [tbl({ table_id: 't1', capacity: 10, x_pos: 50, y_pos: 15 })];
  const guests = [guest({ guest_id: 'a' }), guest({ guest_id: 'b' })];
  const warm = computeAutoSeat(tables, guests, [], STAGE, null);
  const res = solveSeatPlan({ tables, guests, assignments: [], stage: STAGE, constraints: [] });
  assert.deepEqual(res.assignments, warm);
  assert.equal(res.totalRules, 0);
  assert.deepEqual(res.violations, []);
});

test('solveSeatPlan separates a keep-apart pair onto different tables (satisfiable)', () => {
  // Two roomy tables; warm-start co-seats both at the nearer one → the solver moves one.
  const tables = [
    tbl({ table_id: 'near', capacity: 10, x_pos: 50, y_pos: 15 }),
    tbl({ table_id: 'far', capacity: 10, x_pos: 50, y_pos: 90 }),
  ];
  const guests = [guest({ guest_id: 'a' }), guest({ guest_id: 'b' })];
  const constraints: KeepApartRule[] = [{ guest_a_id: 'a', guest_b_id: 'b' }];
  const res = solveSeatPlan({ tables, guests, assignments: [], stage: STAGE, constraints });
  assert.notEqual(seatTableOf(res.assignments, 'a'), seatTableOf(res.assignments, 'b'));
  assert.deepEqual(res.violations, []);
  assert.equal(res.satisfiedCount, 1);
  assert.equal(res.totalRules, 1);
});

test('solveSeatPlan is GROUP-AWARE: a pair rule separates both guests whole groups', () => {
  const tables = [
    tbl({ table_id: 'near', capacity: 10, x_pos: 50, y_pos: 15 }),
    tbl({ table_id: 'far', capacity: 10, x_pos: 50, y_pos: 90 }),
  ];
  // A,A2 in group G1; B,B2 in group G2. Rule is only on (a,b).
  const guests = [
    guest({ guest_id: 'a', group_id: 'G1' }),
    guest({ guest_id: 'a2', group_id: 'G1' }),
    guest({ guest_id: 'b', group_id: 'G2' }),
    guest({ guest_id: 'b2', group_id: 'G2' }),
  ];
  const groupMembers = new Map<string, string[]>([
    ['a', ['G1']],
    ['a2', ['G1']],
    ['b', ['G2']],
    ['b2', ['G2']],
  ]);
  const constraints: KeepApartRule[] = [{ guest_a_id: 'a', guest_b_id: 'b' }];
  const res = solveSeatPlan({ tables, guests, assignments: [], stage: STAGE, constraints, groupMembers });
  // No G1 member may share a unit with any G2 member — even though only (a,b) was a rule.
  const g1 = ['a', 'a2'];
  const g2 = ['b', 'b2'];
  for (const x of g1) {
    for (const y of g2) {
      assert.notEqual(
        unitKey(tables, seatTableOf(res.assignments, x)!),
        unitKey(tables, seatTableOf(res.assignments, y)!),
        `${x} and ${y} must not share a table`,
      );
    }
  }
  assert.deepEqual(res.violations, []);
});

test('solveSeatPlan is LINK-GROUP-AWARE: keep-apart guests never share a linked unit', () => {
  // Two linked tables (one pool) + one separate table. Warm-start co-seats both
  // in the linked unit; the solver must move one to the unlinked table — putting
  // them on the two linked member tables would NOT satisfy the rule.
  const tables = [
    tbl({ table_id: 'L1', capacity: 2, x_pos: 48, y_pos: 15, link_group_id: 'L', link_group_label: 'Joined' }),
    tbl({ table_id: 'L2', capacity: 2, x_pos: 52, y_pos: 15, link_group_id: 'L', link_group_label: 'Joined' }),
    tbl({ table_id: 'solo', capacity: 10, x_pos: 50, y_pos: 90 }),
  ];
  const guests = [guest({ guest_id: 'a' }), guest({ guest_id: 'b' })];
  const constraints: KeepApartRule[] = [{ guest_a_id: 'a', guest_b_id: 'b' }];
  const res = solveSeatPlan({ tables, guests, assignments: [], stage: STAGE, constraints });
  assert.notEqual(
    unitKey(tables, seatTableOf(res.assignments, 'a')!),
    unitKey(tables, seatTableOf(res.assignments, 'b')!),
  );
  assert.deepEqual(res.violations, []);
});

test('solveSeatPlan degrades gracefully when over-constrained (best-effort + violations, no throw)', () => {
  // One 2-seat table, two keep-apart guests: impossible to separate.
  const tables = [tbl({ table_id: 'only', capacity: 2, x_pos: 50, y_pos: 15 })];
  const guests = [guest({ guest_id: 'a' }), guest({ guest_id: 'b' })];
  const constraints: KeepApartRule[] = [{ guest_a_id: 'a', guest_b_id: 'b' }];
  const res = solveSeatPlan({ tables, guests, assignments: [], stage: STAGE, constraints });
  assert.equal(res.assignments.length, 2); // everyone still seated
  assert.equal(res.violations.length, 1);
  assert.equal(res.satisfiedCount, 0);
  assert.equal(res.totalRules, 1);
});

test('solveSeatPlan is deterministic — same input yields an identical plan', () => {
  const tables = [
    tbl({ table_id: 'near', capacity: 4, x_pos: 50, y_pos: 15 }),
    tbl({ table_id: 'far', capacity: 4, x_pos: 50, y_pos: 90 }),
  ];
  const guests = [
    guest({ guest_id: 'a' }),
    guest({ guest_id: 'b' }),
    guest({ guest_id: 'c' }),
    guest({ guest_id: 'd' }),
  ];
  const constraints: KeepApartRule[] = [
    { guest_a_id: 'a', guest_b_id: 'b' },
    { guest_a_id: 'c', guest_b_id: 'd' },
  ];
  const r1 = solveSeatPlan({ tables, guests, assignments: [], stage: STAGE, constraints });
  const r2 = solveSeatPlan({ tables, guests, assignments: [], stage: STAGE, constraints });
  assert.deepEqual(r1, r2);
});

// ---------------------------------------------------------------------------
// Smart seat-plan · Phase 4 — relax (explainability). relaxLowestPriorityRule
// drops the rule guarding the least-important guest, keeping VIP separations.
// ---------------------------------------------------------------------------

test('relaxLowestPriorityRule drops the rule guarding the least-important guest', () => {
  const guests = [
    guest({ guest_id: 'a', seating_priority: 1 }), // VIP
    guest({ guest_id: 'b', seating_priority: 1 }), // VIP
    guest({ guest_id: 'c', seating_priority: 4 }), // low priority
    guest({ guest_id: 'd', seating_priority: 4 }), // low priority
  ];
  const rules: KeepApartRule[] = [
    { guest_a_id: 'a', guest_b_id: 'b' }, // protects two VIPs — keep
    { guest_a_id: 'c', guest_b_id: 'd' }, // two low-priority — most expendable
  ];
  assert.deepEqual(relaxLowestPriorityRule(rules, guests, null), { guest_a_id: 'c', guest_b_id: 'd' });
  // A mixed rule (one VIP, one low) is more expendable than an all-VIP rule.
  const mixed: KeepApartRule[] = [
    { guest_a_id: 'a', guest_b_id: 'b' },
    { guest_a_id: 'a', guest_b_id: 'c' },
  ];
  assert.deepEqual(relaxLowestPriorityRule(mixed, guests, null), { guest_a_id: 'a', guest_b_id: 'c' });
  // Empty → null.
  assert.equal(relaxLowestPriorityRule([], guests, null), null);
});

// ---------------------------------------------------------------------------
// RSVP→seat: the auto-seater holds a seat for everyone NOT declined (pending +
// maybe get tentative seats) so the couple can plan the whole room before all
// replies are in. Only declined guests are excluded.
// ---------------------------------------------------------------------------

test('computeAutoSeat seats pending/maybe (held) and excludes only declined', () => {
  const tables = [tbl({ table_id: 't1', capacity: 10, x_pos: 50, y_pos: 15 })];
  const guests = [
    guest({ guest_id: 'att', rsvp_status: 'attending' }),
    guest({ guest_id: 'pend', rsvp_status: 'pending' }),
    guest({ guest_id: 'maybe', rsvp_status: 'maybe' }),
    guest({ guest_id: 'dec', rsvp_status: 'declined' }),
  ];
  const seated = computeAutoSeat(tables, guests, [], { x: 50, y: 8 }, null)
    .map((r) => r.guest_id)
    .sort();
  assert.deepEqual(seated, ['att', 'maybe', 'pend']); // declined left out, the rest held
});

// ---------------------------------------------------------------------------
// Chinese (Tsinoy) tradition · table-4 avoidance (advisory only). The number 4
// (四 ≈ 死, "death") is avoided, so a Chinese wedding's auto-draft skips
// ones-digit-4 table numbers, and the editor warns on a manual one. The rule is
// conservative: only the ONES digit being 4 counts.
// ---------------------------------------------------------------------------

// Pull the trailing number from each generated round-table label so we can assert
// over the actual table numbers (the Sweetheart has no trailing number → null).
function trailingNumber(label: string): number | null {
  const m = /(\d+)\s*$/.exec(label);
  return m ? Number(m[1]) : null;
}

test('tableNumberEndsInFour matches ONLY a ones-digit-4 trailing number', () => {
  // Matches: trailing number whose ones digit is 4.
  for (const label of ['Table 4', 'Table 14', 'Table 24', 'Table 34', 'Table 44', 'Sponsors 4', '104']) {
    assert.equal(tableNumberEndsInFour(label), true, label);
  }
  // No match: 4 not in the ones place, or no trailing number at all.
  for (const label of ['Table 40', 'Table 42', 'Table 1', 'Table 10', 'Sweetheart', 'Table 4B', '', 'Head Table']) {
    assert.equal(tableNumberEndsInFour(label), false, label);
  }
});

test('recommendTableSet: an event with no couple gets no Sweetheart table — same rounds', () => {
  const guests: RecommendGuest[] = Array.from({ length: 25 }, () => ({ role: 'guest', rsvp_status: 'attending' }));
  assert.deepEqual(
    recommendTableSet(guests, { sweetheart: false }).map((t) => t.label),
    ['Table 1', 'Table 2', 'Table 3'],
  );
  assert.deepEqual(recommendTableSet([], { sweetheart: false }), []);
  // The draft asks the event's own role set, never a word.
  const act = readFileSync(new URL('../app/dashboard/[eventId]/seating/actions.ts', import.meta.url), 'utf8');
  assert.match(act, /sweetheart: roleSet\.coupleRoles\.size > 0/);
});

test('recommendTableSet default path is byte-identical (Table 1..N, no skip)', () => {
  // 25 non-couple guests → ceil(25/10) = 3 round tables, labelled Table 1..3.
  const guests: RecommendGuest[] = Array.from({ length: 25 }, () => ({
    role: 'guest',
    rsvp_status: 'attending',
  }));
  const def = recommendTableSet(guests);
  const off = recommendTableSet(guests, { skipFour: false });
  // The Sweetheart leads, then the round tables in plain order.
  const expected = [
    { type: 'sweetheart_2', capacity: 2, label: 'Sweetheart' },
    { type: 'round_10', capacity: 10, label: 'Table 1' },
    { type: 'round_10', capacity: 10, label: 'Table 2' },
    { type: 'round_10', capacity: 10, label: 'Table 3' },
  ];
  assert.deepEqual(def, expected);
  assert.deepEqual(off, expected); // explicit skipFour:false === default
});

test('recommendTableSet skipFour:true emits the SAME count with no ones-digit-4 numbers', () => {
  // 55 non-couple guests → ceil(55/10) = 6 round tables. With skip-4, the numbers
  // advance past 4 → Table 1,2,3,5,6,7 (still exactly 6 round tables).
  const guests: RecommendGuest[] = Array.from({ length: 55 }, () => ({
    role: 'guest',
    rsvp_status: 'attending',
  }));
  const def = recommendTableSet(guests);
  const skip = recommendTableSet(guests, { skipFour: true });

  // Same table COUNT (Sweetheart + 6 rounds) on both paths.
  assert.equal(skip.length, def.length);

  // No generated round-table label has a ones-digit-4 trailing number.
  for (const t of skip) {
    const n = trailingNumber(t.label);
    if (n !== null) assert.notEqual(n % 10, 4, `label "${t.label}" must not end in 4`);
  }

  // Exact labels — the skip jumps 4 → 5.
  assert.deepEqual(
    skip.map((t) => t.label),
    ['Sweetheart', 'Table 1', 'Table 2', 'Table 3', 'Table 5', 'Table 6', 'Table 7'],
  );
});

test('recommendTableSet skipFour:true skips every ones-digit-4 across many tables', () => {
  // 200 guests → 20 round tables. Skipping 4,14 yields 1..3,5..13,15..22 (20 tables).
  const guests: RecommendGuest[] = Array.from({ length: 200 }, () => ({
    role: 'guest',
    rsvp_status: 'attending',
  }));
  const skip = recommendTableSet(guests, { skipFour: true });
  const rounds = skip.filter((t) => t.type === 'round_10');
  assert.equal(rounds.length, 20); // requested count preserved
  for (const t of rounds) {
    const n = trailingNumber(t.label);
    assert.ok(n !== null && n % 10 !== 4, `label "${t.label}" must skip ones-digit-4`);
  }
  // The two skipped numbers (4, 14) never appear; the next clean number (22) does.
  const labels = rounds.map((t) => t.label);
  assert.ok(!labels.includes('Table 4'));
  assert.ok(!labels.includes('Table 14'));
  assert.equal(labels[labels.length - 1], 'Table 22');
});

// ---------------------------------------------------------------------------
// Atomic swap logic — computeGuestSwap / computeTableSwap mirror the DB RPCs.
// The DB guarantees atomicity + the physical-chair unique index; these pins
// the client-visible END STATE the RPC produces (no NULL-park artefact leaks).
// ---------------------------------------------------------------------------

function asg(over: Partial<SeatAssignmentRow> & Pick<SeatAssignmentRow, 'guest_id'>): SeatAssignmentRow {
  return {
    assignment_id: `a-${over.guest_id}`,
    table_id: 't1',
    seat_number: 0,
    ...over,
  };
}

test('computeGuestSwap exchanges (table, seat) of two seated guests', () => {
  const rows = [
    asg({ guest_id: 'A', table_id: 't1', seat_number: 2 }),
    asg({ guest_id: 'B', table_id: 't2', seat_number: 5 }),
  ];
  const r = computeGuestSwap(rows, 'A', 'B');
  assert.ok(r);
  // A takes B's chair, B takes A's chair.
  assert.deepEqual(r.a, { tableId: 't2', seatNumber: 5 });
  assert.deepEqual(r.b, { tableId: 't1', seatNumber: 2 });
});

test('computeGuestSwap carries a NULL seat_number (table-only, no chair)', () => {
  const rows = [
    asg({ guest_id: 'A', table_id: 't1', seat_number: null }),
    asg({ guest_id: 'B', table_id: 't2', seat_number: 3 }),
  ];
  const r = computeGuestSwap(rows, 'A', 'B');
  assert.ok(r);
  assert.deepEqual(r.a, { tableId: 't2', seatNumber: 3 });
  assert.deepEqual(r.b, { tableId: 't1', seatNumber: null });
});

test('computeGuestSwap returns null when a guest is unseated (RPC would raise)', () => {
  const rows = [asg({ guest_id: 'A', table_id: 't1', seat_number: 0 })];
  assert.equal(computeGuestSwap(rows, 'A', 'B'), null); // B has no row
  assert.equal(computeGuestSwap(rows, 'A', 'A'), null); // self-swap
});

test('computeGuestSwap never lands two guests on one chair', () => {
  // The whole point of the swap: after it, A and B still occupy exactly the two
  // chairs they collectively held — just exchanged. No chair is doubled.
  const rows = [
    asg({ guest_id: 'A', table_id: 't1', seat_number: 1 }),
    asg({ guest_id: 'B', table_id: 't1', seat_number: 4 }),
  ];
  const r = computeGuestSwap(rows, 'A', 'B');
  assert.ok(r);
  const chairs = [r.a, r.b].map((p) => `${p.tableId}:${p.seatNumber}`);
  assert.equal(new Set(chairs).size, 2, 'the two guests must occupy two distinct chairs');
  assert.deepEqual(chairs.sort(), ['t1:1', 't1:4'].sort());
});

test('computeTableSwap flips table_id for every occupant, keeping seat numbers', () => {
  const rows = [
    asg({ guest_id: 'A', table_id: 't1', seat_number: 0 }),
    asg({ guest_id: 'B', table_id: 't1', seat_number: 1 }),
    asg({ guest_id: 'C', table_id: 't2', seat_number: 0 }),
    asg({ guest_id: 'D', table_id: 't3', seat_number: 0 }), // untouched — other table
  ];
  const moved = computeTableSwap(rows, 't1', 't2');
  assert.equal(moved.size, 3);
  assert.deepEqual(moved.get('A'), { tableId: 't2', seatNumber: 0 });
  assert.deepEqual(moved.get('B'), { tableId: 't2', seatNumber: 1 });
  assert.deepEqual(moved.get('C'), { tableId: 't1', seatNumber: 0 });
  assert.equal(moved.has('D'), false); // guest on t3 not affected
});

test('computeTableSwap keeps every (table, seat) chair unique after the swap', () => {
  // t1 seats {0,1}, t2 seats {0,1} — post-swap the two tables exchange whole
  // rosters, so all four (table,seat) pairs stay distinct.
  const rows = [
    asg({ guest_id: 'A', table_id: 't1', seat_number: 0 }),
    asg({ guest_id: 'B', table_id: 't1', seat_number: 1 }),
    asg({ guest_id: 'C', table_id: 't2', seat_number: 0 }),
    asg({ guest_id: 'D', table_id: 't2', seat_number: 1 }),
  ];
  const moved = computeTableSwap(rows, 't1', 't2');
  const chairs = [...moved.values()].map((p) => `${p.tableId}:${p.seatNumber}`);
  assert.equal(new Set(chairs).size, chairs.length, 'no chair may be double-booked');
});

test('computeTableSwap on identical tables is a no-op', () => {
  const rows = [asg({ guest_id: 'A', table_id: 't1', seat_number: 0 })];
  assert.equal(computeTableSwap(rows, 't1', 't1').size, 0);
});

// ---------------------------------------------------------------------------
// Smart seat-plan · Phase 6 — group-overflow adjacency. When a custom group
// overflows its anchor table, the spillover lands on the table nearest BY FLOOR
// COORDINATES to the anchor, not the next stage-ranked table (which can be
// across the room). Ungrouped guests keep the pure stage-ranked fill.
// ---------------------------------------------------------------------------

// Stage at (50,8): 'anc' is stage-nearest (dist² 3208); 'far' is the NEXT
// stage-ranked table (3281) but physically across the room; 'left' (3364) sits
// right beside 'anc'. So stage order = [anc, far, left] while the anchor's
// physical neighbour is 'left'.
const ADJ_TABLES = [
  tbl({ table_id: 'anc', capacity: 1, x_pos: 12, y_pos: 50 }),
  tbl({ table_id: 'far', capacity: 1, x_pos: 90, y_pos: 49 }),
  tbl({ table_id: 'left', capacity: 1, x_pos: 10, y_pos: 50 }),
];

test('Phase 6: a grouped overflow spills to the physically ADJACENT table, not the next stage-ranked one', () => {
  const g1 = guest({ guest_id: 'g1', group_id: 'grp' });
  const g2 = guest({ guest_id: 'g2', group_id: 'grp' });
  const rows = computeAutoSeat(ADJ_TABLES, [g1, g2], [], { x: 50, y: 8 }, null);
  assert.equal(seatTableOf(rows, 'g1'), 'anc'); // anchor = stage-nearest
  assert.equal(seatTableOf(rows, 'g2'), 'left'); // overflow → nearest to anchor, NOT 'far'
});

test('Phase 6: WITHOUT a group the fill is unchanged (stage order → overflow lands on far)', () => {
  const g1 = guest({ guest_id: 'g1' }); // no group_id
  const g2 = guest({ guest_id: 'g2' });
  const rows = computeAutoSeat(ADJ_TABLES, [g1, g2], [], { x: 50, y: 8 }, null);
  assert.equal(seatTableOf(rows, 'g1'), 'anc');
  assert.equal(seatTableOf(rows, 'g2'), 'far'); // pure stage order — proves the superset property
});

test('Phase 6 (G8 toggle): groupAdjacency=false reverts a grouped overflow to the classic stage-order fill', () => {
  const g1 = guest({ guest_id: 'g1', group_id: 'grp' });
  const g2 = guest({ guest_id: 'g2', group_id: 'grp' });
  // 7th arg = groupAdjacency OFF → the group's overflow uses stage order, not
  // coordinate adjacency, so g2 lands on 'far' exactly like the ungrouped case.
  const rows = computeAutoSeat(ADJ_TABLES, [g1, g2], [], { x: 50, y: 8 }, null, undefined, false);
  assert.equal(seatTableOf(rows, 'g1'), 'anc');
  assert.equal(seatTableOf(rows, 'g2'), 'far');
});

// ── Serpentine even-chair spacing (2026-07-10 · 2D↔3D parity) ────────────────
// A LINKED serpentine chain passes even=true so chairs sit at slot centres →
// uniform density across the sweep, matching the 3D lab. Standalone tables keep
// the endpoint+inset spread. Chord distance is used because it survives the
// geometry's recentre-on-bbox translation (a rigid shift preserves distances).
const chord = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

test('serpentine even mode pulls the two outer chairs to slot centres (closer than the endpoint spread)', () => {
  // cap 2 → outerN 2, innerN 0. Even = ±sweep/4; standalone = ±(sweep/2 − inset),
  // so the standalone pair sits WIDER (hugs the tips) than the even pair.
  const even = tableGeometry('serpentine', 2, true).seats;
  const standalone = tableGeometry('serpentine', 2, false).seats;
  assert.equal(even.length, 2);
  assert.equal(standalone.length, 2);
  const evenGap = chord(at(even, 0), at(even, 1));
  const standaloneGap = chord(at(standalone, 0), at(standalone, 1));
  assert.ok(
    evenGap < standaloneGap - 1e-6,
    `even outer pair should be tighter (slot-centred) than the endpoint spread: ${evenGap} vs ${standaloneGap}`,
  );
});

test('serpentine even mode never changes the table footprint (box), only chair angles', () => {
  // Sites that only measure size (footprintPx, layout bounds) pass even=false and
  // MUST stay identical — the band outline, not the chairs, defines the box.
  const evenBox = tableGeometry('serpentine', 5, true).box;
  const plainBox = tableGeometry('serpentine', 5, false).box;
  assert.deepEqual(evenBox, plainBox);
});

test('even flag is a no-op for non-serpentine shapes', () => {
  for (const shape of ['round', 'long_banquet', 'family_head'] as const) {
    assert.deepEqual(
      tableGeometry(shape, 6, true),
      tableGeometry(shape, 6, false),
      `${shape} must ignore the even flag`,
    );
  }
});

// ---------------------------------------------------------------------------
// nextTableName — auto-incrementing default (fix for "six tables all Table 5")
// ---------------------------------------------------------------------------

test('nextTableName: empty floor → Table 1', () => {
  assert.equal(nextTableName([]), 'Table 1');
});

test('nextTableName: increments past the used numbers', () => {
  assert.equal(nextTableName(['Table 1', 'Table 2', 'Table 3']), 'Table 4');
});

test('nextTableName: fills the lowest gap (deleting Table 2 reuses it)', () => {
  assert.equal(nextTableName(['Table 1', 'Table 3']), 'Table 2');
});

test('nextTableName: ignores custom names, only counts "Table N"', () => {
  assert.equal(nextTableName(['Sponsors 1', 'Ninong & Ninang', 'Table 1']), 'Table 2');
  // custom names alone → still starts at 1
  assert.equal(nextTableName(['Head Table', 'VIPs']), 'Table 1');
});

test('nextTableName: tolerant of whitespace / case / nullish', () => {
  assert.equal(nextTableName(['  table 1 ', null, undefined, 'TABLE 2']), 'Table 3');
});

// ---------------------------------------------------------------------------
// Footprint collision — box overlap incl. chair rings, and box vs zone rect.
// ---------------------------------------------------------------------------

test('boxesOverlap: overlapping boxes collide, separated ones do not', () => {
  const a = { w: 100, h: 100 };
  const b = { w: 100, h: 100 };
  assert.equal(boxesOverlap(0, 0, a, 50, 0, b), true); // centres 50 apart, half-widths sum 100
  assert.equal(boxesOverlap(0, 0, a, 100, 0, b), false); // exactly touching edges → not < 
  assert.equal(boxesOverlap(0, 0, a, 200, 0, b), false);
});

test('boxesOverlap: the breathing gap widens the collision band', () => {
  const a = { w: 100, h: 100 };
  const b = { w: 100, h: 100 };
  assert.equal(boxesOverlap(0, 0, a, 105, 0, b, 0), false); // 105 > 100 → clear
  assert.equal(boxesOverlap(0, 0, a, 105, 0, b, 10), true); // +10 aisle → collides
});

test("boxesOverlap uses the chair-inclusive footprint: two round tables whose CHAIRS interpenetrate collide", () => {
  // A round's box spans the seat ring + pad, so hub-to-hub distance well inside
  // the box sum is a real "chairs touch" collision — the owner-reported stack.
  const geo = tableGeometry('round', 10).box; // includes the chair ring
  // Place two identical rounds hub-to-hub at 60% of a box-width apart: tabletops
  // clear, but the chair rings (and thus the boxes) overlap.
  const d = geo.w * 0.6;
  assert.equal(boxesOverlap(0, 0, geo, d, 0, geo), true);
  // Move them a full box-width apart → chairs clear, no collision.
  assert.equal(boxesOverlap(0, 0, geo, geo.w + 1, 0, geo), false);
});

test('boxOverlapsRect: a table over a dance-floor zone is a collision', () => {
  const table = { w: 80, h: 80 };
  const zone = { x: 200, y: 200, w: 120, h: 120 };
  assert.equal(boxOverlapsRect(200, 200, table, zone), true); // dead centre
  assert.equal(boxOverlapsRect(180, 180, table, zone), true); // edge overlap
  assert.equal(boxOverlapsRect(400, 400, table, zone), false); // clear
});

// ---------------------------------------------------------------------------
// Sanctioned chain contact — the ONE overlap that isn't a collision.
// ---------------------------------------------------------------------------

test('serpentinesJoined: a snapped tip-join reads as joined; a shoved-together overlap does not', () => {
  const anchor = { x: 500, y: 500, rot: 0, scale: 1 };
  // Snap a wedge onto the anchor: its tips coincide with the anchor's exactly.
  const snap = serpentineChainSnap({ x: 500 + 170, y: 500 }, [anchor], 200);
  assert.ok(snap, 'a near-tip drop must snap');
  const joined = { ...snap!, scale: 1 };
  assert.equal(serpentinesJoined(joined, anchor), true);
  // Sanity: the snapped tips really are coincident (the join math itself).
  let minTip = Infinity;
  for (const p of serpentineEndsWorld(joined))
    for (const q of serpentineEndsWorld(anchor))
      minTip = Math.min(minTip, Math.hypot(p.x - q.x, p.y - q.y));
  assert.ok(minTip < 1e-6, `snapped tips must coincide, got ${minTip}`);
  // Two wedges shoved body-over-body (bodies intersect mid-curve, tips far from
  // the anchor's tips) must NOT count as joined — that's the overlap the
  // collision pass now catches. 60 px down pushes both tips ~60 px off the
  // anchor's, well outside the 18 px join tolerance.
  const stacked = { x: 500, y: 560, rot: 0, scale: 1 };
  let minStack = Infinity;
  for (const p of serpentineEndsWorld(stacked))
    for (const q of serpentineEndsWorld(anchor))
      minStack = Math.min(minStack, Math.hypot(p.x - q.x, p.y - q.y));
  assert.ok(minStack > 18, `stacked tips must be beyond the join tol, got ${minStack}`);
  assert.equal(serpentinesJoined(stacked, anchor), false);
});

test('serpentinesJoined: both circle-continue and S-bend snapped joins are recognised', () => {
  const anchor = { x: 400, y: 400, rot: 0, scale: 1 };
  const rots = new Set<number>();
  for (let deg = 0; deg < 360; deg += 10) {
    const probe = {
      x: anchor.x + 190 * Math.cos((deg * Math.PI) / 180),
      y: anchor.y + 190 * Math.sin((deg * Math.PI) / 180),
    };
    const snap = serpentineChainSnap(probe, [anchor], 160);
    if (!snap) continue;
    assert.equal(serpentinesJoined({ ...snap, scale: 1 }, anchor), true);
    rots.add(Math.round(((snap.rot % 360) + 360) % 360));
  }
  assert.ok(rots.has(180), 'S-bend join offered');
  assert.ok([...rots].some((r) => r !== 180), 'circle-continue join offered');
});

test('rectRunsJoined: flush end-to-end join is joined; a crossing overlap is not', () => {
  const halfLen = 88;
  const a = { x: 0, y: 0, rot: 0, halfLen };
  // b sits exactly one run to the right: its left end meets a's right end.
  const b = { x: 2 * halfLen, y: 0, rot: 0, halfLen };
  assert.equal(rectRunsJoined(a, b), true);
  // Verify the flush seam: a's +end coincides with b's -end.
  const ea = rectEndsWorld(a);
  const eb = rectEndsWorld(b);
  let minEnd = Infinity;
  for (const p of ea) for (const q of eb) minEnd = Math.min(minEnd, Math.hypot(p.x - q.x, p.y - q.y));
  assert.ok(minEnd < 1e-6, `flush ends must coincide, got ${minEnd}`);
  // Two runs crossing at their centres (bodies overlap, ends far apart) → not joined.
  const crossing = { x: 0, y: 0, rot: 90, halfLen };
  assert.equal(rectRunsJoined(a, crossing), false);
});

// ---------------------------------------------------------------------------
// Vendor presence / Setnayan promotion default (owner directive 2026-07-16).
// A booth slot shows a FINALIZED vendor's name when linked, and defaults to the
// Setnayan promotion label otherwise — the data-driven rule shared by the 2D
// blueprint marker and the 3D booth sign so the two projections never diverge.
// ---------------------------------------------------------------------------

test('boothPresenceLabel — a finalized-vendor booth shows the vendor name', () => {
  assert.equal(
    boothPresenceLabel({ event_vendor_id: 'S89V-abc', label: 'Bloom & Co' }),
    'Bloom & Co',
  );
});

test('boothPresenceLabel — an OPEN slot (no vendor) defaults to Setnayan promotion', () => {
  assert.equal(
    boothPresenceLabel({ event_vendor_id: null, label: 'Front Desk' }),
    SETNAYAN_BOOTH_PROMO_LABEL,
  );
  // The default never leaks a stale station label — it is always the brand.
  assert.equal(SETNAYAN_BOOTH_PROMO_LABEL, 'SETNAYAN');
});

test('boothPresenceLabel — a custom booth prints its own name (decision 3, 9 Dec 2026)', () => {
  assert.equal(boothPresenceLabel({ event_vendor_id: null, label: 'Photo wall', booth_type: 'custom' }), 'Photo wall');
  // A station that is not custom stays a Setnayan slot, and a custom booth with no name has nothing to print.
  assert.equal(boothPresenceLabel({ event_vendor_id: null, label: 'Front desk', booth_type: 'registration_desk' }), SETNAYAN_BOOTH_PROMO_LABEL);
  assert.equal(boothPresenceLabel({ event_vendor_id: null, label: '  ', booth_type: 'custom' }), SETNAYAN_BOOTH_PROMO_LABEL);
});

test('boothPresenceLabel — an empty vendor id string is treated as unassigned', () => {
  // Defensive: only a truthy id links a booth; '' must fall to the promo default
  // (mirrors the editor/save-path, which nulls empty ids before persisting).
  assert.equal(
    boothPresenceLabel({ event_vendor_id: '' as unknown as string, label: 'X' }),
    SETNAYAN_BOOTH_PROMO_LABEL,
  );
});

test('finalized gate — only committed statuses count as placeable vendors', () => {
  // The booth picker + the save-path guard offer/accept ONLY these statuses.
  // 'considering' / 'shortlisted' are still candidates and must never place.
  assert.deepEqual(
    [...BOOKED_VENDOR_STATUSES].sort(),
    ['complete', 'contracted', 'delivered', 'deposit_paid'],
  );
  assert.ok(!(BOOKED_VENDOR_STATUSES as readonly string[]).includes('considering'));
  assert.ok(!(BOOKED_VENDOR_STATUSES as readonly string[]).includes('shortlisted'));
});

// ---------------------------------------------------------------------------
// 🪑 AUTO-SEAT: SPONSORS TOGETHER, BOTH FAMILIES TOGETHER, THEN GROUPS — and the
// couple's per-role "Sit together" / "Sit with their group" (owner 2026-09-30,
// DECISION_LOG rows of that date). Load-bearing invariants:
//   · a "together" role set sits at ONE table, or the FEWEST NEIGHBOURING
//     tables when it outnumbers one — never scattered;
//   · both sides' immediate family share one table;
//   · switching a role set to "group" seats its members with their own group;
//   · a group shares one table where it fits, else neighbouring tables;
//   · a plus-one sits beside their bringer; hand-seated guests never move;
//   · the couple and the sweetheart table are untouched.
// ---------------------------------------------------------------------------

// A row of five 10-seat tables across the room; stage top-centre. 'c' (x=50)
// is stage-nearest; its physical neighbours are 'l' and 'r'.
const ROW = [
  tbl({ table_id: 'll', capacity: 10, x_pos: 10, y_pos: 40 }),
  tbl({ table_id: 'l', capacity: 10, x_pos: 30, y_pos: 40 }),
  tbl({ table_id: 'c', capacity: 10, x_pos: 50, y_pos: 40 }),
  tbl({ table_id: 'r', capacity: 10, x_pos: 70, y_pos: 40 }),
  tbl({ table_id: 'rr', capacity: 10, x_pos: 90, y_pos: 40 }),
];
const xOf = (id: string) => Number(ROW.find((t) => t.table_id === id)!.x_pos);
const tablesOf = (rows: { guest_id: string; table_id: string }[], ids: string[]) =>
  new Set(ids.map((id) => seatTableOf(rows, id)));

test('auto-seat: every principal sponsor (and their +1) sits at ONE table, whatever their groups', () => {
  const sponsors = [
    guest({ guest_id: 'n1', role: 'principal_sponsor_ninong', group_id: 'office' }),
    guest({ guest_id: 'n2', role: 'principal_sponsor_ninang', group_id: 'church' }),
    guest({ guest_id: 'n3', role: 'principal_sponsor_ninong', group_id: null }),
    guest({ guest_id: 'n4', role: 'principal_sponsor_ninang', group_id: 'office' }),
    // A sponsor's spouse is their +1 (owner 2026-10-01: a walking partner is not
    // a spouse — the seater no longer reads the march) — comes along.
    guest({ guest_id: 'sp', role: 'guest', group_id: 'neighbours', plus_one_of_guest_id: 'n4' }),
  ];
  // Fill the room with groups so a scattered seater WOULD split the sponsors.
  const others = Array.from({ length: 12 }, (_, i) =>
    guest({ guest_id: `o${i}`, group_id: i % 2 ? 'office' : 'church' }),
  );
  const rows = computeAutoSeat(ROW, [...others, ...sponsors], [], STAGE, null);
  const at = tablesOf(rows, ['n1', 'n2', 'n3', 'n4', 'sp']);
  assert.equal(at.size, 1, `sponsors scattered across ${[...at].join(', ')}`);
  assert.deepEqual([...at], ['c'], 'they take the stage-nearest table');
});

test('auto-seat: sponsors who outnumber a table take the FEWEST tables, side by side', () => {
  const sponsors = Array.from({ length: 14 }, (_, i) =>
    guest({ guest_id: `s${String(i).padStart(2, '0')}`, role: i % 2 ? 'principal_sponsor_ninang' : 'principal_sponsor_ninong' }),
  );
  const rows = computeAutoSeat(ROW, sponsors, [], STAGE, null);
  const at = [...tablesOf(rows, sponsors.map((s) => s.guest_id))] as string[];
  assert.equal(at.length, 2, 'fourteen at ten a table is two tables, not more');
  assert.equal(Math.abs(xOf(at[0]!) - xOf(at[1]!)), 20, `the two tables are neighbours: ${at.join(', ')}`);
});

test('auto-seat: the immediate family of BOTH sides shares one table', () => {
  const fam = [
    guest({ guest_id: 'bp', role: 'bride_parents', group_category: 'family', group_id: 'bride-side' }),
    guest({ guest_id: 'gp', role: 'groom_parents', group_category: 'family', group_id: 'groom-side' }),
    guest({ guest_id: 'bf', role: 'bride_immediate_family', group_category: 'family', group_id: 'bride-side' }),
    guest({ guest_id: 'gf', role: 'groom_immediate_family', group_category: 'family', group_id: 'groom-side' }),
  ];
  // A sponsor block that fills 'c' exactly, so the family must land together elsewhere.
  const sponsors = Array.from({ length: 10 }, (_, i) =>
    guest({ guest_id: `s${i}`, role: 'principal_sponsor_ninong' }),
  );
  const rows = computeAutoSeat(ROW, [...fam, ...sponsors], [], STAGE, null);
  const at = tablesOf(rows, ['bp', 'gp', 'bf', 'gf']);
  assert.equal(at.size, 1, `the two sides were split across ${[...at].join(', ')}`);
  assert.ok(!at.has('c'), 'the sponsors hold the stage table');
});

test('auto-seat: the couple picks, per role — "Sit together" or "Sit with their group"', () => {
  const crew = [
    guest({ guest_id: 'bm1', role: 'bridesmaid', group_id: 'college' }),
    guest({ guest_id: 'bm2', role: 'bridesmaid', group_id: 'work' }),
    guest({ guest_id: 'gm1', role: 'groomsman', group_id: 'college' }),
    guest({ guest_id: 'gm2', role: 'groomsman', group_id: 'work' }),
  ];
  const college = Array.from({ length: 6 }, (_, i) => guest({ guest_id: `col${i}`, group_id: 'college' }));
  const work = Array.from({ length: 6 }, (_, i) => guest({ guest_id: `wrk${i}`, group_id: 'work' }));
  const all = [...crew, ...college, ...work];

  // Default = together: the whole crew at one table.
  const together = computeAutoSeat(ROW, all, [], STAGE, null);
  assert.equal(tablesOf(together, crew.map((c) => c.guest_id)).size, 1);

  // Switched to "with their group": each sits with their own group instead.
  const withGroup = computeAutoSeat(ROW, all, [], STAGE, null, undefined, true, { wedding_party: 'group' });
  assert.equal(seatTableOf(withGroup, 'bm1'), seatTableOf(withGroup, 'col0'));
  assert.equal(seatTableOf(withGroup, 'gm1'), seatTableOf(withGroup, 'col0'));
  assert.equal(seatTableOf(withGroup, 'bm2'), seatTableOf(withGroup, 'wrk0'));
  assert.equal(seatTableOf(withGroup, 'gm2'), seatTableOf(withGroup, 'wrk0'));
  assert.notEqual(seatTableOf(withGroup, 'col0'), seatTableOf(withGroup, 'wrk0'));
});

test('auto-seat: a group shares ONE table where it fits, else neighbouring tables', () => {
  const two = [tbl({ table_id: 'near', capacity: 4, x_pos: 50, y_pos: 20 }), tbl({ table_id: 'next', capacity: 10, x_pos: 50, y_pos: 40 })];
  // One solo takes a seat at 'near', leaving 3 — the group of 4 must not be split into it.
  const solo = guest({ guest_id: 'aaa', seating_priority: 1 });
  const grp = Array.from({ length: 4 }, (_, i) => guest({ guest_id: `g${i}`, group_id: 'titas' }));
  const rows = computeAutoSeat(two, [solo, ...grp], [], STAGE, null);
  assert.deepEqual([...tablesOf(rows, grp.map((g) => g.guest_id))], ['next']);

  // Twelve friends at ten a table: two tables, and they are neighbours.
  const big = Array.from({ length: 12 }, (_, i) => guest({ guest_id: `b${String(i).padStart(2, '0')}`, group_id: 'barkada' }));
  const bigRows = computeAutoSeat(ROW, big, [], STAGE, null);
  const at = [...tablesOf(bigRows, big.map((g) => g.guest_id))] as string[];
  assert.equal(at.length, 2);
  assert.equal(Math.abs(xOf(at[0]!) - xOf(at[1]!)), 20);
});

test('auto-seat: a plus-one always sits beside their bringer', () => {
  const two = [tbl({ table_id: 'near', capacity: 3, x_pos: 50, y_pos: 20 }), tbl({ table_id: 'next', capacity: 10, x_pos: 50, y_pos: 40 })];
  const early = [guest({ guest_id: 'a1', seating_priority: 1 }), guest({ guest_id: 'a2', seating_priority: 1 })];
  const bringer = guest({ guest_id: 'zed' });
  const plus = guest({ guest_id: 'zed+1', plus_one_of_guest_id: 'zed' });
  const rows = computeAutoSeat(two, [...early, bringer, plus], [], STAGE, null);
  assert.equal(seatTableOf(rows, 'zed'), seatTableOf(rows, 'zed+1'), 'split from their plus-one');
  const seatOf = (id: string) => rows.find((r) => r.guest_id === id)!.seat_number;
  assert.equal(Math.abs(seatOf('zed') - seatOf('zed+1')), 1, 'in the next chair');

  // A bringer already seated by hand: the plus-one goes to THEIR table.
  const handSeated: SeatAssignmentRow[] = [{ guest_id: 'zed', table_id: 'next', seat_number: 5 } as SeatAssignmentRow];
  const later = computeAutoSeat(two, [bringer, plus], handSeated, STAGE, null);
  assert.equal(seatTableOf(later, 'zed+1'), 'next');
});

test('auto-seat: never moves a hand-seated guest — the rest of their role set joins them', () => {
  const handSeated: SeatAssignmentRow[] = [{ guest_id: 'n1', table_id: 'rr', seat_number: 0 } as SeatAssignmentRow];
  const sponsors = ['n1', 'n2', 'n3'].map((id) => guest({ guest_id: id, role: 'principal_sponsor_ninong' }));
  const rows = computeAutoSeat(ROW, sponsors, handSeated, STAGE, null);
  assert.ok(!rows.some((r) => r.guest_id === 'n1'), 'the hand-seated sponsor was re-seated');
  assert.equal(seatTableOf(rows, 'n2'), 'rr');
  assert.equal(seatTableOf(rows, 'n3'), 'rr');
  assert.ok(!rows.some((r) => r.table_id === 'rr' && r.seat_number === 0), 'their chair was reused');
});

test('auto-seat: the couple and the sweetheart table are left alone', () => {
  const sweet = tbl({ table_id: 'sweet', table_type: 'sweetheart_2', capacity: 2, x_pos: 50, y_pos: 12 });
  const guests = [
    guest({ guest_id: 'bride', role: 'bride' }),
    guest({ guest_id: 'groom', role: 'groom' }),
    guest({ guest_id: 'n1', role: 'principal_sponsor_ninong' }),
    guest({ guest_id: 'bp', role: 'bride_parents', group_category: 'family' }),
  ];
  const rows = computeAutoSeat([sweet, ...ROW], guests, [], STAGE, null);
  assert.ok(!rows.some((r) => r.guest_id === 'bride' || r.guest_id === 'groom'));
  assert.ok(!rows.some((r) => r.table_id === 'sweet'));
  assert.equal(rows.length, 2);
});

test('role seating: stored choices are read, never repaired; the default is "together"', () => {
  assert.deepEqual(parseRoleSeating(null), {});
  assert.deepEqual(parseRoleSeating([]), {});
  assert.deepEqual(
    parseRoleSeating({ wedding_party: 'group', principal_sponsors: 'nope', made_up: 'group', bearers_flower_girl: 'together' }),
    { wedding_party: 'group', bearers_flower_girl: 'together' },
  );
  assert.equal(roleSeatingChoice({}, 'principal_sponsors'), 'together');
  assert.equal(roleSeatingChoice(null, 'immediate_family'), 'together');
  assert.equal(roleSeatingChoice({ wedding_party: 'group' }, 'wedding_party'), 'group');
});

test("role seating: each toggle is named in the couple's own role words", () => {
  const crew = { bridesmaid: { one: "Bride's Crew" }, groomsman: { one: "Groom's Crew" }, flower_girl: { one: 'Little Angel', many: 'Little Angels' } };
  assert.equal(roleSeatingLabel('wedding_party', crew), "Bride's Crew & Groom's Crew");
  assert.equal(roleSeatingLabel('wedding_party', null), 'Bridesmaids & Groomsmen');
  assert.equal(roleSeatingLabel('bearers_flower_girl', crew), 'Ring Bearers & Little Angels');
  assert.equal(roleSeatingLabels(crew).wedding_party, "Bride's Crew & Groom's Crew");
  // A Muslim wedding offers no principal sponsors — no toggle for them.
  assert.ok(!roleSeatingSetsFor(['guest', 'wali', 'bridesmaid']).includes('principal_sponsors'));
  assert.ok(roleSeatingSetsFor(['guest', 'wali', 'bridesmaid']).includes('wedding_party'));
});

// Stage order here is [c, far, nb] — 'far' is the NEXT table by stage distance
// but across the room; 'nb' sits right behind 'c'. An overflowing role set must
// take c + nb, never c + far.
const SPREAD = [
  tbl({ table_id: 'c', capacity: 10, x_pos: 25, y_pos: 28 }),
  tbl({ table_id: 'far', capacity: 10, x_pos: 78, y_pos: 30 }),
  tbl({ table_id: 'nb', capacity: 10, x_pos: 25, y_pos: 48 }),
];

test('auto-seat: an overflowing role set spills to the table BESIDE it, not the next one from the stage', () => {
  const sponsors = Array.from({ length: 14 }, (_, i) =>
    guest({ guest_id: `s${String(i).padStart(2, '0')}`, role: 'principal_sponsor_ninong' }),
  );
  const rows = computeAutoSeat(SPREAD, sponsors, [], STAGE, null);
  assert.deepEqual([...tablesOf(rows, sponsors.map((s) => s.guest_id))].sort(), ['c', 'nb']);
  // Even with the couple's group-adjacency switch OFF — sponsors are never scattered.
  const off = computeAutoSeat(SPREAD, sponsors, [], STAGE, null, undefined, false);
  assert.deepEqual([...tablesOf(off, sponsors.map((s) => s.guest_id))].sort(), ['c', 'nb']);
});

test('auto-seat: when a group spans two tables, a plus-one still lands beside their bringer', () => {
  const two = [
    tbl({ table_id: 'a', capacity: 10, x_pos: 40, y_pos: 30 }),
    tbl({ table_id: 'b', capacity: 10, x_pos: 60, y_pos: 30 }),
  ];
  // Nine seat first (g0..g8), leaving one chair at the first table; 'gz' + their
  // plus-one need two chairs together.
  const grp = Array.from({ length: 9 }, (_, i) => guest({ guest_id: `g${i}`, group_id: 'titos' }));
  const gz = guest({ guest_id: 'gz', group_id: 'titos' });
  const plus = guest({ guest_id: 'gz+1', plus_one_of_guest_id: 'gz' });
  const rows = computeAutoSeat(two, [...grp, gz, plus], [], STAGE, null);
  assert.equal(rows.length, 11);
  assert.equal(seatTableOf(rows, 'gz'), seatTableOf(rows, 'gz+1'), 'split from their plus-one');
});

// 🔒 SHARED-BUNDLE FENCE (2026-09-30). The seat-plan editor is a lazy client
// chunk; when it (via lib/role-seating.ts) imported the role-word modules,
// webpack re-shuffled its shared split chunks and the always-loaded runtime
// went ~12 bytes over the 202KB shared budget. The labels are made on the
// server (lib/role-seating-labels.ts) and passed in as strings instead.
test('role seating stays import-free, and the seat-plan editor never imports the role-word modules', () => {
  const src = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');
  assert.doesNotMatch(src('lib/role-seating.ts'), /^\s*import\b/m, 'lib/role-seating.ts must import nothing');
  const editor = src('app/dashboard/[eventId]/seating/_components/seating-editor.tsx');
  for (const mod of ['role-seating-labels', 'role-names', 'role-groups']) {
    assert.doesNotMatch(editor, new RegExp(`from '@/lib/${mod}'`), `seating-editor imports lib/${mod}`);
  }
});

// ---------------------------------------------------------------------------
// AUTO ARRANGE ADDS TABLES (owner 2026-09-30 · "it did not add tables").
// The live room: two serpentine arcs (3 chairs each) and one Round (10 seats),
// all 16 chairs taken, 82 guests who haven't declined. Auto Arrange seated no
// one and said "Everyone who hasn't declined already has a seat."
// ---------------------------------------------------------------------------

function ownerRoom() {
  const tables = [
    tbl({ table_id: 't1', table_label: 'Table 1', table_type: 'serpentine', capacity: 3, x_pos: 30, y_pos: 30 }),
    tbl({ table_id: 't2', table_label: 'Table 2', table_type: 'round_10', capacity: 10, x_pos: 50, y_pos: 30 }),
    tbl({ table_id: 't3', table_label: 'Table 3', table_type: 'serpentine', capacity: 3, x_pos: 70, y_pos: 30 }),
  ];
  const guests: AutoSeatGuest[] = [
    guest({ guest_id: 'bride', role: 'bride' }),
    guest({ guest_id: 'groom', role: 'groom' }),
    guest({ guest_id: 'no1', rsvp_status: 'declined' }),
    guest({ guest_id: 'no2', rsvp_status: 'declined' }),
  ];
  for (let i = 0; i < 82; i++) {
    guests.push(
      guest({
        guest_id: `g${String(i).padStart(2, '0')}`,
        // A sponsor set, a family, and pending replies ride along — every kind
        // auto-seat must still place once the room is big enough.
        role: i < 8 ? 'principal_sponsor' : 'friend',
        group_category: i >= 8 && i < 20 ? 'family' : 'friends',
        rsvp_status: i % 5 === 0 ? 'pending' : 'attending',
      }),
    );
  }
  const assignments: SeatAssignmentRow[] = [];
  const cap: Record<string, number> = { t1: 3, t2: 10, t3: 3 };
  let gi = 0;
  for (const [tid, n] of Object.entries(cap)) {
    for (let s = 0; s < n; s++) {
      assignments.push(asg({ guest_id: `g${String(gi).padStart(2, '0')}`, table_id: tid, seat_number: s }));
      gi++;
    }
  }
  return { tables, guests, assignments };
}

test('auto-arrange room: the owner\'s room is 66 chairs short and gets 7 Round (10 seats) tables', () => {
  const { tables, guests, assignments } = ownerRoom();
  const room = autoSeatRoom(tables, guests, assignments);
  assert.deepEqual(room, { toSeat: 66, freeSeats: 0, shortfall: 66 });
  const add = tablesToAddForAutoSeat(room.shortfall, tables.map((t) => t.table_label));
  assert.equal(add.length, 7);
  assert.deepEqual(
    add.map((t) => t.label),
    ['Table 4', 'Table 5', 'Table 6', 'Table 7', 'Table 8', 'Table 9', 'Table 10'],
    'new tables continue the room\'s numbering',
  );
  assert.ok(add.every((t) => t.type === 'round_10' && t.capacity === 10));
});

test('auto-arrange room: with the added tables, every guest who has not declined gets a seat and nobody moves', () => {
  const { tables, guests, assignments } = ownerRoom();
  const add = tablesToAddForAutoSeat(
    autoSeatRoom(tables, guests, assignments).shortfall,
    tables.map((t) => t.table_label),
  );
  const grown = [
    ...tables,
    ...add.map((t, i) =>
      tbl({ table_id: `n${i}`, table_label: t.label, table_type: t.type, capacity: t.capacity, x_pos: 20 + (i % 4) * 20, y_pos: 50 + Math.floor(i / 4) * 20 }),
    ),
  ];
  const rows = computeAutoSeat(grown, guests, assignments, STAGE);
  assert.equal(rows.length, 66, 'all 66 unseated, non-declined, non-couple guests are seated');
  const seatedBefore = new Set(assignments.map((a) => a.guest_id));
  assert.ok(rows.every((r) => !seatedBefore.has(r.guest_id)), 'a guest already seated is never moved');
  assert.ok(rows.every((r) => r.guest_id !== 'no1' && r.guest_id !== 'no2'), 'declined stay out');
  // The truth the toast reads: nobody left over.
  assert.equal(autoSeatRoom(grown, guests, assignments).toSeat - rows.length, 0);
  assert.equal(autoSeatRoom(grown, guests, [...assignments, ...rows.map((r) => asg(r))]).toSeat, 0);
});

test('auto-arrange room: a room that already holds everyone adds nothing', () => {
  const tables = [tbl({ table_id: 'a', table_label: 'Table 1' }), tbl({ table_id: 'b', table_label: 'Table 2' })];
  const guests = Array.from({ length: 20 }, (_, i) => guest({ guest_id: `x${i}` }));
  const room = autoSeatRoom(tables, guests, []);
  assert.deepEqual(room, { toSeat: 20, freeSeats: 20, shortfall: 0 });
  assert.deepEqual(tablesToAddForAutoSeat(room.shortfall, ['Table 1', 'Table 2']), []);
});

test('auto-arrange room: the sweetheart and deleted chairs are not room; the couple and declined are not guests to seat', () => {
  const tables = [
    tbl({ table_id: 'sw', table_label: 'Sweetheart', table_type: 'sweetheart_2', capacity: 2 }),
    tbl({ table_id: 'a', table_label: 'Table 1', capacity: 10, removed_seats: [8, 9] }),
  ];
  const guests = [
    guest({ guest_id: 'bride', role: 'bride' }),
    guest({ guest_id: 'groom', role: 'groom' }),
    guest({ guest_id: 'd', rsvp_status: 'declined' }),
    ...Array.from({ length: 11 }, (_, i) => guest({ guest_id: `y${i}` })),
  ];
  const room = autoSeatRoom(tables, guests, [asg({ guest_id: 'y0', table_id: 'a' })]);
  assert.deepEqual(room, { toSeat: 10, freeSeats: 7, shortfall: 3 });
  // And the count agrees with what the seater actually does.
  const rows = computeAutoSeat(tables, guests, [asg({ guest_id: 'y0', table_id: 'a' })], STAGE);
  assert.equal(rows.length, 7);
  assert.ok(rows.every((r) => r.table_id !== 'sw'), 'the sweetheart is never filled by auto-seat');
});

test('auto-arrange room: new tables fill numbering gaps and skip 4 for a Chinese wedding', () => {
  assert.deepEqual(
    tablesToAddForAutoSeat(15, ['Table 1', 'Table 3', 'Sponsors']).map((t) => t.label),
    ['Table 2', 'Table 4'],
  );
  assert.deepEqual(
    tablesToAddForAutoSeat(25, ['Table 1', 'Table 2', 'Table 3'], { skipFour: true }).map((t) => t.label),
    ['Table 5', 'Table 6', 'Table 7'],
  );
  assert.equal(tablesToAddForAutoSeat(10_000, []).length, 60, 'a runaway import is capped like a draft');
  assert.equal(autoArrangeNewTableKey('Table 4'), 'new:Table 4');
});

test('auto-arrange toast: never says everyone has a seat while anyone is still without one', () => {
  // DECISION_LOG 2026-09-30 "AUTO ARRANGE ADDS TABLES…" + 2026-10-01 "SEAT PLAN
  // + WALKING ORDER DESIGN — APPROVED": ONE truthful line, the unseated count
  // when anyone is left, "everyone has a seat" only at 0.
  const still = autoArrangeSummary({ tablesAdded: 0, seated: 0, unseated: 66 });
  assert.doesNotMatch(still, /everyone/i);
  assert.equal(still, '66 still need a seat');
  const one = autoArrangeSummary({ tablesAdded: 0, seated: 2, unseated: 1 });
  assert.equal(one, 'Seated 2 guests · 1 still needs a seat');
  const short = autoArrangeSummary({ tablesAdded: 2, seated: 17, unseated: 3 });
  assert.equal(short, 'Added 2 tables of 10 · 3 still need a seat');

  const grew = autoArrangeSummary({ tablesAdded: 2, seated: 14, unseated: 0 });
  assert.equal(grew, 'Added 2 tables of 10 · everyone has a seat');
  const seatedOnly = autoArrangeSummary({ tablesAdded: 0, seated: 1, unseated: 0 });
  assert.equal(seatedOnly, 'Seated 1 guest · everyone has a seat');
  const done = autoArrangeSummary({ tablesAdded: 0, seated: 0, unseated: 0 });
  assert.equal(done, 'Everyone already has a seat');
});
