/**
 * the-people-step-table-tap-raises-its-sheet.test.ts — walkthrough of PR #8695 (3 Dec 2026), two FAILs:
 *
 *   1 · A tap on a table on 2D in the People step opened nothing. On a computer the table's press is
 *       `onHubPointerDown`, which returned early for `runTap` but never remembered the tap; on a phone the List
 *       mounted already holding the table's key, so `SeatList`'s doorbell (ONE key added) never rang.
 *   2 · "Move here"'s toast and its Undo were drawn behind the table's full-screen sheet: the toast sat in the
 *       thumb row's slot, the sheet on <body> over it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const here = join(process.cwd(), 'app/dashboard/[eventId]/seating/_components');
const ED = stripComments(readFileSync(join(here, 'seating-editor.tsx'), 'utf8'));
const PHONE = stripComments(readFileSync(join(here, 'seat-plan-phone.tsx'), 'utf8'));

test('a computer table press in a non-Tables step remembers the tap, so the canvas lift runs runTap', () => {
  const hub = ED.slice(ED.indexOf('const onHubPointerDown = '), ED.indexOf('const onMarkerPointerDown'));
  const early = hub.slice(0, hub.indexOf('if (!touchTakes())'));
  assert.match(early, /seatStep !== 'tables'/);
  assert.match(early, /tapRef\.current = \{ kind: 'table', id: t\.table_id, sx: e\.clientX, sy: e\.clientY \}/);
  // …and the canvas lift turns a still press into runTap, which opens the table in People.
  assert.match(ED, /if \(tap && e && Math\.hypot\(e\.clientX - tap\.sx, e\.clientY - tap\.sy\) <= 8\) runTap\(tap\)/);
  // 4 Dec 2026: the tap also asks for the lock when the plan is not editable yet. 9 Dec 2026 (drawing #8920, decision 2):
  // it picks the table and brings it close; the menu's People lists who sits there OVER the plan (`tablePeopleSheet`),
  // and "See in the list" is the way on to the full table card (`openTablePeople`).
  assert.match(ED, /if \(stepsOn && seatStep === 'people' && tap\.kind === 'table'\) \{\s*if \(!canEdit\) touchTakes\(\);\s*setSelMarker\(null\);\s*setHighlightId\(tap\.id\);\s*requestAnimationFrame\(\(\) => zoomToTable\(tap\.id\)\);\s*return;\s*\}/);
});

test('People on a picked table lists its people over the plan; the list is one press on', () => {
  assert.match(ED, /people: \{ onClick: \(\) => setPeopleSheetFor\(st\.table_id\) \}/, 'the table\'s People does not open its people');
  const sheet = ED.slice(ED.indexOf('const tablePeopleSheet ='), ED.indexOf('const boothCardRow'));
  assert.match(sheet, /<SeatPeoplePanel\s+table=\{peopleTable\}/, 'the people over the plan are not the shipped panel');
  assert.match(sheet, /setPeopleSheetFor\(null\);\s*openTablePeople\(id\);/, '"See in the list" does not open the table card');
  assert.match(ED, /\{boothPicker\}\s*\{tablePeopleSheet\}/, 'the people sheet is not drawn');
});

test('openTablePeople rings the doorbell after the List is drawn — one key, on a later frame', () => {
  const fn = ED.slice(ED.indexOf('const openTablePeople = '), ED.indexOf('const goStep = '));
  assert.match(fn, /onSelectView\('list'\)/);
  assert.match(fn, /requestAnimationFrame\(\(\) => requestAnimationFrame\(\(\) => setFaceOpen\(new Set\(\[unit\.key\]\)\)\)\)/);
  // Not added at once: the list would mount already holding it and nothing rises.
  assert.doesNotMatch(fn, /setFaceOpen\(\(c\)/);
});

test('the seat toast stands on <body>, over the table sheet, not inside the thumb row slot', () => {
  const fn = PHONE.slice(PHONE.indexOf('export function SeatToast'), PHONE.indexOf('function AutoArrange'));
  assert.match(fn, /createPortal\(pill, document\.body\)/);
});
