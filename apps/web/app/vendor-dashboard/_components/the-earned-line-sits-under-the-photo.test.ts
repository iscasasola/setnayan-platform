/**
 * 🏅 THE EARNED LINE SITS UNDER THE TODAY PHOTO — owner 13 Nov, live shot of Today: the "You earned SETNAYAN
 * Verified" line was drawn between the top bar and the Today photo, so the photo started lower and the header looked
 * cut. Ruling: *"Under the Today photo"*.
 *
 * Held:
 *   1 · Today's page hands the line to the screen as its `earned` slot — it is no longer drawn on its own above it.
 *   2 · The screen draws the cover (the photo) FIRST and the line right after it, inside the same cover slot.
 *   3 · A new shop (the six steps, no photo) still gets the line — above its steps, never dropped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const read = (rel: string) => stripComments(readFileSync(join(import.meta.dirname, rel), 'utf8'));
const PAGE = read('../page.tsx');
const SCREEN = read('supplier-today-screen.tsx');
const FIRST = read('supplier-today-first-screen.tsx');
const LINE = read('badge-earned-line.tsx');

// Five tabs (owner 1 Dec 2026): Today has no photo cover and no earned line any more — badges live in Shop › Badges.
// What these three tests held (the line under the photo, never above it; a new shop still gets it) now reads: nothing
// of the old cover/earned slot is mounted on Today, and the line's own component is kept for its new home.

test('1 · Today no longer mounts the earned line anywhere — not above a photo, not as a screen slot', () => {
  assert.doesNotMatch(PAGE, /<BadgeEarnedLine\b/, 'Today mounts the earned line again');
  assert.doesNotMatch(PAGE, /earned=\{/, 'the page hands an earned slot to the screen again');
  assert.doesNotMatch(SCREEN, /<BadgeEarnedLine\b|\bearned\b/);
  assert.doesNotMatch(FIRST, /<BadgeEarnedLine\b|\bearned\b/);
  // The line's own component still exists, for its new home.
  assert.match(LINE, /export function BadgeEarnedLine\(/);
});

test('2 · there is no cover slot: the screen draws the date, one title and the list', () => {
  assert.doesNotMatch(SCREEN, /cover=\{/, 'the screen draws a cover slot again');
  assert.doesNotMatch(FIRST, /cover=\{|<TodayCover\b/, 'the first screen draws a cover again');
  assert.match(FIRST, /data-today-needs=""/);
});

test('3 · a new shop gets setup ROWS in the one list — no earned line, no six steps above it', () => {
  assert.doesNotMatch(SCREEN, /setup \?\s*\(\s*<>/, 'the screen draws a setup block again');
  assert.doesNotMatch(PAGE, /<SupplierSetupScreen\b/);
  assert.match(PAGE, /todaySetupRows\(\{ rail: firstSteps/, 'a new shop lost its setup rows');
});
