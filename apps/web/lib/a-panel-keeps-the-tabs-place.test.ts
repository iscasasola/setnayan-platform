/**
 * GUARD — THE TAB UNDER A PANEL KEEPS ITS PLACE, WHATEVER MOVES IT BEFORE THE LOCK (owner 8 Dec 2026: "fix the scroll
 * fault"; `lib/panel-place.ts`). Replays the traces measured on #8843's preview:
 *
 *   · Shop at 240, press the Badges tile: the tab stood at 196 before the address was written; the frame looked the
 *     press up by the address, found nothing, and ✕ landed on 196.
 *   · Portfolio → All albums (a rise): 65 → 0 on open, never put back.
 *   · ✕, then the address returns to the tab and the closed sheet mounts again (the page locked for ~600 ms more).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string) => stripComments(readFileSync(join(web, rel), 'utf8'));

async function place() {
  assert.ok(existsSync(join(web, 'lib/panel-place.ts')), 'lib/panel-place.ts is missing: the place is looked up by an address that is not written yet');
  const m = await import('./panel-place');
  m.resetPanelPlace();
  return m;
}

test('1 · Shop → Badges: the place before the press is kept, though the tab moved before the address was written', async () => {
  const { notePointerDown, notePress, takePressPlace } = await place();
  notePointerDown(240, 1000, false);
  // Something in the press moved the tab to 196 before the click was read.
  notePress(196, 1080, false);
  // The frame mounts while the address is still the tab's: it is handed 240, not nothing and not 196.
  assert.equal(takePressPlace(1200), 240);
  // Taken once: a later frame (a refresh, a hard load) is not handed an old press.
  assert.equal(takePressPlace(1300), null);
});

test('2 · Portfolio → All albums: a rise is handed the place too, and a stale press is not', async () => {
  const { notePointerDown, notePress, takePressPlace } = await place();
  notePointerDown(65, 0, false);
  notePress(65, 50, false);
  assert.equal(takePressPlace(4_049), 65);
  notePress(30, 10_000, false);
  assert.equal(takePressPlace(10_000 + 4_001), null, 'a press from long ago handed its place to a frame it did not open');
});

test('3 · a press inside an open panel (the page pinned) notes nothing: the lock already holds the true place', async () => {
  const { notePointerDown, notePress, takePressPlace } = await place();
  notePointerDown(0, 0, true);
  notePress(0, 10, true);
  assert.equal(takePressPlace(20), null);
  // A pointer-down long before the click is not this click's start.
  notePointerDown(300, 0, false);
  notePress(120, 5_000, false);
  assert.equal(takePressPlace(5_010), 120);
});

test('4 · a frame that has left opens again only for an address that still names a panel', async () => {
  const { opensAgain } = await place();
  const q = { query: 'panel', ownPath: '/dashboard/e' };
  assert.equal(opensAgain(q, { pathname: '/dashboard/e', search: '' }), false, 'the closed sheet mounts again on the tab’s own address');
  assert.equal(opensAgain(q, { pathname: '/dashboard/e', search: '?panel=documents' }), true, 'Back from Contracts to Documents');
  const intercept = { ownPath: '/dashboard/e/schedule' };
  assert.equal(opensAgain(intercept, { pathname: '/dashboard/e', search: '' }), false);
  assert.equal(opensAgain(intercept, { pathname: '/dashboard/e/schedule', search: '' }), true);
});

test('5 · the doors and the frame use it: noted at pointer-down, taken by recency, guarded until the lock holds it', () => {
  const doors = src('app/_components/panels/use-panel-doors.ts');
  assert.match(doors, /document\.addEventListener\('pointerdown', down, true\);/, 'the place is not noted before the press can move it');
  assert.match(doors, /notePress\(window\.scrollY, performance\.now\(\), locked\(\)\);\s*router\.push\(`\$\{p\.href\}\$\{p\.hash\}`, \{ scroll: false \}\);/);
  const frame = src('app/_components/panels/panel-frame.tsx');
  assert.doesNotMatch(frame, /scrollAtPress\(window\.location/, 'the frame still looks the press up by an address that may not be written yet');
  assert.match(frame, /const y = takePressPlace\(performance\.now\(\)\);/);
  assert.match(frame, /holdPlaceAt\(y\);/);
  assert.match(frame, /addEventListener\('scroll', put/, 'the place is not put back when it moves before the lock');
  assert.match(frame, /opensAgain\(/, 'a closed frame mounts again whatever the address');
});
