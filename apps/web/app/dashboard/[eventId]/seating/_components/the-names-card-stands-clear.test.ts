/**
 * the-names-card-stands-clear.test.ts — owner, 6 Dec 2026, a tapped 4-piece serpentine: *"the black part intersects"*.
 * The names card sat 6 px over the one piece tapped, covering the set's other pieces and the turn dot. It now stands
 * over the whole set (each piece's turned height) and over the dot, or hangs under the set with no room above.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ed = readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8');
const card = ed.slice(ed.indexOf('THE CARD STANDS CLEAR OF THE TABLE'), ed.indexOf('data-plan-table-names-at'));

test('the card measures the whole set, turned', () => {
  assert.match(card, /for \(const id of groupMemberIds\(st\.table_id\)\)/);
  assert.match(card, /Math\.abs\(\(g\.box\.w \/ 2\) \* Math\.sin\(th\)\) \+ Math\.abs\(\(g\.box\.h \/ 2\) \* Math\.cos\(th\)\)/);
});

test('it clears the turn dot, and flips under the set when there is no room', () => {
  assert.match(card, /const above = Math\.min\(unitTop, dotShows \? dotTop : unitTop\) - 6;/);
  assert.match(card, /const flip = above < 110 && below \+ 110 < rect\.height;/);
  assert.doesNotMatch(ed, /top: cy - half - 6/, 'the card is back over the tapped piece');
});
