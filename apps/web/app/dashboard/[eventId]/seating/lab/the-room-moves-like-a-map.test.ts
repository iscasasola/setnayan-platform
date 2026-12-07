/**
 * the-room-moves-like-a-map.test.ts — owner, 6 Dec 2026: *"single tap drag should move where the center point is like
 * waze. two fingers pinch to change angles and tilt and zoom."* Seats › 3D: one finger pans along the floor; two fingers
 * pinch to zoom and drag to turn and tilt; the mouse matches.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const room = readFileSync(join(__dirname, '_components', 'seating-lab-3d.tsx'), 'utf8');

test('one finger moves the centre point; two pinch, turn and tilt', () => {
  const orbit = room.slice(room.indexOf('<OrbitControls'), room.indexOf('/>', room.indexOf('touches={{')));
  assert.match(orbit, /touches=\{\{ ONE: THREE\.TOUCH\.PAN, TWO: THREE\.TOUCH\.DOLLY_ROTATE \}\}/);
  assert.match(orbit, /mouseButtons=\{\{ LEFT: THREE\.MOUSE\.PAN, MIDDLE: THREE\.MOUSE\.DOLLY, RIGHT: THREE\.MOUSE\.ROTATE \}\}/);
  assert.match(orbit, /screenSpacePanning=\{false\}/, 'a pan lifts the centre off the floor');
});
