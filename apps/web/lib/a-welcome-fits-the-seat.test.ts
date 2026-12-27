/** A welcome waits until "Got it" is pressed; the hosts may change the seat before that. It is shown only while it is true. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { welcomeFitsTheSeat } from '@/app/dashboard/[eventId]/_components/cohost-welcome';

const COHOST = 'You are now a co-host for Lab Host’s Lab wedding event.';
const HELPER = 'You are now a limited helper for Lab Host’s Lab wedding event.';

test('a co-host’s welcome is for a host, a helper’s for somebody who is not one', () => {
  assert.equal(welcomeFitsTheSeat(COHOST, true), true);
  assert.equal(welcomeFitsTheSeat(COHOST, false), false);
  for (const t of [HELPER, 'You are now a coordinator for Lab event.', 'You can now open parts of Lab event.']) {
    assert.equal(welcomeFitsTheSeat(t, false), true, t);
    assert.equal(welcomeFitsTheSeat(t, true), false, t);
  }
});

test('the event page hands it the membership it already read', () => {
  const layout = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/layout.tsx'), 'utf8');
  assert.match(layout, /<CohostWelcome eventId=\{eventId\} userId=\{user\.id\} isHost=\{membership\?\.member_type === 'couple'\} \/>/);
});
