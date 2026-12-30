/**
 * WHO IN A SHOP HEARS ABOUT ONE CLIENT (owner 27 Aug; coordinator's ruling 29 Dec 2026): the shop's owner, and whoever
 * holds that client. One notice per person. Never a paused seat, never a Helper, and never a notice about the shop's own
 * money: those stay the owner's.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { holdersOfTheClient } from './shop-notice-people';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const seat = (id: string, role: string) => ({ vendor_team_member_id: `seat-${id}`, user_id: id, role });

test('the person the conversation is with is the holder, alone', () => {
  const seats = [seat('owner', 'admin'), seat('joy', 'agent'), seat('rex', 'agent')];
  assert.deepEqual(holdersOfTheClient({ seats, withClient: ['owner', 'joy', 'rex'], handlerSeat: 'seat-rex' }), ['rex']);
  // A Shop Manager who keeps a client is its holder too.
  assert.deepEqual(holdersOfTheClient({ seats: [...seats, seat('ana', 'admin')], withClient: ['joy'], handlerSeat: 'seat-ana' }), ['ana']);
});

test('nobody named in the conversation: the Account Managers its card gives it to', () => {
  const seats = [seat('owner', 'admin'), seat('joy', 'agent'), seat('rex', 'agent')];
  assert.deepEqual(holdersOfTheClient({ seats, withClient: ['owner', 'joy'], handlerSeat: null }), ['joy']);
});

test('a Helper never is, and a handler whose seat is paused is not among the live seats', () => {
  assert.deepEqual(holdersOfTheClient({ seats: [seat('hal', 'viewer')], withClient: ['hal'], handlerSeat: null }), []);
  assert.deepEqual(holdersOfTheClient({ seats: [seat('hal', 'viewer')], withClient: ['hal'], handlerSeat: 'seat-hal' }), []);
  assert.deepEqual(holdersOfTheClient({ seats: [seat('joy', 'agent')], withClient: ['joy'], handlerSeat: 'seat-paused' }), ['joy']);
});

test('the notice goes once to each person: the owner first, then the holder, and not to somebody who did it themselves', () => {
  const src = read('lib/shop-notice.server.ts');
  assert.match(src, /\.is\('deactivated_at', null\)/, 'a paused seat gets nothing');
  assert.match(src, /if \(holder === userId \|\| holder === except\) continue;/);
  assert.match(src, /if \(userId !== except\) await emitNotification/);
  assert.match(src, /if \(refused\) \{[\s\S]*?return \[\];/, 'a refused read tells the owner alone');
});

test('what the client does reaches the holder too', () => {
  const told: Array<[string, string[]]> = [
    ['app/dashboard/[eventId]/vendors/actions.ts', ['lock_request_received', 'booking_confirmed', 'payment_logged', 'change_order_proposed', 'change_order_answered', 'inquiry_displaced']],
    ['app/dashboard/[eventId]/vendors/packages/actions.ts', ['lock_request_received', 'change_order_answered']],
    ['app/dashboard/[eventId]/budget/actions.ts', ['payment_logged']],
    ['app/_components/negotiation-actions.ts', ['schedule_suggestion', 'lock_request_received']],
    ['app/dashboard/[eventId]/vendors/[vendorId]/review/actions.ts', ['completion_accepted']],
    ['lib/lock-request-notices.server.ts', ['lock_request_withdrawn']],
    ['lib/lock-request-expiry.ts', ['lock_request_nudge']],
    ['lib/booking-cancelled-notice.server.ts', ['booking_cancelled']],
    ['lib/date-change.server.ts', ['date_change_requested', 'date_change_closed', 'date_moved']],
    ['lib/schedule-ask.server.ts', ['schedule_ask']],
    ['lib/change-the-schedule.server.ts', ['schedule_ask']],
  ];
  for (const [file, types] of told) {
    const calls = read(file).split('emitShopNotice({').slice(1).map((c) => c.slice(0, c.indexOf('title:')));
    for (const t of types) assert.ok(calls.some((c) => c.includes(`type: '${t}'`)), `${file}: ${t} reaches the owner only`);
  }
});

test('the shop’s own money, reviews and disputes stay with the owner', () => {
  for (const file of [
    'lib/booking-fee-lock.server.ts',
    'lib/vendor-booking-fees.server.ts',
    'app/dashboard/[eventId]/disputes/actions.ts',
    'lib/subscription-purchase-notify.ts',
    'app/_actions/booking-fee-dispute-actions.ts',
  ]) {
    assert.doesNotMatch(read(file), /emitShopNotice|readClientHolders/, `${file}: an Account Manager must not hear this`);
  }
  const review = read('app/dashboard/[eventId]/vendors/[vendorId]/review/actions.ts');
  assert.ok(!review.split('emitShopNotice({').slice(1).some((c) => c.slice(0, 200).includes('review_received')));
});
