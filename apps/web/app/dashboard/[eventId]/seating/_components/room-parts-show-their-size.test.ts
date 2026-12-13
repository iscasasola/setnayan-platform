/**
 * room-parts-show-their-size.test.ts — owner, 6 Dec 2026, on the Cale-Ice plan (a screenshot of the stage and the dashed
 * booth boxes): *"room boxed elements can have measurements"*.
 *
 * Every boxed part of the room draws its own size on the floor, in the words its row uses (`boxSizeWords`):
 *   1 · the stage, under its word · 2 · the dance floor, across when round · 3 · the cocktail area, on its label ·
 *   4 · a booth, sign or speakers footprint, just under its box (a door's strip is the wall, it says none) · 5 · the truss.
 * A free board (no room size) has no metres, so it says none.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ed = readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8');
const layer = readFileSync(join(__dirname, 'venue-parts-layer.tsx'), 'utf8');
const after = (src: string, anchor: string, len = 900) => {
  const a = src.indexOf(anchor);
  assert.ok(a >= 0, `missing: ${anchor}`);
  return src.slice(a, a + len);
};

test('1 · the stage says its size under its word, in a sized room', () => {
  const s = after(ed, 'data-part-size="stage"', 300);
  assert.match(s, /boxSizeWords\(\(stage\.w \/ 100\) \* venue\.width, \(stage\.h \/ 100\) \* venue\.length\)/);
  const before = ed.slice(ed.indexOf('data-part-size="stage"') - 300, ed.indexOf('data-part-size="stage"'));
  assert.match(before, /venueScaled \?/, 'only where the room has metres');
});

test('2 · the dance floor says its size, across when it is round', () => {
  const s = after(ed, 'data-part-size="dance"', 300);
  assert.match(s, /boxSizeWords\(\(dance\.w \/ 100\) \* venue\.width, \(dance\.h \/ 100\) \* venue\.length, vparts\.danceShape === 'round'\)/);
});

test('3 · the cocktail area says its size on its label', () => {
  assert.match(after(ed, 'data-part-size="cocktail"', 300), /boxSizeWords\(\(cocktail\.w \/ 100\) \* venue\.width, \(cocktail\.h \/ 100\) \* venue\.length\)/);
});

test('4 · a booth, sign or speakers footprint says its size under its box; a door does not', () => {
  const s = after(ed, 'data-part-size={f.key}', 300);
  assert.match(s, /top-full/, 'under the box, clear of the name chip centred on it');
  assert.match(s, /boxSizeWords\(f\.sz\.w, f\.sz\.l\)/);
  const list = after(ed, '...booths.map((b) => ({ key: `b-${b.booth_id}`', 1400);
  for (const k of ['key: `b-${b.booth_id}`, boxed: true', 'key: `s-${sg.sign_id}`, boxed: true', "key: 'speakers', boxed: true"]) {
    assert.ok(list.includes(k), `boxed: ${k}`);
  }
  assert.match(list, /key: 'entrance', boxed: false/);
  assert.match(list, /key: 'service', boxed: false/);
});

test('5 · the truss says its size beside its word', () => {
  assert.match(after(layer, 'data-part-size="truss"', 200), /boxSizeWords\(t\.widthM, t\.lengthM\)/);
});
