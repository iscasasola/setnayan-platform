/**
 * Unit suite for the day-of check-in QR-payload parser. The parser must accept
 * every format a printed Setnayan guest QR actually encodes (invitation
 * `?invite=` URLs, seating print-pack `?g=` URLs, bare tokens) and reject
 * everything else — a wrong match at the venue door checks in the wrong guest.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseGuestQrPayload, guestInitials, arrivalsAmongComing } from './checkin';

// Synthetic 32-hex fixture in the shape of guests.qr_token — not a credential.
const TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'; // gitleaks:allow

test('parses the invitation URL format (?invite=)', () => {
  assert.equal(
    parseGuestQrPayload(`https://www.setnayan.com/maria-jose?invite=${TOKEN}`),
    TOKEN,
  );
});

test('parses the seating print-pack format (?g=)', () => {
  assert.equal(parseGuestQrPayload(`https://www.setnayan.com/maria-jose?g=${TOKEN}`), TOKEN);
});

test('parses a bare 32-hex token, normalizing case', () => {
  assert.equal(parseGuestQrPayload(TOKEN.toUpperCase()), TOKEN);
  assert.equal(parseGuestQrPayload(`  ${TOKEN}  `), TOKEN);
});

test('prefers ?invite= when both params are present', () => {
  const other = 'ffffffffffffffffffffffffffffffff';
  assert.equal(
    parseGuestQrPayload(`https://www.setnayan.com/x?invite=${TOKEN}&g=${other}`),
    TOKEN,
  );
});

test('rejects non-guest payloads', () => {
  assert.equal(parseGuestQrPayload(''), null);
  assert.equal(parseGuestQrPayload('hello world'), null);
  assert.equal(parseGuestQrPayload('https://www.setnayan.com/maria-jose'), null);
  // table QR (?t=) is NOT a guest token
  assert.equal(parseGuestQrPayload(`https://www.setnayan.com/x?t=${TOKEN}`), null);
  // wrong token shape inside the right param
  assert.equal(parseGuestQrPayload('https://www.setnayan.com/x?invite=tooshort'), null);
  assert.equal(
    parseGuestQrPayload(`https://www.setnayan.com/x?invite=${TOKEN}zz`),
    null,
  );
  // a different site carrying the right-shaped token still parses — the desk
  // then fails closed because the token won't match any guest on THIS event.
});

test('guestInitials covers the avatar fallback shapes', () => {
  assert.equal(guestInitials('Elena Santos'), 'ES');
  assert.equal(guestInitials('Cher'), 'C');
  assert.equal(guestInitials('Maria Clara dela Cruz'), 'MC');
  assert.equal(guestInitials('   '), '?');
});

// ── 🚪 W1 (9 Dec 2026): the desk counts arrivals AMONG the guests coming; everyone else apart ──
test('W1 · the walker’s case: 1 attending, 2 no-reply, a no-reply checks in → 0 / 1 attending, +1 apart', () => {
  const guests = [
    { guestId: 'coming', rsvpStatus: 'attending' },
    { guestId: 'noreply-a', rsvpStatus: 'pending' },
    { guestId: 'noreply-b', rsvpStatus: 'pending' },
  ];
  const r = arrivalsAmongComing(guests, ['noreply-a'], 1);
  assert.deepEqual(r, { arrived: 0, apart: 1, expected: 1, progress: 0 });
  // The attending guest arrives: 1 / 1, the bar full, the walk-in still apart.
  assert.deepEqual(arrivalsAmongComing(guests, ['noreply-a', 'coming'], 1), { arrived: 1, apart: 1, expected: 1, progress: 100 });
  // Undo the walk-in: both numbers move back.
  assert.deepEqual(arrivalsAmongComing(guests, ['coming'], 1), { arrived: 1, apart: 0, expected: 1, progress: 100 });
  // Undo the attending guest: back to nothing.
  assert.deepEqual(arrivalsAmongComing(guests, [], 1), { arrived: 0, apart: 0, expected: 1, progress: 0 });
});

test('W1 · over 100% cannot happen: walk-ins, can’t-comes, unknown ids and late acceptances never pass the bar', () => {
  const guests = [
    { guestId: 'a', rsvpStatus: 'attending' },
    { guestId: 'b', rsvpStatus: 'attending' },
    { guestId: 'm', rsvpStatus: 'maybe' },
    { guestId: 'd', rsvpStatus: 'declined' },
    { guestId: 'p', rsvpStatus: 'pending' },
  ];
  const every = ['a', 'b', 'm', 'd', 'p', 'not-on-this-list', 'a'];
  const r = arrivalsAmongComing(guests, every, 2);
  assert.equal(r.arrived, 2);
  assert.equal(r.apart, 4, 'maybe, declined, pending and an unknown id are apart; a repeated id counts once');
  assert.ok(r.arrived <= r.expected && r.progress <= 100);
  // A guest accepted after the desk loaded (the live check named them attending) raises the bar's total, never past it.
  const late = [...guests, { guestId: 'late', rsvpStatus: 'attending' }];
  const r2 = arrivalsAmongComing(late, ['a', 'b', 'late'], 2);
  assert.deepEqual(r2, { arrived: 3, apart: 0, expected: 3, progress: 100 });
  // An empty list never divides by zero.
  assert.deepEqual(arrivalsAmongComing([], ['x'], 0), { arrived: 0, apart: 1, expected: 0, progress: 0 });
});
