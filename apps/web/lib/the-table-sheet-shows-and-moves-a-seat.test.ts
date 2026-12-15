/**
 * the-table-sheet-shows-and-moves-a-seat.test.ts — 🪑 THE OPEN TABLE'S ROWS (owner, 15 Dec 2026, on the table sheet
 * "VIP 1 · 1 of 20 seated": *"we can select a seat and it will show which seat is that. we should also be able to drag
 * names to move to a seat or swap a seat."*).
 *
 *   1 · A ROW'S TAP PICKS ITS CHAIR: the row's number, face and name are one button (`aria-pressed`, a name that says
 *       the seat), the picked row is lit, and the Guests' map marks THAT chair with its number — the chair's own spot in
 *       the ONE chair order (`chairs[n - 1]`, from `unitChairsOf`), never a spot of its own. The plan behind draws a ring
 *       on the same chair (`chairAt(lookTableUnit, lookSeat)`).
 *   2 · A NAME DRAGS ONTO A ROW: a seated name is the grip (`data-seat-open-grip`), each row a drop (`data-seat-open-drop`
 *       = its number); a finger holds first (`SEAT_HOLD_MS`) and a move before that is the sheet's scroll (the drag
 *       stops); the row under it says what letting go does ("Move here" / "Swap"). The drop is the plan's ONE drop
 *       (`planSeatAct({ kind: 'drop' })` → `dropSeat`), so a locked seat is refused, +1s come along, it waits for Done.
 *   3 · ⇄ THEN A ROW: ⇄ keeps the sheet open (the picked guest's row says Moving), a row's tap is the plan's own chair tap
 *       (`planSeatAct({ kind: 'chair' })` → `tapFace` / `tapBlank`), "Another table" hands them to the table picker.
 *       "Swap A with B?" asked over the sheet stacks its Back (`over`), so answering it leaves the table open.
 *
 * SABOTAGE (each seen RED on origin/main, which has none of this, then GREEN here): the map mark read from a spot of its
 * own → 1 · `data-seat-open-grip` dropped → 2 · the drop calling `tradeSeats` itself → 2 · `setLookTableKey(null)` back
 * in Move → 3 · `over={…}` dropped from the ask → 3.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from './strip-comments';
import { openMapSeatAt, OpenTableMapPicture, SeatOpenTable, type OpenChair, type OpenTableMap } from '../app/dashboard/[eventId]/seating/_components/seat-open-table';

// The components are compiled with the classic JSX runtime here (as the repo's other render guards).
(globalThis as unknown as { React: unknown }).React = React;

const SEATING = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'dashboard', '[eventId]', 'seating', '_components');
const ED = stripComments(readFileSync(join(SEATING, 'seating-editor.tsx'), 'utf8'));
const OPEN = stripComments(readFileSync(join(SEATING, 'seat-open-table.tsx'), 'utf8'));
const SHEET = stripComments(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'app', '_components', 'sheet.tsx'), 'utf8'));
const between = (src: string, from: string, to: string) => {
  const a = src.indexOf(from);
  assert.ok(a >= 0, `${from} is gone`);
  const b = src.indexOf(to, a + from.length);
  assert.ok(b > a, `${to} is gone (after ${from})`);
  return src.slice(a, b);
};

/* A round table at the room's middle, 4 chairs N/E/S/W, and a long piece on the left. */
const MAP: OpenTableMap = {
  aspect: 1.6,
  tables: [
    { id: 'r', x: 50, y: 50, round: true },
    { id: 'l', x: 15, y: 50, round: false },
  ],
  lit: ['r'],
  stage: null,
  dance: null,
  door: null,
  chairs: [
    { tableId: 'r', x: 50, y: 46 },
    { tableId: 'r', x: 53, y: 50 },
    { tableId: 'r', x: 50, y: 54 },
    { tableId: 'r', x: 47, y: 50 },
  ],
};
const g = (id: string, name: string) => ({ id, name, initials: name.slice(0, 2).toUpperCase(), photo: null, color: '#456', plusOne: false, diet: false });
const CHAIRS: OpenChair[] = [
  { n: 1, guest: g('a', 'Ana Cruz') },
  { n: 2, guest: null },
  { n: 3, guest: g('b', 'Ben Uy') },
  { n: 4, guest: null },
];
const sheet = (o: Partial<React.ComponentProps<typeof SeatOpenTable>> = {}) =>
  renderToStaticMarkup(
    React.createElement(SeatOpenTable, {
      label: 'VIP 1',
      chairs: CHAIRS,
      map: MAP,
      roomStill: null,
      onSee3d: () => {},
      hub: null,
      showHub: false,
      onMove: () => {},
      onUnseat: () => {},
      onRow: () => {},
      onDrop: () => {},
      ...o,
    }),
  );

test('1 · the map marks the picked chair where it stands, on its own side of its table', () => {
  const at = (n: number) => openMapSeatAt(MAP, n)!;
  const [n, e, s, w] = [at(1), at(2), at(3), at(4)];
  assert.ok(n.y < s.y && w.x < e.x, 'chair n is not marked on its own side');
  assert.ok(n.dy < 0 && s.dy > 0 && e.dx > 0 && w.dx < 0, 'the number does not stand off outward');
  assert.equal(openMapSeatAt(MAP, 5), null, 'a chair the table has not got is marked');
  assert.equal(openMapSeatAt(MAP, null), null);
  assert.equal(openMapSeatAt({ ...MAP, chairs: undefined }, 1), null, 'a map without its chairs marks one anyway');
  const pic = renderToStaticMarkup(React.createElement(OpenTableMapPicture, { map: MAP, label: 'VIP 1', seat: 3 }));
  assert.match(pic, /data-seat-open-map-seat="3"[^>]*>3</, 'the map does not print the seat number');
  assert.match(pic, /seat 3 marked/, 'the picture does not say which seat it marks');
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(OpenTableMapPicture, { map: MAP, label: 'VIP 1' })), /data-seat-open-map-seat/);
  // The row: one button for number, face and name, pressed when picked; the row lit.
  const html = sheet({ selected: 3 });
  assert.match(html, /<button[^>]*aria-pressed="true"[^>]*aria-label="Seat 3, Ben Uy\. Show it on the map"[^>]*data-seat-open-pick="3"/);
  assert.match(html, /aria-label="Seat 2, empty\. Show it on the map"/, 'an empty chair cannot be picked');
  assert.equal((html.match(/data-seat-open-selected=""/g) ?? []).length, 1);
  assert.match(html, /data-seat-open-map-seat="3"/, 'the sheet’s map does not mark the picked chair');
  // The editor: the map's chairs ARE the ONE chair order; the plan rings the same chair.
  const map = between(ED, 'const openTableMap = ', 'const seeTableIn3d = ');
  assert.match(map, /chairs: unitChairsOf\(u\)\.map\(/, 'the map’s chairs are not the one chair order');
  assert.match(ED, /const lookSeatAt = lookTableSheet && lookTableUnit && lookSeat \? chairAt\(lookTableUnit, lookSeat\) : null;/);
  assert.match(ED, /lookSeatAt && lookSeatAt\.table\.table_id === t\.table_id && geo\.seats\[lookSeatAt\.seat\]/, 'the plan does not ring the picked chair');
  assert.match(ED, /useEffect\(\(\) => setLookSeat\(null\), \[lookTableKey\]\);/, 'another table keeps the old pick');
});

test('2 · a seated name drags onto a row: move or swap, through the plan’s one drop', () => {
  const html = sheet();
  assert.match(html, /data-seat-open-grip="a"/, 'a seated name is not a grip');
  assert.doesNotMatch(html, /data-seat-open-grip="(?!a"|b")/, 'an empty chair is a grip');
  for (const n of [1, 2, 3, 4]) assert.match(html, new RegExp(`data-seat-open-drop="${n}"`), `row ${n} takes no drop`);
  assert.doesNotMatch(sheet({ onDrop: null }), /data-seat-open-grip|data-seat-open-drop/, 'no drag asked, yet rows drag');
  // A finger holds first; moving before the hold is the scroll; the list blocks the scroll only while lifted.
  const hook = between(OPEN, 'function useSheetRowDrag(', 'const GRIP_STYLE');
  assert.match(hook, /setTimeout\(\(\) => lift\(e\.clientX, e\.clientY\), SEAT_HOLD_MS\)/);
  assert.match(hook, /if \(moved > TAP_SLOP_TOUCH\) stop\(\);/, 'a finger moving before the hold does not scroll');
  assert.match(hook, /if \(drag\.current\) e\.preventDefault\(\);/);
  assert.match(hook, /dragEdgeStep\(/, 'the drag does not scroll the sheet near its edge');
  assert.match(hook, /liftGhost\(ghost\)/, 'the drag does not wear the one lift');
  // What letting go does, on the row under it.
  assert.match(OPEN, /const here = c\.guest \? 'Swap' : 'Move here';/);
  // The editor's drop is the plan's one drop, through Edit first.
  assert.match(ED, /onDrop: \(id, n\) => sheetDrop\(lookTableUnit, id, n\)/);
  const drop = between(ED, 'const sheetDrop = ', 'const lookTableSheet =');
  assert.match(drop, /planSeatAct\(\{ kind: 'drop', guestId, target: \{ kind: 'seat', tableId: at\.table\.table_id, seat: at\.seat, occupantId: occupant \} \}\)/);
  assert.doesNotMatch(drop, /tradeSeats|seatGuestHere/, 'the drag moves people its own way');
  assert.match(between(ED, 'const runPlanSeatAct = ', 'function offWords('), /if \(a\.kind === 'drop'\) return dropSeat\(a\.guestId, a\.target\);/);
});

test('3 · ⇄ keeps the sheet open: a row is where they go; the swap question leaves the table open', () => {
  const html = sheet({ movingId: 'a' });
  assert.match(html, />Moving</, 'the picked guest’s row does not say Moving');
  assert.match(html, /aria-label="Move Ana Cruz to seat 2"[^>]*data-seat-open-here="2"[^>]*>Move Ana here</);
  assert.match(html, /aria-label="Swap Ana Cruz with Ben Uy, seat 3"/);
  const run = between(ED, 'const runPlanSeatAct = ', 'function offWords(');
  const move = run.slice(run.indexOf("if (a.kind === 'drop')"));
  assert.doesNotMatch(move, /setLookTableKey\(null\)/, 'Move closes the open table again');
  assert.match(move, /if \(pickedId === a\.guestId\) return setPickedId\(null\);/, '⇄ again does not put them down');
  const row = between(ED, 'const sheetRow = ', 'const sheetDrop = ');
  assert.match(row, /planSeatAct\(\{ kind: 'chair', tableId: at\.table\.table_id, seat: at\.seat, guestId: occupant \}\)/);
  assert.match(ED, /openTablePicker\(movingHere\.guest_id\);/, 'Another table does not hand them to the picker');
  assert.match(ED, /labelledById="seat-move-ask-title" rise over=\{lookTableSheet !== null\}>/, 'answering the swap question closes the table');
  assert.match(SHEET, /useBackCloses\(open && backCloses, onClose, \{ over \}\)/);
});
