/**
 * THEY WORKED OUR EVENT — a credit, not a booking: its words, its reasons, and the doors that must not open from it.
 * The rules themselves are in `tests/db/they-worked-our-event-is-a-credit.db.test.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creditReasons, hostCreditWords, shopCreditWords, type CreditLookRow } from './work-credits';
import { COUPLE_SUPPLIER_NOTICES } from './couple-supplier-notices';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const sql = read('../../supabase/migrations/20271407538216_they_worked_our_event.sql');

test('every word the two functions answer has its own sentence', () => {
  const answers = (fn: string) => {
    const body = sql.slice(sql.indexOf(`FUNCTION public.${fn}(`));
    const own = body.slice(0, body.indexOf('$$;'));
    return new Set([...own.matchAll(/(?:RETURN|THEN|ELSE) '([a-z_]+)'/g)].map((m) => m[1]!));
  };
  const lost = hostCreditWords(null, 'Lab Shop').text;
  const host = answers('work_credit_host');
  assert.ok(host.size >= 12, [...host].join(' '));
  for (const a of [...host, 'not_yet', 'over', 'no_date']) if (a !== 'bad_op') assert.notEqual(hostCreditWords(a, 'Lab Shop').text, lost, a);
  const shop = answers('work_credit_shop');
  assert.ok(shop.size >= 4, [...shop].join(' '));
  for (const a of [...shop, 'over']) if (!['bad_op', 'no_date'].includes(a)) assert.notEqual(shopCreditWords(a).text, lost, a);
  // Only a saved answer is said as one.
  assert.deepEqual(['added', 'again', 'removed', 'review', 'booked', 'declined', null].map((a) => hostCreditWords(a, 'x').ok), [true, true, true, true, false, false, false]);
});

test('the admin’s reasons are in the order they happened, each with its day', () => {
  const row: CreditLookRow = {
    credit_id: 'c', event_id: 'e', vendor_profile_id: 'v', status: 'asked', asked_at: '2026-12-20T00:00:00Z',
    found_at: '2026-09-03T00:00:00Z', saved_at: null, chat_at: '2026-09-10T00:00:00Z', quote_at: '2026-09-05T00:00:00Z', quote_centavos: '5000000',
    lock_asked_at: null, joined_at: null, typed_at: null,
  };
  assert.deepEqual(creditReasons(row, (d) => d.slice(5, 10), (c) => `P${c / 100}`), ['found on Setnayan 09-03', 'quoted P50000 09-05', 'chat opened 09-10']);
});

test('a credit makes no booking, no fee and no review by itself', () => {
  // The rules write three tables and no other.
  const written = new Set([...sql.matchAll(/^\s*(?:INSERT INTO|UPDATE|DELETE FROM) public\.([a-z_]+)/gm)].map((m) => m[1]));
  assert.deepEqual([...written], ['event_work_credits']);
  // The notice is told in the app only.
  assert.equal(COUPLE_SUPPLIER_NOTICES.work_credit.reach, 'app_only');
});

test('photos under a credit never count as a delivered booking', () => {
  const lib = read('lib/editorial-vendor-media.ts');
  const own = lib.slice(lib.indexOf('export async function getEditorialEligibility'));
  assert.match(own, /return \{ \.\.\.booking, adds, gate: credit\.gate, eventVendorId: null, creditId: credit\.creditId \};/);
  assert.doesNotMatch(own, /eligible:|completionConfirmed:/);
  // The page passes the fee screen on a credit only where no charge was ever made.
  assert.match(read('app/vendor-dashboard/clients/[eventId]/editorial-media/page.tsx'), /credit\.creditId !== null && feeGate\.access\.reason === 'no_charge'/);
});
