/**
 * 📐 Every part of the room has a size (owner 2 Dec 2026, "Yes, both"): stored metres or the default footprint, a ½ m
 * step held to the DB CHECK (0.5–60 m), and a save that only writes a size the screen sent.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boxSizeWords, canStepPartSize, keepPartInRoom, metresWord, partHasLength, partSizeOf, partSizeWords, stepPartSize, PART_DEFAULT_M } from './seat-plan-part-size';
import { partSizeM, seatPlanSettingsFrom } from './floor-plan-row';
import { BOOTH_FOOTPRINT_M } from './seating-3d';

test('no stored size draws the shipped default footprint', () => {
  assert.deepEqual(partSizeOf('booth', {}), { w: BOOTH_FOOTPRINT_M.w, l: BOOTH_FOOTPRINT_M.d });
  assert.deepEqual(partSizeOf('booth', { w: 3, l: null }), { w: 3, l: BOOTH_FOOTPRINT_M.d });
  assert.equal(PART_DEFAULT_M.entrance.w, 3, 'the printed plan’s entrance width');
});

test('doors have a width only; booths, signs and speakers have both', () => {
  assert.ok(!partHasLength('entrance'));
  assert.ok(!partHasLength('service'));
  assert.ok(partHasLength('booth') && partHasLength('sign') && partHasLength('speakers'));
  assert.equal(partSizeWords('entrance', { w: 3, l: 0 }), '3 m wide');
  assert.equal(partSizeWords('booth', { w: 2.5, l: 1 }), '2.5 × 1 m');
});

test('a size steps ½ m and stays inside 0.5–60 m (the DB CHECK)', () => {
  assert.equal(stepPartSize(2, 1), 2.5);
  assert.equal(stepPartSize(0.5, -1), 0.5);
  assert.equal(stepPartSize(60, 1), 60);
  assert.ok(!canStepPartSize(0.5, -1));
  assert.ok(!canStepPartSize(60, 1));
  assert.ok(canStepPartSize(2, -1));
});

test('the save clamps to the CHECK and reads "" as the default (NULL)', () => {
  assert.equal(partSizeM('0.1'), 0.5);
  assert.equal(partSizeM('99'), 60);
  assert.equal(partSizeM('2.3'), 2.5);
  assert.equal(partSizeM(''), null);
  assert.equal(partSizeM('abc'), null);
});

test('the floor save writes a part size only when the screen sent it', () => {
  const sent = new Map<string, string>([['entrance_width_m', '4'], ['speakers_width_m', '']]);
  const out = seatPlanSettingsFrom((k) => sent.get(k) ?? null);
  assert.equal(out.entrance_width_m, 4);
  assert.equal(out.speakers_width_m, null, '"" clears to the default');
  assert.ok(!('service_entrance_width_m' in out), 'an unsent size is never written');
  assert.ok(!('speakers_length_m' in out));
});

test('booths and signs carry their size through the read, the screen and the save', () => {
  const lib = readFileSync(new URL('./seating.ts', import.meta.url), 'utf8');
  assert.match(lib, /'booth_id,event_id,booth_type,label,x_pos,y_pos,sort_order,width_m,length_m,/);
  assert.match(lib, /\.select\('sign_id,event_id,label,x_pos,y_pos,rotation_deg,sort_order,width_m,length_m'\)/);
  assert.match(lib, /speakers_width_m,speakers_length_m,entrance_width_m,service_entrance_width_m/);
  // The booths' parse (and `sizeFieldsOf`) moved beside the cap they share with the editor (`lib/floor-booths-payload.ts`).
  const act =
    readFileSync(new URL('../app/dashboard/[eventId]/seating/actions.ts', import.meta.url), 'utf8') +
    readFileSync(new URL('./floor-booths-payload.ts', import.meta.url), 'utf8');
  assert.match(act, /\.\.\.sizeFieldsOf\(o\)/);
  assert.match(act, /\.\.\.\('width_m' in o \? \{ width_m: partSizeM\(o\.width_m\) \} : \{\}\)/, 'an older page never wipes a size');
});

test('a grown part slides inside the walls, and a part bigger than the room is refused', () => {
  const room = { w: 24, l: 18 };
  assert.deepEqual(keepPartInRoom({ x: 50, y: 100 }, { w: 2, l: 1 }, room), { x: 50, y: 100 - (1 / 18) * 50 }, 'on the wall, it steps in by half its length');
  assert.deepEqual(keepPartInRoom({ x: 50, y: 50 }, { w: 2, l: 1 }, room), { x: 50, y: 50 }, 'a part well inside does not move');
  const atWall = keepPartInRoom({ x: 50, y: 97 }, { w: 15, l: 9 }, room)!;
  assert.equal(atWall.y, 75, 'its far edge is the wall');
  assert.equal(keepPartInRoom({ x: 50, y: 50 }, { w: 25, l: 1 }, room), null);
});

test('📐 a boxed part says its size on the floor — to 10 cm, no trailing ".0", across for a round one', () => {
  assert.equal(metresWord(8), '8');
  assert.equal(metresWord(7.98), '8');
  assert.equal(metresWord(8.37), '8.4');
  assert.equal(metresWord(0.5), '0.5');
  assert.equal(boxSizeWords(8.37, 4), '8.4 × 4 m');
  assert.equal(boxSizeWords(6, 6, true), '6 m across');
  assert.equal(partSizeWords('booth', { w: 2.5, l: 1 }), boxSizeWords(2.5, 1), 'the row and the floor say it the same way');
});
