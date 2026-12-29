/** A welcome waits until "Got it" is pressed; the hosts may change the seat before that. It is shown only while it is true. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { welcomeFitsTheSeat, welcomeForTheSeat } from '@/app/dashboard/[eventId]/_components/cohost-welcome';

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
  assert.match(layout, /<CohostWelcome eventId=\{eventId\} userId=\{user\.id\} seat=\{\s*membership\?\.member_type === 'couple' \? 'host' : supplierSeat \? 'supplier' : coordinatorSeat \? 'coordinator'/);
});

test('it is said in the words of the seat they hold now', () => {
  const waiting = { title: HELPER, body: 'You can view everything, but you can’t edit or change anything.' };
  assert.equal(welcomeForTheSeat(waiting, 'coordinator').title, 'You are now a coordinator for Lab Host’s Lab wedding event.');
  assert.match(welcomeForTheSeat(waiting, 'coordinator').body!, /^The hosts choose what you can see and change/);
  assert.equal(welcomeForTheSeat(waiting, 'supplier').title, 'You can now open parts of Lab Host’s Lab wedding event.');
  assert.equal(welcomeForTheSeat({ title: 'You are now a coordinator for Lab event.', body: null }, 'helper').title, 'You are now a limited helper for Lab event.');
  assert.deepEqual(welcomeForTheSeat(waiting, 'helper'), waiting);
  assert.deepEqual(welcomeForTheSeat(waiting, null), waiting);
  assert.equal(welcomeForTheSeat({ title: COHOST, body: null }, 'host').title, COHOST);
});
