/**
 * lib/seat-plan-engine/geometry.ts — 🪑 TABLES AND SEATS, AND THE ROOM THEY STAND IN.
 *
 * MOVED here, byte for byte, from `lib/seating.ts` (2026-11-20) so the couple's Seat plan and a supplier's Spaces
 * floor plan draw from ONE file (DECISION_LOG 2026-11-20, "ONE SEAT-PLAN ENGINE FOR THE COUPLE AND THE SUPPLIER.
 * ONLY WHO FILLS A SEAT DIFFERS" · owner: "the need to run the same logic and code"). `lib/seating.ts` re-exports
 * every name below, so its ~60 importers did not change.
 *
 * The coordinate contract this obeys is written at the top of `lib/seating.ts` (Seat-plan coordinate contract v2):
 * percent of the room box, top-left origin, rotation clockwise in the y-down plan.
 *
 * Pure: no React, no Supabase, no import at all. 🔒 lib/seat-plan-engine/engine.test.ts
 */

// Catalog locked 2026-05-09 (CLAUDE.md decision log § "0008 Seating Chart
// table catalog locked at 13 entries" + same-day "0008 serpentine geometry
// locked" refinement). Realigned 2026-05-22 from the 2026-05-13 drift —
// see migration 20260603200000_iteration_0008_seating_catalog_realignment.sql.
export type TableType =
  | 'round_8'
  | 'round_10'
  | 'round_12'
  | 'long_banquet_6'
  | 'long_banquet_8'
  | 'long_banquet_10'
  | 'family_head_12'
  | 'family_head_14'
  | 'family_head_16'
  | 'sweetheart_2'
  | 'serpentine'
  // 🟦 Owner 2 Dec 2026 ("Yes, both"), migration 20271374645024: chairs on four sides, 4–12 seats.
  | 'square';

export type TableShapeHint =
  | 'round'
  | 'square'
  | 'long_banquet'
  | 'family_head'
  | 'sweetheart'
  | 'serpentine';

export const TABLE_TYPE_CATALOG: ReadonlyArray<{
  type: TableType;
  label: string;
  defaultCapacity: number;
  shapeHint: TableShapeHint;
}> = [
  { type: 'round_8', label: 'Round (8 seats)', defaultCapacity: 8, shapeHint: 'round' },
  { type: 'round_10', label: 'Round (10 seats)', defaultCapacity: 10, shapeHint: 'round' },
  { type: 'round_12', label: 'Round (12 seats)', defaultCapacity: 12, shapeHint: 'round' },
  { type: 'square', label: 'Square (8 seats)', defaultCapacity: 8, shapeHint: 'square' },
  { type: 'long_banquet_6', label: 'Long banquet (6 seats)', defaultCapacity: 6, shapeHint: 'long_banquet' },
  { type: 'long_banquet_8', label: 'Long banquet (8 seats)', defaultCapacity: 8, shapeHint: 'long_banquet' },
  { type: 'long_banquet_10', label: 'Long banquet (10 seats)', defaultCapacity: 10, shapeHint: 'long_banquet' },
  { type: 'family_head_12', label: 'Family head (12 seats)', defaultCapacity: 12, shapeHint: 'family_head' },
  { type: 'family_head_14', label: 'Family head (14 seats)', defaultCapacity: 14, shapeHint: 'family_head' },
  { type: 'family_head_16', label: 'Family head (16 seats)', defaultCapacity: 16, shapeHint: 'family_head' },
  { type: 'sweetheart_2', label: 'Sweetheart (2 seats)', defaultCapacity: 2, shapeHint: 'sweetheart' },
  // One quarter-donut wedge, up to 5 seats (≤3 outer · ≤2 inner). Chain + rotate
  // several to build an S / circle / oval (2026-05-09 lock, single-wedge model).
  { type: 'serpentine', label: 'Serpentine (curved · grows as you add seats)', defaultCapacity: 5, shapeHint: 'serpentine' },
];

export const TABLE_TYPE_LABEL: Record<TableType, string> = Object.fromEntries(
  TABLE_TYPE_CATALOG.map((t) => [t.type, t.label]),
) as Record<TableType, string>;

/** The shape alone — "Round", "Long banquet" — for a table that is already placed: its own seat count is beside it
 *  (the stepper, "3/3 seats"), so the type's default "(10 seats)" on a 4-seat table was a second, wrong number
 *  (walkthrough PR #8695, 3 Dec). The picker's options keep the full label: there it names what a new pick gives. */
export const TABLE_SHAPE_WORD: Record<TableType, string> = Object.fromEntries(
  TABLE_TYPE_CATALOG.map((t) => [t.type, t.label.replace(/\s*\(.*\)$/, '')]),
) as Record<TableType, string>;

/** 🟦 A square table seats 4 to 12 (the catalogue rule, migration 20271374645024). */
export const SQUARE_SEATS = { min: 4, max: 12 } as const;

/**
 * 🟦 How a square table's chairs split over its four sides — evenly, the extras on the top and bottom first, then the
 * right and left (6 → 2·1·2·1). Returned in ring order, clockwise from the top: [top, right, bottom, left]. ONE rule,
 * read by the 2D plan (`tableGeometry`) and the 3D room (`chairLocalPositions`), so both draw the same table.
 */
export function squareSideCounts(capacity: number): [number, number, number, number] {
  const n = Math.max(1, Math.round(capacity));
  const base = Math.floor(n / 4);
  const extra = n % 4;
  // extras go to: top, bottom, right, left
  const top = base + (extra >= 1 ? 1 : 0);
  const bottom = base + (extra >= 2 ? 1 : 0);
  const right = base + (extra >= 3 ? 1 : 0);
  return [top, right, bottom, base];
}

// Default placement for a table that hasn't been positioned yet — shared by
// the editor, the PDF export and the day-of map so an un-arranged layout looks
// the same everywhere.
//   spread=true  (free / no room size): FIXED comfortable spacing, so adding
//     more grows the board outward (positions can exceed 100%); the editor
//     auto-fits and the fixed-frame renderers fit via fitFloorTransform.
//   spread=false (inside a defined room): pack within the walls (0–100%).
export const FREE_GRID_SPACING = 48;
export function defaultTablePosition(
  index: number,
  total: number,
  spread: boolean,
): { x: number; y: number } {
  if (spread) {
    const cols = Math.max(3, Math.ceil(Math.sqrt(total * 1.4)));
    return {
      x: 16 + (index % cols) * FREE_GRID_SPACING,
      y: 20 + Math.floor(index / cols) * FREE_GRID_SPACING,
    };
  }
  const cols = Math.max(2, Math.ceil(Math.sqrt(total)));
  const rows = Math.max(1, Math.ceil(total / cols));
  return {
    x: ((index % cols) + 0.5) / cols * 100,
    y: 22 + (Math.floor(index / cols) + 0.5) / rows * 70,
  };
}

// Fixed-frame renderers (PDF export, day-of "find my table" map) draw table
// positions as 0–100% of their box. The free auto-grow board in the editor can
// place tables BEYOND 0–100 (it grows as tables are added and uses zoom/pan).
// This returns a transform that fits such a spread layout back into the 0–100
// box (uniform scale, centred) so those renderers show it correctly — and is a
// NO-OP when everything is already within bounds, so existing layouts are
// unchanged.
export function fitFloorTransform(
  points: ReadonlyArray<{ x: number; y: number }>,
  pad = 6,
): (x: number, y: number) => { x: number; y: number } {
  const identity = (x: number, y: number) => ({ x, y });
  if (points.length === 0) return identity;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  // Already comfortably inside the box → leave it exactly as-is.
  if (minX >= -2 && minY >= -2 && maxX <= 102 && maxY <= 102) return identity;
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const avail = 100 - 2 * pad;
  const scale = avail / Math.max(w, h); // uniform → preserve the layout's aspect
  const offX = pad + (avail - w * scale) / 2 - minX * scale;
  const offY = pad + (avail - h * scale) / 2 - minY * scale;
  return (x: number, y: number) => ({ x: x * scale + offX, y: y * scale + offY });
}

export function shapeHintFor(type: TableType): TableShapeHint {
  return TABLE_TYPE_CATALOG.find((t) => t.type === type)?.shapeHint ?? 'round';
}

// ---------------------------------------------------------------------------
// Chair-level geometry (iteration 0008 "Chair-level interaction" — the
// per-seat circles around each table that were deferred in the 2026-05-13
// MVP). Returns center-origin pixel offsets so the editor can absolutely
// position each chair around the table hub. Pure + deterministic so the
// canvas and the print-pack renderer share one source of truth.
//
// Shapes: round (chair ring) · sweetheart (couple side-by-side on one edge) ·
// long_banquet / family_head (chairs along both long edges) · serpentine (the
// 2026-05-09 quarter-donut-wedge S-curve — a wavy `outline` ribbon with chairs
// on its concave inner + convex outer edges, ~2 inner : 4 outer per segment).
// ---------------------------------------------------------------------------

export const CHAIR_PX = 40;

export type SeatSlot = { x: number; y: number };

export type TableGeometry = {
  box: { w: number; h: number };
  hub: { w: number; h: number; radius: number; shape: 'round' | 'rect' | 'pill' | 'ribbon' };
  seats: SeatSlot[];
  // Closed polygon (center-origin px) for a shape a circle/rectangle can't
  // express — the serpentine ribbon. Renderers fill + stroke this instead of the
  // hub box when present. Omitted for the simple shapes.
  outline?: SeatSlot[];
  /** 🪑 The serpentine's centre of curvature (centre-origin px): its outer chairs face away from it, its inner chairs
   *  towards it. Omitted for the simple shapes. Read by `chairBackDeg`. */
  curveCentre?: SeatSlot;
  /** 🐍 Each chair's back, in the table's own degrees, where a joined serpentine lays its chairs along the whole curve
   *  (`serpentineUnitSeats`): a chair may stand on the next piece's arc, so its back is not read off this piece's centre. */
  seatBacks?: number[];
};

/**
 * 🪑 ONE CHAIR, SEEN FROM ABOVE (the 2 Dec 2026 drawing, `prototypes/seat_plan_simple_2026-12-02`): a 0.42 × 0.38 m
 * seat with 0.09 m corners, and a 0.42 × 0.1 m back on the side AWAY from the table. In metres, so the 2D plan, the
 * style pictures and the 3D room (whose chair box is the same 0.42 m, `lib/seating-3d.ts`) read one chair.
 */
export const CHAIR_M = { seatW: 0.42, seatD: 0.38, seatR: 0.09, backD: 0.1, backR: 0.05 } as const;
/** The chair's drawn box, in metres: the seat and its back fit inside it, centred on the chair's spot (`CHAIR_PX`). */
export const CHAIR_BOX_M = 0.56;

/**
 * 📏 THE ONE SCALE (owner 5 Dec 2026, *"is the consistency of the tables correct? they seem not of the same
 * proportion"*): metres per geometry px, read from the one chair — its drawn box `CHAIR_BOX_M` over `CHAIR_PX`
 * (0.014 m a px). Every table of every type and every seat count, a venue's own shapes, the print and the 3D room draw at
 * this ONE scale, so a chair is one size everywhere and every top comes out at its real size. (It replaced a fixed
 * footprint per type, `TABLE_FOOTPRINT_M`, that stretched each table to fit: a chair came out 0.39 m on a serpentine and
 * 1.49 m on a family-head made with 4.) 🔒 lib/seat-plan-engine/the-tables-share-one-scale.test.ts
 */
export const M_PER_PX = CHAIR_BOX_M / CHAIR_PX;

/** 🪑 How deep a straight top is, px at `M_PER_PX`: a banquet 0.76 m, a family-head 0.9 m, a sweetheart 0.59 m — the
 *  real tops, so a chair's length never reads deeper than the table it faces. */
export const TOP_DEPTH_PX = { banquet: 54, family_head: 64, sweetheart: 42 } as const;

/**
 * 🪑 Which way a chair's back points, in plan degrees (0 = +x, clockwise in the y-down plan), in the table's own
 * unrotated frame — add the table's rotation to place it. Round: straight out from the centre. Serpentine: away from
 * the curve's centre on the outside, towards it on the inside. Every straight-edged table: square to the edge the
 * chair stands at.
 */
export function chairBackDeg(geo: TableGeometry, seat: SeatSlot): number {
  const deg = (r: number) => (r * 180) / Math.PI;
  if (geo.seatBacks) {
    const i = geo.seats.indexOf(seat);
    if (i >= 0 && Number.isFinite(geo.seatBacks[i])) return geo.seatBacks[i]!;
  }
  if (geo.hub.shape === 'round') return deg(Math.atan2(seat.y, seat.x));
  if (geo.curveCentre) {
    const c = geo.curveCentre;
    const out = deg(Math.atan2(seat.y - c.y, seat.x - c.x));
    const r = Math.hypot(seat.x - c.x, seat.y - c.y);
    // the band's middle radius: a chair inside it sits on the concave side and turns its back to the centre
    return r < SERP_MID_R ? out + 180 : out;
  }
  if (Math.abs(seat.x) > geo.hub.w / 2) return seat.x > 0 ? 0 : 180;
  return seat.y > 0 ? 90 : -90;
}

/** The serpentine band's middle radius (between its inner 80 and outer 120), px. */
const SERP_MID_R = 100;

// Rotate a center-origin point by `deg` (seat-space is y-down, so +deg reads as
// clockwise on screen). Used by the editor + PDF to orient a table — the key to
// connecting wedges/banquets edge-to-edge into custom patterns.
export function rotatePoint(p: SeatSlot, deg: number): SeatSlot {
  if (!deg) return p;
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

// Seats the couple deleted (e.g. to clear a connection edge). Returns the valid
// subset as a Set for O(1) skip checks; ignores out-of-range indices.
export function removedSeatSet(removedSeats: number[] | null | undefined, capacity: number): Set<number> {
  const out = new Set<number>();
  for (const i of removedSeats ?? []) if (Number.isInteger(i) && i >= 0 && i < capacity) out.add(i);
  return out;
}

// Occupiable seats = capacity minus deleted chairs.
export function effectiveCapacity(capacity: number, removedSeats: number[] | null | undefined): number {
  return capacity - removedSeatSet(removedSeats, capacity).size;
}


/** 🪑 Which side a serpentine's chairs sit on (`event_tables.serpentine_sides`, owner GO 3 Dec 2026): one side, facing
 *  the room (the default), or both sides, face to face. */
export type SerpentineSides = 'one' | 'both';

/** A stored side, read safely: anything but 'both' is one side (the column's default). */
export function parseSerpentineSides(v: unknown): SerpentineSides {
  return v === 'both' ? 'both' : 'one';
}

/** One serpentine piece seats up to 5 on one side (the shipped wedge; the drawing's "5 a piece"). */
export const SERPENTINE_PIECE_SEATS = 5;

/** Seats one serpentine piece holds: 5 on one side, 6 on both (5 outside + 1 inside; the inside curve is short). */
export function serpentineSeatsPerPiece(sides: SerpentineSides = 'one'): number {
  return SERPENTINE_PIECE_SEATS + (sides === 'both' ? 1 : 0);
}

/**
 * 🪑 HOW ONE SERPENTINE PIECE'S CHAIRS SPLIT, [outer arc, inner arc] (2 Dec 2026 drawing, DECISION_LOG ruling 5). One
 * side: all on the outer arc, facing the room, up to 5. Both sides (face to face): one chair on the inside of the curve
 * once the piece has two, the rest outside, up to 5 + 1. ONE rule for the 2D plan, the print and the 3D room.
 */
export function serpentineChairSplit(capacity: number, sides: SerpentineSides = 'one'): [number, number] {
  const cap = Math.max(1, Math.min(serpentineSeatsPerPiece(sides), Math.round(capacity) || 1));
  const inner = sides === 'both' && cap >= 2 ? 1 : 0;
  return [cap - inner, inner];
}

export function tableGeometry(
  shape: TableShapeHint,
  capacity: number,
  // `even` = this table is part of a LINKED serpentine chain → space its chairs
  // at uniform density across the sweep so they flow continuously across a
  // junction (mirrors the 3D lab's serpentineChairs even mode). Standalone
  // tables keep the endpoint+inset spread. No effect on non-serpentine shapes.
  even = false,
  // 🪑 A serpentine's side(s) (`serpentine_sides`); every other shape ignores it.
  sides: SerpentineSides = 'one',
): TableGeometry {
  const n = Math.max(1, capacity);

  // Round → chairs evenly around a circle.
  if (shape === 'round') {
    const hubR = Math.round(28 + n * 2.3);
    const seatR = hubR + 32;
    const seats: SeatSlot[] = [];
    for (let i = 0; i < n; i++) {
      const theta = (-90 + (360 / n) * i) * (Math.PI / 180);
      seats.push({ x: Math.cos(theta) * seatR, y: Math.sin(theta) * seatR });
    }
    const reach = seatR + CHAIR_PX / 2 + 8;
    return {
      box: { w: reach * 2, h: reach * 2 },
      hub: { w: hubR * 2, h: hubR * 2, radius: hubR, shape: 'round' },
      seats,
    };
  }

  // Sweetheart → the couple sit SIDE BY SIDE on one side of a small table
  // (facing the room), not opposite each other. Up to 2 chairs on the top edge.
  if (shape === 'sweetheart') {
    const seatGap = 46;
    const hubW = seatGap + 30;
    const hubH = TOP_DEPTH_PX.sweetheart;
    const seatY = -(hubH / 2 + 26); // both chairs above the table body
    const all: SeatSlot[] = [
      { x: -seatGap / 2, y: seatY },
      { x: seatGap / 2, y: seatY },
    ];
    const seats = all.slice(0, Math.min(n, 2));
    const halfW = Math.max(hubW / 2, seatGap / 2 + CHAIR_PX / 2) + 6;
    const halfH = Math.max(hubH / 2, Math.abs(seatY) + CHAIR_PX / 2 + 6);
    return {
      box: { w: halfW * 2, h: halfH * 2 },
      hub: { w: hubW, h: hubH, radius: hubH / 2, shape: 'pill' },
      seats,
    };
  }

  // Serpentine → ONE 104° curved piece (2026-05-09 lock), up to 5 chairs. 🪑 2 Dec 2026 drawing, ruling (5): the chairs
  // sit on ONE side, the convex OUTER arc, facing the room (`serpentineChairSplit`). A serpentine of many pieces is one
  // table that grows a piece every 5 seats (`lib/seat-plan-engine/sets.ts`).
  if (shape === 'serpentine') {
    const [outerN, innerN] = serpentineChairSplit(n, sides);

    const Ri = 80; // inner (concave) radius
    const Ro = 120; // outer (convex) radius
    const sweep = (104 * Math.PI) / 180; // total angular span of the wedge
    const chairGap = CHAIR_PX / 2 + 4;
    const Rco = Ro + chairGap; // outer chairs sit just beyond the convex edge
    const Rci = Ri - chairGap; // inner chairs sit just inside the concave edge

    // φ = 0 points straight up (−y); +φ sweeps to the right. Center of curvature
    // is below the wedge so it bulges upward (convex on top).
    const at = (r: number, phi: number): SeatSlot => ({ x: r * Math.sin(phi), y: -r * Math.cos(phi) });
    const along = (count: number, r: number, inset: number, evenFlag: boolean): SeatSlot[] => {
      const half = sweep / 2 - inset;
      const out: SeatSlot[] = [];
      for (let i = 0; i < count; i++) {
        // `even` (LINKED chain): slot-centre → uniform density across the sweep
        // so chairs flow one-spacing across a junction (no seam pile-up) and the
        // whole chain reads as one evenly-spaced banquet. Standalone: endpoint+
        // inset spread (end chairs hug the tips, seam stays chair-free).
        const phi = evenFlag
          ? -sweep / 2 + (sweep / count) * (i + 0.5)
          : count === 1
            ? 0
            : -half + (2 * half * i) / (count - 1);
        out.push(at(r, phi));
      }
      return out;
    };

    // Seat order: outer left→right, then inner left→right (stable seat_number map).
    // End insets keep the seam chair-free when wedges chain tip-to-tip: at a
    // joint the neighbouring wedges' chairs must clear each other (inner radius
    // is tight — 0.36 rad ≈ a chair-width gap across the seam; 0.32 crowded).
    const seats: SeatSlot[] = [
      ...along(outerN, Rco, 0.18, even),
      ...along(innerN, Rci, 0.36, even),
    ];
    // The footprint (box) is computed from the STANDALONE (widest) chair spread
    // so it stays even-invariant — the even chairs sit inside it. Keeps
    // footprintPx / snap tolerances / overlap checks consistent with the render,
    // regardless of link state.
    const boxSeats: SeatSlot[] = even
      ? [...along(outerN, Rco, 0.18, false), ...along(innerN, Rci, 0.36, false)]
      : seats;

    // Ribbon body: outer arc left→right, then inner arc right→left, closed.
    const STEP = sweep / 16;
    const outline: SeatSlot[] = [];
    for (let phi = -sweep / 2; phi <= sweep / 2 + 1e-9; phi += STEP) outline.push(at(Ro, phi));
    for (let phi = sweep / 2; phi >= -sweep / 2 - 1e-9; phi -= STEP) outline.push(at(Ri, phi));

    // Recenter on the band's bounding box so rotation pivots on the visual centre.
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of outline) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    const ox = (minX + maxX) / 2;
    const oy = (minY + maxY) / 2;
    const shift = (p: SeatSlot): SeatSlot => ({ x: p.x - ox, y: p.y - oy });
    const seatsC = seats.map(shift);
    const outlineC = outline.map(shift);

    const pad = CHAIR_PX / 2 + 6;
    let halfW = 0, halfH = 0;
    for (const p of [...boxSeats.map(shift), ...outlineC]) {
      halfW = Math.max(halfW, Math.abs(p.x));
      halfH = Math.max(halfH, Math.abs(p.y));
    }
    return {
      box: { w: (halfW + pad) * 2, h: (halfH + pad) * 2 },
      hub: { w: Ro - Ri + 18, h: maxY - minY, radius: 16, shape: 'ribbon' },
      seats: seatsC,
      outline: outlineC,
      curveCentre: shift({ x: 0, y: 0 }),
    };
  }

  // 🟦 Square → chairs on all four sides, spread evenly (`squareSideCounts`), numbered clockwise from the top-left.
  if (shape === 'square') {
    const gap = 40;
    const sides = squareSideCounts(n);
    const hub = Math.max(64, Math.max(...sides) * gap + 16); // 📏 at least 0.9 m at the one scale
    const off = hub / 2 + 26;
    const along = (count: number, i: number) => (count <= 1 ? 0 : -(hub - gap) / 2 + ((hub - gap) / (count - 1)) * i);
    const seats: SeatSlot[] = [];
    for (let i = 0; i < sides[0]; i++) seats.push({ x: along(sides[0], i), y: -off });
    for (let i = 0; i < sides[1]; i++) seats.push({ x: off, y: along(sides[1], i) });
    for (let i = 0; i < sides[2]; i++) seats.push({ x: -along(sides[2], i), y: off });
    for (let i = 0; i < sides[3]; i++) seats.push({ x: -off, y: -along(sides[3], i) });
    const reach = off + CHAIR_PX / 2 + 6;
    return {
      box: { w: reach * 2, h: reach * 2 },
      hub: { w: hub, h: hub, radius: 10, shape: 'rect' },
      seats,
    };
  }

  // long_banquet / family_head → chairs along the two long (top + bottom) edges.
  const wide = shape === 'family_head';
  const per = Math.ceil(n / 2);
  const gap = wide ? 44 : 40;
  const hubW = per * gap + 16;
  const hubH = wide ? TOP_DEPTH_PX.family_head : TOP_DEPTH_PX.banquet;
  const offsetY = hubH / 2 + 26;
  const seats: SeatSlot[] = [];
  for (let i = 0; i < n; i++) {
    const top = i < per;
    const idxInRow = top ? i : i - per;
    const countInRow = top ? per : n - per;
    const usableW = hubW - gap;
    const x = countInRow <= 1 ? 0 : -usableW / 2 + (usableW / (countInRow - 1)) * idxInRow;
    seats.push({ x, y: top ? -offsetY : offsetY });
  }
  return {
    box: { w: hubW + CHAIR_PX + 12, h: hubH + 2 * (26 + CHAIR_PX) },
    hub: { w: hubW, h: hubH, radius: 12, shape: 'rect' },
    seats,
  };
}

/** The free-board default room, in metres (MOVED here from seating-3d.ts). */
export const DEFAULT_ROOM_M = { w: 20, d: 30 } as const;

/** The room box (metres) — the coordinate DENOMINATOR (contract § 2). Venue dims
 *  when both set and > 0, else the default board. `isDefault` = the free board. */
export function roomBoxM(floor: {
  venue_width_m?: number | null;
  venue_length_m?: number | null;
}): { w: number; d: number; isDefault: boolean } {
  const w = floor.venue_width_m;
  const d = floor.venue_length_m;
  if (w != null && d != null && w > 0 && d > 0) return { w, d, isDefault: false };
  return { w: DEFAULT_ROOM_M.w, d: DEFAULT_ROOM_M.d, isDefault: true };
}

/** percent (0–100, top-left origin) → centred world metres (origin room centre).
 *  THE linear map (contract § 6). Returns {x, z} to match the 3D convention. */
export function pctToWorldM(
  xPct: number,
  yPct: number,
  room: { w: number; d: number },
): { x: number; z: number } {
  return { x: (xPct / 100 - 0.5) * room.w, z: (yPct / 100 - 0.5) * room.d };
}

/** The EXACT inverse of `pctToWorldM` (world metres → percent). */
export function worldToPctM(
  x: number,
  z: number,
  room: { w: number; d: number },
): { xPct: number; yPct: number } {
  return { xPct: (x / room.w + 0.5) * 100, yPct: (z / room.d + 0.5) * 100 };
}

/** The single rotation-conversion site (contract § 3): plan-view degrees
 *  (clockwise, y-down) → the 3D group's `rotation.y` (radians). */
export function rotationWorldY(deg: number): number {
  return (-deg * Math.PI) / 180;
}

/** A table's real width in metres, chairs included, at the one scale (`M_PER_PX`): it grows with its seats. */
export function tableFootprintM(type: TableType, capacity: number, sides: SerpentineSides = 'one'): number {
  return tableGeometry(shapeHintFor(type), Math.max(1, capacity), false, sides).box.w * M_PER_PX;
}

// ── Rows (the Auto-arrange grid) ─────────────────────────────────────────────
// The spacing `computeAutoLayout` (lib/seating.ts) has always used, lifted here so every row on either side — the
// couple's Auto-arrange, the supplier's Line up, and round two's grid when it lands (PR #8057) — spaces tables with
// the very same numbers. All percent of the room box.
/** Between two rows, front to back. */
export const ROW_GAP_PCT = 4;
/** Between two tables in one row. */
export const SLOT_GAP_PCT = 3;
/** Tables keep inside this band; the outer ring belongs to the booths. */
export const TABLE_BAND_PCT = { lo: 10, hi: 90 } as const;
