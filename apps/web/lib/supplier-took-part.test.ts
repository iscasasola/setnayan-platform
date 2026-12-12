/**
 * supplier-took-part.test.ts — the screen offers a review exactly when the database takes it.
 *
 * `reviewState` + `withSupplierPart` mirror `host_review_booking_is_complete` (20271384371144): "30 days after the event
 * date" completes a booking with a shop only once the supplier took part. Each way of taking part is proven, the
 * booking nobody answered is proven closed, and the source list is compared with the newest SQL definition.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { reviewState } from '@/lib/completion-handshake';
import { SUPPLIER_BROUGHT_SOURCES, withSupplierPart } from '@/lib/supplier-took-part';

type Answer = { data: unknown; error: unknown };
function stub(byTable: Record<string, Answer>, reads: string[] = []): SupabaseClient {
  return {
    from(table: string) {
      reads.push(table);
      const b: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'in']) b[m] = () => b;
      b.then = (ok: (v: unknown) => unknown) => Promise.resolve(byTable[table] ?? { data: [], error: null }).then(ok);
      return b;
    },
  } as unknown as SupabaseClient;
}

const NOW = Date.parse('2026-12-12T00:00:00Z');
const LONG_PAST = '2026-06-01';
const row = {
  vendor_id: 'b1',
  status: 'contracted',
  completion_status: null as string | null,
  service_marked_complete_at: null as string | null,
  customer_confirmed_received_at: null as string | null,
};
const booking = (over: Record<string, unknown> = {}): Answer => ({
  data: [{ vendor_id: 'b1', event_id: 'e1', marketplace_vendor_id: 'shop', linked_vendor_profile_id: null, lock_agreed_at: null, source: 'host_marketplace_search', ...over }],
  error: null,
});
async function stateOf(tables: Record<string, Answer>, r = row, date = LONG_PAST) {
  const { rows, unread } = await withSupplierPart(stub(tables), [r], () => date, NOW);
  return { state: reviewState(rows[0]!, date, NOW), unread };
}

test('a shop that never took part: the date alone opens nothing', async () => {
  assert.deepEqual(await stateOf({ event_vendors: booking() }), { state: 'awaiting_vendor', unread: false });
});

for (const [what, tables] of [
  ['said yes to the lock', { event_vendors: booking({ lock_agreed_at: '2026-05-01T00:00:00Z' }) }],
  ...SUPPLIER_BROUGHT_SOURCES.map((source) => [`brought the booking (${source})`, { event_vendors: booking({ source }) }] as const),
  ['sent a hand-over', { event_vendors: booking(), booking_handovers: { data: [{ event_vendor_id: 'b1' }], error: null } }],
  ['had a quote accepted', { event_vendors: booking(), vendor_proposals: { data: [{ event_id: 'e1', vendor_profile_id: 'shop' }], error: null } }],
  ['is not a shop at all', { event_vendors: booking({ marketplace_vendor_id: null }) }],
] as ReadonlyArray<readonly [string, Record<string, Answer>]>) {
  test(`a month past the event, a supplier who ${what} can be reviewed`, async () => {
    assert.equal((await stateOf(tables)).state, 'reviewable');
  });
}

test('an accepted quote from ANOTHER shop on the same event does not count', async () => {
  const tables = { event_vendors: booking(), vendor_proposals: { data: [{ event_id: 'e1', vendor_profile_id: 'other' }], error: null } };
  assert.equal((await stateOf(tables)).state, 'awaiting_vendor');
});

test('the other ways to complete do not wait for this read', async () => {
  assert.equal((await stateOf({ event_vendors: booking() }, { ...row, status: 'delivered' })).state, 'reviewable');
  assert.equal((await stateOf({ event_vendors: booking() }, { ...row, customer_confirmed_received_at: '2026-06-02T00:00:00Z' })).state, 'reviewable');
  assert.equal((await stateOf({ event_vendors: booking() }, { ...row, service_marked_complete_at: '2026-12-10T00:00:00Z' })).state, 'awaiting_confirm');
});

test('an event not 30 days past costs no read', async () => {
  const reads: string[] = [];
  await withSupplierPart(stub({}, reads), [row], () => '2026-12-01', NOW);
  assert.deepEqual(reads, []);
});

test('a refused read is said, and leaves the answer to the database', async () => {
  const refused = { data: null, error: { code: '42501', message: 'permission denied' } };
  assert.deepEqual(await stateOf({ event_vendors: refused }), { state: 'reviewable', unread: true });
  assert.deepEqual(await stateOf({ event_vendors: booking(), booking_handovers: refused }), { state: 'reviewable', unread: true });
});

test('the source list is the one in the newest host_review_booking_is_complete', () => {
  const dir = new URL('../../../supabase/migrations/', import.meta.url);
  const newest = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .reverse()
    .map((f) => readFileSync(new URL(f, dir), 'utf8'))
    .find((sql) => /FUNCTION public\.host_review_booking_is_complete\([^)]*\)\s*RETURNS/.test(sql));
  const body = newest?.split(/FUNCTION public\.host_review_booking_is_complete\([^)]*\)\s*RETURNS/)[1] ?? '';
  const list = /ev\.source IN \(([^)]*)\)/.exec(body)?.[1] ?? '';
  assert.deepEqual([...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort(), [...SUPPLIER_BROUGHT_SOURCES].sort());
});
