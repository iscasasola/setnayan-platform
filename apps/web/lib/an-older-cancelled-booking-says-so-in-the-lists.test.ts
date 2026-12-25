/**
 * A SHOP'S LISTS SAY "CANCELLED" FOR A BOOKING CANCELLED BEFORE 25 DEC 2026, as its chat card does (owner, 25 Dec 2026:
 * after a cancel the quote reads "Cancelled" to both sides). An accepted quote still waiting to be booked is untouched.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cancelledQuoteIdsInLists, type ListedQuote } from './cancelled-quote-lists.server';

type Pick = Record<string, string | null>;
let asked: string[] | null = null;
const client = (picks: Pick[] | null) => {
  const q = {
    select: () => q,
    eq: () => q,
    in: (_: string, ids: string[]) => ((asked = ids), q),
    or: () => Promise.resolve(picks ? { data: picks, error: null } : { data: null, error: { message: 'refused' } }),
  };
  return { from: () => q } as never;
};
const quote = (event_id: string, status: string, over: Partial<ListedQuote> = {}): ListedQuote => ({
  proposal_id: `q-${event_id}-${status}`, status, created_at: '2026-12-02', event_id, resolved_at: '2026-12-03T00:00:00Z', ...over,
});
const standing = (event_id: string): Pick => ({ event_id, lock_request_state: null, lock_agreed_at: null, lock_request_cancelled_at: null });
const undone = (event_id: string, at: string): Pick => ({ event_id, lock_request_state: 'cancelled', lock_agreed_at: '2026-12-04', lock_request_cancelled_at: at });

test('1 · accepted with no pick left is cancelled; accepted and waiting to be booked is not', async () => {
  const ids = await cancelledQuoteIdsInLists(client([standing('b')]), 'v', [quote('a', 'accepted'), quote('b', 'accepted'), quote('c', 'superseded'), quote('d', 'sent')]);
  assert.deepEqual([...ids].sort(), ['q-a-accepted', 'q-c-superseded']);
  assert.deepEqual(asked, ['a', 'b'], 'only the accepted ones are asked about');
});

test('2 · an agreed booking undone after the accept is cancelled; a quote accepted since is a new one', async () => {
  const ids = await cancelledQuoteIdsInLists(client([undone('a', '2026-12-05T00:00:00Z'), undone('b', '2026-12-01T00:00:00Z')]), 'v', [quote('a', 'accepted'), quote('b', 'accepted')]);
  assert.deepEqual([...ids], ['q-a-accepted']);
});

test('3 · an older accepted quote under a newer one is not called cancelled', async () => {
  const ids = await cancelledQuoteIdsInLists(client([]), 'v', [quote('a', 'accepted'), quote('a', 'sent', { created_at: '2026-12-09' })]);
  assert.equal(ids.size, 0);
});

test('4 · a refused read calls nothing cancelled that the rows do not say', async () => {
  const ids = await cancelledQuoteIdsInLists(client(null), 'v', [quote('a', 'accepted'), quote('c', 'superseded')]);
  assert.deepEqual([...ids], ['q-c-superseded']);
});

test('5 · both of the shop’s lists ask it', () => {
  for (const file of ['app/vendor-dashboard/clients/[eventId]/page.tsx', 'app/vendor-dashboard/proposals/surface.tsx'])
    assert.match(readFileSync(join(process.cwd(), file), 'utf8'), /await cancelledQuoteIdsInLists\(/, file);
});
