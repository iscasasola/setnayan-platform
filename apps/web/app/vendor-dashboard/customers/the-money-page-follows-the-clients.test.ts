/**
 * Clients › Money follows the clients a teammate has: the owner and a Shop Manager read the whole shop, an Account and a
 * Branch Manager the clients given to them, and a read that did not answer is never drawn as nothing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from '@/lib/strip-comments';
import { paginate } from '@/lib/paginate';
import { readAllPagesOfEvents } from '@/lib/read-all-pages';
import { readVendorPaydayInstallments } from '@/lib/vendor-payday-read';
import { readDepositsAwaitingAcknowledgement, readLaterPaymentsAwaiting } from '@/lib/vendor-overview-desk-reads';
import { clientMoneyReach } from '@/lib/vendor-role';
import type { MoneyViewData } from './_components/money-view';

globalThis.React = React;
const code = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

type Asked = { table: string; ins: Array<[string, unknown[]]> };
/** A client that answers every read with `rows`, and keeps which `in.()` lists it was asked with. */
function client(rows: Array<Record<string, unknown>>, fail = false) {
  const asked: Asked[] = [];
  const from = (table: string) => {
    const q: Asked = { table, ins: [] };
    asked.push(q);
    const b: Record<string, unknown> = {
      then: (ok: (v: unknown) => unknown) => {
        const mine = rows.filter((r) => q.ins.every(([col, ids]) => !(col in r) || ids.includes(r[col])));
        return Promise.resolve(fail ? { data: null, error: { message: 'refused' }, count: null } : { data: mine, error: null, count: mine.length }).then(ok);
      },
    };
    for (const m of ['select', 'eq', 'is', 'not', 'or', 'order', 'range', 'gt', 'maybeSingle']) b[m] = () => b;
    b.in = (col: string, ids: unknown[]) => (q.ins.push([col, ids]), b);
    return b;
  };
  return { db: { from } as unknown as SupabaseClient, asked };
}

test('how far each role reads the shop’s money', async () => {
  const reach = (role: string, duty: string | null) => clientMoneyReach(client([{ role, duty, branch_id: null }]).db, 'me', 'shop');
  assert.equal(await reach('owner', null), 'shop');
  assert.equal(await reach('admin', 'shop_manager'), 'shop');
  assert.equal(await reach('agent', 'account_manager'), 'given');
  assert.equal(await reach('agent', 'branch_manager'), 'given');
  assert.equal(await reach('agent', 'shop_manager'), 'given', 'the rank decides, not the word alone');
  for (const duty of ['helper', 'marketing', 'event_crew']) assert.equal(await reach('viewer', duty), 'no', duty);
  assert.equal(await clientMoneyReach(client([], true).db, 'me', 'shop'), 'unread');
});

test('the payments to confirm are asked for the given clients only, and no given client asks nothing', async () => {
  const rows = [{ vendor_id: 'b1', event_id: 'mine' }, { vendor_id: 'b2', event_id: 'theirs' }];
  const c = client(rows);
  const first = await readDepositsAwaitingAcknowledgement(c.db, 'shop', 'vendor_id, event_id', new Set(['mine']));
  assert.deepEqual(first.rows.map((r) => r.event_id), ['mine']);
  assert.deepEqual(c.asked[0]!.ins, [['event_id', ['mine']]], 'narrowed in the question, not after the answer');
  const later = client([]);
  await readLaterPaymentsAwaiting(later.db, 'shop', true, new Set(['mine']));
  assert.deepEqual(later.asked[0]!.ins[0], ['event_id', ['mine']]);
  const none = client(rows);
  assert.deepEqual(await readDepositsAwaitingAcknowledgement(none.db, 'shop', 'vendor_id, event_id', new Set()), { rows: [], error: null, complete: true });
  assert.equal(none.asked.length, 0);
  assert.equal((await readDepositsAwaitingAcknowledgement(client(rows).db, 'shop', 'vendor_id, event_id')).rows.length, 2, 'the whole shop when no list is named');
});

test('many given clients are asked in parts, and a part that fell short makes the read short', async () => {
  const ids = new Set(Array.from({ length: 250 }, (_, i) => `e${i}`));
  const parts: number[] = [];
  const all = await readAllPagesOfEvents(ids, async (part) => (parts.push(part!.length), { rows: part!, error: null, complete: true }));
  assert.deepEqual([parts, all.rows.length, all.complete], [[100, 100, 50], 250, true]);
  let n = 0;
  assert.equal((await readAllPagesOfEvents(ids, async () => ({ rows: [], error: null, complete: ++n < 2 }))).complete, false);
});

test('the payments are asked for by the shop, and a database without that question is never read as ₱0', async () => {
  const db = (byShop: boolean) => {
    const asked: unknown[] = [];
    const rpc = (_name: string, args?: { p_vendor_profile_id: string }) => {
      asked.push(args?.p_vendor_profile_id ?? null);
      const refused = !byShop && args !== undefined;
      const b: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(refused ? { data: null, error: { message: 'no such function', code: 'PGRST202' }, count: null } : { data: [], error: null, count: 0 }).then(ok) };
      for (const m of ['eq', 'order', 'range']) b[m] = () => b;
      return b;
    };
    return { asked, client: { rpc } as unknown as SupabaseClient };
  };
  const now = db(true);
  assert.equal((await readVendorPaydayInstallments(now.client, { shop: 's1', ownLogin: false })).complete, true, 'a teammate is answered');
  assert.deepEqual(now.asked, ['s1']);
  const old = db(false);
  const mate = await readVendorPaydayInstallments(old.client, { shop: 's1', ownLogin: false });
  assert.deepEqual([mate.rows, mate.complete, mate.notForThisLogin, old.asked], [[], false, true, ['s1']]);
  const own = db(false);
  assert.equal((await readVendorPaydayInstallments(own.client, { shop: 's1', ownLogin: true })).complete, true);
  assert.deepEqual(own.asked, ['s1', null], 'the shop’s own login is asked the older way');
  for (const f of ['app/vendor-dashboard/customers/page.tsx', 'app/vendor-dashboard/customers/_components/money-segment.tsx', 'app/vendor-dashboard/clients/[eventId]/page.tsx', 'lib/vendor-store-graphs.server.ts', 'lib/vendor-overview.ts']) {
    assert.match(code(f), /readVendorPaydayInstallments\([^)]*shop/, f);
  }
});

const DATA: MoneyViewData = {
  today: '2026-12-30',
  totals: null,
  window: 'month',
  windowHref: () => '/x',
  rows: paginate([], undefined),
  openCount: 0,
  toConfirm: 0,
  rowHref: () => '/x',
  pager: { param: 'mpage', keep: '' },
  retryHref: '/x',
  theirClientsOnly: true,
  notForRole: true,
  fees: null,
  year: { receivedPhp: 15000, payments: 1, months: [] },
  legacy: [],
  wallet: null,
};

test('Money for somebody with their own clients says so, and has nothing of the shop’s account with Setnayan', async () => {
  const { MoneyView } = await import('./_components/money-view');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const html = (d: MoneyViewData) => renderToStaticMarkup(React.createElement(MoneyView, { data: d }));
  const theirs = html(DATA);
  assert.match(theirs, /The payments of your clients only\./);
  assert.match(theirs, /can’t load here for your role yet/);
  assert.doesNotMatch(theirs, /Retry|₱0|owe Setnayan|wallet|Booking fees/i);
  assert.match(theirs, /₱15,000 received/);
  assert.doesNotMatch(html({ ...DATA, year: 'locked' }), /This year|See plans/, 'the plan is the shop’s');
  const shop = html({ ...DATA, theirClientsOnly: false, notForRole: false, fees: { billsRead: true, bills: [], copyFor: () => assert.fail(), waived: [] }, wallet: { read: true, title: 'Shop wallet', line: '', href: '/w' } });
  assert.match(shop, /owe Setnayan/);
  assert.match(shop, /Retry/);
  assert.doesNotMatch(shop, /your clients only/);
});

test('the page asks whose clients before it reads with the server’s rights', () => {
  const s = code('app/vendor-dashboard/customers/_components/money-segment.tsx');
  const at = (x: string) => (assert.ok(s.includes(x), x), s.indexOf(x));
  assert.ok(at("if (reach === 'unread') return <RoleNotRead inside />") < at('await Promise.all(['));
  assert.ok(at('if (!wholeShop && !(given instanceof Set)) return <RoleNotRead inside />') < at('await Promise.all(['));
  assert.match(s, /fetchVendorLedgerEarnings\(admin, vendorProfileId, theirs\)/);
  assert.match(s, /wallet && search\.wallet === '1'/, 'the address of the wallet opens nothing for them');
  const today = code('app/vendor-dashboard/page.tsx');
  assert.ok(today.indexOf('if (!vendorRole) return <RoleNotRead />') > 0);
  assert.ok(today.indexOf('if (!vendorRole) return <RoleNotRead />') < today.indexOf('createAdminClient()'), 'Today is the whole shop’s: an unread role is not a yes');
});
