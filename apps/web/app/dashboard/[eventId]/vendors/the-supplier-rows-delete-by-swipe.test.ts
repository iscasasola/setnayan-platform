/**
 * 👈 THE SUPPLIER PAGES' ROWS DELETE BY THEIR SWIPE (owner 2026-11-03, DECISION_LOG "SWIPE LEFT TO DELETE ON EVERY LIST
 * ROW — NO VISIBLE ✕ ON ROWS") — each swipe reaches the SAME write its ✕ / Remove used to, with Undo:
 *
 *   · My list (3 Dec 2026)              → no ✕ on a row; the ★ press is the un-pick (`removeBuildPick`)
 *   · a saved set (Your sets)           → `deleteBudgetBuild` with Undo (re-saved from its snapshot)
 *   · your note in a working folder     → `deleteWorkingNoteAction` (event_id · vendor_id · note_id), Undo
 *   · a line on a booked package        → `removeItemFromPackage` (event_id · booking_id · item_id), Undo
 *
 * SABOTAGE (seen RED, then restored, 2026-11-03): the confirm dropped from the plan's delete → test 2 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (p: string) => stripComments(readFileSync(join(HERE, p), 'utf8'));

test('1 · My list: no ✕ on any row — un-picking is the ★ press, and "Take off my list" lives on the card (S6)', () => {
  // 3 Dec 2026 (drawing suppliers_simplest_2026-12-02): "Your team" and its candidate swipe left with the Build tab.
  // My list draws no remove control on a row at all; the ★ (the one `removeBuildPick`) is the soft take-back.
  const list = read('_components/my-list.tsx');
  assert.doesNotMatch(list, /<X\b|aria-label=\{?`?Remove/, 'a ✕ came back onto a My list row');
  assert.match(list, /await removeBuildPick\(\{ eventId, planGroupId: row\.planGroupId as string, vendorId: row\.vendorId \}\)/);
});

test('2 · a saved set: the row is the swipe — it deletes with Undo (Undo, so no confirm: only the irreversible asks)', () => {
  const sets = read('_components/sets-sheet.tsx');
  assert.match(sets, /<SwipeToDelete\s+key=\{r\.id\}\s+as="li"\s+label=\{`Delete \$\{r\.name\}`\}[\s\S]*?remove\(r\.card\);/);
  assert.match(sets, /return r\.saved \? \(\s*<SwipeToDelete/, 'the unsaved row has nothing to delete');
  const del = sets.slice(sets.indexOf('const remove = (card: BuildCard)'));
  assert.match(del, /writes\.remove\(\{ eventId, buildId: card\.id \}\)[\s\S]*?undo: \(\) => run\(\[\(\) => writes\.save\(/, 'a delete with no way back');
});

test('3 · your note: no trash — the note is the swipe, the same deleteWorkingNoteAction, with Undo', () => {
  const notes = read('[vendorId]/workspace/_components/working-folder-notes.tsx');
  assert.doesNotMatch(notes, /aria-label="Remove your note"/);
  assert.match(notes, /canDeleteWorkingNote\(user\.id, n\) \? \(\s*<WorkingNoteSwipe\b/);
  const swipe = read('[vendorId]/workspace/_components/working-note-swipe.tsx');
  assert.match(swipe, /fd\.set\('event_id', eventId\);\s*fd\.set\('vendor_id', vendorId\);\s*fd\.set\('note_id', noteId\);\s*return deleteWorkingNoteAction\(fd\);/);
});

test('4 · a line on a booked package: no Remove button — the row is the swipe, the same removeItemFromPackage, with Undo', () => {
  const page = read('packages/[bookingId]/page.tsx');
  assert.doesNotMatch(page, /<form action=\{removeItemFromPackage\}>/);
  assert.match(page, /isLocked \? \(\s*<PackageItemSwipe\b/);
  const swipe = read('packages/[bookingId]/_components/package-item-swipe.tsx');
  assert.match(swipe, /fd\.set\('event_id', eventId\);\s*fd\.set\('booking_id', bookingId\);\s*fd\.set\('item_id', itemId\);\s*const answer = await removeItemFromPackage\(fd\);/);
});
