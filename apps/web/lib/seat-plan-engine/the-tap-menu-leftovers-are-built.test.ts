/**
 * 👆 THE TAP MENU'S LEFTOVERS (drawing PR #8920, approved 9 Dec 2026; built in #8954 except what its hand-over listed as
 * not built). Three of those are held here:
 *
 *   1 · "1 of 2" and What is here (drawing § 3, "Pieces that overlap"): `stackPlace` says where the pick stands in the
 *       stack under the tap; both pick paths (the phone's tap and the computer's click) keep that stack; the small menu
 *       draws the count and lists the pieces in the house `Sheet`, and a row picks through the one `selectTable` /
 *       `selectMarker`.
 *   2 · The computer's keys (drawing § 3, "Phone versus computer"): R turns the picked table where its menu has Turn,
 *       `/` opens Find, Tab walks the step's own pieces — only while nothing on the page holds the focus.
 *   3 · A custom booth prints its own name in 3D too (owner, 9 Dec 2026, decision 3): the open slot's board reads the
 *       one `boothPresenceLabel`, the rule the 2D plan and the A3 print already use.
 *
 * SABOTAGE (each seen RED, then restored): `stackPlace` returning `i` (test 1 counts from 0) · `here={tapHere}` dropped
 * from the part's menu (test 1) · the 3D board back on `SETNAYAN_BOOTH_PROMO_LABEL` alone (test 3).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { boothPresenceLabel, SETNAYAN_BOOTH_PROMO_LABEL } from '@/lib/seating';
import { stackPlace } from './pick-under';

const WEB = join(__dirname, '../..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const ED = read('app/dashboard/[eventId]/seating/_components/seating-editor.tsx');
const MENU = read('app/dashboard/[eventId]/seating/_components/seat-tap-menu.tsx');
const OBJ = read('app/_components/plan3d/venue-objects.tsx');

test('1 · "1 of 2": where the pick stands in the stack under the tap', () => {
  const stack = ['vpart:truss:t1', 'dance:dance'];
  assert.deepEqual(stackPlace(stack, 'vpart:truss:t1'), { n: 1, of: 2 });
  assert.deepEqual(stackPlace(stack, 'dance:dance'), { n: 2, of: 2 });
  assert.equal(stackPlace(stack, 'table:a'), null, 'a pick from elsewhere (Find, the rail) says no count');
  assert.equal(stackPlace(['table:a'], 'table:a'), null, 'one piece alone says no count');
  assert.equal(stackPlace(stack, null), null);
});

test('1 · both pick paths keep the stack, and the menu draws the count and What is here', () => {
  assert.match(ED, /const under = pickAgain\(pressed\.sx, pressed\.sy, `\$\{pressed\.kind\}:\$\{pressed\.id\}`\);\s*keepStack\(pressed\.sx, pressed\.sy, `\$\{under\.kind\}:\$\{under\.id\}`\);/, 'the phone tap forgets the stack');
  assert.match(ED, /const under = pickAgain\(e \? e\.clientX : d\.sx, e \? e\.clientY : d\.sy, `\$\{d\.kind\}:\$\{d\.id\}`\);\s*keepStack\(/, 'the computer click forgets the stack');
  // Only this step's pieces are counted, and never while a guest, a link or a swap waits for a table.
  assert.match(ED, /pickedId \|\| pickedGroupId \|\| linkFrom \|\| swapFrom \? \[\] : pickStackAt\(document, x, y\)\.filter\(stepLetsPick\)/);
  // Any other pick drops it.
  assert.match(ED, /if \(pickStack && pickStack\.chosen !== pickedKeyNow\) setPickStack\(null\);/);
  // Both menus wear it.
  assert.equal(ED.match(/here=\{tapHere\}/g)?.length, 2, 'a table or a part lost its "1 of 2"');
  // A row picks the way a tap does.
  const pick = ED.slice(ED.indexOf('const pickByKey = '), ED.indexOf('const herePlace = '));
  assert.match(pick, /selectTable\(k\.id\)/);
  assert.match(pick, /selectMarker\(/);
  // The names are the plan's own (Find's one list), never a second naming.
  assert.match(ED, /const pieceNameByKey = \(key: string\): string => planPieces\(\)\.find/);
  assert.match(ED, /for \(const p of planPieces\(\)\)/, 'Find no longer reads the one list of names');
  // The card: the count is a button on the name line; What is here is the house Sheet.
  assert.match(MENU, /data-seat-tap-here=\{`\$\{here\.n\}\/\$\{here\.of\}`\}/);
  assert.match(MENU, /<Sheet open onClose=\{\(\) => setHereOpen\(false\)\}[\s\S]{0,400}What is here/);
  assert.match(MENU, /data-seat-tap-here-row=\{r\.key\}/);
});

test('2 · the computer keys: R turn · / Find · Tab next piece', () => {
  assert.match(ED, /if \(planKeysRef\.current\(e\)\) \{\s*e\.preventDefault\(\);\s*return;\s*\}/, 'the key listener does not ask the plan first');
  const keys = ED.slice(ED.indexOf('planKeysRef.current = (e: KeyboardEvent)'), ED.indexOf('planKeysRef.current = (e: KeyboardEvent)') + 2200);
  assert.match(keys, /if \(!roomOnly \|\| e\.metaKey \|\| e\.ctrlKey \|\| e\.altKey\) return false;/, 'a shortcut of the browser is taken');
  assert.match(keys, /input\[data-seats-search\]/, '/ does not open Find');
  assert.match(keys, /tapMenuFor\(tapStep, 'table'\)\.actions\.includes\('turn'\)[\s\S]{0,200}rotateTable\(t, 45\)/, 'R turns where the menu has no Turn, or by another angle');
  assert.match(keys, /e\.key === 'Tab' && pickedKeyNow && \(document\.activeElement === null \|\| document\.activeElement\.tagName === 'BODY'\)/, 'Tab is taken from the page\'s own buttons');
  assert.match(keys, /planPieces\(\)\.map\(\(p\) => p\.key\)\.filter\(stepLetsPick\)/, 'Tab walks another step\'s pieces');
});

test('3 · a custom booth prints its own name on the 3D board too', () => {
  assert.equal(boothPresenceLabel({ event_vendor_id: null, label: 'Photo wall', booth_type: 'custom' }), 'Photo wall');
  assert.equal(boothPresenceLabel({ event_vendor_id: null, label: 'Mobile bar', booth_type: 'mobile_bar' }), SETNAYAN_BOOTH_PROMO_LABEL);
  assert.match(OBJ, /const signWord = boothPresenceLabel\(\{ event_vendor_id: null, label: booth\.label, booth_type: booth\.kind \}\)\.toUpperCase\(\);/);
  assert.equal(OBJ.match(/<SetnayanBoothSign w=\{w\} word=\{signWord\} \/>/g)?.length, 2, 'a booth shape still draws SETNAYAN for a custom booth');
  // The invitation line is the promotion's only: a custom booth links to no one.
  assert.match(OBJ, /if \(promo\) \{[\s\S]{0,200}YOUR SUPPLIER HERE/);
});
