/**
 * Walkthrough round 20 (30 Dec 2026): the day-of broadcast card labelled the host's own messages "The couple", and
 * a coordinator's invite / opened notices fell back to "A couple’s event" — on a debut, a birthday, a wake. They say
 * "The hosts" and "A client’s event" now (the hosts / clients rule, #9682 · #9728).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { coordinatorInviteNotice, coordinatorOpenedNotice } from './coordinator-invite-notice';

test('a nameless event reads "A client’s event" in both coordinator notices', () => {
  assert.equal(coordinatorInviteNotice({ token: 't', eventName: null, days: 7 }).title, 'A client’s event invites you to coordinate');
  assert.equal(coordinatorOpenedNotice({ eventId: 'e', eventName: '  ' }).title, 'You can now open A client’s event');
  assert.equal(coordinatorInviteNotice({ token: 't', eventName: 'Bea’s 18th', days: 7 }).title, 'Bea’s 18th invites you to coordinate');
});

test('the broadcast card names the host side "The hosts"', () => {
  const s = readFileSync(join(__dirname, '..', 'app/dashboard/[eventId]/_components/day-of-mode/coordinator-broadcast-card.tsx'), 'utf8');
  assert.match(s, /couple: 'The hosts',/);
  assert.doesNotMatch(s, /'The couple'/);
});
