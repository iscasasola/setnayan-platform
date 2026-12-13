/**
 * 🪑 THE ROOM FROM A TABLE (seat plan part 2b, spec PR #8979): the eye sits at a seated guest's height at the table's rim
 * on the stage side and faces the stage; with no stage it faces the room's centre. It never stands inside the table.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TABLE_EYE_HEIGHT_M, TABLE_EYE_RING_M, pctToWorld, tableEyeView } from './seating-3d';

const room = { w: 20, d: 30 };

/** The direction a three.js camera at `yaw` looks along (pitch 0). */
const facing = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

test('the eye is at a seated height, at the table’s rim, on the stage side (the centrepiece behind it)', () => {
  const v = tableEyeView({ xPct: 50, yPct: 70 }, room, { xPct: 50, yPct: 10 });
  const c = pctToWorld(50, 70, room);
  assert.equal(v.position.y, TABLE_EYE_HEIGHT_M);
  assert.ok(Math.abs(Math.hypot(v.position.x - c.x, v.position.z - c.z) - TABLE_EYE_RING_M) < 1e-9);
  // The stage is up the room (−z), so the eye sits on the table's stage side (−z of its centre).
  assert.ok(v.position.z < c.z);
  assert.ok(v.pitch < 0 && v.pitch > -0.35, 'a small look down, within the gesture’s pitch range');
});

test('it faces the stage', () => {
  const stage = { xPct: 20, yPct: 10 };
  const v = tableEyeView({ xPct: 80, yPct: 60 }, room, stage);
  const s = pctToWorld(stage.xPct, stage.yPct, room);
  const f = facing(v.yaw);
  const to = { x: s.x - v.position.x, z: s.z - v.position.z };
  const l = Math.hypot(to.x, to.z);
  assert.ok(f.x * (to.x / l) + f.z * (to.z / l) > 0.999, 'the camera looks straight at the stage');
});

test('with no stage it faces the room’s centre; at the centre it faces the top wall', () => {
  const v = tableEyeView({ xPct: 90, yPct: 50 }, room, null);
  const f = facing(v.yaw);
  assert.ok(f.x < -0.999, 'a table at the right wall looks left, to the centre');
  const mid = tableEyeView({ xPct: 50, yPct: 50 }, room, null);
  const m = facing(mid.yaw);
  assert.ok(m.z < -0.999, 'a table at the very centre looks up the room');
  assert.ok(Number.isFinite(mid.position.x) && Number.isFinite(mid.position.z));
});
