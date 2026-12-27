/**
 * 📺 A REMOVED WALL GOES DARK, A CUT ONE KEEPS ITS PICTURE (27 Dec 2026): only our own server's "no" ends the wall.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { wallSaysNo } from './live-wall-logic';

const read = (p: string) => readFileSync(join(import.meta.dirname, '..', p), 'utf8');

test('the feed’s own refusal is a no; anything else is unread', () => {
  assert.equal(wallSaysNo(401, { error: 'revoked' }), true);
  assert.equal(wallSaysNo(401, { error: 'unauthorized' }), true);
  for (const [status, body] of [
    [500, null],
    [500, { error: 'revoked' }],
    [503, { error: 'unreadable' }],
    [403, { error: 'revoked' }],
    [429, null],
    [401, null], // a venue's sign-in page in our place: no answer of ours in it
    [401, { message: 'login' }],
  ] as const) assert.equal(wallSaysNo(status, body), false, `${status} ${JSON.stringify(body)}`);
});

test('the feed says no only when it has read that the screen is gone; a failed read throws', () => {
  const route = read('app/api/wall/[eventId]/feed/route.ts');
  assert.match(route, /\{ error: 'revoked' \}, \{ status: 401 \}/);
  assert.match(route, /\{ error: 'unauthorized' \}, \{ status: 401 \}/);
  assert.match(read('lib/live-wall.ts'), /if \(error\) throw new Error\(`isWallSessionLive/);
});

test('a no takes the picture down whole — its timers and its channel go with it; a miss still freezes', () => {
  const src = read('app/wall/[eventId]/_components/wall-projection.tsx');
  assert.match(src, /return removed \? <Removed eventId=\{props\.eventId\} \/> : <WallPicture \{\.\.\.props\} onRemoved=\{onRemoved\} \/>;/);
  assert.match(src, /if \(wallSaysNo\(res\.status, await res\.json\(\)\.catch\(\(\) => null\)\)\) return onRemoved\(\);\s*throw new Error/);
  const [outer] = src.split('function WallPicture(');
  assert.doesNotMatch(outer ?? '', /setInterval|\.channel\(/, 'nothing that asks or listens lives outside the picture');
});
