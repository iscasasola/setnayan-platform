/**
 * the-room-words-read-over-the-floor.test.ts — the words over the 3D room stay readable and whole on a phone.
 *
 * A pinch-zoom walk at 360 px, 24 Dec 2026 (invented tables): zoomed in, the pale floor filled the guest's screen and
 * the white words on white glass ("You're at Table 1 · tap the floor to walk") disappeared; and on the couple's room
 * "See from Table 1" was cut at both ends of its pill.
 *
 * SABOTAGE: `bg-black/65` → `bg-white/10` → 1 red · `min-w-max` → `min-w-0` → 2 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const read = (f: string) => stripComments(readFileSync(join(import.meta.dirname, f), 'utf8'));

test('1 · white words over the guest’s room stand on dark glass', () => {
  const room = read('guest-venue-3d.tsx');
  assert.doesNotMatch(room, /bg-white\/1[05]\b[^"]*\btext-white\b/, 'white words on white glass again');
  assert.ok((room.match(/bg-black\/65\b[^"]*\btext-white\b/g) ?? []).length >= 3);
});

test('2 · a room tool is never narrower than its words; the row takes a second line instead', () => {
  const tools = read('../../../dashboard/[eventId]/seating/lab/_components/room-view-tools.tsx');
  assert.match(tools, /const MAIN = `\$\{TOOL\} min-w-max flex-1 basis-0 whitespace-nowrap`;/);
  assert.match(tools, /data-room-tools-row="" className="flex flex-wrap items-center gap-2"/);
});
