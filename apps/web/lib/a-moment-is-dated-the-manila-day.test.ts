import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { topUpIsHeld, topUpStage } from '@/lib/booking-fee-top-up';
import { stripComments } from '@/lib/strip-comments';

/**
 * A SAVED MOMENT IS DATED THE MANILA DAY (30 Dec 2026).
 *
 * `reviewed_at`, `created_at`, `expires_at`… are instants. Their first ten letters are the UTC day, which is still
 * yesterday until 8 AM in Manila: a payment checked before breakfast read "reviewed" the day before, and a top-up bill
 * raised then read overdue while the database (`booking_fee_top_up_is_held`) still held it. `manilaDayKey` is the way.
 *
 * MUTATION: put `.slice(0, 10)` back on any of them → this fails.
 */
const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Read on purpose as they are stored, each with its reason. */
const AS_STORED: Readonly<Record<string, string>> = {
  'app/dashboard/[eventId]/budget/page.tsx': '`paid_at` is a plain date',
  'lib/card-merge.ts': 'a discount’s last day: the date typed on the form is saved as its own UTC midnight',
  'lib/vendor-service-drafts.ts': 'the date typed on the form is saved as its own UTC midnight',
  'lib/life-event-gate.ts': 'compared with a fixed launch day, never shown',
};

function sources(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) sources(p, out);
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

/** An `…_at` column cut to its first ten letters. `start_at` / `end_at` hold the clock on the wall, so theirs is right. */
const CUT = /\b(?!start_at|end_at)\w+_at\)?[!?]?\??\.slice\(0, ?10\)|\breviewedAt\.slice\(0, ?10\)/;

test('no saved moment is cut to its UTC day', () => {
  const files = [...sources(join(WEB, 'app')), ...sources(join(WEB, 'lib'))].map((f) => relative(WEB, f));
  assert.ok(files.length > 500, 'the scan found the source tree');
  const cut = files.filter((f) => !f.startsWith(join('app', 'dev')) && CUT.test(stripComments(readFileSync(join(WEB, f), 'utf8'))));
  assert.deepEqual(cut.sort(), Object.keys(AS_STORED).sort());
});

test('a top-up due at 2 AM in Manila is due that day, as the database reads it', () => {
  const at = '2026-12-29T18:00:00Z'; // 30 December, 2 AM
  assert.equal(topUpStage(at, '2026-12-30'), 'due_today');
  assert.equal(topUpStage(at, '2026-12-31'), 'overdue');
  assert.equal(topUpIsHeld({ kind: 'amendment_delta', status: 'pending', dueAt: at }, '2026-12-30'), true);
  assert.equal(topUpStage('2026-12-30', '2026-12-30'), 'due_today');
  assert.equal(topUpStage('not a day', '2026-12-30'), 'overdue');
});
