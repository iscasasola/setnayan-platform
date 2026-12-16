/**
 * lib/seat-plan-engine/chair-order.ts — 🪑 A TABLE'S CHAIRS, NUMBERED IN WALKING ORDER. THE ONE READER FOR "CHAIR n".
 *
 * Owner, 14 Dec 2026, on serpentine 1A ("1 of 20", four curved pieces snapped into one S): *"That is seat number 1 but
 * it is located at the center"*. A joined table's chairs were numbered piece after piece in the order the pieces were
 * STORED (`sort_order`), and each piece's chairs from its own left tip, whichever way it faced. So chair 1 sat wherever
 * the first-made piece happened to stand, often at a joint in the middle of the run, and every guest surface
 * (pass, print, find-seat) printed the raw per-piece `seat_number`, so every piece had its own "Seat 1".
 *
 * The number is DERIVED, never stored: `event_seat_assignments.seat_number` stays the chair's index on its own piece
 * (the index into `tableGeometry(...).seats`, what the 2D plan, the 3D room and the print draw at). This file turns
 * (piece, index) into the chair's number on the whole table:
 *   · one table: its chairs in their own order (`tableGeometry`'s convention), a removed chair counts for nothing;
 *   · a serpentine: its pieces end to end along the chain (`orderUnitMembers`, the end stored first leads), and each
 *     piece's chairs in the direction the walk enters it: from the end that meets the piece before. Outer arc first,
 *     then the inside chair (both sides), as on one piece;
 *   · a joined set: its tables along the run (`orderUnitMembers`), each table's sides as on one table, a table turned
 *     against the run read from its far end;
 *   · a member with no spot on the plan: the stored order, as before.
 * So chair 1 is at one end of the run and the numbers walk on from chair to chair.
 *
 * Every surface reads this, never a copy: the seat plan (the open table's "1 … 20", "Seat a guest in chair n", the list,
 * the move words), the guest card, the guest's seat pass and ticket, the print pack and the printed plan's roster.
 * Pure. 🔒 lib/seat-plan-engine/a-serpentine-is-numbered-end-to-end.test.ts
 */
import { rotatePoint } from '@/lib/seating';
import { M_PER_PX, parseSerpentineSides, removedSeatSet, serpentineChairSplit, shapeHintFor, type TableType } from './geometry';
import { orderUnitMembers, pieceEnds, unitKindOf, type PiecePose } from './sets';

/** As much of a table as its chair order reads. */
export type ChairTable = {
  table_id: string;
  table_type: TableType;
  capacity: number;
  removed_seats?: number[] | null;
  serpentine_sides?: string | null;
};

/** One chair of a table, in walking order: the piece it is on and its index there (`seat_number`). */
export type UnitChair<T extends ChairTable = ChairTable> = { table: T; seat: number };

const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a) }, (_, k) => a + k);

/** A piece's chairs by side, each side in the piece's own order (left to right in its own frame). */
export function sidesOf(m: ChairTable): number[][] {
  const cap = Math.max(0, Math.floor(Number(m.capacity) || 0));
  const shape = shapeHintFor(m.table_type);
  if (shape === 'serpentine') {
    const [outer, inner] = serpentineChairSplit(cap, parseSerpentineSides(m.serpentine_sides));
    const o = Math.min(outer, cap);
    const i = Math.min(o + inner, cap);
    return [range(0, o), range(o, i), range(i, cap)].filter((g) => g.length > 0);
  }
  if (shape === 'long_banquet' || shape === 'family_head') {
    const per = Math.ceil(cap / 2);
    return [range(0, per), range(per, cap)].filter((g) => g.length > 0);
  }
  return cap > 0 ? [range(0, cap)] : [];
}

/** A piece's chairs in walking order: `forward` = the walk runs along the piece's own left-to-right. */
export function pieceSeatWalk(m: ChairTable, forward: boolean): number[] {
  const sides = sidesOf(m);
  if (forward) return sides.flat();
  const shape = shapeHintFor(m.table_type);
  // A serpentine piece entered from its right tip: each side from the right (the outer arc stays first).
  if (shape === 'serpentine') return sides.map((g, k) => (k < 2 ? [...g].reverse() : g)).flat();
  // A long table turned against the run: its far side is the run's first side, both read from its far end.
  if (shape === 'long_banquet' || shape === 'family_head') return [...sides].reverse().map((g) => [...g].reverse()).flat();
  return sides.flat();
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** Which way the walk crosses each piece of a serpentine, its pieces given end to end (true = its own left to right). */
export function serpentineDirections(poses: ReadonlyArray<PiecePose>): boolean[] {
  return poses.map((p, k) => {
    const [plus, minus] = pieceEnds(p);
    const other = poses[k === 0 ? 1 : k - 1];
    if (!other) return true;
    const near = (e: { x: number; y: number }) => Math.min(...pieceEnds(other).map((q) => dist(q, e)));
    // The first piece leaves through the end that meets the second; every other piece is entered at the end that
    // meets the piece before it.
    return k === 0 ? near(plus) <= near(minus) : near(minus) <= near(plus);
  });
}

/** Which way the walk crosses each ordered piece (true = its own left to right). */
function directions<T extends ChairTable>(stored: ReadonlyArray<T>, ordered: ReadonlyArray<T>, poses: ReadonlyArray<PiecePose>): boolean[] {
  if (unitKindOf(ordered) === 'serpentine') return serpentineDirections(poses);
  // A joined set runs along its first stored table's long axis (`orderUnitMembers`).
  const lead = poses[ordered.indexOf(stored[0]!)] ?? poses[0]!;
  const run = rotatePoint({ x: 1, y: 0 }, lead.rot);
  return poses.map((p) => {
    const own = rotatePoint({ x: 1, y: 0 }, p.rot);
    return own.x * run.x + own.y * run.y > -1e-6;
  });
}

/**
 * 🪑 A table's chairs in walking order — one table or every piece of a joined one. A removed chair is no chair. `poseOf`
 * is where each piece stands now (any one unit for every piece: the plan's metres, `storedPoseM`).
 */
export function unitChairs<T extends ChairTable>(members: ReadonlyArray<T>, poseOf: (m: T) => PiecePose | null): UnitChair<T>[] {
  const out: UnitChair<T>[] = [];
  const push = (m: T, seats: number[]) => {
    const removed = removedSeatSet(m.removed_seats, Math.max(0, Math.floor(Number(m.capacity) || 0)));
    for (const seat of seats) if (!removed.has(seat)) out.push({ table: m, seat });
  };
  if (members.length < 2) {
    for (const m of members) push(m, pieceSeatWalk(m, true));
    return out;
  }
  const ordered = orderUnitMembers(members, poseOf);
  const poses = ordered.map((m) => poseOf(m));
  if (poses.some((p) => p === null)) {
    for (const m of members) push(m, pieceSeatWalk(m, true));
    return out;
  }
  const fwd = directions(members, ordered, poses as PiecePose[]);
  ordered.forEach((m, k) => push(m, pieceSeatWalk(m, fwd[k]!)));
  return out;
}

/** Every chair's number on the plan, counted from 0 like `seat_number` (so `seatWords` / `seatNumberWords` read it). */
export type ChairNumbering = {
  /** The chair's place on its whole table, from 0; null for a chair the table doesn't offer (removed, past its seats). */
  of: (tableId: string, seat: number | null | undefined) => number | null;
};

/** Number every unit's chairs (`groupTablesIntoUnits`' units: one table, or a joined set / serpentine). */
export function chairNumbering<T extends ChairTable>(
  units: ReadonlyArray<{ members: ReadonlyArray<T> }>,
  poseOf: (m: T) => PiecePose | null,
): ChairNumbering {
  const at = new Map<string, number>();
  for (const u of units) unitChairs(u.members, poseOf).forEach((c, i) => at.set(`${c.table.table_id}#${c.seat}`, i));
  return {
    of: (tableId, seat) => (typeof seat === 'number' ? at.get(`${tableId}#${seat}`) ?? null : null),
  };
}

/** A stored table's spot in metres (its percent of the room), as the plan saved it; null when it has none. */
export function storedPoseM(
  row: { x_pos: number | string | null; y_pos: number | string | null; rotation_deg?: number | null },
  room: { w: number; d: number },
): PiecePose | null {
  if (row.x_pos == null || row.y_pos == null) return null;
  const x = Number(row.x_pos);
  const y = Number(row.y_pos);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const rot = Number(row.rotation_deg ?? 0);
  return { x: (x / 100) * room.w, y: (y / 100) * room.d, rot: Number.isFinite(rot) ? rot : 0, scale: M_PER_PX };
}

/**
 * 🪑 THE SERVER'S "NEXT FREE CHAIR" WALKS THE SAME WAY. When a unit's seats change (`planUnitResize` — a serpentine
 * grows for more guests, a set is shared again), the people who move and the people newly seated take the free chairs
 * from chair 1 on, in this walking order, so the chair the server picks is the chair the plan calls the next number.
 * `stored` is the unit as stored, `newPoses` the spots of the pieces a growing serpentine adds (in the order they're
 * added, off its free end). Returns each slot's chairs in walking order, or undefined where a piece has no spot (the
 * pieces' own order then, as before).
 */
export function unitResizeWalk<T extends ChairTable>(
  stored: ReadonlyArray<T>,
  poseOf: (m: T) => PiecePose | null,
  newPoses: ReadonlyArray<PiecePose | null> = [],
): ((tableId: string, chairs: number, capacity: number, sides: string) => number[]) | undefined {
  if (stored.length === 0) return undefined;
  const ordered = orderUnitMembers(stored, poseOf);
  const poses = [...ordered.map((m) => poseOf(m)), ...newPoses];
  if (poses.some((p) => p === null)) return undefined;
  const ids = [...ordered.map((m) => m.table_id), ...newPoses.map((_, j) => `new-${j}`)];
  const kind = unitKindOf(ordered);
  const fwd = kind === 'serpentine' ? serpentineDirections(poses as PiecePose[]) : directions(stored, ordered, poses as PiecePose[]);
  const forward = new Map(ids.map((id, k) => [id, fwd[k] ?? true]));
  const typeOf = new Map(ordered.map((m) => [m.table_id, m.table_type]));
  return (tableId, chairs, capacity, sides) =>
    pieceSeatWalk(
      { table_id: tableId, table_type: typeOf.get(tableId) ?? 'serpentine', capacity, serpentine_sides: sides },
      forward.get(tableId) ?? true,
    ).filter((i) => i < chairs);
}

/**
 * 🪑 A chair's number on its whole table, from 0 — for the chair editor, which also names a chair that is taken away. A
 * chair the table offers says its number in the walk (`unitChairs`); a removed chair says the number it takes when it is
 * brought back. null for a chair past the piece's seats, or a piece not in `members`.
 */
export function chairNumberOf<T extends ChairTable>(
  members: ReadonlyArray<T>,
  poseOf: (m: T) => PiecePose | null,
  tableId: string,
  seat: number,
): number | null {
  const m = members.find((x) => x.table_id === tableId);
  if (!m || !Number.isInteger(seat) || seat < 0 || seat >= Math.max(0, Math.floor(Number(m.capacity) || 0))) return null;
  const back = (m.removed_seats ?? []).filter((s) => s !== seat);
  // The piece with this chair back: a copy, whose spot is read off the piece itself.
  const copy: T = { ...m, removed_seats: back };
  const withIt: T[] = members.map((x) => (x === m ? copy : x));
  const i = unitChairs(withIt, (x) => poseOf(x === copy ? m : x)).findIndex((c) => c.table.table_id === tableId && c.seat === seat);
  return i >= 0 ? i : null;
}

/**
 * 🪑 The free chair nearest a chair ALONG the table's walk (`unitChairs`): the next number on, then the one before, then two
 * on, … — so a +1 kept for a guest sits beside them along a serpentine, on the next piece when theirs ends. null when the
 * chair is not on the walk or every other chair is taken.
 */
export function nearestFreeAlong<C extends { tableId: string; seat: number }>(chairs: ReadonlyArray<C>, from: { tableId: string; seat: number }, isFree: (c: C) => boolean): C | null {
  const at = chairs.findIndex((c) => c.tableId === from.tableId && c.seat === from.seat);
  if (at < 0) return null;
  for (let d = 1; d < chairs.length; d++) {
    for (const k of [at + d, at - d]) {
      const c = chairs[k];
      if (c && isFree(c)) return c;
    }
  }
  return null;
}

/**
 * 🪑 Where a party sits at a table: the first run of `count` free chairs next to each other along the walk (`unitChairs`),
 * so a guest and their +1s sit together along a serpentine; with no such run, the first `count` free chairs in walking
 * order. Fewer when the table has fewer free chairs.
 */
export function partyChairs<C>(chairs: ReadonlyArray<C>, count: number, isFree: (c: C) => boolean): C[] {
  const free = chairs.map((c) => isFree(c));
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return [];
  for (let i = 0; i + n <= chairs.length; i++) {
    if (free.slice(i, i + n).every(Boolean)) return chairs.slice(i, i + n);
  }
  return chairs.filter((_, i) => free[i]).slice(0, n);
}

/** As much of a 3D room's table (`Lab3DTable`) as its chair order reads: its spot in percent of the room, its link group. */
export type RoomTable3d = {
  id: string;
  type: string;
  capacity: number;
  removedSeats: number[];
  xPct: number;
  yPct: number;
  rotationDeg: number;
  linkGroupId: string | null;
  serpentineSides?: 'one' | 'both';
};

/**
 * 🪑 THE 3D ROOM READS THE SAME WALK. Each joined table's chairs in walking order (`unitChairs`), by the id of every piece
 * it holds, from the room's own rows (percent of the room → metres, as `storedPoseM`). A table on its own is left out: its
 * chairs keep their own order. Pieces join by their link group, in the order the room holds them (the plan's own order).
 */
export function roomUnitWalks(tables: ReadonlyArray<RoomTable3d>, room: { w: number; d: number }): Map<string, Array<{ tableId: string; seat: number }>> {
  const groups = new Map<string, RoomTable3d[]>();
  for (const t of tables) if (t.linkGroupId) groups.set(t.linkGroupId, [...(groups.get(t.linkGroupId) ?? []), t]);
  const out = new Map<string, Array<{ tableId: string; seat: number }>>();
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const rows = members.map((t) => ({
      t,
      table_id: t.id,
      table_type: t.type as TableType,
      capacity: t.capacity,
      removed_seats: t.removedSeats,
      serpentine_sides: t.serpentineSides ?? null,
    }));
    const walk = unitChairs(rows, (r) => storedPoseM({ x_pos: r.t.xPct, y_pos: r.t.yPct, rotation_deg: r.t.rotationDeg }, room)).map((c) => ({
      tableId: c.table.table_id,
      seat: c.seat,
    }));
    for (const t of members) out.set(t.id, walk);
  }
  return out;
}
