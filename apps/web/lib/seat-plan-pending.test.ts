/**
 * seat-plan-pending.test.ts — THE SEAT PLAN'S WAITING LIST (owner 10 Dec 2026: seat changes wait for Done, Undo removed;
 * drawing PR #8958, `build-sessions/seat-plan-done-2026-12-10/`).
 *
 * The pure half of the build: the list laid over the saved seats, the counts and words, a form sent under today's lock,
 * Done's words partway, the draft kept on the device, and an accepted plan read in the browser.
 *
 * Sabotage (each goes red): let `applySeatOp` keep a seat on unseat · let a later change lose to an earlier one · send a
 * kept form under the lock it was made with · count a change that put a guest back where they were saved · say "Saved"
 * when one failed · restore a draft made on another saved plan · read a planId that is not one · keep a write the next
 * change undoes at once · fold a bulk run or a chair · drop a list that still changes a lock.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySeatOp,
  changedChairKeys,
  changedTableIds,
  changesWords,
  doneTally,
  doneWords,
  draftLine,
  draftOutcome,
  fieldsOf,
  foldSeatChange,
  overlayChairs,
  overlaySeatChanges,
  overlaySeats,
  parseSeatDraft,
  pendingForm,
  pendingSeatCount,
  planOps,
  readPlanId,
  savedSeatsStamp,
  seatChangeCount,
  seatDraftKey,
  seatsFromOverlay,
  writePlanId,
  SEAT_DRAFT_VERSION,
  type PendingSeatChange,
  type PendingSeatOp,
} from './seat-plan-pending';

type G = { guest_id: string; seated_table_id: string | null; seat_number: number | null; seat_locked: boolean; seat_placed_by?: string | null };
const saved: G[] = [
  { guest_id: 'ana', seated_table_id: 't1', seat_number: 0, seat_locked: false },
  { guest_id: 'ben', seated_table_id: 't1', seat_number: 1, seat_locked: false },
  { guest_id: 'cai', seated_table_id: null, seat_number: null, seat_locked: false },
];
const change = (id: string, ops: PendingSeatChange['ops'], chairs?: PendingSeatChange['chairs']): PendingSeatChange => ({
  id,
  at: 1,
  label: id,
  detail: id,
  calls: [{ call: 'assignGuest', fields: [['event_id', 'e1']] }],
  ops,
  ...(chairs ? { chairs } : {}),
});

test('1 · the list lays over the saved seats, in order, and never touches the saved rows', () => {
  const list = [change('a', [{ type: 'seat', guestId: 'cai', tableId: 't2', seat: 3 }]), change('b', [{ type: 'seat', guestId: 'cai', tableId: 't3', seat: 0 }, { type: 'unseat', guestId: 'ana' }])];
  const now = overlaySeatChanges(saved, list);
  assert.deepEqual(now.find((g) => g.guest_id === 'cai'), { guest_id: 'cai', seated_table_id: 't3', seat_number: 0, seat_locked: false, seat_placed_by: 'couple' });
  assert.equal(now.find((g) => g.guest_id === 'ana')?.seated_table_id, null);
  assert.equal(now.find((g) => g.guest_id === 'ana')?.seat_number, null);
  assert.equal(saved[0]!.seated_table_id, 't1', 'the saved rows changed');
  assert.equal(overlaySeatChanges(saved, []), saved, 'an empty list must return the saved rows themselves');
});

test('2 · a lock and a group seat are laid over too', () => {
  const locked = applySeatOp(saved, { type: 'lock', guestId: 'ben', locked: true });
  assert.equal(locked.find((g) => g.guest_id === 'ben')?.seat_locked, true);
  const grouped = applySeatOp(saved, { type: 'seatGroup', ids: ['ana', 'cai'], tableId: 't9' });
  assert.deepEqual(grouped.filter((g) => g.seated_table_id === 't9').map((g) => g.guest_id), ['ana', 'cai']);
});

test('3 · chairs taken away and brought back wait in the list too', () => {
  const tables = [{ table_id: 't1', removed_seats: [5] as number[] | null }, { table_id: 't2', removed_seats: null }];
  const now = overlayChairs(tables, [change('c', [], [{ tableId: 't2', seat: 2, removed: true }, { tableId: 't1', seat: 5, removed: false }])]);
  assert.deepEqual(now.find((t) => t.table_id === 't2')?.removed_seats, [2]);
  assert.deepEqual(now.find((t) => t.table_id === 't1')?.removed_seats, []);
  assert.deepEqual(changedChairKeys(tables, now).sort(), ['t1:5', 't2:2']);
});

test('4 · the count and the dashed rings are what differs from the saved plan, nothing else', () => {
  const back = overlaySeatChanges(saved, [change('x', [{ type: 'unseat', guestId: 'ana' }]), change('y', [{ type: 'seat', guestId: 'ana', tableId: 't1', seat: 0 }])]);
  assert.equal(pendingSeatCount(saved, back), 0, 'a guest put back where they were saved still counts');
  const moved = overlaySeatChanges(saved, [change('z', [{ type: 'seat', guestId: 'cai', tableId: 't2', seat: 1 }])]);
  assert.equal(pendingSeatCount(saved, moved), 1);
  assert.deepEqual([...changedTableIds(saved, moved)], ['t2']);
  const off = overlaySeatChanges(saved, [change('w', [{ type: 'unseat', guestId: 'ben' }])]);
  assert.deepEqual([...changedTableIds(saved, off)], ['t1'], 'the table a guest left is a changed table');
  assert.deepEqual([...changedTableIds(saved, saved, ['t4:2'])], ['t4'], 'a chair taken away marks its table');
});

test('5 · the chip and Done say the exact words', () => {
  assert.equal(changesWords(1), '1 change');
  assert.equal(changesWords(3), '3 changes');
  assert.equal(doneWords(4, 0, null), 'Saved. Others can edit the plan now.');
  assert.equal(doneWords(11, 2, 'A table is full.'), 'Saved 9 of 11 changes. 2 couldn’t be saved: A table is full.');
  assert.doesNotMatch(doneWords(3, 1, null), /^Saved\./, 'a part is never said as all saved');
});

test('6 · a kept form is sent under the lock held NOW, never the one it was made under', () => {
  const fd = new FormData();
  fd.set('event_id', 'e1');
  fd.set('lock_id', 'old-lock');
  fd.set('guest_id', 'ana');
  const fields = fieldsOf(fd);
  assert.deepEqual(fields, [['event_id', 'e1'], ['guest_id', 'ana']], 'the lock was kept in the list');
  const sent = pendingForm({ call: 'unassignGuest', fields }, 'new-lock');
  assert.equal(sent.get('lock_id'), 'new-lock');
  assert.equal(sent.get('guest_id'), 'ana');
  assert.equal(pendingForm({ call: 'unassignGuest', fields }, null).get('lock_id'), '');
});

test('7 · the draft on this device comes back only onto the plan it was made on', () => {
  const tables = [{ table_id: 't1', removed_seats: null }];
  const stamp = savedSeatsStamp(saved, tables);
  const list = [change('a', [{ type: 'seat', guestId: 'cai', tableId: 't1', seat: 2 }])];
  const raw = JSON.stringify({ v: SEAT_DRAFT_VERSION, eventId: 'e1', stamp, keptAt: 1, changes: list });
  const draft = parseSeatDraft(raw, 'e1');
  assert.ok(draft, 'a good draft did not read');
  assert.equal(draftOutcome(draft!, stamp), 'restore');
  const resaved = saved.map((g) => (g.guest_id === 'ben' ? { ...g, seat_number: 4 } : g));
  assert.equal(draftOutcome(draft!, savedSeatsStamp(resaved, tables)), 'stale', 'a draft made on another saved plan came back');
  assert.equal(parseSeatDraft(raw, 'e2'), null, 'another event’s draft read');
  assert.equal(parseSeatDraft('{nope', 'e1'), null);
  assert.equal(parseSeatDraft(JSON.stringify({ v: SEAT_DRAFT_VERSION, eventId: 'e1', stamp, keptAt: 1, changes: [{ id: 'x' }] }), 'e1'), null, 'a half-read change was kept');
  assert.equal(seatDraftKey('e1'), 'seating:draft:e1');
  assert.equal(draftLine(3, '9:41 PM', 'restore'), '3 changes from 9:41 PM, not saved yet.');
  assert.equal(draftLine(1, '9:41 PM', 'stale'), 'Your 1 change from 9:41 PM wasn’t kept: the plan was saved since.');
});

test('7b · a draft holding every kind of change comes back whole (a priority change used to lose the entire list)', () => {
  // Keyed by kind, so a new op kind does not compile here until it has a sample.
  const samples: { [T in PendingSeatOp['type']]: Array<Extract<PendingSeatOp, { type: T }>> } = {
    seat: [{ type: 'seat', guestId: 'g1', tableId: 't1', seat: 3 }, { type: 'seat', guestId: 'g1', tableId: 't1', seat: null }],
    unseat: [{ type: 'unseat', guestId: 'g1' }],
    lock: [{ type: 'lock', guestId: 'g1', locked: true }],
    priority: [{ type: 'priority', guestId: 'g1', value: 2 }, { type: 'priority', guestId: 'g1', value: null }],
    seatGroup: [{ type: 'seatGroup', ids: ['g1', 'g2'], tableId: 't1' }],
  };
  const changes = Object.values(samples)
    .flat()
    .map((op, i) => ({ id: `c${i}`, at: i, label: 'Ana Reyes', detail: op.type, calls: [{ call: 'setGuestSeatingPriority' as const, fields: [['guest_id', 'g1']] as Array<[string, string]> }], ops: [op] }));
  const kept = { v: SEAT_DRAFT_VERSION, eventId: 'e1', stamp: 's', keptAt: 1, changes };
  assert.deepEqual(parseSeatDraft(JSON.stringify(kept), 'e1'), kept);
  const withOp = (op: unknown) => JSON.stringify({ ...kept, changes: [{ ...changes[0], ops: [op] }] });
  assert.equal(parseSeatDraft(withOp({ type: 'priority', guestId: 'g1', value: 'high' }), 'e1'), null, 'a malformed priority was read');
  assert.equal(parseSeatDraft(withOp({ type: 'toString', guestId: 'g1' }), 'e1'), null, 'an unknown kind was read');
});

test('8 · an accepted plan reads in the browser, and draws its clears then its seats', () => {
  const plan = { base: 'b', clear: ['ana'], newTables: [], positions: {}, rows: [{ guest_id: 'cai', table: 't1', seat_number: 0 }, { guest_id: 'ben', table: 'new:k1', seat_number: 0 }], unseated: 2 };
  const id = writePlanId(plan);
  assert.deepEqual(readPlanId(id), plan);
  assert.equal(readPlanId('not-a-plan'), null);
  assert.deepEqual(planOps(plan), [
    { type: 'unseat', guestId: 'ana' },
    { type: 'seat', guestId: 'cai', tableId: 't1', seat: 0 },
  ], 'a row on a table not made yet was drawn');
});

test('9 · the server reads the plan as drawn only for this event’s guests and tables, each guest once', () => {
  const now = overlaySeatChanges(saved, [change('a', [{ type: 'seat', guestId: 'cai', tableId: 't2', seat: 1 }])]);
  const raw = JSON.stringify([...overlaySeats(now), { guest_id: 'eve', table_id: 't1', seat_number: 3, locked: false }, { guest_id: 'cai', table_id: 't1', seat_number: 7, locked: false }]);
  const savedRows = [{ assignment_id: 's1', guest_id: 'ana', table_id: 't1', seat_number: 0, locked: false, placed_by: 'auto' }];
  const out = seatsFromOverlay(raw, savedRows, new Set(['ana', 'ben', 'cai']), new Set(['t1', 't2']));
  assert.deepEqual(out.map((r) => r.guest_id).sort(), ['ana', 'ben', 'cai'], 'a stranger or a guest twice got in');
  assert.equal(out.find((r) => r.guest_id === 'ana')?.assignment_id, 's1', 'an unchanged seat lost its saved row');
  assert.equal(out.find((r) => r.guest_id === 'cai')?.table_id, 't2');
  assert.equal(seatsFromOverlay(null, savedRows, new Set(['ana']), new Set(['t1'])), savedRows, 'no overlay must read the saved seats');
});

test('ONE COUNT · the chip, the sheet, the leave question and Done all count the same changes (controller review of #8967)', () => {
  const tables = [{ table_id: 't1', removed_seats: [] as number[] }, { table_id: 'choir', removed_seats: [] as number[] }];
  // Clear t1 (two guests leave) is one list step; seating Cai at Choir is the next — 3 changes in the chip's unit.
  const clear = change('clear', [{ type: 'unseat', guestId: 'ana' }, { type: 'unseat', guestId: 'ben' }]);
  const choir = change('choir', [{ type: 'seat', guestId: 'cai', tableId: 'choir', seat: 0 }]);
  const list = [clear, choir];
  assert.equal(seatChangeCount(saved, tables, list), 3, 'the chip counts guests, not list steps');
  assert.equal(seatChangeCount(saved, tables, []), 0);
  // Done: the clear landed, Choir refused. Total is what the chip said; what is left is what the chip says next.
  const t = doneTally(saved, tables, list, 1);
  assert.deepEqual(t, { total: 3, left: 1 });
  const afterSaved = overlaySeatChanges(saved, [clear]);
  assert.equal(t.left, seatChangeCount(afterSaved, tables, [choir]), 'Done’s “left” is not the chip’s next number');
  assert.equal(doneWords(t.total, t.left, 'Choir has no free chair'), 'Saved 2 of 3 changes. 1 couldn’t be saved: Choir has no free chair.');
  // The layout's unsaved moves stay unsaved when a seat is refused, and count in both.
  assert.deepEqual(doneTally(saved, tables, list, 1, 2), { total: 5, left: 3 });
  // Nothing landed: all of it is left. Everything landed: nothing is.
  assert.deepEqual(doneTally(saved, tables, list, 0), { total: 3, left: 3 });
  assert.deepEqual(doneTally(saved, tables, list, 2), { total: 3, left: 0 });
});

test('FOLD · a change the next one undoes is not sent; a list back at the saved seats is empty (walk of #8967)', () => {
  const tables = [{ table_id: 't1', removed_seats: [] as number[] }, { table_id: 'choir', removed_seats: [] as number[] }];
  const seatAt = (id: string, guestId: string, tableId: string) => change(id, [{ type: 'seat', guestId, tableId, seat: 0 }]);
  const unseatOf = (id: string, guestId: string): PendingSeatChange => ({ ...change(id, [{ type: 'unseat', guestId }]), calls: [{ call: 'unassignGuest', fields: [] }] });
  // Cai: Choir → off → t2. Only "Cai → t2" is left to send — Choir's write would be refused and hold Done up.
  let list: PendingSeatChange[] = [];
  list = foldSeatChange(list, seatAt('a', 'cai', 'choir'), saved, tables);
  list = foldSeatChange(list, unseatOf('b', 'cai'), saved, tables);
  assert.deepEqual(list, [], 'Cai seated and taken off again is no change: Done sends nothing');
  list = foldSeatChange([seatAt('a', 'cai', 'choir'), unseatOf('b', 'cai')], seatAt('c', 'cai', 't2'), saved, tables);
  assert.deepEqual(list.map((c) => c.id), ['c']);
  // Only the END folds: a change for someone else in between keeps the earlier write (its order may matter).
  list = foldSeatChange([seatAt('a', 'cai', 'choir'), unseatOf('b', 'ana')], seatAt('c', 'cai', 't2'), saved, tables);
  assert.deepEqual(list.map((c) => c.id), ['a', 'b', 'c']);
  // A change that set more than the new one does stays (Clear t1 took Ana AND Ben off; re-seating Ana keeps it).
  const clearT1: PendingSeatChange = { ...change('clear', [{ type: 'unseat', guestId: 'ana' }, { type: 'unseat', guestId: 'ben' }]), calls: [{ call: 'unassignGuest', fields: [] }] };
  assert.deepEqual(foldSeatChange([clearT1], seatAt('d', 'ana', 'choir'), saved, tables).map((c) => c.id), ['clear', 'd']);
  // A bulk run or a chair never folds — its calls do more than its ops say.
  const bulk: PendingSeatChange = { ...seatAt('run', 'cai', 'choir'), calls: [{ call: 'autoArrange', fields: [] }] };
  assert.deepEqual(foldSeatChange([bulk], seatAt('e', 'cai', 't2'), saved, tables).map((c) => c.id), ['run', 'e']);
  const chair = change('chair', [{ type: 'seat', guestId: 'cai', tableId: 'choir', seat: 0 }], [{ tableId: 'choir', seat: 4, removed: true }]);
  assert.deepEqual(foldSeatChange([chair], seatAt('f', 'cai', 't2'), saved, tables).map((c) => c.id), ['chair', 'f']);
  // A seat change never stands in for a lock: Ana’s lock stays when Ana is moved, and a list holding only a lock is kept.
  const lockAna: PendingSeatChange = { ...change('lock', [{ type: 'lock', guestId: 'ana', locked: true }]), calls: [{ call: 'toggleSeatLock', fields: [] }] };
  assert.deepEqual(foldSeatChange([lockAna], seatAt('g', 'ana', 'choir'), saved, tables).map((c) => c.id), ['lock', 'g']);
  assert.deepEqual(foldSeatChange([], lockAna, saved, tables).map((c) => c.id), ['lock']);
});
