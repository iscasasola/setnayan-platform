/**
 * a-picked-part-keeps-its-bar-on-a-phone.test.ts — review of #8827 and #8831 (7 Dec 2026), one root cause.
 *
 * #8827 gave a picked part (the stage, a booth, a sign, the dance floor, a door…) the table's slim thumb bar (`partBar`)
 * when 2D is the room. But on a phone the pick still raised the people sheet — modal, over the whole page — so the bar
 * sat behind it, inert, and the sheet held only the guest list under the part's name. Closing the sheet cleared the pick,
 * and the bar went with it: on a phone a part could not be resized, reshaped or removed. #8831's picked foyer hit the
 * same sheet: its parts drag only while the foyer is open, the sheet covered them, and closing it closed the foyer.
 *
 *   1 · In 2D (`roomOnly`) no pick raises the people sheet: not a table (as before), not a part, not the foyer, not a
 *       venue part.
 *   2 · Its verbs are the part bar in the thumb row — the editable part's, and also the one a peer holds (Edit / Take
 *       over · Done), which used to be drawn only inside that sheet.
 *   3 · Outside 2D (the Studio, 3D, List) a pick still raises the sheet on a phone, where the dock is drawn inside it.
 *
 * SABOTAGE (each seen RED, then restored): `!roomOnly` dropped from either effect · the view-only part dock back in the
 * sheet only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const ed = stripComments(readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8'));

test('1 · no pick raises the people sheet in 2D — a table, a part, the foyer, a venue part', () => {
  const effects = ed.slice(ed.indexOf('const seatPieceKey = seatPlanPieceKey('), ed.indexOf("const [guestsMode, setGuestsMode]"));
  const raises = [...effects.matchAll(/setPeopleOpen\(true\)/g)];
  assert.equal(raises.length, 2, 'a new way to raise the sheet on a pick');
  assert.match(effects, /if \(peopleInSheet && seatPieceKey && !roomOnly\) setPeopleOpen\(true\);/, 'a part or the foyer picked in 2D raises the sheet');
  assert.match(effects, /if \(details && peopleInSheet && vpartPicked && !roomOnly\) setPeopleOpen\(true\);/, 'a venue part picked in 2D raises the sheet');
  // The foyer is a navigator piece (place:cocktail), so the first effect is the one that held its parts behind the sheet.
  assert.match(effects, /marker: selMarker && selMarker\.kind !== 'vpart' \? \{ kind: selMarker\.kind, id: selMarker\.id \} : null/);
  // …and that sheet's close clears the pick — why a covered bar could never be reached by closing it.
  assert.match(ed, /<Sheet\s*open=\{peopleOpen\}\s*onClose=\{\(\) => \{\s*setPeopleOpen\(false\);\s*clearSelection\(\);/);
});

test('2 · in 2D a picked part wears the part bar, editable or not', () => {
  const dock = ed.slice(ed.indexOf('const dockNode: React.ReactNode = (() => {'), ed.indexOf('const dockInline = '));
  assert.match(dock, /if \(roomOnly\) \{\s*partBarParts = \{ glyph, name, panel, body: mBody \};\s*return null;\s*\}/, 'the editable part’s steps left the bar');
  const viewOnly = dock.slice(dock.indexOf("if (!canEdit && (dockPrimary === 'table' || dockPrimary === 'marker'))"), dock.indexOf("if (dockPrimary === 'picked-guest'"));
  assert.match(viewOnly, /if \(roomOnly\) \{\s*partBarParts = \{[\s\S]*?\{takeOver\}[\s\S]*?label="Done" onClick=\{clearSelection\}[\s\S]*?return null;\s*\}/, 'a part a peer holds is drawn only in the sheet');
  assert.match(ed, /tableBar \?\? \(partBarBeside \? null : partBar\) \?\? startCard/, 'the part bar is not in the thumb row');
});

test('3 · outside 2D a phone still raises the sheet, where the dock is drawn', () => {
  assert.match(ed, /const roomOnly = inGuests && !in3d && view === 'plan';/);
  assert.match(ed, /\{dockInline \? dockNode : null\}/, 'the dock left the sheet');
});
