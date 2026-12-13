import { DEFAULT_FLOOR_PLAN, solveAutoLayout, type EventTableRow, type FloorPlanRow } from '@/lib/seating';
import { M_PER_PX } from '@/lib/seat-plan-engine/geometry';
import { rowGeometry } from '@/lib/seat-plan-engine/plan';


/**
 * 🏛 `&parts=now|proposed` — THE SIX VENUE PARTS ON A CALE-ICE-LIKE ROOM (drawing `seat_plan_venue_parts_2026-12-05`,
 * sample "hall 54 × 18, foyer 54 × 8"). Lab sample data only (`app/dev/**`): `now` is the room as the plan maker drew
 * it before the parts (one Entrance with a Walk-through, one Service door, a flat rectangle dance floor); `proposed` is
 * the same room with its doors, the Quezon sections, a tunnel, standing tables in the Foyer, a round raised dance floor
 * and the truss. The shipped editor reads both through the engine (`venuePartsStateOf`), as it reads a real plan.
 */
export type LabVenueParts = 'now' | 'proposed' | 'cale';

const FOYER_D = 8;
const HALL_D = 18;

const ROOM: Partial<FloorPlanRow> = {
  venue_width_m: 54,
  venue_length_m: HALL_D,
  // The Foyer, docked under the hall's front (bottom) wall: percent of the hall, like every part.
  cocktail_enabled: true,
  cocktail_label: 'Foyer',
  cocktail_linked: false,
  cocktail_x: 50,
  cocktail_y: 100 + (FOYER_D / 2 / HALL_D) * 100,
  cocktail_w: 100,
  cocktail_h: (FOYER_D / HALL_D) * 100,
  stage_x: 50,
  stage_y: 8,
  stage_w: (10 / 54) * 100,
  stage_h: (3 / HALL_D) * 100,
  dance_enabled: true,
  dance_x: 50,
  dance_y: 40,
  dance_w: (8 / 54) * 100,
  dance_h: (8 / HALL_D) * 100,
};

/**
 * 🚇 `&parts=cale` — THE OWNER'S HALL as the 8 Dec 2026 report gives it (lab sample data): Quezon Ballroom 42.93 × 14.70 m,
 * the Foyer 43 × 7 m docked under its front wall, 12 doors, the stage, a raised round dance floor, the truss, standing
 * pieces in the Foyer, and the tunnel 3.5 × 4.5 m standing in the Foyer in front of the Quezon 2 doors — where the
 * tunnel's drag, the picking and the dock are walked (a-tunnel-moves.test.ts holds the same hall's rules).
 */
const CALE_W = 42.93;
const CALE_D = 14.7;
const CALE_FOYER_D = 7;
function caleHall(): Partial<FloorPlanRow> {
  return {
    venue_width_m: CALE_W,
    venue_length_m: CALE_D,
    cocktail_enabled: true,
    cocktail_label: 'Foyer',
    cocktail_linked: false,
    cocktail_x: 50,
    cocktail_y: 100 + (CALE_FOYER_D / 2 / CALE_D) * 100,
    cocktail_w: (43 / CALE_W) * 100,
    cocktail_h: (CALE_FOYER_D / CALE_D) * 100,
    stage_x: 50,
    stage_y: 9,
    stage_w: (9 / CALE_W) * 100,
    stage_h: (2.5 / CALE_D) * 100,
    dance_enabled: true,
    dance_x: 50,
    dance_y: 45,
    dance_w: (7 / CALE_W) * 100,
    dance_h: (7 / CALE_D) * 100,
    doors: [
      { id: 'q3', kind: 'main', room: 'hall', wall: 'bottom', at: 16.7, widthM: 2 },
      { id: 'q2', kind: 'main', room: 'hall', wall: 'bottom', at: 50, widthM: 2 },
      { id: 'q1', kind: 'main', room: 'hall', wall: 'bottom', at: 83.3, widthM: 2 },
      { id: 'side-l', kind: 'main', room: 'hall', wall: 'left', at: 50, widthM: 2 },
      { id: 'side-r', kind: 'main', room: 'hall', wall: 'right', at: 50, widthM: 2 },
      { id: 'back-1', kind: 'service', room: 'hall', wall: 'top', at: 10, widthM: 1.5 },
      { id: 'back-2', kind: 'service', room: 'hall', wall: 'top', at: 90, widthM: 1.5 },
      { id: 'f-l', kind: 'main', room: 'second', wall: 'left', at: 50, widthM: 2 },
      { id: 'f-r', kind: 'main', room: 'second', wall: 'right', at: 50, widthM: 2 },
      { id: 'f-1', kind: 'main', room: 'second', wall: 'bottom', at: 20, widthM: 3 },
      { id: 'f-2', kind: 'main', room: 'second', wall: 'bottom', at: 50, widthM: 3 },
      { id: 'f-3', kind: 'main', room: 'second', wall: 'bottom', at: 80, widthM: 3 },
    ],
    tunnels: [{ id: 'cale-tunnel', door_id: 'q2', side: 'out', width_m: 3.5, length_m: 4.5 }],
    hall_sections: {
      dividers: [
        { id: 'cale-dv1', at: 100 / 3, open: true },
        { id: 'cale-dv2', at: 200 / 3, open: true },
      ],
      names: ['Quezon 3', 'Quezon 2', 'Quezon 1'],
    },
    standing_tables: [
      { id: 'cale-s1', x: 12, y: 112 },
      { id: 'cale-s2', x: 22, y: 128 },
      { id: 'cale-s3', x: 78, y: 112 },
      { id: 'cale-s4', x: 88, y: 128 },
      { id: 'cale-c1', x: 34, y: 140, kind: 'coffee' },
      { id: 'cale-c2', x: 66, y: 140, kind: 'coffee' },
    ],
    trusses: [{ id: 'cale-tr1', x: 50, y: 45, widthM: 9, lengthM: 9, from: 'standard' }],
    dance_shape: 'round',
    dance_raised: true,
    dance_height_m: 0.3,
  };
}

export function labVenuePartsFloor(mode: LabVenueParts): Partial<FloorPlanRow> {
  if (mode === 'cale') return caleHall();
  if (mode === 'now') {
    return {
      ...ROOM,
      entrance_enabled: true,
      entrance_x: 50,
      entrance_y: 100,
      entrance_kind: 'tunnel',
      entrance_depth_m: 4,
      service_entrance_enabled: true,
      service_entrance_x: 92,
      service_entrance_y: 0,
    };
  }
  return {
    ...ROOM,
    doors: [
      { id: 'lab-d-hall', kind: 'main', room: 'hall', wall: 'bottom', at: 50, widthM: 3 },
      { id: 'lab-d-foyer', kind: 'main', room: 'second', wall: 'bottom', at: 50, widthM: 4 },
      { id: 'lab-d-west', kind: 'main', room: 'second', wall: 'left', at: 50, widthM: 2 },
      { id: 'lab-d-svc', kind: 'service', room: 'hall', wall: 'top', at: 92, widthM: 2 },
    ],
    tunnels: [{ id: 'lab-t1', doorId: 'lab-d-hall', side: 'in', widthM: 3, lengthM: 6 }],
    hall_sections: {
      dividers: [
        { id: 'lab-dv1', at: 100 / 3, open: true },
        { id: 'lab-dv2', at: 200 / 3, open: false },
      ],
      names: ['Quezon 3', 'Quezon 2', 'Quezon 1'],
    },
    standing_tables: [
      { id: 'lab-s1', x: 22, y: 118 },
      { id: 'lab-s2', x: 30, y: 126 },
      { id: 'lab-s3', x: 70, y: 118 },
      { id: 'lab-s4', x: 78, y: 126 },
    ],
    trusses: [{ id: 'lab-tr1', x: 50, y: 46, widthM: 12, lengthM: 10, from: 'standard' }],
    dance_shape: 'round',
    dance_raised: true,
    dance_height_m: 0.3,
  };
}

/**
 * The sample's tables, laid out in THIS room by the real solver (`solveAutoLayout`, the editor's "Lay out tables"),
 * none kept where the 24 m sample had them: so the shot shows the parts' own rule — the stage, the dance floor, the
 * tunnel, the floor in front of each Main door and the standing tables stop a table; the truss does not; every table
 * stands inside the hall's walls. The sample keeps only the tables the solver fits: its row grid fits 19 of 25 round
 * tens even in this hall with no part at all (a limit of the solver, older than the parts), and a table it cannot fit
 * would be parked by the editor's fallback, half over a wall, which proves nothing about the parts.
 */
export function labLaidOutTables(tables: readonly EventTableRow[], floor: Partial<FloorPlanRow>): EventTableRow[] {
  const fp = { ...DEFAULT_FLOOR_PLAN, ...floor } as FloorPlanRow;
  const ppm = 20;
  const rect = { width: Number(fp.venue_width_m) * ppm, height: Number(fp.venue_length_m) * ppm };
  const unplaced = tables.map((t) => ({ ...t, x_pos: null, y_pos: null }));
  const solved = solveAutoLayout({
    tables: unplaced,
    floorPlan: fp,
    rect,
    pxPerMeter: ppm,
    aisleM: 0.6,
    footprintOf: (t) => {
      const g = rowGeometry(t);
      return { w: g.box.w * M_PER_PX * ppm, h: g.box.h * M_PER_PX * ppm };
    },
  });
  return unplaced.flatMap((t) => {
    const at = solved.placed[t.table_id];
    return at ? [{ ...t, x_pos: at.x, y_pos: at.y }] : [];
  });
}
