import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { namesForChatList, SUPPLIER_NAME_UNREADABLE, threadSupplierName, type CoupleThreadSupplierNames } from './chat-supplier-names';
import { resolveHubRoleView } from './event-hub-control';

const row = (thread_id: string, shop: string, business_name: string) => ({ thread_id, vendor_profile_id: shop, name_revealed: true, business_name, logo_url: null, screen_name: null, primary_service: null, location_city: null });
const names = (failed = false): CoupleThreadSupplierNames => ({ byThread: failed ? new Map() : new Map([['t1', threadSupplierName(row('t1', 'a', 'Sample Flowers'))]]), byShop: new Map(), failed });
const db = (data: unknown, asked: unknown[]) => ({ from: () => ({ select: () => ({ in: async (_: string, ids: string[]) => (asked.push(...ids), { data, error: data ? null : { message: 'x', code: 'x' } }) }) }) }) as never;
const threads = [{ thread_id: 't1', vendor_profile_id: 'a' }, { thread_id: 't2', vendor_profile_id: 'b' }];

test('a chat the answer leaves out carries the shop’s own name, as its person may read it', async () => {
  const asked: unknown[] = [];
  const list = await namesForChatList(db([{ vendor_profile_id: 'b', business_name: 'Sample Photos' }], asked), names(), threads);
  assert.deepEqual([...list], [['a', 'Sample Flowers'], ['b', 'Sample Photos']]);
  assert.deepEqual(asked, ['b'], 'only the one that is missing is asked');
  assert.equal((await namesForChatList(db([], []), names(), threads)).get('b'), SUPPLIER_NAME_UNREADABLE);
});

test('a read that failed is said as that, and nothing is asked when the names were read', async () => {
  const asked: unknown[] = [];
  assert.equal((await namesForChatList(db([], asked), names(true), threads)).get('a'), SUPPLIER_NAME_UNREADABLE);
  await namesForChatList(db([], asked), names(), threads.slice(0, 1));
  assert.deepEqual(asked, []);
  assert.equal((await namesForChatList(db(null, []), names(), threads)).get('b'), SUPPLIER_NAME_UNREADABLE);
});

test('the line about being the host is for a host', () => {
  const view = (isHost?: boolean) => resolveHubRoleView({ role: 'guest', standing: { measured: false } as never, slug: null, guests: { measured: false } as never, isHost }).footnote;
  assert.match(view(true), /un-be the host/);
  assert.equal(view(), 'It opens as your own signed-in page.');
  assert.match(readFileSync('app/dashboard/[eventId]/launch/page.tsx', 'utf8'), /stage: page\.phaseParam, isHost: isHostHere \}/);
});

test('the handover is the next step of whoever can send it', () => {
  assert.match(readFileSync('app/vendor-dashboard/clients/[eventId]/page.tsx', 'utf8'), /handoverSent: mayBuy && handoversMeasured \? /);
});
