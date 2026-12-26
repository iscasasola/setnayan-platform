/**
 * seat-plan-settle.test.ts — WAITING SEAT CHANGES NEVER NAME A TABLE OR A GUEST THAT IS GONE (owner 26 Dec 2026).
 *
 * A table deleted with a change still waiting blocked Done every time after; a guest who declined was seated on Done.
 * The tests SEND the settled list to a small stand-in for the seat actions that refuses what the real ones refuse (a
 * missing table, a taken chair, a swap or a plan naming somebody with no seat), then read who sits where.
 *
 * Sabotage (each goes red): return the list as it is · drop a change whole · leave a moved guest in their old chair ·
 * keep a deleted table's chairs · keep a plan's row on it · seat before taking off · read a table not seen yet as gone.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { overlaySeatChanges, planOps, readPlanId, writePlanId, type PendingCall, type PendingSeatChange, type PendingSeatOp } from './seat-plan-pending';
import { guestsNotComing, notComingOf, notComingWords, settleSeatChanges, tablesNamed } from './seat-plan-settle';

type G = { guest_id: string; seated_table_id: string | null; seat_number: number | null; seat_locked: boolean; rsvp_status: string };
const g = (guest_id: string, seated_table_id: string | null = null, seat_number: number | null = null, rsvp_status = 'attending'): G => ({ guest_id, seated_table_id, seat_number, seat_locked: false, rsvp_status });
const T = (...ids: string[]) => ids.map((table_id) => ({ table_id, removed_seats: [] as number[] }));
let n = 0;
const ch = (calls: Array<[PendingCall['call'], Record<string, string>]>, ops: PendingSeatOp[], chairs?: PendingSeatChange['chairs']): PendingSeatChange => ({
  id: `c${(n += 1)}`,
  at: n,
  label: 'x',
  detail: 'A → B',
  calls: calls.map(([call, f]) => ({ call, fields: Object.entries({ event_id: 'e', ...f }) })),
  ops,
  ...(chairs ? { chairs } : {}),
});
const seat = (guestId: string, tableId: string, s: number) => ch([['assignGuest', { table_id: tableId, guest_id: guestId, seat_number: String(s) }]], [{ type: 'seat', guestId, tableId, seat: s }]);
const chair = (tableId: string, s: number) => ch([['setTableSeat', { table_id: tableId, seat_number: String(s), removed: 'true' }]], [], [{ tableId, seat: s, removed: true }]);

/** The seat actions, as strict as the real ones. Throws where they refuse. */
function send(list: readonly PendingSeatChange[], saved: readonly G[], tables: readonly string[]): Record<string, string | null> {
  const at = new Map(saved.map((x) => [x.guest_id, x.seated_table_id && tables.includes(x.seated_table_id) ? `${x.seated_table_id}:${x.seat_number}` : null] as const));
  const needTable = (t: string) => assert.ok(tables.includes(t), `a write names the deleted table ${t}`);
  const put = (id: string, t: string, s: string) => {
    needTable(t);
    for (const [other, where] of at) assert.ok(other === id || where !== `${t}:${s}`, `${id} is sent to ${other}'s chair`);
    at.set(id, `${t}:${s}`);
  };
  for (const c of list) {
    for (const call of c.calls) {
      const f = Object.fromEntries(call.fields);
      if (call.call === 'assignGuest') {
        const along = JSON.parse(f.along ?? '[]') as Array<{ guest_id: string; seat_number: number }>;
        assert.ok(along.length <= 8, 'more than nine people in one write');
        put(f.guest_id!, f.table_id!, f.seat_number!);
        for (const a of along) put(a.guest_id, f.table_id!, String(a.seat_number));
      } else if (call.call === 'unassignGuest') {
        const also = (f.also ?? '').split(',').filter(Boolean);
        assert.ok(also.length <= 8, 'more than nine people in one write');
        for (const id of [f.guest_id!, ...also]) at.set(id, null);
      } else if (call.call === 'swapSeats') {
        const [a, b] = [at.get(f.guest_a_id!), at.get(f.guest_b_id!)];
        assert.ok(a && b, 'a swap names somebody with no seat');
        at.set(f.guest_a_id!, b);
        at.set(f.guest_b_id!, a);
      } else if (call.call === 'setTableSeat' || call.call === 'assignGroup') {
        needTable(f.table_id!);
        if (call.call === 'assignGroup') (JSON.parse(f.guest_ids!) as string[]).forEach((id, i) => put(id, f.table_id!, String(i)));
      } else if (call.call === 'acceptArrange') {
        const p = readPlanId(f.plan_id!);
        assert.ok(p && p.base.length > 0, 'the plan does not read');
        for (const id of p.clear) {
          assert.ok(at.get(id), `the plan takes ${id} off a seat they do not have`);
          at.set(id, null);
        }
        for (const r of p.rows) put(r.guest_id, r.table, String(r.seat_number));
      } else assert.fail(`${call.call} is not in the stand-in`);
    }
  }
  return Object.fromEntries(at);
}
/** Settle, send, and check that what was sent is exactly what the plan draws. */
function settleAndSend(list: PendingSeatChange[], saved: G[], gone: string[], left: string[]) {
  const out = settleSeatChanges(list, saved, T(...left), new Set(gone), guestsNotComing(saved));
  const at = send(out, saved, left);
  for (const x of overlaySeatChanges(saved.map((s) => (s.seated_table_id && gone.includes(s.seated_table_id) ? { ...s, seated_table_id: null, seat_number: null } : s)), out)) {
    const grouped = out.some((c) => c.ops.some((o) => o.type === 'seatGroup' && o.ids.includes(x.guest_id)));
    if (grouped) assert.equal(at[x.guest_id]?.split(':')[0], x.seated_table_id);
    else assert.equal(at[x.guest_id], x.seated_table_id ? `${x.seated_table_id}:${x.seat_number}` : null, `${x.guest_id} is drawn in one place and saved in another`);
  }
  return { out, at };
}

test('1 · nothing gone → the very same list, so nothing redraws', () => {
  const list = [seat('ana', 't2', 0)];
  assert.equal(settleSeatChanges(list, [g('ana')], T('t1', 't2'), new Set(), new Set()), list);
  assert.equal(settleSeatChanges(list, [g('ana'), g('zoe', null, null, 'declined')], T('t1', 't2'), new Set(['t9']), new Set(['zoe'])), list);
});

test('2 · THE BUG: a chair taken off a table that is then deleted no longer blocks Done, and the rest is still saved', () => {
  const list = [chair('t2', 3), seat('ana', 't1', 0)];
  assert.throws(() => send(list, [g('ana')], ['t1']), /deleted table/, 'the stand-in refuses what the server refused');
  const { out, at } = settleAndSend(list, [g('ana')], ['t2'], ['t1']);
  assert.equal(at.ana, 't1:0');
  assert.equal(out[0], list[1], 'a change that names nothing gone is not touched');
  assert.deepEqual(settleSeatChanges([chair('t2', 3)], [], T('t1'), new Set(['t2']), new Set()), [], 'nothing left → nothing waits');
});

test('3 · a guest moved to the deleted table goes to "To seat", never back to a chair given away since', () => {
  const saved = [g('ana', 't1', 0), g('ben')];
  const { at, out } = settleAndSend([seat('ana', 't2', 0), seat('ben', 't1', 0)], saved, ['t2'], ['t1']);
  assert.deepEqual(at, { ana: null, ben: 't1:0' });
  assert.match(out[0]!.detail, /^To seat · the table was deleted$/);
});

test('4 · swaps: with the deleted table, and of two whole tables', () => {
  const swap = ch([['swapSeats', { guest_a_id: 'ana', guest_b_id: 'ben' }]], [{ type: 'seat', guestId: 'ana', tableId: 't1', seat: 4 }, { type: 'seat', guestId: 'ben', tableId: 't2', seat: 0 }]);
  assert.deepEqual(settleAndSend([swap], [g('ana', 't2', 0), g('ben', 't1', 4)], ['t2'], ['t1']).at, { ana: 't1:4', ben: null });
  // Moved onto t2 and swapped off it again, all before Done.
  assert.deepEqual(settleAndSend([seat('ana', 't2', 0), swap], [g('ana', 't1', 1), g('ben', 't1', 4)], ['t2'], ['t1']).at, { ana: 't1:4', ben: null });
  const many = Array.from({ length: 12 }, (_, i) => g(`a${i}`, 't1', i));
  const tables = ch([['swapTableOccupants', { table_id_a: 't1', table_id_b: 't2' }]], [
    ...many.map((x, i): PendingSeatOp => ({ type: 'seat', guestId: x.guest_id, tableId: 't2', seat: i })),
    { type: 'seat', guestId: 'ben', tableId: 't1', seat: 0 },
  ]);
  const { at } = settleAndSend([tables], [...many, g('ben', 't2', 0)], ['t2'], ['t1']);
  assert.equal(at.ben, 't1:0');
  assert.ok(many.every((x) => at[x.guest_id] === null));
});

test('5 · an auto arrange stays one write, without the deleted table', () => {
  const plan = { base: 'b', clear: ['ana', 'cai'], newTables: [], positions: { t1: { x: 1, y: 1 }, t2: { x: 2, y: 2 } }, rows: [{ guest_id: 'ana', table: 't1', seat_number: 5 }, { guest_id: 'cai', table: 't2', seat_number: 0 }, { guest_id: 'ben', table: 't1', seat_number: 6 }], unseated: 0 };
  const change = ch([['acceptArrange', { plan_id: writePlanId(plan) }]], planOps(plan));
  // Ana's saved seat was AT the deleted table: it went with it, so there is none to take off.
  const { at, out } = settleAndSend([change], [g('ana', 't2', 1), g('cai', 't1', 0), g('ben')], ['t2'], ['t1']);
  assert.deepEqual(at, { ana: 't1:5', cai: null, ben: 't1:6' });
  assert.deepEqual(out[0]!.calls.map((c) => c.call), ['acceptArrange']);
  assert.deepEqual(Object.keys(readPlanId(Object.fromEntries(out[0]!.calls[0]!.fields).plan_id!)!.positions), ['t1']);
});

test('6 · "Fill the rest" sends what is drawn; a group seated at two tables keeps the one that is left', () => {
  const fill = ch([['lockAndFill', {}]], [{ type: 'unseat', guestId: 'ana' }, { type: 'seat', guestId: 'ana', tableId: 't2', seat: 0 }, { type: 'seat', guestId: 'ben', tableId: 't1', seat: 0 }]);
  assert.deepEqual(settleAndSend([fill], [g('ana', 't1', 0), g('ben')], ['t2'], ['t1']).at, { ana: null, ben: 't1:0' });
  const both = ch(
    [['assignGroup', { table_id: 't1', guest_ids: '["ana"]' }], ['assignGroup', { table_id: 't2', guest_ids: '["ben"]' }]],
    [{ type: 'seatGroup', ids: ['ana'], tableId: 't1' }, { type: 'seatGroup', ids: ['ben'], tableId: 't2' }],
  );
  assert.deepEqual(settleAndSend([both], [g('ana'), g('ben', 't1', 5)], ['t2'], ['t1']).at, { ana: 't1:0', ben: null });
});

test('7 · a guest who declines while their seat waits takes no seat; whoever came along still sits', () => {
  const party = ch([['assignGuest', { table_id: 't1', guest_id: 'ana', seat_number: '0', along: JSON.stringify([{ guest_id: 'ben', seat_number: 1 }]) }]], [{ type: 'seat', guestId: 'ana', tableId: 't1', seat: 0 }, { type: 'seat', guestId: 'ben', tableId: 't1', seat: 1 }]);
  assert.deepEqual(settleAndSend([party], [g('ana', null, null, 'declined'), g('ben')], [], ['t1']).at, { ana: null, ben: 't1:1' });
  // A swap with somebody who has since declined: the other one still gets the chair.
  const swap = ch([['swapSeats', { guest_a_id: 'ana', guest_b_id: 'ben' }]], [{ type: 'seat', guestId: 'ana', tableId: 't1', seat: 4 }, { type: 'seat', guestId: 'ben', tableId: 't2', seat: 0 }]);
  assert.deepEqual(settleAndSend([swap], [g('ana', null, null, 'declined'), g('ben', 't1', 4)], [], ['t1', 't2']).at, { ana: null, ben: 't2:0' });
  // An auto arrange that was moving them: their seat is already free, and they take none.
  const plan = { base: 'b', clear: ['ana'], newTables: [], positions: {}, rows: [{ guest_id: 'ana', table: 't2', seat_number: 0 }, { guest_id: 'ben', table: 't2', seat_number: 1 }], unseated: 0 };
  assert.deepEqual(settleAndSend([ch([['acceptArrange', { plan_id: writePlanId(plan) }]], planOps(plan))], [g('ana', null, null, 'declined'), g('ben')], [], ['t1', 't2']).at, { ana: null, ben: 't2:1' });
});

test('8 · a role holder whose stand-in is coming keeps the seat, so they can still be moved', () => {
  const saved = [g('ana', 't1', 0, 'declined')];
  assert.deepEqual([...guestsNotComing(saved)], []);
  assert.deepEqual(settleAndSend([seat('ana', 't2', 3)], saved, [], ['t1', 't2']).at, { ana: 't2:3' });
});

test('9 · a guest left off by the server is said', () => {
  assert.equal(notComingOf({ notComing: 2 }), 2);
  for (const x of [undefined, null, {}, { notComing: -1 }, { refused: 'locked' }]) assert.equal(notComingOf(x), 0);
  assert.equal(notComingWords(0), '');
  assert.match(notComingWords(1), /1 guest declined/);
  assert.deepEqual([...tablesNamed(chair('t7', 1))], ['t7']);
});

test('10 · the editor draws, counts, keeps and sends the settled list; the server never seats a declined guest', () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
  const ed = read('app/dashboard/[eventId]/seating/_components/seating-editor.tsx');
  assert.match(ed, /const \[waitingAll, setWaiting\] = useState<PendingSeatChange\[\]>\(\[\]\);/);
  assert.match(ed, /return settleSeatChanges\(waitingAll, guestsSaved, tablesSaved, gone, guestsNotComing\(guestsSaved\)\);/);
  assert.equal((ed.match(/\bwaitingAll\b/g) ?? []).length, 3, 'something reads the list before it is settled');
  // A table just made is not in the page's rows yet: only one that WAS there, or is held for deletion, is gone.
  assert.match(ed, /const gone = new Set\(\[\.\.\.heldTables, \.\.\.seenTables\.current\]\.filter\(\(id\) => !here\.has\(id\)\)\);/);
  const acts = read('app/dashboard/[eventId]/seating/actions.ts');
  const fn = (name: string) => acts.slice(acts.indexOf(`function ${name}(`), acts.indexOf('\n}\n', acts.indexOf(`function ${name}(`)));
  for (const name of ['assignGuest', 'assignGroup', 'acceptAutoArrange']) assert.match(fn(name), /await declinedWithNoSeat\(/, `${name} seats a guest who declined`);
  assert.doesNotMatch(fn('setTableSeat'), /throw new Error\('Table not found'\)/, 'a deleted table is a 500 again');
});
