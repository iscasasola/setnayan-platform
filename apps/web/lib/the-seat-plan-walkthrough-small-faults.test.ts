/**
 * the-seat-plan-walkthrough-small-faults.test.ts — the smaller faults from the walkthrough of PR #8695 (3 Dec 2026):
 *
 *   1 · a full table's group button read "Seat 0 of 1 here" → it says why nobody fits;
 *   2 · a placed table's shape read "Round (10 seats)" on a 4-seat table → the shape alone, its count is beside it;
 *   3 · the side list / 2D said "Barkada", the List card and sheet "Table 2" → the card reads the name the table shows;
 *   4 · a table deleted and left within ~3 s was not saved (the lock went back first) → held deletes are written first.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { seatAllButtonWords } from '@/lib/seat-list-drop';
import { TABLE_SHAPE_WORD, TABLE_TYPE_CATALOG } from '@/lib/seat-plan-engine';

const dir = join(process.cwd(), 'app/dashboard/[eventId]/seating/_components');
const ED = stripComments(readFileSync(join(dir, 'seating-editor.tsx'), 'utf8'));
const LOCK = stripComments(readFileSync(join(dir, 'use-seating-lock.ts'), 'utf8'));

test('1 · nobody fits: the button says why, never "Seat 0 of N here"', () => {
  assert.equal(seatAllButtonWords(0, 1, String, 0), 'This table is full');
  assert.equal(seatAllButtonWords(0, 3, String, 2), 'Not enough seats here');
  assert.equal(seatAllButtonWords(2, 3, String, 2), 'Seat 2 of 3 here');
  assert.equal(seatAllButtonWords(3, 3, String, 5), 'Seat all 3 here');
});

test('2 · a placed table names its shape with no seat count; the picker keeps the full label', () => {
  for (const c of TABLE_TYPE_CATALOG) assert.doesNotMatch(TABLE_SHAPE_WORD[c.type], /\(|\d/, c.type);
  assert.equal(TABLE_SHAPE_WORD.round_10, 'Round');
  assert.equal(TABLE_SHAPE_WORD.long_banquet_6, 'Long banquet');
  assert.match(ED, /buttonText=\{TABLE_SHAPE_WORD\[m\.table_type\]\}/);
  assert.match(ED, /shape: TABLE_SHAPE_WORD\[t\.table_type\]/);
  assert.doesNotMatch(ED, /: TABLE_TYPE_LABEL\[u\.lead\.table_type\]\}/);
});

test('3 · the List card and its sheet read the name the table shows (nameOf), like the side list and 2D', () => {
  const face = ED.slice(ED.indexOf('const faceUnits'), ED.indexOf('const isNearestSponsor'));
  assert.match(face, /label: u\.members\.length > 1 \? u\.label : nameOf\(u\.lead\)/);
});

test('4 · a held table delete is written before the lock is given back (Done and leaving)', () => {
  assert.match(ED, /const \{ flush \} = deleteWithUndo\(/);
  assert.match(ED, /heldDeleteFlushes\.current\.add\(flush\)/);
  assert.match(ED, /useSeatingLock\(eventId, me\.name, liveHolderHeartbeatAt, \{\s*beforeRelease:/);
  // Both release paths go through giveBack, which waits on beforeRelease first.
  const give = LOCK.slice(LOCK.indexOf('const giveBack = '), LOCK.indexOf('const giveBack = ') + 400);
  assert.match(give, /beforeReleaseRef\.current\?\.\(\)[\s\S]*\.then\(\(\) => createClient\(\)\.rpc\('release_seating_editor_lock'/);
  assert.equal((LOCK.match(/rpc\('release_seating_editor_lock'/g) ?? []).length, 1, 'one release call, inside giveBack');
});

test('5 · − on a table whose top chair is taken moves that guest down first, then takes the chair (owner 4 Dec)', () => {
  const dec = ED.slice(ED.indexOf('const decSeat = '), ED.indexOf('const incSeat = '));
  assert.match(dec, /seatGuestHere\(t, mover\.guest_id, c\.moveDown\.to, \[\], \(landed\) => \{\s*if \(!landed\) return;\s*toggleSeat\(t\.table_id, seat, true\)/);
  assert.match(ED, /locked: occ\.map\(\(g\) => g\?\.seat_locked === true\)/);
});
