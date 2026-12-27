/** The Live Watch page names a price only to somebody whose order would go through; anybody else reads who can unlock it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const page = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/studio/live-studio-control/page.tsx'), 'utf8');

test('the question the order asks comes before every way to buy', () => {
  assert.match(page, /const buyRefusal = stateCtx\.state === 'add' \? await limitedHelperRefusal\(eventId, null\) : null;/);
  const first = page.indexOf('if (hostsUnlock) {');
  assert.ok(first > 0);
  const branch = page.slice(first, page.indexOf('} else if (', first));
  assert.match(branch, /The hosts can unlock Live Watch for this event\./);
  assert.doesNotMatch(branch, /cardPrice|priceLabel|eventServices/);
  for (const door of ["eventServices(eventId, 'live')", '<AddOnStateCta', 'cardPrice = priceLabel']) assert.ok(page.indexOf(door) > first, door);
});

test('three answers: may buy, may not, and not answered', () => {
  const facts = page.match(/const buyUnread = ([^;]+);\s*const hostsUnlock = ([^;]+);/);
  assert.ok(facts, 'the two facts are gone');
  const answer = new Function('buyRefusal', 'LIMITED_HELPER_CHECK_FAILED', `const buyUnread = ${facts[1]}; return { buyUnread, hostsUnlock: ${facts[2]} };`);
  assert.deepEqual(answer(null, 'failed'), { buyUnread: false, hostsUnlock: false }, 'somebody who may buy');
  assert.deepEqual(answer('You can view this event.', 'failed'), { buyUnread: false, hostsUnlock: true }, 'a helper');
  assert.deepEqual(answer('failed', 'failed'), { buyUnread: true, hostsUnlock: false }, 'a check that did not answer');
});

test('not answered draws Try again, no price and no buy, and the control room stays reachable', () => {
  const at = page.indexOf('(stateCtx.ordersUnread || priceUnread || buyUnread)');
  assert.ok(at > 0);
  const branch = page.slice(at, page.indexOf('} else if (', at));
  assert.match(branch, /<TryAgain main \/>/);
  assert.match(branch, /buyUnread \? LIMITED_HELPER_CHECK_FAILED/);
  assert.match(branch, /goLiveFree/);
  assert.doesNotMatch(branch, /cardPrice = priceLabel|eventServices|AddOnStateCta/);
  assert.equal(page.match(/The hosts can unlock Live Watch/g)?.length, 1);
});
