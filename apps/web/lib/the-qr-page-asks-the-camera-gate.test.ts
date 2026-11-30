/**
 * 📷 WALKTHROUGH 4 (1 Dec 2026): THE GUEST'S QR NEVER PROMISES A CAMERA THE GATE KEEPS CLOSED — AND NEVER DEAD-ENDS.
 *
 * Ana & Miguel (event day Sat 13 Mar 2027, guests' early switch off): Memories said "Guests’ cameras open Sat 13 Mar
 * 2027" — the gate's truth, the one the upload route refuses by — while Fred's personal QR page said "Your camera’s
 * ready". And in a browser signed in to the host, the QR's "Open my camera" met "Open your invitation first.".
 *
 * Properties:
 *   1 · one wording for a closed gate (`guestGateWords`), the day in words;
 *   2 · the QR page asks `guestCaptureGate` (and the chapter) before it says "ready", in those words;
 *   3 · the camera page says the same words;
 *   4 · the bridge names the guest's own event (`from=`), so the camera page's host and seat doors can answer.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { guestGateWords } from './papic-guest-gate-words';

const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

test('1 · a closed gate says when, in words, never "ready"', () => {
  const soon = guestGateWords('not_open_yet', '2027-03-13', 'Ana & Miguel');
  assert.equal(soon.title, 'Guest cameras open on the day');
  assert.match(soon.sub, /^Your camera for Ana & Miguel switches on .*13.*March/);
  assert.match(guestGateWords('not_open_yet', null, 'X').sub, /switches on the day of the event/);
  assert.equal(guestGateWords('closed', '2027-03-13', 'X').title, 'Guest cameras have closed');
});

test('2 · the QR page asks the gate before "Your camera’s ready"', () => {
  const page = src('app/papic/me/[token]/page.tsx');
  const pool = page.indexOf("if (access === 'on') {");
  const gateAt = page.indexOf('const gate = guestCaptureGate({ ...guest.gate });', pool);
  const readyAt = page.indexOf('title="Your camera’s ready"', pool);
  assert.ok(pool > 0 && gateAt > pool && readyAt > gateAt, 'the QR page says "ready" without asking the gate');
  assert.match(page.slice(gateAt, readyAt), /if \(gate\.state !== 'open' && !chapter\) \{[\s\S]*guestGateWords\(/);
  assert.match(page, /GUEST_CAPTURE_GATE_COLUMNS/, 'the QR page reads a different set of gate columns');
});

test('3 · the camera page says the same words', () => {
  const page = src('app/papic/guest/page.tsx');
  assert.match(page, /const gateWords = guestGateWords\(/);
  assert.doesNotMatch(page, /'Guest cameras open on the day'/, 'a second copy of the words');
});

test('4 · the bridge names the guest’s own event for the camera page', () => {
  const route = src('app/papic/me/[token]/session/route.ts');
  assert.match(route, /if \(destPath === '\/papic\/guest' && !decorate\.searchParams\.has\('from'\)\) \{/);
  assert.match(route, /if \(slug && \/\^\[a-z0-9\]\[a-z0-9-\]\{0,79\}\$\/\.test\(slug\)\) decorate\.searchParams\.set\('from', slug\);/);
});

test('5 · the settings window line says whose cameras it is — never read as the guests’', async () => {
  const { SEAT_CAMERAS_WHO } = await import('./papic-glance');
  assert.equal(SEAT_CAMERAS_WHO, 'Your and your suppliers’ cameras');
  const sheet = src('app/dashboard/[eventId]/studio/papic/_components/papic-camera-settings.tsx');
  assert.match(sheet, /`\$\{SEAT_CAMERAS_WHO\} turn on \$\{on\}` : `\$\{SEAT_CAMERAS_WHO\} on from \$\{from\}`/);
  assert.doesNotMatch(sheet, /`Papic turns on \$\{on\}` : `On from \$\{from\}`/, 'the bare "On from" again');
});
