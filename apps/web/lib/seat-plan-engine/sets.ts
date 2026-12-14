/**
 * lib/seat-plan-engine/sets.ts — 🪑 A JOINED SET IS ONE TABLE, AND A SERPENTINE IS ONE TABLE THAT GROWS.
 *
 * The approved drawing `prototypes/seat_plan_simple_2026-12-02` (owner 2 Dec: "i approve the seatplan design") and
 * DECISION_LOG 2026-12-02 "THE SEAT PLAN IS ONE ROOM IN THREE STEPS", rulings (4)–(6):
 *   (4) "we set limit for a table (set of tables) to be up to 20" · "make sure seat distribution is equal to all tables";
 *   (5) a serpentine is one table of curved pieces (the shipped 104° wedge, 5 a piece) that grows a piece as seats are
 *       added, as a Curve or an S-curve;
 *   (6) tables never overlap and always keep the walkway.
 *
 * Storage is unchanged: one `event_tables` row per table or wedge, a set held together by `link_group_id`. This file
 * holds the rules both the server action and the editor read, so the two can never disagree:
 *   · the 20-seat cap, and the plain words for every refusal;
 *   · the even split (the extra seats go to the first tables, so two tables never differ by more than one);
 *   · who sits where after a set's seats change (nobody is dropped silently; a locked seat never moves);
 *   · a serpentine's pieces: how many, in which order, where the next one goes, and whether it fits.
 *
 * Pure: no React, no Supabase. 🔒 lib/seat-plan-engine/sets.test.ts
 */
import {
  SERPENTINE_SWEEP_DEG,
  checkPlacement,
  obbOf,
  rectChainSnap,
  rotatePoint,
  serpentineFrame,
  type OracleZone,
  type WorldPose,
} from '@/lib/seating';
import { CHAIR_PX, M_PER_PX, effectiveCapacity, parseSerpentineSides, serpentineSeatsPerPiece, shapeHintFor, tableGeometry, type SerpentineSides, type TableType } from './geometry';

/** A table, or a set of joined tables, seats up to 20 (owner, 2 Dec 2026). A serpentine counts as one table. */
export const SET_SEAT_CAP = 20;

/** How many pieces a serpentine of `seats` seats needs: a piece every 5 seats on one side (6 → 2, 11 → 3, 16 → 4), every
 *  6 on both sides (7 → 2, 13 → 3, 19 → 4). */
export function serpentinePiecesFor(seats: number, sides: SerpentineSides = 'one'): number {
  const n = Math.max(1, Math.round(seats) || 1);
  return Math.max(1, Math.ceil(n / serpentineSeatsPerPiece(sides)));
}

/**
 * Spread `total` seats evenly over `pieces` tables. The extra seats go to the first tables, so no two differ by more
 * than one: 20 over 3 → 7·7·6, 13 over 3 → 5·4·4.
 */
export function evenSeats(total: number, pieces: number): number[] {
  const n = Math.max(1, Math.floor(pieces));
  const t = Math.max(0, Math.floor(total));
  const base = Math.floor(t / n);
  const extra = t % n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

/** The kind of table a unit is to people: one plain table, a serpentine (every member a curved piece), or a joined set. */
export type UnitKind = 'single' | 'serpentine' | 'set';

export function unitKindOf(members: ReadonlyArray<{ table_type: TableType }>): UnitKind {
  if (members.length > 0 && members.every((m) => shapeHintFor(m.table_type) === 'serpentine')) return 'serpentine';
  return members.length > 1 ? 'set' : 'single';
}

/** A unit's seats now: every member's chairs, removed chairs left out (the number people see). */
export function unitSeats(members: ReadonlyArray<{ capacity: number; removed_seats?: number[] | null }>): number {
  return members.reduce((n, m) => n + effectiveCapacity(m.capacity, m.removed_seats ?? []), 0);
}

/**
 * May a unit go from `current` to `next` seats? A plain line saying why not, or null.
 * A set already over 20 in stored data is KEPT as it is: it may shrink, never grow (`next > current`).
 */
export function seatCapRefusal(current: number, next: number, kind: UnitKind): string | null {
  if (next <= SET_SEAT_CAP || next <= current) return null;
  if (current > SET_SEAT_CAP) {
    return `This table already seats ${current}, more than ${SET_SEAT_CAP}. It stays as it is, and it can’t take more.`;
  }
  if (kind === 'serpentine') return `A serpentine seats up to ${SET_SEAT_CAP}. Start another table for more.`;
  if (kind === 'set') return `A set of joined tables seats up to ${SET_SEAT_CAP}. Start another table for more.`;
  return `A table seats up to ${SET_SEAT_CAP}. Start another table for more.`;
}

/** Joining two units: refused with the reason when together they would seat more than 20. */
export function joinCapRefusal(a: number, b: number): string | null {
  const together = a + b;
  if (together <= SET_SEAT_CAP) return null;
  return `Together they would seat ${together}. A set of joined tables seats up to ${SET_SEAT_CAP}.`;
}

// ── Who sits where after a unit's seats change ────────────────────────────────────────────────────────────────────

/** A member's chairs; `walk` = its chair indices in walking order (`unitResizeWalk`), else 0, 1, 2 … */
export type UnitMemberChairs = { tableId: string; chairs: number; walk?: ReadonlyArray<number> };
export type UnitSeated = { guest_id: string; table_id: string; seat_number: number | null; locked?: boolean };
export type UnitSeatPlan = {
  /** Guests already here whose chair changes (another piece of the same table, or a lower chair). */
  moves: Array<{ guest_id: string; table_id: string; seat: number }>;
  /** Guests newly seated at the unit (seating more people at a serpentine grows it). */
  seats: Array<{ guest_id: string; table_id: string; seat: number }>;
  /** Guests with no chair left. The editor never asks for this (− is refused when every chair is taken). */
  unseat: string[];
  /** Newcomers with no chair left. */
  notSeated: string[];
  /** A locked guest would have to move or leave: the change is refused. */
  refusedLocked: boolean;
};

/**
 * Plan the seats after a unit's members change to `members` (in the unit's order; a dropped serpentine piece has
 * 0 chairs). A guest in a chair that stays keeps it; everyone else moves to the first free chair from the unit's first
 * table onwards, so people fill a serpentine from one end. Newcomers take the chairs after them. Nobody is dropped
 * silently: who is left over is named in `unseat` / `notSeated`.
 */
export function planUnitSeats(
  members: ReadonlyArray<UnitMemberChairs>,
  seated: ReadonlyArray<UnitSeated>,
  newcomers: ReadonlyArray<string> = [],
): UnitSeatPlan {
  const order = new Map(members.map((m, i) => [m.tableId, i]));
  const chairs = new Map(members.map((m) => [m.tableId, Math.max(0, Math.floor(m.chairs))]));
  const here = seated.filter((s) => order.has(s.table_id));
  const taken = new Map<string, Set<number>>(members.map((m) => [m.tableId, new Set<number>()]));
  const stays: UnitSeated[] = [];
  const movers: UnitSeated[] = [];
  for (const s of here) {
    const cap = chairs.get(s.table_id) ?? 0;
    const set = taken.get(s.table_id)!;
    if (s.seat_number !== null && s.seat_number >= 0 && s.seat_number < cap && !set.has(s.seat_number)) {
      set.add(s.seat_number);
      stays.push(s);
    } else movers.push(s);
  }
  movers.sort(
    (a, b) =>
      (order.get(a.table_id)! - order.get(b.table_id)!) ||
      ((a.seat_number ?? Number.MAX_SAFE_INTEGER) - (b.seat_number ?? Number.MAX_SAFE_INTEGER)),
  );
  const free: Array<{ table_id: string; seat: number }> = [];
  for (const m of members) {
    const set = taken.get(m.tableId)!;
    const cap = chairs.get(m.tableId) ?? 0;
    const walk = m.walk ?? Array.from({ length: cap }, (_, i) => i);
    for (const i of walk) if (i >= 0 && i < cap && !set.has(i)) free.push({ table_id: m.tableId, seat: i });
  }
  const moves: UnitSeatPlan['moves'] = [];
  const unseat: string[] = [];
  for (const m of movers) {
    const f = free.shift();
    if (!f) unseat.push(m.guest_id);
    else moves.push({ guest_id: m.guest_id, ...f });
  }
  const seats: UnitSeatPlan['seats'] = [];
  const notSeated: string[] = [];
  const already = new Set(here.map((s) => s.guest_id));
  for (const g of newcomers) {
    if (already.has(g)) continue;
    const f = free.shift();
    if (!f) notSeated.push(g);
    else seats.push({ guest_id: g, ...f });
  }
  const touched = new Set([...moves.map((m) => m.guest_id), ...unseat]);
  const refusedLocked = here.some((s) => s.locked === true && touched.has(s.guest_id));
  return { moves, seats, unseat, notSeated, refusedLocked };
}

// ── A joined set's chairs after an even split ─────────────────────────────────────────────────────────────────────

export type SetMemberRow = { table_id: string; table_type: TableType; capacity: number; serpentine_sides?: SerpentineSides | null };
export type SetMemberChairs = { table_id: string; capacity: number; removed_seats: number[]; chairs: number };

/**
 * Each member's stored chairs for its share of an even split. A table keeps its own chairs and sets aside the ones past
 * its share (the last ones), so its size and its joints don't move; a table with fewer chairs than its share gets
 * more. A serpentine piece holds its share directly (up to 5, or 6 on both sides). Returns null when a share can't fit.
 */
export function setMemberChairs(members: ReadonlyArray<SetMemberRow>, shares: ReadonlyArray<number>): SetMemberChairs[] | null {
  const out: SetMemberChairs[] = [];
  for (let i = 0; i < members.length; i++) {
    const m = members[i]!;
    const share = Math.max(1, shares[i] ?? 0);
    if (shapeHintFor(m.table_type) === 'serpentine') {
      if (share > serpentineSeatsPerPiece(parseSerpentineSides(m.serpentine_sides))) return null;
      out.push({ table_id: m.table_id, capacity: share, removed_seats: [], chairs: share });
    } else if (share <= m.capacity) {
      out.push({
        table_id: m.table_id,
        capacity: m.capacity,
        removed_seats: Array.from({ length: m.capacity - share }, (_, k) => share + k),
        chairs: share,
      });
    } else {
      out.push({ table_id: m.table_id, capacity: share, removed_seats: [], chairs: share });
    }
  }
  return out;
}

// ── A unit's seats, changed: every rule in one plan ───────────────────────────────────────────────────────────────

/** One member after the change. `new-j` is the j-th piece a serpentine grows; a dropped piece has 0 chairs and no write. */
export type UnitSlot = {
  tableId: string;
  chairs: number;
  write: { capacity: number; removed_seats: number[]; serpentine_sides?: SerpentineSides } | null;
};
export type UnitResize =
  | { refusedWhy: string }
  | { refusedLocked: true }
  | { slots: UnitSlot[]; drop: string[]; add: number; sides: SerpentineSides; keepLinked: boolean; plan: UnitSeatPlan };

/**
 * A unit's seats set to `total`, shared evenly — the plan the server writes (`updateTableType`) and the lab stands in
 * for, so the two can never disagree. `ordered` is the unit in its order along the plan; `newPieces` is how many
 * piece spots the editor placed for a growing serpentine. Refused, with the words, past the 20 cap, when a seat someone
 * sits in would go, or when a locked seat would move.
 */
export function planUnitResize(
  ordered: ReadonlyArray<SetMemberRow & { removed_seats?: number[] | null }>,
  seated: ReadonlyArray<UnitSeated>,
  total: number,
  opts: {
    current?: number;
    sides?: SerpentineSides;
    newPieces?: number;
    newcomers?: ReadonlyArray<string>;
    /** Each slot's chairs in walking order (`unitResizeWalk`), so the free chairs are taken from chair 1 on. */
    walkOf?: (tableId: string, chairs: number, capacity: number, sides: SerpentineSides) => number[];
  } = {},
): UnitResize {
  const kind = unitKindOf(ordered);
  const current = opts.current ?? unitSeats(ordered);
  const want = Math.max(1, Math.round(total));
  const capWords = seatCapRefusal(current, want, kind);
  if (capWords) return { refusedWhy: capWords };
  const slots: UnitSlot[] = [];
  const drop: string[] = [];
  // 🪑 One side (5 a piece) or both sides (6 a piece) — every piece of one serpentine carries the same side.
  const sides: SerpentineSides = opts.sides ?? parseSerpentineSides(ordered[0]?.serpentine_sides);
  let add = 0;
  if (kind === 'serpentine') {
    const pieces = serpentinePiecesFor(want, sides);
    add = Math.max(0, pieces - ordered.length);
    if ((opts.newPieces ?? 0) !== add) return { refusedWhy: 'Couldn’t place the serpentine’s next piece. Try again.' };
    const shares = evenSeats(want, pieces);
    ordered.slice(0, pieces).forEach((m, i) => slots.push({ tableId: m.table_id, chairs: shares[i]!, write: { capacity: shares[i]!, removed_seats: [], serpentine_sides: sides } }));
    for (let j = 0; j < add; j++) slots.push({ tableId: `new-${j}`, chairs: shares[ordered.length + j]!, write: null });
    for (const m of ordered.slice(pieces)) {
      drop.push(m.table_id);
      slots.push({ tableId: m.table_id, chairs: 0, write: null });
    }
  } else {
    if (want < ordered.length) return { refusedWhy: 'Every table in a set keeps at least one seat.' };
    const chairs = setMemberChairs(ordered, evenSeats(want, ordered.length));
    if (!chairs) return { refusedWhy: 'A curved piece seats up to 5. Take a seat off first.' };
    chairs.forEach((c) => slots.push({ tableId: c.table_id, chairs: c.chairs, write: { capacity: c.capacity, removed_seats: c.removed_seats } }));
  }
  // 🪑 Free chairs in walking order (chair 1 first); one piece left is read as one table, its own order.
  const kept = slots.filter((x) => x.chairs > 0).length;
  const walkOf = kept > 1 ? opts.walkOf : undefined;
  const members = slots.map((x) => (walkOf ? { ...x, walk: walkOf(x.tableId, x.chairs, x.write?.capacity ?? x.chairs, sides) } : x));
  const plan = planUnitSeats(members, seated, opts.newcomers ?? []);
  if (plan.refusedLocked) return { refusedLocked: true };
  if (plan.unseat.length > 0) {
    const n = plan.unseat.length;
    return { refusedWhy: `${n} ${n === 1 ? 'person sits' : 'people sit'} in the seats you’re taking away. Take them off first.` };
  }
  return { slots, drop, add, sides, keepLinked: slots.length - drop.length > 1, plan };
}

// ── A serpentine's pieces ─────────────────────────────────────────────────────────────────────────────────────────

/** A piece's pose: centre, plan degrees (clockwise, y-down), and the world units per local geometry px. */
export type PiecePose = { x: number; y: number; rot: number; scale: number };
/** Which end of a piece is free: +1 its `endPlus`, −1 its `endMinus` (`serpentineFrame`). */
export type FreeEnd = 1 | -1;
/** Curve: two pieces bend one way, then it turns (a wave of big C's). S-curve: every piece turns. */
export type SerpentineBend = 'curve' | 's';

const norm360 = (d: number) => ((d % 360) + 360) % 360;
const at = (p: PiecePose, local: { x: number; y: number }) => {
  const r = rotatePoint({ x: local.x * p.scale, y: local.y * p.scale }, p.rot);
  return { x: p.x + r.x, y: p.y + r.y };
};

/** A piece's two end midpoints in world units: [endPlus, endMinus]. */
export function pieceEnds(p: PiecePose): [{ x: number; y: number }, { x: number; y: number }] {
  const f = serpentineFrame();
  return [at(p, f.endPlus), at(p, f.endMinus)];
}

/** The joint at index k (k = 1 is between the first and second piece) for a bend. */
export function jointFor(bend: SerpentineBend, k: number): 'curve' | 's' {
  return bend === 's' ? 's' : k % 2 === 1 ? 'curve' : 's';
}

/**
 * The next piece off `prev`'s free end — the same two tangent joints the shipped chain snap offers
 * (`serpentineChainSnap`): keep curving (the piece turned by the sweep about its own arc centre), or turn (the piece
 * turned 180° about the end). Returns the new piece and ITS free end.
 */
export function nextPiece(prev: PiecePose, free: FreeEnd, joint: 'curve' | 's'): { pose: PiecePose; free: FreeEnd } {
  const f = serpentineFrame();
  if (joint === 'curve') {
    const c = at(prev, f.centre);
    const d = free * SERPENTINE_SWEEP_DEG;
    const r = rotatePoint({ x: prev.x - c.x, y: prev.y - c.y }, d);
    return { pose: { x: c.x + r.x, y: c.y + r.y, rot: norm360(prev.rot + d), scale: prev.scale }, free };
  }
  const m = at(prev, free === 1 ? f.endPlus : f.endMinus);
  return { pose: { x: 2 * m.x - prev.x, y: 2 * m.y - prev.y, rot: norm360(prev.rot + 180), scale: prev.scale }, free: (free === 1 ? -1 : 1) as FreeEnd };
}

/** Every piece of a serpentine laid from its first piece: `count` pieces, first growing from `startFree`. */
export function serpentineChainPoses(first: PiecePose, count: number, bend: SerpentineBend, startFree: FreeEnd = 1): PiecePose[] {
  const out: PiecePose[] = [first];
  let free = startFree;
  for (let k = 1; k < count; k++) {
    const nx = nextPiece(out[k - 1]!, free, jointFor(bend, k));
    out.push(nx.pose);
    free = nx.free;
  }
  return out;
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** Two ends meet when they are within a tenth of the band's middle radius (the snap writes them flush). */
const meetTol = (p: PiecePose) => 10 * p.scale;

/**
 * A serpentine's pieces in chain order, end to end (by where their ends meet). Pieces that don't form one simple chain
 * keep the order they were given (the stored order), so nothing is ever lost.
 */
export function orderSerpentineChain<T extends PiecePose>(pieces: ReadonlyArray<T>): T[] {
  if (pieces.length <= 2) return [...pieces];
  const n = pieces.length;
  const nb: number[][] = pieces.map(() => []);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (touching(pieces[i]!, pieces[j]!)) (nb[i]!.push(j), nb[j]!.push(i));
  if (nb.some((l) => l.length > 2)) return [...pieces];
  const ends = nb.map((l, i) => (l.length === 1 ? i : -1)).filter((i) => i >= 0);
  if (ends.length !== 2) return [...pieces];
  const start = Math.min(...ends); // the end stored first leads
  const out: T[] = [];
  const seen = new Set<number>();
  let cur = start;
  while (cur >= 0 && !seen.has(cur)) {
    seen.add(cur);
    out.push(pieces[cur]!);
    cur = nb[cur]!.find((j) => !seen.has(j)) ?? -1;
  }
  return out.length === n ? out : [...pieces];
}

function touching(a: PiecePose, b: PiecePose): boolean {
  const tol = Math.max(meetTol(a), meetTol(b));
  return pieceEnds(a).some((ea) => pieceEnds(b).some((eb) => dist(ea, eb) <= tol));
}

/**
 * 🐍 IS THE SERPENTINE WHOLE? Every piece meets the next end to end — one chain (or one closed ring), no piece left
 * standing apart. Owner, 6 Dec 2026, on Cale-Ice: *"they do not link properly"* — a set was saved with each piece turned
 * 15° past the spot it stood at, so every joint opened 0.6 m. A pose write for a serpentine set checks this first and
 * never saves a broken one. One piece is whole.
 */
export function serpentineIsWhole(pieces: ReadonlyArray<PiecePose>): boolean {
  const n = pieces.length;
  if (n <= 1) return true;
  const nb: number[][] = pieces.map(() => []);
  let edges = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (touching(pieces[i]!, pieces[j]!)) (nb[i]!.push(j), nb[j]!.push(i), (edges += 1));
  if (nb.some((l) => l.length === 0 || l.length > 2)) return false;
  if (edges !== n - 1 && edges !== n) return false;
  const seen = new Set<number>([0]);
  const stack = [0];
  while (stack.length) for (const k of nb[stack.pop()!]!) if (!seen.has(k)) (seen.add(k), stack.push(k));
  return seen.size === n;
}

/** The free end of the LAST piece of an ordered chain (the end not meeting the piece before it). One piece: endPlus. */
export function freeEndOfLast(ordered: ReadonlyArray<PiecePose>): FreeEnd {
  if (ordered.length < 2) return 1;
  const last = ordered[ordered.length - 1]!;
  const prev = ordered[ordered.length - 2]!;
  const [plus, minus] = pieceEnds(last);
  const near = (e: { x: number; y: number }) => Math.min(...pieceEnds(prev).map((p) => dist(p, e)));
  return near(plus) <= near(minus) ? -1 : 1;
}

/** Which end of the FIRST piece the chain grows from (the end meeting the second piece). One piece: endPlus. */
export function growEndOfFirst(ordered: ReadonlyArray<PiecePose>): FreeEnd {
  if (ordered.length < 2) return 1;
  const [plus, minus] = pieceEnds(ordered[0]!);
  const near = (e: { x: number; y: number }) => Math.min(...pieceEnds(ordered[1]!).map((p) => dist(p, e)));
  return near(plus) <= near(minus) ? 1 : -1;
}

/**
 * 🔁 A SERPENTINE FLIPS (owner 6 Dec 2026: *"serpentine can flip its orientation since it has a curve and we can choose to
 * flip it"*). The whole set is MIRRORED across the line through its two free ends, so the ends stay where they are and
 * the curve bulges the other way: a Curve opens to the other side, an S-curve becomes its mirror. One piece flips across
 * the line through its own two tips, in place. Each piece is symmetric about its own axis, so its mirror is a piece again:
 * its centre is reflected and its axis is reflected (`rot' = 2θ − rot + 180`); its chairs go with it. Flipping twice is
 * the set as it was. A closed ring (its ends meet) has no line to flip across and is returned as it is.
 */
export function serpentineFlipPoses(ordered: ReadonlyArray<PiecePose>): PiecePose[] {
  if (ordered.length === 0) return [];
  const first = ordered[0]!;
  const last = ordered[ordered.length - 1]!;
  let a: { x: number; y: number };
  let b: { x: number; y: number };
  if (ordered.length === 1) [a, b] = pieceEnds(first);
  else {
    const ef = pieceEnds(first);
    a = growEndOfFirst(ordered) === 1 ? ef[1] : ef[0]; // the first piece's end that meets nothing
    const el = pieceEnds(last);
    b = freeEndOfLast(ordered) === 1 ? el[0] : el[1];
  }
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 1e-6) return ordered.map((p) => ({ ...p }));
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const thetaDeg = (Math.atan2(uy, ux) * 180) / Math.PI;
  return ordered.map((p) => {
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    const t = dx * ux + dy * uy;
    return { x: a.x + 2 * t * ux - dx, y: a.y + 2 * t * uy - dy, rot: norm360(2 * thetaDeg - p.rot + 180), scale: p.scale };
  });
}

/** Curve or S-curve, read from the first joint of an ordered chain (null for one piece: there is no bend yet). */
export function serpentineBendOf(ordered: ReadonlyArray<PiecePose>): SerpentineBend | null {
  if (ordered.length < 2) return null;
  const d = Math.abs(((ordered[1]!.rot - ordered[0]!.rot + 540) % 360) - 180); // 0..180
  return Math.abs(d - 180) < Math.abs(d - SERPENTINE_SWEEP_DEG) ? 's' : 'curve';
}

/** The poses of `add` new pieces off the free end of an ordered chain, continuing its bend. */
export function serpentineGrowPoses(ordered: ReadonlyArray<PiecePose>, add: number, bend: SerpentineBend): PiecePose[] {
  if (add <= 0 || ordered.length === 0) return [];
  const out: PiecePose[] = [];
  let prev = ordered[ordered.length - 1]!;
  let free = freeEndOfLast(ordered);
  for (let i = 0; i < add; i++) {
    const nx = nextPiece(prev, free, jointFor(bend, ordered.length + i));
    out.push(nx.pose);
    prev = nx.pose;
    free = nx.free;
  }
  return out;
}

/** Is the piece's whole body (its oracle footprint, chairs included) inside the walls? */
function insideRoom(p: WorldPose, room: { width: number; height: number }): boolean {
  const pts: Array<{ x: number; y: number }> = [];
  for (const part of obbOf(p).parts) {
    if (part.kind === 'circle') {
      pts.push({ x: part.c.x - part.r, y: part.c.y - part.r }, { x: part.c.x + part.r, y: part.c.y + part.r });
      continue;
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      pts.push({ x: part.c.x + sx * part.ax.x * part.hw + sy * part.ay.x * part.hh, y: part.c.y + sx * part.ax.y * part.hw + sy * part.ay.y * part.hh });
    }
  }
  const eps = 0.5;
  return pts.every((q) => q.x >= -eps && q.y >= -eps && q.x <= room.width + eps && q.y <= room.height + eps);
}

/**
 * ✅ May these serpentine pieces stand here? `pieces` are the whole serpentine after the change (its own pieces may
 * touch only at their joints, and never overlap); `others` every other table, which must keep the walkway; `zones` the
 * room's no-table parts; `room` the walls (null on the free board). The one placement oracle decides (`checkPlacement`).
 * Returns the plain reason, or null when it fits.
 */
export function serpentineFitProblem(
  pieces: ReadonlyArray<WorldPose>,
  others: ReadonlyArray<WorldPose>,
  zones: ReadonlyArray<OracleZone>,
  gap: number,
  room: { width: number; height: number } | null,
): string | null {
  for (const p of pieces) {
    if (room && !insideRoom(p, room)) {
      return 'No room to grow the serpentine here: it would pass the wall. Move it to open space first.';
    }
    const own = pieces.filter((q) => q.tableId !== p.tableId).map((q) => ({ ...q, linkGroupId: p.linkGroupId }));
    const res = checkPlacement(p, { others: [...own, ...others], zones: [...zones] }, { gapPx: gap });
    if (!res.valid) {
      const v = res.violations[0]!;
      return v.otherId !== null && own.some((q) => q.tableId === v.otherId)
        ? 'The serpentine would run into itself here. Try the other shape.'
        : 'No room to grow the serpentine here: it would crowd another table or a part of the room. Move it to open space first.';
    }
  }
  return null;
}

/**
 * A unit's members in the order people fill it: a serpentine end to end (`orderSerpentineChain`), a joined set along its
 * run (by the first table's long axis). A member with no spot on the plan keeps the stored order for the whole unit.
 */
export function orderUnitMembers<T extends { table_type: TableType }>(members: ReadonlyArray<T>, poseOf: (m: T) => PiecePose | null): T[] {
  if (members.length < 2) return [...members];
  const poses = members.map((m) => poseOf(m));
  if (poses.some((p) => p === null)) return [...members];
  const items = members.map((m, i) => ({ ...poses[i]!, m }));
  if (unitKindOf(members) === 'serpentine') return orderSerpentineChain(items).map((x) => x.m);
  const lead = items[0]!;
  const dir = rotatePoint({ x: 1, y: 0 }, lead.rot);
  const along = (p: PiecePose) => (p.x - lead.x) * dir.x + (p.y - lead.y) * dir.y;
  return items
    .map((x, i) => ({ x, i }))
    .sort((a, b) => along(a.x) - along(b.x) || a.i - b.i)
    .map(({ x }) => x.m);
}

// ── A joined set saved before the one scale ─────────────────────────────────────────────────────────────────────────

/** A stored row, as much as a joined set's re-lay reads. */
export type RelayRow = {
  table_id: string;
  table_type: TableType;
  capacity: number;
  link_group_id?: string | null;
  x_pos: number | string | null;
  y_pos: number | string | null;
  rotation_deg?: number | null;
  plan_shape?: string | null;
  serpentine_sides?: string | null;
};

/** Below this a joined set already sits right (metres): it is never moved. */
const RELAY_EPS_M = 0.01;

/**
 * 📏 THE JOINED SETS SAVED BEFORE THE ONE SCALE, LAID AGAIN (owner 5 Dec 2026). Before `M_PER_PX` every table type drew at
 * its own scale, and a joined set saved each piece's own spot — so at the one scale an old serpentine (its pieces ×1.42)
 * or banquet run (×~1.23) runs into itself. This lays such a set again with the engine's OWN joins, never a second
 * rule: a serpentine piece by piece off its first (`nextPiece`, each joint read from the pieces' turns), a run of long
 * tables flush end to end (`rectChainSnap`, the weld's maths) about the run's middle. A set that already sits right at
 * the one scale is never moved, and only spots move (never a turn). Returns the new spots, percent of the room, of the
 * pieces that moved; nothing for a plan that needs nothing. Pure: the editor draws them and marks them unsaved like a
 * drag, so Save, Done or leaving writes them; nothing is written on load. 🔒 lib/seat-plan-engine/a-saved-set-is-laid-again.test.ts
 *
 * 🐍 A SERPENTINE STAYS WELDED WHEN THE ROOM CHANGES SIZE (owner 11 Dec 2026: *"the seat still keeps disconnecting on
 * the serpentine and it still doesn't accurately adjust to the space"*). A spot is saved as a percent of the room, but a
 * piece is its real size in metres. So when the room's walls move (a wall dragged, a size typed in the room panel, a
 * venue's hall laid on the floor), every piece's centre stretched with the room while the pieces did not, and every
 * joint opened, unevenly (a 20 × 30 m room set to 15 × 25 m opened joints 0.31–0.56 m). The old lay read the chain by
 * where its ends touched, which is exactly what a stretch breaks, so it gave up and left the set apart. A room change
 * never changes a piece's TURN, so the chain is read from the turns (`serpentineChainFromTurns`), and its first piece
 * keeps its spot. `walls` (a room with real walls, not the free board): a set laid again that would now pass a wall is
 * slid back inside, whole. 🔒 lib/seat-plan-engine/a-serpentine-stays-welded-when-the-room-changes.test.ts
 */
export function relayJoinedSets(
  rows: ReadonlyArray<RelayRow>,
  room: { w: number; d: number },
  walls = false,
): Record<string, { x: number; y: number }> {
  const groups = new Map<string, RelayRow[]>();
  for (const r of rows) {
    if (!r.link_group_id || r.plan_shape || r.x_pos == null || r.y_pos == null) continue;
    const g = groups.get(r.link_group_id) ?? [];
    g.push(r);
    groups.set(r.link_group_id, g);
  }
  const out: Record<string, { x: number; y: number }> = {};
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const poses = members.map((m) => ({
      id: m.table_id,
      x: (Number(m.x_pos) / 100) * room.w,
      y: (Number(m.y_pos) / 100) * room.d,
      rot: norm360(m.rotation_deg ?? 0),
      m,
    }));
    const moved = unitKindOf(members) === 'serpentine' ? relaySerpentine(poses, walls ? room : null) : relayRun(poses);
    for (const [id, p] of Object.entries(moved)) out[id] = { x: (p.x / room.w) * 100, y: (p.y / room.d) * 100 };
  }
  return out;
}

type RelayPose = { id: string; x: number; y: number; rot: number; m: RelayRow };

/** How far a turn may be from a joint's (degrees) and still be read as that joint: a saved turn is rounded to a degree. */
const JOINT_TURN_TOL_DEG = 2;
const turnGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
/** The most pieces the chain is searched for in every order (a serpentine is 4 at the 20-seat cap). */
const CHAIN_SEARCH_MAX = 7;

/**
 * 🐍 A serpentine's chain read from its pieces' TURNS — never from where their ends touch, so a chain whose spots were
 * stretched (the room changed size) is still read whole. Every order of the pieces is tried; an order is a chain when
 * each piece is laid off the one before at a joint its turn allows (a curve: the sweep, 104°; an S: 180°), off the end
 * the chain has not used yet. Of those, the one whose laid pieces land nearest their saved spots wins (the end stored
 * first leads on a tie). Returns the order and each piece laid at the one scale off the first, or null when no order is a
 * chain (the set is left as it is, and the editor offers "Join them").
 */
export function serpentineChainFromTurns<T extends { x: number; y: number; rot: number }>(
  pieces: ReadonlyArray<T>,
  scale: number,
): { ordered: T[]; laid: PiecePose[] } | null {
  const n = pieces.length;
  if (n < 2 || n > CHAIN_SEARCH_MAX) return null;
  let best: { ordered: T[]; laid: PiecePose[]; cost: number } | null = null;
  const lay = (order: number[]) => {
    const ordered = order.map((i) => pieces[i]!);
    // the first joint may leave either end of the first piece; after it, the chain's free end is fixed
    for (const firstEnd of [1, -1] as const) {
      const laid: PiecePose[] = [{ x: ordered[0]!.x, y: ordered[0]!.y, rot: ordered[0]!.rot, scale }];
      let free: FreeEnd = firstEnd;
      let cost = 0;
      let ok = true;
      for (let k = 1; k < n && ok; k++) {
        const want = ordered[k]!;
        let pick: { pose: PiecePose; free: FreeEnd; d: number } | null = null;
        for (const joint of ['curve', 's'] as const) {
          const nx = nextPiece(laid[k - 1]!, free, joint);
          if (turnGap(nx.pose.rot, want.rot) > JOINT_TURN_TOL_DEG) continue;
          const d = dist(nx.pose, want);
          if (!pick || d < pick.d) pick = { ...nx, d };
        }
        if (!pick) ok = false;
        else {
          laid.push({ ...pick.pose, rot: want.rot });
          free = pick.free;
          cost += pick.d;
        }
      }
      if (ok && (!best || cost < best.cost - 1e-9)) best = { ordered, laid, cost };
    }
  };
  const perm = (prefix: number[], rest: number[]) => {
    if (rest.length === 0) {
      // a chain and its reverse are one chain: the end stored first leads
      if (prefix[0]! < prefix[prefix.length - 1]!) lay(prefix);
      return;
    }
    rest.forEach((r, i) => perm([...prefix, r], [...rest.slice(0, i), ...rest.slice(i + 1)]));
  };
  perm([], pieces.map((_, i) => i));
  // `best` is only written inside `lay`, so TypeScript reads it as null here: say its type
  const found = best as { ordered: T[]; laid: PiecePose[]; cost: number } | null;
  return found ? { ordered: found.ordered, laid: found.laid } : null;
}

/** The box a laid serpentine covers, chairs in, in the poses' units (`tableGeometry`'s outline and seats, a chair's half
 *  around each seat). */
function serpentineExtent(laid: ReadonlyArray<PiecePose>, rows: ReadonlyArray<RelayRow>) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  laid.forEach((p, i) => {
    const r = rows[i]!;
    const g = tableGeometry('serpentine', Math.max(1, r.capacity), true, parseSerpentineSides(r.serpentine_sides));
    const pts = [...(g.outline ?? []).map((q) => ({ q, pad: 0 })), ...g.seats.map((q) => ({ q, pad: CHAIR_PX / 2 }))];
    for (const { q, pad } of pts) {
      const w = at(p, q);
      const e = pad * p.scale;
      minX = Math.min(minX, w.x - e); maxX = Math.max(maxX, w.x + e);
      minY = Math.min(minY, w.y - e); maxY = Math.max(maxY, w.y + e);
    }
  });
  return { minX, minY, maxX, maxY };
}

/** A serpentine, piece by piece off its first, each joint read from the pieces' turns (`serpentineChainFromTurns`),
 *  laid at the one scale; slid back inside `walls` when it would now pass one. */
function relaySerpentine(poses: RelayPose[], walls: { w: number; d: number } | null): Record<string, { x: number; y: number }> {
  const chain = serpentineChainFromTurns(poses, M_PER_PX);
  if (!chain) return {};
  // a serpentine that is already whole is never moved
  if (chain.ordered.every((p, i) => dist(p, chain.laid[i]!) <= RELAY_EPS_M)) return {};
  let laid = chain.laid;
  if (walls) {
    // laid again, it fits the room: a side that now passes a wall slides back inside, the set whole
    const box = serpentineExtent(laid, chain.ordered.map((p) => p.m));
    const slide = (lo: number, hi: number, size: number) => (hi - lo > size ? 0 : lo < 0 ? -lo : hi > size ? size - hi : 0);
    const dx = slide(box.minX, box.maxX, walls.w);
    const dy = slide(box.minY, box.maxY, walls.d);
    if (dx || dy) laid = laid.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
  }
  const out: Record<string, { x: number; y: number }> = {};
  chain.ordered.forEach((p, i) => {
    if (dist(p, laid[i]!) > RELAY_EPS_M) out[p.id] = { x: laid[i]!.x, y: laid[i]!.y };
  });
  return out;
}

/** A run of long tables, flush end to end along the first table's axis (the weld's `rectChainSnap`), about its middle. */
function relayRun(poses: RelayPose[]): Record<string, { x: number; y: number }> {
  if (poses.some((p) => !['long_banquet', 'family_head'].includes(shapeHintFor(p.m.table_type)))) return {};
  const lead = poses[0]!;
  const dir = rotatePoint({ x: 1, y: 0 }, lead.rot);
  const along = (p: { x: number; y: number }) => (p.x - lead.x) * dir.x + (p.y - lead.y) * dir.y;
  const across = (p: { x: number; y: number }) => (p.x - lead.x) * -dir.y + (p.y - lead.y) * dir.x;
  // one straight run, every table on its axis, or it is left as it is
  if (poses.some((p) => Math.abs(across(p)) > 0.05 || Math.abs(((p.rot - lead.rot + 540) % 180) - 0) > 1 && Math.abs(((p.rot - lead.rot + 540) % 180) - 180) > 1)) return {};
  const ordered = [...poses].sort((p, q) => along(p) - along(q));
  const halfLen = (p: RelayPose) => (tableGeometry(shapeHintFor(p.m.table_type), Math.max(1, p.m.capacity)).hub.w / 2) * M_PER_PX;
  const flush = ordered.every((p, i) => i === 0 || Math.abs(along(p) - along(ordered[i - 1]!) - (halfLen(p) + halfLen(ordered[i - 1]!))) < RELAY_EPS_M);
  if (flush) return {};
  const laid: Array<{ x: number; y: number }> = [{ x: ordered[0]!.x, y: ordered[0]!.y }];
  for (let i = 1; i < ordered.length; i++) {
    const prev = laid[i - 1]!;
    const snap = rectChainSnap(ordered[i]!, halfLen(ordered[i]!), [{ x: prev.x, y: prev.y, rot: lead.rot, halfLen: halfLen(ordered[i - 1]!) }], Infinity);
    if (!snap) return {};
    laid.push({ x: snap.x, y: snap.y });
  }
  // keep the run's middle where it was
  const mid = (ps: ReadonlyArray<{ x: number; y: number }>) => ({ x: (ps[0]!.x + ps[ps.length - 1]!.x) / 2, y: (ps[0]!.y + ps[ps.length - 1]!.y) / 2 });
  const was = mid(ordered);
  const now = mid(laid);
  const out: Record<string, { x: number; y: number }> = {};
  ordered.forEach((p, i) => {
    const q = { x: laid[i]!.x + was.x - now.x, y: laid[i]!.y + was.y - now.y };
    if (dist(p, q) > RELAY_EPS_M) out[p.id] = q;
  });
  return out;
}
