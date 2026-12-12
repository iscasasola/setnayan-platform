/**
 * 🔒 lib/venue-parts-3d.ts — "the 3D view draws what 2D saves" (drawing `seat_plan_venue_parts_2026-12-05`), on the
 * Cale-Ice-like sample (hall 54 × 18 m, Foyer 54 × 8 m under its front wall).
 *
 * What fails here if somebody breaks it:
 *   · an older plan (no venue part ever saved) whose 3D room changes — it must read null and keep its own meshes;
 *   · a door, tunnel, standing table or truss drawn somewhere other than where 2D placed it;
 *   · the truss stopping a walking guest (it hangs overhead), or a standing table a guest walks through;
 *   · a coffee table or a loose chair (owner 6 Dec 2026) drawn as a bar-height round table, or walked through;
 *   · a short, wide tunnel turned across its own door; the old Entrance's posts left standing in a parts room;
 *   · a 3D room that draws the parts ON TOP of the old Entrance instead of in its place (two tunnels at one door);
 *   · a loose chair whose back points one way in 2D and the other in 3D;
 *   · a hall section (drawing part 1) missing from 3D: its divider off the line 2D draws, an open one blocking a guest,
 *     a closed airwall a guest walks through, a section's name over the wrong section;
 *   · a walk-in sent through a closed airwall instead of in by a door on the seat's own side of it;
 *   · a walk the guest steers themselves (a floor tap, a booth, the dance floor) handed a point past a closed airwall —
 *     `steerPath` only pushes off nearby discs, so it walks straight through (review of 7 Dec 2026, reproduced below).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FLOOR_PIECES, STANDING_TABLE_M, pctToWorldM, venuePartsStateOf, venueRoomsOf } from '@/lib/seat-plan-engine';
import { buildObstacleGrid, floorObstacles, pushOutOfDiscs, steerPath, type Lab3DFloor } from '@/lib/seating-3d';
import { stripComments } from '@/lib/strip-comments';
import {
  AIRWALL_HEIGHT_M,
  COFFEE_TABLE_HEIGHT_M,
  DIVIDER_DASH_M,
  AIRWALL_STOP_M,
  SECTION_SIGN_HEIGHT_M,
  STANDING_TABLE_HEIGHT_M,
  TRUSS_HEIGHT_M,
  dividerDashes3D,
  doorPosts3D,
  savedVenueParts,
  stopShortOfAirwall,
  venuePartObstacles3D,
  venueParts3D,
  walkInFrom,
  walledApart,
} from './venue-parts-3d';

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
  assert.deepEqual(venueParts3D(null, ROOM), { doors: [], tunnels: [], standing: [], trusses: [], dividers: [], sections: [] });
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
  // One disc for the standing table and the two posts of the plan's one door (its Entrance, read as a Main door) —
  // none anywhere under the truss.
  assert.equal(obs.length, 3);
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

test('a coffee table and a loose chair stand as themselves — the engine’s own sizes, never a bar-height round table', () => {
  const fp = {
    ...CALE_ICE,
    doors: [],
    tunnels: [],
    standing_tables: [
      { id: 'c1', x: 25, y: 50, kind: 'coffee' },
      { id: 'ch1', x: 30, y: 50, kind: 'chair' },
      { id: 's1', x: 35, y: 50 },
    ],
    trusses: [],
  };
  const p = venueParts3D(savedVenueParts(fp), ROOM);
  const by = new Map(p.standing.map((s) => [s.id, s]));
  const coffee = by.get('c1')!;
  assert.equal(coffee.kind, 'coffee');
  assert.equal(coffee.round, false, 'a coffee table is drawn round');
  // 1.2 × 0.6 m, the long way across — FLOOR_PIECES, the one size the 2D no-overlap check stands on.
  assert.deepEqual([coffee.w, coffee.d], [FLOOR_PIECES.coffee.w, FLOOR_PIECES.coffee.l]);
  const chair = by.get('ch1')!;
  assert.equal(chair.kind, 'chair');
  assert.deepEqual([chair.w, chair.d, chair.round], [FLOOR_PIECES.chair.w, FLOOR_PIECES.chair.l, false]);
  const standing = by.get('s1')!;
  assert.deepEqual([standing.kind, standing.round, standing.r], ['standing', true, STANDING_TABLE_M / 2], 'a piece saved with no kind is no longer a standing table');
  assert.ok(COFFEE_TABLE_HEIGHT_M < 0.6 && STANDING_TABLE_HEIGHT_M > 1, 'a coffee table is low and a standing table bar height');

  // The scene draws each kind its own way — no chairs round any of them (never a seat).
  const scene = stripComments(readFileSync(join(__dirname, '../app/_components/plan3d/venue-parts-3d.tsx'), 'utf8'));
  assert.match(scene, /<FloorPiece key=\{s\.id\} piece=\{s\} palette=\{palette\} \/>/);
  assert.match(scene, /if \(s\.kind === 'chair'\)[\s\S]*?geometry=\{CHAIR_SEAT_GEO\}[\s\S]*?geometry=\{CHAIR_BACK_GEO\}/, 'a loose chair is not the room’s own chair');
  assert.match(scene, /if \(!s\.round\)[\s\S]*?position=\{\[0, COFFEE_TABLE_HEIGHT_M, 0\]\}[\s\S]*?<boxGeometry args=\{\[s\.w, 0\.04, s\.d\]\} \/>/, 'a coffee table is not a low top at its own size');
  assert.doesNotMatch(scene, /InstancedChairs|chairPlacements/, 'chairs are drawn round a piece that is never a seat');
});

test('a loose chair faces the same way in 3D as in 2D — its back toward the stage', () => {
  // 2D draws a loose chair's back as its thick TOP edge: up the page, toward the stage.
  const layer = stripComments(readFileSync(join(__dirname, '../app/dashboard/[eventId]/seating/_components/venue-parts-layer.tsx'), 'utf8'));
  assert.match(layer, /p\.kind === 'chair' \? 'rounded-sm border-t-4'/, '2D no longer draws a chair’s back on its top edge — turn the 3D chair to match');
  // The room's chair has its back at +z (CHAIR_BACK_LOCAL), and +z is the room's foot (pctToWorldM: a larger y% is a
  // larger z). So the 3D chair must be turned half round, its back to -z, toward the stage.
  const chairs = stripComments(readFileSync(join(__dirname, '../app/_components/plan3d/instanced-chairs.tsx'), 'utf8'));
  assert.match(chairs, /CHAIR_BACK_LOCAL = new THREE\.Vector3\([^,]+, [^,]+, CHAIR_M\.seatD \/ 2\)/, 'the room’s chair no longer has its back at +z — re-check which way the loose chair turns');
  assert.ok(pctToWorldM(50, 10, ROOM).z < pctToWorldM(50, 90, ROOM).z, 'the stage end is no longer -z');
  const scene = stripComments(readFileSync(join(__dirname, '../app/_components/plan3d/venue-parts-3d.tsx'), 'utf8'));
  assert.match(
    scene,
    /if \(s\.kind === 'chair'\) \{\s*return \(\s*<group position=\{\[s\.at\.x, 0, s\.at\.z\]\} rotation=\{\[0, Math\.PI, 0\]\}>/,
    'the 3D loose chair has its back to the room’s foot while 2D draws it toward the stage',
  );
});

test('a guest never walks through a coffee table’s end (its footprint, not a 0.8 m disc)', () => {
  const fp = { ...CALE_ICE, doors: [], tunnels: [], standing_tables: [{ id: 'c1', x: 50, y: 50, kind: 'coffee' }], trusses: [] };
  const p = venueParts3D(savedVenueParts(fp), ROOM);
  const obs = venuePartObstacles3D(p);
  const blocked = (x: number, z: number) => obs.some((o) => Math.hypot(o.c.x - x, o.c.z - z) < o.r);
  // The table runs 0.6 m each way along x from the room's centre; a walker (0.3 m) whose centre is 0.25 m past its end
  // overlaps it, and one a metre past is clear. A 0.8 m disc stopped short of the first.
  assert.equal(blocked(0.85, 0), true, 'a guest walks through the coffee table’s end');
  assert.equal(blocked(-0.85, 0), true);
  assert.equal(blocked(0, 0.55), true, 'a guest walks through its long side');
  assert.equal(blocked(1.1, 0), false, 'the floor past the coffee table is blocked');
});

test('a tunnel is walked straight away from its door, however short and wide it is', () => {
  const fp = {
    ...CALE_ICE,
    doors: [
      { id: 'd1', kind: 'main', room: 'hall', wall: 'bottom', at: 30, widthM: 3 },
      { id: 'd2', kind: 'main', room: 'hall', wall: 'left', at: 50, widthM: 3 },
    ],
    tunnels: [
      { id: 't1', doorId: 'd1', side: 'in', widthM: 6, lengthM: 2 },
      { id: 't2', doorId: 'd2', side: 'in', widthM: 6, lengthM: 2 },
    ],
    standing_tables: [],
    trusses: [],
  };
  const p = venueParts3D(savedVenueParts(fp), ROOM);
  const t1 = p.tunnels.find((t) => t.id === 't1')!;
  const t2 = p.tunnels.find((t) => t.id === 't2')!;
  // 6 m wide, 2 m long from the front wall: still walked along z (its side walls either side of the door, not one
  // across its mouth).
  assert.equal(t1.along, 'z', 'a short, wide tunnel is turned across its own door');
  assert.equal(t2.along, 'x', 'a tunnel from a side wall is not walked across the room');
  const obs = venuePartObstacles3D(p);
  // The door's mouth stays open: nothing stands 1 m inside the front wall in line with the door.
  const door = p.doors.find((d) => d.id === 'd1')!;
  assert.equal(
    obs.some((o) => Math.hypot(o.c.x - door.at.x, o.c.z - (door.at.z - 1)) < o.r),
    false,
    'a wall stands across the tunnel’s own mouth',
  );
});

test('a door’s posts stand where its frame is drawn — and the old Entrance’s are gone from a parts room', () => {
  const fp = {
    ...CALE_ICE,
    doors: [{ id: 'd1', kind: 'main', room: 'hall', wall: 'bottom', at: 50, widthM: 3 }],
    tunnels: [],
    standing_tables: [],
    trusses: [],
  };
  const saved = savedVenueParts(fp);
  const p = venueParts3D(saved, ROOM);
  const [a, b] = doorPosts3D(p.doors[0]!);
  assert.ok(Math.abs(a.x + 1.5) < 1e-9 && Math.abs(b.x - 1.5) < 1e-9 && Math.abs(a.z - 9) < 1e-9, 'the posts are not ± half the door');
  const floor: Lab3DFloor = {
    venueWidthM: 54,
    venueLengthM: 18,
    stage: { xPct: 50, yPct: 8, wPct: 20, hPct: 10 },
    entrance: { enabled: true, xPct: 50, yPct: 100, kind: 'door', depthM: 3 },
    dance: { enabled: false, xPct: 50, yPct: 50, wPct: 10, hPct: 10 },
    published: true,
    venueParts: saved,
  };
  const at = (x: number, z: number) => (o: { c: { x: number; z: number } }) => Math.hypot(o.c.x - x, o.c.z - z) < 1e-9;
  const withParts = floorObstacles(floor, [], ROOM, []);
  assert.ok(withParts.some(at(-1.5, 9)) && withParts.some(at(1.5, 9)), 'the drawn door’s posts do not stop a guest');
  assert.ok(!withParts.some(at(-0.55, 9)) && !withParts.some(at(0.55, 9)), 'the old Entrance’s unseen posts still stand in the door');
  const before = floorObstacles({ ...floor, venueParts: null }, [], ROOM, []);
  assert.ok(before.some(at(-0.55, 9)) && before.some(at(0.55, 9)), 'a room with no parts lost its Entrance’s posts');
});

test('every 3D room draws the parts IN PLACE of the old Entrance, never on top of it', () => {
  // Drawing 5 Dec 2026, part 5: the tunnel "Replaces the Entrance's Walk-through". Drawn both, a guest walks through
  // two tunnels at one door (the old 1.4 m one inside the new one).
  for (const f of [
    'app/[slug]/venue/_components/guest-venue-3d.tsx',
    'app/dashboard/[eventId]/seating/lab/_components/seating-lab-3d.tsx',
    'app/_components/plan3d/plan3d-scene.tsx',
  ]) {
    const src = stripComments(readFileSync(join(__dirname, '..', f), 'utf8'));
    assert.equal(src.match(/<VenueParts3D\b/g)?.length ?? 0, 1, `${f} draws the venue parts more than once, or not at all`);
    assert.match(src, /\{floor\.venueParts \? \(?\s*<VenueParts3D floor=\{floor\} room=\{room\} palette=\{palette\} \/>\s*\)? : /, `${f} draws the parts beside the old Entrance, not instead of it`);
  }
});

// ── (1) Hall sections in 3D ─────────────────────────────────────────────────

/** Cale-Ice's own floor (read 7 Dec 2026, event 044f7e64…): Quezon 3 | 2 | 1 at 30.6 % and 68.7 %, a Main door per
 *  section on the front wall (the plan's entrance is q1-door-b), a Service door per section on the back wall. The
 *  first divider is CLOSED here, to try the airwall; on the live plan both are open. */
const SECTIONED = {
  ...CALE_ICE,
  doors: [
    { id: 'q1-door-b', kind: 'main', room: 'hall', wall: 'bottom', at: 92, width_m: 2 },
    { id: 'q2-door-a', kind: 'main', room: 'hall', wall: 'bottom', at: 44.2, width_m: 2 },
    { id: 'q3-door', kind: 'main', room: 'hall', wall: 'bottom', at: 16.2, width_m: 2 },
    { id: 'q3-service', kind: 'service', room: 'hall', wall: 'top', at: 12.6, width_m: 3.5 },
    { id: 'q2-service', kind: 'service', room: 'hall', wall: 'top', at: 46.9, width_m: 3.5 },
  ],
  tunnels: [],
  standing_tables: [],
  trusses: [],
  hall_sections: {
    names: ['Quezon 3', 'Quezon 2', 'Quezon 1'],
    dividers: [
      { id: 'div-q3-q2', at: 30.6, open: false },
      { id: 'div-q2-q1', at: 68.7, open: true },
    ],
  },
};
const xAt = (pct: number) => (pct / 100 - 0.5) * ROOM.w;

test('a hall’s sections stand in 3D where 2D draws them: each divider across the hall’s whole depth, each name over its own section', () => {
  const p = venueParts3D(savedVenueParts(SECTIONED), ROOM);
  assert.equal(p.dividers.length, 2);
  const [q3q2, q2q1] = p.dividers;
  // 2D: `left: at%`, top to bottom of the hall (venue-parts-layer.tsx). The hall runs z −9 (back) to +9 (front).
  assert.ok(Math.abs(q3q2!.x - xAt(30.6)) < 1e-9 && Math.abs(q2q1!.x - xAt(68.7)) < 1e-9, 'a divider stands off the line 2D draws');
  for (const dv of p.dividers) assert.ok(Math.abs(dv.z0 + 9) < 1e-9 && Math.abs(dv.z1 - 9) < 1e-9, 'a divider does not cross the whole hall');
  assert.deepEqual([q3q2!.open, q2q1!.open], [false, true]);
  assert.deepEqual(p.sections.map((s) => s.name), ['Quezon 3', 'Quezon 2', 'Quezon 1']);
  const mids = [15.3, (30.6 + 68.7) / 2, (68.7 + 100) / 2];
  p.sections.forEach((s, i) => {
    assert.ok(Math.abs(s.at.x - xAt(mids[i]!)) < 1e-9, `${s.name} hangs over another section`);
    assert.ok(s.at.z < 0, `${s.name} is not near the back wall, where 2D sets the names`);
  });
  assert.ok(Math.abs(p.sections[1]!.widthM - ((68.7 - 30.6) / 100) * 54) < 1e-9);
  // A hall with no divider draws no section, and no name.
  const none = venueParts3D(savedVenueParts({ ...SECTIONED, hall_sections: null }), ROOM);
  assert.deepEqual([none.dividers, none.sections], [[], []]);
});

test('a CLOSED airwall stops a walking guest along the whole hall; an OPEN divider is walked over', () => {
  const p = venueParts3D(savedVenueParts(SECTIONED), ROOM);
  const obs = venuePartObstacles3D(p);
  const blocked = (x: number, z: number) => obs.some((o) => Math.hypot(o.c.x - x, o.c.z - z) < o.r);
  const closed = xAt(30.6);
  const open = xAt(68.7);
  for (let z = -9; z <= 9; z += 0.05) {
    assert.equal(blocked(closed, z), true, `a guest walks through the closed airwall at z ${z.toFixed(2)}`);
    assert.equal(blocked(open, z), false, `the open divider stops a guest at z ${z.toFixed(2)}`);
  }
  // Step by step across the line, the way every walker clamps a frame: the guest never reaches the far side.
  let at = { x: closed - 0.5, z: 2 };
  for (let i = 0; i < 40; i++) at = pushOutOfDiscs({ x: at.x + 0.05, z: at.z }, obs);
  assert.ok(at.x < closed, 'a guest walking at the closed airwall comes out on its other side');
  // Every 3D room's walk set carries it (floorObstacles), not only this list.
  const floor: Lab3DFloor = {
    venueWidthM: 54,
    venueLengthM: 18,
    stage: { xPct: 50, yPct: 8, wPct: 10, hPct: 8 },
    entrance: { enabled: true, xPct: 92, yPct: 100, kind: 'door', depthM: 3 },
    dance: { enabled: false, xPct: 50, yPct: 50, wPct: 10, hPct: 10 },
    published: true,
    venueParts: savedVenueParts(SECTIONED),
  };
  const all = floorObstacles(floor, [], ROOM, []);
  assert.ok(all.some((o) => Math.abs(o.c.x - closed) < 1e-9 && Math.abs(o.c.z) < 0.2), 'the walk sets do not carry the airwall');
});

test('a walk-in comes in by a door on the seat’s own side of a closed airwall — never through it', () => {
  const p = venueParts3D(savedVenueParts(SECTIONED), ROOM);
  const entrance = p.doors.find((d) => d.id === 'q1-door-b')!.at;
  const q3door = p.doors.find((d) => d.id === 'q3-door')!.at;
  const seatQ3 = { x: xAt(15), z: 0 };
  const seatQ2 = { x: xAt(50), z: -2 };
  assert.equal(walledApart(p, entrance, seatQ3), true);
  assert.deepEqual(walkInFrom(p, entrance, seatQ3), q3door, 'a Quezon 3 guest does not come in by Quezon 3’s own Main door');
  // Quezon 2 and Quezon 1 share an OPEN divider: the plan's entrance stands.
  assert.equal(walledApart(p, entrance, seatQ2), false);
  assert.equal(walkInFrom(p, entrance, seatQ2), entrance);
  // Shut that one too: Quezon 2's own Main door (before its Service door on the back wall).
  const shut = venueParts3D(
    savedVenueParts({ ...SECTIONED, hall_sections: { ...SECTIONED.hall_sections, dividers: SECTIONED.hall_sections.dividers.map((d) => ({ ...d, open: false })) } }),
    ROOM,
  );
  assert.deepEqual(walkInFrom(shut, entrance, seatQ2), shut.doors.find((d) => d.id === 'q2-door-a')!.at);
  // A side with no door of its own keeps the entrance (no way in is invented).
  const doorless = venueParts3D(savedVenueParts({ ...SECTIONED, doors: SECTIONED.doors.filter((d) => !d.id.startsWith('q3')) }), ROOM);
  assert.equal(walkInFrom(doorless, entrance, seatQ3), entrance);
  // With every divider open nothing changes, anywhere.
  const allOpen = venueParts3D(savedVenueParts({ ...SECTIONED, hall_sections: { ...SECTIONED.hall_sections, dividers: SECTIONED.hall_sections.dividers.map((d) => ({ ...d, open: true })) } }), ROOM);
  assert.equal(walkInFrom(allOpen, entrance, seatQ3), entrance);
  assert.equal(walkInFrom(venueParts3D(null, ROOM), entrance, seatQ3), entrance);
});

test('a walk the guest steers themselves stops on their own side of a closed airwall — never through it', () => {
  const p = venueParts3D(savedVenueParts(SECTIONED), ROOM);
  const wall = xAt(30.6); // closed
  const floor: Lab3DFloor = {
    venueWidthM: 54,
    venueLengthM: 18,
    stage: { xPct: 50, yPct: 8, wPct: 10, hPct: 8 },
    entrance: { enabled: true, xPct: 92, yPct: 100, kind: 'door', depthM: 3 },
    dance: { enabled: false, xPct: 50, yPct: 50, wPct: 10, hPct: 10 },
    published: true,
    venueParts: savedVenueParts(SECTIONED),
  };
  const grid = buildObstacleGrid(floorObstacles(floor, [], ROOM, []));
  // A guest seated in Quezon 2 taps the floor (or a booth, or the dance floor) in Quezon 3.
  const start = { x: wall + 5, z: 2 };
  const tap = { x: wall - 8, z: 3 };
  assert.equal(walledApart(p, start, tap), true);
  // The review's probe: handed the tap itself, the steered walk crosses the wall's line in one straight segment.
  const through = steerPath(start, tap, grid, 0.2);
  assert.ok(through.some((w) => w.x < wall), 'the probe no longer reproduces: steerPath alone now routes round the wall');
  // Stopped short: every waypoint stays on the guest's side, a body's width off the wall.
  const end = stopShortOfAirwall(p, start, tap);
  assert.ok(Math.abs(end.x - (wall + AIRWALL_STOP_M)) < 1e-9, 'the walk does not end a body’s width short of the wall');
  const t = (end.x - start.x) / (tap.x - start.x);
  assert.ok(Math.abs(end.z - (start.z + t * (tap.z - start.z))) < 1e-9, 'the walk turns off the line the guest tapped along');
  for (const w of steerPath(start, end, grid, 0.2)) assert.ok(w.x > wall, `the walk crosses the closed airwall at (${w.x.toFixed(2)}, ${w.z.toFixed(2)})`);
  // Already standing at the wall: they stay where they are.
  const atWall = { x: wall + 0.2, z: 0 };
  assert.deepEqual(stopShortOfAirwall(p, atWall, tap), atWall);
  // The other way across the same wall stops on the other side.
  const back = stopShortOfAirwall(p, tap, start);
  assert.ok(Math.abs(back.x - (wall - AIRWALL_STOP_M)) < 1e-9);
  // Two walls shut: it stops at the first one on the way.
  const shut = venueParts3D(
    savedVenueParts({ ...SECTIONED, hall_sections: { ...SECTIONED.hall_sections, dividers: SECTIONED.hall_sections.dividers.map((d) => ({ ...d, open: false })) } }),
    ROOM,
  );
  const farQ1 = { x: xAt(90), z: 1 };
  assert.ok(Math.abs(stopShortOfAirwall(shut, { x: xAt(15), z: 1 }, farQ1).x - (wall - AIRWALL_STOP_M)) < 1e-9, 'the walk passes the first wall');
  // Nothing in the way — the same side, across an OPEN divider, or no parts: the tap itself, untouched.
  const sameSide = { x: wall + 9, z: -4 };
  assert.equal(stopShortOfAirwall(p, start, sameSide), sameSide);
  const acrossOpen = { x: xAt(85), z: 0 };
  assert.equal(stopShortOfAirwall(p, start, acrossOpen), acrossOpen);
  assert.equal(stopShortOfAirwall(venueParts3D(null, ROOM), start, tap), tap);
});

test('the guest’s /venue walk ends short of a closed airwall, and stands there instead of dancing', () => {
  const guest = stripComments(readFileSync(join(__dirname, '../app/[slug]/venue/_components/guest-venue-3d.tsx'), 'utf8'));
  assert.match(
    guest,
    /const end = stopShortOfAirwall\(walls, start, target\);\s*path\.current = steerPath\(start, end, roamObstacles, 0\.2\);\s*setWalledOff\(end !== target\);/,
    'a floor tap, a booth or the dance floor walks the guest through a closed airwall',
  );
  assert.equal(guest.match(/steerPath\(/g)?.length, 1, 'a second walk the guest steers that does not stop at a closed airwall');
  assert.match(guest, /walls=\{parts3D\}/, 'the guest’s walk is not given the room’s walls');
  assert.match(guest, /\[target, isSeatTarget, seat, room, seatObstacles, roamObstacles, walls, dance\]/);
});

test('an open divider is the 2D plan’s dashed line on the floor, wall to wall', () => {
  const dv = { id: 'd', open: true, x: 0, z0: -9, z1: 9 };
  const dashes = dividerDashes3D(dv);
  assert.ok(dashes.length >= 18, `${dashes.length} dashes down an 18 m hall`);
  for (const d of dashes) {
    assert.ok(d.z - d.len / 2 >= -9 - 1e-9 && d.z + d.len / 2 <= 9 + 1e-9, 'a dash runs past a wall');
    assert.ok(Math.abs(d.len - DIVIDER_DASH_M.dash) < 1e-9);
  }
  for (let i = 1; i < dashes.length; i++) {
    assert.ok(Math.abs(dashes[i]!.z - dashes[i - 1]!.z - (DIVIDER_DASH_M.dash + DIVIDER_DASH_M.gap)) < 1e-9, 'the line is not dashed evenly');
  }
  // Both ends stop the same short way from their wall.
  const first = dashes[0]!;
  const last = dashes[dashes.length - 1]!;
  assert.ok(Math.abs(first.z - first.len / 2 + 9 - (9 - (last.z + last.len / 2))) < 1e-9);
});

test('the scene draws each divider (dashed open, a low airwall closed) and each section’s name — in every 3D room', () => {
  const scene = stripComments(readFileSync(join(__dirname, '../app/_components/plan3d/venue-parts-3d.tsx'), 'utf8'));
  assert.match(scene, /p\.dividers\.map\(\(dv\) => \(\s*<HallDivider key=\{dv\.id\} divider=\{dv\} palette=\{palette\} \/>/, 'a divider is not drawn');
  assert.match(scene, /p\.sections\.map\(\(sc\) => \(\s*<SectionName /, 'a section’s name is not drawn');
  assert.match(scene, /if \(!dv\.open\) \{[\s\S]*?<boxGeometry args=\{\[AIRWALL_THICKNESS_M, AIRWALL_HEIGHT_M, len\]\} \/>/, 'a closed divider is not an airwall panel');
  assert.match(scene, /dividerDashes3D\(dv\)\.map/, 'an open divider is not the dashed line');
  assert.match(scene, /<Billboard position=\{\[section\.at\.x, SECTION_SIGN_HEIGHT_M, section\.at\.z\]\}>/);
  // Low: over a seated guest, under the truss and the name.
  assert.ok(AIRWALL_HEIGHT_M >= 1 && AIRWALL_HEIGHT_M < SECTION_SIGN_HEIGHT_M && SECTION_SIGN_HEIGHT_M < TRUSS_HEIGHT_M);
  // Every room that draws the parts draws them through this one component (the test above pins that), and every
  // walk-in starts from `walkInFrom`.
  const walks: Array<[string, RegExp]> = [
    ['app/dashboard/[eventId]/seating/lab/_components/seating-lab-3d.tsx', /seatApproachPath\(walkInFrom\(parts3D, entranceWorld, pose\)/g],
    ['app/[slug]/venue/_components/guest-venue-3d.tsx', /walkInFrom\(parts3D, entrance, seatTarget\)/g],
    ['app/_components/plan3d/plan3d-scene.tsx', /walkInFrom\(venueParts3D\(floor\.venueParts, room\), entranceWorld, seat\)/g],
  ];
  for (const [f, re] of walks) {
    const src = stripComments(readFileSync(join(__dirname, '..', f), 'utf8'));
    assert.ok((src.match(re)?.length ?? 0) >= 1, `${f}: a walk-in no longer starts on the seat’s side of a closed airwall`);
  }
  const lab = stripComments(readFileSync(join(__dirname, '../app/dashboard/[eventId]/seating/lab/_components/seating-lab-3d.tsx'), 'utf8'));
  // 🔄 "Walk everyone in" left with the walk (owner 10 Dec 2026, DECISION_LOG 13cee0bf: 3D only turns); Guide me's walk stays.
  assert.equal(lab.match(/seatApproachPath\(walkInFrom\(parts3D, entranceWorld, pose\)/g)?.length, 1, 'the guided walk starts at the entrance through a wall');
  assert.match(lab, /entrance=\{walker\.path\[0\] \?\? entranceWorld\}/, 'the guided walker stands at the entrance, not where its walk starts');
  assert.match(lab, /if \(walledApart\(parts3D, w, spot\)\) continue;/, 'a guest is sent to dance through a closed airwall');
  const guest = stripComments(readFileSync(join(__dirname, '../app/[slug]/venue/_components/guest-venue-3d.tsx'), 'utf8'));
  assert.match(guest, /entrance=\{walkDoor\}/, 'the guest walks in from the entrance through a closed airwall');
});
