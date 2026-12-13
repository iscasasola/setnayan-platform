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

test('one finger or a drag turns the room; two fingers zoom; nothing pans it away', () => {
  const orbit = room.slice(room.indexOf('<OrbitControls'), room.indexOf('/>', room.indexOf('touches={{')));
  assert.match(orbit, /enablePan=\{false\}/, 'the room can slide off again');
  assert.match(orbit, /touches=\{\{ ONE: THREE\.TOUCH\.ROTATE, TWO: THREE\.TOUCH\.DOLLY_ROTATE \}\}/, 'one finger does not turn the room');
  assert.match(orbit, /mouseButtons=\{\{ LEFT: THREE\.MOUSE\.ROTATE, MIDDLE: THREE\.MOUSE\.DOLLY, RIGHT: THREE\.MOUSE\.ROTATE \}\}/);
  assert.doesNotMatch(orbit, /THREE\.TOUCH\.PAN\b|THREE\.MOUSE\.PAN\b/, 'a press pans the room again');
  // Zoom stays within limits; the room is turned round a fixed centre.
  assert.match(orbit, /minDistance=\{6\}/);
  assert.match(orbit, /maxDistance=\{Math\.max\(/);
  assert.match(orbit, /target=\{\[0, 0\.5, 0\]\}/);
  // No idle spin (reduced motion or not).
  assert.doesNotMatch(room, /autoRotate/, 'the room spins by itself');
});

test('no walk: no Walk in, no Walk around, no sticks, no first-person camera', () => {
  assert.doesNotMatch(room, /WalkController|WalkStick|LookPad|walkInput|setWalking|walkEveryone/, 'the walk mode is back');
  assert.doesNotMatch(tools, /Walk in|Walk around|Walk everyone in|onWalk\b/, 'the room offers a walk again');
  assert.doesNotMatch(tools, /data-room-walk-in/);
});
