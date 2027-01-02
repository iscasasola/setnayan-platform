import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventNameWithKind } from './event-name-with-kind';
import { supplierNextMove } from './supplier-next-move';
import { liveToolHref } from './vendor-dayof-module-href';
import { pickedAnchorOf, pickedPageOf } from '../app/vendor-dashboard/clients/[eventId]/_components/picked-client-menu';
import { balanceStillOpen } from '../app/vendor-dashboard/clients/[eventId]/_components/details-numbers';

test('an event is named with its kind once', () => {
  assert.equal(eventNameWithKind('Maria & Juan', 'Wedding'), 'Maria & Juan’s wedding');
  assert.equal(eventNameWithKind('Ana’s Christening', 'Christening'), 'Ana’s Christening');
  assert.equal(eventNameWithKind('  ', 'Debut'), null);
});

test('a delivered booking with money still to come is not "All wrapped up"', () => {
  const done = { inquiryStatus: null, lockRequested: false, awaitingPaymentCount: 0, isDelivered: true, hasReview: true, isBooked: true, isAccepted: true, isQuoted: true };
  assert.equal(supplierNextMove(done, 'Ana').title, 'All wrapped up');
  const open = supplierNextMove({ ...done, balance: '₱32,500' }, 'Ana');
  assert.deepEqual([open.title, open.body], ['Delivered and reviewed', 'Ana confirmed delivery and left a review. ₱32,500 is still to be received.']);
  assert.match(supplierNextMove({ ...done, hasReview: false, balance: '₱1' }, 'Ana').body, /₱1 is still to be received\.$/);
  const cell = (value: string, sub: string) => [{ key: 'balance' as const, label: 'Balance', value, sub, page: 'payments' as const }];
  assert.deepEqual([balanceStillOpen(cell('₱5', 'to collect')), balanceStillOpen(cell('₱0', 'all paid')), balanceStillOpen(cell('—', 'couldn’t load'))], ['₱5', null, 'unread']);
  const unread = supplierNextMove({ ...done, balance: 'unread' }, 'Ana');
  assert.equal(unread.title, 'Delivered and reviewed', 'a balance that was not read never says that all is done');
  assert.match(unread.body, /couldn’t load what is still to be received\.$/);
});

test('"Hand over to the hosts" opens Details at the card that marks it complete', () => {
  assert.match(liveToolHref('delivery_handover', 'E1', true) ?? '', /\/E1\?tab=complete$/);
  assert.deepEqual([pickedPageOf('complete'), pickedAnchorOf('complete')], ['details', 'complete']);
});
