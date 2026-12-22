/**
 * 🗣 THE COUPLE WALK SAYS PLAIN WORDS (22 Dec 2026 — owner, 20 Dec: "keep going… you do not ask decisions from me").
 *
 * Two build notes were drawn on a couple's screen:
 *   · Day-of › Coordinator broadcast (the stub drawn while the feature is off): its ⓘ read "Composer ships with iteration
 *     0019 (force-majeure comms) and 0023 (admin escalation)", and its line promised "your coordinator can send updates
 *     here on the day" — beside a "Coming soon" badge, on the day itself, with nothing that could send one.
 *   · Papic › Photo moderation ended with "Source · iteration 0012 Papic · UGC moderation (Apple 1.2 / Google Play UGC)".
 * The stub now says what is true (not on yet); the footer is gone. No screen a couple sees names an iteration.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));
const CARD = code('app/dashboard/[eventId]/_components/day-of-mode/coordinator-broadcast-card.tsx');
const STUB = CARD.slice(CARD.indexOf('function CoordinatorBroadcastStub'));

test('the broadcast stub names no iteration and promises nothing it cannot send', () => {
  assert.doesNotMatch(STUB, /iteration \d|Composer ships|force-majeure|admin escalation/);
  assert.doesNotMatch(STUB, /can send updates here on the day/, 'the stub promises day-of updates while the feature is off');
  assert.match(STUB, /It isn’t on for your event yet\./);
  assert.match(STUB, /Not on yet — updates from your coordinator can’t be sent here for now\./);
  assert.match(STUB, /<Badge tone="quiet">Coming soon<\/Badge>/, 'the stub keeps its Coming soon mark');
});

test('Photo moderation ends without a build note', () => {
  const page = code('app/dashboard/[eventId]/studio/papic/moderation/page.tsx');
  assert.doesNotMatch(page, /Source · iteration|iteration 0012|Apple 1\.2 \/ Google Play UGC/);
});
