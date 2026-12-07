/**
 * 🧭 lib/free-board-3d.ts — a FREE board's 3D room holds everything the couple placed (the seating lab's old "Known v1
 * limit": a table saved past 100 % stood in the dark past the room's floor).
 *
 * What fails here if somebody breaks it:
 *   · a table at x 140 % on a free board drawn off the floor or outside the walls;
 *   · the fix squeezing the layout instead of growing the room (two tables drawn closer than the couple placed them,
 *     a stage drawn smaller);
 *   · a door, a section or a standing table left behind while the tables move (two maps in one room);
 *   · a sized room, or a free board that already fits, drawn any differently than before;
 *   · the couple's 3D room no longer reading its room through `freeBoard3D`.
 * Sabotage that goes red: return `same` unconditionally from `freeBoard3D`, or put `roomSize(floor)` back in the lab.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { pctToWorld, seatWorld, tableAvoidR, type Lab3DFloor, type Lab3DFloorExtras, type Lab3DTable } from './seating-3d';
import { savedVenueParts, venueParts3D } from './venue-parts-3d';
import { freeBoard3D } from './free-board-3d';

const table = (id: string, xPct: number, yPct: number): Lab3DTable => ({
  id,
  label: id,
  type: 'round_10',
  shape: 'round',
  capacity: 10,
  removedSeats: [],
  xPct,
  yPct,
  rotationDeg: 0,
  linkGroupId: null,
});
const floorOf = (sized: boolean, venueParts: Lab3DFloor['venueParts'] = null): Lab3DFloor => ({
  venueWidthM: sized ? 20 : null,
  venueLengthM: sized ? 30 : null,
  stage: { xPct: 50, yPct: 8, wPct: 30, hPct: 8 },
  entrance: { enabled: true, xPct: 50, yPct: 100, kind: 'door', depthM: 3 },
  dance: { enabled: true, xPct: 50, yPct: 50, wPct: 20, hPct: 12, shape: 'rect', raiseM: null },
  published: false,
  venueParts,
});
const EXTRAS: Lab3DFloorExtras = {
  serviceEntranceEnabled: false,
  serviceEntranceX: 50,
  serviceEntranceY: 0,
  cocktailEnabled: false,
  cocktailX: 50,
  cocktailY: 120,
  cocktailW: 100,
  cocktailH: 20,
  cocktailLabel: null,
  cocktailVendorEdit: false,
  cocktailLinked: false,
};
const input = (floor: Lab3DFloor, tables: Lab3DTable[]) => ({
  floor,
  tables,
  floorExtras: EXTRAS,
  sceneObjects: [],
  booths: [],
  signs: [],
  ghostBooths: [] as Array<{ xPct: number; yPct: number }>,
});
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test('a table at x 140 % on a free board stands on the floor, inside the walls', () => {
  const tables = [table('a', 30, 40), table('b', 140, 40)];
  const b = freeBoard3D(input(floorOf(false), tables));
  assert.equal(b.grown, true);
  for (const t of b.tables) {
    const p = pctToWorld(t.xPct, t.yPct, b.room);
    const r = tableAvoidR(t);
    assert.ok(Math.abs(p.x) + r <= b.room.w / 2 + 1e-9, `${t.id} stands past the floor’s side (x ${p.x.toFixed(2)} in a ${b.room.w.toFixed(2)} m room)`);
    assert.ok(Math.abs(p.z) + r <= b.room.d / 2 + 1e-9, `${t.id} stands past the floor’s end`);
    // Every chair too.
    for (let s = 0; s < t.capacity; s++) {
      const c = seatWorld(t, s, b.room);
      assert.ok(Math.abs(c.x) <= b.room.w / 2 && Math.abs(c.z) <= b.room.d / 2, `${t.id} chair ${s} is off the floor`);
    }
  }
});

test('the ROOM grows, never the layout: every distance and size stays the metres the couple placed', () => {
  const tables = [table('a', 30, 40), table('b', 140, 40), table('c', 64, 130)];
  const before = floorOf(false);
  const b = freeBoard3D(input(before, tables));
  const room0 = { w: 20, d: 30 };
  const was = tables.map((t) => pctToWorld(t.xPct, t.yPct, room0));
  const now = b.tables.map((t) => pctToWorld(t.xPct, t.yPct, b.room));
  // One shift for everything (a translation, never a squeeze).
  const dx = now[0]!.x - was[0]!.x;
  const dz = now[0]!.z - was[0]!.z;
  now.forEach((p, i) => assert.ok(near(p.x - was[i]!.x, dx) && near(p.z - was[i]!.z, dz), `table ${tables[i]!.id} moved against the others`));
  // The stage, the dance floor and the entrance ride the same shift, at the same size.
  const stage0 = pctToWorld(before.stage.xPct, before.stage.yPct, room0);
  const stage1 = pctToWorld(b.floor.stage.xPct, b.floor.stage.yPct, b.room);
  assert.ok(near(stage1.x - stage0.x, dx) && near(stage1.z - stage0.z, dz), 'the stage moved against the tables');
  assert.ok(near((b.floor.stage.wPct / 100) * b.room.w, (before.stage.wPct / 100) * room0.w), 'the stage is drawn another width');
  assert.ok(near((b.floor.dance.hPct / 100) * b.room.d, (before.dance.hPct / 100) * room0.d), 'the dance floor is drawn another depth');
  const e0 = pctToWorld(before.entrance.xPct, before.entrance.yPct, room0);
  const e1 = pctToWorld(b.floor.entrance.xPct, b.floor.entrance.yPct, b.room);
  assert.ok(near(e1.x - e0.x, dx) && near(e1.z - e0.z, dz), 'the entrance moved against the tables');
  assert.ok(b.room.w > room0.w && b.room.d > room0.d, 'the room did not grow to hold the tables');
});

test('the venue parts move with the room: a door, a section and a standing table keep their place among the tables', () => {
  const fp = {
    venue_width_m: null,
    venue_length_m: null,
    doors: [{ id: 'd1', kind: 'main', room: 'hall', wall: 'bottom', at: 50, width_m: 2 }],
    tunnels: [],
    standing_tables: [{ id: 's1', x: 120, y: 60 }],
    trusses: [],
    hall_sections: { names: ['East', 'West'], dividers: [{ id: 'dv', at: 50, open: false }] },
  };
  const vp = savedVenueParts(fp);
  assert.ok(vp);
  const tables = [table('a', 30, 40), table('b', 150, 40)];
  const room0 = { w: 20, d: 30 };
  const before = venueParts3D(vp, room0);
  const b = freeBoard3D(input(floorOf(false, vp), tables));
  assert.equal(b.grown, true);
  const after = venueParts3D(b.floor.venueParts, b.room);
  const dx = pctToWorld(b.tables[0]!.xPct, 0, b.room).x - pctToWorld(30, 0, room0).x;
  const dz = pctToWorld(0, b.tables[0]!.yPct, b.room).z - pctToWorld(0, 40, room0).z;
  assert.ok(near(after.doors[0]!.at.x - before.doors[0]!.at.x, dx) && near(after.doors[0]!.at.z - before.doors[0]!.at.z, dz), 'the door was left behind');
  assert.ok(near(after.doors[0]!.widthM, before.doors[0]!.widthM), 'the door is drawn another width');
  assert.ok(near(after.dividers[0]!.x - before.dividers[0]!.x, dx), 'the section divider was left behind');
  assert.ok(near(after.dividers[0]!.z1 - after.dividers[0]!.z0, before.dividers[0]!.z1 - before.dividers[0]!.z0), 'the hall is drawn another depth');
  assert.ok(near(after.standing[0]!.at.x - before.standing[0]!.at.x, dx), 'the standing table was left behind');
  assert.ok(near(after.standing[0]!.r, before.standing[0]!.r), 'the standing table is drawn another size');
});

test('a sized room, and a free board that fits its box, are drawn exactly as before', () => {
  const far = [table('a', 30, 40), table('b', 140, 40)];
  const sized = input(floorOf(true), far);
  const s = freeBoard3D(sized);
  assert.equal(s.grown, false);
  assert.equal(s.tables, sized.tables, 'a sized room’s tables were re-read');
  assert.equal(s.floor, sized.floor);
  assert.deepEqual(s.room, { w: 20, d: 30 });
  const fits = input(floorOf(false), [table('a', 30, 40), table('b', 70, 60)]);
  const f = freeBoard3D(fits);
  assert.equal(f.grown, false);
  assert.equal(f.tables, fits.tables);
  assert.deepEqual(f.room, { w: 20, d: 30 });
});

test('the couple’s 3D room reads its room through freeBoard3D', () => {
  const lab = stripComments(readFileSync(join(__dirname, '../app/dashboard/[eventId]/seating/lab/_components/seating-lab-3d.tsx'), 'utf8'));
  assert.match(lab, /const board = useMemo\(\s*\(\) =>\s*freeBoard3D\(\{/, 'the lab no longer grows a free board’s room');
  assert.match(lab, /const \{ floor, tables: initialTables, floorExtras, sceneObjects, booths, signs, ghostBooths \} = board;/, 'a placed thing is drawn from the unfitted percent');
  assert.match(lab, /const room = board\.room;/);
  assert.doesNotMatch(lab, /roomSize\(floor\)/, 'the lab sizes its room from the default box again');
});
