/**
 * 📱 A DEVICE'S ALERTS GO TO THE PEOPLE WHO ARE ON IT (27 Dec 2026): a save may free exactly the address it proves to hold.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Next resolves `server-only` at build time; this runner has no such package.
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    return load.call(this, request, ...rest);
  };
}
const { endAlertsOfThoseGone, freeAddressFor, parkedHere } = require('./device-alerts-move.server') as typeof import('./device-alerts-move.server');

type Row = Record<string, unknown> & { id: number };
type Rows = { push_subscriptions: Row[]; vendor_push_tokens: Row[] };
/** The least of the two tables these need, with SQL's own NULL (never "not in"). */
function tables(rows: Rows) {
  const from = (name: keyof Rows) => {
    const tests: Array<(r: Row) => boolean> = [];
    let act: (hit: Row[]) => void = () => {};
    const and = (f: (r: Row) => boolean) => (tests.push(f), q);
    const q = {
      select: () => q,
      delete: () => ((act = (hit) => (rows[name] = rows[name].filter((r) => !hit.includes(r)))), q),
      update: (v: object) => ((act = (hit) => hit.forEach((r) => Object.assign(r, v))), q),
      eq: (k: string, v: unknown) => and((r) => r[k] === v),
      in: (k: string, v: unknown[]) => and((r) => v.includes(r[k])),
      not: (k: string, op: string, v: string) => (assert.equal(op, 'in'), and((r) => r[k] !== null && !v.slice(1, -1).split(',').includes(String(r[k])))),
      like: (k: string, v: string) => and((r) => String(r[k]).includes(v.slice(1, -1).replace(/\\([\\%_])/g, '$1'))),
      then: (ok: (a: { data: Row[]; error: null }) => unknown) => {
        const hit = rows[name].filter((r) => tests.every((f) => f(r)));
        act(hit);
        return Promise.resolve({ data: hit, error: null }).then(ok);
      },
    };
    return q;
  };
  return { admin: { from } as never, rows };
}

const [ME, PARKED, OLD] = [1, 2, 3].map((n) => `0000000${n}-0000-4000-8000-000000000000`) as [string, string, string];
const E = 'https://push.example/a_b%c';
const web = { kind: 'web' as const, endpoint: E, p256dh: 'P', auth: 'A' };
const person = (id: number, user_id: string, o: object = {}): Row => ({ id, user_id, ...web, ...o });
const shop = (id: number, user_id: string | null, o: object = {}, keys: object = { auth: 'A', p256dh: 'P' }): Row => ({ id, user_id, is_active: true, token: JSON.stringify({ endpoint: E, expirationTime: null, keys, ...o }) });
const ids = (rows: Row[]) => rows.map((r) => r.id);
const active = (rows: Row[]) => ids(rows.filter((r) => r.is_active));

test('a person’s save frees the address from another account only when the whole subscription matches', async () => {
  const t = tables({ push_subscriptions: [person(1, OLD)], vendor_push_tokens: [] });
  await freeAddressFor({ ...web, p256dh: 'X' }, ME, t);
  await freeAddressFor({ ...web, auth: 'X' }, ME, t);
  await freeAddressFor({ ...web, endpoint: `${E}x` }, ME, t);
  await freeAddressFor({ kind: 'apns', endpoint: E }, ME, t);
  assert.deepEqual(ids(t.rows.push_subscriptions), [1], 'freed without the proof');
  await freeAddressFor(web, ME, t);
  assert.deepEqual(t.rows.push_subscriptions, []);
});

test('never the saver’s own row, and never another device', async () => {
  const t = tables({ push_subscriptions: [person(1, ME), person(2, OLD, { endpoint: 'https://push.example/else' })], vendor_push_tokens: [] });
  await freeAddressFor(web, ME, t);
  assert.deepEqual(ids(t.rows.push_subscriptions), [1, 2]);
});

test('an iPhone’s token is its proof', async () => {
  const token = 'ab'.repeat(32);
  const t = tables({ push_subscriptions: [{ id: 1, user_id: OLD, endpoint: token, kind: 'apns', p256dh: null, auth: null }], vendor_push_tokens: [] });
  await freeAddressFor({ kind: 'apns', endpoint: token }, ME, t);
  assert.deepEqual(t.rows.push_subscriptions, []);
});

test('shops: accounts gone from the device end; the saver’s other shop, a parked account’s and an unnamed row stay', async () => {
  const start = () => [shop(1, ME), shop(2, ME), shop(3, PARKED), shop(4, OLD), shop(5, null), shop(6, OLD, {}, { auth: 'X', p256dh: 'P' }), shop(7, OLD, { endpoint: `${E}x` })];
  for (const saved of [web, String(shop(0, ME).token)]) {
    const t = tables({ push_subscriptions: [], vendor_push_tokens: start() });
    await endAlertsOfThoseGone(saved, ME, { ...t, parked: [PARKED] });
    assert.deepEqual(active(t.rows.vendor_push_tokens), [1, 2, 3, 5, 6, 7]);
  }
});

test('a shop’s save also ends the personal alerts of an account gone from the device, never a parked one’s', async () => {
  const token = String(shop(0, ME).token);
  for (const [who, left] of [[OLD, []], [PARKED, [1]], [ME, [1]]] as const) {
    const t = tables({ push_subscriptions: [person(1, who)], vendor_push_tokens: [] });
    await endAlertsOfThoseGone(token, ME, { ...t, parked: [PARKED] });
    assert.deepEqual(ids(t.rows.push_subscriptions), left);
  }
});

test('a parked list that does not read back whole removes nothing, and no id of it ever reaches the question', async () => {
  const cookie = (rows: unknown) => Buffer.from(JSON.stringify(rows)).toString('base64url');
  const good = { u: PARKED, e: 'p@lab.test', n: null };
  assert.deepEqual(parkedHere(undefined), []);
  assert.deepEqual(parkedHere(cookie([])), []);
  assert.deepEqual(parkedHere(cookie([good])), [PARKED]);
  for (const bad of ['%%', cookie({}), cookie([good, { ...good, u: 'x),user_id.is.null' }]), cookie([{ ...good, u: '' }]), cookie([{ ...good, e: 5 }])]) assert.equal(parkedHere(bad), null, bad);
  const never = { from: () => assert.fail('asked with a list that is not known') } as never;
  await endAlertsOfThoseGone(web, ME, { admin: never, parked: null });
  await endAlertsOfThoseGone(web, ME, { admin: never, parked: ['x),user_id.is.null'] });
  await freeAddressFor(web, 'x),user_id.is.null', { admin: never });
});

test('something that is no whole subscription frees nothing', async () => {
  const never = { from: () => assert.fail('asked without an address') } as never;
  for (const bad of ['', 'x', '{}', JSON.stringify({ endpoint: E }), JSON.stringify({ endpoint: E, keys: { p256dh: 'P' } })]) await endAlertsOfThoseGone(bad, ME, { admin: never, parked: [] });
});

test('only the two saves ask, for the signed-in person, and only after the database refused; nothing is told', () => {
  const read = (p: string) => readFileSync(join(import.meta.dirname, '..', p), 'utf8');
  const save = read('lib/push-actions.ts').split('export async function savePushSubscription')[1]!.split('async function muteChat')[0]!;
  assert.ok(save.indexOf('isApnsDeviceToken') < save.indexOf('auth.getUser()') && save.indexOf("error: 'not_authenticated'") < save.indexOf('freeAddressFor('));
  assert.match(save, /if \(error\?\.code === '42501'\) \{\s*await \(await import\('@\/lib\/device-alerts-move\.server'\)\)\.freeAddressFor\(address, user\.id\);\s*\(\{ error \} = await save\(\)\);/);
  assert.equal((save.match(/freeAddressFor\(/g) ?? []).length, 1);
  const shopSave = read('app/vendor-dashboard/actions/push-tokens.ts').split('export async function registerPushToken')[1]!;
  assert.match(shopSave, /await \(await import\('@\/lib\/device-alerts-move\.server'\)\)\.endAlertsOfThoseGone\(token\.trim\(\), userId\);/);
  const src = read('lib/device-alerts-move.server.ts');
  assert.match(src, /console\.error\(`[^`]*\$\{what\}`, error\.code\)/);
  assert.equal((src.match(/console\./g) ?? []).length, 1, 'a second log line: does it name an account?');
  assert.doesNotMatch(src, /Promise<(?!void|string\[\])/);
});
