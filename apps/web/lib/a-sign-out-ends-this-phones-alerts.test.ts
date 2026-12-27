/**
 * 🔕 A SIGN-OUT ENDS THIS PHONE'S GUEST ALERTS (27 Dec 2026) — with the sign-out itself, or at the next visit when it was
 * pressed with no signal; and only this phone's: never another guest's, another event's or the same guest's other phone's.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
  const later = read('app/[slug]/_components/end-alerts-later.tsx');
  assert.match(later, /if \(\(await saveGuestPushSubscription\(\{ end: eventId \}\)\)\.ok\) window\.localStorage\.removeItem\(key\)/);
  assert.match(read('app/[slug]/layout.tsx'), /<EndAlertsLater eventId=\{eventId\} \/>/);
});
