/**
 * guest-import-own-list-uploads-whole.test.ts — 📏 THE EVENT'S OWN DOWNLOADED LIST UPLOADS WHOLE, HOWEVER LONG IT IS
 * (QA walk, 15 Dec 2026: a 320-guest list downloaded as Excel, one Table cell changed, uploaded — refused: "That file has
 * 320 rows — up to 200 at a time, please split it").
 *
 * The importer capped a run at 200 ROWS of the file. The download is one row per person and it is the template (owner
 * 14 Dec 2026), its Table dropdown and formulas reaching row 2,000 — so every list past 200 people could not make the
 * round trip at all, and a workbook of linked sheets is not a file a host can split. The cap is on what a run WRITES:
 * at most 200 guests added or changed and at most 200 seats moved; a row that changes nothing is not counted. A file
 * holds as many rows as the workbook covers.
 *
 *   1 · the words: rows past 2,000 · more than 200 added or changed · more than 200 seats · else nothing;
 *   2 · a 320-person list read back unchanged plans 320 "same" rows — nothing to refuse — and 201 new rows are refused;
 *   3 · the action asks it both ways: on the rows before reading anything, and on the plan's own counts.
 *
 * Sabotage: count `rows.length` against MAX_IMPORT_ROWS again → 1 and 3 go red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAX_IMPORT_FILE_ROWS, MAX_IMPORT_ROWS, importSizeRefusal, planGuestImport, readGuestFile, type ExistingGuest } from './guest-import-file';
import { guestListCsv, type ExportGuest } from './guest-export-file';
import { stripComments } from './strip-comments';

/** Distinct names without digits (the importer's name key drops them): a, b, … z, aa, ab, … */
const letters = (i: number): string => {
  let s = '';
  for (let n = i; n >= 0; n = Math.floor(n / 26) - 1) s = String.fromCharCode(97 + (n % 26)) + s;
  return s;
};
const person = (i: number): ExportGuest & ExistingGuest => ({
  guest_id: `g${i}`,
  name_prefix: null,
  first_name: `Fi${letters(i)}`,
  middle_name: null,
  last_name: `La${letters(i)}`,
  name_suffix: null,
  side: i % 2 ? 'groom' : 'bride',
  group_category: 'friends',
  role: 'guest',
  plus_one_count: 0,
  mobile: null,
  rsvp_status: 'attending',
  passed_away: false,
  plus_one_of_guest_id: null,
  display_name: null,
  rsvp_set_by: null,
  gender: null,
} as ExportGuest & ExistingGuest);
const ctx = (existing: ExistingGuest[]) => ({ offeredRoles: ['guest'], singletonRoles: [], hasSides: true, existing, roleNames: null });

test('1 · the cap is on what a run writes, in plain words', () => {
  assert.equal(MAX_IMPORT_ROWS, 200);
  assert.equal(MAX_IMPORT_FILE_ROWS, 2000);
  assert.equal(importSizeRefusal({ rows: 320 }), null, 'a 320-row file is refused for its rows alone');
  assert.equal(importSizeRefusal({ rows: 2000, toWrite: 200, seatChanges: 200 }), null);
  assert.equal(importSizeRefusal({ rows: 2001 }), 'That file has 2,001 rows — up to 2,000 at a time, please split it.');
  assert.match(importSizeRefusal({ rows: 320, toWrite: 201 }) ?? '', /^That file adds or changes 201 guests — up to 200 at a time\./);
  assert.match(importSizeRefusal({ rows: 320, toWrite: 0, seatChanges: 201 }) ?? '', /^That file changes 201 seats — up to 200 at a time\./);
});

test('2 · a 320-person list read back unchanged has nothing to write; 201 new people are still too many for one run', () => {
  const list = Array.from({ length: 320 }, (_, i) => person(i));
  const rows = readGuestFile(guestListCsv(list, { hasSides: true }));
  assert.equal(rows.length, 320);
  const same = planGuestImport(rows, ctx(list));
  assert.deepEqual(same.counts, { new: 0, changed: 0, same: 320, look: 0 });
  assert.equal(importSizeRefusal({ rows: rows.length, toWrite: same.counts.new + same.counts.changed }), null);
  // The same file against an empty list: every row is new.
  const fresh = planGuestImport(rows.slice(0, 201), ctx([]));
  assert.equal(fresh.counts.new, 201);
  assert.ok(importSizeRefusal({ rows: 201, toWrite: fresh.counts.new + fresh.counts.changed }));
});

test('3 · the action asks on the rows first, then on the plan’s own counts — never the row count against the write cap', () => {
  const act = stripComments(readFileSync(join(process.cwd(), 'app', 'dashboard', '[eventId]', 'guests', 'import', 'actions.ts'), 'utf8'));
  assert.match(act, /const tooBig = importSizeRefusal\(\{ rows: rows\.length \}\);\s*if \(tooBig\) return \{ error: tooBig \} as const;/);
  assert.match(act, /importSizeRefusal\(\{\s*rows: rows\.length,\s*toWrite: plan\.counts\.new \+ plan\.counts\.changed,\s*seatChanges: seats\.stage === 'ready' \? seats\.changes\.length : 0,\s*\}\);\s*if \(tooMuch\) return \{ error: tooMuch \} as const;/);
  assert.doesNotMatch(act, /rows\.length > MAX_IMPORT_ROWS/);
});
