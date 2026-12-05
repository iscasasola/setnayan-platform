/**
 * Live fault (Problems list, Dec 2026): `DB ZERO ROW · DELETE event_tables` — "the write matched no row — nothing
 * changed" on the seat plan. The only targeted (eq-only) DELETE on `event_tables` is `deleteTable`; the others are
 * `.in(…)` sweeps the recorder never files. A second tap on Remove, or a table a join or shrink had already taken,
 * reached it with no row left. A table already gone is done; a VISIBLE table still goes through the DELETE, so a
 * refusal by RLS is still recorded.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';

const src = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/seating/actions.ts'), 'utf8'));
const body = src.slice(src.indexOf('export async function deleteTable('), src.indexOf('export async function assignGuest('));

test('deleteTable reads the table first, says a failed read, and stops when it is already gone', () => {
  assert.ok(body.length > 0, 'deleteTable moved');
  const read = body.indexOf('error: doomedErr');
  const failed = body.indexOf('if (doomedErr) throw');
  const gone = body.indexOf('if (!doomed) {');
  const del = body.indexOf('.delete()');
  assert.ok(read > 0 && failed > read && gone > failed && del > gone, 'read → failed read → already gone → delete');
  assert.doesNotMatch(body.slice(gone, del), /\.delete\(\)/);
});

test('the one targeted DELETE on event_tables is that one', () => {
  const targeted = [...src.matchAll(/from\('event_tables'\)\s*\.delete\(\)([^;]*);/g)].filter((m) => !/\.in\(/.test(m[1]!));
  assert.equal(targeted.length, 1, targeted.map((m) => m[0]).join('\n'));
});
