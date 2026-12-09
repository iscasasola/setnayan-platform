/**
 * guest-reads-say-they-failed.test.ts — the guest's half of "reads are honest" (B5, 6 Dec 2026).
 *
 * The couple's half is `lib/guests-read-is-honest.test.ts`; the Event Hub's first sweep is `silent-absence.test.ts`.
 * This file holds the places a guest met a REFUSED read dressed as a fact:
 *
 *   1. "Were you there?" said "Nothing of yours has reached this event yet" to a guest whose photos the database
 *      would not hand over. Now each of its list reads answers null on refusal, the day carries `unread`, and the
 *      panel says it could not read, with Try again.
 *   2. The post-event story printed "0 said yes" / "0% replied" when one of its three guest counts was refused.
 *      Now the counts are all three or none, and `guestsUnread` keeps the numbers scene off a keepsake.
 *   3. The live wall's caption read its author's faceblock with the error thrown away, so a refused read showed
 *      the guest's words with "A guest". It now fails CLOSED: no proof of consent, no caption.
 *   4. The Papic links answered a refused read as a dead credential (401), "no photos" (404), a reissued QR, or a
 *      half-empty zip. They now answer "didn't load" in place (`didNotLoadAnswer`, 503) with Try again.
 *
 * 🛡 Each assertion is a source pin, counted by occurrence, so deleting the guard turns it red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const count = (s: string, needle: string) => s.split(needle).length - 1;

test('1 · "Were you there?" says it could not read — never "nothing of yours"', () => {
  const day = src('app/[slug]/_lib/your-own-day.server.ts');
  assert.equal(count(day, 'if (!gallery) return null;'), 1, 'the photos-of-you read answers null on a refusal');
  assert.equal(count(day, 'if (error || !data) return null;'), 2, 'the shot and said reads answer null on a refusal');
  assert.match(day, /unread: appearsIn === null \|\| shot === null \|\| said === null/, 'the day must carry the refusal to the render');
  assert.doesNotMatch(day, /if \(error \|\| !data\) return \[\];/, 'a refused read came back as an empty list');

  const panel = src('app/[slug]/_components/story/were-you-there.tsx');
  assert.match(panel, /!own\.unread &&\s*own\.appearsIn\.length === 0/, 'the "nothing of yours" line must stay off a refused read');
  assert.match(panel, /own\.unread \?/, 'a refused read must draw its own line');
  assert.equal(count(panel, '<TryAgain />'), 1, 'the refusal offers Try again');
});

test('2 · the story never prints a refused guest count as a zero', () => {
  const data = src('app/[slug]/_components/editorial/data.ts');
  assert.match(data, /guestsUnread = true;/, 'a refused count must be recorded as unread');
  assert.doesNotMatch(data, /guests = total \?\? 0;|attending = att \?\? 0;|replied = rep \?\? 0;/, 'a refused count fell back to 0');
  const content = src('app/[slug]/_components/editorial/editorial-content.tsx');
  assert.equal(count(content, "isOn('byTheNumbers') && !data.metrics.guestsUnread &&"), 2, 'the numbers scene (and its marker) stay off unread counts');
});

test('3 · the wall caption fails CLOSED on a refused author read (faceblock)', () => {
  const wall = src('lib/live-wall.ts');
  assert.match(wall, /const \{ data: author, error: authorError \} = await admin/, 'the author read must keep its error');
  assert.match(wall, /if \(!authorError && author && !author\.faceblock_enabled\)/, 'a caption shows only with a read that proves consent');
  assert.doesNotMatch(wall, /if \(!author\?\.faceblock_enabled\)/, 'the fail-open faceblock check came back');
});

test('4 · the Papic links answer a refused read as "didn\'t load", in place', () => {
  const download = src('app/papic/me/[token]/download/route.ts');
  assert.equal(count(download, 'return didNotLoadAnswer(tryAgain);'), 3, 'the guest, tag and photo reads each answer a refusal in place');
  const session = src('app/papic/me/[token]/session/route.ts');
  assert.match(session, /if \(guestErr\) \{[\s\S]*?return didNotLoadAnswer\(/, 'a refused token read is not a reissued QR');
  const photo = src('app/papic/me/[token]/photo/route.ts');
  assert.match(photo, /if \(rowErr\) \{[\s\S]*?status: 503/, 'a refused photo read is not "not found"');
});
