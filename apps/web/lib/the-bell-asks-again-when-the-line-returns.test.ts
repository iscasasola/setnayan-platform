/**
 * 🔔 THE BELL ASKS AGAIN WHEN THE LINE RETURNS (live, Admin › Problems, Dec 2026: "Unread notifications badge button —
 * failed", 4 times, came back once). The envelope learned in November (`readEnvelopeCount`) that a phone woken from
 * sleep asks before its line is back; the bell asks at the same moment and kept reporting the same no-answer read,
 * with no reason on the row.
 *   1 · `readUnreadNotificationCount` says which kind of failure it was (no answer = network; a refusal = not);
 *   2 · `pollBell` reads through `readEnvelopeCount` (asks once more after no answer) and reports the reason.
 * Sabotage: put back `report(await readUnreadNotificationCount(supabase, userId))` → (2) red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from './strip-comments';
import { readUnreadNotificationCount } from './notifications';
import type { UnreadReadFailure } from './read-retry';

function client(answer: unknown, opts: { throws?: unknown } = {}) {
  const chain: Record<string, unknown> = {};
  const q = {
    select: () => q,
    eq: () => q,
    is: () => (opts.throws ? Promise.reject(opts.throws) : Promise.resolve(answer)),
  };
  chain.from = () => q;
  return chain as unknown as SupabaseClient;
}

test('1 · readUnreadNotificationCount says which kind of failure it was', async () => {
  const quiet = console.error;
  const warn = console.warn;
  console.error = () => undefined;
  console.warn = () => undefined;
  try {
    const seen: UnreadReadFailure[] = [];
    assert.equal(await readUnreadNotificationCount(client({ count: null, status: 0, error: { message: 'TypeError: Load failed', code: '' } }), 'u', (w) => seen.push(w)), null);
    assert.equal(seen[0]?.network, true, 'no answer is a network failure');
    assert.equal(await readUnreadNotificationCount(client({ count: null, status: 403, error: { message: 'permission denied', code: '42501' } }), 'u', (w) => seen.push(w)), null);
    assert.deepEqual(seen[1], { network: false, detail: '42501 permission denied' });
    assert.equal(await readUnreadNotificationCount(client(null, { throws: new TypeError('Failed to fetch') }), 'u', (w) => seen.push(w)), null);
    assert.equal(seen[2]?.network, true);
    assert.equal(await readUnreadNotificationCount(client({ count: 4, status: 200, error: null }), 'u', (w) => seen.push(w)), 4);
    assert.equal(seen.length, 3, 'a good read says nothing');
  } finally {
    console.error = quiet;
    console.warn = warn;
  }
});

test('2 · the bell reads through the one-more-ask and reports the reason', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'lib/unread-polls.ts'), 'utf8'));
  const bell = src.slice(src.indexOf('export function pollBell('), src.indexOf('export function pollEnvelope('));
  assert.ok(bell.length > 0, 'pollBell moved — this guard is blind');
  assert.match(bell, /readEnvelopeCount\(\(onFail\) => readUnreadNotificationCount\(supabase, userId, onFail\)\)/);
  assert.match(bell, /return report\(n, why\);/);
  assert.doesNotMatch(bell, /report\(await readUnreadNotificationCount\(supabase, userId\)\)/);
});
