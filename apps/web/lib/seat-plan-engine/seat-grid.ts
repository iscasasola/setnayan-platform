/**
 * lib/seat-plan-engine/seat-grid.ts — 🟫 THE ROOM AS A GRID OF NAME CELLS.
 *
 * Owner, 15 Dec 2026, on their own spreadsheet seat plan: *"this seatplan maker that i just sent you feels a lot easier.
 * we just need to keep that interface with the graphics that we made to make them function properly"*. In that sheet the
 * room is a grid: each table is a coloured block with its name, each seat a name cell in a ring around the block, a
 * serpentine a long bar with a column of names down each side — the whole room read at once, every name in place.
 *
 * This file is that picture's MODEL, and nothing else: which cells a table has, which chair each cell is, and where each
 * table's block stands in the room. It stores nothing and adds no rule of its own:
 *   · a cell's chair and its number are the ONE chair order (`unitChairs`, chair-order.ts) — seat n here is seat n on
 *     the open table, the 3D room, the guest's "Find your seat" and the Excel;
 *   · a cell with no seat (the sheet's black cells) is DERIVED: a chair the table had taken away (`removed_seats`), or a
 *     corner of the ring the table's seats do not reach. Nothing new is stored for it;
 *   · a tap or a drop answers with the plan's own drop target (`SeatDropTarget`, lib/seat-list-drop.ts), so a move, a
 *     swap and a take-off are the editor's one `dropSeat` — its lock, its +1 rule, its refusals and its waiting list.
 * Pure. 🔒 lib/seat-plan-engine/the-room-grid-reads-the-one-chair-order.test.ts
 */
import { rotatePoint, serpentineFrame } from '@/lib/seating';
import type { SeatDropTarget } from '@/lib/seat-list-drop';
import { normalizeSearchText } from '@/lib/guest-search';
import { parsePersonName } from '@/lib/person-name-parse';
import { formatCount } from '@/lib/format-number';
import { pieceSeatWalk, serpentineDirections, sidesOf, unitChairs, type ChairTable } from './chair-order';
import { removedSeatSet, shapeHintFor } from './geometry';
import { orderUnitMembers, pieceEnds, type PiecePose } from './sets';

/** One cell of a table's block: where it stands in the block, and the chair it is (null = no seat here). */
export type GridCell = {
  col: number;
  row: number;
  /** The chair: its piece, its index there (`seat_number`) and its number on the whole table, from 1. */
  seat: { tableId: string; seat: number; n: number } | null;
};

/** A table drawn as cells: `ring` (names around the block), `bar` (a column of names down each side), `row` (names under it). */
export type GridBlock = {
  key: string;
  shape: 'ring' | 'bar' | 'row';
  w: number;
  h: number;
  /** The coloured block that wears the table's name, in the block's own cells. */
  plate: { col: number; row: number; w: number; h: number };
  cells: GridCell[];
};

/** The key a cell is known by on the page (`data-` attributes, the drag's drop). */
export const gridCellKey = (tableId: string, seat: number) => `${tableId}#${seat}`;
export function parseGridCellKey(key: string): { tableId: string; seat: number } | null {
  const at = key.lastIndexOf('#');
  if (at <= 0) return null;
  const seat = Number(key.slice(at + 1));
  return Number.isInteger(seat) && seat >= 0 ? { tableId: key.slice(0, at), seat } : null;
}

/** The ring of cells (w wide, h tall, both ≥ 3) that holds `n` seats with the fewest cells left over — the squarest one on a tie (12 → 4 × 4, 10 → 4 × 3, 8 → 3 × 3). */
export function ringSizeFor(n: number): { w: number; h: number } {
  let best: { w: number; h: number; over: number } | null = null;
  for (let h = 3; h <= 12; h++) {
    for (let w = h; w <= 14; w++) {
      const over = 2 * (w + h) - 4 - n;
      if (over < 0) continue;
      if (!best || over < best.over || (over === best.over && w - h < best.w - best.h)) best = { w, h, over };
      break;
    }
  }
  return best ? { w: best.w, h: best.h } : { w: 14, h: 12 };
}

/** A ring's cells clockwise from its top-left corner: along the top, down the right, back along the bottom, up the left. */
export function ringWalk(w: number, h: number): Array<{ col: number; row: number }> {
  const out: Array<{ col: number; row: number }> = [];
  for (let c = 0; c < w; c++) out.push({ col: c, row: 0 });
  for (let r = 1; r < h - 1; r++) out.push({ col: w - 1, row: r });
  for (let c = w - 1; c >= 0; c--) out.push({ col: c, row: h - 1 });
  for (let r = h - 2; r >= 1; r--) out.push({ col: 0, row: r });
  return out;
}

const cross = (a: { x: number; y: number }, b: { x: number; y: number }) => a.x * b.y - a.y * b.x;

/**
 * Which column a two-sided piece's FIRST side (a serpentine's outer arc, a long table's first side) stands in, walking
 * the table from chair 1: true = the left column. A serpentine reads its curve (the outer arc is away from the arc's
 * centre), so an S-shaped run alternates as the real table does; a long table turned against its run is its far side.
 */
function firstSideLeft(m: ChairTable, fwd: boolean, pose: PiecePose | null): boolean {
  if (shapeHintFor(m.table_type) !== 'serpentine') return fwd;
  if (!pose) return true;
  const [plus, minus] = pieceEnds(pose);
  const entry = fwd ? minus : plus;
  const exit = fwd ? plus : minus;
  const f = serpentineFrame();
  const c = rotatePoint({ x: f.centre.x * pose.scale, y: f.centre.y * pose.scale }, pose.rot);
  const centre = { x: pose.x + c.x, y: pose.y + c.y };
  const mid = { x: (entry.x + exit.x) / 2, y: (entry.y + exit.y) / 2 };
  // y runs down the plan: the outer arc is on the walker's left when this is negative.
  return cross({ x: exit.x - entry.x, y: exit.y - entry.y }, { x: mid.x - centre.x, y: mid.y - centre.y }) <= 0;
}

/**
 * 🟫 ONE TABLE AS CELLS. `members` is the unit (one table, or every piece of a joined one), `poseOf` where each piece
 * stands (as `unitChairs` reads it). Every chair the table offers is one cell, numbered by the ONE chair order.
 */
export function seatGridBlock<T extends ChairTable>(key: string, members: ReadonlyArray<T>, poseOf: (m: T) => PiecePose | null): GridBlock {
  const walk = unitChairs(members, poseOf);
  const numberOf = new Map(walk.map((c, i) => [gridCellKey(c.table.table_id, c.seat), i + 1]));
  const seatOf = (tableId: string, seat: number) => {
    const n = numberOf.get(gridCellKey(tableId, seat));
    return n ? { tableId, seat, n } : null;
  };
  const shapes = members.map((m) => shapeHintFor(m.table_type));
  const twoSided = shapes.length > 0 && shapes.every((s) => s === 'serpentine' || s === 'long_banquet' || s === 'family_head');

  if (twoSided) {
    // The pieces in walking order, each with the way the walk crosses it.
    const ordered = members.length < 2 ? [...members] : orderUnitMembers(members, poseOf);
    const poses = ordered.map((m) => poseOf(m));
    const posed = poses.every((p) => p !== null);
    const serp = shapes.every((s) => s === 'serpentine');
    const serpFwd = serp && posed && ordered.length > 1 ? serpentineDirections(poses as PiecePose[]) : null;
    const left: GridCell['seat'][] = [];
    const right: GridCell['seat'][] = [];
    ordered.forEach((m, k) => {
      const sides = sidesOf(m);
      const own = walk.filter((c) => c.table.table_id === m.table_id).map((c) => c.seat);
      // Forward = the walk starts on the piece's own first side (`pieceSeatWalk`).
      const fwd = serpFwd ? serpFwd[k]! : own.length === 0 || (sides[0]?.includes(own[0]!) ?? true);
      const firstLeft = firstSideLeft(m, fwd, posed ? poses[k]! : null);
      const a: GridCell['seat'][] = [];
      const b: GridCell['seat'][] = [];
      for (const s of own) {
        const side = sides.findIndex((g) => g.includes(s));
        ((side <= 0) === firstLeft ? a : b).push(seatOf(m.table_id, s));
      }
      // Each column is read top to bottom along the walk, with no gaps between pieces.
      left.push(...a);
      right.push(...b);
    });
    while (left.length < right.length) left.push(null);
    while (right.length < left.length) right.push(null);
    /* A table whose two sides are far from even (curved pieces that all bend one way seat four on the outer arc and one
       inside) would be a long column of names beside a column of gaps. It is drawn as the sheet draws it instead — two
       even columns, the walk going down the left and back up the right, so chair n stands next to n − 1 and n + 1. */
    const nl = left.filter(Boolean).length;
    const nr = right.filter(Boolean).length;
    if (nl > 0 && nr > 0 && Math.abs(nl - nr) > Math.max(1, ordered.length)) {
      const seats = walk.map((c) => seatOf(c.table.table_id, c.seat));
      const half = Math.ceil(seats.length / 2);
      const cells: GridCell[] = [];
      for (let r = 0; r < half; r++) {
        cells.push({ col: 0, row: r, seat: seats[r] ?? null });
        cells.push({ col: 2, row: r, seat: seats[seats.length - 1 - r] && seats.length - 1 - r >= half ? seats[seats.length - 1 - r]! : null });
      }
      return { key, shape: 'bar', w: 3, h: half, plate: { col: 1, row: 0, w: 1, h: half }, cells };
    }
    const rows = Math.max(1, left.length);
    const both = right.some((s) => s !== null) && left.some((s) => s !== null);
    const only = both ? null : right.some((s) => s !== null) ? right : left;
    const cells: GridCell[] = [];
    if (only) {
      only.forEach((seat, r) => cells.push({ col: 0, row: r, seat }));
      return { key, shape: 'bar', w: 2, h: rows, plate: { col: 1, row: 0, w: 1, h: rows }, cells };
    }
    left.forEach((seat, r) => cells.push({ col: 0, row: r, seat }));
    right.forEach((seat, r) => cells.push({ col: 2, row: r, seat }));
    return { key, shape: 'bar', w: 3, h: rows, plate: { col: 1, row: 0, w: 1, h: rows }, cells };
  }

  // One table (or a joined set of round / square ones): every chair it was made with, in walking order — a chair taken
  // away keeps its cell, with no seat in it.
  const all: GridCell['seat'][] = [];
  if (members.length === 1) {
    const m = members[0]!;
    const cap = Math.max(0, Math.floor(Number(m.capacity) || 0));
    const removed = removedSeatSet(m.removed_seats, cap);
    // 🪑 The ring is drawn from the chairs the table HAS (owner, 15 Dec 2026: a round takes 10–12; a 12 capped at 10
    //    shows 10 cells) — a chair taken away leaves no cell, and no number is skipped (the chair order numbers them).
    for (const s of pieceSeatWalk(m, true)) if (!removed.has(s)) all.push(seatOf(m.table_id, s));
  } else {
    for (const c of walk) all.push(seatOf(c.table.table_id, c.seat));
  }
  if (all.length <= 3 || shapes.every((s) => s === 'sweetheart')) {
    const w = Math.max(2, all.length);
    const cells: GridCell[] = Array.from({ length: w }, (_, c) => ({ col: c, row: 1, seat: all[c] ?? null }));
    return { key, shape: 'row', w, h: 2, plate: { col: 0, row: 0, w, h: 1 }, cells };
  }
  const { w, h } = ringSizeFor(all.length);
  const cells: GridCell[] = ringWalk(w, h).map((at, i) => ({ ...at, seat: all[i] ?? null }));
  return { key, shape: 'ring', w, h, plate: { col: 1, row: 1, w: w - 2, h: h - 2 }, cells };
}

/** A block placed in the room: its top-left cell. */
export type PlacedBlock = GridBlock & { col: number; row: number };
export type SeatGridRoom = { cols: number; rows: number; blocks: PlacedBlock[] };

type Box = { col: number; row: number; w: number; h: number };
const GAP = 1;
const clash = (a: Box, b: Box) => a.col < b.col + b.w + GAP && b.col < a.col + a.w + GAP && a.row < b.row + b.h + GAP && b.row < a.row + a.h + GAP;

/**
 * 🟫 THE ROOM: every table's block where the table stands on the plan (`at`: its centre in percent of the room; null = no
 * spot yet). The plan's own arrangement is kept — the room is scaled up until the blocks stand clear of each other, a
 * leftover overlap is nudged apart, and the empty runs are closed: front to back exactly as the room, and side to side
 * each row closes toward its own side (left half left, right half right), the leftover space in the middle aisle. Tables with no spot are laid out in rows, in their own order.
 */
export function seatGridRoom(
  items: ReadonlyArray<{ block: GridBlock; at: { x: number; y: number } | null }>,
  opts: { aspect?: number; flowCols?: number } = {},
): SeatGridRoom {
  if (items.length === 0) return { cols: 0, rows: 0, blocks: [] };
  const aspect = opts.aspect && Number.isFinite(opts.aspect) && opts.aspect > 0 ? opts.aspect : 1.6;
  let boxes: Box[];
  if (items.some((i) => i.at === null)) {
    // No spots: rows of blocks, wrapped.
    const max = opts.flowCols ?? 28;
    boxes = [];
    let col = 0;
    let row = 0;
    let tall = 0;
    for (const { block } of items) {
      if (col > 0 && col + block.w > max) {
        col = 0;
        row += tall + GAP;
        tall = 0;
      }
      boxes.push({ col, row, w: block.w, h: block.h });
      col += block.w + GAP;
      tall = Math.max(tall, block.h);
    }
  } else {
    const area = items.reduce((n, i) => n + (i.block.w + GAP) * (i.block.h + GAP), 0);
    const base = Math.sqrt(area * aspect);
    const place = (k: number): Box[] =>
      items.map(({ block, at }) => ({
        col: Math.round((at!.x / 100) * base * k - block.w / 2),
        row: Math.round(((at!.y / 100) * base * k) / aspect - block.h / 2),
        w: block.w,
        h: block.h,
      }));
    const clashes = (bs: Box[]) => {
      let n = 0;
      for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) if (clash(bs[i]!, bs[j]!)) n++;
      return n;
    };
    boxes = place(1);
    for (let k = 1; k <= 2.6 && clashes(boxes) > 0; k += 0.1) boxes = place(k);
    // What still overlaps is nudged apart, the later table giving way along the shorter push.
    for (let pass = 0; pass < 80 && clashes(boxes) > 0; pass++) {
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i]!;
          const b = boxes[j]!;
          if (!clash(a, b)) continue;
          const dx = a.col + a.w / 2 <= b.col + b.w / 2 ? a.col + a.w + GAP - b.col : -(b.col + b.w + GAP - a.col);
          const dy = a.row + a.h / 2 <= b.row + b.h / 2 ? a.row + a.h + GAP - b.row : -(b.row + b.h + GAP - a.row);
          if (Math.abs(dx) <= Math.abs(dy)) b.col += dx;
          else b.row += dy;
        }
      }
    }
    // Never an overlap, whatever the plan held: a table still in another's way steps right until it is clear.
    for (let i = 1; i < boxes.length; i++) {
      for (let guard = 0; guard < 400 && boxes.slice(0, i).some((o) => clash(o, boxes[i]!)); guard++) boxes[i]!.col += 1;
    }
  }
  // Close the empty runs: every block moves up (then sideways) as far as it can while it stays one cell clear of the
  // blocks that must stay before it. Never an overlap: two blocks that must stay apart along an axis already were (they
  // did not clash), and each pass keeps the later one after the earlier.
  const pack = (
    only: ReadonlyArray<number>,
    start: (b: Box) => number,
    size: (b: Box) => number,
    set: (b: Box, v: number) => void,
    band: (a: Box, b: Box) => boolean,
  ) => {
    const was = boxes.map((b) => start(b));
    const order = [...only].sort((i, j) => was[i]! - was[j]! || i - j);
    const done: number[] = [];
    for (const i of order) {
      let at = 0;
      for (const j of done) {
        if (was[j]! + size(boxes[j]!) <= was[i]! && band(boxes[i]!, boxes[j]!)) at = Math.max(at, start(boxes[j]!) + size(boxes[j]!) + GAP);
      }
      set(boxes[i]!, at);
      done.push(i);
    }
  };
  const all = boxes.map((_, i) => i);
  // Front to back exactly as the room: a table clears every table that stood wholly in front of it.
  pack(all, (b) => b.row, (b) => b.h, (b, v) => (b.row = v), () => true);
  if (items.some((i) => i.at === null)) {
    pack(all, (b) => b.col, (b) => b.w, (b, v) => (b.col = v), () => true);
  } else {
    // Side to side, each row of tables closes up TOWARD ITS OWN SIDE of the room: a table on the left half slides left, a
    // table on the right half slides right, so the empty run is left in the middle aisle — the left side stays the left
    // side and the right side the right (owner, 17 Dec 2026: "as close as possible but not too much that they cannot
    // visualize the alignment of the tables"). A table only waits on the tables of its own row (rows that meet).
    const rowsMeet = (a: Box, b: Box) => a.row < b.row + b.h + GAP && b.row < a.row + a.h + GAP;
    const left = all.filter((i) => items[i]!.at!.x < 50);
    const right = all.filter((i) => items[i]!.at!.x >= 50);
    const wide = Math.max(...boxes.map((b) => b.col + b.w));
    const fromRight = boxes.map((b) => wide - b.col - b.w); // a right-side table's distance from the room's right edge
    pack(left, (b) => b.col, (b) => b.w, (b, v) => (b.col = v), rowsMeet);
    pack(right, (b) => fromRight[boxes.indexOf(b)]!, (b) => b.w, (b, v) => (fromRight[boxes.indexOf(b)] = v), rowsMeet);
    // The room is as wide as its widest row: the left side, one clear cell, then the right side.
    let cols = Math.max(0, ...left.map((i) => boxes[i]!.col + boxes[i]!.w), ...right.map((i) => fromRight[i]! + boxes[i]!.w));
    for (const l of left) {
      for (const r of right) if (rowsMeet(boxes[l]!, boxes[r]!)) cols = Math.max(cols, boxes[l]!.col + boxes[l]!.w + GAP + fromRight[r]! + boxes[r]!.w);
    }
    for (const r of right) boxes[r]!.col = cols - boxes[r]!.w - fromRight[r]!;
  }
  return {
    cols: Math.max(...boxes.map((b) => b.col + b.w)),
    rows: Math.max(...boxes.map((b) => b.row + b.h)),
    blocks: items.map(({ block }, i) => ({ ...block, col: boxes[i]!.col, row: boxes[i]!.row })),
  };
}

/* ═══ What a tap and a drop DO — the plan's own answers, said once here so the page and its tests read the same thing ═══ */

/** A cell as the page knows it when it is pressed: its chair and who sits there. */
export type GridCellNow = { tableId: string; seat: number; guestId: string | null };

/** The plan's drop for "this guest onto this cell": a move to an open seat, or a swap with whoever sits there. */
export function gridDropTarget(cell: GridCellNow): SeatDropTarget {
  return { kind: 'seat', tableId: cell.tableId, seat: cell.seat, occupantId: cell.guestId };
}
/** …and for "take this guest off their seat". */
export const GRID_UNSEAT: SeatDropTarget = { kind: 'unseated' };

export type GridTap =
  /** An open seat, nobody picked up: ask who sits here (the picker of guests with no seat yet). */
  | { kind: 'pick'; cell: GridCellNow }
  /** A name, nobody picked up: they are picked up — the bar names them (Open Card · Unseat · Cancel), the next cell is theirs. */
  | { kind: 'lift'; cell: GridCellNow; guestId: string }
  /** Someone is picked up and this is their own cell: put them down, nothing changes. */
  | { kind: 'put-down' }
  /** Someone is picked up: they go here (`target` is the plan's drop — a move, or a swap). */
  | { kind: 'drop'; guestId: string; target: SeatDropTarget };

/** What a tap on a cell does. `moving` is the guest picked up by a tap on their name (or from the Not seated list). */
export function gridTap(moving: string | null, cell: GridCellNow): GridTap {
  if (moving) return cell.guestId === moving ? { kind: 'put-down' } : { kind: 'drop', guestId: moving, target: gridDropTarget(cell) };
  return cell.guestId ? { kind: 'lift', cell, guestId: cell.guestId } : { kind: 'pick', cell };
}

/** What letting a dragged name go on a cell does: nothing on its own cell, else the plan's drop. */
export function gridDrop(guestId: string, cell: GridCellNow): { guestId: string; target: SeatDropTarget } | null {
  return cell.guestId === guestId ? null : { guestId, target: gridDropTarget(cell) };
}

export type GridPickGuest = { guest_id: string; name: string; seated_table_id: string | null; rsvp_status: string };

/**
 * Who an open seat's picker offers: guests with no seat yet who have not declined, by name, narrowed by what was typed
 * (every typed word anywhere in the name, accents and case ignored — the guest list's own folding).
 */
export function gridPickerOptions<G extends GridPickGuest>(guests: ReadonlyArray<G>, query = ''): G[] {
  const words = normalizeSearchText(query).split(' ').filter(Boolean);
  return guests
    .filter((g) => !g.seated_table_id && g.rsvp_status !== 'declined')
    .filter((g) => {
      if (words.length === 0) return true;
      const name = normalizeSearchText(g.name);
      return words.every((w) => name.includes(w));
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** A name as the guest list tells two people apart: first and last name, a courtesy title or suffix aside (the
 *  importer's own rule, `lib/guest-import-file.ts`). "Atty. Ana Cruz" and "ana cruz" are one person. */
function gridNameKey(name: string): string {
  const p = parsePersonName(name);
  const firstLast = [p.firstName, p.lastName].filter(Boolean).join(' ');
  return normalizeSearchText(firstLast || name);
}

/**
 * 👥 WHO ON THE LIST ALREADY HAS THE TYPED NAME — seated, not seated or not coming (full seating QA, 16 Dec 2026). The
 * picker lists only guests with no seat, so a seated guest's name typed into an open seat read "No name matches" with
 * "Add … as a new guest" under it, and a tap made a second copy of that person. Null when nobody has it.
 */
export function gridGuestNamed<G extends { name: string }>(guests: ReadonlyArray<G>, query: string): G | null {
  const typed = query.replace(/\s+/g, ' ').trim();
  if (typed.length < 2) return null;
  const key = gridNameKey(typed);
  return guests.find((g) => gridNameKey(g.name) === key) ?? null;
}

/** What the picker says instead of offering a second copy. `table` = where they sit now, null = no seat. */
export function gridOnListWords(g: { name: string; rsvp_status: string }, table: string | null): string {
  if (table) return `${g.name} is already on your list, at ${table}. Tap their name on the grid to move them here.`;
  if (g.rsvp_status === 'declined') return `${g.name} is already on your list, as not coming.`;
  return `${g.name} is already on your list. Tap their name above to seat them here.`;
}

/**
 * A typed name that is nobody on the list yet can be added: trimmed, and long enough to be a name. Null when someone
 * on `guests` already has it (`gridGuestNamed`) — a person is never added twice from an open seat.
 */
export function gridNewGuestName(query: string, guests: ReadonlyArray<{ name: string }> = []): string | null {
  const name = query.replace(/\s+/g, ' ').trim();
  if (name.length < 2) return null;
  return gridGuestNamed(guests, name) ? null : name;
}

/** Find a guest from the toolbar: every typed word in the name. */
export function gridFindGuests<G extends { name: string }>(guests: ReadonlyArray<G>, query: string, limit = 8): G[] {
  const words = normalizeSearchText(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  return guests.filter((g) => words.every((w) => normalizeSearchText(g.name).includes(w))).slice(0, limit);
}

/** ↩ The grid's Undo: the waiting list as it stood before each change made here, newest last. */
export function gridUndoPush<T>(stack: ReadonlyArray<ReadonlyArray<T>>, before: ReadonlyArray<T>, limit = 30): ReadonlyArray<T>[] {
  return [...stack, before].slice(-limit);
}

/** The bar's line for the guest picked up (owner's own words, 15 Dec 2026). `at` = their table and seat, null = no seat yet. */
/** 🪑 What a FULL table says when it is tapped (owner, 15 Dec 2026: a round takes 10–12 chairs — no 13th). One more
 *  chair is offered only while the table has fewer than the most its shape takes. */
export function gridFullWords(label: string, seats: number, max: number): { text: string; more: boolean } {
  const more = seats < max;
  return more
    ? { text: `${label} is full — ${formatCount(seats)} of ${formatCount(max)} chairs. Add a chair to seat one more.`, more }
    : { text: `${label} is full. ${formatCount(max)} chairs is the most this table takes.`, more };
}

export function gridMovingWords(name: string, at: { table: string; n: number } | null): string {
  return at ? `Moving ${name} (${at.table}, seat ${at.n}). Tap an open seat, or a taken seat to swap.` : `Seating ${name}. Tap an open seat, or a taken seat to swap.`;
}

/* ═══ 🔍 THE GRID'S ZOOM (follow-up to #9122, 15 Dec 2026): a cell's size, Fit, and a two-finger pinch ═══ */
/** A cell's size at zoom 1, in px. */
export const GRID_CELL_W = 92;
export const GRID_CELL_H = 52;
export const GRID_ZOOM_MIN = 0.3;
export const GRID_ZOOM_MAX = 1.5;
/** Under this a cell is too small for a whole name: it is cut to "Maria S.". At it and over, the name is whole. */
export const GRID_ZOOM_READABLE = 0.7;
/** The grid's own room at this width or more is a computer's (a phone and a small tablet are narrower). */
export const GRID_WIDE_PX = 900;
const clampGridZoom = (z: number) => Math.max(GRID_ZOOM_MIN, Math.min(GRID_ZOOM_MAX, z));

/**
 * Fit. `view` = the room's box on the screen, less its margin; `room` = the grid's size in cells.
 *   · the whole room fits with whole names → the whole room;
 *   · a computer (`GRID_WIDE_PX`), and it does not → names stay whole: the room's width if that fits (it scrolls down),
 *     else the smallest size a whole name fits (it scrolls both ways). Never past 1 for a room that still scrolls;
 *   · a phone → the whole room, small, as a map to pinch into.
 */
export function gridFitZoom(view: { w: number; h: number }, room: { cols: number; rows: number }): number {
  if (room.cols <= 0 || room.rows <= 0 || view.w <= 0 || view.h <= 0) return 1;
  const across = view.w / (room.cols * GRID_CELL_W);
  const whole = Math.min(across, view.h / (room.rows * GRID_CELL_H));
  if (whole >= GRID_ZOOM_READABLE || view.w < GRID_WIDE_PX) return clampGridZoom(whole);
  return Math.max(GRID_ZOOM_READABLE, Math.min(1, across));
}

/**
 * 🤏 Two fingers. `from` = the zoom, the fingers' distance and the point of the room under their middle (in the
 * scroller's own scrolled px) when the second finger landed; `now` = their distance and middle (in the scroller's box)
 * now; `pad` = the room's margin, which does not grow — one number for every side, or the left and top apart (the
 * top also holds the plan's picker band, `PICKER_CLEAR`). The answer keeps that point of the room under the fingers.
 */
export function gridPinch(
  from: { zoom: number; dist: number; x: number; y: number },
  now: { dist: number; x: number; y: number },
  pad: number | { x: number; y: number } = 0,
): { zoom: number; left: number; top: number } {
  const zoom = from.dist > 0 && now.dist > 0 ? +clampGridZoom((from.zoom * now.dist) / from.dist).toFixed(3) : from.zoom;
  const k = zoom / from.zoom;
  const px = typeof pad === 'number' ? pad : pad.x;
  const py = typeof pad === 'number' ? pad : pad.y;
  return { zoom, left: Math.max(0, px + (from.x - px) * k - now.x), top: Math.max(0, py + (from.y - py) * k - now.y) };
}
