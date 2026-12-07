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
 * Pure: no request, no React. 🔒 lib/seat-plan-engine/a-hall-starts-the-floor.test.ts
 */
import { clampSeatsOfType } from '@/lib/seat-plan-square';
import { isDefaultTableLabel } from '@/lib/table-auto-name';
import type { TableType } from './geometry';
import { alongToAt, SHOP_WALL_TO_PLAN, venueEditorRows, type ShopAreaPlan } from './plan';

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

/** The `event_floor_plan` columns the hall sets — nothing else on the floor is touched. */
export type HallFloorFields = {
  venue_width_m: number | null;
  venue_length_m: number | null;
  entrance_enabled: boolean;
  entrance_x: number;
  entrance_y: number;
  service_entrance_enabled: boolean;
  service_entrance_x: number;
  service_entrance_y: number;
  doors: Array<{ id: string; kind: 'main' | 'service'; room: 'hall'; wall: string; at: number; width_m: null }>;
};

const LABEL_MAX = 64;
/** The floor's door list holds at most 40 (the column's CHECK, `VENUE_PART_MAX.doors`). */
const DOORS_MAX = 40;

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

/** The hall's room and doors as the event's floor: its size, its first Main and Service door as the entrance and the
 *  service door, and every door in the venue parts' list (one per wall spot). */
export function hallFloorForEvent(p: ShopAreaPlan): HallFloorFields {
  const { floorPlan } = venueEditorRows(p);
  const seen = new Set<string>();
  const doors: HallFloorFields['doors'] = [];
  for (const d of p.doors) {
    if (doors.length >= DOORS_MAX) break;
    const wall = SHOP_WALL_TO_PLAN[d.wall];
    const at = alongToAt(d.along);
    const spot = `${wall}:${at}`;
    if (seen.has(spot)) continue; // two doors stored on one spot are one door on the plan
    seen.add(spot);
    doors.push({ id: `hall-${d.id}`, kind: d.kind, room: 'hall', wall, at, width_m: null });
  }
  return {
    venue_width_m: floorPlan.venue_width_m,
    venue_length_m: floorPlan.venue_length_m,
    entrance_enabled: floorPlan.entrance_enabled,
    entrance_x: floorPlan.entrance_x,
    entrance_y: floorPlan.entrance_y,
    service_entrance_enabled: floorPlan.service_entrance_enabled,
    service_entrance_x: floorPlan.service_entrance_x,
    service_entrance_y: floorPlan.service_entrance_y,
    doors,
  };
}
