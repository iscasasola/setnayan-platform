/**
 * 📸 THE PHOTOBOOTH TOOL IS CLOSED TO EVERY SHOP UNTIL IT IS SOLD (27 Dec 2026) — as the Bouquet Maker stood before its
 * sale: a Setnayan admin gets in, no shop does, a refused read is never "open", and the RECORD step asks too, so a
 * screen that forgot could not spend a shop's credits.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module from 'node:module';

const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const realLoad = loader._load;
loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
  return request === 'server-only' ? {} : realLoad.call(this, request, ...rest);
};

type Person = { account_type?: string; is_internal?: boolean; is_team_member?: boolean } | null;
function client(person: Person, error: { message: string } | null = null) {
  const asked: string[] = [];
  const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: person, error }) };
  return { asked, from: () => chain, rpc: async (fn: string) => (asked.push(fn), { data: true, error: null }) };
}
const who = { vendorProfileId: 'v', userId: 'u', eventId: 'e' };

test('closed to a shop, open to a Setnayan admin, and a refused read is never open', async () => {
  const { readBoothToolOpen, BOOTH_TOOL_ON_SALE } = await import('./booth-tool.server');
  const ask = (c: ReturnType<typeof client>) => readBoothToolOpen(c as never, who);
  assert.equal(BOOTH_TOOL_ON_SALE, false);
  const shop = client({ account_type: 'vendor' });
  assert.deepEqual(await ask(shop), { status: 'ok', data: false });
  assert.deepEqual(shop.asked, [], 'not on sale: no plan can open it');
  assert.deepEqual(await ask(client({ account_type: 'admin' })), { status: 'ok', data: true });
  assert.deepEqual(await ask(client({ is_team_member: true })), { status: 'ok', data: true });
  assert.deepEqual(await ask(client(null)), { status: 'ok', data: false });
  assert.deepEqual(await ask(client(null, { message: 'refused' })), { status: 'unread' });
});

test('the setup and the record both ask, before a camera is made or a credit is spent', () => {
  const setup = readFileSync('lib/supplier-shot-photos.server.ts', 'utf8');
  assert.ok(setup.indexOf("access: 'locked'") > 0 && setup.indexOf("access: 'locked'") < setup.indexOf("rpc('supplier_shot_camera'"));
  const record = readFileSync('app/papic/actions.ts', 'utf8');
  const gate = record.indexOf('await supplierCameraRefusal(');
  assert.ok(gate > 0 && gate < record.indexOf("rpc('supplier_shot_record'"));
  assert.match(record, /return open\.data \? null : 'not_owned';/);
});
