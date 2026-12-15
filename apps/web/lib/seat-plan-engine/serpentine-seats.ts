/**
 * lib/seat-plan-engine/serpentine-seats.ts — 🐍🪑 A SERPENTINE'S CHAIRS FLOW ALONG THE WHOLE CURVE, BOTH SIDES.
 *
 * Owner, 15 Dec 2026, on serpentines 1A and 1B (four curved pieces snapped into one S, 20 chairs, both sides): *"why
 * seats did not adjust?"* Every piece laid its own chairs on its own arcs (`tableGeometry`), spread over that one piece
 * only: four on the outside, one in the inside pocket. So along each side of the S the chairs came in clumps of four, a
 * lone chair, four again; and a piece that held fewer chairs than its neighbours (1A's pieces hold 4 · 5 · 5 · 6) spread
 * three chairs wide while the far end crowded five. The chairs never looked at the curve as one table.
 *
 * Now each SIDE of a joined serpentine is one line, at the chairs' distance from the band: the outer arc of every piece
 * that bulges to that side and the inner arc of every piece that curves away from it, end to end (the arcs meet at
 * every joint, a curve or an S). That side's chairs are spread evenly along it, in walking order (`unitChairs`: chair 1
 * at one end), each turned to face the band where it stands. One side only (`serpentine_sides = 'one'`) keeps chairs on
 * the outer arcs: a side's line breaks where it turns into an inside pocket, and each stretch is spread on its own.
 *
 * Nothing stored changes: a chair is still `(piece, seat_number)`, its number on the whole table is still `unitChairs`'
 * walk, and a guest keeps their chair. Only WHERE the chair is drawn is read here, from where the pieces stand now — so
 * a plan saved before this lays out the new way the next time it is drawn. A removed chair keeps its slot (taking a
 * chair away still opens a gap). Pieces that do not meet end to end, or any piece without a spot, keep their own chairs.
 *
 * Returned spots are each piece's OWN local geometry px (`tableGeometry`'s frame, unrotated), and each chair's back in
 * the piece's own degrees (`chairBackDeg`), so every surface that draws a piece at its pose draws these unchanged.
 * Pure. 🔒 lib/seat-plan-engine/a-serpentine-seats-hug-the-curve.test.ts
 */
import { rotatePoint } from '@/lib/seating';
import { parseSerpentineSides, serpentineChairSplit, shapeHintFor, tableGeometry, type SeatSlot, type TableGeometry, type TableType } from './geometry';
import { orderUnitMembers, pieceEnds, type PiecePose } from './sets';
import { serpentineDirections, storedPoseM } from './chair-order';

/** As much of a piece as its chairs' spots read. */
export type SerpentineSeatPiece = {
  table_id: string;
  table_type: TableType;
  capacity: number;
  serpentine_sides?: string | null;
};

/** One piece's chairs: spot (its local px) and back (its local degrees), by seat index. */
export type PieceSeats = { seats: SeatSlot[]; backs: number[] };

// The piece's band and chair radii (`tableGeometry`'s serpentine branch): inner 80, outer 120, chairs 24 px off each edge.
const RI = 80;
const RO = 120;
const CHAIR_GAP = 24;
const RCO = RO + CHAIR_GAP;
const RCI = RI - CHAIR_GAP;
const SWEEP = (104 * Math.PI) / 180;
const H = SWEEP / 2;

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const toWorld = (p: PiecePose, local: SeatSlot) => {
  const r = rotatePoint({ x: local.x * p.scale, y: local.y * p.scale }, p.rot);
  return { x: p.x + r.x, y: p.y + r.y };
};
const toLocal = (p: PiecePose, world: SeatSlot) => {
  const r = rotatePoint({ x: (world.x - p.x) / p.scale, y: (world.y - p.y) / p.scale }, -p.rot);
  return { x: r.x, y: r.y };
};

type Arc = {
  k: number; // the piece (index into the ordered pieces) whose arc this is
  r: number; // chair radius
  outer: boolean;
  from: number; // φ at the walk's start of this arc
  dir: 1 | -1; // φ grows (+1) or shrinks (−1) along the walk
  chairs: number[]; // this arc's chairs (seat indices of piece k), in walking order
  carries: boolean; // chairs may stand along it
};

/**
 * 🐍 Every chair of a joined serpentine, laid evenly along each side of the whole curve. `poseOf` is where each piece
 * stands (any one unit for all: the plan's metres, `storedPoseM`). Returns each piece's chairs by `table_id`, or null when
 * the unit is not a serpentine of two or more pieces meeting end to end (each piece then keeps `tableGeometry`'s own).
 */
export function serpentineUnitSeats<T extends SerpentineSeatPiece>(members: ReadonlyArray<T>, poseOf: (m: T) => PiecePose | null): Map<string, PieceSeats> | null {
  if (members.length < 2 || members.some((m) => shapeHintFor(m.table_type) !== 'serpentine')) return null;
  const ordered = orderUnitMembers(members, poseOf);
  const poses = ordered.map((m) => poseOf(m));
  if (poses.some((p) => !p || !(p.scale > 0) || ![p.x, p.y, p.rot].every(Number.isFinite))) return null;
  const P = poses as PiecePose[];
  // The pieces must meet end to end, one after the next (the snap writes them flush; a tenth of the band's middle).
  for (let k = 1; k < P.length; k++) {
    const tol = 10 * Math.max(P[k - 1]!.scale, P[k]!.scale);
    const gap = Math.min(...pieceEnds(P[k - 1]!).flatMap((a) => pieceEnds(P[k]!).map((b) => dist(a, b))));
    if (gap > tol) return null;
  }
  const fwd = serpentineDirections(P);
  const geos = ordered.map((m) => tableGeometry('serpentine', Math.max(1, m.capacity), true, parseSerpentineSides(m.serpentine_sides)));

  // Each side of the walk (−1 / +1): every piece's arc on that side, in walking order.
  const sides: Record<'-1' | '1', Arc[]> = { '-1': [], '1': [] };
  ordered.forEach((m, k) => {
    const both = parseSerpentineSides(m.serpentine_sides) === 'both';
    const [outerN, innerN] = serpentineChairSplit(Math.max(1, m.capacity), parseSerpentineSides(m.serpentine_sides));
    const f = fwd[k]!;
    const dir: 1 | -1 = f ? 1 : -1;
    const from = f ? -H : H;
    const walk = (a: number, n: number) => {
      const ids = Array.from({ length: n }, (_, i) => a + i);
      return f ? ids : ids.reverse();
    };
    // Walking the piece left to right (its own +x), its outer arc is on the walk's −1 side (the cross of +x and −y).
    const outerSide = f ? -1 : 1;
    sides[String(outerSide) as '-1' | '1'].push({ k, r: RCO, outer: true, from, dir, chairs: walk(0, outerN), carries: true });
    sides[String(-outerSide) as '-1' | '1'].push({ k, r: RCI, outer: false, from, dir, chairs: walk(outerN, innerN), carries: both });
  });

  const out = new Map<string, PieceSeats>(ordered.map((m, k) => [m.table_id, { seats: geos[k]!.seats.map((s) => ({ ...s })), backs: geos[k]!.seats.map(() => 0) }]));
  // Start from each piece's own backs (`chairBackDeg`'s rule), then overwrite every chair laid along a side.
  ordered.forEach((m, k) => {
    const g = geos[k]!;
    const c = g.curveCentre!;
    out.get(m.table_id)!.backs = g.seats.map((s) => {
      const deg = (Math.atan2(s.y - c.y, s.x - c.x) * 180) / Math.PI;
      return Math.hypot(s.x - c.x, s.y - c.y) < (RI + RO) / 2 ? deg + 180 : deg;
    });
  });

  for (const arcs of Object.values(sides)) {
    // Stretches: runs of arcs chairs may stand along (one side only breaks at every inside pocket).
    const stretches: Arc[][] = [];
    let cur: Arc[] = [];
    for (const a of arcs) {
      if (a.carries) cur.push(a);
      else if (cur.length) (stretches.push(cur), (cur = []));
    }
    if (cur.length) stretches.push(cur);
    for (const run of stretches) {
      const chairs = run.flatMap((a) => a.chairs.map((seat) => ({ k: a.k, seat })));
      if (chairs.length === 0) continue;
      const lens = run.map((a) => a.r * SWEEP);
      const total = lens.reduce((s, l) => s + l, 0);
      chairs.forEach((ch, j) => {
        let s = ((j + 0.5) * total) / chairs.length;
        let i = 0;
        while (i < run.length - 1 && s > lens[i]!) s -= lens[i++]!;
        const a = run[i]!;
        const phi = a.from + (a.dir * s) / a.r;
        const g = geos[a.k]!;
        const c = g.curveCentre!;
        const local = { x: c.x + a.r * Math.sin(phi), y: c.y - a.r * Math.cos(phi) };
        const world = toWorld(P[a.k]!, local);
        const cw = toWorld(P[a.k]!, c);
        const awayDeg = (Math.atan2(world.y - cw.y, world.x - cw.x) * 180) / Math.PI;
        const backWorld = a.outer ? awayDeg : awayDeg + 180;
        const owner = P[ch.k]!;
        const entry = out.get(ordered[ch.k]!.table_id)!;
        entry.seats[ch.seat] = toLocal(owner, world);
        entry.backs[ch.seat] = backWorld - owner.rot;
      });
    }
  }
  return out;
}

/** A piece's drawing with its chairs where the whole curve lays them (`serpentineUnitSeats`); as it was without them. */
export function withUnitSeats(geo: TableGeometry, seats: PieceSeats | null | undefined): TableGeometry {
  if (!seats || seats.seats.length !== geo.seats.length) return geo;
  return { ...geo, seats: seats.seats, seatBacks: seats.backs };
}

/**
 * 🐍 Every joined serpentine among `rows` (grouped by `link_group_id`), each piece where `poseOf` stands it: by piece id.
 * A piece of no joined serpentine, or of one whose pieces don't meet, is not in the map (it keeps its own chairs).
 */
export function serpentineSeatsOf<R extends SerpentineSeatPiece & { link_group_id?: string | null }>(
  rows: ReadonlyArray<R>,
  poseOf: (r: R) => PiecePose | null,
): Map<string, PieceSeats> {
  const groups = new Map<string, R[]>();
  for (const r of rows) if (r.link_group_id && shapeHintFor(r.table_type) === 'serpentine') groups.set(r.link_group_id, [...(groups.get(r.link_group_id) ?? []), r]);
  const out = new Map<string, PieceSeats>();
  for (const members of groups.values()) {
    const got = serpentineUnitSeats(members, poseOf);
    if (got) for (const [id, v] of got) out.set(id, v);
  }
  return out;
}

/**
 * 🐍 The same from the stored rows alone: each piece at its stored spot (percent of the room, read in metres —
 * `x_pos`/`y_pos`, `rotation_deg`, as `storedPoseM`). For the surfaces that draw from rows (the print, the preview).
 */
export function serpentineSeatsByPiece<
  R extends SerpentineSeatPiece & { link_group_id?: string | null; x_pos: number | string | null; y_pos: number | string | null; rotation_deg?: number | null },
>(rows: ReadonlyArray<R>, room: { w: number; d: number }): Map<string, PieceSeats> {
  return serpentineSeatsOf(rows, (r) => storedPoseM(r, room));
}
