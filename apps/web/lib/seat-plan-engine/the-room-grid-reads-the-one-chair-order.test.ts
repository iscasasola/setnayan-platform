/**
 * 🟫 THE ROOM GRID READS THE ONE CHAIR ORDER (owner, 15 Dec 2026: the spreadsheet-style seat maker — every seat a name
 * cell around its table). Seat n in a cell is seat n on the open table, the 3D room, "Find your seat" and the Excel
 * (`unitChairs`, chair-order.ts); a tap and a drop answer with the plan's own drop target; the open-seat picker offers
 * only guests with no seat yet.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chairNumbering, unitChairs, storedPoseM, type ChairTable } from './chair-order';
import { serpentineChainPoses, type PiecePose } from './sets';
import { M_PER_PX, type TableType } from './geometry';
import {
  GRID_UNSEAT,
  gridCellKey,
  gridDrop,
  gridFindGuests,
  gridFullWords,
  gridMovingWords,
  gridNewGuestName,
  gridPickerOptions,
  gridTap,
  parseGridCellKey,
  ringSizeFor,
  ringWalk,
  seatGridBlock,
  seatGridRoom,
} from './seat-grid';

type Row = ChairTable & { pose: PiecePose | null };
const poseOf = (m: Row) => m.pose;
const round = (id: string, cap: number, removed: number[] = []): Row => ({ table_id: id, table_type: `round_${cap === 8 ? 8 : cap === 10 ? 10 : 12}` as TableType, capacity: cap, removed_seats: removed, pose: null });
/** A 20-seat serpentine, both sides: 4 curved pieces of 5 laid in an S. */
function serpentine(prefix: string, caps = [5, 5, 5, 5]): Row[] {
  const poses = serpentineChainPoses({ x: 10, y: 10, rot: 0, scale: M_PER_PX }, caps.length, 's');
  return caps.map((capacity, k) => ({ table_id: `${prefix}${k}`, table_type: 'serpentine' as TableType, capacity, removed_seats: [], serpentine_sides: 'both', pose: poses[k]! }));
}

test('1 · every chair is one cell, and its number is the one chair order', () => {
  const cases: Array<[string, Row[]]> = [
    ['a round of 12', [round('r12', 12)]],
    ['a round of 10 with chair 3 taken away', [round('r10', 10, [3])]],
    ['a sweetheart of 2', [{ table_id: 'sw', table_type: 'sweetheart_2', capacity: 2, removed_seats: [], pose: null }]],
    ['a serpentine of 20', serpentine('s')],
    ['a serpentine stored out of order', [...serpentine('t')].reverse()],
  ];
  for (const [name, members] of cases) {
    const walk = unitChairs(members, poseOf);
    const numbering = chairNumbering([{ members }], poseOf);
    const block = seatGridBlock('k', members, poseOf);
    const seats = block.cells.flatMap((c) => (c.seat ? [c.seat] : []));
    assert.equal(seats.length, walk.length, `${name}: ${seats.length} cells for ${walk.length} chairs`);
    assert.deepEqual([...seats].map((s) => s.n).sort((a, b) => a - b), walk.map((_, i) => i + 1), `${name}: the numbers are not 1…n once each`);
    for (const s of seats) {
      assert.equal(s.n, (numbering.of(s.tableId, s.seat) ?? -9) + 1, `${name}: cell ${s.tableId}#${s.seat} says seat ${s.n}`);
      assert.deepEqual(walk[s.n - 1] && { t: walk[s.n - 1]!.table.table_id, s: walk[s.n - 1]!.seat }, { t: s.tableId, s: s.seat }, `${name}: seat ${s.n} is another chair in the walk`);
    }
    // No two cells of a block share a place, and none stands on the name block.
    const at = new Set(block.cells.map((c) => `${c.col},${c.row}`));
    assert.equal(at.size, block.cells.length, `${name}: two cells share a place`);
    for (const c of block.cells) {
      const onPlate = c.col >= block.plate.col && c.col < block.plate.col + block.plate.w && c.row >= block.plate.row && c.row < block.plate.row + block.plate.h;
      assert.equal(onPlate, false, `${name}: a seat stands on the table's block`);
      assert.ok(c.col >= 0 && c.col < block.w && c.row >= 0 && c.row < block.h, `${name}: a cell is outside its block`);
    }
  }
});

test('2 · the shapes: a ring around a round table, a column each side of a serpentine, a row under the sweetheart', () => {
  const r = seatGridBlock('r', [round('r', 12)], poseOf);
  assert.deepEqual([r.shape, r.w, r.h, r.plate], ['ring', 4, 4, { col: 1, row: 1, w: 2, h: 2 }]);
  // Clockwise from the top-left corner: seat 1 top-left, seat 4 top-right, seat 7 bottom-right, seat 12 the left side.
  const at = (n: number) => r.cells.find((c) => c.seat?.n === n)!;
  assert.deepEqual([at(1).col, at(1).row, at(4).col, at(4).row, at(7).col, at(7).row, at(12).col, at(12).row], [0, 0, 3, 0, 3, 3, 0, 1]);
  assert.deepEqual(ringSizeFor(10), { w: 4, h: 3 });
  assert.deepEqual(ringSizeFor(8), { w: 3, h: 3 });
  assert.equal(ringWalk(4, 4).length, 12);
  // 🪑 The ring is drawn from the chairs the table HAS (owner, 15 Dec 2026: a round takes 10–12): a 12 capped at 10
  // shows 10 cells, numbered 1–10, with no black cell; 11 chairs leave one spare place, blank.
  const capped = seatGridBlock('c', [round('c', 12, [4, 9])], poseOf);
  assert.deepEqual([capped.w, capped.h], [4, 3]);
  assert.deepEqual(capped.cells.map((c) => c.seat?.n ?? null), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const eleven = seatGridBlock('e', [round('e', 12, [11])], poseOf);
  assert.equal(eleven.cells.filter((c) => c.seat).length, 11);
  assert.equal(eleven.cells.filter((c) => c.seat === null).length, 1);
  // A full table says so; one more chair is offered only below the most its shape takes — never a 13th.
  assert.deepEqual(gridFullWords('Table 5', 10, 12), { text: 'Table 5 is full — 10 of 12 chairs. Add a chair to seat one more.', more: true });
  assert.deepEqual(gridFullWords('Table 5', 12, 12), { text: 'Table 5 is full. 12 chairs is the most this table takes.', more: false });
  const gone = seatGridBlock('g', [round('g', 10, [3])], poseOf);
  assert.equal(gone.cells.filter((c) => c.seat === null).length, 1);
  assert.equal(gone.cells.filter((c) => c.seat).length, 9);
  const s = seatGridBlock('s', serpentine('s'), poseOf);
  assert.equal(s.shape, 'bar');
  assert.equal(s.w, 3, 'a two-sided serpentine is name · bar · name');
  assert.deepEqual(s.plate, { col: 1, row: 0, w: 1, h: s.h });
  assert.ok(s.cells.every((c) => c.col === 0 || c.col === 2), 'a serpentine seat is off its two columns');
  assert.ok(s.cells.some((c) => c.col === 0 && c.seat) && s.cells.some((c) => c.col === 2 && c.seat), 'one of the two columns is empty');
  // An S of four pieces: each piece seats four on its outer arc and one inside, and the outer arc changes side at every
  // piece — so each column is one real side of the table, ten names with no gaps, read down the walk.
  const column = (b: typeof s, col: number) => b.cells.filter((c) => c.col === col).sort((x, y) => x.row - y.row).map((c) => c.seat?.n ?? null);
  assert.equal(s.h, 10);
  const [colL, colR] = [column(s, 0), column(s, 2)];
  assert.ok(!colL.includes(null) && !colR.includes(null), 'a column of an S-shaped serpentine has a gap');
  for (const col of [colL, colR]) assert.deepEqual(col, [...col].sort((x, y) => x! - y!), 'a column does not read down the walk');
  assert.deepEqual([colL, colR].find((col) => col[0] === 1), [1, 2, 3, 4, 10, 11, 12, 13, 14, 20], 'the first piece’s outer arc and the second piece’s inside chair are not one side');
  // Two pieces that bend the same way (a C): eight outside, two inside. Two even columns then, the walk down the left
  // and back up the right, so seat n stands by n − 1 and n + 1.
  const cPoses = serpentineChainPoses({ x: 10, y: 10, rot: 0, scale: M_PER_PX }, 2, 'curve');
  const cee = seatGridBlock('c', serpentine('c', [5, 5]).map((m, k) => ({ ...m, pose: cPoses[k]! })), poseOf);
  assert.equal(cee.h, 5);
  assert.deepEqual(column(cee, 0), [1, 2, 3, 4, 5]);
  assert.deepEqual(column(cee, 2), [10, 9, 8, 7, 6]);
  // A long table's two real sides stay its two columns, each read from the same end (who sits across is true).
  const long = seatGridBlock('l', [{ table_id: 'l', table_type: 'long_banquet_8' as TableType, capacity: 8, removed_seats: [], pose: null }], poseOf);
  assert.deepEqual([long.shape, long.w, long.h], ['bar', 3, 4]);
  assert.deepEqual(long.cells.filter((c) => c.col === 0).map((c) => c.seat?.n), [1, 2, 3, 4]);
  assert.deepEqual(long.cells.filter((c) => c.col === 2).map((c) => c.seat?.n), [5, 6, 7, 8]);
  const one = seatGridBlock('o', serpentine('o', [5]).map((m) => ({ ...m, serpentine_sides: 'one' })), poseOf);
  assert.deepEqual([one.w, one.h, one.cells.length], [2, 5, 5], 'a one-sided piece keeps one column of names');
  const sw = seatGridBlock('w', [{ table_id: 'sw', table_type: 'sweetheart_2', capacity: 2, removed_seats: [], pose: null }], poseOf);
  assert.deepEqual([sw.shape, sw.w, sw.h, sw.cells.map((c) => c.row)], ['row', 2, 2, [1, 1]]);
});

test('3 · the room: 21 tables stand where the plan has them, and no two blocks touch', () => {
  const items: Array<{ block: ReturnType<typeof seatGridBlock>; at: { x: number; y: number } | null }> = [];
  for (let i = 0; i < 18; i++) items.push({ block: seatGridBlock(`r${i}`, [round(`r${i}`, 12)], poseOf), at: { x: 22 + (i % 6) * 13, y: 30 + Math.floor(i / 6) * 25 } });
  items.push({ block: seatGridBlock('v1', serpentine('a'), poseOf), at: { x: 8, y: 50 } });
  items.push({ block: seatGridBlock('v2', serpentine('b'), poseOf), at: { x: 14, y: 52 } });
  items.push({ block: seatGridBlock('sw', [{ table_id: 'sw', table_type: 'sweetheart_2', capacity: 2, removed_seats: [], pose: null }], poseOf), at: { x: 50, y: 8 } });
  const room = seatGridRoom(items, { aspect: 1.6 });
  assert.equal(room.blocks.length, 21);
  for (let i = 0; i < room.blocks.length; i++) {
    const a = room.blocks[i]!;
    assert.ok(a.col >= 0 && a.row >= 0 && a.col + a.w <= room.cols && a.row + a.h <= room.rows, `${a.key} is outside the room`);
    for (let j = i + 1; j < room.blocks.length; j++) {
      const b = room.blocks[j]!;
      const apart = a.col + a.w < b.col || b.col + b.w < a.col || a.row + a.h < b.row || b.row + b.h < a.row;
      assert.ok(apart, `${a.key} and ${b.key} touch`);
    }
  }
  // The plan's arrangement is kept: a table to the right on the plan is to the right here, one below is below.
  const of = (k: string) => room.blocks.find((b) => b.key === k)!;
  assert.ok(of('r0').col < of('r1').col && of('r1').col < of('r5').col);
  assert.ok(of('r0').row < of('r6').row && of('r6').row < of('r12').row);
  // Side to side, each row closes toward its own side (owner, 17 Dec 2026: "keep gaps between table on GRID at minimum" ·
  // "as close as possible but not too much that they cannot visualize the alignment"): the left-wall serpentine stays left
  // of the rounds of the rows it stands in — a row it does not share closes up on its own.
  assert.ok(of('v1').col < of('r6').col, 'the serpentine on the left wall is not left of the rounds beside it');
  assert.ok(of('r5').col > of('r0').col && of('r11').col > of('r6').col, 'a row is not in its own left-to-right order');
  assert.ok(of('sw').row < of('r0').row, 'the sweetheart table at the front is not in front');
  // The same room, twice: the same sheet (nothing random).
  assert.deepEqual(seatGridRoom(items, { aspect: 1.6 }), room);
  // Tables with no spot yet: rows, in their own order, still apart.
  const flow = seatGridRoom(items.map((i) => ({ ...i, at: null })));
  assert.equal(flow.blocks[0]!.col, 0);
  assert.ok(flow.blocks[1]!.col > flow.blocks[0]!.col);
  assert.equal(storedPoseM({ x_pos: null, y_pos: null }, { w: 1, d: 1 }), null);
});

test('4 · a tap and a drop are the plan’s own drop: move, swap, unseat', () => {
  const open = { tableId: 't1', seat: 4, guestId: null };
  const taken = { tableId: 't2', seat: 0, guestId: 'ben' };
  // Nobody picked up: an open cell asks who sits there; a name is picked up.
  assert.deepEqual(gridTap(null, open), { kind: 'pick', cell: open });
  assert.deepEqual(gridTap(null, taken), { kind: 'lift', cell: taken, guestId: 'ben' });
  // MOVE: someone picked up, an open cell → the plan's drop on that chair, nobody in it.
  assert.deepEqual(gridTap('ana', open), { kind: 'drop', guestId: 'ana', target: { kind: 'seat', tableId: 't1', seat: 4, occupantId: null } });
  // SWAP: onto a taken cell → the same drop, naming who sits there (the plan trades the two).
  assert.deepEqual(gridTap('ana', taken), { kind: 'drop', guestId: 'ana', target: { kind: 'seat', tableId: 't2', seat: 0, occupantId: 'ben' } });
  // Their own cell again: put down, nothing changes.
  assert.deepEqual(gridTap('ben', taken), { kind: 'put-down' });
  // A DRAG let go: the same two answers, and nothing on the name's own cell.
  assert.deepEqual(gridDrop('ana', open), { guestId: 'ana', target: { kind: 'seat', tableId: 't1', seat: 4, occupantId: null } });
  assert.deepEqual(gridDrop('ana', taken), { guestId: 'ana', target: { kind: 'seat', tableId: 't2', seat: 0, occupantId: 'ben' } });
  assert.equal(gridDrop('ben', taken), null);
  // UNSEAT is the plan's "off the plan" drop.
  assert.deepEqual(GRID_UNSEAT, { kind: 'unseated' });
  // A cell's key goes to the page and comes back whole (a table id may hold a #).
  assert.deepEqual(parseGridCellKey(gridCellKey('a#b', 7)), { tableId: 'a#b', seat: 7 });
  assert.equal(parseGridCellKey('nope'), null);
  // The bar's words, as the owner wrote them.
  assert.equal(gridMovingWords('Chloeie Gonzales', { table: 'Table 11', n: 5 }), 'Moving Chloeie Gonzales (Table 11, seat 5). Tap an open seat, or a taken seat to swap.');
  assert.match(gridMovingWords('Ana Cruz', null), /^Seating Ana Cruz\./);
});

test('5 · the open-seat picker: guests with no seat yet, searched; a new name can be added', () => {
  const guests = [
    { guest_id: 'a', name: 'Zeny Agatón', seated_table_id: null, rsvp_status: 'attending' },
    { guest_id: 'b', name: 'Ana Cruz', seated_table_id: 't1', rsvp_status: 'attending' },
    { guest_id: 'c', name: 'Ben Uy', seated_table_id: null, rsvp_status: 'declined' },
    { guest_id: 'd', name: 'Carlo Ungoco', seated_table_id: null, rsvp_status: 'pending' },
  ];
  assert.deepEqual(gridPickerOptions(guests).map((g) => g.guest_id), ['d', 'a'], 'the seated or the declined are offered, or the names are out of order');
  assert.deepEqual(gridPickerOptions(guests, 'agaton zeny').map((g) => g.guest_id), ['a'], 'accents, case and word order are not ignored');
  assert.deepEqual(gridPickerOptions(guests, 'ana'), [], 'someone already seated is offered an open seat');
  assert.equal(gridNewGuestName('  Rosa   Ocampo '), 'Rosa Ocampo');
  assert.equal(gridNewGuestName(' r '), null);
  // Find, from the toolbar, reads everyone — seated or not.
  assert.deepEqual(gridFindGuests(guests, 'cruz').map((g) => g.guest_id), ['b']);
  assert.deepEqual(gridFindGuests(guests, ''), []);
});
