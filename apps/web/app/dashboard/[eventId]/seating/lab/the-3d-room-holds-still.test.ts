/**
 * the-3d-room-holds-still.test.ts — owner, 23 Dec 2026, in the browser: *"it is vibrating"* · *"i cannot move the camera
 * angle as well"*. A one-pixel change of the room's box (or a re-read of the plan) restarted the opening ease, which
 * dropped the person's angle, parked the orbit, drifted out past the orbit's limit and snapped back.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { ROOM_LOOK_AT, onRoomResized, restWithinOrbit } from '@/lib/room-camera-hold';

const src = stripComments(readFileSync(join(__dirname, '_components', 'seating-lab-3d.tsx'), 'utf8'));
const rig = src.slice(src.indexOf('function CameraRig'), src.indexOf('function OrbitFence'));
const dist = (p: { x: number; y: number; z: number }) => Math.hypot(p.x - ROOM_LOOK_AT.x, p.y - ROOM_LOOK_AT.y, p.z - ROOM_LOOK_AT.z);

test('the opening view stands inside the orbit’s limit, in the same direction', () => {
  // Measured live on the 43 × 15 m ballroom: the rest stood 83.5 m out, the orbit held 54.2 m.
  const rest = { x: 0, y: 63.29, z: 55.07 };
  const held = restWithinOrbit(rest, 54.22);
  assert.ok(Math.abs(dist(held) - 54.22) < 1e-6, `it stands ${dist(held)} m out`);
  assert.ok(Math.abs((held.y - 0.5) / held.z - (rest.y - 0.5) / rest.z) < 1e-9, 'the view tilted');
  assert.deepEqual(restWithinOrbit(rest, 90), rest, 'a view already inside is moved');
});

test('a new box size keeps the person’s view, and never starts the ease again', () => {
  const rest = { x: 0, y: 41.27, z: 35.75 };
  const at = { ...rest };
  const centre = { ...ROOM_LOOK_AT };
  assert.equal(onRoomResized({ easing: false, camera: at, lookAt: centre, rest }), 'refit');
  assert.equal(onRoomResized({ easing: false, camera: { x: -6.6, y: 21.4, z: 17.1 }, lookAt: centre, rest }), 'keep', 'a turned view is dropped');
  assert.equal(onRoomResized({ easing: false, camera: at, lookAt: { x: 4, y: 0.5, z: 0 }, rest }), 'keep', 'a slid view is dropped');
  assert.equal(onRoomResized({ easing: true, camera: { x: 0, y: 60, z: 50 }, lookAt: centre, rest }), 'retarget');
});

test('only Build ↔ Play or a room of another size starts the ease and parks the orbit', () => {
  const compose = rig.slice(rig.indexOf('controls?.target.set(0, 0.5, 0)'));
  const deps = /onBusy\(true\);\s*\}, \[([^\]]*)\]\)/.exec(compose);
  assert.ok(deps, 'the opening ease is not found');
  assert.deepEqual(deps[1]!.split(',').map((x) => x.trim()), ['mode', 'w', 'd', 'onBusy', 'camera', 'controls']);
  assert.equal(rig.split('onBusy(true)').length - 1, 1, 'something else parks the orbit');
  assert.match(rig, /if \(act === 'keep'\) return;/);
});

test('one limit: the orbit, the rig and the glide all read it', () => {
  assert.match(src, /maxDistance=\{maxOrbit\}/);
  assert.match(src, /<CameraRig [^>]*maxOrbit=\{maxOrbit\}/);
  assert.match(src, /restCameraPosition\(mode, room, aspect, maxOrbit\)/);
  const rest = src.slice(src.indexOf('function restCameraPosition'), src.indexOf('function TableEyeCamera'));
  assert.equal(rest.split('return within(').length - 1, 2, 'a mode’s opening view skips the limit');
});

test('a trackpad pinch over the room never zooms the page', () => {
  assert.match(src, /if \(e\.ctrlKey && e\.cancelable\) e\.preventDefault\(\);/);
  assert.match(src, /el\.addEventListener\('wheel', onWheel, \{ passive: false \}\)/);
  assert.match(src, /el\.removeEventListener\('wheel', onWheel\)/);
});
