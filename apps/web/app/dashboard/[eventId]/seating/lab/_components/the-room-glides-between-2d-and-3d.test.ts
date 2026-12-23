/**
 * the-room-glides-between-2d-and-3d.test.ts — the seat plan's 2D ↔ 3D switch is one glide through the top view.
 *
 * ── Why ─────────────────────────────────────────────────────────────────────
 * Owner, 4 Dec 2026, on the drawing "Seat Plan 2D ↔ 3D": going into 3D starts from the 2D plan's own top view and
 * the room grows up out of it (floor and walls, tables, chairs, guests); going back to 2D turns back to north-up and
 * returns to the top view while everything sinks, before the 2D plan shows. "slow motion x4 is the effect i wanted" —
 * so the ×4 pace is the speed. Before this, 3D opened on its own angle at full height and 2D came back as a cut.
 *
 * ── What holds it ───────────────────────────────────────────────────────────
 *  1. The timings are the approved ×4 pace, and the layers come up in order and go down in reverse.
 *  2. The room rises in four layers: room, tables, chairs, guests.
 *  3. The editor asks for the glide both ways and keeps the room up until it has landed (with a fallback).
 *  4. Reduced motion is a cut.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import {
  GLIDE_IN,
  GLIDE_OUT,
  glideEase,
  layerTiming,
  outCameraMs,
  shortestTurn,
  topViewDistance,
  requestSeatGlide,
  takeSeatGlide,
} from '@/lib/seat-plan-glide';

const LAB = stripComments(readFileSync(join(__dirname, 'seating-lab-3d.tsx'), 'utf8'));
// 🧩 The glide itself is shared with the guest's Your seat (`app/_components/plan3d/room-glide.tsx`, 4 Dec).
const GLIDE = stripComments(
  readFileSync(join(__dirname, '..', '..', '..', '..', '..', '_components', 'plan3d', 'room-glide.tsx'), 'utf8'),
);
const ED = stripComments(readFileSync(join(__dirname, '..', '..', '_components', 'seating-editor.tsx'), 'utf8'));

test('1 · the approved ×4 pace, slow in and slow out, layers in order', () => {
  assert.equal(GLIDE_IN.cameraMs, 4400, 'the camera into 3D is the drawing’s 1.1 s × 4');
  assert.equal(GLIDE_IN.riseMs, 2600);
  assert.equal(GLIDE_IN.gapMs, 560);
  assert.equal(GLIDE_OUT.cameraMs, 3520, 'the way back is the open mirrored at 80 %');
  assert.equal(outCameraMs(true), 4320, 'a turned room takes longer to unwind');
  assert.ok(glideEase(0.1) < 0.1 && glideEase(0.9) > 0.9, 'slow in and slow out');
  assert.equal(glideEase(0), 0);
  assert.equal(glideEase(1), 1);
  const ins = [0, 1, 2, 3].map((l) => layerTiming('in', l as 0 | 1 | 2 | 3).delayMs);
  assert.deepEqual([...ins].sort((a, b) => a - b), ins, 'into 3D: room, then tables, chairs, guests');
  const outs = [0, 1, 2, 3].map((l) => layerTiming('out', l as 0 | 1 | 2 | 3).delayMs);
  assert.deepEqual([...outs].sort((a, b) => b - a), outs, 'back to 2D: guests first, walls last');
  assert.ok(Math.abs(shortestTurn(Math.PI * 1.5) + Math.PI / 2) < 1e-9, 'the turn back takes the shortest way');
  assert.ok(topViewDistance({ w: 20, d: 30 }, 390, 700, 42) > 0);
});

test('2 · the room rises in four layers', () => {
  for (const layer of [0, 1, 2, 3]) assert.match(LAB, new RegExp(`<Rise layer=\\{${layer}\\}>`), `no part rises as layer ${layer}`);
  assert.match(LAB, /<Rise layer=\{0\}>\s*<RoomShell/, 'the room shell does not rise first');
  assert.match(LAB, /<Rise layer=\{2\}>\s*\{carmina \? null : \(\s*<InstancedChairs/, 'the chairs are not their own layer');
  assert.match(LAB, /<Rise layer=\{3\}>\s*<InstancedSeatedCrowd/, 'the seated guests are not the last layer');
  assert.match(
    LAB,
    /<RoomGlide room=\{room\} planBox=\{board\.box\} reduced=\{reduced\} glidingRef=\{glidingRef\} rest=\{\(aspect\) => restCameraPosition\(mode, room, aspect, maxOrbit\)\} \/>/,
    'the seat plan no longer glides, or no longer lands on its own room view',
  );
  assert.match(LAB, /import \{ Rise, RoomGlide \} from '@\/app\/_components\/plan3d\/room-glide';/, 'a second copy of the glide');
  assert.match(LAB, /if \(!easing\.current \|\| glidingRef\.current\) return;/, 'the camera rig fights the glide');
  // 📐 Owner walk, 4 Dec: the fitted guess landed ~25 % bigger than the plan. The top view is measured off the 2D room box.
  assert.match(GLIDE, /roomBox = '\[data-seat-room-wall\]'/, 'the seat plan’s top view no longer lands on the 2D plan’s room box');
  assert.match(GLIDE, /querySelector\(roomBox\)/, 'the top view is no longer measured off the 2D picture');
  assert.match(GLIDE, /if \(g\.dir === 'out'\) g\.to = topPose\(\);/, 'the way back no longer re-aims at the plan as it settles');
  // 📐 Owner, 4 Dec: "Yes, steeper angle" — the room view rests at the drawing's ~41° overview, so the rise shows.
  assert.match(LAB, /const ROOM_VIEW_TILT = 0\.72;/, 'the room view is no longer the approved steeper angle');
  assert.match(LAB, /maxPolarAngle=\{mode === 'build' \? ROOM_VIEW_TILT \+ 0\.2 :/, 'the orbit clamps below the room view');
});

test('3 · the editor asks for the glide both ways and waits for it to land', () => {
  assert.match(ED, /requestSeatGlide\('in', true\);/, 'into 3D does not start from the top view');
  assert.match(ED, /requestSeatGlide\('out'\);\s*setLeaving3d\(true\);/, 'back to 2D does not glide');
  assert.match(ED, /hidden=\{!in3d && !leaving3d\}/, 'the room hides before the glide lands');
  assert.match(ED, /addEventListener\(SEAT_GLIDE_LANDED_EVENT, landed\)/);
  assert.match(ED, /setTimeout\(\(\) => setLeaving3d\(false\), GLIDE_OUT_TOTAL_MS \+ 1200\)/, 'a room that never lands would cover the plan');
  requestSeatGlide('out');
  assert.deepEqual(takeSeatGlide(), { dir: 'out', fresh: false });
  assert.equal(takeSeatGlide(), null, 'a request is taken once');
});

test('4 · reduced motion is a cut', () => {
  assert.match(ED, /prefers-reduced-motion: reduce/);
  const glide = GLIDE.slice(GLIDE.indexOf('export function RoomGlide('));
  assert.match(glide, /if \(red\) \{[\s\S]*?seatGlide\.heights = \[1, 1, 1, 1\];[\s\S]*?SEAT_GLIDE_LANDED_EVENT/);
});
