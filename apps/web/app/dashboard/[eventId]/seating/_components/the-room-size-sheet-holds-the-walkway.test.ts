/**
 * the-room-size-sheet-holds-the-walkway.test.ts — THE ROOM SIZE SHEET (seat plan in three steps, PR B2; drawing
 * specs `prototypes/seat_plan_simple_2026-12-02/index.html` `openRoom`).
 *
 *   1 · THE SHEET IS THE HOUSE SHEET — `RoomSizeSheet` opens the one `Sheet`, picks from the shipped `ROOM_PRESETS` in the
 *       house `PickMenu`, types width × length, sets the walkway with the house `Counter`, and has ONE main button,
 *       "Use this size". The floating "Room size & scale" popover is gone from the editor.
 *   2 · THE WALKWAY LIVES IN IT — the sheet's draft walkway reaches the editor's `aisleM` through `onUse`; ⚙
 *       (`seatSettings`) no longer draws the walkway, and the menus draw it only for a venue's hall (no Room size sheet).
 *   3 · THE WORDS ARE THE DRAWING'S — Tight · Service · Comfortable · Roomy, held to 0.6–2.0 m in 0.1 m steps; a typed
 *       size out of range keeps the button grey and says why.
 *
 * Sabotage (each goes red): put the popover back · draw `walkwayBlock` in `seatSettings` · drop `setAisleM` from `onUse` ·
 * let the walkway step past 2.0 m · let a 0 m room through.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { roomMetres, stepWalkway, walkwayWords, WALKWAY_MAX_M, WALKWAY_MIN_M } from './room-size-sheet';

const here = (f: string) => stripComments(readFileSync(join(__dirname, f), 'utf8'));
const sheet = here('room-size-sheet.tsx');
const editor = here('seating-editor.tsx');

test('1 · the sheet is the house sheet, with presets, a typed size, the walkway and one main button', () => {
  assert.match(sheet, /<Sheet\s[^>]*labelledById="seat-room-size-title"/);
  assert.match(sheet, /<PickMenu[\s\S]*?ROOM_PRESETS\.map/);
  assert.match(sheet, /<Counter[\s\S]*?label="Walkway between tables, in metres"/);
  assert.equal((sheet.match(/<ActionButton\b/g) ?? []).length, 1, 'one button in the sheet');
  assert.match(sheet, /label="Use this size"/);
  assert.match(sheet, />\s*Pick a room\s*</);
  assert.match(sheet, />\s*Or type its size\s*</);
  assert.match(sheet, />\s*Walkway between tables\s*</);
  assert.doesNotMatch(editor, /Room size &amp; scale/, 'the floating popover is gone');
  assert.match(editor, /<RoomSizeSheet\b/);
});

test('2 · the walkway lives in the sheet: ⚙ drops it, the menus keep it only for a venue', () => {
  const use = editor.slice(editor.indexOf('<RoomSizeSheet'), editor.indexOf('/>', editor.indexOf('onUse=', editor.indexOf('<RoomSizeSheet'))));
  assert.match(use, /walkwayM=\{aisleM\}/, 'the sheet opens on the walkway as it is');
  assert.match(use, /setAisleM\(walkwayM\)/, 'Use this size keeps the walkway');
  assert.match(use, /setVenue\(\{ enabled: true, width, length \}\)/, 'Use this size turns the room to scale');
  assert.match(use, /setFloorDirty\(true\)/, 'the size is saved by the floor’s own Save');
  const settings = editor.slice(editor.indexOf('const seatSettings = ('), editor.indexOf('const seatShare = ('));
  assert.ok(settings.length > 0, 'seatSettings is found');
  assert.doesNotMatch(settings, /walkwayBlock/, '⚙ no longer holds the walkway');
  assert.match(editor, /const walkwayBlock = !isVenue \? null :/, 'the menus draw the walkway only for a venue');
});

test('3 · the walkway words, range and step are the drawing’s; a bad size is refused', () => {
  assert.equal(walkwayWords(0.6).name, 'Tight');
  assert.equal(walkwayWords(0.9).name, 'Service');
  assert.equal(walkwayWords(1.2).name, 'Comfortable');
  assert.equal(walkwayWords(1.5).name, 'Roomy');
  assert.equal(stepWalkway(WALKWAY_MAX_M, 1), WALKWAY_MAX_M);
  assert.equal(stepWalkway(WALKWAY_MIN_M, -1), WALKWAY_MIN_M);
  assert.equal(stepWalkway(0.9, 1), 1);
  assert.equal(stepWalkway(0.7, -1), 0.6);
  assert.equal(roomMetres(''), null);
  assert.equal(roomMetres('0'), null);
  assert.equal(roomMetres('abc'), null);
  assert.equal(roomMetres('501'), null);
  assert.equal(roomMetres('20.3'), 20.5);
  assert.equal(roomMetres('24'), 24);
  assert.match(sheet, /disabled=\{bad\}/, 'the button is grey while the size is wrong');
});

test('4 · the room dropdown wears the house form-dropdown frame (a bare PickMenu has no edge on a white sheet in light mode)', () => {
  assert.match(sheet, /import \{[^}]*\bFORM_PICK_CLASS\b[^}]*\} from '@\/app\/_components\/form-row'/);
  assert.match(sheet, /<PickMenu[\s\S]*?className=\{`\$\{FORM_PICK_CLASS\}[^`]*`\}/, 'the room dropdown lost its frame');
});
