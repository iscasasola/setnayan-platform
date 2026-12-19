/**
 * 🏛🌫 THE 3D ROOM IS NEVER COVERED BY ITS OWN CEILING OR FOG (owner, 17 Dec 2026: "the 3d still has the black ceiling?
 * remove it if the view is covering the 3d plan. but when on perspective it should show").
 *
 * On a phone the seat plan's 3D opened to a black screen with a faint floor grid. Two things covered the room:
 *   1. the overview's haze was fixed to the room's DEPTH while the camera pulls back by its WIDTH on a narrow screen,
 *      so a wide ballroom stood wholly inside the fog; and
 *   2. the flat ceiling's unlit underside, seen from a low camera outside the walls, was a dark lid over the tables.
 * Now the ceiling shows only from inside the room (a seat's eye, a walk), and the overview's haze starts past the
 * room's far corner from wherever the camera is.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ceilingShows, overviewFogRange } from './room-view-3d';

const ROOT = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const DECOR = read('app/_components/plan3d/venue-decor.tsx');
const LAB = read('app/dashboard/[eventId]/seating/lab/_components/seating-lab-3d.tsx');

const ballroom = { w: 30, d: 18 };
const H = 3.6;

test('1 · the ceiling shows for an eye inside the room, and never from the overview or from outside the walls', () => {
  assert.equal(ceilingShows({ x: 2, y: 1.2, z: -3 }, ballroom, H), true, 'a seat’s eye sees the ceiling overhead');
  assert.equal(ceilingShows({ x: 0, y: 25, z: 18 }, ballroom, H), false, 'the overview sees no ceiling');
  assert.equal(ceilingShows({ x: 0, y: 2, z: ballroom.d / 2 + 4 }, ballroom, H), false, 'a low camera outside the near wall');
  assert.equal(ceilingShows({ x: 0, y: H + 0.5, z: 0 }, ballroom, H), false, 'above the roof line, over the room');
});

test('2 · no zoom of the overview fogs any corner of the room out', () => {
  // The phone's room view stands about 70 m back from a 30 m-wide ballroom — the case that drew black.
  for (const distance of [6, 20, 70, 140]) {
    const { near, far } = overviewFogRange(distance, ballroom);
    const farthestCorner = distance + Math.hypot(ballroom.w, ballroom.d) / 2;
    assert.ok(near >= farthestCorner, `at ${distance} m the haze starts at ${near}, before a corner at ${farthestCorner}`);
    assert.ok(far > near, 'the haze still fades what lies beyond the room');
  }
});

test('3 · every room shell draws its ceiling through RoomCeiling, which asks ceilingShows', () => {
  assert.equal((DECOR.match(/<RoomCeiling /g) ?? []).length, 4, 'banquet, restaurant, heritage and civic');
  assert.match(DECOR, /const shows = ceilingShows\(camera\.position, room, height\);\s*material\.colorWrite = shows;\s*material\.depthWrite = shows;/);
  assert.match(DECOR, /onBeforeRender=\{onBeforeRender\}/);
  assert.doesNotMatch(
    DECOR,
    /<mesh rotation=\{\[Math\.PI \/ 2, 0, 0\]\} position=\{\[0, h, 0\]\}>/,
    'a bare ceiling plane is back, drawn from every camera',
  );
});

test('4 · the room view (build) follows the camera with its haze; play keeps its own', () => {
  assert.match(LAB, /\{mode === 'build' \? <OverviewFog room=\{room\} \/> : null\}/);
  assert.match(LAB, /overviewFogRange\(camera\.position\.distanceTo\(OVERVIEW_TARGET\), room\)/);
  assert.match(LAB, /playGradeFog\('#0c0e14', palette, room\.d\)/);
});
