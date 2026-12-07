/**
 * set-three-reads-are-honest.test.ts — the supplier console's remaining screens tell full, empty and couldn't-read
 * apart (controller A4, 6 Dec 2026). Same rules as `reads-are-honest.test.ts` (set one) and
 * `set-two-reads-are-honest.test.ts`, and as the couple's `lib/guests-read-is-honest.test.ts`:
 *   1. every table read on a screen binds the error it may be refused with;
 *   2. where the absence would become a claim on screen, the refusal reaches the render ("We couldn't…", Try again),
 *      or the page throws to the dashboard's error screen — never "No messages yet.", an upgrade pitch to a payer,
 *      the Free cap, or the house defaults that a Save would write over the shop's own.
 * Out of scope, as in set one: `actions.ts` and purchase flows, where an absence DENIES and failing closed is right.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));

const SET_THREE = [
  'on-the-day/live/[eventId]/page.tsx',
  'on-the-day/_components/live-reviews.tsx',
  'moodboard-library/page.tsx',
  'messages/[threadId]/page.tsx',
  'shop/_components/voice-match-section.tsx',
  'subscription/_components/plan-screen.tsx',
  'recommendations/page.tsx',
  'clients/[eventId]/calendar.ics/route.ts',
  'bookings/surface.tsx',
];

test('1 · every read on these screens binds its error', () => {
  const offenders: string[] = [];
  for (const rel of SET_THREE) {
    const src = read(rel);
    for (const m of src.matchAll(/const\s*\{[^}]*\bdata\b[^}]*\}/g)) {
      if (/data:\s*\{\s*user\s*\}/.test(m[0]) || /\berror\b/.test(m[0])) continue;
      // `storage.getPublicUrl` is a local string build with no `{ error }` half — exempt by SHAPE, not by file.
      if (/^\s*=\s*[\w.]+\.storage\.from\([^)]*\)\.getPublicUrl\(/.test(src.slice(m.index! + m[0].length))) continue;
      offenders.push(`${rel}:${src.slice(0, m.index).split('\n').length} → ${m[0].replace(/\s+/g, ' ').slice(0, 60)}`);
    }
  }
  assert.deepEqual(offenders, [], `bind the error and say the refusal: ${offenders.join(' · ')}`);
});

test('2 · where an absence would be a claim, the refusal reaches the render', () => {
  // The day console: a refused grant, shop or brief read is the day's ReadFailed, not the papers page or a zero.
  const day = read('on-the-day/live/[eventId]/page.tsx');
  assert.equal((day.match(/return <DayReadFailed eventId=\{eventId\} \/>;/g) ?? []).length >= 5, true);
  assert.match(day, /if \(briefError\) \{[\s\S]{0,160}return <DayReadFailed/);
  // The thread list: a refused preview read is "Couldn't read the last message.", not "No messages yet."
  const bookings = read('bookings/surface.tsx');
  assert.match(bookings, /previewsUnread = Boolean\(latestMessagesError\)/);
  assert.match(bookings, /previewsUnread \? \([\s\S]{0,120}Couldn&rsquo;t read the last message/);
  // Voice match: a refused plan or voice read is said, never the upgrade pitch or the house voice.
  const voice = read('shop/_components/voice-match-section.tsx');
  assert.match(voice, /if \(unread\) \{[\s\S]{0,300}<ReadFailedNote mark="voice-match">/);
  // The plan screen's How to pay: a refused amount read is said.
  assert.match(read('subscription/_components/plan-screen.tsx'), /orderedUnread \? \([\s\S]{0,80}<ReadFailedNote mark="plan-ordered-amount">/);
  // The moodboard library: a refused plan or colour-tag read throws to the error screen (Try again), never the Free cap.
  const mb = read('moodboard-library/page.tsx');
  assert.match(mb, /if \(tierError\) throw new Error/);
  assert.match(mb, /if \(rangesError\) throw new Error/);
  // A live refresh that is refused keeps what is on screen.
  assert.match(read('on-the-day/_components/live-reviews.tsx'), /if \(error\) \{[\s\S]{0,120}return;/);
  // Recommendations: the taxonomy refusal is part of "readFailed", never the empty state.
  assert.match(read('recommendations/page.tsx'), /const firstReadFailed = Boolean\(sentError\) \|\| taxFailed;/);
});
