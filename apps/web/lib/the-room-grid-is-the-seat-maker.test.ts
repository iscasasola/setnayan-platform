/**
 * 🟫 THE ROOM GRID IS THE SEAT MAKER (owner, 15 Dec 2026, on their own spreadsheet seat plan: *"this seatplan maker …
 * feels a lot easier. we just need to keep that interface with the graphics that we made to make them function
 * properly"* · *"i also love the toolbars that show and popups on how this was done"* · the bar: *"this one"* ·
 * *"Open Card, Unseat, Cancel"*).
 *
 * The page (`seat-room-grid.tsx`) and its wiring in the one editor: every seat a name cell around its table's block,
 * numbered by the ONE chair order; a tap or a drag is the plan's own drop (never a write of its own); the toolbar, the
 * bar and the three how-to notes. The model's own guard is lib/seat-plan-engine/the-room-grid-reads-the-one-chair-order.test.ts.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from './strip-comments';
import { ROOM_GRID_COACH, ROOM_GRID_COACH_KEY, SeatRoomGrid, type RoomGridGuest, type RoomGridTable } from '../app/dashboard/[eventId]/seating/_components/seat-room-grid';
import { chairNumbering, type ChairTable } from './seat-plan-engine/chair-order';
import { seatGridBlock, seatGridRoom } from './seat-plan-engine/seat-grid';
import type { TableType } from './seat-plan-engine/geometry';

(globalThis as { React?: unknown }).React = React;
const SEATING = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'dashboard', '[eventId]', 'seating', '_components');
const read = (f: string) => stripComments(readFileSync(join(SEATING, f), 'utf8'));
const GRID = read('seat-room-grid.tsx');
const ED = read('seating-editor.tsx');
const OPEN = read('seat-open-table.tsx');
const between = (src: string, from: string, to: string) => {
  const a = src.indexOf(from);
  assert.ok(a >= 0, `missing: ${from}`);
  const b = src.indexOf(to, a + from.length);
  assert.ok(b > a, `missing after it: ${to}`);
  return src.slice(a, b);
};

const tables: ChairTable[] = [
  { table_id: 't1', table_type: 'round_12' as TableType, capacity: 12, removed_seats: [5] },
  { table_id: 'sw', table_type: 'sweetheart_2' as TableType, capacity: 2, removed_seats: [] },
];
const guests: RoomGridGuest[] = [
  { guest_id: 'ana', name: 'Ana Cruz', seated_table_id: 't1', rsvp_status: 'attending' },
  { guest_id: 'ben', name: 'Ben Uy', seated_table_id: 't1', rsvp_status: 'attending' },
  { guest_id: 'cy', name: 'Cy Lim', seated_table_id: null, rsvp_status: 'attending' },
  { guest_id: 'di', name: 'Di Go', seated_table_id: null, rsvp_status: 'declined' },
];
const seats: Record<string, string> = { 't1#0': 'ana', 't1#3': 'ben' };
const room = seatGridRoom(tables.map((t, i) => ({ block: seatGridBlock(t.table_id, [t], () => null), at: { x: 30 + i * 40, y: 50 } })));
const meta = new Map<string, RoomGridTable>([
  ['t1', { key: 't1', label: 'Table 1', tone: 'bride', seated: 2, seats: 11 }],
  ['sw', { key: 'sw', label: 'Sweetheart', tone: 'sweetheart', seated: 0, seats: 2 }],
]);
const html = (over: Partial<React.ComponentProps<typeof SeatRoomGrid>> = {}) =>
  renderToStaticMarkup(
    React.createElement(SeatRoomGrid, {
      room,
      tables: meta,
      guests,
      occupantOf: (tableId: string, seat: number) => guests.find((g) => g.guest_id === seats[`${tableId}#${seat}`]) ?? null,
      canUndo: false,
      onUndo: () => {},
      onDrop: () => {},
      onClose: () => {},
      coach: false,
      ...over,
    }),
  );

test('1 · every seat is a name cell around its table’s block, numbered by the one chair order', () => {
  const out = html();
  const numbering = chairNumbering(tables.map((t) => ({ members: [t] })), () => null);
  // One cell a chair the table offers (a round of 12 with one chair taken away: 11, and its place left blank; the sweetheart: 2).
  const cells = [...out.matchAll(/data-room-grid-cell="([^"#]+)#(\d+)" data-room-grid-seat="(\d+)"/g)];
  assert.equal(cells.length, 13);
  for (const [, tableId, seat, n] of cells) assert.equal(Number(n), (numbering.of(tableId!, Number(seat)) ?? -9) + 1, `cell ${tableId}#${seat} says seat ${n}`);
  assert.equal([...out.matchAll(/data-room-grid-spare=""/g)].length, 1, 'the spare place of an 11-chair ring is not left blank');
  assert.doesNotMatch(out, /No seat|data-room-grid-blocked/, 'a black no-seat cell is drawn');
  // The block wears the table's name and its side's colour.
  assert.match(out, /data-room-grid-plate="bride"[^>]*>.*?Table 1/);
  assert.match(out, /data-room-grid-plate="sweetheart"[^>]*>.*?Sweetheart/);
  // A name cell says who, where and what a tap does; an open cell asks for a guest; a name is what a drag holds.
  assert.match(out, /aria-label="Ana Cruz, Table 1 seat 1\. Tap to move, swap or unseat"/);
  assert.match(out, /aria-label="Table 1 seat 2, open\. Seat a guest"/);
  assert.match(out, /data-room-grid-guest="ana"[^>]*data-seat-open-drop="t1#0"[^>]*data-seat-open-chair="ana"[^>]*data-seat-open-grip="ana"/);
  assert.doesNotMatch(out, /data-seat-open-chair="empty"[^>]*data-seat-open-grip/, 'an open cell is a grip');
  assert.match(out, /data-seat-open-drop="t1#1"[^>]*data-seat-open-chair="empty"/, 'an open cell takes no drop');
});

test('2 · the toolbar: back to 2D, Undo, Find, zoom and fit, Not seated, and Tips', () => {
  const out = html();
  for (const mark of ['data-room-grid-close', 'data-room-grid-undo', 'data-room-grid-find', 'data-room-grid-zoom="out"', 'data-room-grid-zoom="fit"', 'data-room-grid-zoom="in"', 'data-room-grid-help']) assert.match(out, new RegExp(mark), `the toolbar has no ${mark}`);
  assert.match(out, /role="toolbar"/);
  // 🔀 One picker in all three (owner, 17 Dec 2026: "the 2d loses the option to choose on mobile"): in view the plan's own
  // 2D · 3D · Grid pill floats over the Grid, so its toolbar drops the lone "‹ 2D" — the rest of the tools stay.
  const picked = html({ lookPicker: true });
  assert.doesNotMatch(picked, /data-room-grid-close/, 'the Grid shows a lone 2D beside the plan’s own picker');
  assert.match(picked, /data-room-grid-undo/);
  // Not seated counts who is coming with no seat (never the declined, never the seated).
  assert.match(out, /data-room-grid-unseated="1"/);
  // Undo is off until there is something to put back, on once there is.
  assert.match(out, /disabled=""[^>]*aria-label="Undo the last seat change"|aria-label="Undo the last seat change"[^>]*disabled=""/);
  assert.doesNotMatch(html({ canUndo: true }), /aria-label="Undo the last seat change"[^>]*disabled=""/);
  // Every tool is a 44 px press.
  assert.match(GRID, /const toolFace = 'grid h-11 shrink-0 [^']*';\s*const tool = `\$\{toolFace\} w-11`;/);
});

test('3 · the bar: who is picked up, Open Card · Unseat · Cancel; after a change, what it did with Undo', () => {
  // A tap on a name picks them up — the bar is drawn from who is moving, in the owner's words.
  assert.match(GRID, /setMoving\(t\.guestId\);/);
  assert.match(GRID, /\{gridMovingWords\(movingGuest\.name, movingAt\)\}/);
  const bar = between(GRID, '{movingGuest || note || full ? (', 'data-room-grid-coach=');
  const order = ['Open Card', 'Unseat', 'Cancel'].map((w) => bar.indexOf(w));
  assert.ok(order.every((i) => i >= 0) && order[0]! < order[1]! && order[1]! < order[2]!, 'the bar’s buttons are not Open Card · Unseat · Cancel');
  assert.match(bar, /onOpenCard\(movingGuest\.guest_id\)/);
  assert.match(bar, /onDrop\(id, GRID_UNSEAT\)/);
  assert.match(bar, /onClick=\{\(\) => setMoving\(null\)\}[^>]*data-room-grid-bar-cancel/);
  assert.match(GRID, /const barBtn = 'inline-flex min-h-11 /, 'a bar button is under 44 px');
  assert.match(bar, /flex-wrap/, 'the bar does not wrap on a phone');
  assert.match(bar, /env\(safe-area-inset-bottom\)/, 'the bar does not clear the safe area');
  // After a change: the line, with Undo.
  const done = html({ note: 'Ana → Table 1 · seat 2', canUndo: true });
  assert.match(done, /data-room-grid-bar="done"/);
  assert.match(done, /Ana → Table 1 · seat 2/);
  assert.match(done, /data-room-grid-bar-undo=""[^>]*>Undo</);
  assert.doesNotMatch(html(), /data-room-grid-bar=/, 'a bar with nothing to say');
  // A tap is the model's answer, and the page writes nothing itself: every change is handed to the editor.
  assert.match(GRID, /const t = gridTap\(moving, cell\);/);
  assert.match(GRID, /return onDrop\(t\.guestId, t\.target\);/);
  assert.doesNotMatch(GRID, /from '\.\.\/actions'|seating-writes|assignGuest|unassignGuest|swapSeats/, 'the grid writes seats itself');
});

test('4 · a drag is the open table’s own drag; the open-seat picker; the how-to notes', () => {
  // The same hook the table sheet's names use (hold on touch, the one lift, edge scroll) — told by the cell's key.
  assert.match(GRID, /import \{ GRIP_STYLE, useNameDrag \} from '\.\/seat-open-table';/);
  assert.match(GRID, /const d = gridDrop\(guestId, cellNow\(at\.tableId, at\.seat\)\);/);
  assert.match(OPEN, /export function useNameDrag\(/);
  assert.match(between(OPEN, 'export function useNameDrag(', 'const GRIP_STYLE'), /useSheetRowDrag\(null, \{ \.\.\.opts, onDropKey \}\)/);
  // The picker: guests with no seat yet, searched; a typed new name can be added and seated there.
  assert.match(GRID, /const pickOptions = useMemo\(\(\) => gridPickerOptions\(guests, pickQuery\), \[guests, pickQuery\]\);/);
  assert.match(GRID, /data-room-grid-picker-search=""/);
  assert.match(GRID, /onAddGuest\?\.\(newName, cell\);/);
  // Three notes, once per device, each closable; "?" shows them again.
  assert.equal(ROOM_GRID_COACH.length, 3);
  assert.match(ROOM_GRID_COACH.map((c) => c.title).join(' | '), /empty cell.*\| .*name.*\| .*Drag/i);
  assert.match(GRID, /localStorage\.getItem\(ROOM_GRID_COACH_KEY\) !== 'done'/);
  assert.match(GRID, /localStorage\.setItem\(ROOM_GRID_COACH_KEY, 'done'\)/);
  assert.equal(ROOM_GRID_COACH_KEY, 'setnayan.seat-grid.coach.v1');
  assert.match(between(GRID, 'aria-label="Tips: how this works"', '</button>') + between(GRID, 'onNoteDone?.();\n              setCoachAt(0);', 'data-room-grid-help'), /How this works/);
});

test('5 · the editor: the plan opens on the Grid (a blank floor or a linked place does not), Grid sits with 2D and 3D, and every change is the plan’s own drop, with Undo', () => {
  // 🔀 The look picker stays drawn while the Grid is open (it was `gridShown ? null : planCorners`), the Grid is told so,
  // and the not-seated door steps aside there (the Grid's toolbar holds its own count).
  assert.doesNotMatch(ED, /gridShown \? null : planCorners/, 'the Grid hides the 2D · 3D · Grid picker again');
  assert.match(ED, /lookPicker=\{planLook && inGuests && stepsOn/);
  assert.match(ED, /lens\?\.showUnseated && !gridShown/);
  assert.match(ED, /\{ key: 'grid', label: 'Grid' \},/);
  const glue = between(ED, 'const [gridOn, setGridOn] = useState(() => tables.length > 0 && !details?.seat && !details?.open3d);', 'const comingUnseated = ');
  // Move and swap are the one drop; off a seat is the plan's own take-off. Both take Edit first (`planSeatAct`).
  assert.match(glue, /planSeatAct\(target\.kind === 'unseated' \? \{ kind: 'off', guestId \} : \{ kind: 'drop', guestId, target \}\)/);
  assert.doesNotMatch(glue, /tradeSeats\(|seatGuestHere\(|unseat\(/, 'the grid moves people its own way');
  // Its numbers and its cells are the one chair order, where each piece stands now.
  assert.match(glue, /block: seatGridBlock\(u\.key, u\.members, metrePoseOf\),/);
  // Undo: the waiting list as it stood before the change — nothing is written before Done.
  assert.match(glue, /gridBefore\.current = waitingRef\.current;/);
  assert.match(glue, /setWaiting\(back\);/);
  // Open Card is the shipped guest card.
  assert.match(glue, /setFaceCard\(\{ id: g\.guest_id, name: g\.name, seated: g\.seated_table_id !== null \}\);/);
  // A new guest is the Guests list's own add; a lost signal is said, never thrown.
  assert.match(glue, /await quickAddGuest\(eventId, \{[^}]*\}\)\.catch\(notThrough\);/);
  assert.match(glue, /sayRefused\(res\?\.error \?\? SEAT_PLAN_NOT_SAVED\)/);
  // The move's line is said in the grid's bar, once (not also in the thumb row's toast).
  assert.match(ED, /: moveNote && gridShown\s*\? null/);
  // 🪑 A full table offers one more chair through the plan's own counter (its limit is the shape's most: a round, 12).
  assert.match(ED, /if \(a\.kind === 'more'\) \{\s*const t = tables\.find\(\(x\) => x\.table_id === a\.tableId\);\s*if \(t\) incSeat\(t\);/);
  assert.match(glue, /max: u\.members\.length === 1 \? maxSeatsOfType\(u\.lead\.table_type\) : u\.capacity,\s*more: u\.members\.length === 1 && counterFor\(u\.lead\)\.more !== null,/);
  assert.match(glue, /planSeatAct\(\{ kind: 'more', tableId: u\.lead\.table_id \}\)/);
  assert.match(GRID, /full\.words\.more && full\.table\.more && onAddChair \?/);
});

test('an account that may only look reads who sits where, and is offered no change', () => {
  const plain = html();
  assert.match(plain, /Seat a guest/);
  assert.match(plain, /data-room-grid-help=""/);
  const look = html({ viewOnly: true });
  assert.match(look, /aria-label="Ana Cruz, Table 1 seat 1"/);
  assert.match(look, /aria-label="Open, Table 1 seat \d+"/);
  assert.doesNotMatch(look, /Seat a guest|Tap to move|data-room-grid-help|cursor-grab/);
  assert.match(GRID, /if \(!d \|\| viewOnly\) return;/, 'a drag still drops for somebody who may only look');
  assert.match(GRID, /movingGuest\.seated_table_id && !viewOnly/, 'Unseat is offered to somebody who may only look');
  assert.match(GRID, /coachAt !== null && !viewOnly/, 'a how-to note for seating opens for somebody who may only look');
  assert.match(ED, /viewOnly=\{deniedHere\}/);
  assert.match(ED, /lock\.why === 'denied';/);
});
