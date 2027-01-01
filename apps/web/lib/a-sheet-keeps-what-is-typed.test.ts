/**
 * a-sheet-keeps-what-is-typed.test.ts — Event settings re-reads its rows without losing a letter, and never because of
 * its own read.
 *
 * What the eye checks on a build (20 letters, a re-read after each) is held here by its two causes:
 *   · the new rows arrive with parts still loading. As a plain update, that wait reaches Home's loading screen and the
 *     sheet's boxes stop answering. As a transition the rows in hand stay, and the sheet has a waiting place of its own;
 *   · a draw of Home that came along with the sheet's own read is no reason to read again.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { OWN_READ, drawnInAnswerTo } from './own-read';

const src = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
const GEAR = src('app/dashboard/[eventId]/_components/home-settings-gear.tsx');
const HOME = src('app/dashboard/[eventId]/page.tsx');

const asked = (id: string | null) => ({ get: (n: string) => (n === 'next-action' ? id : null) });
const read = Object.assign(async () => null, { $$id: '60aa' });

test('a page drawn into the answer of the sheet’s own read is known as such, and nothing else is', () => {
  assert.equal(drawnInAnswerTo(asked('60aa'), read), true);
  assert.equal(drawnInAnswerTo(asked('60bb'), read), false, 'a save is a fresh draw: the sheet reads again');
  assert.equal(drawnInAnswerTo(asked(null), read), false, 'opened by a link or a reload');
  assert.equal(drawnInAnswerTo(asked(null), async () => null), false, 'no id on either side is not a match');
  assert.equal(drawnInAnswerTo(asked(''), Object.assign(async () => null, { $$id: '' })), false);
});

test('Home marks that draw, and the sheet passes over it', () => {
  assert.match(HOME, /renderKey: drawnInAnswerTo\(await headers\(\), openEventSettings\) \? OWN_READ : `\$\{Date\.now\(\)\}`/);
  assert.match(GEAR, /if \(renderKey !== OWN_READ && renderKey !== drawn\) setDrawn\(renderKey\);/);
  assert.match(GEAR, /\}, \[open, eventId, reads, rows, drawn, flashFrom\]\);/, 'the read follows `drawn`, never the raw key');
  assert.notEqual(OWN_READ, String(Number(OWN_READ)), 'never mistaken for a time');
});

test('new rows go in as a transition, and a part that loads waits inside the sheet', () => {
  const put = GEAR.slice(GEAR.indexOf('readEventSettings(eventId, flashFrom)'), GEAR.indexOf('.catch(', GEAR.indexOf('readEventSettings(eventId, flashFrom)')));
  assert.match(put, /startTransition\(\(\) => \{\s*if \(live\) setGot\(/);
  assert.match(GEAR, /<Suspense fallback=\{ghost\}>\{got\.body\}<\/Suspense>/);
});
