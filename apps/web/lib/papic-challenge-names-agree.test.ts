/**
 * 📚 ONE CHALLENGE, ONE NAME ON EVERY SCREEN (tester 2, 5 Dec 2026). A library pick's title and clip length are the
 * library's unless the row has its own — the guest board's v7 reader does that in SQL, and every direct read of
 * `papic_missions` that draws a tile folds the same way through `ownThenLibrary`. Without it the seat camera showed a
 * prompt-cut title and locked a 5-second library clip to 10.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MISSION_LIBRARY_EMBED, ownThenLibrary } from './papic-missions';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

test("own, else the library's — the v7 order", () => {
  const lib = { title: 'Library name', clip_seconds: 5 };
  assert.deepEqual(ownThenLibrary({ title: null, clip_seconds: null, papic_challenge_library: lib }), {
    title: 'Library name',
    clip_seconds: 5,
  });
  assert.deepEqual(ownThenLibrary({ title: '  ', clip_seconds: null, papic_challenge_library: [lib] }), {
    title: 'Library name',
    clip_seconds: 5,
  });
  assert.deepEqual(ownThenLibrary({ title: 'Own', clip_seconds: 10, papic_challenge_library: lib }), { title: 'Own', clip_seconds: 10 });
  assert.deepEqual(ownThenLibrary({ title: null, clip_seconds: null, papic_challenge_library: null }), { title: null, clip_seconds: null });
});

test('every direct tile read embeds the library and folds it', () => {
  const games = read('lib/papic-games.ts');
  assert.match(games, /title, clip_seconds, created_at, \$\{MISSION_LIBRARY_EMBED\}/, 'the seat reader lost the library');
  assert.match(games, /\.map\(ownThenLibrary\)/);
  assert.equal(MISSION_LIBRARY_EMBED, 'papic_challenge_library(title, clip_seconds)');
});

test("the host's challenge tiles read the same name as the guest's board", () => {
  const host = read('app/dashboard/[eventId]/studio/papic/couple-challenges-manager.tsx');
  assert.match(host, /created_at,\$\{MISSION_LIBRARY_EMBED\}`\)/, "the host's list lost the library");
  assert.match(host, /\(data \?\? \[\]\)\.map\(ownThenLibrary\)/);
});
