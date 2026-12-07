/**
 * 🏛 START FROM THIS HALL — the booked venue's hall, turned into an event's first floor (owner 7 Dec 2026, "Yes, build
 * it": *"a venue can create their floor plan templates… the vendors could also prefill the seatplan so the guests can
 * just fill up the chairs"*; the floor-start card already drew the button, `seat-floor-start.tsx`).
 *
 * The venue draws each hall once in Spaces (`vendor_units` / `vendor_unit_doors`, one `ShopAreaPlan` per hall). An
 * event that booked that hall starts its seat plan from it in one tap: every table at its spot and turn, the room's
 * size, and every door on its wall. The couple then only fills the chairs.
 *
 * A hall table keeps its chairs in the nearest couple table type that holds them:
 *   · Round      → Round 8 / 10 / 12
 *   · Long       → Long banquet 6 / 8 / 10, or Family head 12 / 14 / 16 when it has chairs at the ends or more chairs
 *   · Half-moon  → Round (the couple's editor has no half-moon booth; its chairs are kept)
 * A count above what the type seats is capped at the type's most (12 at a round).
 *
 * 🧱 WHAT THE COUPLE ALREADY DREW STAYS (7 Dec 2026, the seat-plan audit of #8849). The card shows on any floor with no
 * TABLE yet — which includes the Room step, where couples draw doors, tunnels and the foyer first. So the hall lands ON
 * their floor (`hallFloorForEvent(hall, before)`), never over it:
 *   · a door on the second room's walls (the foyer, `room: 'second'`) is theirs, not the hall's — it stays;
 *   · a hall door they drew where the venue has one IS that door: it keeps its id (its tunnel stays joined) and width;
 *   · a hall door the venue does not have is replaced by the venue's — and the couple is TOLD, never left to find out;
 *   · a tunnel follows the editor's own write rule (`venuePartsFrom`): one whose Main door is gone goes with it — told;
 *   · a hall with no size, or no doors, writes no size and no door list: never a null or an empty list over theirs;
 *   · the venue's built-in STAGE (`space_details.fixed`, read from its floor plan) stands against its wall, as the
 *     venue's own review drew it (`drawPlan`, lib/floor-plan-read.ts), and each built-in BAR arrives as a booth — on a
 *     free spot of its wall or a side wall, never on the stage, in a doorway or on another bar; with none free it is
 *     left out and the couple is told.
 *
 * Pure: no request, no React. 🔒 lib/seat-plan-engine/a-hall-starts-the-floor.test.ts
 */
import { clampSeatsOfType } from '@/lib/seat-plan-square';
import { isDefaultTableLabel } from '@/lib/table-auto-name';
import { floorPlanRowFrom, partSizeM, seatPlanSettingsFrom } from '@/lib/floor-plan-row';
import { parseRestoreSeats, type RestoreSeat } from '@/lib/seat-plan-scope';
import { PART_DEFAULT_M } from '@/lib/seat-plan-part-size';
import type { EventTableRow, FloorPlanRow, SeatAssignmentRow } from '@/lib/seating';
import { roomBoxM, shapeHintFor, TABLE_TYPE_CATALOG, type TableType } from './geometry';
import { alongToAt, SHOP_WALL_TO_PLAN, type ShopAreaPlan } from './plan';
import {
  doorFrontRect,
  doorsClash,
  doorWidthM,
  floorDoorsOf,
  floorTunnelsOf,
  legacyDoorColumns,
  venuePartsFrom,
  tunnelRect,
  VENUE_PART_MAX,
  venueRoomsOf,
  wallLengthM,
  type RectM,
  type Tunnel,
  type VenueDoor,
  type VenueRooms,
} from './venue-parts';
import type { PlanWall } from './walls';

/** One `event_tables` row to insert (the event id is added by the writer). */
export type HallTableInsert = {
  table_label: string;
  label_is_auto: boolean;
  table_type: TableType;
  capacity: number;
  sort_order: number;
  x_pos: number | null;
  y_pos: number | null;
  rotation_deg: number;
};

/**
 * A fixed thing the venue read into the hall from its floor plan — `space_details.fixed`, cleaned by lib/spaces.ts
 * `cleanDetails` (`FixedThingSaved`). Written here structurally so the engine imports nothing from the supplier's storage.
 * Metres; `w` runs along its wall, `l` away from it; a size or a wall that was not read is absent.
 */
export type HallFixedThing = { kind: 'pillar' | 'stage' | 'bar'; w?: number; l?: number; wall?: 'front' | 'back' | 'left' | 'right' };

/** The hall as "Start from this hall" reads it: its Spaces drawing, plus the fixed things its floor plan named. */
export type HallPlan = ShopAreaPlan & { fixed?: ReadonlyArray<HallFixedThing> };

/** The couple's floor as it stands before the hall comes in (`fetchFloorPlanMeasured`): what it keeps, and must not wipe. */
export type FloorBeforeHall = Pick<
  FloorPlanRow,
  | 'venue_width_m'
  | 'venue_length_m'
  | 'doors'
  | 'tunnels'
  | 'entrance_enabled'
  | 'entrance_x'
  | 'entrance_y'
  | 'entrance_kind'
  | 'entrance_depth_m'
  | 'entrance_width_m'
  | 'service_entrance_enabled'
  | 'service_entrance_x'
  | 'service_entrance_y'
  | 'service_entrance_width_m'
  | 'stage_x'
  | 'stage_y'
  | 'stage_w'
  | 'stage_h'
  | 'cocktail_enabled'
  | 'cocktail_x'
  | 'cocktail_y'
  | 'cocktail_w'
  | 'cocktail_h'
>;

/** A door / a tunnel as the floor row stores it (the editor's `venuePartsPostFields` shape). */
type StoredDoor = { id: string; kind: 'main' | 'service'; room: 'hall' | 'second'; wall: PlanWall; at: number; width_m: number | null };
type StoredTunnel = { id: string; door_id: string; side: 'in' | 'out'; width_m: number; length_m: number };

/** The `event_floor_plan` columns the hall sets — ONLY these; a column the hall has nothing for is left as the couple had it. */
export type HallFloorFields = Partial<ReturnType<typeof legacyDoorColumns>> & {
  venue_width_m?: number;
  venue_length_m?: number;
  doors?: StoredDoor[];
  tunnels?: StoredTunnel[];
  stage_x?: number;
  stage_y?: number;
  stage_w?: number;
  stage_h?: number;
};

/** The name a venue's built-in bar wears as a booth (`FIXED_WORDS.bar`, lib/floor-plan-read.ts). Also how a second press
 *  knows the bar is already on the floor. */
export const HALL_BAR_LABEL = 'Built-in bar';
/** The booth kind a built-in bar arrives as — one name, so the writer's "already there" count reads the same word. */
export const HALL_BAR_BOOTH_TYPE = 'mobile_bar' as const;

/** One built-in bar as an `event_floor_booths` row (the event id and order are added by the writer). */
export type HallBarBooth = {
  booth_type: typeof HALL_BAR_BOOTH_TYPE;
  label: string;
  x_pos: number;
  y_pos: number;
  zone: 'reception';
  /** Metres left → right and top → bottom on the plan (a booth never turns). */
  width_m: number | null;
  length_m: number | null;
};

/** What the hall does to the couple's floor: the columns to write, the bars to add, and what of theirs it replaced. */
export type HallOntoFloor = {
  floor: HallFloorFields;
  bars: HallBarBooth[];
  replaced: { doors: number; tunnels: number };
  /** Built-in bars with no free spot on the hall's walls (every spot on a stage, a doorway or another bar): left out,
   *  and counted so "Start from this hall" says so (`hallToldWords`' `barsNotAdded`) — never stood on the stage. */
  barsLeftOut: number;
};

const LABEL_MAX = 64;
/** The floor's door list holds at most 40 (the column's CHECK, `VENUE_PART_MAX.doors`). */
const DOORS_MAX = VENUE_PART_MAX.doors;

/** The couple table type that holds a hall table's chairs. */
export function hallTableType(shape: string, chairs: number, chairsAtEnds: boolean): TableType {
  if (shape === 'long') {
    if (!chairsAtEnds && chairs <= 6) return 'long_banquet_6';
    if (!chairsAtEnds && chairs <= 8) return 'long_banquet_8';
    if (!chairsAtEnds && chairs <= 10) return 'long_banquet_10';
    if (chairs <= 12) return 'family_head_12';
    if (chairs <= 14) return 'family_head_14';
    return 'family_head_16';
  }
  // Round and half-moon.
  if (chairs <= 8) return 'round_8';
  if (chairs <= 10) return 'round_10';
  return 'round_12';
}

/** The hall's tables as the event's first tables: at the venue's spot and turn, in the venue's order. */
export function hallTablesForEvent(p: ShopAreaPlan): HallTableInsert[] {
  return p.tables.map((t, i) => {
    const type = hallTableType(t.shape, t.chairs, t.chairsAtEnds);
    const label = (t.label ?? '').trim().slice(0, LABEL_MAX) || `Table ${i + 1}`;
    const place = t.x !== null && t.y !== null && Number.isFinite(t.x) && Number.isFinite(t.y);
    return {
      table_label: label,
      label_is_auto: isDefaultTableLabel(label),
      table_type: type,
      capacity: clampSeatsOfType(type, t.chairs),
      sort_order: i,
      x_pos: place ? t.x : null,
      y_pos: place ? t.y : null,
      rotation_deg: Math.round(Number.isFinite(t.rotationDeg) ? t.rotationDeg : 0),
    };
  });
}

/** The hall's own doors on the plan: one per wall spot (two stored on one spot are one door), the list's cap at most. */
function hallDoorsOf(p: ShopAreaPlan): VenueDoor[] {
  const seen = new Set<string>();
  const doors: VenueDoor[] = [];
  for (const d of p.doors) {
    if (doors.length >= DOORS_MAX) break;
    const wall = SHOP_WALL_TO_PLAN[d.wall];
    const at = alongToAt(d.along);
    const spot = `${wall}:${at}`;
    if (seen.has(spot)) continue; // two doors stored on one spot are one door on the plan
    seen.add(spot);
    doors.push({ id: `hall-${d.id}`, kind: d.kind, room: 'hall', wall, at, widthM: null });
  }
  return doors;
}

/** Two doors of one room and one wall whose openings meet: the couple's door and the venue's are the same door. */
function doorsMeet(rooms: VenueRooms, a: VenueDoor, b: VenueDoor): boolean {
  if (a.room !== b.room || a.wall !== b.wall) return false;
  const len = wallLengthM(rooms, a);
  const span = (d: VenueDoor) => [(d.at / 100) * len - doorWidthM(d) / 2, (d.at / 100) * len + doorWidthM(d) / 2] as const;
  const [a0, a1] = span(a);
  const [b0, b1] = span(b);
  return a0 < b1 && b0 < a1;
}

const storedDoor = (d: VenueDoor): StoredDoor => ({ id: d.id, kind: d.kind, room: d.room, wall: d.wall, at: d.at, width_m: d.widthM });
const storedTunnel = (t: Tunnel): StoredTunnel => ({ id: t.id, door_id: t.doorId, side: t.side, width_m: t.widthM, length_m: t.lengthM });
const pct1 = (v: number) => Math.round(v * 1000) / 10;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * A box against one wall of the room, as the venue's own floor-plan review draws a stage or a bar (`drawPlan`,
 * lib/floor-plan-read.ts): at most 80 % of the wall long and 30 % of the room deep, its middle `at` percent along the
 * wall (kept whole inside it). Returns the centre and size in percent of the hall canvas, its metres left → right
 * (`wM`) and top → bottom (`lM`), and the box itself in metres from the hall's top-left corner (`m`).
 */
function againstWall(box: { w: number; d: number }, wall: PlanWall, lenM: number, depM: number, at: number) {
  const side = wall === 'left' || wall === 'right';
  const along = side ? box.d : box.w;
  const across = side ? box.w : box.d;
  const len = Math.min(along * 0.8, lenM);
  const dep = Math.min(across * 0.3, depM);
  const c = clamp((at / 100) * along, len / 2, along - len / 2);
  const cx = wall === 'left' ? dep / 2 : wall === 'right' ? box.w - dep / 2 : c;
  const cy = wall === 'top' ? dep / 2 : wall === 'bottom' ? box.d - dep / 2 : c;
  const wM = side ? dep : len;
  const lM = side ? len : dep;
  const m: RectM = { x: cx - wM / 2, y: cy - lM / 2, w: wM, h: lM };
  return { x: pct1(cx / box.w), y: pct1(cy / box.d), w: pct1(wM / box.w), h: pct1(lM / box.d), wM, lM, m };
}

/** Two boxes in metres that overlap (touching is not overlapping). */
const rectsMeet = (a: RectM, b: RectM) =>
  a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;

/** Where a built-in bar may stand: its own wall first, then the hall's side walls (never the front, where guests come in
 *  — unless the venue read it there). On each, the storage's three spots: middle, right, left. */
const BAR_SPOTS = [50, 80, 20] as const;
const barWalls = (wall: PlanWall): PlanWall[] => [wall, ...(['left', 'right'] as const).filter((w) => w !== wall)];

/** The wall a fixed thing stands on: the one the plan named, else the back wall (where the review draws it). */
const wallOf = (f: HallFixedThing): PlanWall => SHOP_WALL_TO_PLAN[f.wall ?? 'back'];

/**
 * The hall onto the couple's floor: its size, its doors and its stage as `event_floor_plan` columns, its built-in bars
 * as booths, and a count of what of theirs it replaced (said back to them by `hallToldWords`). Only the columns the hall
 * has something for are set — see the file header for what stays.
 */
export function hallFloorForEvent(p: HallPlan, before: FloorBeforeHall): HallOntoFloor {
  const floor: HallFloorFields = {};
  const replaced = { doors: 0, tunnels: 0 };

  // The room: the hall's size — or, for a hall drawn with no size, the couple's own, untouched (never written null).
  if (p.room && p.room.widthM > 0 && p.room.lengthM > 0) {
    floor.venue_width_m = p.room.widthM;
    floor.venue_length_m = p.room.lengthM;
  }
  const size = { venue_width_m: floor.venue_width_m ?? before.venue_width_m, venue_length_m: floor.venue_length_m ?? before.venue_length_m };
  const rooms = venueRoomsOf({
    ...size,
    cocktail_enabled: before.cocktail_enabled,
    cocktail_x: before.cocktail_x,
    cocktail_y: before.cocktail_y,
    cocktail_w: before.cocktail_w,
    cocktail_h: before.cocktail_h,
  });

  // The doors: the venue's hall doors, the couple's doors where they meet them, and the couple's foyer doors. A hall the
  // venue drew with no doors writes no door list at all (the couple's stay, tunnels and all).
  // `onFloor` is what stands in the room once the hall is in — where a built-in bar must not go.
  const onFloor: { doors: VenueDoor[]; tunnels: Tunnel[] } = { doors: floorDoorsOf(before), tunnels: floorTunnelsOf(before) };
  const venue = hallDoorsOf(p);
  if (venue.length > 0) {
    const theirs = floorDoorsOf(before);
    const theirHall = theirs.filter((d) => d.room === 'hall');
    const match = new Map<number, VenueDoor>();
    const taken = new Set<string>();
    // 1 · a door the couple kept from an earlier start is the venue's own door (same id), wherever it was moved;
    venue.forEach((v, i) => {
      const d = theirHall.find((t) => t.id === v.id);
      if (d) {
        match.set(i, d);
        taken.add(d.id);
      }
    });
    // 2 · else a door they drew whose opening meets the venue's, the nearest first.
    venue.forEach((v, i) => {
      if (match.has(i)) return;
      const d = theirHall
        .filter((t) => !taken.has(t.id) && doorsMeet(rooms, t, v))
        .sort((a, b) => Math.abs(a.at - v.at) - Math.abs(b.at - v.at))[0];
      if (d) {
        match.set(i, d);
        taken.add(d.id);
      }
    });
    replaced.doors = theirHall.length - taken.size;
    // The venue's door at the venue's spot and of the venue's kind — under the couple's id (its tunnel stays joined),
    // at the couple's width unless that width now runs into a corner or the next door.
    const list: VenueDoor[] = venue.map((v, i) => {
      const d = match.get(i);
      return d ? { ...v, id: d.id, widthM: d.widthM } : v;
    });
    for (let i = 0; i < list.length; i++) {
      const d = list[i]!;
      if (d.widthM !== null && doorsClash(rooms, list, d)) list[i] = { ...d, widthM: null };
    }
    const ids = new Set(list.map((d) => d.id));
    const foyer = theirs.filter((d) => d.room === 'second');
    for (const d of foyer) {
      if (ids.has(d.id) || list.length >= VENUE_PART_MAX.doors) {
        replaced.doors += 1;
        continue;
      }
      ids.add(d.id);
      list.push(d);
    }
    // The tunnel rule of `venuePartsFrom`: a tunnel stays joined to a Main door; one whose door is gone (or is a
    // Service door now) goes with it.
    const mains = new Set(list.filter((d) => d.kind === 'main').map((d) => d.id));
    const tunnels = floorTunnelsOf(before);
    const stay = tunnels.filter((t) => mains.has(t.doorId));
    replaced.tunnels = tunnels.length - stay.length;
    floor.doors = list.map(storedDoor);
    floor.tunnels = stay.map(storedTunnel);
    onFloor.doors = list;
    onFloor.tunnels = stay;
    // The legacy Entrance / Service columns follow the list (the editor's own write, `legacyDoorColumns`) — so an
    // Entrance that was a Walk-through is no longer one once its tunnel is gone.
    Object.assign(floor, legacyDoorColumns(list, stay));
  }

  // The stage: against its wall, at the size the venue read — or, read with no size, at the couple's own stage's size
  // (in metres of THEIR room — its percents were of the room they drew, not the hall's), its long side along that wall.
  // A hall with no built-in stage leaves the couple's stage where they put it.
  const box = roomBoxM(size);
  const taken: RectM[] = [];
  const stage = (p.fixed ?? []).find((f) => f.kind === 'stage');
  if (stage) {
    const ownBox = roomBoxM(before);
    const ownW = (before.stage_w / 100) * ownBox.w;
    const ownL = (before.stage_h / 100) * ownBox.d;
    const r = againstWall(box, wallOf(stage), stage.w ?? Math.max(ownW, ownL), stage.l ?? Math.min(ownW, ownL), 50);
    floor.stage_x = clamp(r.x, 0, 100);
    floor.stage_y = clamp(r.y, 0, 100);
    floor.stage_w = clamp(r.w, 2, 100);
    floor.stage_h = clamp(r.h, 2, 100);
    taken.push(r.m);
  } else {
    // Their own stage stays, at its percents of the room as it now stands.
    const w = (before.stage_w / 100) * box.w;
    const h = (before.stage_h / 100) * box.d;
    taken.push({ x: (before.stage_x / 100) * box.w - w / 2, y: (before.stage_y / 100) * box.d - h / 2, w, h });
  }
  // Every doorway of the hall keeps its keep-clear box (`doorFrontRect` — a kitchen door too), and a tunnel its floor.
  for (const d of onFloor.doors) {
    if (d.room !== 'hall') continue;
    const r = doorFrontRect(rooms, d);
    if (r) taken.push(r);
  }
  const doorById = new Map(onFloor.doors.map((d) => [d.id, d]));
  for (const t of onFloor.tunnels) {
    const d = doorById.get(t.doorId);
    const r = d ? tunnelRect(rooms, d, t) : null;
    if (r) taken.push(r);
  }

  // Each built-in bar: a booth against its wall, at the size read (else a booth's own footprint, along the wall), on the
  // first spot — middle, right, left (the storage's `along`) of its wall, then of the side walls — that no stage,
  // doorway, tunnel or other bar takes. With no free spot it is LEFT OUT and counted: never stood on the stage or in
  // a door (the old fallback put it back in the middle — on any stage longer than about half its wall).
  const footprint = PART_DEFAULT_M.booth;
  const bars: HallBarBooth[] = [];
  let barsLeftOut = 0;
  for (const f of p.fixed ?? []) {
    if (f.kind !== 'bar') continue;
    let spot: ReturnType<typeof againstWall> | null = null;
    for (const wall of barWalls(wallOf(f))) {
      for (const at of BAR_SPOTS) {
        const c = againstWall(box, wall, f.w ?? footprint.w, f.l ?? footprint.l ?? footprint.w, at);
        if (taken.every((t) => !rectsMeet(c.m, t))) {
          spot = c;
          break;
        }
      }
      if (spot) break;
    }
    if (!spot) {
      barsLeftOut += 1;
      continue;
    }
    taken.push(spot.m);
    bars.push({ booth_type: HALL_BAR_BOOTH_TYPE, label: HALL_BAR_LABEL, x_pos: spot.x, y_pos: spot.y, zone: 'reception', width_m: partSizeM(spot.wM), length_m: partSizeM(spot.lM) });
  }

  return { floor, bars, replaced, barsLeftOut };
}

/**
 * What "Start from this hall" says back about the couple's own drawing it replaced — appended to "Grand Ballroom is in ·
 * 6 tables placed" — or null when nothing of theirs went. A tunnel or a door never disappears in silence.
 */
export function hallToldWords(t: { doors: number; tunnels: number; barsNotAdded: number }): string | null {
  const out: string[] = [];
  if (t.doors > 0) out.push(`the venue’s doors replaced ${t.doors} ${t.doors === 1 ? 'door' : 'doors'} you drew`);
  if (t.tunnels > 0) {
    out.push(t.tunnels === 1 ? 'a tunnel you drew lost its Main door, so it was removed' : `${t.tunnels} tunnels you drew lost their Main door, so they were removed`);
  }
  if (t.barsNotAdded > 0) {
    out.push(t.barsNotAdded === 1 ? 'the venue’s built-in bar could not be added' : `${t.barsNotAdded} of the venue’s built-in bars could not be added`);
  }
  return out.length > 0 ? out.join(' · ') : null;
}

// ── ↩ PUT THE VENUE'S LAYOUT BACK ───────────────────────────────────────────────────────────────────────────────────

/**
 * ↩ "PUT THE VENUE'S LAYOUT BACK" — the approved drawing of 20 Nov 2026 (specs
 * `prototypes/guests_redesign_2026-11-20/guests_redesign_2026-11-20_fable.html`, § 10 "Tables that line up", approved
 * *"Yes, your picks"*): *"'Put the venue's layout back' is a new line in ⋯, with Undo, for when a hand-changed floor
 * goes wrong."* "Start from this hall" only ever starts an EMPTY floor (changelog.d/hall-start-keeps-the-room.md, "Not
 * here: … 'Put the venue's layout back' for a floor that already has tables"); this is the floor that already has them.
 *
 * The venue's own tables go back to the venue's spot, turn, shape and chairs — and the hall's room, doors and stage come
 * back as "Start from this hall" brings them (`hallFloorForEvent`, the same merge). The floor is never wiped and drawn
 * again:
 *   · a table of the couple's that IS one of the venue's keeps its id, its name, its kind and its people. It is found
 *     by its name first ("Table 3" is the venue's Table 3), then, for the venue's tables still without one, in plan
 *     order — a round table for a round one, a long table for a long one;
 *   · a venue table with no partner on the floor (the couple removed it) comes back, empty;
 *   · what the couple made themselves STAYS as it is — round two's pick 3, *"tables you placed by hand never move"*,
 *     and pick 4, *"you may move, add and remove tables"*: a table the venue does not have, a joined set or serpentine
 *     (its pieces are one table they built, never pulled apart) and the sweetheart table. A joined set or the
 *     sweetheart table that wears a venue table's name holds that venue table's place (it is never added twice);
 *   · nobody is moved to another table. Where the venue's table has fewer chairs than the couple gave it, a guest in a
 *     chair it does not have takes a free chair at the SAME table (`reseat`), while one is left; only the real surplus
 *     — more guests than the venue's table seats — loses a seat (`unseat`). The writer names them before anything is
 *     written, and refuses whole on a locked seat (or a seat at a locked table) that would come off or change chair.
 *
 * Pure. 🔒 lib/seat-plan-engine/the-venue-layout-comes-back.test.ts
 */
/** One of the couple's tables as the put back reads it (`fetchTables`). */
export type FloorTable = Pick<
  EventTableRow,
  'table_id' | 'table_label' | 'table_type' | 'capacity' | 'sort_order' | 'x_pos' | 'y_pos' | 'rotation_deg' | 'removed_seats' | 'link_group_id' | 'locked'
>;
/** A seat as it stands (`fetchAssignments`). */
export type FloorSeat = Pick<SeatAssignmentRow, 'guest_id' | 'table_id' | 'seat_number' | 'locked' | 'placed_by' | 'placed_at'>;
/** Where a table stands and what it is — what the put back sets, and what its Undo sets back. */
export type TableShapeAt = {
  table_type: TableType;
  capacity: number;
  x_pos: number | null;
  y_pos: number | null;
  rotation_deg: number;
  removed_seats: number[];
};
export type LayoutBack = {
  /** Each of the couple's tables that goes back to a venue table — only those that change. */
  moves: { tableId: string; label: string; was: TableShapeAt; to: TableShapeAt }[];
  /** The venue's tables with no partner on the floor: they come back, empty. */
  add: HallTableInsert[];
  /** The couple's own tables that stay as they are, one name per table (a joined set counts once). */
  kept: string[];
  /** The seats that come off: more guests than the venue's table seats. Nobody else is unseated. */
  unseat: RestoreSeat[];
  /** The guests who stay at their table but take a free chair there: the venue's table does not have the one they sat in. */
  reseat: LayoutReseat[];
  /** Every one of the couple's tables now standing at a venue table's spot — moved or already there. The editor drops
   *  any unsaved spot it drew for these, so a table dragged and not yet saved is not left where the venue's is not. */
  placed: LayoutBackSpot[];
};

/** A guest who keeps their table and takes another chair at it — `was` their chair, `to` the free one they take. */
export type LayoutReseat = { guest_id: string; table_id: string; was: number; to: number };

const nameKey = (s: string | null | undefined) => (s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
/** A table the couple built that the put back never reshapes: a joined set, a serpentine (one piece of 5 seats or fewer
 *  is unlinked — `serpentinePiecesFor` — and is still theirs), or the sweetheart table. */
const theirsAsBuilt = (t: FloorTable) => {
  const hint = shapeHintFor(t.table_type);
  return (t.link_group_id ?? null) !== null || hint === 'serpentine' || hint === 'sweetheart';
};
/** Round for round, long for long — the only two kinds a venue's hall draws (`hallTableType`). */
function tableFamily(type: TableType): 'round' | 'long' | null {
  const hint = shapeHintFor(type);
  return hint === 'round' ? 'round' : hint === 'long_banquet' || hint === 'family_head' ? 'long' : null;
}
const turnOf = (deg: number | null | undefined) => (((Math.round(Number(deg) || 0) % 360) + 360) % 360);
const shapeAtOf = (t: FloorTable): TableShapeAt => ({
  table_type: t.table_type,
  capacity: t.capacity,
  x_pos: t.x_pos,
  y_pos: t.y_pos,
  rotation_deg: turnOf(t.rotation_deg),
  removed_seats: [...(t.removed_seats ?? [])],
});
const sameShapeAt = (a: TableShapeAt, b: TableShapeAt) =>
  a.table_type === b.table_type &&
  a.capacity === b.capacity &&
  a.x_pos === b.x_pos &&
  a.y_pos === b.y_pos &&
  turnOf(a.rotation_deg) === turnOf(b.rotation_deg) &&
  [...a.removed_seats].sort().join() === [...b.removed_seats].sort().join();
const restoreOf = (a: FloorSeat): RestoreSeat => ({
  guest_id: a.guest_id,
  table_id: a.table_id,
  seat_number: a.seat_number ?? null,
  locked: a.locked === true,
  placed_by: a.placed_by ?? null,
  placed_at: a.placed_at ?? null,
});

/**
 * The seats of a table that goes to `cap` chairs (and no chair taken away — the venue's table has every one):
 *   · a guest in a chair it still has stays in it;
 *   · a guest with no chair named keeps their place while the table has room (as before — they hold no chair it lacks);
 *   · a guest in a chair it does NOT have takes the lowest free chair at the same table (`moved`), while room is left;
 *   · only the real surplus — more guests than `cap` — comes off (`off`).
 * So `off` and `moved` are each a part of what a plain "every chair it lacks comes off" took: nobody loses a seat who
 * could have stayed at their own table (Cale-Ice Table 24, 12 → 10 chairs with one of 0–9 free: one moves, one is off).
 */
function seatsAtFewerChairs(here: readonly FloorSeat[], cap: number): { off: FloorSeat[]; moved: LayoutReseat[] } {
  const has = (n: number | null): n is number => n !== null && n >= 0 && n < cap;
  const taken = new Set<number>();
  for (const a of here) if (has(a.seat_number)) taken.add(a.seat_number);
  const free = Array.from({ length: Math.max(0, cap) }, (_, i) => i).filter((i) => !taken.has(i));
  let room = cap - here.filter((a) => has(a.seat_number)).length;
  const off: FloorSeat[] = [];
  for (const a of here) {
    if (a.seat_number !== null) continue;
    if (room > 0) room -= 1;
    else off.push(a);
  }
  const moved: LayoutReseat[] = [];
  const beyond = here.filter((a) => a.seat_number !== null && !has(a.seat_number)).sort((a, b) => (a.seat_number ?? 0) - (b.seat_number ?? 0));
  for (const a of beyond) {
    const to = free[moved.length];
    if (room > 0 && to !== undefined && a.seat_number !== null) {
      room -= 1;
      moved.push({ guest_id: a.guest_id, table_id: a.table_id, was: a.seat_number, to });
    } else off.push(a);
  }
  return { off, moved };
}

/** The put back of the venue's tables onto the couple's floor — see the block above. */
export function hallLayoutBack(hall: readonly HallTableInsert[], tables: readonly FloorTable[], seats: readonly FloorSeat[]): LayoutBack {
  const order = [...tables].sort((a, b) => a.sort_order - b.sort_order || a.table_id.localeCompare(b.table_id));
  const used = new Set<string>();
  const partner: (FloorTable | null)[] = hall.map(() => null);
  const take = (i: number, t: FloorTable | undefined) => {
    if (!t) return;
    partner[i] = t;
    used.add(t.table_id);
  };
  // 1 · by name: the venue's "Table 3" is the couple's "Table 3" (the name "Start from this hall" gave it).
  hall.forEach((h, i) => take(i, order.find((t) => !used.has(t.table_id) && nameKey(t.table_label) === nameKey(h.table_label))));
  // 2 · the rest, in plan order — a round for a round, a long table for a long one; never one the couple built.
  hall.forEach((h, i) => {
    if (partner[i]) return;
    const family = tableFamily(h.table_type);
    take(i, order.find((t) => !used.has(t.table_id) && !theirsAsBuilt(t) && family !== null && tableFamily(t.table_type) === family));
  });

  const moves: LayoutBack['moves'] = [];
  const add: HallTableInsert[] = [];
  const unseat: RestoreSeat[] = [];
  const reseat: LayoutReseat[] = [];
  const placed: LayoutBackSpot[] = [];
  hall.forEach((h, i) => {
    const t = partner[i];
    if (!t) {
      add.push(h);
      return;
    }
    if (theirsAsBuilt(t)) return; // holds this venue table's place, as they built it
    const to: TableShapeAt = { table_type: h.table_type, capacity: h.capacity, x_pos: h.x_pos, y_pos: h.y_pos, rotation_deg: turnOf(h.rotation_deg), removed_seats: [] };
    placed.push({ tableId: t.table_id, x: to.x_pos, y: to.y_pos });
    const was = shapeAtOf(t);
    if (sameShapeAt(was, to)) return;
    moves.push({ tableId: t.table_id, label: t.table_label, was, to });
    const fit = seatsAtFewerChairs(seats.filter((a) => a.table_id === t.table_id), to.capacity);
    unseat.push(...fit.off.map(restoreOf));
    reseat.push(...fit.moved);
  });
  const keptUnits = new Map<string, string>();
  for (const t of order) {
    if (used.has(t.table_id) && !theirsAsBuilt(t)) continue;
    const unit = t.link_group_id ?? t.table_id;
    if (!keptUnits.has(unit)) keptUnits.set(unit, t.table_label);
  }
  return { moves, add, kept: [...keptUnits.values()], unseat, reseat, placed };
}

/** Every `event_floor_plan` column the hall may set (`HallFloorFields`) — the only ones the put back's Undo writes back. */
export const HALL_FLOOR_COLUMNS = [
  'venue_width_m',
  'venue_length_m',
  'doors',
  'tunnels',
  'stage_x',
  'stage_y',
  'stage_w',
  'stage_h',
  'entrance_enabled',
  'entrance_x',
  'entrance_y',
  'entrance_kind',
  'entrance_depth_m',
  'entrance_width_m',
  'service_entrance_enabled',
  'service_entrance_x',
  'service_entrance_y',
  'service_entrance_width_m',
] as const;
type HallFloorColumn = (typeof HALL_FLOOR_COLUMNS)[number];
const isListColumn = (k: string) => k === 'doors' || k === 'tunnels';

/**
 * The floor columns the hall wrote, AS THEY WERE — each as the editor's Save posts it (a string, '' for empty, a list as
 * JSON; null for a door or tunnel list never saved), so the Undo reads them back through the Save's own parsers
 * (`floorFromBefore`) and never writes a value no Save could.
 */
export function floorBeforeOf(written: HallFloorFields, before: FloorBeforeHall): Partial<Record<HallFloorColumn, string | null>> {
  const out: Partial<Record<HallFloorColumn, string | null>> = {};
  for (const k of HALL_FLOOR_COLUMNS) {
    if (!(k in written)) continue;
    const v = (before as Record<string, unknown>)[k];
    out[k] = v === null || v === undefined ? (isListColumn(k) ? null : '') : typeof v === 'object' ? JSON.stringify(v) : String(v);
  }
  return out;
}

/** The Undo's floor: what `floorBeforeOf` kept, read through the Save's parsers — the hall's columns only, nothing else. */
export function floorFromBefore(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const keys = HALL_FLOOR_COLUMNS.filter((k) => k in src);
  const sent = new Set<string>(keys);
  const get = (k: string) => (sent.has(k) && typeof src[k] === 'string' ? (src[k] as string) : null);
  const row = floorPlanRowFrom(get) as Record<string, unknown>;
  const widths = seatPlanSettingsFrom(get) as Record<string, unknown>;
  const lists = venuePartsFrom((k) => (isListColumn(k) ? get(k) : null));
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    if (isListColumn(k)) out[k] = typeof src[k] === 'string' ? (lists[k] ?? null) : null;
    else if (k === 'entrance_width_m' || k === 'service_entrance_width_m') out[k] = widths[k] ?? null;
    else out[k] = row[k];
  }
  return out;
}

/** Two stored values the same, whatever order a JSON column keeps its keys in. */
function sameStored(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) return (a ?? null) === (b ?? null);
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameStored(x, b[i]));
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a as object).sort();
    const kb = Object.keys(b as object).sort();
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && sameStored((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
  }
  return typeof a === 'number' || typeof b === 'number' ? Number(a) === Number(b) : false;
}
/** Whether the hall's columns change anything on the couple's floor. */
export function floorChangedBy(written: HallFloorFields, before: FloorBeforeHall): boolean {
  return Object.entries(written).some(([k, v]) => !sameStored(v, (before as Record<string, unknown>)[k]));
}

/** What the editor holds to take the put back back, and sends again on Undo (`parseLayoutBackUndo`). */
export type LayoutBackUndo = {
  /** Each table it moved, as it was. */
  tables: ({ table_id: string } & TableShapeAt)[];
  /** The venue's tables it brought back — the Undo removes them. */
  added: string[];
  /** The seats it took off — the Undo puts them back. */
  seats: RestoreSeat[];
  /** The guests it gave a free chair at their own table — the Undo puts each back in the chair they had (`reseatsBack`). */
  reseat: LayoutReseat[];
  /** The hall's floor columns as they were (`floorBeforeOf`). */
  floor: Record<string, string | null>;
  /** The built-in bars it added — the Undo removes them. */
  bars: string[];
};

const VALID_TABLE_TYPES: ReadonlySet<string> = new Set(TABLE_TYPE_CATALOG.map((t) => t.type));
const idOf = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 && v.length <= 64 ? v : null);
const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => idOf(x) !== null).slice(0, 400) : []);

/**
 * The Undo as the browser sends it back — only a claim, so every field is read again: a table with an unknown kind or
 * no id is dropped, chairs are held to what its kind seats, a place to the board's band (`updateTablePosition`'s), a
 * turn to 0–359. The writer still scopes every write to the event.
 */
export function parseLayoutBackUndo(raw: unknown): LayoutBackUndo | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const u = raw as Record<string, unknown>;
  const place = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, -300, 900) : null);
  const tables: LayoutBackUndo['tables'] = [];
  for (const r of Array.isArray(u.tables) ? u.tables.slice(0, 400) : []) {
    if (!r || typeof r !== 'object') continue;
    const x = r as Record<string, unknown>;
    if (typeof x.table_id !== 'string' || x.table_id.length === 0 || typeof x.table_type !== 'string' || !VALID_TABLE_TYPES.has(x.table_type)) continue;
    const type = x.table_type as TableType;
    const removed = Array.isArray(x.removed_seats) ? x.removed_seats.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 64) : [];
    tables.push({
      table_id: x.table_id,
      table_type: type,
      capacity: clampSeatsOfType(type, Number(x.capacity)),
      x_pos: place(x.x_pos),
      y_pos: place(x.y_pos),
      rotation_deg: turnOf(x.rotation_deg as number),
      removed_seats: [...new Set(removed)],
    });
  }
  const floor: Record<string, string | null> = {};
  if (u.floor && typeof u.floor === 'object' && !Array.isArray(u.floor)) {
    for (const k of HALL_FLOOR_COLUMNS) {
      const v = (u.floor as Record<string, unknown>)[k];
      if (typeof v === 'string' || v === null) floor[k] = v;
    }
  }
  const chair = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 10000 ? v : null);
  const reseat: LayoutReseat[] = [];
  for (const r of Array.isArray(u.reseat) ? u.reseat.slice(0, 2000) : []) {
    if (!r || typeof r !== 'object') continue;
    const x = r as Record<string, unknown>;
    const guest = idOf(x.guest_id);
    const tableId = idOf(x.table_id);
    const was = chair(x.was);
    const to = chair(x.to);
    if (guest === null || tableId === null || was === null || to === null) continue;
    reseat.push({ guest_id: guest, table_id: tableId, was, to });
  }
  return { tables, added: ids(u.added), seats: parseRestoreSeats(Array.isArray(u.seats) ? u.seats.slice(0, 2000) : []), reseat, floor, bars: ids(u.bars) };
}

/**
 * The guests the Undo puts back in the chair they had: each one still in the free chair the put back gave them, whose
 * own chair nobody else holds now. One moved since (another chair, another table, no seat) is left where they are — the
 * Undo never takes what came since.
 */
export function reseatsBack(reseat: readonly LayoutReseat[], seatsNow: readonly FloorSeat[]): LayoutReseat[] {
  const at = (tableId: string, n: number) => seatsNow.find((a) => a.table_id === tableId && a.seat_number === n);
  return reseat.filter((r) => {
    if (at(r.table_id, r.to)?.guest_id !== r.guest_id) return false;
    const other = at(r.table_id, r.was);
    return !other || other.guest_id === r.guest_id;
  });
}
/**
 * 🛡 THE UNDO NEVER TAKES WHAT CAME SINCE (the draft's Undo rule, `buildSeatingDraft`): it is refused — nothing written —
 * when someone now sits at a table it would remove (its seat would go with it), or in a chair a moved table would not
 * have once it is set back (fewer chairs, or a chair the couple had taken away), or when a table it set back or brought
 * back has since been joined to another (the set they built would be pulled apart), or a table it brought back has
 * since been locked, or a guest it gave a free chair has since been locked to it (a hand never moves a pinned guest).
 * A table it only set back is NOT asked for its lock: the put back does not ask it either (a table's lock is auto
 * arrange's rule — `event_tables.locked`), so it may have been locked before, and its lock says nothing about since.
 * A guest it gave a free chair counts in the chair they go back to (`reseatsBack`). Returns why, or null.
 */
export function layoutUndoBlocked(
  undo: LayoutBackUndo,
  seatsNow: readonly FloorSeat[],
  tablesNow: readonly Pick<FloorTable, 'table_id' | 'link_group_id' | 'locked'>[],
): string | null {
  const added = new Set(undo.added);
  if (seatsNow.some((a) => added.has(a.table_id))) return 'Someone has a seat at a table the venue’s layout brought back, so the layout stays. Nothing changed.';
  const touched = new Set([...undo.added, ...undo.tables.map((t) => t.table_id)]);
  if (tablesNow.some((t) => touched.has(t.table_id) && ((t.link_group_id ?? null) !== null || (added.has(t.table_id) && t.locked === true)))) {
    return 'A table the venue’s layout set has been joined or locked since, so the layout stays. Nothing changed.';
  }
  const goBack = new Map(reseatsBack(undo.reseat, seatsNow).map((r) => [r.guest_id, r.was]));
  if (seatsNow.some((a) => goBack.has(a.guest_id) && a.locked === true)) {
    return 'A guest the venue’s layout gave a free chair has been locked to it since, so the layout stays. Nothing changed.';
  }
  const seats = seatsNow.map((a) => ({ ...a, seat_number: goBack.get(a.guest_id) ?? a.seat_number }));
  for (const t of undo.tables) {
    const here = seats.filter((a) => a.table_id === t.table_id);
    const gone = new Set(t.removed_seats);
    const room = t.capacity - gone.size;
    if (here.length > room || here.some((a) => a.seat_number !== null && (a.seat_number >= t.capacity || gone.has(a.seat_number)))) {
      return 'Someone has a seat that a table would lose if it went back, so the layout stays. Nothing changed.';
    }
  }
  return null;
}

/**
 * The one line the put back says (one toast, with Undo): what came back, what stayed, who took a free chair at their
 * own table, who lost a seat, the built-in bars it added — or that the floor already is the venue's. `told` (a door it
 * replaced, a bar that could not be added) is said either way.
 */
export function layoutBackWords(
  hallName: string,
  b: { moved: number; added: number; kept: number; reseated: number; unseated: number; bars: number; floor: boolean; told: string | null },
): string {
  const out: string[] = [];
  if (b.moved === 0 && b.added === 0 && !b.floor && b.unseated === 0 && b.bars === 0) out.push(`Your floor already has ${hallName}’s layout`);
  else {
    out.push(`${hallName}’s layout is back`);
    if (b.moved > 0) out.push(`${b.moved} ${b.moved === 1 ? 'table' : 'tables'} at the venue’s spot`);
    if (b.added > 0) out.push(`${b.added} brought back`);
    if (b.bars > 0) out.push(`${b.bars} built-in ${b.bars === 1 ? 'bar' : 'bars'} added`);
    if (b.kept > 0) out.push(`${b.kept} of yours stay${b.kept === 1 ? 's' : ''} where ${b.kept === 1 ? 'it is' : 'they are'}`);
    if (b.reseated > 0) out.push(`${b.reseated} ${b.reseated === 1 ? 'guest' : 'guests'} moved to a free chair at the same table`);
    if (b.unseated > 0) out.push(`${b.unseated} ${b.unseated === 1 ? 'guest' : 'guests'} lost a seat`);
  }
  if (b.told) out.push(b.told);
  return out.join(' · ');
}

/** A table's place as the put back (or its Undo) left it — the editor drops any unsaved spot for these tables. */
export type LayoutBackSpot = { tableId: string; x: number | null; y: number | null };
/** Who would lose a seat — named before anything is written. */
export type LayoutBackAsk = { guestId: string; name: string; tableId: string; table: string }[];
/**
 * What the put back answers (inside `createTable`'s hall answer). Lives here, not in the actions file, because the editor
 * never imports `../actions` (it would shadow its own writes by name).
 */
export type LayoutBackAnswer =
  /** Nothing written: these guests would lose their seat (the venue's table has fewer chairs) — the editor asks first. */
  | { ask: LayoutBackAsk }
  /** Put back: the one line, the Undo (null = nothing changed), and where each moved table now stands. */
  | { done: { words: string; undo: LayoutBackUndo | null; at: LayoutBackSpot[] } }
  /** Undone: the one line, and where each table stands again. */
  | { undone: { words: string; at: LayoutBackSpot[] } };

/** The ask's first line: how many lose a seat, and why — before the list of their names. */
export function layoutBackAskWords(n: number): string {
  return `${n} ${n === 1 ? 'guest loses a seat' : 'guests lose a seat'} — the venue’s ${n === 1 ? 'table has' : 'tables have'} fewer chairs:`;
}
