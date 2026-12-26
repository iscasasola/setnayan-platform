import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AI_ASK_LIMIT, readPaidAccess } from './paid-access-watch.server';
import { PAID_ACCESS_PARTS } from './paid-access-watch';

/** The reads behind Paid access: a refusal is "couldn't check", a long list is read to its end, and nothing is written. */

const NOW = Date.parse('2026-12-27T04:00:00Z');
type Answer = { data: unknown; error: { message: string } | null };
const refused: Answer = { data: null, error: { message: 'permission denied' } };

/** A client whose tables answer from `rows` (paged by `.range`), refusing the ones in `refuse`. */
function client(
  rows: Record<string, unknown[]>,
  refuse: readonly string[] = [],
  facts: (id: string) => Answer = () => ({ data: null, error: null }),
): SupabaseClient {
  const from = (table: string) => {
    let range: [number, number] = [0, Number.MAX_SAFE_INTEGER];
    let sample = false;
    const b: unknown = new Proxy(function () {}, {
      get(_t, prop) {
        if (prop === 'then') {
          const all = sample ? [] : (rows[table] ?? []);
          const answer: Answer = refuse.includes(table) || refuse.includes('*') ? refused : { data: all.slice(range[0], range[1] + 1), error: null };
          return (ok: (v: unknown) => unknown) => Promise.resolve(answer).then(ok);
        }
        return (...args: unknown[]) => {
          if (prop === 'range') range = args as [number, number];
          if (prop === 'eq' && args[0] === 'is_sample') sample = true;
          return b;
        };
      },
    });
    return b;
  };
  return { from, rpc: async (_n: string, a: { p_event_id: string }) => facts(a.p_event_id) } as unknown as SupabaseClient;
}
const factsOf = (host_internal: boolean): Answer => ({
  data: { orders: [], comp_skus: [], host_internal, founder_seat: false, basket: [] },
  error: null,
});
const event = (id: string) => ({ event_id: id, public_id: null, display_name: id });

test('every read refused: every part is unchecked, nothing is called clean', async () => {
  assert.deepEqual(await readPaidAccess(client({}, ['*']), NOW), { findings: [], unchecked: PAID_ACCESS_PARTS });
});

test('every read answered with nothing: clean', async () => {
  assert.deepEqual(await readPaidAccess(client({}), NOW), { findings: [], unchecked: [] });
});

test('one refused table leaves only its own part unchecked', async () => {
  assert.deepEqual((await readPaidAccess(client({}, ['vendor_subscriptions']), NOW)).unchecked, ['plans']);
  assert.deepEqual((await readPaidAccess(client({}, ['maya_checkouts']), NOW)).unchecked, ['orders']);
  assert.deepEqual((await readPaidAccess(client({}, ['shop_gift_stock_entries']), NOW)).unchecked, ['credits']);
  assert.deepEqual((await readPaidAccess(client({}, ['shop_papic_wallet_entries']), NOW)).unchecked, ['wallets']);
  assert.deepEqual((await readPaidAccess(client({}, ['papic_pass_tiers']), NOW)).unchecked, ['credits', 'wallets']);
  assert.deepEqual((await readPaidAccess(client({}, ['users']), NOW)).unchecked, ['orders', 'plans', 'addons', 'extras', 'wallets']);
});

test('a long list is read to its end, so a payment on the last page still counts', async () => {
  const id = (n: number) => String(n).padStart(5, '0');
  const orders = Array.from({ length: 1201 }, (_, i) => ({ order_id: id(i), requested_total_php: 10, confirmed_total_php: null, service_key: 'X' }));
  const users = [{ user_id: 'a', is_internal: false }];
  const payments = orders.map((o) => ({ payment_id: o.order_id, order_id: o.order_id, amount_php: 10, reviewed_by_user_id: 'a' }));
  assert.deepEqual((await readPaidAccess(client({ orders, payments, users }), NOW)).findings, []);
  const short = await readPaidAccess(client({ orders, payments: payments.slice(0, -1), users }), NOW);
  assert.deepEqual(short.findings.map((f) => f.key), ['orders:01200']);
});

test('Setnayan AI: explained, not explained, and an answer that did not come', async () => {
  const events = [event('good'), event('bad'), event('silent')];
  const got = await readPaidAccess(
    client({ events }, [], (id) => (id === 'silent' ? refused : factsOf(id === 'good'))),
    NOW,
  );
  assert.deepEqual(got.findings.map((f) => f.key), ['ai:bad']);
  assert.deepEqual(got.unchecked, ['ai']);
});

test('more events than it may ask about: said, not skipped', async () => {
  const events = Array.from({ length: AI_ASK_LIMIT + 1 }, (_, i) => event(`e${i}`));
  const got = await readPaidAccess(client({ events }, [], () => factsOf(true)), NOW);
  assert.deepEqual(got, { findings: [], unchecked: ['ai'] });
});

test('🔒 look only: neither file writes, and the tab has no button that changes anything', () => {
  for (const f of ['lib/paid-access-watch.ts', 'lib/paid-access-watch.server.ts', 'app/admin/integrity-watch/_components/paid-access-tab.tsx']) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\.(insert|update|upsert|delete)\(|<form|'use server'|emitNotification|sendEmail/, f);
  }
});

test('🔒 the tab says "couldn’t check" before anything else, and "nothing to look at" only when every part was checked', () => {
  const src = readFileSync(new URL('../app/admin/integrity-watch/_components/paid-access-tab.tsx', import.meta.url), 'utf8');
  assert.match(src, /findings\.length === 0 && unchecked\.length === 0 \? \(\s*<TemplateEmpty/);
  assert.ok(src.indexOf('We couldn’t check') < src.indexOf('Nothing to look at'));
  const page = readFileSync(new URL('../app/admin/integrity-watch/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /\{openAccess === null \? ' · —' :/);
});
