/**
 * the-3d-room-only-turns.test.ts — owner, 10 Dec 2026 (Setnayan-specs DECISION_LOG 13cee0bf): *"No need to travel around
 * the 3d just rotatable so they see what their surrounding looks like."* It supersedes the 6 Dec "moves like a map" ruling
 * (one finger panned the centre point).
 *
 * Seats › 3D is turned, never travelled: one finger (or a mouse drag) turns the room round its centre, two fingers pinch
 * to zoom within limits, nothing pans the room away, and there is no walk mode — no "Walk in", no Walk around, no
 * on-screen sticks, no first-person camera. The orbit is the room's existing one (re-mapped, not a new camera).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const room = stripComments(readFileSync(join(__dirname, '_components', 'seating-lab-3d.tsx'), 'utf8'));
const tools = stripComments(readFileSync(join(__dirname, '_components', 'room-view-tools.tsx'), 'utf8'));

test('one finger or a drag turns the room; two fingers zoom and slide, inside the fence', () => {
  const orbit = room.slice(room.indexOf('<OrbitControls'), room.indexOf('/>', room.indexOf('touches={{')));
  // 🧭 Owner 20 Dec 2026, "Two fingers also slide": a two-finger drag slides the view along the floor, fenced.
  assert.match(orbit, /enablePan\b(?!=\{false\})/, 'two fingers cannot slide the view');
  assert.match(orbit, /screenSpacePanning=\{false\}/, 'the slide leaves the floor');
  assert.match(orbit, /touches=\{\{ ONE: THREE\.TOUCH\.ROTATE, TWO: THREE\.TOUCH\.DOLLY_PAN \}\}/, 'one finger turns, two zoom and slide');
  assert.match(orbit, /mouseButtons=\{\{ LEFT: THREE\.MOUSE\.ROTATE, MIDDLE: THREE\.MOUSE\.DOLLY, RIGHT: THREE\.MOUSE\.ROTATE \}\}/);
  assert.doesNotMatch(orbit, /ONE: THREE\.TOUCH\.PAN\b|LEFT: THREE\.MOUSE\.PAN\b/, 'one finger slides the room instead of turning it');
  // The fence: the look-at point stays on the tables' box, so the room never slides off.
  assert.match(room, /<OrbitFence box=\{bounds\} \/>/, 'the slide has no fence');
  const fence = room.slice(room.indexOf('function OrbitFence'), room.indexOf('return null;', room.indexOf('function OrbitFence')));
  assert.match(fence, /fenceTarget\(controls\.target, boxRef\.current\)/);
  assert.match(fence, /controls\.object\.position\.x \+= dx/, 'the camera does not move with the fenced point (the view would turn)');
  assert.match(fence, /addEventListener\('change', hold\)/);
  // Zoom stays within limits; the room is turned round a fixed centre.
  assert.match(orbit, /minDistance=\{6\}/);
  assert.match(orbit, /maxDistance=\{maxOrbit\}/);
  assert.match(room, /const maxOrbit = Math\.max\(room\.d \* 3, bounds\.span \* 1\.4\)/);
  assert.match(orbit, /target=\{\[0, 0\.5, 0\]\}/);
  // No idle spin (reduced motion or not).
  assert.doesNotMatch(room, /autoRotate/, 'the room spins by itself');
});

test('no walk: no Walk in, no Walk around, no sticks, no first-person camera', () => {
  assert.doesNotMatch(room, /WalkController|WalkStick|LookPad|walkInput|setWalking|walkEveryone/, 'the walk mode is back');
  assert.doesNotMatch(tools, /Walk in|Walk around|Walk everyone in|onWalk\b/, 'the room offers a walk again');
  assert.doesNotMatch(tools, /data-room-walk-in/);
});

test('the fence holds the look-at point on the box and leaves it alone inside', async () => {
  const { fenceTarget } = await import('@/lib/room-orbit-fence');
  const box = { minX: -10, maxX: 10, minZ: -5, maxZ: 5 };
  assert.deepEqual(fenceTarget({ x: 0, z: 0 }, box), { dx: 0, dz: 0 });
  assert.deepEqual(fenceTarget({ x: 12, z: -7 }, box), { dx: -2, dz: 2 });
  assert.deepEqual(fenceTarget({ x: -10, z: 5 }, box), { dx: 0, dz: 0 }, 'the edge is inside');
});

test('a new view (Build, Play) brings a slid view back to the room’s centre', () => {
  const rig = room.slice(room.indexOf('function CameraRig'), room.indexOf('function OrbitFence'));
  assert.match(rig, /controls\?\.target\.set\(0, 0\.5, 0\)/);
});
