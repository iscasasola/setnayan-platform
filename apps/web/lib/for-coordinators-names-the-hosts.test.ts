/**
 * Walkthrough round 16 (30 Dec 2026): For coordinators said a coordinator's client is "the couple" — a coordinator
 * runs debuts, birthdays and corporate events too. One event's people are "the hosts" (the owner's supplier rule).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

test('For coordinators names the event\'s people "the hosts"', () => {
  const s = readFileSync(join(__dirname, '..', 'app/(shell)/for-coordinators/_facts.ts'), 'utf8');
  for (const line of ['set by the hosts', 'tracked for the hosts', 'notes the hosts can read']) assert.ok(s.includes(line), line);
  assert.doesNotMatch(s, /set by the couple|tracked for the couple|notes the couple can read/);
});
