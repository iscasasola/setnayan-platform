/**
 * 🔕 A SIGN-OUT ENDS THIS PHONE'S GUEST ALERTS (27 Dec 2026) — with the sign-out itself, or at the next visit when it was
 * pressed with no signal; and only this phone's: never another guest's, another event's or the same guest's other phone's.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ALERTS_END_KEY, ALERTS_ON_KEY, watchAlertsEnd } from './guest-alerts-end';
import { GUEST_ALERTS_COOKIE, endAlertsHere } from './guest-alerts-here.server';

const read = (f: string) => readFileSync(join(import.meta.dirname, '..', f), 'utf8');

function phone(value: string | null, refuse = false) {
  const jar = new Map(value === null ? [] : [[GUEST_ALERTS_COOKIE, value]]);
  const removed: unknown[] = [];
  const on = {
    jar: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n)! } : undefined), delete: (n: string) => jar.delete(n) }),
    remove: async (held: unknown) => (refuse ? { message: 'no' } : (removed.push(held), null)),
  };
  return { on, removed, holds: () => jar.has(GUEST_ALERTS_COOKIE) };
}
const HELD = 'event-a guest-1 https://push.example/one';
const ROW = { eventId: 'event-a', guestId: 'guest-1', endpoint: 'https://push.example/one' };

test('the one row this browser holds goes, and nothing else', async () => {
  const p = phone(HELD);
  assert.equal(await endAlertsHere({ eventId: 'event-a' }, p.on), true);
  assert.deepEqual([p.removed, p.holds()], [[ROW], false]);
  // Signing out of everything names no event.
  const all = phone(HELD);
  await endAlertsHere({}, all.on);
  assert.deepEqual(all.removed, [ROW]);
});

test('another event’s sign-out, the same guest’s new link and a phone with no alerts change nothing', async () => {
  for (const scope of [{ eventId: 'event-b' }, { eventId: 'event-a', keepFor: 'guest-1' }]) {
    const p = phone(HELD);
    assert.equal(await endAlertsHere(scope, p.on), true);
    assert.deepEqual([p.removed, p.holds()], [[], true]);
  }
  const none = phone(null);
  assert.equal(await endAlertsHere({ eventId: 'event-a' }, none.on), true);
  assert.deepEqual(none.removed, []);
  // Another guest of the same event opens their invitation on this phone.
  const lent = phone(HELD);
  await endAlertsHere({ eventId: 'event-a', keepFor: 'guest-2' }, lent.on);
  assert.deepEqual(lent.removed, [ROW]);
});

test('a refused delete is not the end of it: the phone still knows, and is asked again', async () => {
  const p = phone(HELD, true);
  const was = console.error;
  console.error = () => {};
  try {
    assert.equal(await endAlertsHere({ eventId: 'event-a' }, p.on), false);
  } finally {
    console.error = was;
  }
  assert.equal(p.holds(), true);
});

test('every way a pass leaves this browser asks for it, and a sign-out with no signal is finished later', () => {
  const session = read('lib/guest-session.ts');
  const body = (name: string) => session.slice(session.indexOf(`export async function ${name}(`)).split('\n}\n')[0]!;
  assert.match(body('clearGuestSession'), /await endAlertsHere\(\{ eventId \}\)/);
  assert.match(body('setGuestSession'), /await endAlertsHere\(\{ eventId: payload\.event_id, keepFor: payload\.guest_id \}\)/);
  assert.match(read('app/auth/sign-out/route.ts'), /await endAlertsHere\(\);/);
  assert.match(read('app/[slug]/sign-out/route.ts'), /await clearGuestSession\(/);

  const save = read('app/[slug]/seat/actions/guest-push-actions.ts');
  assert.match(save, /await rememberAlertsHere\(\{ eventId: guest\.event_id, guestId: guest\.guest_id, endpoint: sub\.endpoint \}\)/);
  assert.match(save, /if \('end' in sub\) return \(await endAlertsHere\(/);
  assert.match(read('app/[slug]/layout.tsx'), /<EndAlertsLater eventId=\{eventId\} \/>/);
});

/** The browser of a guest: what it stores, whether alerts are allowed, and whether our server ends them when asked. */
function browser(o: { permission: string; stored: string[] }) {
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { window: g.window, document: g.document, Notification: g.Notification, navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator') };
  const kept = new Map(o.stored.map((k) => [k, '1']));
  const heard: Record<string, (e?: unknown) => void> = {};
  const listen = { addEventListener: (t: string, f: () => void) => void (heard[t] = f), removeEventListener: (t: string) => void delete heard[t] };
  const alerts = { permission: o.permission };
  const server = { ok: true };
  const asked: string[] = [];
  g.window = { ...listen, localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } };
  g.document = { ...listen, visibilityState: 'visible' };
  g.Notification = alerts;
  Object.defineProperty(globalThis, 'navigator', { value: { permissions: { query: async () => listen } }, configurable: true });
  const settle = () => new Promise((r) => setTimeout(r, 5));
  let stop = () => {};
  return {
    asked,
    kept: () => [...kept.keys()].sort(),
    server,
    open: async () => {
      stop = watchAlertsEnd('event-a', async (id) => (asked.push(id), { ok: server.ok }));
      await settle();
    },
    allow: async (permission: string) => {
      alerts.permission = permission;
      heard.change?.();
      await settle();
    },
    close: () => stop(),
    done: () => {
      stop();
      for (const k of ['window', 'document', 'Notification'] as const) g[k] = before[k];
      if (before.navigator) Object.defineProperty(globalThis, 'navigator', before.navigator);
    },
  };
}

test('alerts turned off in the browser end here too: at once on an open page, else at the next visit, for every event', async () => {
  const b = browser({ permission: 'granted', stored: [ALERTS_ON_KEY] });
  try {
    await b.open();
    assert.deepEqual(b.asked, [], 'alerts that are on were ended');
    await b.allow('denied');
    assert.deepEqual([b.asked, b.kept()], [[''], []]);
  } finally {
    b.done();
  }
  // Turned off while no page was open; our server refuses at first: still owed at the visit after.
  const later = browser({ permission: 'default', stored: [ALERTS_ON_KEY] });
  try {
    later.server.ok = false;
    await later.open();
    assert.deepEqual([later.asked, later.kept()], [[''], [ALERTS_ON_KEY]]);
    later.close();
    later.server.ok = true;
    await later.open();
    assert.deepEqual([later.asked, later.kept()], [['', ''], []]);
  } finally {
    later.done();
  }
});

test('a sign-out with no signal ends this event’s at the next visit; a phone that never turned them on asks nothing', async () => {
  const b = browser({ permission: 'granted', stored: [ALERTS_ON_KEY, `${ALERTS_END_KEY}event-a`] });
  try {
    await b.open();
    assert.deepEqual([b.asked, b.kept()], [['event-a'], [ALERTS_ON_KEY]]);
  } finally {
    b.done();
  }
  for (const permission of ['default', 'denied', 'granted']) {
    const never = browser({ permission, stored: [] });
    try {
      await never.open();
      assert.deepEqual(never.asked, []);
    } finally {
      never.done();
    }
  }
});

test('no event named means whichever this browser holds, and the cookie page says how long it is kept', async () => {
  const p = phone(HELD);
  assert.equal(await endAlertsHere({ eventId: '' }, p.on), true);
  assert.deepEqual([p.removed, p.holds()], [[ROW], false]);
  assert.match(read('app/[slug]/seat/_components/guest-push-prompt.tsx'), /if \(result\.ok\) alertsAreOnHere\(\);/);
  const page = read('app/(shell)/cookies/page.tsx');
  const row = page.slice(page.indexOf(`name: '${GUEST_ALERTS_COOKIE}'`)).split('  },')[0]!;
  assert.match(row, /keeps: 'until you sign out or turn alerts off, at most 400 days'/);
  assert.match(read('lib/guest-alerts-here.server.ts'), /KEEP_SECONDS = 400 \* 24 \* 60 \* 60;/);
});
