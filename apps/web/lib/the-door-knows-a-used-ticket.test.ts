/**
 * the-door-knows-a-used-ticket.test.ts — THE SAME TICKET TWICE, AND A CODE THAT IS REFUSED (guest walk, 25 Dec 2026).
 *
 * Seen on the check-in desk at 360 and 390 px with a real QR in front of the camera:
 *   · a ticket already used read "Valid ticket" in green a second time;
 *   · a code from another event was refused above the guest BEFORE it, whose card and button stayed on screen;
 *   · with no signal, "check again when the signal is back" could not be done: the same code was never read again;
 *   · on a phone the answer opened below the fold, under the camera.
 *
 * Sabotages seen red (each restored): `alreadyArrivedAt` always null · the refusal keeping `selectedId` · the
 * left-the-view reset removed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alreadyArrivedAt, SAME_VISIT_MS } from './checkin';
import { DOOR_WORDS } from './request-key';

const NOW = Date.parse('2026-12-25T04:00:00Z');
const desk = readFileSync(new URL('../app/dashboard/[eventId]/guests/checkin/_components/checkin-desk.tsx', import.meta.url), 'utf8');
const scan = desk.slice(desk.indexOf('const onToken = useCallback('), desk.indexOf('// ---- NFC tag reader'));

test('a ticket used before says when; the press just made is the same visit', () => {
  const earlier = new Date(NOW - 60_000).toISOString();
  assert.equal(alreadyArrivedAt(earlier, NOW), earlier);
  assert.equal(alreadyArrivedAt(undefined, NOW), null);
  assert.equal(alreadyArrivedAt(new Date(NOW - SAME_VISIT_MS + 1).toISOString(), NOW), null);
  assert.equal(DOOR_WORDS.already('12:12 PM'), 'Already arrived at 12:12 PM');
});

test('the desk asks it on every scan, live or saved, and draws it in place of "Valid ticket"', () => {
  assert.equal((scan.match(/setAlready\(alreadyArrivedAt\(/g) ?? []).length, 2);
  assert.match(desk, /\{already \? \([\s\S]{0,260}DOOR_WORDS\.already[\s\S]{0,60}\) : live\?\.verdict === 'valid'/);
  assert.match(desk, /if \(result\.already\) setAlready\(result\.checkedInAt\)/, 'another phone’s earlier check-in is not said');
});

test('a refused code takes the guest before it off the screen', () => {
  assert.match(scan, /if \(!known\) \{\s*setSelectedId\(null\)/);
  assert.match(scan, /check\.verdict !== 'valid'\) \{\s*setSelectedId\(null\)/);
});

test('a code that left the view is read again when it comes back', () => {
  assert.match(desk, /now - lastSeenRef\.current > CODE_LEFT_VIEW_MS\) \{[\s\S]{0,200}lastHitRef\.current = null/);
});

test('"Message everyone" opens the sheet Announce lives in', () => {
  const host = readFileSync(new URL('../app/dashboard/[eventId]/schedule/_components/chapters-host.tsx', import.meta.url), 'utf8');
  assert.match(host, /useSearchParams\(\)\?\.get\('announce'\) === '1';\s*const \[settingsOpen, setSettingsOpen\] = useState\(arrivedToAnnounce\);/);
});
