/**
 * the-phone-sheet-says-what-was-sent.test.ts — the last card of "Add from your phone" says what happened.
 *
 * A guest walk at 360 px, 24 Dec 2026 (invented photos, a local photo store told to fail): "1 added to … Memories"
 * stood over the camera's own "Not sent · 1 on this phone"; when nothing could be kept it read "0 added to … Memories";
 * and a PHOTO that failed was counted as a video that "couldn't be cut".
 *
 * SABOTAGE: count both kinds together again → 2 red · draw the headline for ok = 0 → 1 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const SHEET = stripComments(readFileSync(join(import.meta.dirname, 'add-from-phone-sheet.tsx'), 'utf8'));
const DONE = SHEET.slice(SHEET.indexOf("phase === 'done'"));

test('1 · what is queued is "going to" Memories, and nothing kept is never "0 added"', () => {
  assert.match(DONE, /\{ok > 0 \? `\$\{formatCount\(ok\)\} going to \$\{possessiveName\(hosts\)\} Memories\.` : 'Nothing was added\.'\}/);
  assert.doesNotMatch(DONE, /\} added to /, 'the queue is called done before anything was sent');
  assert.match(DONE, /\{ok > 0 \? \(\s*<p[^>]*>\s*\{config\?\.held/, 'the "they show …" line is said about nothing');
});

test('2 · a photo and a video that failed are told apart', () => {
  assert.match(SHEET, /if \(it\.kind === 'photo'\) photos \+= 1;\s*else clips \+= 1;/);
  assert.match(DONE, /\{sent\.photos \? <p[^>]*>\{countNoun\(sent\.photos, 'photo', 'photos'\)\} couldn’t be kept on this phone/);
  assert.match(DONE, /\{sent\.clips \? <p[^>]*>\{countNoun\(sent\.clips, 'video', 'videos'\)\} couldn’t be cut on this phone/);
});
