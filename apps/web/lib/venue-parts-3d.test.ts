/**
 * 🔒 lib/venue-parts-3d.ts — "the 3D view draws what 2D saves" (drawing `seat_plan_venue_parts_2026-12-05`), on the
 * Cale-Ice-like sample (hall 54 × 18 m, Foyer 54 × 8 m under its front wall).
 *
 * What fails here if somebody breaks it:
 *   · an older plan (no venue part ever saved) whose 3D room changes — it must read null and keep its own meshes;
 *   · a door, tunnel, standing table or truss drawn somewhere other than where 2D placed it;
 *   · the truss stopping a walking guest (it hangs overhead), or a standing table a guest walks through.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STANDING_TABLE_M, venuePartsStateOf, venueRoomsOf } from '@/lib/seat-plan-engine';
import { savedVenueParts, venuePartObstacles3D, venueParts3D } from './venue-parts-3d';

const CALE_ICE = {
  venue_width_m: 54,
  venue_length_m: 18,
  cocktail_enabled: true,
  cocktail_x: 50,
  cocktail_y: 100 + (4 / 18) * 100,
  cocktail_w: 100,
  cocktail_h: (8 / 18) * 100,
  entrance_enabled: true,
  entrance_x: 50,
  entrance_y: 100,
  entrance_kind: 'door',
  entrance_depth_m: 3,
  service_entrance_enabled: false,
  service_entrance_x: 50,
  service_entrance_y: 0,
};
const ROOM = { w: 54, d: 18 };

test('an older plan with no saved venue part reads null — its 3D room keeps exactly its own meshes', () => {
  assert.equal(savedVenueParts({ ...CALE_ICE, doors: null, tunnels: null, hall_sections: null, standing_tables: [], trusses: [] }), null);
  assert.deepEqual(venueParts3D(null, ROOM), { doors: [], tunnels: [], standing: [], trusses: [] });
});

test('a plan that saved its doors draws each one on its wall, where 2D put it', () => {
  const fp = {
    ...CALE_ICE,
    doors: [
      { id: 'd1', kind: 'main', room: 'hall', wall: 'bottom', at: 50, widthM: 3 },
      { id: 'd2', kind: 'service', room: 'hall', wall: 'left', at: 25, widthM: 2 },
    ],
    tunnels: [],
    standing_tables: [],
    trusses: [],
  };
  const saved = savedVenueParts(fp);
  assert.ok(saved);
  const p = venueParts3D(saved, ROOM);
  assert.equal(p.doors.length, 2);
  const main = p.doors.find((d) => d.id === 'd1')!;
  // The middle of the front (bottom) wall: x 0, z +9 (the room's centre is the origin).
  assert.ok(Math.abs(main.at.x) < 1e-9 && Math.abs(main.at.z - 9) < 1e-9);
  assert.equal(main.rotY, 0);
  assert.equal(main.widthM, 3);
  const side = p.doors.find((d) => d.id === 'd2')!;
  assert.ok(Math.abs(side.at.x + 27) < 1e-9 && Math.abs(side.at.z - (18 * 0.25 - 9)) < 1e-9);
  assert.equal(side.rotY, Math.PI / 2);
});

test('a tunnel stands inward from its Main door at its saved size', () => {
  const fp = {
    ...CALE_ICE,
    doors: [{ id: 'd1', kind: 'main', room: 'hall', wall: 'bottom', at: 50, widthM: 3 }],
    tunnels: [{ id: 't1', doorId: 'd1', side: 'in', widthM: 3, lengthM: 6 }],
    standing_tables: [],
    trusses: [],
  };
  const p = venueParts3D(savedVenueParts(fp), ROOM);
  assert.equal(p.tunnels.length, 1);
  const t = p.tunnels[0]!;
  assert.equal(t.along, 'z');
  assert.equal(t.w, 3);
  assert.equal(t.d, 6);
  // Its centre is 3 m in from the front wall (z +9 − 3).
  assert.ok(Math.abs(t.centre.z - 6) < 1e-9 && Math.abs(t.centre.x) < 1e-9);
});

test('the truss never stops a walking guest; a standing table always does', () => {
  const fp = {
    ...CALE_ICE,
    doors: null,
    tunnels: null,
    standing_tables: [{ id: 's1', x: 25, y: 50 }],
    trusses: [{ id: 'tr1', x: 50, y: 50, widthM: 6, lengthM: 6, from: 'standard' }],
  };
  const saved = savedVenueParts(fp);
  assert.ok(saved, 'a standing table or a truss is a saved part');
  const p = venueParts3D(saved, ROOM);
  assert.equal(p.trusses.length, 1);
  assert.equal(p.standing.length, 1);
  assert.equal(p.standing[0]!.r, STANDING_TABLE_M / 2);
  const obs = venuePartObstacles3D(p);
  // One disc for the standing table, none anywhere under the truss.
  assert.equal(obs.length, 1);
  const under = (x: number, z: number) => obs.some((o) => Math.hypot(o.c.x - x, o.c.z - z) < o.r);
  assert.equal(under(0, 0), false, 'the floor under the truss is free to walk');
  assert.equal(under(-13.5, 0), true, 'the standing table at 25 % across is in the way');
});

test('the rooms the 3D reads are the engine’s own (one map, never a second)', () => {
  const saved = savedVenueParts({ ...CALE_ICE, doors: [], tunnels: [], standing_tables: [], trusses: [] });
  assert.ok(saved);
  assert.deepEqual(saved.rooms, venueRoomsOf(CALE_ICE));
  assert.deepEqual(saved.parts.doors, venuePartsStateOf({ ...CALE_ICE, doors: [] }).doors);
});
