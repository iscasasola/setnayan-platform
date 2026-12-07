/**
 * 🔗 THE SUPPLIER'S SEAT PLAN, READ THROUGH THE ONE ENGINE (A7-16, final check 25 Nov 2026; DECISION_LOG 2026-11-20
 * "one seat-plan engine for the couple and the supplier"). The shape `get_vendor_seat_plan` sends, and the two readings
 * the supplier page draws from it: the engine's Plan (`planFromSeating`, drawn by `PlanPoster`) and the hosts' display
 * units (`groupTablesIntoUnits`). Pure — no client, no UI — so the claims are tested without rendering.
 */
import {
  danceRaiseOf,
  partShapeOf,
  planAspect,
  planFootprintM,
  planFromSeating,
  planRoomM,
  planTableGeometry,
  planTablePositions,
  roomBoxM,
  sectionBounds,
  tunnelRect,
  type PartShape,
  type TableType,
} from '@/lib/seat-plan-engine';
import { groupTablesIntoUnits } from '@/lib/seating';
import { savedVenueParts } from '@/lib/venue-parts-3d';
import {
  boothFootprintOf,
  cocktailFrameOf,
  cocktailPiecesOf,
  doorsDrawnOf,
  type CocktailDoor,
  type CocktailFrame,
  type CocktailPiece,
} from '@/lib/supplier-cocktail-room';

export type PlanTable = {
  table_id: string;
  label: string;
  table_type: string;
  capacity: number;
  x: number | null;
  y: number | null;
  rotation_deg: number;
  sort_order: number;
  seated: number;
  meal_counts: Record<string, number> | null;
  /** A7-17: the chairs the hosts removed (`get_vendor_seat_plan`, 20271363213887). Absent on an older read → none. */
  removed_seats?: number[] | null;
  /** A7-16: the hosts' join (`get_vendor_seat_plan`, 20271363442215). Absent on an older read → not joined. */
  link_group_id?: string | null;
  link_group_label?: string | null;
};

/**
 * 🔗 A7-16 · ONE SEAT-PLAN ENGINE (DECISION_LOG 2026-11-20). The supplier's tables, read the way the hosts' own plan reads
 * them: as display units (`groupTablesIntoUnits`, lib/seating.ts) — a joined set is ONE row under the group's name, its
 * seats the sum of each member's `effectiveCapacity` (A7-17: removed chairs never count).
 */
export function tableUnits(tables: PlanTable[]) {
  return groupTablesIntoUnits(
    tables.map((t) => ({
      table_id: t.table_id,
      table_label: t.label,
      // `table_type` is the `event_tables.table_type` enum, sent as text — always one of the engine's couple types.
      table_type: t.table_type as TableType,
      capacity: t.capacity,
      removed_seats: t.removed_seats ?? [],
      link_group_id: t.link_group_id ?? null,
      link_group_label: t.link_group_label ?? null,
      src: t,
    })),
  );
}

/** A7-17: the covers on a set of tables (their meal counts added up), or null when no meal counts were sent. */
export function mealsOf(tables: PlanTable[]): Record<string, number> | null {
  if (!tables.some((t) => t.meal_counts)) return null;
  const out: Record<string, number> = {};
  for (const t of tables) for (const [k, n] of Object.entries(t.meal_counts ?? {})) out[k] = (out[k] ?? 0) + n;
  return out;
}

/**
 * 🔗 A7-16: the supplier's picture is the hosts' picture — the plan read through the engine (`planFromSeating`) and
 * drawn by the one `PlanPoster`: real table shapes and sizes, the hosts' removed chairs, a joined set's chairs spaced as
 * one chain, an unsized room as the engine's default room (`DEFAULT_ROOM_M`). A joined set carries the group's name on
 * its lead table. Only placed tables are drawn; the rows below say which are not placed yet.
 */
export function supplierPlanOf(plan: Plan) {
  const placed = plan.tables.filter((t) => t.x !== null && t.y !== null);
  const leads = new Set(tableUnits(placed).map((u) => u.lead.table_id));
  // 🏛 U12: a plan that saved its venue parts draws every door from its list (`supplierMapOf`), so the poster draws no
  // second, older Entrance / Service line on top — as the A3 prints its old Entrance only for a plan with no parts.
  const listed = venuePartsOfPlan(plan) !== null;
  return planFromSeating(
    placed.map((t) => ({
      table_id: t.table_id,
      table_label: t.link_group_id ? (leads.has(t.table_id) ? (t.link_group_label ?? t.label) : '') : t.label,
      table_type: t.table_type as TableType,
      capacity: t.capacity,
      x_pos: t.x,
      y_pos: t.y,
      rotation_deg: t.rotation_deg,
      removed_seats: t.removed_seats ?? [],
      link_group_id: t.link_group_id ?? null,
    })),
    {
      venue_width_m: plan.venue.width_m,
      venue_length_m: plan.venue.length_m,
      entrance_enabled: plan.entrance !== null && !listed,
      entrance_x: plan.entrance?.x ?? 50,
      entrance_y: plan.entrance?.y ?? 100,
      service_entrance_enabled: plan.service_entrance !== null && !listed,
      service_entrance_x: plan.service_entrance?.x ?? 50,
      service_entrance_y: plan.service_entrance?.y ?? 100,
    },
  );
}

/**
 * 🏛 U12 · THE VENUE PARTS ON THE SUPPLIER'S MAP (8 Dec 2026; drawing `seat_plan_venue_parts_2026-12-05`). The plan as
 * the floor row the A3 print and the 3D room read it from, so the parts go through the SAME reader
 * (`savedVenueParts` → `venuePartsStateOf`). Null for a plan that never saved a part, AND for an older read that sent
 * none of the fields — both draw exactly as before. Layout only: a free-standing piece is drawn, never a seat.
 */
function venuePartsOfPlan(plan: Plan) {
  return savedVenueParts({
    doors: plan.doors,
    tunnels: plan.tunnels,
    hall_sections: plan.hall_sections,
    standing_tables: plan.standing,
    trusses: plan.trusses,
    dance_shape: plan.dance?.shape ?? null,
    dance_raised: plan.dance?.raised ?? null,
    dance_height_m: plan.dance?.height_m ?? null,
    venue_width_m: plan.venue.width_m,
    venue_length_m: plan.venue.length_m,
    entrance_enabled: plan.entrance !== null,
    entrance_x: plan.entrance?.x ?? 50,
    entrance_y: plan.entrance?.y ?? 100,
    // The old Entrance as the couple set it — a Walk-through (a tunnel of its depth) or a door, at its own width — for
    // a plan that saved parts but never a door or tunnel list: the engine's readers draw it as the hosts' plan does.
    // An older read sent none: a door at the standard width, as before.
    entrance_kind: plan.entrance?.kind ?? 'door',
    entrance_depth_m: plan.entrance?.depth_m ?? 0,
    entrance_width_m: plan.entrance?.width_m ?? null,
    service_entrance_enabled: plan.service_entrance !== null,
    service_entrance_x: plan.service_entrance?.x ?? 50,
    service_entrance_y: plan.service_entrance?.y ?? 100,
    service_entrance_width_m: plan.service_entrance?.width_m ?? null,
    cocktail_enabled: plan.cocktail !== null,
    cocktail_x: plan.cocktail?.x,
    cocktail_y: plan.cocktail?.y,
    cocktail_w: plan.cocktail?.w,
    cocktail_h: plan.cocktail?.h,
  });
}

/** A rectangle in hall percent: its top-left corner and its size. */
export type PctRect = { x: number; y: number; w: number; h: number };

/** The six venue parts as the supplier's map draws them — every place and size in hall percent. */
export type SupplierVenueParts = {
  /** Every door, on its wall at its width (the supplier foyer's own door shape, `doorsDrawnOf`). */
  doors: CocktailDoor[];
  /** A covered walk from its door: its footprint, and which way it is walked (`x` across the page, `y` down it). */
  tunnels: Array<PctRect & { id: string; along: 'x' | 'y'; widthM: number; lengthM: number }>;
  /** Each section's name over its stretch of the hall; a line at each divider (dashed open, solid closed). */
  sections: Array<{ name: string; x0: number; x1: number }>;
  dividers: Array<{ id: string; at: number; open: boolean }>;
  /** Standing tables, coffee tables and loose chairs — each at its kind's size (`floorPieceOf`). Never a seat. */
  pieces: CocktailPiece[];
  /** The truss overhead: a frame, never a floor. */
  trusses: Array<PctRect & { id: string; widthM: number; lengthM: number }>;
};

/** The dance floor as drawn: a box (hall percent, top-left + size), round or not, flat or raised. */
export type SupplierDance = PctRect & { round: boolean; raiseM: number | null };

/** The supplier's map, read once: its frame (the hall and the foyer), the venue parts, the dance floor, the booths. */
export type SupplierMap = {
  frame: CocktailFrame;
  /** Null = the plan saved no part, or an older read sent none: the map draws exactly as before. */
  parts: SupplierVenueParts | null;
  dance: SupplierDance | null;
  /** Each booth's footprint by `object_id` — only for a read that sent its shape (an older read draws the pin alone). */
  booths: Record<string, { w: number; h: number; shape: PartShape }>;
};

/** The hall itself as a room box — the frame's start when the plan has no second room. */
const HALL_BOX = { x: 50, y: 50, w: 100, h: 100 };

/**
 * 🏛 U12 · THE SUPPLIER'S MAP DRAWS WHAT THE HOSTS' PLAN DRAWS (owner 5 Dec 2026, drawing
 * `seat_plan_venue_parts_2026-12-05`; the foyer, owner 6 Dec 2026). Pure. The parts come through the A3's and the 3D
 * room's own reader (`savedVenueParts`) and the engine's geometry (`tunnelRect`, `sectionBounds`, `danceRaiseOf`); the
 * doors, the free-standing pieces, the booths' footprints and the frame are the supplier foyer's own drawing
 * (`lib/supplier-cocktail-room.ts`, #8856). The frame is the hall AND the cocktail room — and every part, booth and
 * footprint that stands outside the hall — so a foyer booth (y past 100 %) is on the map, never clipped. Its shape is
 * the engine's room (`planAspect`: an unsized room is the default room, as the poster draws it).
 */
export function supplierMapOf(plan: Plan): SupplierMap {
  const saved = venuePartsOfPlan(plan);
  const box = roomBoxM({ venue_width_m: plan.venue.width_m, venue_length_m: plan.venue.length_m });
  const pctX = (m: number) => (m / box.w) * 100;
  const pctY = (m: number) => (m / box.d) * 100;

  let parts: SupplierVenueParts | null = null;
  if (saved) {
    const { parts: p, rooms } = saved;
    const byId = new Map(p.doors.map((d) => [d.id, d]));
    parts = {
      doors: doorsDrawnOf(p.doors, rooms),
      tunnels: p.tunnels.flatMap((t) => {
        const door = byId.get(t.doorId);
        const r = door ? tunnelRect(rooms, door, t) : null;
        if (!door || !r) return [];
        // It runs straight away from its door: across the page from a side wall, down it from a top / bottom wall.
        const along: 'x' | 'y' = door.wall === 'left' || door.wall === 'right' ? 'x' : 'y';
        return [{ id: t.id, x: pctX(r.x), y: pctY(r.y), w: pctX(r.w), h: pctY(r.h), along, widthM: t.widthM, lengthM: t.lengthM }];
      }),
      sections: sectionBounds(p.sections),
      dividers: p.sections.dividers.map((d) => ({ id: d.id, at: d.at, open: d.open })),
      pieces: cocktailPiecesOf(p.standing, plan.venue),
      trusses: p.trusses.map((t) => ({
        id: t.id,
        x: t.x - pctX(t.widthM) / 2,
        y: t.y - pctY(t.lengthM) / 2,
        w: pctX(t.widthM),
        h: pctY(t.lengthM),
        widthM: t.widthM,
        lengthM: t.lengthM,
      })),
    };
  }

  // 💃 Venue part 4, as the A3 prints it: a Round floor is a circle across its shorter side; Raised carries its height.
  let dance: SupplierDance | null = null;
  if (plan.dance) {
    const d = plan.dance;
    const round = partShapeOf(d.shape) === 'round';
    const acrossM = Math.min((d.w / 100) * box.w, (d.h / 100) * box.d);
    const w = round ? pctX(acrossM) : d.w;
    const h = round ? pctY(acrossM) : d.h;
    dance = { x: d.x - w / 2, y: d.y - h / 2, w, h, round, raiseM: danceRaiseOf({ dance_raised: d.raised ?? null, dance_height_m: d.height_m ?? null }) };
  }

  const booths: SupplierMap['booths'] = {};
  for (const o of plan.objects ?? []) {
    if (o.shape === undefined) continue;
    const fp = boothFootprintOf(o, plan.venue);
    if (fp) booths[o.object_id] = fp;
  }

  // Every point the map must hold: each booth and its footprint, and each part that can stand outside the hall.
  const corners = (r: PctRect) => [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
  ];
  const points: Array<{ x: number; y: number }> = [];
  for (const o of plan.objects ?? []) {
    const fp = booths[o.object_id];
    points.push({ x: o.x, y: o.y });
    if (fp) points.push(...corners({ x: o.x - fp.w / 2, y: o.y - fp.h / 2, w: fp.w, h: fp.h }));
  }
  if (parts) {
    for (const pc of parts.pieces) points.push(...corners({ x: pc.x - pc.w / 2, y: pc.y - pc.h / 2, w: pc.w, h: pc.h }));
    for (const t of parts.tunnels) points.push(...corners(t));
    for (const t of parts.trusses) points.push(...corners(t));
    for (const d of parts.doors) points.push({ x: d.x, y: d.y });
  }
  points.push(...tableReachOf(plan));
  const f = cocktailFrameOf({ venue: plan.venue, cocktail: plan.cocktail ?? HALL_BOX, points });
  const room = { widthM: plan.venue.width_m, depthM: plan.venue.length_m };
  const frame: CocktailFrame = { ...f, aspect: planAspect(room) * ((f.maxX - f.minX) / (f.maxY - f.minY)) };
  return { frame, parts, dance, booths };
}

/**
 * 🪑 Every placed table's reach, chairs included, as the poster draws it (its box at the one scale, turned by its
 * rotation): the two corners of the box that holds it, in hall percent. A free board may leave a table past the walls
 * (lib/seating.ts contract § 1: "Values may exceed 0–100"); the A3 print grows its drawn area for it, so the map does too.
 */
function tableReachOf(plan: Plan): Array<{ x: number; y: number }> {
  const drawn = supplierPlanOf(plan);
  const room = planRoomM(drawn.room);
  const at = planTablePositions(drawn.tables);
  return drawn.tables.flatMap((t, i) => {
    const g = planTableGeometry(t);
    const wM = planFootprintM(t);
    const hM = (wM * g.box.h) / g.box.w;
    const turn = ((t.rotationDeg ?? 0) * Math.PI) / 180;
    const cos = Math.abs(Math.cos(turn));
    const sin = Math.abs(Math.sin(turn));
    const halfX = ((wM * cos + hM * sin) / 2 / room.widthM) * 100;
    const halfY = ((wM * sin + hM * cos) / 2 / room.depthM) * 100;
    const p = at[i]!;
    return [
      { x: p.x - halfX, y: p.y - halfY },
      { x: p.x + halfX, y: p.y + halfY },
    ];
  });
}

export type PlanObject = {
  object_id: string;
  zone: 'reception' | 'cocktail';
  object_type: string;
  label: string;
  x: number;
  y: number;
  is_mine: boolean;
  vendor_name: string | null;
  /** 🏛 U12 (20271381303764): the booth's footprint — `rect` or `round` (round is one size across: `width_m`). Absent on
   *  an older read → the pin alone, as before. */
  shape?: string | null;
  width_m?: number | null;
  length_m?: number | null;
};

export type PlanCocktail = {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  venue: { width_m: number | null; length_m: number | null };
  window: { label: string; start_at: string | null; end_at: string | null } | null;
};

export type Plan = {
  published_at: string;
  venue: { width_m: number | null; length_m: number | null };
  stage: { x: number; y: number; w: number; h: number };
  dance: {
    x: number;
    y: number;
    w: number;
    h: number;
    /** 🏛 U12: `rect` | `round`, and a Raised floor with its height. Absent on an older read → a flat rectangle. */
    shape?: string | null;
    raised?: boolean | null;
    height_m?: number | null;
  } | null;
  /** 🏛 U12: the old Entrance's `kind` (door | tunnel), Walk-through `depth_m` and `width_m`; the Service door's
   *  `width_m`. Absent on an older read → a door at the standard width. */
  entrance: { x: number; y: number; kind?: string | null; depth_m?: number | null; width_m?: number | null } | null;
  service_entrance: { x: number; y: number; width_m?: number | null } | null;
  cocktail: PlanCocktail | null;
  dietary_included: boolean;
  tables: PlanTable[];
  objects: PlanObject[];
  /**
   * 🏛 U12 (`get_vendor_seat_plan`, 20271381303764): the venue parts as saved, read by the engine's own parsers — never
   * trusted as typed. `doors` / `tunnels` null = never saved (the old Entrance / Service are drawn, as before);
   * `standing` is the free-standing pieces (the key `get_vendor_cocktail_editor` sends). All absent on an older read.
   */
  doors?: unknown;
  tunnels?: unknown;
  hall_sections?: unknown;
  standing?: unknown;
  trusses?: unknown;
};
