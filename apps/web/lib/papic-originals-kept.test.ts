/**
 * 📸 MEMORIES SAYS THIS EVENT'S MONTHS, NEVER A TYPED "3 MONTHS" (Phase 8 · Host 2, owner question 30, 8 Dec 2026).
 *
 *   1. The days → months words: the plain hold, Event Pro's and Event Ultra's read as 3, 6 and 12; unread is said.
 *   2. The ⚙ sheet and Download all read the ONE reader (the sweep's own SQL term) and type no months.
 * The SQL half (the term agrees with the clock, a comp adds nothing) is tests/db/memories-says-how-long-originals-are-kept.db.test.ts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { originalsKeptMonths, originalsKeptWords } from '@/lib/papic-originals-kept';
import { FULL_RES_POST_EVENT_GRACE_DAYS } from '@/lib/papic-fullres-drop-core';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · days to months: 3 · 6 · 12, and an unread hold is said', () => {
  assert.equal(originalsKeptMonths(FULL_RES_POST_EVENT_GRACE_DAYS), 3);
  assert.equal(originalsKeptMonths(FULL_RES_POST_EVENT_GRACE_DAYS + 92), 6);
  assert.equal(originalsKeptMonths(365), 12);
  assert.equal(originalsKeptMonths(366), 12);
  assert.equal(originalsKeptWords(3), '3 months');
  assert.equal(originalsKeptWords(1), '1 month');
  assert.match(originalsKeptWords(null), /Couldn’t read/);
});

test('2 · the ⚙ and Download all read the one reader and type no months', () => {
  const reader = read('lib/papic-originals-kept.server.ts');
  assert.match(reader, /\.rpc\('papic_event_fullres_extra_keep_days', \{ p_event_id: eventId \}\)/);
  assert.match(reader, /return null;/, 'a failed read must be said, never a guessed hold');
  for (const rel of [
    'app/dashboard/[eventId]/memories/_components/memories-settings.tsx',
    'app/dashboard/[eventId]/memories/download-all/page.tsx',
  ]) {
    const src = read(rel);
    assert.match(src, /readOriginalsKeptMonths\(eventId\)/, `${rel} does not read the hold`);
    assert.doesNotMatch(src, /\b3 months\b|three months/i, `${rel} types the months again`);
  }
});
