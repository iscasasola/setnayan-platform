/**
 * seat-plan-look-of-guest.test.ts — A GUEST'S SEAT LOOK IS SAVED BY THEM, NARROWED TO THEIR DRESS CODE, AND DRAWN AS
 * SAVED (seat plan step E; storage `guests.seat_look`, owner GO 2026-12-03).
 *
 *   1. the look read back: nothing saved → the role's default (not picked); a saved pick the dress code no longer
 *      allows is narrowed part by part; a good pick is kept;
 *   2. the save (`saveMySeatLook`) takes the guest from their SESSION, never from its arguments, narrows the pick
 *      before the one UPDATE, and writes only `seat_look` of that guest at that event;
 *   3. the room, the save and the guest's Me door all place a guest through `seatLookPlaceOf` (one answer to "which
 *      outfits may this guest wear"), and the room still reads, never writes;
 *   4. the shared guest read never names `seat_look` — a column the database lacks would empty every guest list.
 *
 * SABOTAGES (2026-12-03, each landed (occurrence count before → after) → RED → restored): the update keyed on
 * `String(picked)` instead of `session.guest_id` (10→9) → RED · `const look = picked as SeatLook` instead of
 * `sanitizeSeatLook(picked …)` (1→0) → RED · a `"seat_look"` constant in lib/guests.ts (0→1) → RED · the room's
 * saved look replaced by `null` (1→0) → RED.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';
import { allowedOutfits, coloursFor, defaultSeatLook, type SeatDressCode } from './seat-plan-look';
import { seatLookOf, type SeatLookPlace } from './seat-plan-look-of-guest';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...p: string[]) => stripComments(readFileSync(join(WEB, ...p), 'utf8'));

const GOWN: SeatDressCode = { style: 'long_gown', colours: null };
const place: SeatLookPlace = { role: 'guestw', code: GOWN, codeLabel: 'Long gown' };

test('nothing saved reads as the role default; a saved pick is narrowed to the dress code, a good one kept', () => {
  assert.deepEqual(seatLookOf(place, null), defaultSeatLook('guestw', GOWN));
  assert.equal(seatLookOf(place, null).picked, false);

  const allowed = allowedOutfits('guestw', GOWN);
  assert.ok(allowed.length > 1, 'the long-gown code allows one outfit only — this test cannot tell a kept pick from the default');
  const second = allowed[1]!;
  const kept = seatLookOf(place, { outfit: second.key, colour: 'not-a-colour', skin: null, hair: '??', bangs: '??', picked: true });
  assert.equal(kept.outfit, second.key, 'an allowed outfit the guest picked was not kept');
  assert.equal(kept.picked, true);
  assert.equal(kept.colour, coloursFor(second, GOWN)[0], 'a colour outside the outfit was kept');

  const narrowed = seatLookOf(place, { outfit: 'no-such-outfit', picked: true });
  assert.equal(narrowed.outfit, allowed[0]!.key, 'an outfit outside the dress code was drawn');
  assert.equal(seatLookOf(place, 'junk').picked, false, 'a stored value that is not an object was read as a pick');
});

const ACTIONS = read('app', '[slug]', 'actions.ts');
const SAVE = ACTIONS.slice(ACTIONS.indexOf('export async function saveMySeatLook'));

test('the save takes the guest from their session, narrows the pick, and writes one column of that guest', () => {
  assert.ok(SAVE.length > 100, 'saveMySeatLook is gone — this guard is blind');
  const body = SAVE.slice(0, SAVE.indexOf('\n}\n') + 2);
  assert.match(body, /^export async function saveMySeatLook\(eventId: string, picked: unknown\)/, 'the save takes more than the event and the pick');
  assert.match(body, /const session = await readGuestSessionForEvent\(eventId\)/, 'the save does not read the guest session');
  assert.match(body, /session\.event_id !== eventId/, 'the session is not held to this event');
  const update = body.indexOf('.update(');
  assert.ok(update > 0, 'the save writes nothing');
  assert.ok(body.indexOf('sanitizeSeatLook(picked') > 0 && body.indexOf('sanitizeSeatLook(picked') < update, 'the pick is stored before it is narrowed');
  assert.match(body.slice(update), /^\.update\(\{ seat_look: seatLookToStored\(look\) \}\)\s*\.eq\('guest_id', session\.guest_id\)\s*\.eq\('event_id', eventId\)/, 'the write is not one column of the session guest at this event');
  assert.equal((body.match(/\.update\(/g) ?? []).length, 1, 'the save writes more than once');
  assert.match(body, /seatLookPlaceOfGuest\(/, 'the save does not ask the one place which looks are allowed');
});

test('the room, the save and the Me door place a guest the one way; the room reads and never writes', () => {
  const room = read('app', 'dashboard', '[eventId]', 'seating', 'lab', '_components', 'seating-room.tsx');
  assert.match(room, /seatLookOf\(seatLookPlaceOf\(outfit, seatOutfit\), savedLooks\.byGuest\.get\(g\.guest_id\)\)/, 'the room does not draw the saved look');
  assert.match(room, /fetchSeatLooks\(supabase, eventId\)/, 'the room does not read the saved looks');
  assert.doesNotMatch(room, /saveMySeatLook|seat_look:|\.update\(\{ seat_look/, 'the room writes a look');

  const hub = read('app', '[slug]', '_components', 'site-body.tsx');
  assert.match(hub, /seatLookPlaceOfGuest\(\{/, 'the Me door does not ask the one place which looks are allowed');
  assert.match(hub, /<ChooseYourLook\b/, 'the Me door is not drawn');
  const door = read('app', '[slug]', '_components', 'choose-your-look.tsx');
  assert.match(door, /await saveMySeatLook\(eventId, picked\)/, 'Save look does not reach the save');
  assert.match(door, /if \(!res\.ok\) \{\s*setError\(res\.message\)/, 'a failed save is not said');
  assert.match(door, /setLook\(res\.look\)/, 'the door shows the draft, not what was saved');
});

test('the shared guest read never names seat_look (a missing column would empty every guest list)', () => {
  const guests = read('lib', 'guests.ts');
  assert.ok(guests.includes('export async function fetchGuestsByEventMeasured'), 'the shared guest read moved — this guard is blind');
  assert.doesNotMatch(guests, /seat_look/);
});
