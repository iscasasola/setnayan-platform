/**
 * the-room-size-sheet-holds-the-walkway.test.ts — THE ROOM SIZE SHEET (seat plan in three steps, PR B2; drawing
 * specs `prototypes/seat_plan_simple_2026-12-02/index.html` `openRoom`).
 *
 *   1 · THE SHEET IS THE HOUSE SHEET — `RoomSizeSheet` opens the one `Sheet`, picks from the shipped `ROOM_PRESETS` in the
 *       house `PickMenu`, types width × length, sets the walkway with the house `Counter`, and has ONE main button,
 *       "Use this size". The floating "Room size & scale" popover is gone from the editor.
 *   2 · THE WALKWAY LIVES IN IT — the sheet's draft walkway reaches the editor's `aisleM` through `onUse`; ⚙
 *       (`seatSettings`) no longer draws the walkway, and the menus draw it only for a venue's hall (no Room size sheet).
 *   3 · THE WORDS ARE THE DRAWING'S — Chairs in · Tight · Service · Comfortable · Roomy, held to 0.1–2.0 m in 0.1 m steps
 *       (down to 0.1 m: owner 6 Dec 2026, chairs tuck in and the plan is an estimate); a typed size out of range keeps the button grey and says why.
 *
 * Sabotage (each goes red): put the popover back · draw `walkwayBlock` in `seatSettings` · drop `setAisleM` from `onUse` ·
 * let the walkway step past 2.0 m · hold the walkway at 0.6 m again · let a 0 m room through · open the plan at 0.6 m ·
 * give room parts the walkway again.
 *
 *   5 · THE GAPS (owner 6 Dec 2026): the chair gap opens at 0.1 m; a table keeps 0.05 m from a room part; two parts, and a
 *       part and a wall, keep none.
 *   6 · AUTO ARRANGE IS TOLD THE HAND DROP'S PARTS (U14, 7 Dec): the solver's booths are the drop check's own list
 *       (`fixtureZonesFor`: each booth at its size and shape, sized signs and speakers), and the part gap is ONE number
 *       in `lib/seating`. Sabotage: tell the solver every booth is `BOOTH_FOOTPRINT_M` again · give the sheet its own copy.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { PART_TABLE_GAP_M, roomMetres, stepWalkway, walkwayMetres, walkwayWords, WALKWAY_DEFAULT_M, WALKWAY_MAX_M, WALKWAY_MIN_M } from './room-size-sheet';

const here = (f: string) => stripComments(readFileSync(join(__dirname, f), 'utf8'));
const sheet = here('room-size-sheet.tsx');
const editor = here('seating-editor.tsx');

test('1 · the sheet is the house sheet, with presets, a typed size, the walkway and one main button', () => {
  assert.match(sheet, /<Sheet\s[^>]*labelledById="seat-room-size-title"/);
  assert.match(sheet, /<PickMenu[\s\S]*?ROOM_PRESETS\.map/);
  assert.match(sheet, /<Counter[\s\S]*?label="Gap between chairs, in metres"/);
  assert.equal((sheet.match(/<ActionButton\b/g) ?? []).length, 1, 'one button in the sheet');
  assert.match(sheet, /label="Use this size"/);
  assert.match(sheet, />\s*Pick a room\s*</);
  assert.match(sheet, />\s*Or type its size\s*</);
  assert.match(sheet, />\s*Gap between chairs\s*</);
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
  // 🪑 chairs tuck in (owner 6 Dec 2026): the walkway narrows past 0.6 m, down to 0.1 m and no further — an estimate
  assert.equal(WALKWAY_MIN_M, 0.1);
  assert.equal(stepWalkway(0.6, -1), 0.5);
  assert.equal(stepWalkway(0.2, -1), 0.1);
  assert.equal(stepWalkway(0.1, -1), 0.1);
  assert.equal(stepWalkway(0.1, 1), 0.2);
  assert.equal(walkwayWords(0.1).name, 'Chairs in');
  assert.equal(walkwayWords(0.5).name, 'Chairs in');
  assert.equal(walkwayMetres(0.1), '0.1');
  assert.equal(walkwayMetres(0.6), '0.6');
  // owner 6 Dec: "walk way is different" — the table-to-table setting is the gap between chairs, not a walkway
  assert.doesNotMatch(sheet, /Walkway between tables/);
  assert.doesNotMatch(editor, /Math\.max\(0\.6,/, 'the venue hall’s − no longer stops at 0.6 m');
  assert.match(editor, /setAisleM\(\(v\) => stepWalkway\(v, -1\)\)/, 'the venue hall’s − takes the one step');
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

test('5 · the plan opens at a 0.1 m chair gap; a room part keeps 0.05 m from a table and none from a part or a wall', () => {
  assert.equal(WALKWAY_DEFAULT_M, 0.1);
  assert.equal(PART_TABLE_GAP_M, 0.05);
  assert.match(editor, /const \[aisleM, setAisleM\] = useState\(WALKWAY_DEFAULT_M\);/, 'the plan opens at the default');
  // every zone a table is checked against carries the part gap (stage, dance, cocktail, booths, signs, speakers, venue parts)
  assert.match(editor, /return pxPerMeter \? out\.map\(\(z\) => \(\{ \.\.\.z, gapPx: PART_TABLE_GAP_M \* pxPerMeter \}\)\) : out;/);
  // a moved part: 0.05 m from a table, none from another part
  assert.match(editor, /zoneDropViolation\(pxPerMeter \? \{ \.\.\.mz, gapPx: PART_TABLE_GAP_M \* pxPerMeter \} : mz, tablePoses, otherZones, \{ gapPx: gapPxNow\(\), partsGapPx: 0 \}\)/);
  assert.match(editor, /zoneDropViolation\(\{ \.\.\.zone, gapPx: PART_TABLE_GAP_M \* pxPerMeter \}, poses, \[\], \{ gapPx: 0, partsGapPx: 0 \}\)/);
  // the refusal names the gap that was broken
  assert.match(editor, /partGap \|\| hit\.zoneId \? PART_TABLE_GAP_M\.toFixed\(2\) : walkwayMetres\(aisleM\)/);
  // a booth's edge can touch the wall in a measured room
  assert.match(editor, /const loX = venueScaled && bsz \? Math\.min\(50, \(bsz\.w \/ venue\.width\) \* 50\) : lo;/);
});

test('6 · Auto arrange is told the parts a hand drop checks, at their real size, and keeps the same one part gap', async () => {
  // The solver's booths ARE the drop check's fixtures — not every booth at the 2 × 1 m default (Cale-Ice's 1.5 × 11 m wall
  // booths were 2 × 1 m to Auto arrange, which stood tables on them), not without signs and speakers.
  assert.match(editor, /const boothZones = fixtureZonesFor\(rect\);/);
  assert.match(editor, /booths: boothZones,\s*\}\);/);
  assert.match(editor, /out\.push\(\.\.\.fixtureZonesFor\(rect\)\);/, 'the drop check no longer reads the same fixtures');
  const fixtures = editor.slice(editor.indexOf('const fixtureZonesFor = '), editor.indexOf('const zonesFor = '));
  assert.match(fixtures, /partSizeOf\('booth', \{ w: b\.width_m, l: b\.length_m \}\)/, 'a booth at its stored size');
  assert.match(fixtures, /round: true/, 'a Round booth is a circle');
  assert.match(fixtures, /partSizeOf\('speakers', floorSizes\.speakers\)/);
  assert.match(fixtures, /partSizeOf\('sign', \{ w: sg\.width_m, l: sg\.length_m \}\)/);
  const arrange = editor.slice(editor.indexOf('const openArrangePreview = '), editor.indexOf('askPreview({ scope, layout, before, note: overflowNote'));
  assert.doesNotMatch(arrange, /BOOTH_FOOTPRINT_M/, 'Auto arrange sizes booths by the default again');
  // One part gap: the sheet's is lib/seating's (the solver's), not a second copy.
  const lib = await import('@/lib/seating');
  assert.equal(PART_TABLE_GAP_M, lib.PART_TABLE_GAP_M);
  assert.match(sheet, /export \{ PART_TABLE_GAP_M \} from '@\/lib\/seating';/);
  assert.doesNotMatch(sheet, /export const PART_TABLE_GAP_M\b/, 'the sheet keeps its own copy of the part gap');
});
