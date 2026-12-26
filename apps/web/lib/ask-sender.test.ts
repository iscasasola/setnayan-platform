import { test } from 'node:test';
import assert from 'node:assert/strict';

import { askSenderWords, type AskSender } from './ask-sender';

const said = (viewer: 'vendor' | 'couple', raisedBy: 'host' | 'supplier', sender: AskSender = {}, readerIsHost = true) => askSenderWords({ viewer, raisedBy, sender, readerIsHost });

test('the sender reads You; everybody else on the hosts’ side reads who it was', () => {
  assert.deepEqual(said('couple', 'host', { isYou: true, name: 'Ana', seat: 'host' }), { kicker: 'You', from: 'you' });
  assert.deepEqual(said('couple', 'host', { isYou: false, name: 'Ben', seat: 'host' }), { kicker: 'Sent by Ben', from: 'Ben' });
  assert.equal(said('couple', 'host', { isYou: false, name: 'Carla', seat: 'coordinator' }).kicker, 'Sent by Carla, your coordinator');
  assert.equal(said('couple', 'host', { isYou: false, name: 'Edgar', seat: 'helper' }).kicker, 'Sent by Edgar, your limited helper');
  assert.equal(said('couple', 'host', { isYou: false, name: 'Carla', seat: 'coordinator' }, false).from, 'Carla, the coordinator');
});

test('nobody who is not a host is ever called one', () => {
  assert.equal(said('couple', 'host', { isYou: false, name: null, seat: 'coordinator' }).kicker, 'Sent by the coordinator');
  assert.equal(said('couple', 'host', { isYou: false, name: ' ', seat: 'helper' }).kicker, 'Sent by a limited helper');
  assert.equal(said('couple', 'host', { isYou: false, name: null, seat: 'host' }).kicker, 'Sent by a co-host');
});

test('across the chat it is the side, and a read that did not say keeps the old word', () => {
  assert.equal(said('vendor', 'host', { isYou: false, name: 'Carla', seat: 'coordinator' }).kicker, 'The hosts');
  assert.equal(said('couple', 'supplier').from, 'the supplier');
  assert.equal(said('vendor', 'supplier').kicker, 'You');
  assert.equal(said('couple', 'host').kicker, 'You');
});
