/**
 * 👈 THE SEATING ROWS DELETE BY THEIR SWIPE (owner 2026-11-03, DECISION_LOG "SWIPE LEFT TO DELETE ON EVERY LIST ROW —
 * NO VISIBLE ✕ ON ROWS") — each swipe reaches the SAME handler its ✕ / Remove used to, with Undo:
 *
 *   · a seated guest's row (seat list)  → `onRemove` → the editor's `unseat`, whose Undo re-seats on the same chair
 *   · a table's row (both lists)        → `requestRemoveUnit` (asks when people sit there) → `removeTables` (Undo)
 *   · a keep-apart rule's row           → `removeKeepApart` (Undo)
 *   · a walkthrough zone's card         → the same "lose the walk video" ask, then `deleteWalkthroughZone` (Undo)
 *
 * And the seat list's press-and-hold DRAG is untouched: a row still carries `data-seat-drag`, and the swipe lets go of
 * a finger held still (`SWIPE_HOLD_MS` = the list's own `HOLD_MS`, 300 ms).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { SWIPE_HOLD_MS } from '@/app/_components/swipe-to-delete';
import { SEAT_HOLD_MS } from '@/lib/seat-list-drop';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (p: string) => stripComments(readFileSync(join(HERE, p), 'utf8'));

test('1 · a seated guest: no red Remove — the row is the swipe, the same onRemove; the drag still lifts on a hold', () => {
  const list = read('_components/seat-list.tsx');
  assert.doesNotMatch(list, /data-testid="seat-row-remove"/);
  assert.match(list, /<SwipeToDelete\s+key=\{key\}\s+label=\{`Remove \$\{g\.name\} from the seat`\}[\s\S]*?onRemove\(g\.id\);/);
  assert.match(list, /data-seat-drag=\{canEdit \? g\.id : undefined\}/, 'the row lost its drag');
  // 19 Nov 2026: the drag's hold is the motion standard's ONE hold (350 ms, via SEAT_HOLD_MS), no longer a 300 typed
  // to equal the swipe's. What must hold is the ORDER: the swipe lets go of a still finger BEFORE the row lifts.
  assert.match(list, /const HOLD_MS = SEAT_HOLD_MS;/, 'the drag holds for a time of its own');
  assert.ok(SWIPE_HOLD_MS <= SEAT_HOLD_MS, 'the row would lift while the swipe still holds the finger');
  const ed = read('_components/seating-editor.tsx');
  // 10 Dec 2026 (owner: seat changes wait for Done, no Undo): the swipe's removal waits in the list; Discard puts it back.
  const unseat = ed.slice(ed.indexOf('const unseat = '), ed.indexOf('const removeTables = '));
  assert.match(unseat, /queueSeat\(\{/, 'a swiped removal writes before Done');
  assert.doesNotMatch(unseat, /pushUndo\(|runGated\(/, 'a swiped removal writes at once, or has an Undo again');
});

test('2 · a table and a rule: their rows are the swipe — the same ask, then Undo', () => {
  const ed = read('_components/seating-editor.tsx');
  assert.equal((ed.match(/label=\{`Delete \$\{u\.label\}`\}[\s\S]{0,400}?requestRemoveUnit\(u\);/g) ?? []).length, 2, 'both table lists swipe to the same ask');
  assert.doesNotMatch(ed, /aria-label=\{`Delete \$\{u\.label\}`\}/);
  assert.doesNotMatch(ed, /aria-label="Remove keep-apart rule"/);
  assert.match(ed, /onDelete=\{\(\) => removeKeepApart\(r\)\}/);
  assert.match(ed, /const removeKeepApart = [\s\S]*?deleteWithUndo\(/);
  assert.match(ed, /<UndoToastHost \/>/);
});

test('3 · a walkthrough zone: the card is the swipe — the same ask, then Undo', () => {
  const wm = read('walkthrough/_components/walkthrough-manager.tsx');
  assert.doesNotMatch(wm, /aria-label=\{`Delete \$\{zone\.label\}`\}/);
  assert.match(wm, /if \(!confirm\(`Delete “\$\{zone\.label\}”\? Its tables keep their seats — they just lose the walk video\.`\)\) return close\(\);\s*deleteWithUndo\(\{[\s\S]*?commit: \(\) => deleteWalkthroughZone\(eventId, zone\.zoneId\)/);
});
