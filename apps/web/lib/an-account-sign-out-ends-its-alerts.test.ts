/**
 * 🔕 AN ACCOUNT'S ALERTS LEAVE THIS DEVICE WITH ITS SIGN-OUT (27 Dec 2026), only that account's, and never hold it up.
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { endAccountAlertsHere } from './account-alerts-end';
import { ALERTS_HERE_FIELD, endAlertsThenSend } from './account-sign-out-press';

// Next resolves `server-only` at build time; this runner has no such package.
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    return load.call(this, request, ...rest);
  };
}
const { endAccountAlertsAt } = require('./account-alerts-here.server') as typeof import('./account-alerts-here.server');
const read = (p: string) => readFileSync(join(import.meta.dirname, '..', p), 'utf8');

const g = globalThis as Record<string, unknown>;
const real = { navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'), window: g.window, document: g.document };
const nav = (value: unknown) => Object.defineProperty(globalThis, 'navigator', { value, configurable: true });
afterEach(() => {
  if (real.navigator) Object.defineProperty(globalThis, 'navigator', real.navigator);
  g.window = real.window;
  g.document = real.document;
});

type Field = { type?: string; name?: string; value?: string };
function form() {
  const fields: Field[] = [];
  g.document = { createElement: () => ({}) };
  const it = { querySelector: () => fields[0] ?? null, appendChild: (f: Field) => (fields.push(f), f) };
  return { it: it as unknown as HTMLFormElement, fields };
}
const carried = (value: string) => [{ type: 'hidden', name: ALERTS_HERE_FIELD, value }];

function browser(on: boolean, unsubscribe: () => Promise<boolean> = async () => true) {
  const seen = { ended: 0 };
  g.window = {};
  const sub = { endpoint: 'https://push.example/1', unsubscribe: async () => ((seen.ended += 1), unsubscribe()) };
  nav({ userAgent: 'Chrome', serviceWorker: { getRegistration: async () => ({ pushManager: { getSubscription: async () => (on ? sub : null) } }) } });
  return seen;
}

test('a browser: its address goes with the sign-out and the subscription ends here, whatever our server does', async () => {
  const seen = browser(true);
  const f = form();
  await endAccountAlertsHere(f.it, false);
  assert.deepEqual(f.fields, carried('https://push.example/1'));
  assert.equal(seen.ended, 1);
  await endAccountAlertsHere(f.it, false);
  assert.equal(f.fields.length, 1, 'a second press adds no second field');
});

test('another account stays on the device: the address goes along, its subscription is left alone', async () => {
  const seen = browser(true);
  const f = form();
  await endAccountAlertsHere(f.it, true);
  assert.deepEqual(f.fields, carried('https://push.example/1'));
  assert.equal(seen.ended, 0);
});

test('nothing turned on here, or no worker at all: the form goes as it was', async () => {
  const f = form();
  browser(false);
  await endAccountAlertsHere(f.it, false);
  g.window = {};
  nav({ userAgent: 'Old' });
  await endAccountAlertsHere(f.it, false);
  assert.deepEqual(f.fields, []);
});

test('the iPhone app: its address goes along as it was saved; not allowed there, none does', async () => {
  const phone = (receive: string) => {
    const listeners: Record<string, (d: unknown) => void> = {};
    g.window = {
      setTimeout,
      clearTimeout,
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'ios',
        nativePromise: async (_p: string, method: string) => {
          if (method === 'register') queueMicrotask(() => listeners.registration?.({ value: 'ABCDEF01' }));
          return { receive };
        },
        Plugins: { PushNotifications: { addListener: (e: string, cb: (d: unknown) => void) => ((listeners[e] = cb), { remove: () => {} }) } },
      },
    };
    nav({ userAgent: 'Setnayan SetnayanPush/1' });
  };
  const f = form();
  phone('denied');
  await endAccountAlertsHere(f.it, false);
  assert.deepEqual(f.fields, []);
  phone('granted');
  await endAccountAlertsHere(f.it, false);
  assert.deepEqual(f.fields, carried('abcdef01'));
});

test('the sign-out goes after the alerts, once, and also when they fail or never answer', async () => {
  const order: string[] = [];
  const send = () => void order.push('sent');
  await endAlertsThenSend({ endAlerts: async () => void order.push('ended'), send });
  assert.deepEqual(order, ['ended', 'sent']);
  await endAlertsThenSend({ endAlerts: async () => Promise.reject(new Error('no')), send });
  await endAlertsThenSend({ endAlerts: () => new Promise(() => {}), send, within: 20 });
  assert.deepEqual(order, ['ended', 'sent', 'sent', 'sent']);
});

type Row = Record<string, unknown> & { id: number };
/** The least of the two tables the server's part needs. */
function tables(rows: { push_subscriptions: Row[]; vendor_push_tokens: Row[] }, fails = false) {
  const from = (name: 'push_subscriptions' | 'vendor_push_tokens') => {
    let keep = (_r: Row) => true;
    let act: (hit: Row[]) => void = () => {};
    const q = {
      select: () => q,
      delete: () => ((act = (hit) => (rows[name] = rows[name].filter((r) => !hit.includes(r)))), q),
      update: (v: object) => ((act = (hit) => hit.forEach((r) => Object.assign(r, v))), q),
      eq: (k: string, v: unknown) => and((r) => r[k] === v),
      in: (k: string, v: unknown[]) => and((r) => v.includes(r[k])),
      then: (ok: (a: { data: Row[] | null; error: unknown }) => unknown) => {
        if (fails) return Promise.resolve({ data: null, error: { message: 'down' } }).then(ok);
        const hit = rows[name].filter(keep);
        act(hit);
        return Promise.resolve({ data: hit, error: null }).then(ok);
      },
    };
    const and = (f: (r: Row) => boolean) => {
      const was = keep;
      keep = (r) => was(r) && f(r);
      return q;
    };
    return q;
  };
  return { admin: { from } as never, rows };
}
const HERE = 'https://push.example/1';
const shopRow = (id: number, user_id: string | null, endpoint: string): Row => ({ id, user_id, token: JSON.stringify({ endpoint, keys: {} }), is_active: true });
const start = () => ({
  push_subscriptions: [
    { id: 1, user_id: 'a', endpoint: HERE },
    { id: 2, user_id: 'a', endpoint: 'https://push.example/other-phone' },
  ] as Row[],
  vendor_push_tokens: [shopRow(1, 'a', HERE), shopRow(2, 'b', HERE), shopRow(3, 'a', 'https://push.example/other-phone')],
});

test('one account leaves: only its alerts on this device end, not another account’s and not its other phone’s', async () => {
  const t = tables(start());
  await endAccountAlertsAt(t.admin, HERE, ['a']);
  assert.deepEqual(t.rows.push_subscriptions.map((r) => r.id), [2]);
  assert.deepEqual(t.rows.vendor_push_tokens.filter((r) => r.is_active).map((r) => r.id), [2, 3]);
});

test('the address stands for another account now: the one leaving takes nothing of it away', async () => {
  const rows = start();
  rows.push_subscriptions[0]!.user_id = 'b';
  const t = tables(rows);
  await endAccountAlertsAt(t.admin, HERE, ['a']);
  assert.deepEqual(t.rows.push_subscriptions.map((r) => r.id), [1, 2]);
});

test('all accounts leave: every account’s alerts on this device end', async () => {
  const t = tables(start());
  await endAccountAlertsAt(t.admin, HERE, ['b']); // the parked ones, at /auth/accounts/sign-out-all
  await endAccountAlertsAt(t.admin, HERE, ['a']); // then the active one, at /auth/sign-out
  assert.deepEqual(t.rows.push_subscriptions.map((r) => r.id), [2]);
  assert.deepEqual(t.rows.vendor_push_tokens.filter((r) => r.is_active).map((r) => r.id), [3]);
});

test('no address, no account, or a table that refuses: nothing is touched and nothing is thrown', async () => {
  const t = tables(start());
  await endAccountAlertsAt(t.admin, null, ['a']);
  await endAccountAlertsAt(t.admin, '', ['a']);
  await endAccountAlertsAt(t.admin, HERE, []);
  assert.deepEqual(t.rows, start());
  await endAccountAlertsAt(tables(start(), true).admin, HERE, ['a']);
  await endAccountAlertsAt({ from: () => { throw new Error('x'); } } as never, HERE, ['a']);
});

test('the wiring: one way to send the form, each route names only the accounts it signs out', () => {
  const hook = read('app/_components/account-sign-out.tsx');
  assert.equal((hook.match(/\.submit\.call\(/g) ?? []).length, 1);
  assert.match(hook, /void endAlertsThenSend\(\{\s*endAlerts: [^\n]*endAccountAlertsHere\(form, othersStay\)[^\n]*\n\s*send: \(\) => HTMLFormElement\.prototype\.submit\.call\(form\)/);
  const sheet = read('app/_components/account-switcher/account-switcher.tsx');
  assert.match(sheet, /const signOut = useSignOutPress\(\{ othersStay: \(data\.otherAccounts\?\.length \?\? 0\) > 0 \}\);/);
  assert.match(sheet, /const signOutAll = useSignOutPress\(\);/);
  const one = read('app/auth/sign-out/route.ts');
  assert.match(one, /if \(leaving\) await endAccountAlertsAt\(admin, [^\n]*get\(ALERTS_HERE_FIELD\), \[leaving\.id\]\);/);
  assert.ok(one.indexOf('endAccountAlertsAt(admin') < one.indexOf('supabase.auth.signOut()'));
  assert.match(read('app/auth/accounts/sign-out-all/route.ts'), /await endAccountAlertsAt\(createAdminClient\(\), address, parked\)/);
});
