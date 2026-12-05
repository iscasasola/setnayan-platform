import type { FloorPlanRow } from '@/lib/seating';


/**
 * 🏛 `&parts=now|proposed` — THE SIX VENUE PARTS ON A CALE-ICE-LIKE ROOM (drawing `seat_plan_venue_parts_2026-12-05`,
 * sample "hall 54 × 18, foyer 54 × 8"). Lab sample data only (`app/dev/**`): `now` is the room as the plan maker drew
 * it before the parts (one Entrance with a Walk-through, one Service door, a flat rectangle dance floor); `proposed` is
 * the same room with its doors, the Quezon sections, a tunnel, standing tables in the Foyer, a round raised dance floor
 * and the truss. The shipped editor reads both through the engine (`venuePartsStateOf`), as it reads a real plan.
 */
export type LabVenueParts = 'now' | 'proposed';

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
  dance_y: 52,
  dance_w: (8 / 54) * 100,
  dance_h: (8 / HALL_D) * 100,
};

export function labVenuePartsFloor(mode: LabVenueParts): Partial<FloorPlanRow> {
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
    tunnels: [{ id: 'lab-t1', doorId: 'lab-d-hall', side: 'in', widthM: 3, lengthM: 4 }],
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
    trusses: [{ id: 'lab-tr1', x: 50, y: 52, widthM: 12, lengthM: 10, from: 'standard' }],
    dance_shape: 'round',
    dance_raised: true,
    dance_height_m: 0.3,
  };
}
