/**
 * rooms-are-locked-parts-cross-rooms.test.ts — owner, 6 Dec 2026, on the Cale-Ice plan:
 *   *"i cannot edit the foyer :("* · *"the elements on a room can be dragged freely to another room"* ·
 *   *"they keep getting misplaced. rooms are locked by venue."*
 *
 *   1 · A room (the hall, the second room) is never moved or resized by a drag outside the venue's own editor.
 *   2 · A room part (booth, sign, speakers, stage, dance floor) moves freely into the second room and back.
 *   3 · The second room is a room for a part, never an obstacle it is refused by.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ed = readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8');

test('1 · rooms are locked outside the venue editor', () => {
  assert.match(ed, /const roomsLocked = !isVenue;/);
  assert.match(ed, /if \(!roomsLocked\) setCocktail\(\(c\) => \(c\.linked \? \{ \.\.\.c, x, y, linked: false \} : \{ \.\.\.c, x, y \}\)\);/, 'a drag moves the second room');
  assert.match(ed, /onPointerDown=\{!roomsLocked && partPress\('cocktail'\) === 'drag' \? onMarkerPointerDown\('cocktail'\)/, 'the room label starts a drag');
  assert.match(ed, /selMarker\?\.kind === 'cocktail' && !roomsLocked && partGrips \?/, 'the room has a resize grip');
  assert.match(ed, /\{venueScaled && !roomsLocked && partGrips \? \(\s*<>\s*<button\s+type="button"\s+onPointerDown=\{onWallGripDown\('e'\)\}/, 'the hall has wall grips');
  assert.match(ed, /\{roomsLocked \? \(\s*venueScaled \?/, 'a locked room still offers "With entrance" (a re-dock moves it)');
});

test('2 · a part moves into the second room and back', () => {
  const helper = ed.slice(ed.indexOf('const inRooms = ('), ed.indexOf("if (d.kind === 'table') {", ed.indexOf('const inRooms = (')));
  assert.match(helper, /c\.x - c\.w \/ 2/, 'the clamp is not widened by the second room');
  assert.match(helper, /inSecond:/);
  assert.match(ed, /const p = r\.inSecond \? r : venueScaled \? snapRectToWalls\(x, y, stage\.w, stage\.h\)/, 'the stage cannot enter the second room');
  assert.match(ed, /const p = r\.inSecond \? r : venueScaled \? snapRectToWalls\(x, y, dance\.w, dance\.h\)/, 'the dance floor cannot enter the second room');
  assert.match(ed, /const p = inRooms\(\{ loX, hiX: [^\n]+\);\s*setBooths/, 'a booth cannot enter the second room');
  assert.match(ed, /const p = inRooms\(\);\s*setSpeakers/, 'the speakers cannot enter the second room');
  assert.match(ed, /const p = inRooms\(\);\s*setSigns/, 'a sign cannot enter the second room');
});

test('3 · the second room never refuses a part', () => {
  assert.match(ed, /const otherZones = zonesFor\(rectWH\)\.filter\(\(z\) => z\.id !== mz\.id && z\.id !== 'cocktail'\);/);
});
