/**
 * 🚚 A MOVED SHOT'S FILES GO TO THE NEW SEAT'S OWN FOLDER, OR THE SHOT DOES NOT MOVE (owner 2026-12-03).
 *
 * Every sweep — compression, a deleted event, a removed photo — derives the folder it may touch from the row's
 * guest_id (`papicGuestCaptureScope`). A shot that changed seat but kept its old folder would be a file nothing can
 * clean or compress. And the runner must copy BEFORE it moves and delete the old files only AFTER — the order is the
 * safety, so it is pinned here against the source.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { planKeyMoves, moveRefusalWords, readMoveSummary } from './papic-move-guest-captures';
import { papicGuestCaptureScope } from './cleanup-delete-scope';

const FRED = '11111111-1111-4111-8111-111111111111';
const ICE = '22222222-2222-4222-8222-222222222222';

test('every key moves to the same file name in the new seat’s folder — the folder the sweeps will look in', () => {
  const plan = planKeyMoves([`papic/guest/${FRED}/papic-1.jpg`, `papic/guest/${FRED}/papic-1-web.mp4`], FRED, ICE);
  assert.ok(plan.ok);
  assert.deepEqual(plan.map, {
    [`papic/guest/${FRED}/papic-1.jpg`]: `papic/guest/${ICE}/papic-1.jpg`,
    [`papic/guest/${FRED}/papic-1-web.mp4`]: `papic/guest/${ICE}/papic-1-web.mp4`,
  });
  const scope = papicGuestCaptureScope(ICE);
  assert.ok(JSON.stringify(scope).includes(`papic/guest/${ICE}/`), 'the new folder is not the one the sweeps derive from the new seat');
});

test('a key outside the old seat’s folder stops the whole move, and is named — never guessed at', () => {
  const plan = planKeyMoves([`papic/guest/${FRED}/a.jpg`, `event-x/papic-guest/${FRED}/b.jpg`, 'https://x.example/c.jpg'], FRED, ICE);
  assert.equal(plan.ok, false);
  if (!plan.ok) assert.deepEqual(plan.keys, [`event-x/papic-guest/${FRED}/b.jpg`, 'https://x.example/c.jpg']);
  assert.equal(planKeyMoves([`papic/guest/${FRED}/`], FRED, ICE).ok, false, 'the bare folder is not a file');
});

test('a refusal reads as a refusal; an unknown answer is never read as success', () => {
  assert.match(moveRefusalWords('MOVE_NOT_SAME_PERSON: the two seats…'), /not held by the same account/);
  assert.match(moveRefusalWords('something else broke'), /^Could not move them/);
  assert.equal(readMoveSummary(null), null);
  assert.equal(readMoveSummary({ applied: true }), null, 'a reply without its events must not read as a move');
});

test('the runner copies and proves BEFORE it moves, and removes old files only AFTER', () => {
  const src = readFileSync(join(process.cwd(), 'lib/papic-move-guest-captures.server.ts'), 'utf8');
  const body = src.slice(src.indexOf('export async function moveGuestCaptures'));
  const copy = body.indexOf('r2Copy(');
  const prove = body.indexOf('r2Head({ bucket: BUCKET, key: newKey })');
  const apply = body.indexOf('apply: true');
  const removeOld = body.indexOf('cleanupDelete(oldKey, papicGuestCaptureScope(args.fromGuestId))');
  assert.ok(copy > 0 && prove > copy && apply > prove && removeOld > apply, 'the copy → prove → move → remove order is broken');
  assert.ok(body.indexOf('await undo();', apply) > apply, 'a refused move does not remove the copies it made');
});
