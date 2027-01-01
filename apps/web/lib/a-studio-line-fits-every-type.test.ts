/**
 * Walkthrough round 18 (30 Dec 2026): Studio, Papic and Memories lines a debut, birthday or corporate host reads
 * said "the couple" or "wedding". They say "the hosts" / "this event" now, matching the supplier rule (#9682).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const S = join(__dirname, '..', 'app/dashboard/[eventId]/studio');
const read = (p: string) => readFileSync(join(S, p), 'utf8');

const LINES: Array<[file: string, now: string, was: string]> = [
  ['papic/_components/live-wall-controls.tsx', 'Only the hosts can change where Memory lane shows.', 'Only the couple can change where Memory lane shows.'],
  ['papic/_components/papic-outcome-banners.tsx', 'Only the hosts can change this event’s Papic settings.', 'Only the couple can change this event’s Papic settings.'],
  ['papic/_components/papic-buy-sheet.tsx', 'Only the hosts can add credits.', 'Only the couple can add credits.'],
  ['mood-board/dress-code-actions.ts', 'Ask the hosts to save it.', 'Ask the couple to save it.'],
  ['panood/setup/venue-check/actions.ts', 'Only the hosts, their co-hosts and their coordinator can run this check.', 'Only the couple, their co-hosts'],
  ['patiktok/actions.ts', 'Only the hosts can disconnect TikTok for this event', 'Only the couple can disconnect TikTok'],
  ['photo-delivery/page.tsx', 'Only the hosts can change how photos are released.', 'Only the couple can change how photos are released.'],
  ['papic/moderation/page.tsx', "'Not from this event'", "'Not from this wedding'"],
  ['papic/moderation/page.tsx', 'That guest can no longer add photos to this event.', 'add photos to this wedding.'],
  ['playlist/page.tsx', 'title="Your playlist"', 'title="Your wedding playlist"'],
  ['photo-delivery/_components/photo-delivery-panel.tsx', "'Setnayan · Your event'", "'Setnayan · Your wedding'"],
];

for (const [file, now, was] of LINES) {
  test(`${file} says "${now}"`, () => {
    const s = read(file);
    assert.ok(s.includes(now), `${file} lost "${now}"`);
    assert.ok(!s.includes(was), `${file} still says "${was}"`);
  });
}
