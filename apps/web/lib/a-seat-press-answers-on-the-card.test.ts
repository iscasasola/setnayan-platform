/**
 * 🪑 A REFUSED SEAT PRESS IS SAID ON THE GUEST'S CARD (31 Dec 2026) — give this spot, take it back, new QR, unlink, "This
 * is me". It used to open the guest's own page: the host left the list and the name typed for the new person was gone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { GUEST_CARD_ERROR_COPY } from '../app/dashboard/[eventId]/guests/_components/guest-card-refusals';

const G = join(__dirname, '..', 'app/dashboard/[eventId]/guests');
const act = stripComments(readFileSync(join(G, '[guestId]/actions.ts'), 'utf8'));

test('every seat refusal is answered, in words of its own', () => {
  const codes = [...act.matchAll(/seatRefused\([^;]*?'(\w+)'(?: : '(\w+)')?\)/g)].flatMap((m) => [m[1]!, m[2]].filter(Boolean) as string[]);
  assert.ok(codes.length >= 12, codes.join(' '));
  for (const c of codes) assert.ok(GUEST_CARD_ERROR_COPY[c], c);
});

test('once the old link stopped working, no line says that nothing changed', () => {
  for (const k of ['swap_half', 'release_half']) {
    assert.match(GUEST_CARD_ERROR_COPY[k]!, /no longer work/);
    assert.doesNotMatch(GUEST_CARD_ERROR_COPY[k]!, /nothing was changed/);
  }
  assert.match(act, /if \(memberErr\) return seatRefused\('swap_half'\)/);
});

test('the forms keep what was typed', () => {
  for (const f of ['guest-seat-doors.tsx', 'guest-ticket-parts.tsx']) {
    const src = stripComments(readFileSync(join(G, '_components', f), 'utf8'));
    assert.doesNotMatch(src, /<form action=\{release/, f);
    assert.match(src, /<SafeForm action=\{release/, f);
  }
});
