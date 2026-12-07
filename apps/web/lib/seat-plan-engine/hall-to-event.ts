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
import { partSizeM } from '@/lib/floor-plan-row';
import { PART_DEFAULT_M } from '@/lib/seat-plan-part-size';
import type { FloorPlanRow } from '@/lib/seating';
import { roomBoxM, type TableType } from './geometry';
import { alongToAt, SHOP_WALL_TO_PLAN, type ShopAreaPlan } from './plan';
import {
  doorFrontRect,
  doorsClash,
  doorWidthM,
  floorDoorsOf,
  floorTunnelsOf,
  legacyDoorColumns,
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
