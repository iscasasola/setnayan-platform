/**
 * one-press-and-every-shot.test.ts — two gaps of the guest walk (25 Dec 2026).
 *
 * 1 · "Add photos from your phone" was pressed on the guest's page and had to be pressed AGAIN on the closed camera
 *     screen it opens. The first press now travels with the link and opens the door by itself, once.
 * 2 · A shot still sending when the page was reloaded was in neither half of My shots, so five taken read "2 from this
 *     phone". It is drawn from the phone's own queue — this person's only: a shared phone holds other guests' shots.
 *
 * Sabotages seen red (each restored): the owner-tag filter removed · the session route dropping `add` · any value of
 * `add` accepted · `shotsLeft` left out of the list.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asksToAddPhonePhotos, withAddPhonePhotos } from '@/lib/after-the-day-adds';
import type { QueuedShot } from '@/lib/papic-upload/schedule';
import { shotsLeftFromBefore } from './_components/waiting-shots';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('the press travels with the link, as one fixed value', () => {
  assert.equal(withAddPhonePhotos('/papic/me/t/session?next=guest'), '/papic/me/t/session?next=guest&add=phone');
  assert.equal(withAddPhonePhotos('/go'), '/go?add=phone');
  assert.equal(asksToAddPhonePhotos('phone'), true);
  for (const v of ['1', 'PHONE', '', null, undefined, ['phone', 'x']]) assert.equal(asksToAddPhonePhotos(v), false);
  const session = read('../me/[token]/session/route.ts');
  assert.match(session, /if \(asksToAddPhonePhotos\([^\n]+\)\) \{\s*decorate\.searchParams\.set\(ADD_PHONE_PHOTOS_PARAM, ADD_PHONE_PHOTOS_VALUE\)/);
});

test('the door answers it once, then takes it out of the address', () => {
  const door = read('./_components/add-phone-photos-door.tsx');
  assert.match(door, /if \(!pressed \|\| answered\.current\) return;/);
  assert.match(door, /searchParams\.delete\(ADD_PHONE_PHOTOS_PARAM\)[\s\S]{0,120}replaceState/);
});

const shot = (id: string, over: Partial<QueuedShot> = {}) =>
  ({ id, lane: 'guest', eventId: 'E1', ownerTag: 'me', media: 'photo', capturedAtMs: 100, queuedAtMs: 100, ...over }) as QueuedShot;
const who = { lane: 'guest' as const, eventId: 'E1', ownerTag: 'me', before: 1000 };

test('My shots draws what a reload found still on the phone, newest first', () => {
  const left = shotsLeftFromBefore([shot('a'), shot('b', { capturedAtMs: 300 }), shot('later', { queuedAtMs: 2000 })], who);
  assert.deepEqual(left.map((s) => s.id), ['b', 'a']);
});

test('…and never another guest’s, another event’s, or another camera’s', () => {
  const queue = [shot('other', { ownerTag: 'someone' }), shot('nobody', { ownerTag: undefined }), shot('e2', { eventId: 'E2' }), shot('seat', { lane: 'seat' })];
  assert.deepEqual(shotsLeftFromBefore(queue, who), []);
  assert.deepEqual(shotsLeftFromBefore([shot('a')], { ...who, ownerTag: null }), [], 'with no owner known, nothing is shown');
});

test('a shot the event already lists is not drawn twice', () => {
  const src = read('./_components/papic-guest-capture.tsx');
  assert.match(src, /shotsLeft\.filter\(\(sh\) => !drawnIds\.has\(sh\.id\) && !\(sh\.captureId && earlierIds\.has\(sh\.captureId\)\)\)/);
});
